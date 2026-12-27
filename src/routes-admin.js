// Operator routes under /api/admin/... (HTTP Basic auth, brute-force lock) and
// the operator dashboard: urgent items and outside-service health, never
// carrying keys, tokens or message text.
"use strict";

const fs = require("fs");
const path = require("path");
const os = require("os");
const crypto = require("crypto");

const { ADMIN_PASSWORD, TRIAL_HOURS, BOXAPI_KEY, BOXAPI_SECRET, PUBLIC_URL, SITE_URL, AI_API_KEY, AI_BASE_URL, AI_MODEL, DM_MODEL, REPORT_MODEL } = require("./config");
const { newId, clip, nowIso, DAY, isoDate, send, json, fail, readBody } = require("./util");
const { liveClients, notifyDms } = require("./live");
const { db, normalize, save } = require("./db");
const { TOPICS, OUTCOMES, PLANS, FORMATS, status, featureOn } = require("./plans");
const { summary, DM_WINDOW_MS } = require("./analytics");
const { handbookText } = require("./handbook");
const { boxCall, currentBase } = require("./boxapi");
const { aiDraft, requestPageAnalysis, rivalAction, requestContentPlan, cleanAnalysis } = require("./ai");
const { receiveUpload, streamMedia } = require("./media");
const { connectUrl, requestProfile, sendManualReply, pushInbox } = require("./instagram");
const { publicMedia, adminView } = require("./views");

