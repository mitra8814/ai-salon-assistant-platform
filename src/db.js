// Storage: the whole state lives in one JSON file (data.json) with atomic writes.
// normalize() back-fills fields for salons saved by older versions.
"use strict";

const fs = require("fs");

const { DATA_FILE, UPLOAD_DIR, DEFAULT_RULES } = require("./config");
const { newId } = require("./util");

// ---------- storage ----------
let db = { salons: {} };
try { db = JSON.parse(fs.readFileSync(DATA_FILE, "utf8")); } catch (_) {}
if (!db.salons) db.salons = {};
fs.mkdirSync(UPLOAD_DIR, { recursive: true });

const LIST_KEYS = ["conversations", "dailyNotes", "media", "posts", "contentPlan", "tips", "customers", "visits",
  "remindersSent", "competitors", "reminderRules", "inbox", "actionLog", "rivals", "schedule", "scheduleTemplate"];
for (const s of Object.values(db.salons)) normalize(s);
if (!db.pendingConnects) db.pendingConnects = {};
if (!Array.isArray(db.unmatched)) db.unmatched = [];
if (!Array.isArray(db.siteInvites)) db.siteInvites = [];
function normalize(s) {
  for (const k of LIST_KEYS) if (!Array.isArray(s[k])) s[k] = [];
  if (!s.reminderRules.length) s.reminderRules = DEFAULT_RULES.map((r) => ({ id: newId(5), ...r }));
  if (!s.handbook) s.handbook = {};
  if (!s.slots) s.slots = { text: "", updatedAt: null };
  if (s.analysis === undefined) s.analysis = null;
  if (s.analysisRequestedAt === undefined) s.analysisRequestedAt = null;
  if (s.instagram === undefined) s.instagram = null;
  if (!s.contacts || typeof s.contacts !== "object") s.contacts = {};
  return s;
}

function save() {
  const tmp = DATA_FILE + ".tmp";
  fs.writeFileSync(tmp, JSON.stringify(db, null, 2));
  fs.renameSync(tmp, DATA_FILE);
}
const salonByToken = (token) => Object.values(db.salons).find((s) => s.token === token);

module.exports = { db, LIST_KEYS, normalize, save, salonByToken };
