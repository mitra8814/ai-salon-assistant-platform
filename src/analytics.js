// Numbers-only reporting built from stored DMs and bookings: reply-time and
// after-hours statistics, the no-AI nightly report, monthly reports and
// service reminders / win-back suggestions.
"use strict";


const { WINBACK_DAYS } = require("./config");
const { newId, nowIso, DAY, tehranHour, persianMonthKey, isoDate, tehranToday } = require("./util");
const { db, save } = require("./db");
const { featureOn } = require("./plans");

// ---------- computed views ----------
// Who answered the customers, from every DM: each run of customer messages and the next reply to it,
// from Yara (auto) or the salon panel. Runs still waiting are left out.
const REPLY_WINDOW_DAYS = 30;
// Customer turns: each run of customer DMs, with the reply that ended it (null while still waiting).
function dmTurns(s) {
  const byPeer = new Map();
  for (const m of s.inbox || []) {
    if (m.kind !== "dm" || !m.peer || m.failed) continue;
    if (!byPeer.has(m.peer)) byPeer.set(m.peer, []);
    byPeer.get(m.peer).push(m);
  }
  const turns = [];
  for (const [peer, msgs] of byPeer) {
    msgs.sort((a, b) => Date.parse(a.at) - Date.parse(b.at));
    let turn = null;
    for (const m of msgs) {
      if (m.dir === "in") { if (!turn) turns.push(turn = { peer, at: m.at, msgs: [], reply: null }); turn.msgs.push(m); continue; }
      if (turn) { turn.reply = m; turn = null; }
    }
  }
  return turns;
}
function replyWaits(s, since) {
  return dmTurns(s).filter((t) => t.reply && Date.parse(t.at) >= since).map((t) => {
    const h = tehranHour(t.at);
    return { auto: !!t.reply.auto, afterHours: h >= 21 || h < 10 };
  });
}
// ---------- nightly report ----------
// At DAILY_REPORT_HOUR (Tehran) each salon with DMs gets a short note of what happened in its DMs that day,
// built from the numbers alone (no AI cost). It shows in the salon's Results tab.
const DAILY_REPORT_HOUR = process.env.DAILY_REPORT_HOUR ? Number(process.env.DAILY_REPORT_HOUR) : 22;
const faNum = (n) => Number(n || 0).toLocaleString("fa-IR");
function dailyReport(s, day, now = Date.now()) {
  const from = Date.parse(day + "T00:00:00+03:30"), to = Math.min(now, from + DAY);
  const inDay = (iso) => { const t = Date.parse(iso); return t >= from && t < to; };
  const turns = dmTurns(s).filter((t) => inDay(t.at));
  if (!turns.length) return "امروز پیامی در دایرکت نیامد.";
  const customers = new Set(turns.map((t) => t.peer)).size;
  const yara = turns.filter((t) => t.reply && t.reply.auto).length;
  const owner = turns.filter((t) => t.reply && !t.reply.auto).length;
  const handed = new Set(turns.filter((t) => t.msgs.some((m) => m.needsOwner && inDay(m.needsOwner.at || m.at))).map((t) => t.peer)).size;
  const afterHours = turns.filter((t) => { const h = tehranHour(t.at); return t.reply && t.reply.auto && (h >= 21 || h < 10); }).length;
  // still waiting: chats whose open handover the owner has not answered, as the DMs tab counts them
  const waiting = new Set((s.inbox || []).filter((m) => m.kind === "dm" && m.needsOwner && !m.needsOwner.resolvedAt && inDay(m.needsOwner.at || m.at)
    && windowEndsAt(s, m.peer) > now).map((m) => m.peer)).size;
  const bookings = Object.values(s.dmBookings || {}).filter((b) => inDay(b.at));
  const value = bookings.reduce((a, b) => a + (Number(b.value) || 0), 0);
  const parts = [`امروز ${faNum(customers)} مشتری ${faNum(turns.length)} بار در دایرکت پیام دادند.`];
  const answered = [];
  if (yara) answered.push(`یارا ${faNum(yara)} تا را خودش جواب داد`);
  if (owner) answered.push(`شما ${faNum(owner)} تا را جواب دادید`);
  if (answered.length) parts.push(answered.join(" و ") + ".");
  if (afterHours) parts.push(`${faNum(afterHours)} پیام بیرون از ساعت کاری جواب گرفت.`);
  if (handed) parts.push(`${faNum(handed)} گفتگو به شما سپرده شد` + (waiting ? `؛ ${faNum(waiting)} تا هنوز منتظر جواب شماست.` : " و همه را جواب دادید."));
  const deposits = bookings.reduce((a, b) => a + (Number(b.deposit) || 0), 0);
  if (bookings.length) parts.push(`${faNum(bookings.length)} رزرو ثبت شد` + (deposits ? ` (بیعانه ${faNum(deposits)} تومان).` : value ? ` (${faNum(value)} تومان).` : "."));
  return parts.join(" ");
}
function dailyTick() {
  const today = tehranToday();
  if (tehranHour(nowIso()) < DAILY_REPORT_HOUR) return;
  for (const s of Object.values(db.salons)) {
    if (!featureOn(s, "results") || !s.instagram || s.dailyReportDay === today) continue;
    s.dailyReportDay = today;
    s.dailyNotes.push({ id: newId(5), at: nowIso(), text: dailyReport(s, today), auto: true });
    s.dailyNotes = s.dailyNotes.slice(-90);
    save();
  }
}
function summary(s, filter = () => true) {
  const c = (s.conversations || []).filter(filter);
  const bookings = c.filter((x) => x.outcome === "رزرو");
  const waits = replyWaits(s, Date.now() - REPLY_WINDOW_DAYS * 86400000);
  const afterHours = c.filter((x) => { const h = tehranHour(x.at); return h >= 21 || h < 10; });
  return {
    conversations: c.length,
    bookings: bookings.length,
    bookingValue: bookings.reduce((sum, x) => sum + (Number(x.value) || 0), 0),
    replies: waits.length, // answered customer messages in the last REPLY_WINDOW_DAYS days
    yaraReplies: waits.filter((w) => w.auto).length,
    replyWindowDays: REPLY_WINDOW_DAYS,
    afterHours: waits.filter((w) => w.afterHours).length, // DMs sent 21:00–10:00 Tehran that got an answer, last REPLY_WINDOW_DAYS days
    afterHoursBookings: afterHours.filter((x) => x.outcome === "رزرو").length,
    followUps: c.filter((x) => x.outcome === "پیگیری").length,
    escalations: c.filter((x) => x.outcome === "ارجاع به سالن").length,
  };
}

