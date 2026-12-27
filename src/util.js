// Shared helpers: ids, Tehran-centred time and Persian-calendar helpers, text
// clipping and digit normalisation, loose JSON parsing, and the small HTTP
// response/body helpers used by every route.
"use strict";

const crypto = require("crypto");

const { MAX_BODY } = require("./config");

function newId(bytes) { return crypto.randomBytes(bytes).toString("hex"); }
const clip = (x, n) => String(x == null ? "" : x).slice(0, n);
const nowIso = () => new Date().toISOString();
const DAY = 86400000;
// ---------- time helpers (Tehran) ----------
const TEHRAN_HOUR = new Intl.DateTimeFormat("en-US", { hour: "numeric", hourCycle: "h23", timeZone: "Asia/Tehran" });
const tehranHour = (iso) => Number(TEHRAN_HOUR.format(new Date(iso)));
const PERSIAN_YM = new Intl.DateTimeFormat("en-US-u-ca-persian", { year: "numeric", month: "numeric", timeZone: "Asia/Tehran" });
function persianMonthKey(iso) {
  const parts = PERSIAN_YM.formatToParts(new Date(iso));
  const y = parts.find((p) => p.type === "year").value.replace(/\D/g, "");
  const m = parts.find((p) => p.type === "month").value.replace(/\D/g, "");
  return y.padStart(4, "0") + "-" + m.padStart(2, "0");
}
// A real Gregorian date between 2000 and 2100 (date inputs send these; a typed Persian date like 1405-01-01 is refused).
function isoDate(x) {
  const m = String(x || "").match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m || Number(m[1]) < 2000 || Number(m[1]) > 2100) return null;
  const d = new Date(m[0] + "T00:00:00Z");
  return Number.isFinite(d.getTime()) && d.toISOString().slice(0, 10) === m[0] ? m[0] : null;
}
function parseJsonLoose(text) {
  const t = String(text || "").trim();
  try { return JSON.parse(t); } catch (_) {}
  const fence = t.match(/```(?:json)?\s*([\s\S]*?)```/);
  if (fence) { try { return JSON.parse(fence[1]); } catch (_) {} }
  const a = t.indexOf("{"), b = t.lastIndexOf("}");
  if (a >= 0 && b > a) { try { return JSON.parse(t.slice(a, b + 1)); } catch (_) {} }
  return null;
}
function cleanHandle(x) {
  const h = String(x || "").trim().replace(/^https?:\/\/(www\.)?instagram\.com\//i, "").replace(/^@/, "").split(/[/?#\s]/)[0].toLowerCase();
  return /^[a-z0-9._]{1,30}$/.test(h) ? h : null;
}
const addDays = (iso, n) => new Date(Date.parse(iso + "T12:00:00Z") + n * DAY).toISOString().slice(0, 10);
const tehranToday = () => new Date(Date.now() + 3.5 * 3600000).toISOString().slice(0, 10);
const faTime = (t) => String(t).replace(/\d/g, (d) => "۰۱۲۳۴۵۶۷۸۹"[d]); // "10:30" → "۱۰:۳۰"
const normSvc = (x) => String(x || "").replace(/\s+/g, " ").trim();
const sameService = (a, b) => { a = normSvc(a); b = normSvc(b); return !!a && !!b && (a === b || a.includes(b) || b.includes(a)); };
const tehranParts = (iso) => { const d = new Date(Date.parse(iso) + 3.5 * 3600000).toISOString(); return [d.slice(0, 10), d.slice(11, 16)]; };
// Every amount in an automatic reply must appear in the handbook or the free slots;
// otherwise a mistyped price (e.g. 100,000 instead of 1,000,000) could reach the customer.
function numbersIn(text) {
  const latin = String(text || "").replace(/[۰-۹]/g, (d) => "۰۱۲۳۴۵۶۷۸۹".indexOf(d)).replace(/[٠-٩]/g, (d) => "٠١٢٣٤٥٦٧٨٩".indexOf(d));
  return (latin.match(/\d[\d,،٬.]*\d|\d/g) || []).map((n) => Number(n.replace(/[,،٬.]/g, ""))).filter((n) => n >= 1000);
}
function readRaw(req, limit) {
  return new Promise((resolve, reject) => {
    const chunks = []; let size = 0;
    req.on("data", (c) => { size += c.length; if (size > limit) { reject(Object.assign(new Error("too_large"), { status: 413 })); req.destroy(); return; } chunks.push(c); });
    req.on("end", () => resolve(Buffer.concat(chunks)));
    req.on("error", reject);
  });
}
const escapeHtml = (t) => String(t).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const cleanPhone = (p) => clip(String(p || "").replace(/[۰-۹]/g, (d) => "۰۱۲۳۴۵۶۷۸۹".indexOf(d)).replace(/[^\d+]/g, ""), 20);
const textList = (x, n = 10) => (Array.isArray(x) ? x : String(x || "").split("\n")).map((t) => clip(t, 400).trim()).filter(Boolean).slice(0, n);
// ---------- http helpers ----------
function send(res, status, type, body, extra = {}) {
  res.writeHead(status, { "Content-Type": type + "; charset=utf-8", "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff", ...extra });
  res.end(body);
}
const json = (res, status, obj) => send(res, status, "application/json", JSON.stringify(obj));
const fail = (res, status, msg) => json(res, status, { error: msg });

function readBody(req) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on("data", (c) => {
      size += c.length;
      if (size > MAX_BODY) { reject(new Error("too_large")); req.destroy(); return; }
      chunks.push(c);
    });
    req.on("end", () => {
      try { resolve(chunks.length ? JSON.parse(Buffer.concat(chunks).toString("utf8")) : {}); }
      catch (_) { reject(new Error("bad_json")); }
    });
    req.on("error", reject);
  });
}

module.exports = { newId, clip, nowIso, DAY, TEHRAN_HOUR, tehranHour, PERSIAN_YM, persianMonthKey, isoDate, parseJsonLoose, cleanHandle, addDays, tehranToday, faTime, normSvc, sameService, tehranParts, numbersIn, readRaw, escapeHtml, cleanPhone, textList, send, json, fail, readBody };
