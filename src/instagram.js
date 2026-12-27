// Instagram messaging: webhook ingestion with signature verification and event
// de-duplication, the auto-reply engine (AI decides, code enforces hard gates),
// manual and voice replies, page connect (OAuth) and the webhook endpoint.
"use strict";

const fs = require("fs");
const path = require("path");
const crypto = require("crypto");

const { BOXAPI_KEY, BOXAPI_SECRET, PUBLIC_URL, INBOX_MAX, AI_API_KEY } = require("./config");
const { newId, clip, nowIso, DAY, isoDate, readRaw, escapeHtml, send, json, fail } = require("./util");
const { notifyDms } = require("./live");
const { db, save } = require("./db");
const { TOPICS, quotaLeft, useQuota, status, featureOn } = require("./plans");
const { endOf, clashes } = require("./schedule");
const { DM_WINDOW_MS, windowEndsAt } = require("./analytics");
const { boxCall } = require("./boxapi");
const { photoState, OFFERS_TIME, aboutPhotoService, aiDraft, storePageData, unknownNumbers } = require("./ai");
const { VOICE_DIR, keepVoice } = require("./media");

async function connectUrl(s) {
  const info = await boxCall("GET", "/service/info");
  const login = info && info.data && info.data.instagram_oauth_url;
  if (!login) throw Object.assign(new Error("لینک ورود اینستاگرام در پاسخ BoxAPI نبود. دامنه و Redirect URL را در پنل BoxAPI بررسی کنید."), { status: 502 });
  const id = s.id + "-" + newId(4);
  db.pendingConnects[id] = { salonId: s.id, at: nowIso() };
  for (const [k, v] of Object.entries(db.pendingConnects)) if (Date.parse(v.at) < Date.now() - 2 * DAY) delete db.pendingConnects[k];
  save();
  return login + (login.includes("?") ? "&" : "?") + "id=" + encodeURIComponent(id);
}
// Customer usernames: BoxAPI's show_profile answers through the webhook (an action event), not inline.
function requestProfile(s, peer) {
  if (!s.instagram || !BOXAPI_KEY || !peer) return;
  const c = s.contacts[peer] || {};
  if (c.username && Date.now() - Date.parse(c.at || 0) < 7 * DAY) return;
  if (c.requestedAt && Date.now() - Date.parse(c.requestedAt) < 10 * 60000) return;
  s.contacts[peer] = { ...c, requestedAt: nowIso() };
  boxCall("POST", "/service/actions/show_profile", { account_id: s.instagram.accountId, sender_id: peer })
    .catch((e) => { s.actionLog.push({ at: nowIso(), type: "show_profile", success: false, error: clip(e.message, 300) }); });
}

