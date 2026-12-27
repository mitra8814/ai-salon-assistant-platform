// Central configuration: every environment variable and cross-feature constant.
// Nothing secret or deployment-specific is hard-coded anywhere else; see .env.example.
"use strict";

const fs = require("fs");
const path = require("path");

// Load .env once at boot, before any constant reads process.env (only keys
// not already in the environment are taken).
loadEnv(path.join(__dirname, "..", ".env"));

const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || "";
const PORT = Number(process.env.PORT) || 8090;
const TRIAL_HOURS = Number(process.env.TRIAL_HOURS) || 12;
const CONTACT = process.env.CONTACT || "";
const DATA_FILE = process.env.DATA_FILE || path.join(__dirname, "..", "data.json");
const UPLOAD_DIR = process.env.UPLOAD_DIR || path.join(__dirname, "..", "uploads");
const MAX_UPLOAD_MB = Number(process.env.MAX_UPLOAD_MB) || 300;
const SITE_OPEN = process.env.SITE_OPEN === "1";
const MEDIA_DAYS = Number(process.env.MEDIA_DAYS) || 30;
const MEDIA_QUOTA_MB = Number(process.env.MEDIA_QUOTA_MB) || 3000; // live files of one salon
// SVG and HTML can carry scripts, so only plain photo and video types are stored or shown.
const UPLOAD_TYPES = /^(image\/(jpeg|png|webp|heic|heif)|video\/(mp4|quicktime|webm|3gpp|x-m4v))$/;
const WINBACK_DAYS = Number(process.env.WINBACK_DAYS) || 90;
const MAX_BODY = 300 * 1024;

// BoxAPI (official Instagram DM/comment API). The key and webhook secret come from the BoxAPI panel.
const BOXAPI_KEY = process.env.BOXAPI_API_KEY || "";
const BOXAPI_SECRET = process.env.BOXAPI_WEBHOOK_SECRET || "";
const PUBLIC_URL = (process.env.PUBLIC_URL || "").replace(/\/+$/, "");
const SITE_URL = (process.env.SITE_URL || PUBLIC_URL).replace(/\/+$/, ""); // the public site; webhooks and Instagram stay on PUBLIC_URL
// The docs give only relative paths; try the configured base first, then the likely ones.
const BOXAPI_BASES = [process.env.BOXAPI_BASE_URL, "https://boxapi.ir/api", "https://boxapi.ir/api/v1", "https://api.boxapi.ir"]
  .filter(Boolean).map((b) => b.replace(/\/+$/, ""));
const INBOX_MAX = 3000;
// BoxAPI Data API (unofficial, public pages by username): competitor reports only. Separate key from the DM API.
const DATA_API_KEY = process.env.BOXAPI_DATA_API_KEY || "";
const DATA_API_BASE = (process.env.BOXAPI_DATA_BASE_URL || "https://boxapi.ir/api/instagram").replace(/\/+$/, "");

// AI (BoxAPI AI gateway, chat/completions format). Drafts only; a person always sends.
const AI_API_KEY = process.env.AI_API_KEY || "";
const AI_BASE_URL = (process.env.AI_BASE_URL || "https://ai.boxapi.ir/ai/v1").replace(/\/+$/, "");
const AI_MODEL = process.env.AI_MODEL || "anthropic/claude-haiku-5.5"; // default for anything without its own model below
// DM replies: Haiku matched Sonnet on safety in the 25-case DM test (no unsafe sends) at ~1/18 of the cost; Sonnet
// wrote somewhat better notes for the owner. Switch with DM_MODEL in .env.
const DM_MODEL = process.env.DM_MODEL || "anthropic/claude-haiku-5.5";
// Page analysis, the competitor report and the weekly content plan: read closely by the owner and few per month,
// so Opus (about $1 a salon a month for the reports, a few cents per weekly plan).
const REPORT_MODEL = process.env.REPORT_MODEL || "anthropic/claude-opus-5.5";
// Reports on plans that don't pay for Opus: Sonnet, a few times cheaper.
const ECONOMY_MODEL = process.env.ECONOMY_MODEL || "anthropic/claude-sonnet-5.5";
// BoxAPI's price in USD per million tokens [input, output] (docs/ai/models, Aban 1405); only used when the gateway
// doesn't report a call's cost itself.
const MODEL_PRICES = { "anthropic/claude-haiku-5.5": [0.115, 0.575], "anthropic/claude-sonnet-5.5": [2.3, 11.5], "anthropic/claude-opus-5.5": [4.6, 23], "anthropic/claude-fable-5.1": [11.5, 57.5] };
const DEFAULT_RULES = [
  { service: "رنگ ریشه", days: 42, message: "سلام {name} عزیز، حدود شش هفته از رنگ ریشه‌تان گذشته. اگر بخواهید برای ترمیم نوبت بگذاریم، همین‌جا بگویید. {salon}" },
  { service: "کراتین", days: 120, message: "سلام {name} عزیز، زمان تمدید کراتین‌تان نزدیک است. برای رزرو پیام بدهید. {salon}" },
  { service: "مانیکور ژل", days: 21, message: "سلام {name} عزیز، وقت ترمیم ناخن‌هایتان رسیده. نوبت می‌خواهید؟ {salon}" },
];
function loadEnv(file) {
  let text;
  try { text = fs.readFileSync(file, "utf8"); } catch (_) { return; }
  for (const line of text.split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z_]+)\s*=\s*(.*?)\s*$/);
    if (m && !(m[1] in process.env)) process.env[m[1]] = m[2].replace(/^["']|["']$/g, "");
  }
}

// Contact details shown on the public landing/privacy pages. They fill the
// __SITE_*__ tokens in the page shells (src/pages.js) so the repository carries
// no personal phone number, Instagram handle or payment card.
const SITE_PHONE = process.env.SITE_PHONE || "";
const SITE_PHONE_DISPLAY = process.env.SITE_PHONE_DISPLAY || SITE_PHONE;
const SITE_INSTAGRAM = process.env.SITE_INSTAGRAM || "";
const SITE_CARD = process.env.SITE_CARD || "";
const SITE_CARD_NUMBER = process.env.SITE_CARD_NUMBER || "";
const SITE_CARD_OWNER = process.env.SITE_CARD_OWNER || "";

module.exports = { ADMIN_PASSWORD, PORT, TRIAL_HOURS, CONTACT, DATA_FILE, UPLOAD_DIR, MAX_UPLOAD_MB, SITE_OPEN, MEDIA_DAYS, MEDIA_QUOTA_MB, UPLOAD_TYPES, WINBACK_DAYS, MAX_BODY, BOXAPI_KEY, BOXAPI_SECRET, PUBLIC_URL, SITE_URL, BOXAPI_BASES, INBOX_MAX, DATA_API_KEY, DATA_API_BASE, AI_API_KEY, AI_BASE_URL, AI_MODEL, DM_MODEL, REPORT_MODEL, ECONOMY_MODEL, MODEL_PRICES, DEFAULT_RULES, loadEnv, SITE_PHONE, SITE_PHONE_DISPLAY, SITE_INSTAGRAM, SITE_CARD, SITE_CARD_NUMBER, SITE_CARD_OWNER };
