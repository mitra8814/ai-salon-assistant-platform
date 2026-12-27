#!/usr/bin/env node
// Boot + API smoke test: starts the real server with an isolated temp store and
// temp credentials, then checks routing, auth, plan/quota gates, schedule clash
// logic, handbook rendering, page/asset serving and token substitution.
// Expected 503/403/401 paths are asserted too. Run with: npm test
"use strict";

const fs = require("fs");
const os = require("os");
const path = require("path");
const { spawn } = require("child_process");

const ROOT = path.resolve(__dirname, "..");
const PORT = Number(process.env.SMOKE_PORT) || 8091;
const BASE = "http://127.0.0.1:" + PORT;
const AUTH = "Basic " + Buffer.from("operator:smoke-test-pass").toString("base64");

// The server runs against its own temp data file and upload dir, so your real
// .env / data.json / uploads are never touched.
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "aisalon-smoke-"));

let pass = 0, fail = 0;
function check(name, ok, extra) {
  if (ok) { pass++; console.log("PASS " + name); }
  else { fail++; console.log("FAIL " + name + (extra ? "  -> " + extra : "")); }
}
const get = (p, headers) => fetch(BASE + p, { headers });
const post = (p, body, headers) => fetch(BASE + p, { method: "POST", headers: { "Content-Type": "application/json", ...(headers || {}) }, body: JSON.stringify(body || {}) });