function storeProfile(s, peer, p) {
  if (!peer || !p) return;
  const username = clip(p.username, 60).replace(/^@/, "");
  if (!username && !p.name) return;
  s.contacts[String(peer)] = { ...(s.contacts[String(peer)] || {}), username, name: clip(p.name, 80), at: nowIso() };
}
function checkCanSend(s, peer) {
  if (!s.instagram) throw Object.assign(new Error("پیج اینستاگرام این سالن وصل نیست."), { status: 400 });
  if (!peer || !s.inbox.some((m) => m.kind === "dm" && m.peer === peer && m.dir === "in")) throw Object.assign(new Error("گفتگو پیدا نشد."), { status: 400 });
  if (windowEndsAt(s, peer) <= Date.now()) throw Object.assign(new Error("بیش از ۲۴ ساعت از آخرین پیام مشتری گذشته و اینستاگرام اجازه ارسال نمی‌دهد. از خود اپ اینستاگرام جواب بدهید، یا صبر کنید مشتری دوباره پیام بدهد."), { status: 400 });
}
// "رزرو شد" on a DM chat: one conversation record (what the bookings, value and reply-time numbers count), linked to
// the chat so it can be undone. Returns an error message or null.
function dmBooking(s, peer, body) {
  const thread = s.inbox.filter((m) => m.kind === "dm" && m.peer === peer).sort((a, b) => Date.parse(a.at) - Date.parse(b.at));
  if (!thread.some((m) => m.dir === "in")) return "گفتگو پیدا نشد.";
  s.dmBookings = s.dmBookings || {};
  const prev = s.dmBookings[peer];
  if (body.cancel) {
    if (prev) { s.conversations = s.conversations.filter((c) => c.id !== prev.convId); delete s.dmBookings[peer]; }
    return null;
  }
  const toman = (x) => Math.max(0, Math.round(Number(String(x || "").replace(/[۰-۹]/g, (d) => "۰۱۲۳۴۵۶۷۸۹".indexOf(d)).replace(/[^\d]/g, "")) || 0));
  const value = toman(body.value), deposit = toman(body.deposit); // value: the service price (from the handbook); deposit: what the customer paid
  // appointment: a Gregorian date and a Tehran time, both optional
  const day = isoDate(body.date), time = /^([01]\d|2[0-3]):[0-5]\d$/.test(String(body.time || "")) ? body.time : "";
  const appointmentAt = day ? new Date(day + "T" + (time || "12:00") + ":00+03:30").toISOString() : null;
  // the time must be free in the schedule; the owner can confirm a clash and book anyway (force)
  if (day && time && !body.force) {
    const c = clashes(s, { day, service: clip(body.service, 120), from: time, to: endOf(s, body.service, time) }, "dm-" + peer);
    if (c.length) return { clashes: c };
  }
  const firstIn = thread.find((m) => m.dir === "in");
  const firstOut = thread.find((m) => m.dir === "out" && Date.parse(m.at) >= Date.parse(firstIn.at));
  const topic = [...thread].reverse().find((m) => m.topic);
  const conv = { id: prev ? prev.convId : newId(5), at: firstIn.at, firstReplyMin: firstOut ? Math.round((Date.parse(firstOut.at) - Date.parse(firstIn.at)) / 60000) : null,
    topic: TOPICS.includes(topic && topic.topic) ? topic.topic : "رزرو", outcome: "رزرو", service: clip(body.service, 120), value, deposit, appointmentAt, appointmentTime: !!time, note: "ثبت از دایرکت", peer };
  s.conversations = [...s.conversations.filter((c) => c.id !== conv.id), conv];
  s.dmBookings[peer] = { at: nowIso(), convId: conv.id, service: conv.service, value, deposit, appointmentAt };
  resolveOwner(s, peer); // a confirmed booking needs nothing more from the owner in this chat
  return null;
}
function resolveOwner(s, peer) {
  for (const m of s.inbox) if (m.peer === peer && m.needsOwner && !m.needsOwner.resolvedAt) m.needsOwner.resolvedAt = nowIso();
  notifyDms(s);
}
async function sendManualReply(s, peer, text, by) {
  text = clip(text, 1000).trim();
  if (!text) throw Object.assign(new Error("متن پیام خالی است."), { status: 400 });
  peer = clip(peer, 80);
  checkCanSend(s, peer);
  await boxCall("POST", "/service/actions/send_message", { account_id: s.instagram.accountId, recipient_id: peer, message: text });
  pushInbox(s, { id: "local-" + newId(6), at: nowIso(), dir: "out", kind: "dm", peer, text, pending: true, by });
  resolveOwner(s, peer);
  save();
}
async function sendVoice(s, peer, buf, by) {
  peer = clip(peer, 80);
  checkCanSend(s, peer);
  if (!PUBLIC_URL.startsWith("https://")) throw Object.assign(new Error("PUBLIC_URL باید https باشد تا اینستاگرام بتواند ویس را بردارد."), { status: 503 });
  // Only plain PCM WAV from the panel's recorder ("RIFF....WAVE").
  if (buf.length < 44 || buf.toString("ascii", 0, 4) !== "RIFF" || buf.toString("ascii", 8, 12) !== "WAVE") throw Object.assign(new Error("فایل صوتی نامعتبر است."), { status: 400 });
  const name = crypto.randomBytes(16).toString("hex") + ".wav";
  fs.writeFileSync(path.join(VOICE_DIR, name), buf);
  const url = PUBLIC_URL + "/v/" + name;
  try {
    await boxCall("POST", "/service/actions/send_attachment", { account_id: s.instagram.accountId, recipient_id: peer, attachment_type: "audio", url });
  } catch (e) { fs.rm(path.join(VOICE_DIR, name), { force: true }, () => {}); throw e; }
  pushInbox(s, { id: "local-" + newId(6), at: nowIso(), dir: "out", kind: "dm", peer, text: "", attachments: [{ type: "audio", local: name }], voiceUrl: url, pending: true, by });
  resolveOwner(s, peer);
  save();
}
// ---------- automatic replies ----------
// One AI call decides send vs owner; code then applies hard gates. Nothing here is an open-ended agent.
const AUTO_DELAY_MS = Number(process.env.AUTO_DELAY_MS) || 20000;      // wait for the customer to finish typing
const AUTO_MAX_PER_HOUR = Number(process.env.AUTO_MAX_PER_HOUR) || 6;  // per customer
const HUMAN_PAUSE_MS = Number(process.env.HUMAN_PAUSE_MS) || 10 * 60000; // a human reply pauses auto in that chat; unanswered messages get the AI after it
const SENDABLE_STATUS = ["در حال گفتگو", "پیشنهاد نوبت", "پیگیری فردا"];
// A chat handed to the owner stays with the owner for this long; after it, a new customer message gets the AI again
// (the old handover stays on the owner's list until marked answered).
const OWNER_HOLD_MS = Number(process.env.OWNER_HOLD_MS) || 12 * 3600000;
const HOLD_REASON = "گفتگو دست صاحب سالن است";
const autoTimers = new Map();

