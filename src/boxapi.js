// BoxAPI clients: the DM/comment API (webhook-driven) and the public-pages Data
// API used for competitor reports. Bases are configurable; keys come from .env.
"use strict";


const { BOXAPI_KEY, BOXAPI_BASES, DATA_API_KEY, DATA_API_BASE } = require("./config");
const { clip, nowIso, json } = require("./util");
const { db } = require("./db");
const { status } = require("./plans");

// ---------- BoxAPI client ----------
let boxBase = null;
async function boxCall(method, apiPath, body) {
  if (!BOXAPI_KEY) throw Object.assign(new Error("کلید BoxAPI در .env تنظیم نشده است."), { status: 503 });
  let lastErr = null;
  for (const b of boxBase ? [boxBase] : BOXAPI_BASES) {
    let r, text;
    try {
      r = await fetch(b + apiPath, { method, headers: { "X-Api-Key": BOXAPI_KEY, "Content-Type": "application/json", Accept: "application/json" },
        body: body ? JSON.stringify(body) : undefined, signal: AbortSignal.timeout(20000) });
      text = await r.text();
    } catch (e) { lastErr = new Error("اتصال به " + b + " ممکن نشد: " + e.message); continue; }
    let data;
    try { data = JSON.parse(text); } catch (_) { lastErr = new Error("پاسخ نامعتبر از " + b + " (HTTP " + r.status + ")"); continue; }
    if (r.status === 404 && !boxBase) { lastErr = new Error("مسیر در " + b + " پیدا نشد"); continue; }
    boxBase = b;
    if (!r.ok || data.success === false) {
      throw Object.assign(new Error("BoxAPI: " + (data.message || data.error || "HTTP " + r.status)), { status: 502, data });
    }
    return data;
  }
  throw Object.assign(lastErr || new Error("اتصال به BoxAPI ممکن نشد."), { status: 502 });
}
// Highlight ids have 17+ digits, past what a JS number holds exactly: those are sent as raw JSON text
// (body may be a pre-built string) and read back as strings.
async function dataCall(apiPath, body, s) {
  if (!DATA_API_KEY) throw Object.assign(new Error("کلید Data API در .env تنظیم نشده است."), { status: 503 });
  let r, data;
  try {
    r = await fetch(DATA_API_BASE + apiPath, { method: "POST", signal: AbortSignal.timeout(40000),
      headers: { Authorization: "Bearer " + DATA_API_KEY, "Content-Type": "application/json", Accept: "application/json" }, body: typeof body === "string" ? body : JSON.stringify(body) });
    const text = await r.text();
    try { data = JSON.parse(text.replace(/([:[,]\s*)(\d{16,})(?=\s*[,\]}])/g, '$1"$2"')); } catch (_) { data = {}; }
  } catch (e) { throw Object.assign(new Error("اتصال به Data API ممکن نشد: " + e.message), { status: 502 }); }
  if (s) { s.dataUsage = s.dataUsage || { calls: 0 }; s.dataUsage.calls++; }
  if (r.ok) db.lastDataOkAt = nowIso();
  const resp = data.response || {};
  if (!r.ok || data.success === false || data.status !== "done" || (resp.status_code && resp.status_code !== 200)) {
    const msg = (data.data && data.data.message) || data.message || (resp.body && resp.body.message) || "HTTP " + (resp.status_code || r.status);
    throw Object.assign(new Error("Data API: " + clip(typeof msg === "string" ? msg : JSON.stringify(msg), 200)), { status: 502 });
  }
  return resp.body || {};
}

// The base that answered last, shown on the operator dashboard.
const currentBase = () => boxBase;

module.exports = { boxBase, boxCall, dataCall, currentBase };
