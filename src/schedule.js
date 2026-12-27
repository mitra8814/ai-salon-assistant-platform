// The weekly schedule store: free hours per service and hand-added bookings;
// DM bookings join the same calendar. Clash checks keep the AI from offering
// times that are not actually free.
"use strict";


const { newId, nowIso, addDays, tehranToday, faTime, sameService, tehranParts } = require("./util");
const { db, save } = require("./db");

// The weekly template: free hours per service for each weekday (Saturday 0 … Friday 6), with no dates.
// Filling a week copies it onto that week's days; ranges already there are kept.
const weekStartOfIso = (iso) => addDays(iso, -((new Date(iso + "T12:00:00Z").getUTCDay() + 1) % 7));
function applyTemplate(s, weekStart) {
  let added = 0;
  for (const x of s.scheduleTemplate || []) {
    const day = addDays(weekStart, x.dow);
    if (s.schedule.some((y) => y.day === day && y.kind === "free" && y.service === x.service && y.from === x.from && y.to === x.to)) continue;
    s.schedule.push({ id: newId(6), day, service: x.service, from: x.from, to: x.to, kind: "free", note: "", at: nowIso(), fromTemplate: true });
    added++;
  }
  return added;
}
// With auto-fill on, each new week gets the template once, unless the owner already set free hours for it.
function templateTick() {
  const ws = weekStartOfIso(tehranToday());
  for (const s of Object.values(db.salons)) {
    if (!s.scheduleTemplateAuto || !(s.scheduleTemplate || []).length || s.templateFilledWeek === ws) continue;
    s.templateFilledWeek = ws;
    const end = addDays(ws, 6);
    if (!s.schedule.some((x) => x.kind === "free" && x.day >= ws && x.day <= end)) applyTemplate(s, ws);
    save();
  }
}
// ---------- schedule (weekly and yearly views) ----------
// The store behind the weekly tab: per day, free hours for each service (set by the owner every Saturday)
// and bookings added by hand. Bookings recorded with «رزرو شد» in a DM join them from s.dmBookings.
const HHMM = /^([01]\d|2[0-3]):[0-5]\d$/;
const minutesOf = (t) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));
const hhmm = (m) => String(Math.floor(m / 60)).padStart(2, "0") + ":" + String(m % 60).padStart(2, "0");
// A booking's end: start plus the service's duration from the handbook ("۲ ساعت", "۹۰ دقیقه"), one hour when unknown.
function endOf(s, service, from) {
  const row = ((s.handbook && s.handbook.services) || []).find((r) => sameService(r.name, service));
  const t = String((row && row.duration) || "").replace(/[۰-۹]/g, (d) => "۰۱۲۳۴۵۶۷۸۹".indexOf(d)).replace(/[٫/]/g, ".");
  const n = parseFloat((t.match(/\d+(\.\d+)?/) || [])[0]);
  const mins = !n ? 60 : /ساعت/.test(t) ? Math.round(n * 60) : Math.round(n);
  return hhmm(Math.min(24 * 60 - 1, minutesOf(from) + Math.max(15, mins)));
}
function calendar(s) {
  const fromDms = Object.entries(s.dmBookings || {}).filter(([, b]) => b.appointmentAt).map(([peer, b]) => {
    const [day, from] = tehranParts(b.appointmentAt);
    // end: set by dragging the box in the weekly tab, otherwise the service's duration from the handbook
    const to = b.end && HHMM.test(b.end) && minutesOf(b.end) > minutesOf(from) ? b.end : endOf(s, b.service, from);
    return { id: "dm-" + peer, day, service: b.service || "", from, to, kind: "booked", peer, source: "dm", desc: b.desc || "" };
  });
  return [...(s.schedule || []), ...fromDms];
}
// Why a booking's time is not free: outside that service's free hours that day, or at the same time as another booking.
// A day with no free hours set at all is unknown rather than closed, so only other bookings count there.
function clashes(s, e, ignoreId) {
  const cal = calendar(s).filter((x) => x.day === e.day && x.id !== ignoreId);
  const a = minutesOf(e.from), b = minutesOf(e.to), name = e.service || "این خدمت", out = [];
  const free = cal.filter((x) => x.kind === "free" && (!x.service || !e.service || sameService(x.service, e.service)));
  if (cal.some((x) => x.kind === "free") && !free.some((x) => minutesOf(x.from) <= a && minutesOf(x.to) >= b))
    out.push(free.length ? `این ساعت در ساعت‌های خالی ${name} در این روز نیست.` : `برای ${name} در این روز ساعت خالی مشخص نشده.`);
  for (const x of cal) {
    if (x.kind !== "booked" || !(minutesOf(x.from) < b && minutesOf(x.to) > a)) continue;
    if (e.service && x.service && !sameService(x.service, e.service)) continue; // another service runs in parallel
    const c = x.peer && s.contacts[x.peer] && s.contacts[x.peer].username;
    out.push(`هم‌زمان با رزرو ${x.service || ""} ساعت ${faTime(x.from)} تا ${faTime(x.to)}${c ? " (@" + c + ")" : x.note ? " (" + x.note + ")" : ""}.`);
  }
  return out;
}
// The free hours as text for Yara's prompt, the content plan and the story: the coming 7 days from the schedule,
// or the old free-text slots for a salon that has not used the schedule yet.
const DAY_LABEL = new Intl.DateTimeFormat("fa-IR-u-ca-persian", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" });
function slotsText(s, from = tehranToday()) {
  const end = addDays(from, 7), cal = calendar(s).filter((x) => x.day >= from && x.day < end);
  if (!cal.some((x) => x.kind === "free")) return (s.slots && s.slots.text) || "";
  const span = (x) => `${x.service || "همه خدمات"} ${x.from} تا ${x.to}`;
  return [...new Set(cal.map((x) => x.day))].sort().map((d) => {
    const free = cal.filter((x) => x.day === d && x.kind === "free").map(span);
    const booked = cal.filter((x) => x.day === d && x.kind === "booked").map(span);
    return `${DAY_LABEL.format(new Date(d + "T12:00:00Z"))}: خالی: ${free.join("، ") || "هیچ"}` + (booked.length ? ` | رزرو شده، پیشنهاد نده: ${booked.join("، ")}` : "");
  }).join("\n");
}
// What Yara books from: this week only, today to Friday, day by day. A day with nothing set has no free time;
// dates after this Friday are future weeks, which Yara hands to the owner.
function weekSlotsText(s) {
  const today = tehranToday(), fri = addDays(weekStartOfIso(today), 6), cal = calendar(s);
  const span = (x) => `${x.service || "همه خدمات"} ${x.from} تا ${x.to}`;
  const lines = [`امروز: ${DAY_LABEL.format(new Date(today + "T12:00:00Z"))}. این هفته تا جمعه ${DAY_LABEL.format(new Date(fri + "T12:00:00Z"))} است؛ هر تاریخ بعد از آن «هفته‌های آینده» است (شنبه بعد: ${DAY_LABEL.format(new Date(addDays(fri, 1) + "T12:00:00Z"))}).`];
  for (let d = today; d <= fri; d = addDays(d, 1)) {
    const free = cal.filter((x) => x.day === d && x.kind === "free").map(span);
    const booked = cal.filter((x) => x.day === d && x.kind === "booked").map(span);
    lines.push(`${DAY_LABEL.format(new Date(d + "T12:00:00Z"))}: خالی: ${free.join("، ") || "هیچ (نوبت نده)"}` + (booked.length ? ` | رزرو شده: ${booked.join("، ")}` : ""));
  }
  return lines.join("\n");
}

module.exports = { weekStartOfIso, applyTemplate, templateTick, HHMM, minutesOf, hhmm, endOf, calendar, clashes, DAY_LABEL, slotsText, weekSlotsText };