// The handovers in a chat that are still open and within the hold, newest first. Messages flagged only because the
// chat was on hold don't count: they would keep extending the hold while the customer keeps writing.
function activeHandovers(thread, now = Date.now()) {
  return thread.filter((m) => m.needsOwner && !m.needsOwner.resolvedAt && m.needsOwner.reason !== HOLD_REASON && now - Date.parse(m.needsOwner.at || m.at) < OWNER_HOLD_MS)
    .sort((a, b) => Date.parse(b.needsOwner.at || b.at) - Date.parse(a.needsOwner.at || a.at));
}

function autoEnabled(s) {
  return !!(s.autoReply && s.autoReply.enabled) && !!s.instagram && !!AI_API_KEY && featureOn(s, "results");
}

function scheduleAuto(s, peer, delay = AUTO_DELAY_MS) {
  const key = s.id + "|" + peer;
  clearTimeout(autoTimers.get(key));
  autoTimers.set(key, setTimeout(() => { autoTimers.delete(key); runAuto(s.id, peer).catch((e) => console.error("auto", e)); }, delay));
}

// Timers live in memory: after a restart, pick up chats whose latest message is a customer's and still recent.
function resumeAuto() {
  for (const s of Object.values(db.salons)) {
    if (!autoEnabled(s)) continue;
    const latest = {};
    for (const m of s.inbox) if (m.kind === "dm" && m.peer && (!latest[m.peer] || Date.parse(m.at) >= Date.parse(latest[m.peer].at))) latest[m.peer] = m;
    for (const [peer, m] of Object.entries(latest)) {
      if (m.dir !== "in") continue;
      // Held only because of an old handover whose hold has run out: give it to the AI now (Instagram's 24h window permitting).
      if (m.needsOwner && !m.needsOwner.resolvedAt && m.needsOwner.reason === HOLD_REASON && Date.now() - Date.parse(m.at) < DM_WINDOW_MS
        && !activeHandovers(s.inbox.filter((x) => x.kind === "dm" && x.peer === peer)).length) { delete m.needsOwner; scheduleAuto(s, peer); continue; }
      if (!m.needsOwner && Date.now() - Date.parse(m.at) < HUMAN_PAUSE_MS + 20 * 60000) scheduleAuto(s, peer);
    }
  }
}

// A long reason from the model would be cut mid-word and repeat the note, so the note carries the details.
function shortReason(reason, note) {
  const r = String(reason || "نیاز به صاحب سالن").trim();
  if (r.length <= 50) return r;
  return note ? "نیاز به بررسی" : r.slice(0, 50).replace(/\s+\S*$/, "") + "…";
}
function flagOwner(s, peer, reason, extra) {
  const lastIn = [...s.inbox].reverse().find((m) => m.kind === "dm" && m.peer === peer && m.dir === "in");
  if (lastIn) lastIn.needsOwner = { reason: shortReason(reason, extra), note: clip(extra || "", 500), at: nowIso() };
  notifyDms(s);
}

