// Uploaded media: strict MIME allow-list, per-salon quota, streaming with a
// sandboxed Content-Security-Policy, voice-message storage, the FFmpeg
// before/after reel queue (one at a time, low priority) and media cleanup.
"use strict";

const fs = require("fs");
const path = require("path");
const os = require("os");
const crypto = require("crypto");
const { spawn } = require("child_process");

const { UPLOAD_DIR, MAX_UPLOAD_MB, MEDIA_DAYS, MEDIA_QUOTA_MB, UPLOAD_TYPES } = require("./config");
const { newId, clip, nowIso, DAY, send, fail } = require("./util");
const { notifyDms } = require("./live");
const { db, save } = require("./db");
const { quotaLeft, useQuota, quotaError, status } = require("./plans");

// ---------- voice messages ----------
// Voices live in VOICE_DIR under unguessable names and are served publicly at /v/<name>,
// because Instagram must fetch the owner's voice from a public HTTPS URL.
const VOICE_DIR = path.join(UPLOAD_DIR, "voice");
const VOICE_MAX = 25 * 1024 * 1024; // Meta's limit for audio
const VOICE_TYPES = { wav: "audio/wav", m4a: "audio/mp4", mp4: "audio/mp4", aac: "audio/aac" };
fs.mkdirSync(VOICE_DIR, { recursive: true });

