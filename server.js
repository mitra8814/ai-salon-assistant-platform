// AI Salon Assistant Platform (Yara) — each salon gets a private link to its panel
// (trial, then plans), and the operator runs everything from an admin page.
// Node 18+, zero runtime dependencies. Data lives in data.json, uploaded media in
// uploads/, configuration in .env (see .env.example).
//
// Entry point: boots the HTTP server and routes requests. Domain logic lives in
// src/ — see README.md for the module map.
"use strict";

const http = require("http");
const fs = require("fs");
const path = require("path");

const { ADMIN_PASSWORD, PORT, SITE_OPEN } = require("./src/config");
const { parseJsonLoose, cleanHandle, send, fail } = require("./src/util");
const { db, salonByToken } = require("./src/db");
const { planLimits, usageOf, quotaLeft, status, featureOn } = require("./src/plans");
const { templateTick } = require("./src/schedule");
const { dailyReport, dailyTick, summary, reminders, monthlyReport } = require("./src/analytics");
const { handbookText } = require("./src/handbook");
const { DM_SYSTEM_PROMPT, customerGreeted, photoState, OFFERS_TIME, aboutPhotoService, aiDraft, pageStats, aiAnalysis, buildRivalReport, dayInfo, planContext, buildContentPlan, contentChecks, fitTodayIdeas, contentTick, unknownNumbers } = require("./src/ai");
const { serveVoice, photoFormat, cleanupMedia } = require("./src/media");
const { SENDABLE_STATUS, resumeAuto, shortReason, webhookRoute, oauthReturn } = require("./src/instagram");
const { PAGES, ASSETS } = require("./src/pages");
const { salonRoute } = require("./src/routes-salon");
const { adminFails, clientIp, adminLocked, noteAdminFail, adminAuthorized, adminRoute } = require("./src/routes-admin");

// The public site is invite-only unless SITE_OPEN=1: each person gets a link from the admin panel, which sets a cookie.
// Removing the invite locks that person out at once. Salon panels, the admin panel and the webhook don't depend on this.
const SITE_COOKIE = "yara_site";
const siteToken = (req) => { const m = String(req.headers.cookie || "").match(new RegExp("(?:^|;\\s*)" + SITE_COOKIE + "=([0-9a-f]+)")); return m ? m[1] : null; };
const SITE_COOKIE_SECONDS = 365 * 24 * 3600;
const liveInvite = (token) => db.siteInvites.find((x) => x.token === token);
const siteAllowed = (req) => SITE_OPEN || !!liveInvite(siteToken(req));
function closedSite(res) {
  send(res, 403, "text/html", '<!doctype html><html lang="fa" dir="rtl"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>یارا</title><body style="margin:0;min-height:100vh;display:grid;place-items:center;font-family:Tahoma,sans-serif;background:#f6f6f8;color:#17161c"><p>این سایت فعلاً خصوصی است.</p></body></html>', { "X-Robots-Tag": "noindex, nofollow" });
}

