// Salon panel routes, mounted under /api/s/<token>: the token in the private
// link is the credential. Quota and plan gates run before every feature action.
"use strict";


const { newId, clip, nowIso, isoDate, addDays, tehranToday, readRaw, cleanPhone, send, json, fail, readBody } = require("./util");
const { liveStream } = require("./live");
const { save } = require("./db");
const { quotaLeft, useQuota, quotaError, status, featureOn } = require("./plans");
const { applyTemplate, templateTick, HHMM, minutesOf, calendar, clashes } = require("./schedule");
const { reminders } = require("./analytics");
const { cleanHandbook } = require("./handbook");
const { photoState, aiDraft, requestPageAnalysis, analysisNextAt, weekLimitNote, rivalAction } = require("./ai");
const { receiveUpload, requestReel, streamMedia } = require("./media");
const { connectUrl, dmBooking, resolveOwner, sendManualReply, sendVoice, autoEnabled, runAuto } = require("./instagram");
const { PAGE_VERSION } = require("./pages");
const { publicMedia, salonView } = require("./views");

// ---------- salon routes ----------
async function salonRoute(req, res, url, s, parts) {
  const method = req.method;
  const action = parts[3];
  const sub = parts[4];
  const need = (f) => { if (!featureOn(s, f)) { fail(res, 403, "این بخش در پلن فعلی شما فعال نیست."); return false; } return true; };

  if (method === "GET" && action === "state") return json(res, 200, { ...salonView(s), pageVersion: PAGE_VERSION });
  if (method === "GET" && action === "events") return liveStream(req, res, s);
  if (method === "GET" && action === "media" && sub) {
    if (!need("content")) return;
    const m = s.media.find((x) => x.id === sub);
    const allowed = m && (m.by === "salon" || s.posts.some((p) => p.fileIds.includes(m.id)));
    if (!allowed) return fail(res, 404, "فایل پیدا نشد.");
    return streamMedia(res, m, url.searchParams.get("inline") === "1");
  }
  if (status(s) === "expired") return fail(res, 403, "دوره تست تمام شده است.");

  if (method === "GET" && action === "instagram" && sub === "connect") {
    if (!need(featureOn(s, "results") ? "results" : "analysis")) return; // plan A connects for the page analysis
    return json(res, 200, { url: await connectUrl(s) });
  }
  if (method === "POST" && action === "inbox-voice") {
    if (!need("results")) return;
    await sendVoice(s, url.searchParams.get("peer"), await readRaw(req, 10 * 1024 * 1024), "owner");
    return json(res, 200, salonView(s));
  }
  if (method === "POST" && action === "media") {
    if (!need("content")) return;
    const m = await receiveUpload(req, url, s, "salon");
    return json(res, 200, publicMedia(m));
  }

  const body = method === "POST" || method === "PUT" ? await readBody(req) : {};
  if (["rivals", "rival-report", "rivals-suggest"].includes(action)) {
    if (!need("competitors")) return;
    const r = await rivalAction(s, method, action, sub, body, res, true);
    if (r === true) return;
    if (r === false) return fail(res, 404, "Not found");
    save();
    return json(res, 200, salonView(s));
  }
  if (method === "POST" && action === "reel") {
    if (!need("content")) return;
    requestReel(s, body);
    return json(res, 200, salonView(s));
  }
  if (method === "POST" && action === "handbook") { s.handbook = cleanHandbook(body.handbook || {}); }
  else if (method === "POST" && action === "slots") { s.slots = { text: clip(body.text, 4000), updatedAt: nowIso() }; }
  else if (method === "POST" && action === "schedule") {
    // a free range for a service, or a booking added by hand (checked for clashes unless the owner confirmed)
    const day = isoDate(body.day), from = String(body.from || ""), to = String(body.to || ""), kind = body.kind === "booked" ? "booked" : "free";
    if (!day || !HHMM.test(from) || !HHMM.test(to) || minutesOf(from) >= minutesOf(to)) return fail(res, 400, "روز یا ساعت درست نیست (ساعت پایان باید بعد از شروع باشد).");
    const e = { id: newId(6), day, service: clip(body.service, 120), from, to, kind, note: clip(body.note, 200), at: nowIso() };
    if (kind === "booked" && !body.force) { const c = clashes(s, e); if (c.length) return json(res, 409, { error: "این زمان آزاد نیست.", clashes: c }); }
    s.schedule.push(e);
    s.schedule = s.schedule.filter((x) => x.day >= addDays(tehranToday(), -60)); // keep two months of history
  }
  else if (method === "POST" && action === "schedule-template") {
    const dow = Number(body.dow), from = String(body.from || ""), to = String(body.to || "");
    if (!(dow >= 0 && dow <= 6) || !HHMM.test(from) || !HHMM.test(to) || minutesOf(from) >= minutesOf(to)) return fail(res, 400, "روز یا ساعت درست نیست (ساعت پایان باید بعد از شروع باشد).");
    s.scheduleTemplate.push({ id: newId(6), dow, service: clip(body.service, 120), from, to });
  }
  else if (method === "POST" && action === "schedule-template-time") {
    const x = s.scheduleTemplate.find((y) => y.id === String(body.id || "")), from = String(body.from || ""), to = String(body.to || "");
    if (!x) return fail(res, 404, "پیدا نشد.");
    if (!HHMM.test(from) || !HHMM.test(to) || minutesOf(from) >= minutesOf(to)) return fail(res, 400, "ساعت درست نیست (پایان باید بعد از شروع باشد).");
    Object.assign(x, { from, to });
  }
  else if (method === "DELETE" && action === "schedule-template" && sub) {
    const before = s.scheduleTemplate.length;
    s.scheduleTemplate = s.scheduleTemplate.filter((x) => x.id !== sub);
    if (s.scheduleTemplate.length === before) return fail(res, 404, "پیدا نشد.");
  }
  else if (method === "POST" && action === "schedule-template-auto") { s.scheduleTemplateAuto = !!body.on; s.templateFilledWeek = null; if (body.on) templateTick(); } // fills this week now if it is empty
  else if (method === "POST" && action === "schedule-apply-template") {
    const ws = isoDate(body.weekStart);
    if (!ws) return fail(res, 400, "هفته نامعتبر است.");
    if (!s.scheduleTemplate.length) return fail(res, 400, "اول الگوی هفتگی را بچینید.");
    if (!applyTemplate(s, ws)) return fail(res, 400, "ساعت‌های الگو از قبل در این هفته هست.");
  }
  else if (method === "POST" && action === "schedule-edit") {
    // a booking changed from its panel: day, time, service, customer name (hand-added only) and notes
    const id = String(body.id || ""), day = isoDate(body.day), from = String(body.from || ""), to = String(body.to || "");
    if (!day || !HHMM.test(from) || !HHMM.test(to) || minutesOf(from) >= minutesOf(to)) return fail(res, 400, "روز یا ساعت درست نیست (ساعت پایان باید بعد از شروع باشد).");
    const e = calendar(s).find((x) => x.id === id);
    if (!e || e.kind !== "booked") return fail(res, 404, "پیدا نشد.");
    const service = clip(body.service, 120), desc = clip(body.desc, 500);
    if (!body.force) { const c = clashes(s, { ...e, day, service, from, to }, id); if (c.length) return json(res, 409, { error: "این زمان آزاد نیست.", clashes: c }); }
    if (e.source === "dm") {
      const b = s.dmBookings[e.peer], at = new Date(day + "T" + from + ":00+03:30").toISOString();
      Object.assign(b, { appointmentAt: at, end: to, service, desc });
      const conv = s.conversations.find((x) => x.id === b.convId);
      if (conv) Object.assign(conv, { appointmentAt: at, appointmentTime: true, service });
    } else Object.assign(s.schedule.find((x) => x.id === id), { day, service, from, to, note: clip(body.note, 200), desc, at: nowIso() });
  }
  else if (method === "POST" && action === "schedule-time") {
    // a box's edges dragged in the weekly tab: new start and end on the same day (bookings checked for clashes)
    const id = String(body.id || ""), from = String(body.from || ""), to = String(body.to || "");
    if (!HHMM.test(from) || !HHMM.test(to) || minutesOf(from) >= minutesOf(to)) return fail(res, 400, "ساعت درست نیست (پایان باید بعد از شروع باشد).");
    const e = calendar(s).find((x) => x.id === id);
    if (!e) return fail(res, 404, "پیدا نشد.");
    if (e.kind === "booked" && !body.force) { const c = clashes(s, { ...e, from, to }, id); if (c.length) return json(res, 409, { error: "این زمان آزاد نیست.", clashes: c }); }
    if (e.source === "dm") {
      // a booking from a DM: move its appointment and keep the chosen end
      const b = s.dmBookings[e.peer], at = new Date(e.day + "T" + from + ":00+03:30").toISOString();
      b.appointmentAt = at; b.end = to;
      const conv = s.conversations.find((c) => c.id === b.convId);
      if (conv) { conv.appointmentAt = at; conv.appointmentTime = true; }
    } else Object.assign(s.schedule.find((x) => x.id === id), { from, to, at: nowIso() });
  }
  else if (method === "DELETE" && action === "schedule" && sub) {
    const before = s.schedule.length;
    s.schedule = s.schedule.filter((x) => x.id !== sub);
    if (s.schedule.length === before) return fail(res, 404, "پیدا نشد.");
  }
  else if (method === "POST" && action === "posts" && sub && parts[5] === "published") {
    if (!need("content")) return;
    const p = s.posts.find((x) => x.id === sub);
    if (!p) return fail(res, 404, "پست پیدا نشد.");
    p.publishedAt = body.published === false ? null : nowIso();
  }
  else if (method === "POST" && action === "inbox-send") {
    if (!need("results")) return;
    await sendManualReply(s, body.peer, body.text, "owner");
  }
  else if (method === "POST" && action === "inbox-draft") {
    if (!need("results")) return;
    if (quotaLeft(s, "dm") <= 0) throw quotaError("dm");
    const draft = await aiDraft(s, clip(body.peer, 80));
    useQuota(s, "dm"); save();
    return json(res, 200, draft);
  }
  else if (method === "POST" && action === "inbox-resolve") {
    if (!need("results")) return;
    resolveOwner(s, clip(body.peer, 80));
  }
  else if (method === "POST" && action === "inbox-photo-approve") {
    if (!need("results")) return;
    const peer = clip(body.peer, 80);
    if (!photoState(s, peer).sent) return fail(res, 400, "این مشتری عکسی نفرستاده است.");
    s.photoApprovals = { ...(s.photoApprovals || {}), [peer]: { at: nowIso() } };
    resolveOwner(s, peer);
    if (autoEnabled(s)) runAuto(s.id, peer, true).catch((e) => console.error("auto", e));
  }
  else if (method === "POST" && action === "inbox-booking") {
    if (!need("results")) return;
    const r = dmBooking(s, clip(body.peer, 80), body);
    if (r && r.clashes) return json(res, 409, { error: "این زمان آزاد نیست.", clashes: r.clashes });
    if (r) return fail(res, 400, r);
  }
  else if (method === "POST" && action === "analysis-request") {
    if (!need("analysis")) return;
    const nextAnalysis = analysisNextAt(s);
    if (nextAnalysis && Date.now() < Date.parse(nextAnalysis)) return fail(res, 429, weekLimitNote("تحلیل پیج", nextAnalysis));
    if (s.instagram && quotaLeft(s, "analysis") <= 0) throw quotaError("analysis");
    s.analysisRequestedAt = nowIso();
    if (s.instagram) { requestPageAnalysis(s); useQuota(s, "analysis"); }
  }
  else if (method === "POST" && action === "customers") {
    if (!need("customers")) return;
    const name = clip(body.name, 80).trim();
    if (!name) return fail(res, 400, "نام مشتری لازم است.");
    const existing = body.id && s.customers.find((c) => c.id === body.id);
    if (existing) Object.assign(existing, { name, phone: cleanPhone(body.phone), note: clip(body.note, 300) });
    else s.customers.push({ id: newId(5), name, phone: cleanPhone(body.phone), note: clip(body.note, 300), createdAt: nowIso() });
  }
  else if (method === "DELETE" && action === "customers" && sub) {
    if (!need("customers")) return;
    s.customers = s.customers.filter((c) => c.id !== sub);
    s.visits = s.visits.filter((v) => v.customerId !== sub);
    s.remindersSent = s.remindersSent.filter((r) => r.customerId !== sub);
  }
  else if (method === "POST" && action === "visits") {
    if (!need("customers")) return;
    if (!s.customers.some((c) => c.id === body.customerId)) return fail(res, 400, "مشتری پیدا نشد.");
    const date = isoDate(body.date);
    if (!date) return fail(res, 400, "تاریخ نامعتبر است.");
    const service = clip(body.service, 80).trim();
    if (!service) return fail(res, 400, "خدمت لازم است.");
    s.visits.push({ id: newId(5), customerId: body.customerId, service, date, at: nowIso() });
  }
  else if (method === "DELETE" && action === "visits" && sub) {
    if (!need("customers")) return;
    s.visits = s.visits.filter((v) => v.id !== sub);
  }
  else if (method === "POST" && action === "reminders-sent") {
    if (!need("customers")) return;
    if (!s.customers.some((c) => c.id === body.customerId)) return fail(res, 400, "مشتری پیدا نشد.");
    const kind = body.kind === "winback" ? "winback" : "reminder";
    s.remindersSent.push({ id: newId(5), customerId: body.customerId, kind, service: clip(body.service, 80), at: nowIso() });
  }
  else if (method === "POST" && action === "reminder-rules") {
    if (!need("customers")) return;
    const rules = (Array.isArray(body.rules) ? body.rules : []).slice(0, 30).map((r) => ({
      id: r.id || newId(5), service: clip(r.service, 80).trim(), days: Math.max(1, Math.min(730, Math.round(Number(r.days) || 0))),
      message: clip(r.message, 600) })).filter((r) => r.service && r.days);
    s.reminderRules = rules;
  }
  else return fail(res, 404, "Not found");
  save();
  return json(res, 200, salonView(s));
}

module.exports = { salonRoute };