const adminFails = new Map(); // ip -> { count, at }
const ADMIN_FAIL_LIMIT = 10, ADMIN_LOCK_MS = 15 * 60000;
const clientIp = (req) => String(req.headers["x-real-ip"] || req.socket.remoteAddress || "");
function adminLocked(req) {
  const f = adminFails.get(clientIp(req));
  if (f && Date.now() - f.at > ADMIN_LOCK_MS) { adminFails.delete(clientIp(req)); return false; }
  return !!f && f.count >= ADMIN_FAIL_LIMIT;
}
function noteAdminFail(req) {
  if (!req.headers.authorization) return; // the browser's first request, before the password box
  const ip = clientIp(req), f = adminFails.get(ip) || { count: 0, at: 0 };
  adminFails.set(ip, { count: f.count + 1, at: Date.now() });
}
// ---------- admin dashboard ----------
// What needs a person now, and whether the outside services are healthy. Never carries keys, tokens or message text.
const SERVICE_CHECK_MS = 60000;
let serviceCheck = { at: 0, value: null };
async function reachable(url, headers) {
  try { const r = await fetch(url, { headers, signal: AbortSignal.timeout(8000) }); return r.ok; } catch (_) { return false; }
}
async function checkServices() {
  if (Date.now() - serviceCheck.at < SERVICE_CHECK_MS && serviceCheck.value) return serviceCheck.value;
  const [ai, box] = await Promise.all([
    AI_API_KEY ? reachable(AI_BASE_URL + "/models", { Authorization: "Bearer " + AI_API_KEY }) : false,
    BOXAPI_KEY ? Promise.race([boxCall("GET", "/service/info").then(() => true, () => false), new Promise((r) => setTimeout(r, 8000, false))]) : false]);
  serviceCheck = { at: Date.now(), value: { ai, box } };
  return serviceCheck.value;
}
function backupStatus() {
  try { return JSON.parse(fs.readFileSync(path.join(__dirname, "..", "backup-status.json"), "utf8")); } catch (_) { return null; }
}
function dashboardUrgent(now = Date.now()) {
  const items = [];
  const add = (level, s, text, at) => items.push({ level, salonId: s.id, salon: s.name, text, at: at || null });
  for (const s of Object.values(db.salons)) {
    const st = status(s);
    const recent = (s.actionLog || []).filter((x) => !x.success && now - Date.parse(x.at) < DAY);
    if (recent.length) add("bad", s, recent.length + " خطا در ۲۴ ساعت اخیر: " + [...new Set(recent.map((x) => x.type))].join("، "), recent[recent.length - 1].at);
    const failed = (s.inbox || []).filter((m) => m.failed && now - Date.parse(m.at) < DAY);
    if (failed.length) add("bad", s, failed.length + " پیام ارسال نشد", failed[failed.length - 1].at);
    const open = new Set((s.inbox || []).filter((m) => m.needsOwner && !m.needsOwner.resolvedAt).map((m) => m.peer));
    let closing = 0;
    for (const peer of open) {
      const last = Math.max(0, ...s.inbox.filter((m) => m.peer === peer && m.dir === "in" && m.kind === "dm").map((m) => Date.parse(m.at) || 0));
      const left = last + DM_WINDOW_MS - now;
      if (left > 0 && left < 6 * 3600000) closing++;
    }
    if (closing) add("bad", s, closing + " گفتگو تا ۶ ساعت دیگر از بازه جواب اینستاگرام خارج می‌شود");
    if (st === "trial" && Date.parse(s.trialEndsAt) - now < 3 * 3600000) add("warn", s, "تست تا کمتر از ۳ ساعت دیگر تمام می‌شود", s.trialEndsAt);
    if (s.instagram && featureOn(s, "results") && !(s.autoReply && s.autoReply.enabled)) add("warn", s, "پیج وصل است ولی پاسخ خودکار خاموش است");
    if ((st === "trial" || st === "active") && !s.instagram) add("warn", s, "پیج اینستاگرام وصل نیست");
  }
  return items.sort((x, y) => (x.level === y.level ? 0 : x.level === "bad" ? -1 : 1));
}
async function dashboard(now = Date.now()) {
  const services = await checkServices(), disk = fs.statfsSync(__dirname);
  const freeGb = disk.bavail * disk.bsize / 1073741824, totalGb = disk.blocks * disk.bsize / 1073741824;
  const hook = (db.webhookLog || []).slice(-1)[0], backup = backupStatus();
  const files = Object.values(db.salons).reduce((sum, s) => sum + (s.media || []).filter((m) => !m.removed).reduce((n, m) => n + (m.size || 0), 0), 0);
  const backupAge = backup ? now - Date.parse(backup.at) : Infinity;
  const hookAge = hook ? now - Date.parse(hook.at) : Infinity;
  const health = [
    { label: "سرویس AI", state: services.ai ? "ok" : "bad", note: services.ai ? "در دسترس" : "پاسخ نمی‌دهد" },
    { label: "BoxAPI", state: services.box ? "ok" : "bad", note: services.box ? "در دسترس" : "پاسخ نمی‌دهد" },
    { label: "Data API", state: db.lastDataOkAt ? "ok" : "warn", note: "آخرین درخواست موفق", at: db.lastDataOkAt || null },
    { label: "وب‌هوک اینستاگرام", state: hookAge < 2 * DAY ? "ok" : "warn", note: "آخرین رویداد", at: hook ? hook.at : null },
    { label: "پشتیبان", state: backup && backup.remote && backupAge < 26 * 3600000 ? "ok" : "bad", note: backup ? (backup.remote ? "ارسال به فضای ابری موفق" : "ارسال به فضای ابری ناموفق") : "وضعیتی ثبت نشده", at: backup ? backup.at : null },
    { label: "فضای دیسک", state: freeGb / totalGb < 0.15 ? "bad" : "ok", note: Math.round(freeGb) + " از " + Math.round(totalGb) + " گیگابایت آزاد" },
    { label: "حافظه سرور", state: os.freemem() / os.totalmem() < 0.05 ? "warn" : "ok", note: Math.round(os.freemem() / 1048576) + " مگابایت آزاد" },
    { label: "فایل‌های سالن‌ها", state: "ok", note: Math.round(files / 1048576) + " مگابایت" },
  ];
  const urgent = dashboardUrgent(now);
  for (const h of health) if (h.state === "bad") urgent.unshift({ level: "bad", salonId: null, salon: "سرور", text: h.label + ": " + h.note, at: h.at || null });
  return { at: new Date(now).toISOString(), urgent, health };
}