async function handle(req, res) {
  const url = new URL(req.url, "http://localhost");
  const parts = url.pathname.split("/").filter(Boolean);

  if (url.pathname === "/webhooks/boxapi") return webhookRoute(req, res);
  if (parts[0] === "v" && parts.length === 2 && req.method === "GET") return serveVoice(res, parts[1]);
  // The panel's font is served from here, not Google: a slow or blocked Google Fonts in Iran kept the page blank.
  if (parts[0] === "fonts" && parts.length === 2 && req.method === "GET" && /^Vazirmatn-(Regular|Medium|Bold|ExtraBold)\.woff2$/.test(parts[1])) {
    return fs.readFile(path.join(__dirname, "public", "fonts", parts[1]), (err, buf) => err ? send(res, 404, "text/plain", "Not found")
      : send(res, 200, "font/woff2", buf, { "Content-Type": "font/woff2", "Cache-Control": "public, max-age=2592000, immutable" }));
  }
  // Extracted page assets, immutable while their version query stays the same.
  if (parts[0] === "assets" && parts.length === 3 && req.method === "GET" && /^(css|js)$/.test(parts[1]) && /^[\w.-]+\.(css|js)$/.test(parts[2])) {
    const key = parts[1] + "/" + parts[2];
    if (!ASSETS[key]) return send(res, 404, "text/plain", "Not found");
    return send(res, 200, parts[1] === "css" ? "text/css" : "application/javascript", ASSETS[key], { "Cache-Control": "public, max-age=31536000, immutable" });
  }
  if (url.pathname === "/boxapi/connected" && req.method === "GET") return oauthReturn(req, res, url);
  if (parts[0] === "s" && parts.length === 2 && req.method === "GET") {
    if (!salonByToken(parts[1])) return send(res, 404, "text/plain", "این لینک معتبر نیست.");
    return send(res, 200, "text/html", PAGES["salon.html"]);
  }
  if (parts[0] === "api" && parts[1] === "s" && parts[2]) {
    const s = salonByToken(parts[2]);
    if (!s) return fail(res, 404, "لینک معتبر نیست.");
    return salonRoute(req, res, url, s, parts);
  }
  if (parts[0] === "admin" || (parts[0] === "api" && parts[1] === "admin")) {
    if (adminLocked(req)) return fail(res, 429, "تلاش‌های ناموفق زیاد بود. ۱۵ دقیقه دیگر دوباره امتحان کنید.");
    if (!adminAuthorized(req)) {
      noteAdminFail(req);
      res.writeHead(401, { "WWW-Authenticate": 'Basic realm="yara-admin", charset="UTF-8"' });
      return res.end("Password required");
    }
    adminFails.delete(clientIp(req));
    if (parts[0] === "admin") return send(res, 200, "text/html", PAGES["admin.html"]);
    return adminRoute(req, res, url, parts);
  }
  if (parts[0] === "i" && parts.length === 2 && req.method === "GET") {
    if (!liveInvite(parts[1])) return closedSite(res);
    const secure = req.headers["x-forwarded-proto"] === "https" ? "; Secure" : "";
    res.writeHead(302, { Location: "/", "Cache-Control": "no-store", "Set-Cookie": SITE_COOKIE + "=" + parts[1] + "; Path=/; Max-Age=" + SITE_COOKIE_SECONDS + "; HttpOnly; SameSite=Lax" + secure });
    return res.end();
  }
  if ((url.pathname === "/" || url.pathname === "/privacy" || parts[0] === "shots") && !siteAllowed(req)) return closedSite(res);
  if (url.pathname === "/") return send(res, 200, "text/html", PAGES["index.html"]);
  if (url.pathname === "/privacy") return send(res, 200, "text/html", PAGES["privacy.html"]);
  if ((url.pathname === "/favicon.png" || url.pathname === "/apple-touch-icon.png" || url.pathname === "/favicon.ico") && req.method === "GET") {
    return fs.readFile(path.join(__dirname, "public", "shots", url.pathname === "/apple-touch-icon.png" ? "apple-touch-icon.png" : "favicon.png"), (err, buf) => err ? send(res, 404, "text/plain", "Not found")
      : send(res, 200, "image/png", buf, { "Content-Type": "image/png", "Cache-Control": "public, max-age=86400" }));
  }
  if (parts[0] === "shots" && parts.length === 2 && req.method === "GET" && /^(content|dms).jpg$/.test(parts[1])) {
    return fs.readFile(path.join(__dirname, "public", "shots", parts[1]), (err, buf) => err ? send(res, 404, "text/plain", "Not found")
      : send(res, 200, "image/jpeg", buf, { "Content-Type": "image/jpeg", "Cache-Control": "no-store" }));
  }
  return send(res, 404, "text/plain", "Not found");
}

function start() {
  if (!ADMIN_PASSWORD) {
    console.error("Missing ADMIN_PASSWORD in .env");
    process.exit(1);
  }
  cleanupMedia();
  setInterval(cleanupMedia, 6 * 3600000).unref();
  resumeAuto();
  setInterval(contentTick, Number(process.env.CONTENT_TICK_MS) || 3600000).unref();
  setTimeout(contentTick, 60000).unref(); // catch up after a restart instead of waiting an hour
  setInterval(dailyTick, 10 * 60000).unref();
  setInterval(templateTick, 10 * 60000).unref();
  setTimeout(templateTick, 40000).unref();
  setTimeout(dailyTick, 30000).unref();
  http.createServer((req, res) => {
    handle(req, res).catch((err) => {
      if (res.headersSent) return res.destroy();
      if (err && err.status) return fail(res, err.status, err.message);
      if (err && err.message === "too_large") return fail(res, 413, "داده خیلی بزرگ است.");
      if (err && err.message === "bad_json") return fail(res, 400, "داده نامعتبر است.");
      if (err && err.message === "upload_aborted") return;
      console.error(err);
      fail(res, 500, "خطای سرور");
    });
  }).listen(PORT, process.env.HOST || "127.0.0.1", () => console.log(`Yara panel on http://localhost:${PORT}  (admin: /admin)`));
}

// Boot only when run directly (node server.js); exports keep the out-of-tree test
// scripts of the pre-refactor single-file build working unchanged.
if (require.main === module) start();
module.exports = { planLimits, usageOf, quotaLeft, shortReason, photoState, aboutPhotoService, OFFERS_TIME, photoFormat, planContext, fitTodayIdeas, start, status, summary, dailyReport, contentChecks, featureOn, reminders, monthlyReport, handbookText, parseJsonLoose, DM_SYSTEM_PROMPT, SENDABLE_STATUS, unknownNumbers, customerGreeted, aiDraft, pageStats, aiAnalysis, cleanHandle, buildRivalReport, dayInfo, buildContentPlan };
