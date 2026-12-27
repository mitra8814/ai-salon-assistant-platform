// Read models: what a salon panel sees (salonView) and what the operator sees
// (adminView), assembled from the domain modules. Never carries secrets.
"use strict";


const { TRIAL_HOURS, CONTACT, MAX_UPLOAD_MB, MEDIA_DAYS, WINBACK_DAYS, BOXAPI_KEY, DATA_API_KEY, AI_API_KEY } = require("./config");
const { nowIso, addDays, tehranToday } = require("./util");
const { planLimits, usageOf, status, features } = require("./plans");
const { calendar, slotsText } = require("./schedule");
const { summary, reminders, monthlyReport, DM_WINDOW_MS } = require("./analytics");
const { usageCost, isPhoto, analysisRunning, rivalRunning, rivalSuggestions, rivalNextAt, analysisNextAt, contentRunning, contentChecks } = require("./ai");
const { reelJobs } = require("./media");
const { autoEnabled } = require("./instagram");

const publicMedia = (m) => ({ id: m.id, at: m.at, by: m.by, name: m.name, mime: m.mime, size: m.size, note: m.note, planId: m.planId || null, removed: !!m.removed });

function salonView(s) {
  const st = status(s);
  const f = features(s);
  const base = {
    name: s.name, status: st, plan: s.plan, trialHours: TRIAL_HOURS, quota: { month: usageOf(s).month, used: { ...usageOf(s) }, limits: planLimits(s) },
    trialStartedAt: s.trialStartedAt, trialEndsAt: s.trialEndsAt, now: nowIso(), contact: CONTACT,
    summary: summary(s), features: f, mediaDays: MEDIA_DAYS, maxUploadMb: MAX_UPLOAD_MB,
    instagram: s.instagram ? { connected: true, username: s.instagram.username } : { connected: false }, instagramReady: !!BOXAPI_KEY,
  };
  if (st === "expired") return base; // locked: results summary and plans only
  const view = { ...base, handbook: s.handbook, slots: s.slots, schedule: calendar(s).filter((x) => x.day >= addDays(tehranToday(), -14)), slotsText: slotsText(s),
    scheduleTemplate: s.scheduleTemplate, scheduleTemplateAuto: !!s.scheduleTemplateAuto };
  if (f.results) {
    // Read-only copy of the page's DMs and comments, so the owner sees what the Yara team answered.
    view.dms = s.inbox.slice(-600).map((m) => ({ id: m.id, at: m.at, dir: m.dir, kind: m.kind, peer: m.peer, peerName: m.peerName,
      deleted: !!m.deleted || undefined, edited: !!m.edited || undefined, text: m.text || m.raw || "", attachments: (m.attachments || []).map((a) => ({ type: a.type, ...(isPhoto(a) && a.url ? { src: a.url } : {}), ...(a.type === "audio" && (a.local || a.url) ? { src: a.local ? "/v/" + a.local : a.url } : {}) })), pending: !!m.pending, failed: !!m.failed, replyTo: m.replyTo,
      auto: !!m.auto, by: m.by || null, error: m.failed ? m.error : undefined, topic: m.topic || undefined, aiStatus: m.aiStatus || undefined, service: m.service || undefined,
      needsOwner: m.needsOwner && !m.needsOwner.resolvedAt ? { reason: m.needsOwner.reason, note: m.needsOwner.note } : null,
      answered: !!(m.needsOwner && m.needsOwner.resolvedAt) || undefined })); // owner tapped «جواب دادم» (maybe answered from the Instagram app)
    view.autoReply = autoEnabled(s); view.photoApprovals = s.photoApprovals || {};
    view.dmBookings = s.dmBookings || {};
    view.aiReady = !!AI_API_KEY;
    view.contacts = Object.fromEntries(Object.entries(s.contacts).filter(([, c]) => c.username || c.name).map(([k, c]) => [k, { username: c.username, name: c.name }]));
    view.conversations = [...s.conversations].sort((a, b) => Date.parse(b.at) - Date.parse(a.at));
    view.dailyNotes = [...s.dailyNotes].sort((a, b) => Date.parse(b.at) - Date.parse(a.at));
  }
  if (f.content) {
    view.media = s.media.filter((m) => m.by === "salon").map(publicMedia).sort((a, b) => Date.parse(b.at) - Date.parse(a.at));
    view.posts = [...s.posts].sort((a, b) => Date.parse(b.at) - Date.parse(a.at)).map((p) => ({ ...p,
      files: p.fileIds.map((id) => s.media.find((m) => m.id === id)).filter(Boolean).map(publicMedia) }));
    view.contentPlan = s.contentPlan.filter((x) => x.day >= addDays(tehranToday(), -1)).sort((a, b) => String(a.day).localeCompare(String(b.day)));
    view.contentPlanMeta = s.contentPlanMeta || null; view.contentPlanRunning = contentRunning.has(s.id); view.contentChecks = contentChecks(s);
    view.reelJobs = Object.fromEntries([...reelJobs].filter(([, j]) => j.salon === s.id).map(([id, j]) => [id, { state: j.state, error: j.error }]));
    view.reelsRunning = Object.values(view.reelJobs).some((j) => j.state !== "failed");
    view.tips = [...s.tips].sort((a, b) => Date.parse(b.at) - Date.parse(a.at)).slice(0, 14);
  }
  if (f.analysis) {
    view.analysis = s.analysis; view.analysisRequestedAt = s.analysisRequestedAt; view.analysisError = s.analysisError || null;
    view.analysisRunning = !!(s.pageFetch && !s.pageFetch.done) || analysisRunning.has(s.id);
    view.analysisAuto = !!s.instagram; view.analysisNextAt = analysisNextAt(s);
  }
  if (f.report) view.report = monthlyReport(s);
  if (f.customers) {
    view.customers = [...s.customers].sort((a, b) => String(a.name).localeCompare(String(b.name), "fa"));
    view.visits = [...s.visits].sort((a, b) => String(b.date).localeCompare(String(a.date)));
    view.reminderRules = s.reminderRules;
    view.reminders = reminders(s);
    view.winbackDays = WINBACK_DAYS;
    view.dmWindowHours = DM_WINDOW_MS / 3600000;
  }
  if (f.competitors) {
    view.competitors = [...s.competitors].sort((a, b) => Date.parse(b.at) - Date.parse(a.at));
    Object.assign(view, { rivals: s.rivals, maxRivals: planLimits(s).maxRivals, rivalReport: s.rivalReport || null, rivalError: s.rivalError || null,
      rivalRunning: rivalRunning.has(s.id), rivalReady: !!DATA_API_KEY, rivalSuggestions: s.rivalSuggestions ? s.rivalSuggestions.list : null, rivalNextAt: rivalNextAt(s) });
  }
  return view;
}

function adminView(s) {
  return { ...s, quota: { used: { ...usageOf(s) }, limits: planLimits(s) }, status: status(s), summary: summary(s), features: features(s), reminders: reminders(s), report: monthlyReport(s), autoActive: autoEnabled(s),
    media: s.media.map(publicMedia), dmWindowHours: DM_WINDOW_MS / 3600000,
    pageFetch: s.pageFetch ? { requestedAt: s.pageFetch.requestedAt, done: s.pageFetch.done, posts: s.pageFetch.posts ? s.pageFetch.posts.length : null, profile: s.pageFetch.profile } : null,
    analysisRunning: !!(s.pageFetch && !s.pageFetch.done) || analysisRunning.has(s.id),
    rivalRunning: rivalRunning.has(s.id), rivalReady: !!DATA_API_KEY, maxRivals: planLimits(s).maxRivals, contentPlanRunning: contentRunning.has(s.id),
    aiCostUsd: Math.round(usageCost(s.aiUsageByModel) * 1000) / 1000 };
}

module.exports = { publicMedia, salonView, adminView };