// The customer's voice URL on Instagram's CDN expires, so keep our own copy.
async function keepVoice(att) {
  if (!att.url || !/^https?:\/\//.test(att.url)) return; // URL comes from a signed BoxAPI webhook
  try {
    const r = await fetch(att.url, { signal: AbortSignal.timeout(60000) });
    if (!r.ok) throw new Error("HTTP " + r.status);
    const buf = Buffer.from(await r.arrayBuffer());
    if (!buf.length || buf.length > VOICE_MAX) throw new Error("size " + buf.length);
    const name = crypto.randomBytes(16).toString("hex") + ".mp4";
    fs.writeFileSync(path.join(VOICE_DIR, name), buf);
    att.local = name;
    save();
  } catch (e) { console.error("keepVoice failed:", e.message); }
}
function serveVoice(res, name) {
  if (!/^[a-f0-9]{32}\.(wav|mp4|m4a|aac)$/.test(name)) return send(res, 404, "text/plain", "Not found");
  const file = path.join(VOICE_DIR, name);
  fs.stat(file, (err, st) => {
    if (err) return send(res, 404, "text/plain", "Not found");
    res.writeHead(200, { "Content-Type": VOICE_TYPES[name.split(".").pop()], "Content-Length": st.size, "Cache-Control": "private, max-age=86400", "X-Content-Type-Options": "nosniff" });
    fs.createReadStream(file).pipe(res);
  });
}
// Raw upload: body is the file, name in X-File-Name (URI-encoded), note in ?note=, the plan idea it belongs to in ?plan=.
function receiveUpload(req, url, s, by) {
  return new Promise((resolve, reject) => {
    const mime = String(req.headers["content-type"] || "").split(";")[0].trim().toLowerCase();
    if (!UPLOAD_TYPES.test(mime)) return reject(Object.assign(new Error("فقط عکس JPG، PNG، WebP یا HEIC و ویدیوی MP4، MOV یا WebM قبول می‌شود."), { status: 415 }));
    const planId = url.searchParams.get("plan");
    const plan = planId ? s.contentPlan.find((x) => x.id === planId) : null;
    if (planId && !plan) return reject(Object.assign(new Error("این ایده دیگر در برنامه نیست. صفحه را تازه کنید."), { status: 404 }));
    const max = MAX_UPLOAD_MB * 1024 * 1024;
    const declared = Number(req.headers["content-length"]);
    if (declared > max) return reject(Object.assign(new Error(`حداکثر حجم هر فایل ${MAX_UPLOAD_MB} مگابایت است.`), { status: 413 }));
    const used = s.media.filter((m) => !m.removed).reduce((sum, m) => sum + (m.size || 0), 0);
    if (by === "salon" && used + (declared || 0) > MEDIA_QUOTA_MB * 1024 * 1024) return reject(Object.assign(new Error("فضای فایل‌های این سالن پر شده است. فایل‌های قدیمی بعد از " + MEDIA_DAYS + " روز خودکار پاک می‌شوند."), { status: 413 }));
    let name = "file";
    try { name = decodeURIComponent(String(req.headers["x-file-name"] || "file")); } catch (_) {}
    name = clip(path.basename(name).replace(/[\\/:*?"<>|\u0000-\u001f]/g, "_"), 120) || "file";
    const id = newId(8);
    const dir = path.join(UPLOAD_DIR, s.id);
    fs.mkdirSync(dir, { recursive: true });
    const file = path.join(dir, id);
    const out = fs.createWriteStream(file);
    let size = 0;
    let failed = false;
    const abort = (err) => {
      if (failed) return;
      failed = true;
      out.destroy();
      fs.rm(file, { force: true }, () => {});
      reject(err);
    };
    req.on("data", (c) => {
      size += c.length;
      if (size > max) { abort(Object.assign(new Error(`حداکثر حجم هر فایل ${MAX_UPLOAD_MB} مگابایت است.`), { status: 413 })); req.destroy(); }
    });
    req.on("error", abort);
    req.on("aborted", () => abort(new Error("upload_aborted")));
    out.on("error", abort);
    out.on("finish", () => {
      if (failed) return;
      if (!size) { fs.rm(file, { force: true }, () => {}); return reject(Object.assign(new Error("فایل خالی است."), { status: 400 })); }
      const m = { id, at: nowIso(), by, name, mime, size, note: clip(url.searchParams.get("note") || (plan ? "ایده " + plan.day + ": " + plan.idea : ""), 300), file: path.join(s.id, id), ...(plan ? { planId: plan.id } : {}) };
      s.media.push(m);
      save();
      resolve(m);
    });
    req.pipe(out);
  });
}
// ---------- before/after reels (FFmpeg) ----------
// Two photos of a plan idea become a 1080x1920 clip with a wipe between them. The photos stay real: nothing here changes a face or a result.
// The server has one CPU, so reels run one at a time, at low priority. The silent audio track leaves the music to Instagram.
const FFMPEG_BIN = process.env.FFMPEG_BIN || "ffmpeg";
const REEL_FONT = process.env.REEL_FONT || "/usr/share/fonts/truetype/vazirmatn/Vazirmatn-Bold.ttf";
const REELS_PER_DAY = 5;
const REEL_TIMEOUT_MS = 4 * 60 * 1000;
const REEL_HOLD = 3, REEL_WIPE = 0.6;
const reelJobs = new Map(); // plan idea id -> { salon, state: "queued" | "running" | "failed", error }
const reelQueue = [];
let reelBusy = false;

// Each photo becomes one finished 1080x1920 frame first, so the video step never touches the 12MP originals.
function photoFormat(file) {
  const fd = fs.openSync(file, "r"), b = Buffer.alloc(12);
  try { fs.readSync(fd, b, 0, 12, 0); } finally { fs.closeSync(fd); }
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return "jpeg_pipe";
  if (b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return "png_pipe";
  if (b.toString("latin1", 0, 4) === "RIFF" && b.toString("latin1", 8, 12) === "WEBP") return "webp_pipe";
  return null;
}
function reelStillArgs(photo, label, hasTitle, outFile) {
  const font = "fontfile='" + REEL_FONT.replace(/\\/g, "/").replace(/:/g, "\\:") + "'";
  const text = (file, size, y, alpha, border) => `drawtext=textfile=${file}:${font}:expansion=none:fontsize=${size}:fontcolor=white:x=(w-text_w)/2:y=${y}:box=1:boxcolor=black@${alpha}:boxborderw=${border}`;
  const texts = [...(hasTitle ? [text("title.txt", 56, 250, 0.6, 26)] : []), text(label, 64, 1470, 0.6, 26), text("salon.txt", 40, 1590, 0.4, 14)].join(",");
  return ["-y", "-hide_banner", "-loglevel", "error", "-protocol_whitelist", "file", "-f", photoFormat(photo), "-i", photo, "-filter_complex",
    "[0:v]split[a][b];[a]scale=1080:1920:force_original_aspect_ratio=increase,crop=1080:1920,boxblur=24:2,eq=brightness=-0.12[bg];"
    + "[b]scale=1080:1920:force_original_aspect_ratio=decrease[fg];[bg][fg]overlay=(W-w)/2:(H-h)/2,setsar=1,scale=out_range=tv,format=yuv420p," + texts + "[out]",
    "-map", "[out]", "-frames:v", "1", "-update", "1", outFile];
}
function reelVideoArgs(outFile) {
  const each = REEL_HOLD + REEL_WIPE, seconds = REEL_HOLD * 2 + REEL_WIPE;
  return ["-y", "-hide_banner", "-loglevel", "error",
    "-framerate", "30", "-loop", "1", "-t", String(each), "-i", "before.png",
    "-framerate", "30", "-loop", "1", "-t", String(each), "-i", "after.png",
    "-f", "lavfi", "-t", String(seconds), "-i", "anullsrc=r=44100:cl=stereo",
    "-filter_complex", `[0:v][1:v]xfade=transition=wipeleft:duration=${REEL_WIPE}:offset=${REEL_HOLD},format=yuv420p[out]`,
    "-map", "[out]", "-map", "2:a", "-c:v", "libx264", "-preset", "veryfast", "-crf", "23",
    "-c:a", "aac", "-b:a", "96k", "-movflags", "+faststart", "-f", "mp4", outFile];
}

function runFfmpeg(args, cwd) {
  return new Promise((resolve, reject) => {
    const p = spawn(FFMPEG_BIN, args, { cwd, stdio: ["ignore", "ignore", "pipe"] });
    try { os.setPriority(p.pid, 10); } catch (_) {}
    let log = "";
    const timer = setTimeout(() => p.kill("SIGKILL"), REEL_TIMEOUT_MS);
    p.stderr.on("data", (d) => { log = (log + d).slice(-600); });
    p.on("error", (e) => { clearTimeout(timer); reject(e); });
    p.on("close", (code) => { clearTimeout(timer); code === 0 ? resolve() : reject(new Error("ffmpeg " + code + ": " + log)); });
  });
}

async function buildReel(s, item, before, after, title) {
  const id = newId(8), file = path.join(s.id, id), outFile = path.join(UPLOAD_DIR, file);
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "yara-reel-"));
  try {
    for (const [name, text] of [["before.txt", "قبل"], ["after.txt", "بعد"], ["title.txt", title], ["salon.txt", s.name]]) fs.writeFileSync(path.join(tmp, name), text);
    await runFfmpeg(reelStillArgs(path.join(UPLOAD_DIR, before.file), "before.txt", !!title, "before.png"), tmp);
    await runFfmpeg(reelStillArgs(path.join(UPLOAD_DIR, after.file), "after.txt", !!title, "after.png"), tmp);
    await runFfmpeg(reelVideoArgs(outFile), tmp);
    const m = { id, at: nowIso(), by: "yara", name: "reel-" + item.day + ".mp4", mime: "video/mp4", size: fs.statSync(outFile).size, note: clip("ریلز قبل و بعد: " + item.idea, 300), file };
    s.media.push(m);
    s.posts.push({ id: newId(5), at: nowIso(), title: clip(item.idea, 120) || "ریلز قبل و بعد", format: "ریل", caption: item.caption || "", fileIds: [id], scheduledFor: item.day, publishedAt: null, planId: item.id });
    s.actionLog.push({ at: nowIso(), type: "reel", success: true, error: null });
  } catch (e) {
    fs.rm(outFile, { force: true }, () => {});
    throw e;
  } finally {
    fs.rm(tmp, { recursive: true, force: true }, () => {});
  }
}

async function nextReel() {
  if (reelBusy || !reelQueue.length) return;
  reelBusy = true;
  const { s, item, before, after, title } = reelQueue.shift(), job = reelJobs.get(item.id);
  job.state = "running";
  try {
    await buildReel(s, item, before, after, title);
    reelJobs.delete(item.id);
  } catch (e) {
    job.state = "failed"; job.error = "ساخت ریلز ممکن نشد. عکس‌ها را با فرمت JPG بفرستید و دوباره امتحان کنید.";
    s.actionLog.push({ at: nowIso(), type: "reel", success: false, error: clip(e.message, 300) });
  }
  save();
  notifyDms(s);
  reelBusy = false;
  nextReel();
}

function requestReel(s, body) {
  const item = s.contentPlan.find((x) => x.id === body.planId);
  if (!item) throw Object.assign(new Error("این ایده دیگر در برنامه نیست. صفحه را تازه کنید."), { status: 404 });
  const job = reelJobs.get(item.id);
  if (job && job.state !== "failed") throw Object.assign(new Error("ریلز این ایده در حال ساخت است."), { status: 409 });
  const photo = (id) => s.media.find((m) => m.id === id && m.planId === item.id && m.mime.startsWith("image/") && !m.removed);
  const before = photo(body.before), after = photo(body.after);
  if (!before || !after || before === after) throw Object.assign(new Error("یک عکس قبل و یک عکس بعد از همین ایده انتخاب کنید."), { status: 400 });
  if (!photoFormat(path.join(UPLOAD_DIR, before.file)) || !photoFormat(path.join(UPLOAD_DIR, after.file))) throw Object.assign(new Error("ریلز فقط با عکس JPG، PNG یا WebP ساخته می‌شود."), { status: 415 });
  const recent = s.media.filter((m) => m.by === "yara" && m.mime === "video/mp4" && Date.now() - Date.parse(m.at) < DAY).length;
  if (quotaLeft(s, "reels") <= 0) throw quotaError("reels");
  if (recent >= REELS_PER_DAY) throw Object.assign(new Error("هر روز تا " + REELS_PER_DAY + " ریلز می‌شود ساخت. فردا دوباره امتحان کنید."), { status: 429 });
  useQuota(s, "reels");
  reelJobs.set(item.id, { salon: s.id, state: "queued", error: null });
  reelQueue.push({ s, item, before, after, title: clip(String(body.text || "").replace(/\s+/g, " ").trim(), 34) });
  nextReel();
}
function streamMedia(res, m, inline) {
  if (m.removed) return fail(res, 410, "این فایل بعد از " + MEDIA_DAYS + " روز پاک شده است.");
  const file = path.join(UPLOAD_DIR, m.file);
  fs.stat(file, (err, st) => {
    if (err) return fail(res, 404, "فایل پیدا نشد.");
    const disp = (inline && UPLOAD_TYPES.test(m.mime) ? "inline" : "attachment") + "; filename*=UTF-8''" + encodeURIComponent(m.name);
    res.writeHead(200, { "Content-Type": m.mime, "Content-Length": st.size, "Content-Disposition": disp,
      "Cache-Control": "private, max-age=3600", "X-Content-Type-Options": "nosniff", "Content-Security-Policy": "sandbox; default-src 'none'" });
    fs.createReadStream(file).pipe(res);
  });
}

// Remove upload files older than MEDIA_DAYS (records stay, marked removed).
function cleanupMedia() {
  const cutoff = Date.now() - MEDIA_DAYS * DAY;
  let changed = false;
  for (const s of Object.values(db.salons)) {
    for (const m of s.media) {
      if (!m.removed && Date.parse(m.at) < cutoff) {
        fs.rm(path.join(UPLOAD_DIR, m.file), { force: true }, () => {});
        m.removed = true;
        changed = true;
      }
    }
  }
  if (changed) save();
  fs.readdir(VOICE_DIR, (err, names) => {
    for (const n of err ? [] : names) fs.stat(path.join(VOICE_DIR, n), (e, st) => { if (!e && st.mtimeMs < cutoff) fs.rm(path.join(VOICE_DIR, n), { force: true }, () => {}); });
  });
}

module.exports = { VOICE_DIR, VOICE_MAX, VOICE_TYPES, keepVoice, serveVoice, receiveUpload, FFMPEG_BIN, REEL_FONT, REELS_PER_DAY, REEL_TIMEOUT_MS, REEL_HOLD, REEL_WIPE, reelJobs, reelQueue, reelBusy, photoFormat, reelStillArgs, reelVideoArgs, runFfmpeg, buildReel, nextReel, requestReel, streamMedia, cleanupMedia };