function fillTemplate(tpl, customer, service, s) {
  return String(tpl || "").replace(/\{name\}/g, customer.name || "").replace(/\{service\}/g, service || "").replace(/\{salon\}/g, s.name || "");
}
// Reminders due within the next 3 days (or overdue), and customers not seen for WINBACK_DAYS.
function reminders(s, now = Date.now()) {
  const due = [];
  const winback = [];
  const visitsBy = {};
  for (const v of s.visits) (visitsBy[v.customerId] = visitsBy[v.customerId] || []).push(v);
  for (const c of s.customers) {
    const vs = (visitsBy[c.id] || []).sort((a, b) => Date.parse(b.date) - Date.parse(a.date));
    for (const rule of s.reminderRules) {
      const last = vs.find((v) => v.service === rule.service);
      if (!last) continue;
      const dueAt = Date.parse(last.date) + Number(rule.days) * DAY;
      const sent = s.remindersSent.some((r) => r.customerId === c.id && r.kind === "reminder" && r.service === rule.service && Date.parse(r.at) >= Date.parse(last.date));
      if (!sent && dueAt <= now + 3 * DAY) {
        due.push({ customerId: c.id, name: c.name, phone: c.phone, service: rule.service, lastVisit: last.date,
          dueDate: new Date(dueAt).toISOString().slice(0, 10), message: fillTemplate(rule.message, c, rule.service, s) });
      }
    }
    const lastAny = vs[0];
    if (lastAny && Date.parse(lastAny.date) + WINBACK_DAYS * DAY <= now) {
      const sent = s.remindersSent.some((r) => r.customerId === c.id && r.kind === "winback" && Date.parse(r.at) >= Date.parse(lastAny.date));
      if (!sent) {
        winback.push({ customerId: c.id, name: c.name, phone: c.phone, lastVisit: lastAny.date,
          message: `سلام ${c.name || ""} عزیز، مدتی است ندیدیمتان و دلمان برایتان تنگ شده. اگر بخواهید، این ماه برای برگشتتان یک هدیه کوچک داریم. ${s.name}` });
      }
    }
  }
  due.sort((a, b) => a.dueDate.localeCompare(b.dueDate));
  return { due, winback };
}
function monthlyReport(s) {
  const months = {};
  const bucket = (iso) => {
    const k = persianMonthKey(iso);
    return (months[k] = months[k] || { month: k, conversations: 0, bookings: 0, bookingValue: 0, postsDelivered: 0,
      postsPublished: 0, mediaReceived: 0, remindersSent: 0, winbacksSent: 0, newCustomers: 0, visits: 0,
      replies: 0, yaraReplies: 0, afterHours: 0, handed: 0, deposits: 0 });
  };
  if (featureOn(s, "results")) bucket(nowIso()); // this month is always first, even before any activity
  for (const c of s.conversations) { const b = bucket(c.at); b.conversations++; if (c.outcome === "رزرو") { b.bookings++; b.bookingValue += Number(c.value) || 0; b.deposits += Number(c.deposit) || 0; } }
  // DMs: answered customer turns (who answered, after hours) and chats handed to the owner, by month
  for (const t of dmTurns(s)) {
    if (!t.reply) continue;
    const b = bucket(t.at), h = tehranHour(t.at);
    b.replies++;
    if (t.reply.auto) b.yaraReplies++;
    if (h >= 21 || h < 10) b.afterHours++;
  }
  const handed = new Set();
  for (const m of s.inbox || []) {
    if (m.kind !== "dm" || !m.needsOwner) continue;
    const at = m.needsOwner.at || m.at, key = persianMonthKey(at) + "|" + m.peer;
    if (!handed.has(key)) { handed.add(key); bucket(at).handed++; }
  }
  for (const p of s.posts) { bucket(p.at).postsDelivered++; if (p.publishedAt) bucket(p.publishedAt).postsPublished++; }
  for (const m of s.media) if (m.by === "salon") bucket(m.at).mediaReceived++;
  for (const r of s.remindersSent) { const b = bucket(r.at); if (r.kind === "winback") b.winbacksSent++; else b.remindersSent++; }
  for (const c of s.customers) bucket(c.createdAt).newCustomers++;
  for (const v of s.visits) if (isoDate(v.date)) bucket(v.date + "T12:00:00Z").visits++;
  return Object.values(months).sort((a, b) => b.month.localeCompare(a.month)).slice(0, 12);
}
// A person (operator or salon owner) sends a DM reply; this also hands the chat back from the owner queue.
// Instagram only lets a page message a customer within 24h of that customer's last message (no Human Agent tag via BoxAPI yet).
const DM_WINDOW_MS = 24 * 3600000;
function windowEndsAt(s, peer) {
  const last = s.inbox.filter((m) => m.kind === "dm" && m.peer === peer && m.dir === "in").reduce((a, m) => Math.max(a, Date.parse(m.at) || 0), 0);
  return last ? last + DM_WINDOW_MS : 0;
}

module.exports = { REPLY_WINDOW_DAYS, dmTurns, replyWaits, DAILY_REPORT_HOUR, faNum, dailyReport, dailyTick, summary, fillTemplate, reminders, monthlyReport, DM_WINDOW_MS, windowEndsAt };
