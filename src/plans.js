// Plans, quotas and feature gates. Every plan has every feature; plans differ by
// how much of each AI feature they may use per Shamsi month (Tehran time).
"use strict";


const TOPICS = ["قیمت", "رزرو", "مراقبت", "سایر"];
const OUTCOMES = ["رزرو", "پیگیری", "ارجاع به سالن", "از دست رفته", "غیرمشتری"];
const PLANS = ["trial", "A", "B", "C"];
const PAID_PLANS = ["A", "B", "C"]; // پایه، پرو، مکس
// Every plan has every feature; plans differ by how much they can use each month (Shamsi month, Tehran time).
// Sized so that each plan's AI and data costs stay under half its price (see the PRD pricing log).
const PLAN_LIMITS = {
  trial: { dm: 100, analysis: 1, rivalReports: 1, contentPlans: 1, reels: 5, maxRivals: 3, dailyFit: true, strongAnalysis: false },
  A: { dm: 450, analysis: 1, rivalReports: 1, contentPlans: 5, reels: 10, maxRivals: 3, dailyFit: false, strongAnalysis: false },
  B: { dm: 1500, analysis: 2, rivalReports: 2, contentPlans: 5, reels: 30, maxRivals: 5, dailyFit: true, strongAnalysis: false },
  C: { dm: 2500, analysis: 5, rivalReports: 5, contentPlans: 5, reels: 150, maxRivals: 5, dailyFit: true, strongAnalysis: true },
};
const QUOTA_NAMES = { dm: "پاسخ خودکار دایرکت", analysis: "تحلیل پیج", rivalReports: "تحلیل رقبا", contentPlans: "برنامه محتوا", reels: "ریلز" };
const planLimits = (s) => PLAN_LIMITS[s.plan] || PLAN_LIMITS.trial;
function usageMonth(d = new Date()) {
  const p = Object.fromEntries(new Intl.DateTimeFormat("en-US-u-ca-persian-nu-latn", { year: "numeric", month: "numeric", timeZone: "Asia/Tehran" }).formatToParts(d).map((x) => [x.type, x.value]));
  return p.year + "-" + p.month;
}
function usageOf(s) {
  const month = usageMonth();
  if (!s.usage || s.usage.month !== month) s.usage = { month, dm: 0, analysis: 0, rivalReports: 0, contentPlans: 0, reels: 0 };
  return s.usage;
}
const quotaLeft = (s, k) => planLimits(s)[k] - usageOf(s)[k];
const useQuota = (s, k) => { usageOf(s)[k]++; };
const quotaError = (k) => Object.assign(new Error("سهمیه " + QUOTA_NAMES[k] + " این ماه تمام شده است. برای ادامه، پلن را ارتقا دهید."), { status: 429 });
const FORMATS = ["پست", "ریل", "استوری", "کاروسل"];

// Which plan opens each feature. A running trial opens everything. "trial" = also open before the trial starts.
const FEATURE_RULES = {
  handbook: "all", slots: "all", results: "trial",
  content: "A", analysis: "A", report: "A",
  story: "B", customers: "B", competitors: "B",
};
// ---------- plans and features ----------
function status(s, now = Date.now()) {
  if (PAID_PLANS.includes(s.plan)) return "active";
  if (!s.trialStartedAt) return "not_started";
  return now < Date.parse(s.trialEndsAt) ? "trial" : "expired";
}

function featureOn(s, feature) {
  const st = status(s);
  if (st === "expired") return false;
  if (st === "trial" || st === "active") return true; // every plan has every feature; quotas set the difference
  const rule = FEATURE_RULES[feature];
  return rule === "all" || rule === "trial"; // before the trial starts
}
const features = (s) => Object.fromEntries(Object.keys(FEATURE_RULES).map((f) => [f, featureOn(s, f)]));

module.exports = { TOPICS, OUTCOMES, PLANS, PAID_PLANS, PLAN_LIMITS, QUOTA_NAMES, planLimits, usageMonth, usageOf, quotaLeft, useQuota, quotaError, FORMATS, FEATURE_RULES, status, featureOn, features };