(async () => {
  const child = spawn(process.execPath, ["server.js"], {
    cwd: ROOT,
    stdio: "ignore",
    env: { ...process.env, ADMIN_PASSWORD: "smoke-test-pass", PORT: String(PORT), DATA_FILE: path.join(tmp, "data.json"), UPLOAD_DIR: path.join(tmp, "uploads") },
  });

  // wait for the server to accept connections
  let up = false;
  for (let i = 0; i < 50 && !up; i++) {
    await new Promise((r) => setTimeout(r, 100));
    try { await get("/favicon.png"); up = true; } catch (_) {}
  }
  check("server boots and serves /favicon.png", up);
  if (!up) { child.kill(); fs.rmSync(tmp, { recursive: true, force: true }); process.exit(1); }

  // public site is invite-only by default
  check("GET / is 403 while the site is closed", (await get("/")).status === 403);
  check("GET /privacy is 403 while the site is closed", (await get("/privacy")).status === 403);

  // extracted assets + fonts + icons
  const css = await get("/assets/css/index.css");
  check("GET /assets/css/index.css is 200 CSS", css.status === 200 && (css.headers.get("content-type") || "").includes("text/css"));
  const salonJs = await get("/assets/js/salon.js");
  const salonJsText = await salonJs.text();
  check("GET /assets/js/salon.js is 200", salonJs.status === 200);
  check("salon.js has its version stamped (no raw token)", salonJs.status === 200 && !salonJsText.includes("__PAGE_VERSION__"));
  const font = await get("/fonts/Vazirmatn-Regular.woff2");
  check("GET /fonts/... is 200 woff2", font.status === 200 && (font.headers.get("content-type") || "").includes("font/woff2"));
  check("GET /favicon.png is 200", (await get("/favicon.png")).status === 200);
  check("GET /shots/content.jpg is 403 while closed", (await get("/shots/content.jpg")).status === 403);

  // admin auth
  check("GET /admin without auth is 401", (await get("/admin")).status === 401);
  const adminPage = await get("/admin", { Authorization: AUTH });
  const adminText = await adminPage.text();
  check("GET /admin with auth is 200", adminPage.status === 200);
  check("admin page links its extracted CSS", adminText.includes("/assets/css/admin.css"));

  // salon lifecycle
  const created = await (await post("/api/admin/salons", { name: "Test Salon" }, { Authorization: AUTH })).json();
  check("POST /api/admin/salons creates a salon", !!created.id && !!created.token && created.plan === "trial");
  const token = created.token, id = created.id;

  const page = await get("/s/" + token);
  const pageText = await page.text();
  check("GET /s/<token> serves the salon shell", page.status === 200 && pageText.includes("/assets/css/salon.css?v="));
  check("salon shell carries no raw tokens", !pageText.includes("__PAGE_VERSION__") && !pageText.includes("__SITE_"));

  const state = await (await get("/api/s/" + token + "/state")).json();
  check("GET /api/s/<token>/state returns the salon view", state.name === "Test Salon" && state.status === "not_started");
  check("trial quota limits come from the plan table", state.quota.limits.dm === 100);

  const hb = await post("/api/s/" + token + "/handbook", { handbook: { services: [{ name: "کراتین", price: "۱٬۰۰۰٬۰۰۰", duration: "۲ ساعت" }] } });
  check("POST handbook saves and returns the view", hb.status === 200);

  const txt = await get("/api/admin/salons/" + id + "/handbook.txt", { Authorization: AUTH });
  const txtBody = await txt.text();
  check("GET handbook.txt renders the handbook", txt.status === 200 && txtBody.includes("کراتین") && txtBody.includes("۱٬۰۰۰٬۰۰۰"));

  // schedule + clash detection: a booking inside a free range is fine; two bookings
  // on top of each other are the clash the owner must confirm
  const free = await post("/api/s/" + token + "/schedule", { day: "2027-01-02", from: "10:00", to: "12:00", kind: "free", service: "کراتین" });
  check("POST schedule stores a free range", free.status === 200);
  const first = await post("/api/s/" + token + "/schedule", { day: "2027-01-02", from: "11:00", to: "12:00", kind: "booked", service: "کراتین" });
  check("booking inside a free range is accepted", first.status === 200);
  const clash = await post("/api/s/" + token + "/schedule", { day: "2027-01-02", from: "11:30", to: "12:30", kind: "booked", service: "کراتین" });
  check("overlapping booking without force is 409", clash.status === 409);
  const forced = await post("/api/s/" + token + "/schedule", { day: "2027-01-02", from: "11:30", to: "12:30", kind: "booked", service: "کراتین", force: true });
  check("overlapping booking with force is accepted", forced.status === 200);
  const clashView = await (await get("/api/s/" + token + "/state")).json();
  check("calendar merges free ranges and bookings", clashView.schedule.some((x) => x.kind === "free") && clashView.schedule.some((x) => x.kind === "booked"));

  // AI gate (no key configured) and plan management
  const draft = await post("/api/s/" + token + "/inbox-draft", { peer: "peer-1" });
  check("inbox-draft without an AI key is 503", draft.status === 503);
  const plan = await post("/api/admin/salons/" + id + "/plan", { plan: "B" }, { Authorization: AUTH });
  const planView = await plan.json();
  check("admin can set a plan", plan.status === 200 && planView.plan === "B" && planView.quota.limits.dm === 1500);

  // operator views
  const salonsRes = await get("/api/admin/salons", { Authorization: AUTH });
  const salons = await salonsRes.json();
  check("GET /api/admin/salons lists the salon", salonsRes.status === 200 && Array.isArray(salons) && salons.some((x) => x.id === id));
  const dash = await get("/api/admin/dashboard", { Authorization: AUTH });
  const dashBody = await dash.json();
  check("GET /api/admin/dashboard returns health rows", dash.status === 200 && Array.isArray(dashBody.health) && dashBody.health.length >= 6);
  const box = await (await get("/api/admin/boxapi", { Authorization: AUTH })).json();
  check("GET /api/admin/boxapi reports unconfigured services", box.configured === false && box.aiConfigured === false);

  // webhook without a secret
  const hook = await post("/webhooks/boxapi", { event_type: "message" });
  check("POST /webhooks/boxapi without a secret is 503", hook.status === 503);
  check("GET /webhooks/boxapi is 200 ok", (await get("/webhooks/boxapi")).status === 200);

  child.kill();
  await new Promise((r) => setTimeout(r, 300));
  fs.rmSync(tmp, { recursive: true, force: true });

  console.log("\n" + pass + " passed, " + fail + " failed");
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.error("SMOKE TEST CRASH:", e); process.exit(1); });
