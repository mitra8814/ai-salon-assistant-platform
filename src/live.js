// Live updates: open salon panels keep a Server-Sent Events stream and are told
// to refresh as soon as their DMs change.
"use strict";


const { fail } = require("./util");

// ---------- live updates ----------
// Open salon panels keep a Server-Sent Events stream. Any DM change (new message, handover, resolved) tells them
// to reload at once, so the waiting count on the DMs tab never waits for the next refresh.
const LIVE_MAX_PER_SALON = 20;
const liveClients = new Map(); // salon id -> Set of open responses
const liveTimers = new Map();
function liveStream(req, res, s) {
  const set = liveClients.get(s.id) || new Set();
  if (set.size >= LIVE_MAX_PER_SALON) return fail(res, 429, "تعداد پنل‌های باز زیاد است.");
  liveClients.set(s.id, set);
  res.writeHead(200, { "Content-Type": "text/event-stream", "Cache-Control": "no-cache, no-transform", Connection: "keep-alive", "X-Accel-Buffering": "no" });
  res.write("retry: 5000\n\n");
  set.add(res);
  const ping = setInterval(() => res.write(": ping\n\n"), 25000); // keeps proxies from closing an idle stream
  req.on("close", () => { clearInterval(ping); set.delete(res); });
}
function notifyDms(s) {
  const set = liveClients.get(s.id);
  if (!set || !set.size || liveTimers.has(s.id)) return;
  // a burst of changes (message + Yara's reply + handover) becomes one reload
  liveTimers.set(s.id, setTimeout(() => {
    liveTimers.delete(s.id);
    for (const r of liveClients.get(s.id) || []) r.write("event: dms\ndata: 1\n\n");
  }, 400));
}

module.exports = { LIVE_MAX_PER_SALON, liveClients, liveTimers, liveStream, notifyDms };