function adminAuthorized(req) {
  const h = req.headers.authorization || "";
  if (!h.startsWith("Basic ")) return false;
  const decoded = Buffer.from(h.slice(6), "base64").toString("utf8");
  const pass = Buffer.from(decoded.slice(decoded.indexOf(":") + 1));
  const want = Buffer.from(ADMIN_PASSWORD);
  return pass.length === want.length && crypto.timingSafeEqual(pass, want);
}
// ---------- admin routes ----------
async function adminRoute(req, res, url, parts) {
  const method = req.method;
  const id = parts[3];
  const s = id ? db.salons[id] : null;

  if (parts[2] === "dashboard" && method === "GET") return json(res, 200, await dashboard());
  if (parts[2] === "site-invites") {
    const view = () => db.siteInvites.map((x) => ({ id: x.id, name: x.name, at: x.at, link: SITE_URL + "/i/" + x.token }));
    if (method === "GET") return json(res, 200, view());
    if (method === "POST") {
      const name = clip((await readBody(req)).name, 80).trim();
      if (!name) return fail(res, 400, "نام شخص لازم است.");
      db.siteInvites.push({ id: newId(5), token: newId(16), name, at: nowIso() });
    } else if (method === "DELETE" && id) db.siteInvites = db.siteInvites.filter((x) => x.id !== id);
    else return fail(res, 404, "Not found");
    save();
    return json(res, 200, view());
  }

  if (parts[2] === "boxapi" && method === "GET") {
    const out = { configured: !!BOXAPI_KEY, secretConfigured: !!BOXAPI_SECRET, publicUrl: PUBLIC_URL, aiConfigured: !!AI_API_KEY, aiModel: AI_MODEL, dmModel: DM_MODEL, reportModel: REPORT_MODEL,
      webhookUrl: PUBLIC_URL ? PUBLIC_URL + "/webhooks/boxapi" : null, redirectUrl: PUBLIC_URL ? PUBLIC_URL + "/boxapi/connected" : null,
      unmatched: db.unmatched.slice(-20).reverse() };
    if (BOXAPI_KEY) {
      try {
        const info = await boxCall("GET", "/service/info");
        const d = info.data || {};
        out.base = currentBase(); out.domain = d.domain; out.loginRedirectUrl = d.login_redirect_url; out.hasLoginLink = !!d.instagram_oauth_url;
        out.plan = d.plan || null; out.accounts = (d.accounts || []).map((a) => ({ id: a.id, username: a.username, expiresAt: a.expires_at, isActive: a.is_active }));
      } catch (e) { out.error = e.message; }
    }
    return json(res, 200, out);
  }
  if (parts[2] === "salons" && !id) {
    if (method === "GET") {
      return json(res, 200, Object.values(db.salons)
        .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt))
        .map((x) => ({ id: x.id, name: x.name, token: x.token, plan: x.plan, status: status(x), trialEndsAt: x.trialEndsAt,
          summary: summary(x), newMedia: x.media.filter((m) => m.by === "salon" && !m.seen).length,
          needsOwner: new Set(x.inbox.filter((m) => m.needsOwner && !m.needsOwner.resolvedAt).map((m) => m.peer)).size,
          analysisRequested: !!x.analysisRequestedAt && (!x.analysis || Date.parse(x.analysisRequestedAt) > Date.parse(x.analysis.at)) })));
    }
    if (method === "POST") {
      const body = await readBody(req);
      const name = clip(body.name, 120).trim();
      if (!name) return fail(res, 400, "نام سالن لازم است.");
      const salon = normalize({ id: newId(6), token: newId(16), name, createdAt: nowIso(), trialStartedAt: null, trialEndsAt: null, plan: "trial" });
      db.salons[salon.id] = salon;
      save();
      return json(res, 200, adminView(salon));
    }
  }
  if (!s) return fail(res, 404, "سالن پیدا نشد.");
  const action = parts[4];
  const sub = parts[5];

  if (method === "GET" && !action) return json(res, 200, adminView(s));
  if (method === "GET" && action === "handbook.txt") return send(res, 200, "text/plain", handbookText(s));
  if (method === "GET" && action === "media" && sub) {
    const m = s.media.find((x) => x.id === sub);
    if (!m) return fail(res, 404, "فایل پیدا نشد.");
    if (m.by === "salon" && !m.seen) { m.seen = true; save(); }
    return streamMedia(res, m, url.searchParams.get("inline") === "1");
  }
  if (method === "POST" && action === "media") {
    const m = await receiveUpload(req, url, s, "operator");
    return json(res, 200, publicMedia(m));
  }

  const body = method === "POST" ? await readBody(req) : {};
  if (["rivals", "rival-report", "rivals-suggest"].includes(action)) {
    const r = await rivalAction(s, method, action, sub, body, res, false);
    if (r === true) return;
    if (r === false) return fail(res, 404, "Not found");
    save();
    return json(res, 200, adminView(s));
  }
  if (method === "POST" && action === "instagram") {
    if (sub === "connect-link") return json(res, 200, { url: await connectUrl(s) });
    if (sub === "disconnect") s.instagram = null;
    else if (sub === "link") {
      const accountId = clip(body.accountId, 80).trim();
      if (!accountId) return fail(res, 400, "account_id لازم است.");
      s.instagram = { accountId, username: clip(body.username, 60), connectedAt: nowIso() };
    } else return fail(res, 404, "Not found");
    save();
    return json(res, 200, adminView(s));
  }
  if (method === "POST" && action === "auto-reply") {
    s.autoReply = { enabled: !!body.enabled, changedAt: nowIso() };
    save();
    return json(res, 200, adminView(s));
  }
  if (method === "POST" && action === "contacts" && sub === "refresh") {
    const peers = [...new Set(s.inbox.filter((m) => m.dir === "in" && m.peer).map((m) => m.peer))];
    let asked = 0;
    for (const p of peers) {
      const c = s.contacts[p] || {};
      if (!c.username) { if (c.requestedAt) delete c.requestedAt; s.contacts[p] = c; requestProfile(s, p); asked++; }
    }
    save();
    return json(res, 200, { asked });
  }
  if (method === "POST" && action === "inbox" && sub === "resolve") {
    const peer = clip(body.peer, 80);
    for (const m of s.inbox) if (m.peer === peer && m.needsOwner) m.needsOwner.resolvedAt = nowIso();
    notifyDms(s);
    save();
    return json(res, 200, adminView(s));
  }
  if (method === "POST" && action === "inbox" && sub === "draft") {
    const peer = clip(body.peer, 80);
    if (!peer) return fail(res, 400, "گفتگو مشخص نیست.");
    return json(res, 200, await aiDraft(s, peer));
  }
  if (method === "POST" && action === "inbox") {
    if (!s.instagram) return fail(res, 400, "پیج اینستاگرام این سالن وصل نیست.");
    const text = clip(body.text, 1000).trim();
    if (!text) return fail(res, 400, "متن پیام خالی است.");
    if (sub === "send") {
      await sendManualReply(s, body.peer, text, "operator");
    } else if (sub === "reply-comment") {
      const commentId = clip(body.commentId, 80);
      if (!commentId) return fail(res, 400, "کامنت مشخص نیست.");
      const priv = !!body.private;
      await boxCall("POST", priv ? "/service/actions/private_reply" : "/service/actions/reply_comment", { account_id: s.instagram.accountId, comment_id: commentId, message: text });
      const c = s.inbox.find((m) => m.id === commentId);
      pushInbox(s, { id: "local-" + newId(6), at: nowIso(), dir: "out", kind: priv ? "dm" : "comment-reply", peer: c ? c.peer : "", replyTo: commentId, text, pending: true });
    } else return fail(res, 404, "Not found");
    save();
    return json(res, 200, adminView(s));
  }
  if (method === "POST" && action === "start") {
    const hours = Number(body.hours) > 0 ? Number(body.hours) : TRIAL_HOURS;
    s.trialStartedAt = nowIso();
    s.trialEndsAt = new Date(Date.now() + hours * 3600000).toISOString();
  } else if (method === "POST" && action === "extend") {
    const base = s.trialEndsAt ? Math.max(Date.parse(s.trialEndsAt), Date.now()) : Date.now();
    if (!s.trialStartedAt) s.trialStartedAt = nowIso();
    s.trialEndsAt = new Date(base + (Number(body.hours) || 24) * 3600000).toISOString();
  } else if (method === "POST" && action === "rotate-token") {
    s.token = newId(16);
    for (const r of liveClients.get(s.id) || []) r.end();
  } else if (method === "POST" && action === "plan") {
    if (!PLANS.includes(body.plan)) return fail(res, 400, "پلن نامعتبر است.");
    s.plan = body.plan;
  } else if (method === "POST" && action === "conversations") {
    const at = Date.parse(body.at);
    if (!Number.isFinite(at)) return fail(res, 400, "زمان پیام نامعتبر است.");
    if (!TOPICS.includes(body.topic) || !OUTCOMES.includes(body.outcome)) return fail(res, 400, "موضوع یا نتیجه نامعتبر است.");
    s.conversations.push({ id: newId(5), at: new Date(at).toISOString(),
      firstReplyMin: body.firstReplyMin === "" || body.firstReplyMin == null ? null : Math.max(0, Number(body.firstReplyMin) || 0),
      topic: body.topic, outcome: body.outcome, service: clip(body.service, 120),
      value: Math.max(0, Number(body.value) || 0), note: clip(body.note, 500) });
  } else if (method === "POST" && action === "notes") {
    const text = clip(body.text, 1000).trim();
    if (!text) return fail(res, 400, "متن گزارش خالی است.");
    s.dailyNotes.push({ id: newId(5), at: nowIso(), text });
  } else if (method === "POST" && action === "posts") {
    const caption = clip(body.caption, 4000).trim();
    const fileIds = (Array.isArray(body.fileIds) ? body.fileIds : []).filter((fid) => s.media.some((m) => m.id === fid));
    if (!caption && !fileIds.length) return fail(res, 400, "پست باید کپشن یا فایل داشته باشد.");
    s.posts.push({ id: newId(5), at: nowIso(), title: clip(body.title, 120), format: FORMATS.includes(body.format) ? body.format : "پست",
      caption, fileIds, scheduledFor: isoDate(body.scheduledFor), publishedAt: null });
  } else if (method === "POST" && action === "content-plan-auto") {
    requestContentPlan(s);
  } else if (method === "POST" && action === "content-plan") {
    // The editor has no fields for hook/why; keep them (and the auto tag) from the item being edited.
    s.contentPlan = (Array.isArray(body.items) ? body.items : []).slice(0, 31).map((it) => {
      const prev = (it.id && s.contentPlan.find((x) => x.id === it.id)) || {};
      return { id: it.id || newId(5), day: isoDate(it.day), format: FORMATS.includes(it.format) ? it.format : "پست",
        idea: clip(it.idea, 300), caption: clip(it.caption, 2000), shot: clip(it.shot, 500), cta: clip(it.cta, 200),
        ...(prev.hook ? { hook: prev.hook } : {}), ...(prev.why ? { why: prev.why } : {}), ...(prev.source ? { source: prev.source } : {}) };
    }).filter((it) => it.day && (it.idea || it.caption));
  } else if (method === "POST" && action === "tips") {
    const text = clip(body.text, 800).trim();
    if (!text) return fail(res, 400, "متن راهنما خالی است.");
    s.tips.push({ id: newId(5), at: nowIso(), text });
  } else if (method === "POST" && action === "analysis") {
    s.analysis = cleanAnalysis(body);
  } else if (method === "POST" && action === "analysis-auto") {
    requestPageAnalysis(s);
  } else if (method === "POST" && action === "competitors") {
    const name = clip(body.name, 80).trim();
    if (!name) return fail(res, 400, "نام رقیب لازم است.");
    s.competitors.push({ id: newId(5), at: nowIso(), name, handle: clip(body.handle, 80), followers: clip(body.followers, 40),
      postsPerWeek: clip(body.postsPerWeek, 40), whatWorks: clip(body.whatWorks, 800), offers: clip(body.offers, 500), lesson: clip(body.lesson, 500) });
  } else if (method === "DELETE" && sub && ["conversations", "notes", "posts", "tips", "competitors"].includes(action)) {
    const key = { conversations: "conversations", notes: "dailyNotes", posts: "posts", tips: "tips", competitors: "competitors" }[action];
    s[key] = s[key].filter((x) => x.id !== sub);
  } else {
    return fail(res, 404, "Not found");
  }
  save();
  return json(res, 200, adminView(s));
}

module.exports = { adminFails, ADMIN_FAIL_LIMIT, ADMIN_LOCK_MS, clientIp, adminLocked, noteAdminFail, SERVICE_CHECK_MS, serviceCheck, reachable, checkServices, backupStatus, dashboardUrgent, dashboard, adminAuthorized, adminRoute };