// force: the owner just approved the customer's photo, so Yara continues the chat even if it was handed over.
async function runAuto(salonId, peer, force = false) {
  const s = db.salons[salonId];
  if (!s || !autoEnabled(s)) return;
  const thread = s.inbox.filter((m) => m.kind === "dm" && m.peer === peer && !m.deleted).sort((a, b) => Date.parse(a.at) - Date.parse(b.at));
  const last = thread[thread.length - 1];
  if (!last || (!force && (last.dir !== "in" || last.needsOwner))) return;   // already answered or already handed over
  if (windowEndsAt(s, peer) <= Date.now()) return;                           // too late for Instagram to accept a reply
  // A chat handed to the owner stays with the owner until someone marks it resolved, or for OWNER_HOLD_MS
  // (the owner may answer from the Instagram app, which BoxAPI does not report back).
  if (!force && activeHandovers(thread).length) { flagOwner(s, peer, HOLD_REASON); save(); return; }
  // Older handovers nobody marked answered: the AI answers the new message, told what is still open.
  const stale = thread.filter((m) => m.needsOwner && !m.needsOwner.resolvedAt && m.needsOwner.reason !== HOLD_REASON && m !== last);
  const handoverNote = stale.length ? "این گفتگو قبلاً به صاحب سالن سپرده شده و صاحب سالن هنوز جوابش را ثبت نکرده:\n" +
    stale.slice(-3).map((m) => `- پیام مشتری: «${clip(m.text, 120)}» | دلیل: ${m.needsOwner.reason}${m.needsOwner.note ? " | یادداشت: " + clip(m.needsOwner.note, 200) : ""}`).join("\n") +
    "\nبه پیام تازه مشتری جواب بده. درباره آن موضوع باز قبلی چیزی قول نده یا جواب قطعی نده؛ اگر مشتری دوباره همان را پرسید، به صاحب سالن بسپار." : "";
  const now = Date.now();
  // A person replied recently: wait, and answer when the pause ends if nobody has replied by then.
  const lastHuman = thread.filter((m) => m.dir === "out" && !m.auto).reduce((a, m) => Math.max(a, Date.parse(m.at) || 0), 0);
  if (!force && now - lastHuman < HUMAN_PAUSE_MS) { scheduleAuto(s, peer, lastHuman + HUMAN_PAUSE_MS - now + 500); return; }
  const sentLastHour = thread.filter((m) => m.dir === "out" && m.auto && now - Date.parse(m.at) < 3600000).length;
  if (sentLastHour >= AUTO_MAX_PER_HOUR) { flagOwner(s, peer, "سقف پاسخ خودکار"); save(); return; }
  if (!force && last.attachments && last.attachments.length && !last.text) { flagOwner(s, peer, "پیوست (عکس، صدا یا ویدیو)"); save(); return; }
  if (quotaLeft(s, "dm") <= 0) { flagOwner(s, peer, "سهمیه پاسخ خودکار تمام شد", "سهمیه پاسخ خودکار این ماه تمام شده است. برای ادامه پاسخ خودکار، پلن را ارتقا دهید."); save(); return; }
  let d;
  try { d = await aiDraft(s, peer, force ? "صاحب سالن عکس مشتری را تأیید کرد. حالا برای همان خدمت ساعت خالی پیشنهاد بده." : handoverNote); useQuota(s, "dm"); }
  catch (e) { flagOwner(s, peer, "خطای AI", e.message); s.actionLog.push({ at: nowIso(), type: "auto.ai", success: false, error: clip(e.message, 300) }); save(); return; }
  // Hard gates on top of the AI's own decision.
  // "partial": the known part is sent and the chat is handed to the owner with the note.
  const strange = unknownNumbers(s, d.reply);
  if (strange.length) { d.reason = "عدد خارج از دفترچه"; d.groupNote = clip(("جواب پیشنهادی AI عددی داشت که در دفترچه نیست (" + strange.join("، ") + ")؛ فرستاده نشد. " + d.groupNote).trim(), 500); }
  // Whatever the model wrote, no time goes out for a photo service before the owner approved the photo.
  const tooEarly = OFFERS_TIME.test(d.reply) && !photoState(s, peer).approved && aboutPhotoService(s, peer, d);
  if (tooEarly) { d.reason = "نوبت قبل از تأیید عکس"; d.groupNote = "این خدمت نیاز به عکس دارد. اول عکس مشتری را ببینید و تأیید کنید."; }
  const sendable = !!d.reply.trim() && SENDABLE_STATUS.includes(d.status) && !strange.length && !tooEarly;
  const ok = sendable && ((d.decision === "send" && !d.groupNote.trim()) || (d.decision === "partial" && !!d.groupNote.trim()));
  const fresh = s.inbox.filter((m) => m.kind === "dm" && m.peer === peer && !m.deleted).sort((a, b) => Date.parse(a.at) - Date.parse(b.at));
  if (fresh[fresh.length - 1] !== last) return;                               // something new arrived meanwhile; a new run is scheduled
  // The panel labels and groups chats by these (topic chip, "near booking").
  Object.assign(last, { topic: d.topic, aiStatus: d.status, ...(d.service ? { service: d.service } : {}) });
  if (!ok) {
    flagOwner(s, peer, d.reason || (d.decision === "owner" ? "نیاز به صاحب سالن" : "نیاز به بررسی"), d.groupNote);
    s.actionLog.push({ at: nowIso(), type: "auto.owner", success: true, error: null });
    s.actionLog = s.actionLog.slice(-50);
    save();
    return;
  }
  try {
    await boxCall("POST", "/service/actions/send_message", { account_id: s.instagram.accountId, recipient_id: peer, message: d.reply });
    pushInbox(s, { id: "local-" + newId(6), at: nowIso(), dir: "out", kind: "dm", peer, text: d.reply, pending: true, auto: true, topic: d.topic, service: d.service, aiStatus: d.status });
    if (d.decision === "partial") {
      flagOwner(s, peer, d.reason || "پیگیری صاحب سالن", d.groupNote);
      s.actionLog.push({ at: nowIso(), type: "auto.partial", success: true, error: null });
      s.actionLog = s.actionLog.slice(-50);
    }
  } catch (e) {
    flagOwner(s, peer, "ارسال خودکار ناموفق", e.message);
  }
  save();
}
// ---------- BoxAPI webhook ----------
const seenEvents = new Set();
function verifySignature(req, raw) {
  const sig = String(req.headers["x-boxapi-signature"] || "");
  const ts = String(req.headers["x-boxapi-timestamp"] || "");
  if (!sig || !/^\d+$/.test(ts) || Math.abs(Date.now() / 1000 - Number(ts)) > 300) return false;
  const digest = "sha256=" + crypto.createHmac("sha256", BOXAPI_SECRET).update(ts + ".").update(raw).digest("hex");
  const a = Buffer.from(digest), b = Buffer.from(sig);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

function pushInbox(s, msg) {
  if (msg.id && s.inbox.some((m) => m.id === msg.id)) return;
  s.inbox.push(msg);
  if (s.inbox.length > INBOX_MAX) s.inbox.splice(0, s.inbox.length - INBOX_MAX);
  notifyDms(s);
}
function ingestEvent(evt) {
  const type = String(evt.event_type || "");
  const s = Object.values(db.salons).find((x) => x.instagram && evt.account_id && x.instagram.accountId === evt.account_id);
  if (!s) {
    db.unmatched.push({ at: nowIso(), type, accountId: evt.account_id || null });
    db.unmatched = db.unmatched.slice(-50);
    return;
  }
  const data = evt.data || {};
  // Messages may come as data.messaging[] or Meta-style data.entry[].messaging[].
  const entries = Array.isArray(data.entry) ? data.entry : [];
  const messaging = [...(Array.isArray(data.messaging) ? data.messaging : []), ...entries.flatMap((e) => (Array.isArray(e.messaging) ? e.messaging : []))];
  // What BoxAPI actually sends (seen live): a single event directly in data, e.g. data.sender / data.message.
  if (!messaging.length && (data.sender || data.message || data.postback)) messaging.push(data);
  const changes = [...(Array.isArray(data.changes) ? data.changes : []), ...entries.flatMap((e) => (Array.isArray(e.changes) ? e.changes : []))];
  if (type.startsWith("action.")) {
    const error = data.error ? clip(JSON.stringify(data.error), 300) : null;
    s.actionLog.push({ at: nowIso(), type, success: !!data.success, error });
    s.actionLog = s.actionLog.slice(-50);
    const rq = data.request || {};
    if (/get_profile|list_posts/.test(type)) {
      if (data.success !== false && data.result) storePageData(s, type, data.result);
    } else if (/profile/.test(type) && data.success !== false) {
      const r = data.result || {};
      storeProfile(s, rq.sender_id || r.id || r.sender_id, r.username || r.name ? r : (r.data || r.profile || {}));
    }
    // BoxAPI confirms sends with an action event (no echo): settle the matching pending message.
    const pending = s.inbox.find((x) => x.pending && x.dir === "out" && (rq.url ? x.voiceUrl === rq.url : x.text === rq.message) &&
      ((rq.recipient_id && x.peer === String(rq.recipient_id)) || (rq.comment_id && x.replyTo === String(rq.comment_id))));
    if (pending) {
      pending.pending = false;
      if (data.success) { if (data.result && data.result.message_id) pending.id = String(data.result.message_id); }
      else { pending.failed = true; pending.error = error; }
    }
  } else if (/messag|postback/.test(type) || messaging.length) {
    for (const m of messaging) {
      const msg = m.message || {};
      // The customer took a message back: its words go, and Yara no longer answers it. The bubble stays, marked deleted.
      if (msg.is_deleted) {
        const gone = s.inbox.find((x) => x.id === msg.mid && x.kind === "dm");
        if (gone) {
          Object.assign(gone, { deleted: true, text: "", attachments: [] });
          if (gone.needsOwner && !gone.needsOwner.resolvedAt) gone.needsOwner.resolvedAt = nowIso();
          notifyDms(s);
        }
        continue;
      }
      // Instagram's edit event, when BoxAPI passes it on (not in its docs yet): the new words replace the old ones.
      const edit = m.message_edit || (msg.is_edited ? msg : null);
      if (edit) {
        const changed = s.inbox.find((x) => x.id === edit.mid && x.kind === "dm" && x.dir === "in");
        if (changed) {
          Object.assign(changed, { text: clip(edit.text, 2000), edited: true });
          notifyDms(s);
          if (autoEnabled(s)) scheduleAuto(s, changed.peer);
        }
        continue;
      }
      const echo = !!msg.is_echo;
      const peer = String((echo ? m.recipient && m.recipient.id : m.sender && m.sender.id) || "");
      let text = clip(msg.text, 2000);
      if (m.postback) text = "[دکمه] " + clip(m.postback.title || m.postback.payload, 200);
      const attachments = (Array.isArray(msg.attachments) ? msg.attachments : []).slice(0, 10)
        .map((a) => ({ type: clip(a.type, 30), url: clip(a.payload && a.payload.url, 2000) }));
      const at = new Date(Number(m.timestamp) || Date.now()).toISOString();
      if (echo) {
        const pending = s.inbox.find((x) => x.pending && x.dir === "out" && x.peer === peer && x.text === text);
        if (pending) { pending.pending = false; pending.id = msg.mid || pending.id; continue; }
      }
      const before = s.inbox.length;
      pushInbox(s, { id: msg.mid || "m-" + newId(6), at, dir: echo ? "out" : "in", kind: "dm", peer, text, attachments });
      if (!echo && s.inbox.length > before) {
        requestProfile(s, peer);
        const voices = attachments.filter((a) => a.type === "audio");
        voices.forEach(keepVoice);
        // Replies to a voice message are always the owner's: the AI does not listen to audio.
        if (voices.length) flagOwner(s, peer, "ویس مشتری");
        else if (autoEnabled(s)) scheduleAuto(s, peer);
      }
    }
  } else if (/comment|mention/.test(type) || changes.length) {
    const v = (changes[0] && changes[0].value) || data.value || data;
    const from = v.from || {};
    if (from.id && from.username) storeProfile(s, from.id, from);
    pushInbox(s, { id: String(v.id || v.comment_id || "c-" + newId(6)), at: nowIso(), dir: "in", kind: /mention/.test(type) ? "mention" : "comment",
      peer: String(from.id || ""), peerName: clip(from.username, 60), text: clip(v.text, 2000), mediaId: clip(v.media && v.media.id, 60),
      raw: v.text ? undefined : clip(JSON.stringify(v), 600) });
  } else if (type.startsWith("action.")) {
    s.actionLog.push({ at: nowIso(), type, success: !!data.success, error: data.error ? clip(JSON.stringify(data.error), 300) : null });
    s.actionLog = s.actionLog.slice(-50);
  }
}
async function webhookRoute(req, res) {
  if (req.method === "GET") return send(res, 200, "text/plain", "ok");
  if (!BOXAPI_SECRET) return fail(res, 503, "webhook secret not configured");
  const raw = await readRaw(req, 1024 * 1024);
  if (!verifySignature(req, raw)) return fail(res, 401, "bad signature");
  let evt;
  try { evt = JSON.parse(raw.toString("utf8")); } catch (_) { return fail(res, 400, "bad json"); }
  const eid = String(evt.event_id || "");
  if (eid && seenEvents.has(eid)) return json(res, 200, { ok: true, duplicate: true });
  if (eid) { seenEvents.add(eid); if (seenEvents.size > 5000) seenEvents.delete(seenEvents.values().next().value); }
  // Keep the last few raw webhooks for the operator to debug unexpected shapes.
  if (!Array.isArray(db.webhookLog)) db.webhookLog = [];
  db.webhookLog.push({ at: nowIso(), type: String(evt.event_type || ""), raw: clip(raw.toString("utf8"), 4000) });
  db.webhookLog = db.webhookLog.slice(-20);
  ingestEvent(evt);
  save();
  return json(res, 200, { ok: true });
}
function connectedPage(res, ok, title, text, link) {
  const html = `<!doctype html><html lang="fa" dir="rtl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${title}</title>
<style>body{margin:0;font-family:Vazirmatn,Tahoma,sans-serif;background:#f7f4f8;color:#2a1b2e;display:grid;place-items:center;min-height:100vh;padding:16px}
.c{background:#fff;border:1px solid #e5dbe6;border-radius:14px;padding:28px;max-width:420px;text-align:center;line-height:1.8}
a{display:inline-block;margin-top:14px;background:#7b3fa0;color:#fff;padding:10px 18px;border-radius:10px;text-decoration:none;font-weight:700}
h1{font-size:20px;margin:0 0 8px;color:${ok ? "#1f7a5c" : "#b3263c"}}</style></head>
<body><div class="c"><h1>${title}</h1><p>${text}</p>${link ? `<a href="${link}">برگشت به پنل یارا</a>` : ""}</div></body></html>`;
  send(res, 200, "text/html", html);
}
function oauthReturn(req, res, url) {
  const q = url.searchParams;
  const pending = db.pendingConnects[q.get("id") || ""];
  const s = pending && db.salons[pending.salonId];
  if (q.get("status") !== "success" || !q.get("account_id")) {
    return connectedPage(res, false, "اتصال انجام نشد", escapeHtml(q.get("message") || "ورود به اینستاگرام کامل نشد. دوباره امتحان کنید."), s ? "/s/" + s.token : "");
  }
  if (!s) {
    db.unmatched.push({ at: nowIso(), type: "oauth", accountId: q.get("account_id"), username: q.get("username") });
    db.unmatched = db.unmatched.slice(-50);
    save();
    return connectedPage(res, true, "پیج وصل شد", "پیج @" + escapeHtml(q.get("username") || "") + " وصل شد. تیم یارا آن را به پنل شما اضافه می‌کند.", "");
  }
  s.instagram = { accountId: clip(q.get("account_id"), 80), username: clip(q.get("username"), 60), connectedAt: nowIso() };
  delete db.pendingConnects[q.get("id")];
  save();
  return connectedPage(res, true, "پیج وصل شد", "پیج @" + escapeHtml(s.instagram.username) + " به پنل یارا وصل شد. از این به بعد پیام‌های دایرکت مستقیم به تیم یارا می‌رسد.", "/s/" + s.token);
}

module.exports = { connectUrl, requestProfile, storeProfile, checkCanSend, dmBooking, resolveOwner, sendManualReply, sendVoice, AUTO_DELAY_MS, AUTO_MAX_PER_HOUR, HUMAN_PAUSE_MS, SENDABLE_STATUS, OWNER_HOLD_MS, HOLD_REASON, autoTimers, activeHandovers, autoEnabled, scheduleAuto, resumeAuto, shortReason, flagOwner, runAuto, seenEvents, verifySignature, pushInbox, ingestEvent, webhookRoute, connectedPage, oauthReturn };
