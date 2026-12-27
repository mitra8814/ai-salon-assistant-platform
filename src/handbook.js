// The salon handbook: plain-text rendering for AI prompts and the operator's
// "copy for AI" flow, plus strict input cleaning. Topics the owner has not
// allowed are left out of what the AI can read.
"use strict";


const { clip } = require("./util");
const { weekSlotsText } = require("./schedule");

// Plain-text handbook for pasting into the AI reply prompt.
// What Yara may answer: the owner ticks topics in the handbook and can add a note to each. An unticked topic's data
// is left out of what the AI reads, so it cannot slip into a reply. A missing entry counts as ticked.
const ANSWER_TOPICS = { address: "نشانی", phone: "شماره تماس", card: "شماره کارت", payments: "راه‌های پرداخت", prices: "قیمت خدمات", durations: "مدت زمان خدمات",
  booking: "پاسخگویی بر اساس برنامه هفته", deposit: "بیعانه و قوانین لغو و تأخیر", staff: "پرسنل و تخصص‌ها", faq: "سؤال‌های پرتکرار", aftercare: "مراقبت بعد از خدمت", discount: "تخفیف" };
function handbookText(s, forAi = false) {
  const h = s.handbook || {};
  const on = (k) => !forAi || !(h.answers && h.answers[k] && h.answers[k].on === false);
  const v = (x) => (x == null || String(x).trim() === "" ? "—" : String(x).trim());
  const rows = (list, fmt) => (Array.isArray(list) && list.length ? list.map(fmt).join("\n") : "—");
  return [
    `دفترچه سالن: ${s.name}`, "",
    "اطلاعات پایه",
    ...(on("address") ? [`آدرس: ${v(h.address)}`] : []), ...(on("phone") ? [`شماره تماس: ${v(h.phone)}`] : []),
    ...(on("payments") ? [`پرداخت: ${v(h.payments)}`] : []), ...(on("card") ? [`شماره کارت: ${v(h.cardNumber)}`] : []), "",
    `خدمات (خدمت${on("prices") ? " | قیمت" : ""}${on("durations") ? " | مدت" : ""}${on("staff") ? " | پرسنل" : ""} | نیاز به عکس)`,
    rows(h.services, (r) => [v(r.name), ...(on("prices") ? [v(r.price)] : []), ...(on("durations") ? [v(r.duration)] : []), ...(on("staff") ? [v(r.staff)] : []), r.needsPhoto ? "بله" : "خیر"].join(" | ")),
    `قیمت از روی عکس را چه کسی می‌دهد: ${v(h.photoPricing)}`, "",
    ...(on("staff") ? ["پرسنل (نام | تخصص | ساعت حضور | قابل انتخاب)", rows(h.staff, (r) => `${v(r.name)} | ${v(r.specialty)} | ${v(r.hours)} | ${r.selectable ? "بله" : "خیر"}`), ""] : []),
    "قوانین رزرو",
    ...(on("deposit") ? [`بیعانه: ${v(h.deposit)}`, `لغو و جابه‌جایی: ${v(h.cancel)}`, `تأخیر: ${v(h.late)}`] : []),
    `تست حساسیت یا مشاوره: ${v(h.allergy)}`, `اطلاعات لازم برای رزرو: ${v(h.bookingInfo)}`, "",
    ...(on("discount") ? ["تخفیف", `اجازه و سقف: ${v(h.discount)}`, `یک‌جا یا پله‌ای: ${v(h.discountSteps)}`, `پیشنهاد برای مشتری مردد: ${v(h.hesitant)}`, ""] : []),
    "لحن",
    `ضمیر: ${v(h.pronoun)}`, `ایموجی: ${v(h.emoji)}`, `شروع پیام: ${v(h.greeting)}`, `نام پذیرش: ${v(h.operatorName)}`,
    `به جای «همکارم» بگو: ${v(h.colleague)}`,
    `نمونه جواب‌های قبلی:\n${v(h.samples)}`, `هرگز نگو: ${v(h.never)}`, "",
    "ارجاع به صاحب سالن",
    `${Array.isArray(h.escalate) && h.escalate.length ? h.escalate.join("، ") : "—"}${h.escalateOther ? "، " + h.escalateOther : ""}`, "",
    ...(on("faq") ? ["سؤال‌های پرتکرار", rows(h.faq, (r) => `س: ${v(r.q)}\nج: ${v(r.a)}`), ""] : []),
    ...(on("booking") ? ["برنامه این هفته (ساعت‌های خالی و رزروشده هر خدمت)", weekSlotsText(s), ""] : []),
    "اجازه جواب",
    ...Object.entries(ANSWER_TOPICS).map(([k, label]) => { const a = (h.answers && h.answers[k]) || {}; return `${label}: ${a.on === false ? "اجازه ندارد" : "اجازه دارد"}${a.note ? " | توضیح صاحب سالن: " + a.note : ""}`; }),
  ].join("\n");
}
// ---------- input cleaning ----------
function cleanHandbook(h) {
  const out = {};
  const text = ["address", "phone", "payments", "cardNumber", "photoPricing", "deposit", "cancel",
    "late", "allergy", "bookingInfo", "discount", "discountSteps", "hesitant", "pronoun", "emoji", "greeting",
    "operatorName", "colleague", "samples", "never", "escalateOther"];
  for (const k of text) out[k] = clip(h[k], 4000);
  const list = (arr, fields, bools = []) => (Array.isArray(arr) ? arr.slice(0, 60).map((r) => {
    const o = {};
    for (const f of fields) o[f] = clip(r && r[f], 500);
    for (const b of bools) o[b] = !!(r && r[b]);
    return o;
  }) : []);
  out.services = list(h.services, ["name", "price", "duration", "staff"], ["needsPhoto"]);
  out.staff = list(h.staff, ["name", "specialty", "hours"], ["selectable"]);
  out.faq = list(h.faq, ["q", "a"]);
  out.escalate = Array.isArray(h.escalate) ? h.escalate.slice(0, 20).map((x) => clip(x, 100)) : [];
  out.answers = Object.fromEntries(Object.keys(ANSWER_TOPICS).map((k) => { const a = (h.answers && h.answers[k]) || {}; return [k, { on: a.on !== false, note: clip(a.note, 500) }]; }));
  return out;
}

module.exports = { ANSWER_TOPICS, handbookText, cleanHandbook };
