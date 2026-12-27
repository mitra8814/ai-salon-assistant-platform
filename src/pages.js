// Page shell loading. The HTML pages and their extracted CSS/JS assets are read
// once at boot, stamped with cache-busting versions and filled with the __SITE_*__
// contact tokens from configuration, so no personal contact data lives in git.
"use strict";

const fs = require("fs");
const path = require("path");
const crypto = require("crypto");

const { SITE_PHONE, SITE_PHONE_DISPLAY, SITE_INSTAGRAM, SITE_CARD, SITE_CARD_NUMBER, SITE_CARD_OWNER } = require("./config");

const PUBLIC_DIR = path.join(__dirname, "..", "public");
const ASSET_DIR = path.join(PUBLIC_DIR, "assets");

const PAGES = {};
for (const f of ["salon.html", "admin.html", "index.html", "privacy.html"]) PAGES[f] = fs.readFileSync(path.join(PUBLIC_DIR, f), "utf8");

const ASSETS = {};
for (const f of ["css/index.css", "css/privacy.css", "css/salon.css", "css/admin.css", "js/salon.js", "js/admin.js"]) {
  ASSETS[f] = fs.readFileSync(path.join(ASSET_DIR, f), "utf8");
}

// The salon page carries its version; a panel left open across a deploy sees the new
// version in /state and reloads itself. The hash covers the shell and its assets.
const PAGE_VERSION = crypto.createHash("sha1").update(PAGES["salon.html"] + ASSETS["css/salon.css"] + ASSETS["js/salon.js"]).digest("hex").slice(0, 10);
const STATIC_VERSION = crypto.createHash("sha1").update(JSON.stringify(ASSETS) + JSON.stringify(PAGES)).digest("hex").slice(0, 10);

// Real contact details come from configuration; the placeholders keep the pages
// presentable when they are not set.
const PAGE_TOKENS = {
  __SITE_PHONE_TEL__: SITE_PHONE || "00000000000",
  __SITE_PHONE_DISPLAY__: SITE_PHONE_DISPLAY || "۰۰۰ ۰۰۰ ۰۰۰۰",
  __SITE_INSTAGRAM__: SITE_INSTAGRAM || "your_assistant_page",
  __SITE_CARD__: SITE_CARD || "---- ---- ---- ----",
  __SITE_CARD_NUMBER__: SITE_CARD_NUMBER || "",
  __SITE_CARD_OWNER__: SITE_CARD_OWNER || "نام صاحب حساب",
};

function fillTokens(text) {
  let out = text;
  for (const [token, value] of Object.entries(PAGE_TOKENS)) out = out.split(token).join(value);
  return out;
}

PAGES["salon.html"] = PAGES["salon.html"].split("__PAGE_VERSION__").join(PAGE_VERSION);
for (const f of ["index.html", "privacy.html", "admin.html"]) PAGES[f] = PAGES[f].split("__ASSET_VERSION__").join(STATIC_VERSION);
for (const [f, text] of Object.entries(ASSETS)) ASSETS[f] = text.split("__PAGE_VERSION__").join(PAGE_VERSION).split("__ASSET_VERSION__").join(STATIC_VERSION);
for (const f of Object.keys(PAGES)) PAGES[f] = fillTokens(PAGES[f]);
for (const f of Object.keys(ASSETS)) ASSETS[f] = fillTokens(ASSETS[f]);

module.exports = { PAGES, ASSETS, PAGE_VERSION, STATIC_VERSION };
