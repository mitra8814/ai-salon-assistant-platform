// Salon panel app (extracted from salon.html).
(function () {
  "use strict";

  // Prices shown in the panel; edit here when they change.
  const PLAN_INFO = {
    A: { name: "پایه", price: "۱٬۵۰۰٬۰۰۰", items: ["همه امکانات یارا", "۴۵۰ پاسخ خودکار دایرکت در ماه", "تحلیل پیج ماهی ۱ بار", "تحلیل رقبا ماهی ۱ بار، تا ۳ رقیب", "برنامه محتوای هفتگی", "۱۰ ریلز قبل و بعد در ماه"] },
    B: { name: "پرو", price: "۲٬۵۰۰٬۰۰۰", items: ["همه امکانات یارا", "۱٬۵۰۰ پاسخ خودکار دایرکت در ماه", "تحلیل پیج ماهی ۲ بار", "تحلیل رقبا ماهی ۲ بار، تا ۵ رقیب", "برنامه محتوای هفتگی و هماهنگی روزانه با نوبت‌ها", "۳۰ ریلز قبل و بعد در ماه"] },
    C: { name: "مکس", price: "۳٬۵۰۰٬۰۰۰", items: ["همه امکانات یارا", "۲٬۵۰۰ پاسخ خودکار دایرکت در ماه", "تحلیل پیج هفتگی با مدل پیشرفته‌تر", "تحلیل رقبا هفتگی، تا ۵ رقیب", "برنامه محتوای هفتگی و هماهنگی روزانه با نوبت‌ها", "تا ۵ ریلز قبل و بعد در روز"] },
  };
  // Tabs: key, label, feature that unlocks it, plan label, short description shown when locked.
  const TABS = [
    { key: "home", label: "خانه" },
    { key: "dms", label: "دایرکت‌ها", feature: "results", plan: "A", desc: "همه دایرکت‌ها و کامنت‌های پیج شما، با جوابی که یارا به هر مشتری داده است." },
    { key: "handbook", label: "دفترچه سالن", feature: "handbook" },
    { key: "content", label: "محتوا", feature: "content", plan: "A", desc: "برنامه محتوای هفته از روی نوبت‌های واقعی سالن، راهنمای فیلم‌برداری روزانه و ساخت ریلز قبل و بعد از عکس‌های شما." },
    { key: "slots", label: "برنامه هفتگی", feature: "slots" },
    { key: "analysis", label: "تحلیل پیج", feature: "analysis", plan: "A", desc: "امتیاز سلامت پیج از ۱۰۰، نقاط قوت و ضعف، و پیشنهادهای مشخص برای هفته بعد." },
    { key: "competitors", label: "تحلیل رقبا", feature: "competitors", plan: "A", desc: "گزارش هفتگی از آنچه سالن‌های اطراف منتشر می‌کنند و چه چیزی برایشان جواب داده." },
    { key: "customers", label: "مشتری‌ها و یادآوری", feature: "customers", plan: "A", desc: "یادآوری ترمیم رنگ، تمدید کراتین و ناخن در زمان درست، و برگرداندن مشتری‌هایی که مدتی نیامده‌اند." },
    { key: "report", label: "گزارش ماهانه", feature: "report", plan: "A", desc: "هر ماه: رزروها و ارزششان، پست‌های آماده‌شده، یادآوری‌ها و مشتری‌های جدید." },
    { key: "plans", label: "پلن‌ها" },
  ];
  const ESCALATE = ["شکایت یا نارضایتی", "سؤال پزشکی، حساسیت یا بارداری", "پکیج عروس یا رزرو گروهی", "تخفیف بیش از حد مجاز", "همکاری تبلیغاتی یا استخدام", "پیام با لحن تند"];
  const MONTHS = ["فروردین", "اردیبهشت", "خرداد", "تیر", "مرداد", "شهریور", "مهر", "آبان", "آذر", "دی", "بهمن", "اسفند"];

  const token = location.pathname.split("/").filter(Boolean)[1] || "";
  const $ = (id) => document.getElementById(id);
  const main = $("main");
  let state = null, tab = "home", dirty = false;

  function el(tag, cls, text) {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = String(text);
    return n;
  }
  // Stroke icons (24px grid), drawn with currentColor.
  const ICONS = {
    home: ["M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"],
    dms: ["M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.6A8 8 0 1 1 21 12z"],
    content: ["M5 6h9a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2z", "m16 10 5-3v10l-5-3"],
    customers: ["M9 11.5a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7z", "M3 20c0-3.3 2.7-6 6-6s6 2.7 6 6", "M16 4.5a3.5 3.5 0 0 1 0 7M21 20c0-2.6-1.6-4.8-4-5.6"],
    more: ["M5 12h.01M12 12h.01M19 12h.01"],
    toRight: ["m9 5 7 7-7 7"], toLeft: ["m15 5-7 7 7 7"], // arrows drawn, not ‹ ›, which browsers mirror in RTL text
    lock: ["M7 11V8a5 5 0 0 1 10 0v3", "M6 11h12a1 1 0 0 1 1 1v8a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1v-8a1 1 0 0 1 1-1z"],
    mic: ["M12 3a3 3 0 0 0-3 3v6a3 3 0 0 0 6 0V6a3 3 0 0 0-3-3z", "M5 11a7 7 0 0 0 14 0M12 18v3"],
    send: ["M21 3 10 14", "M21 3 14.5 21l-4.5-7-7-4.5z"],
    trash: ["M4 7h16M10 11v6M14 11v6", "M6 7l1 13h10l1-13M9 7V4h6v3"],
    sparkle: ["M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9z", "M19 15l.8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8z"],
    play: ["M7 4.5v15l12.5-7.5z"],
    pause: ["M7 4.5h3.5v15H7zM13.5 4.5H17v15h-3.5z"],
  };
  function icon(name, cls) {
    const NS = "http://www.w3.org/2000/svg";
    const s = document.createElementNS(NS, "svg");
    s.setAttribute("viewBox", "0 0 24 24"); s.setAttribute("aria-hidden", "true"); s.setAttribute("class", cls || "ico");
    for (const d of ICONS[name]) { const p = document.createElementNS(NS, "path"); p.setAttribute("d", d); s.append(p); }
    if (name === "more") s.style.strokeWidth = "3";
    return s;
  }
  const ico = icon; // for code where a local is already called "icon"
  const fa = (n) => Number(n || 0).toLocaleString("fa-IR");
  // Share of answered customer messages that Yara answered itself, e.g. "۷۵٪".
  const yaraShare = (s) => s.replies ? fa(Math.round((100 * s.yaraReplies) / s.replies)) + "٪" : "—";
  // Persian zero (۰) looks like a dot, so separators next to numbers use "|" instead of "·".
  const SEP = " | ";
  const toman = (n) => (n >= 1e6 ? fa(Math.round(n / 1e5) / 10) + " میلیون تومان" : fa(n) + " تومان");
  const dt = new Intl.DateTimeFormat("fa-IR-u-ca-persian", { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "Asia/Tehran" });
  const dd = new Intl.DateTimeFormat("fa-IR-u-ca-persian", { weekday: "short", day: "numeric", month: "long", timeZone: "Asia/Tehran" });
  const fmtTime = (iso) => (iso ? dt.format(new Date(iso)) : "—");
  const fmtDay = (d) => (d ? dd.format(new Date(d + "T12:00:00Z")) : "—");
  const fmtSize = (b) => (b >= 1048576 ? fa(Math.round(b / 104857.6) / 10) + " مگابایت" : fa(Math.max(1, Math.round(b / 1024))) + " کیلوبایت");
  const today = () => new Date(Date.now() + 3.5 * 3600000).toISOString().slice(0, 10);
  // Jalali <-> Gregorian (33-year arithmetic; exact for 1300–1500).
  function g2j(gy, gm, gd) {
    const gdm = [0, 31, 59, 90, 120, 151, 181, 212, 243, 273, 304, 334];
    const gy2 = gm > 2 ? gy + 1 : gy;
    let days = 355666 + 365 * gy + Math.floor((gy2 + 3) / 4) - Math.floor((gy2 + 99) / 100) + Math.floor((gy2 + 399) / 400) + gd + gdm[gm - 1];
    let jy = -1595 + 33 * Math.floor(days / 12053); days %= 12053;
    jy += 4 * Math.floor(days / 1461); days %= 1461;
    if (days > 365) { jy += Math.floor((days - 1) / 365); days = (days - 1) % 365; }
    return days < 186 ? [jy, 1 + Math.floor(days / 31), 1 + (days % 31)] : [jy, 7 + Math.floor((days - 186) / 30), 1 + ((days - 186) % 30)];
  }
  function j2g(jy, jm, jd) {
    jy += 1595;
    let days = -355668 + 365 * jy + Math.floor(jy / 33) * 8 + Math.floor(((jy % 33) + 3) / 4) + jd + (jm < 7 ? (jm - 1) * 31 : (jm - 7) * 30 + 186);
    let gy = 400 * Math.floor(days / 146097); days %= 146097;
    if (days > 36524) { gy += 100 * Math.floor(--days / 36524); days %= 36524; if (days >= 365) days++; }
    gy += 4 * Math.floor(days / 1461); days %= 1461;
    if (days > 365) { gy += Math.floor((days - 1) / 365); days = (days - 1) % 365; }
    let gd = days + 1, gm = 0;
    const ml = [0, 31, (gy % 4 === 0 && gy % 100 !== 0) || gy % 400 === 0 ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
    for (gm = 0; gm < 13 && gd > ml[gm]; gm++) gd -= ml[gm];
    return [gy, gm, gd];
  }
  const J_MONTHS = ["فروردین", "اردیبهشت", "خرداد", "تیر", "مرداد", "شهریور", "مهر", "آبان", "آذر", "دی", "بهمن", "اسفند"];
  // Shamsi day/month/year picker; .value is the ISO Gregorian date ("" if empty, null if the day doesn't exist).
  function jDateInput(id, iso, yearsBack, yearsAhead) {
    const w = el("div", "jdate");
    const [cy] = g2j(...today().split("-").map(Number));
    const sel = (label, opts) => { const s = el("select"); s.setAttribute("aria-label", label); opts.forEach(([v, t]) => { const o = el("option", null, t); o.value = v; s.append(o); }); w.append(s); return s; };
    const d = sel("روز", [["", "روز"], ...Array.from({ length: 31 }, (_, i) => [i + 1, fa(i + 1)])]);
    const m = sel("ماه", [["", "ماه"], ...J_MONTHS.map((n, i) => [i + 1, n])]);
    const y = sel("سال", [["", "سال"], ...Array.from({ length: yearsBack + yearsAhead + 1 }, (_, i) => cy + yearsAhead - i).map((v) => [v, fa(v).replace(/٬/g, "")])]);
    d.id = id;
    if (iso) { const [jy, jm, jd] = g2j(...iso.split("-").map(Number)); d.value = jd; m.value = jm; y.value = jy; }
    Object.defineProperty(w, "value", { get() {
      if (!d.value && !m.value && !y.value) return "";
      if (!d.value || !m.value || !y.value) return null;
      const jy = +y.value, jm = +m.value, jd = +d.value, g = j2g(jy, jm, jd), back = g2j(...g);
      if (back[1] !== jm || back[2] !== jd) return null;
      return g[0] + "-" + String(g[1]).padStart(2, "0") + "-" + String(g[2]).padStart(2, "0");
    } });
    return w;
  }
  function toast(t) { const n = $("toast"); n.textContent = t; n.hidden = false; clearTimeout(toast.t); toast.t = setTimeout(() => { n.hidden = true; }, 2400); }

  const base = "/api/s/" + encodeURIComponent(token);
  async function api(path, body, method) {
    const opts = body !== undefined ? { method: method || "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) } : { method: method || "GET" };
    const r = await fetch(base + path, opts);
    const data = await r.json().catch(() => ({}));
    if (!r.ok) throw Object.assign(new Error(data.error || "خطا در اتصال"), { status: r.status, data });
    return data;
  }
  async function act(path, body, method, msg) {
    try { state = await api(path, body, method); dirty = false; if (msg) toast(msg); render(); return true; }
    catch (err) { toast(err.message); return false; }
  }
  async function copy(text) {
    try { await navigator.clipboard.writeText(text); toast("کپی شد"); }
    catch (_) {
      const ta = el("textarea"); ta.value = text; ta.style.position = "fixed"; ta.style.opacity = "0"; document.body.append(ta); ta.select();
      try { document.execCommand("copy"); toast("کپی شد"); } catch (__) { toast("متن را انتخاب و کپی کنید"); }
      ta.remove();
    }
  }
  // Marks a table (header row first) to collapse into cards on phones, labelling each cell with its column.
  function stackable(t) {
    const heads = [...t.rows[0].cells].map((c) => c.textContent);
    for (const r of [...t.rows].slice(1)) [...r.cells].forEach((c, i) => c.setAttribute("data-label", heads[i] || ""));
    t.classList.add("stack");
    return t;
  }
  function button(text, cls, onclick) { const b = el("button", "btn " + (cls || "btn-ghost btn-small"), text); b.type = "button"; b.onclick = onclick; return b; }

  function remaining() {
    if (!state || !state.trialEndsAt) return "";
    const ms = Date.parse(state.trialEndsAt) - Date.now();
    if (ms <= 0) return "تمام شد";
    const h = Math.floor(ms / 3600000), m = Math.floor((ms % 3600000) / 60000), d = Math.floor(h / 24);
    return (d ? fa(d) + " روز و " + fa(h % 24) + " ساعت" : fa(h) + " ساعت و " + fa(m) + " دقیقه") + " باقی‌مانده";
  }

  const isOn = (t) => !t.feature || state.features[t.feature];
  function planLabel(p) { return "پلن " + (PLAN_INFO[p] ? PLAN_INFO[p].name : p); }

  function drawHeader() {
    $("salonName").textContent = state.name;
    const chip = $("statusChip");
    const map = {
      not_started: ["تست هنوز شروع نشده", "chip warn"],
      trial: ["تست رایگان" + SEP + remaining(), "chip"],
      expired: ["دوره تست تمام شد", "chip bad"],
      active: ["پلن فعال: " + (PLAN_INFO[state.plan] ? PLAN_INFO[state.plan].name : state.plan), "chip good"],
    };
    const [t, c] = map[state.status] || ["", "chip"];
    chip.textContent = t; chip.className = c;
    const nav = $("tabs");
    nav.hidden = state.status === "expired";
    nav.replaceChildren();
    // Red count on DMs: how many customers (accounts) are waiting for the salon's answer.
    const waiting = state.dms && isOn(TABS.find((t) => t.key === "dms") || {}) ? dmCounts().wait : 0;
    const badge = (b, label) => { if (!waiting) return; b.append(el("span", "count hot", fa(waiting))); b.setAttribute("aria-label", label + "، " + fa(waiting) + " منتظر پاسخ شما"); };
    for (const t of TABS) {
      const b = el("button");
      if (!isOn(t)) b.append(icon("lock", "ico sm"));
      b.append(document.createTextNode(t.label));
      if (t.key === "dms") badge(b, t.label);
      b.setAttribute("role", "tab");
      b.setAttribute("aria-selected", String(t.key === tab));
      b.onclick = () => tabTap(t.key);
      nav.append(b);
    }
    // Phone bottom bar: four main places plus "more", which opens every tab in a sheet.
    const bar = $("tabbar");
    bar.hidden = state.status === "expired";
    bar.replaceChildren();
    const MAIN = [["home", "خانه"], ["dms", "دایرکت"], ["content", "محتوا"], ["customers", "مشتری‌ها"]];
    for (const [key, label] of MAIN) {
      const b = el("button"); b.type = "button";
      b.append(icon(key), document.createTextNode(label));
      if (key === "dms") badge(b, label);
      if (tab === key) b.setAttribute("aria-current", "page");
      b.onclick = () => tabTap(key);
      bar.append(b);
    }
    const more = el("button"); more.type = "button";
    more.append(icon("more"), document.createTextNode("بیشتر"));
    if (!MAIN.some(([k]) => k === tab)) more.setAttribute("aria-current", "page");
    more.onclick = openSheet;
    bar.append(more);
  }

  function openSheet() {
    const sh = $("sheet"), box = el("div");
    box.setAttribute("role", "dialog"); box.setAttribute("aria-label", "همه بخش‌ها");
    for (const t of TABS) {
      const b = el("button"); b.type = "button";
      if (!isOn(t)) b.append(icon("lock", "ico sm"));
      b.append(document.createTextNode(t.label));
      if (t.key === tab) b.setAttribute("aria-current", "page");
      b.onclick = () => { closeSheet(); tabTap(t.key); };
      box.append(b);
    }
    sh.replaceChildren(box); sh.hidden = false;
    sh.onclick = (e) => { if (e.target === sh) closeSheet(); };
    document.addEventListener("keydown", sheetKey);
    box.querySelector("button").focus();
  }
  const isField = (n) => n && (n.tagName === "TEXTAREA" || n.tagName === "SELECT" || (n.tagName === "INPUT" && !["checkbox", "radio", "file", "button", "submit"].includes(n.type)));
  document.addEventListener("focusin", (e) => { if (isField(e.target)) document.body.classList.add("typing"); });
  document.addEventListener("focusout", () => { setTimeout(() => { if (!isField(document.activeElement)) document.body.classList.remove("typing"); }, 50); });
  function closeSheet() {
    $("sheet").hidden = true; document.removeEventListener("keydown", sheetKey);
    const cancel = sheetCancel; sheetCancel = null;
    if (cancel) cancel();
  }
  let sheetCancel = null; // what an open question does when the sheet is dismissed
  function sheetKey(e) { if (e.key === "Escape") closeSheet(); }

  // ---------- home ----------
  // One day of the weekly content plan, in full: idea, opening, filming, caption, call to action.
  function planItem(it, today, attach) {
    const box = el("div", "item" + (it.day === today ? " today" : ""));
    const top = el("div", "item-top"); top.append(el("strong", null, fmtDay(it.day) + (it.day === today ? " (امروز)" : "")), el("span", "chip", it.format)); box.append(top);
    if (it.idea) box.append(el("p", null, it.idea));
    const line = (k, v) => { if (v) { const p = el("p", "small"); p.append(el("strong", null, k), document.createTextNode(v)); box.append(p); } };
    line("خدمت: ", it.service);
    line("شروع (۳ ثانیه اول): ", it.hook);
    line("فیلم‌برداری: ", it.shot);
    if (it.caption) { box.append(el("div", "caption", it.caption)); box.append(button("کپی کپشن", null, () => copy(it.caption))); }
    line("دعوت: ", it.cta);
    if (it.why) box.append(el("p", "muted small", "چرا: " + it.why));
    if (attach) box.append(ideaFiles(it));
    return box;
  }
  function drawHome() {
    const frag = document.createDocumentFragment();
    const td = today();
    if (state.status === "not_started") {
      const b = el("div", "banner");
      b.append(el("strong", null, "قبل از شروع: "), document.createTextNode("دفترچه سالن را کامل کنید و ساعت‌های خالی را بگذارید. تست ۱۲ ساعته بعد از تأیید تیم یارا شروع می‌شود."));
      frag.append(b);
    }
    // Instagram page: connected status, or the button to connect it
    if (state.instagramReady) {
      const ig = el("section", "card flex");
      ig.style.justifyContent = "space-between";
      if (state.instagram.connected) {
        ig.append(el("span", null, "پیج اینستاگرام وصل است: @" + state.instagram.username), el("span", "chip good", state.features.results ? "یارا به دایرکت‌ها جواب می‌دهد" : "آماده تحلیل پیج"));
      } else {
        ig.append(el("span", null, (state.features.results ? "برای این‌که یارا به دایرکت‌ها جواب بدهد" : "برای گرفتن تحلیل پیج") + "، پیج اینستاگرام را وصل کنید. ورود از صفحه رسمی اینستاگرام است و رمز پیج را به ما نمی‌دهید."));
        ig.append(button("اتصال پیج اینستاگرام", "btn btn-primary", async (e) => {
          e.target.disabled = true;
          try { const r = await api("/instagram/connect"); location.href = r.url; }
          catch (err) { toast(err.message); e.target.disabled = false; }
        }));
      }
      frag.append(ig);
    }
    // From Saturday (the week starts on Saturday in Iran): remind to set this week's free hours until some are set.
    if (state.features.slots && state.status !== "expired") {
      const ws = weekStartOf(td), we = addDay(ws, 6);
      const written = (state.schedule || []).some((x) => x.kind === "free" && x.day >= ws && x.day <= we);
      if (!written) {
        const c = el("section", "card today-card slots-nudge");
        c.append(el("p", "title", "ساعت‌های خالی این هفته را مشخص کنید"),
          el("p", "small muted", "برای هر خدمت بگویید این هفته چه ساعت‌هایی خالی است. یارا با همین ساعت‌ها به مشتری‌ها وقت پیشنهاد می‌دهد."),
          button("رفتن به برنامه هفتگی", "btn btn-primary", () => switchTab("slots")));
        frag.append(c);
      }
    }
    // Today's job from the weekly plan
    if (state.features.content && state.contentPlan) {
      const items = state.contentPlan.filter((x) => x.day === td);
      const c = el("section", "card today-card");
      const top = el("div", "item-top"); top.append(el("span", "muted small", "کار امروز"));
      if (items[0]) top.append(el("span", "chip", items[0].format));
      c.append(top);
      if (items.length) {
        const it = items[0];
        c.append(el("p", "title", it.idea || it.format));
        if (it.shot) c.append(el("p", "small muted", it.shot));
        const ac = el("div", "flex");
        const up = button("آپلود کلیپ", "btn btn-primary btn-grow", () => switchTab("content"));
        ac.append(up);
        if (it.caption) ac.append(button("کپی کپشن", "btn btn-ghost btn-grow", () => copy(it.caption)));
        c.append(ac);
        if (items.length > 1) c.append(el("p", "muted small", "و " + fa(items.length - 1) + " کار دیگر برای امروز در بخش محتوا."));
      } else {
        const next = state.contentPlan.find((x) => x.day > td);
        c.append(el("p", "title", "امروز کار محتوایی ندارید"));
        c.append(el("p", "small muted", next ? "کار بعدی: " + fmtDay(next.day) + SEP + next.idea : "برنامه هفته بعد جمعه عصر می‌آید."));
      }
      frag.append(c);
    }
    if (state.features.results) frag.append(bookingsCard());
    return frag;
  }

  // Bookings recorded with «رزرو شد» in a DM (or by the Yara team). A row opens its chat in the DMs tab.
  function bookingsCard() {
    const conv = el("section", "card");
    conv.append(el("h2", null, "رزروهای ثبت‌شده"), el("p", "muted small", "هر رزروی که در دایرکت با «رزرو شد» ثبت کنید این‌جا می‌آید. روی هر ردیف بزنید تا گفتگویش باز شود."));
    const booked = state.conversations.filter((c) => c.outcome === "رزرو")
      .map((c) => ({ ...c, bookedAt: (c.peer && (state.dmBookings || {})[c.peer] || {}).at || c.at }))
      .sort((a, b) => Date.parse(b.bookedAt) - Date.parse(a.bookedAt));
    if (!booked.length) conv.append(el("p", "muted small", "هنوز رزروی ثبت نشده است."));
    const cl = el("ul", "list");
    for (const c of booked) {
      const hasChat = c.peer && (state.dms || []).some((m) => m.kind === "dm" && m.peer === c.peer);
      const li = el("li"), r = el(hasChat ? "button" : "div", "row" + (hasChat ? " row-link" : ""));
      const left = el("span");
      left.append(el("strong", null, c.service || "رزرو"), document.createTextNode(c.peer ? "  " + who(c.peer) : ""));
      // appointment time when recorded (older bookings: when it was recorded), then the deposit
      const when = c.appointmentAt ? "نوبت: " + (c.appointmentTime ? dt : dd).format(new Date(c.appointmentAt)) : fmtTime(c.bookedAt);
      r.append(left, el("span", "meta", when + (c.deposit ? SEP + "بیعانه " + toman(c.deposit) : c.value && !c.appointmentAt ? SEP + toman(c.value) : "")));
      if (hasChat) { r.type = "button"; r.setAttribute("aria-label", "باز کردن گفتگوی این رزرو"); r.onclick = () => { dmPeer = c.peer; chatScroll = {}; chatFit = true; switchTab("dms"); }; }
      li.append(r); cl.append(li);
    }
    conv.append(cl);
    return conv;
  }

  // A tab tapped in the menus. Tapping DMs again from inside a chat goes back to the first page of the DM list.
  function tabTap(key) {
    if (key === "dms" && tab === "dms") { dmPeer = null; dmGroup = null; chatScroll = {}; }
    switchTab(key);
  }
  function switchTab(key) {
    if (dirty && !switchTab.confirm) { toast("اول تغییرات را ذخیره کنید، یا دوباره بزنید تا بدون ذخیره بروید"); switchTab.confirm = true; setTimeout(() => { switchTab.confirm = false; }, 3000); return; }
    switchTab.confirm = false; dirty = false; tab = key; render(); window.scrollTo(0, 0);
  }

  function lockedCard(t) {
    const c = el("section", "card lockscreen");
    const icon = el("div", "icon"); icon.append(ico("lock"));
    c.append(icon, el("h2", null, t.label), el("p", "muted", t.desc || ""));
    c.append(el("span", "chip", "با " + planLabel(t.plan) + " باز می‌شود"));
    c.append(button("دیدن پلن‌ها", "btn btn-primary", () => switchTab("plans")));
    return c;
  }

  // Numbers shown when the trial has ended, next to the plans.
  function kpiCards(s) {
    const box = el("div", "kpis");
    const items = [
      [fa(s.bookings), "رزرو قطعی"], [toman(s.bookingValue), "ارزش رزروها"],
      [yaraShare(s), "پیام‌هایی که یارا جواب داد (" + fa(s.replyWindowDays) + " روز اخیر)"],
      [fa(s.afterHours), "پیام بیرون از ساعت کاری که جواب گرفت"], [fa(s.conversations), "کل گفتگوها"], [fa(dmCounts().wait), "در انتظار پیگیری"],
    ];
    for (const [v, l] of items) { const k = el("div", "kpi"); k.append(el("b", null, v), el("span", null, l)); box.append(k); }
    return box;
  }


  // ---------- DMs (read-only) ----------
  let dmPeer = null;
  let chatScroll = {}, chatFit = false; // chatFit: line the page up on the chat the first time it opens
  let chatRefit = null;
  window.addEventListener("resize", () => { clearTimeout(chatRefit && chatRefit.t); if (chatRefit) chatRefit.t = setTimeout(chatRefit, 150); });
  // Voice reply: record in the browser, convert to 16 kHz mono WAV (a format Instagram accepts on every phone), send.
  const VOICE_MAX_SEC = 180;
  // Recording takes over the reply bar, like Instagram: delete, a red dot with the time and a live waveform, and send.
  async function recordVoice(bar, peer, hint, done) {
    let stream;
    try { stream = await navigator.mediaDevices.getUserMedia({ audio: true }); }
    catch (_) { hint.textContent = "اجازه میکروفون داده نشد. از تنظیمات مرورگر اجازه میکروفون را برای این صفحه بدهید."; return; }
    hint.textContent = "";
    const chunks = [], rec = new MediaRecorder(stream);
    let cancelled = false, started = Date.now(), ctx = null, meter = null;
    rec.ondataavailable = (e) => { if (e.data.size) chunks.push(e.data); };
    const clock = el("span", "rec-time", "۰:۰۰"), wave = el("span", "wave live");
    const levels = [];
    try { // live waveform from the microphone level; recording still works without it
      ctx = new (window.AudioContext || window.webkitAudioContext)();
      meter = ctx.createAnalyser(); meter.fftSize = 512; ctx.createMediaStreamSource(stream).connect(meter);
    } catch (_) { meter = null; }
    const samples = new Uint8Array(512);
    const timer = setInterval(() => {
      const sec = Math.floor((Date.now() - started) / 1000);
      clock.textContent = fa(Math.floor(sec / 60)) + ":" + fa(sec % 60).padStart(2, "۰");
      if (meter) {
        meter.getByteTimeDomainData(samples);
        let sum = 0; for (const v of samples) sum += (v - 128) * (v - 128);
        levels.push(Math.min(1, Math.sqrt(sum / samples.length) / 40));
        drawBars(wave, levels.slice(-36), 36);
      }
      if (sec >= VOICE_MAX_SEC) finish();
    }, 100);
    const stopAll = () => { clearInterval(timer); stream.getTracks().forEach((tr) => tr.stop()); ctx && ctx.close && ctx.close(); };
    const send = iconButton("send", "ارسال ویس", "send", finish);
    // Sending takes a few seconds (Instagram fetches the file), so the tap shows at once: the bar says "sending"
    // and the voice appears in the chat, like Instagram.
    let sending = null;
    function finish() {
      if (rec.state === "inactive") return;
      send.disabled = del.disabled = true;
      box.replaceChildren(el("span", "spinner"), el("span", "rec-time", "در حال ارسال ویس…"));
      const msgs = bar.closest(".card") && bar.closest(".card").querySelector(".msgs");
      if (msgs) {
        sending = el("div", "msg out");
        sending.append(el("span", "voice-sending", "ویس"), el("small", null, "در حال ارسال"));
        msgs.append(sending); msgs.scrollTop = msgs.scrollHeight;
      }
      rec.stop();
    }
    rec.onstop = async () => {
      stopAll();
      if (cancelled) { dirty = false; done(); return; }
      hint.textContent = "";
      try {
        const wav = await toWav(new Blob(chunks, { type: rec.mimeType }));
        const r = await fetch(base + "/inbox-voice?peer=" + encodeURIComponent(peer), { method: "POST", headers: { "Content-Type": "audio/wav" }, body: wav });
        const data = await r.json().catch(() => ({}));
        if (!r.ok) throw new Error(data.error || "خطا در ارسال");
        state = data; dirty = false; toast("ویس فرستاده شد"); render();
      } catch (err) { if (sending) sending.remove(); hint.textContent = err.message === "خطا در ارسال" ? err.message : "ویس فرستاده نشد: " + err.message; dirty = false; done(); }
    };
    const del = iconButton("trash", "حذف ویس", "danger", () => { cancelled = true; rec.state !== "inactive" ? rec.stop() : (stopAll(), done()); });
    const box = el("span", "rec-box"); box.append(el("span", "rec-dot"), clock, wave);
    bar.replaceChildren(del, box, send);
    rec.start(); dirty = true; // keeps the auto-refresh from wiping the recording
  }
  // Waveform bars: heights 0..1, newest last, padded to n bars.
  function drawBars(box, levels, n) {
    while (box.childElementCount < n) box.append(el("i"));
    const pad = n - levels.length;
    [...box.children].forEach((b, i) => { const v = i < pad ? 0 : levels[i - pad]; b.style.height = Math.round(3 + v * 21) + "px"; });
  }
  // A voice message in the chat, like Instagram: play/pause, the waveform filling as it plays, and the length.
  const waveCache = new Map();
  function voicePlayer(src) {
    const box = el("div", "voice"), au = new Audio(); au.preload = "metadata"; au.src = src;
    const play = iconButton("play", "پخش ویس", "", () => (au.paused ? au.play() : au.pause()));
    const wave = el("span", "wave"), time = el("span", "voice-time", "۰:۰۰");
    const N = 28, fmt = (s) => fa(Math.floor(s / 60)) + ":" + fa(Math.floor(s % 60)).padStart(2, "۰");
    const paint = (lv) => drawBars(wave, lv, N);
    paint(Array.from({ length: N }, (_, i) => 0.35 + 0.3 * Math.abs(Math.sin(i * 1.7))));
    if (waveCache.has(src)) paint(waveCache.get(src));
    else fetch(src).then((r) => r.arrayBuffer()).then((buf) => new (window.AudioContext || window.webkitAudioContext)().decodeAudioData(buf)).then((d) => {
      const ch = d.getChannelData(0), step = Math.floor(ch.length / N) || 1, lv = [];
      for (let i = 0; i < N; i++) { let peak = 0; for (let j = i * step; j < Math.min(ch.length, (i + 1) * step); j += 16) peak = Math.max(peak, Math.abs(ch[j])); lv.push(peak); }
      const top = Math.max(...lv) || 1, norm = lv.map((v) => v / top);
      waveCache.set(src, norm); paint(norm);
    }).catch(() => {});
    const progress = () => {
      const p = au.duration ? au.currentTime / au.duration : 0;
      [...wave.children].forEach((b, i) => b.classList.toggle("on", i / N < p));
      time.textContent = fmt(au.paused && !au.currentTime ? au.duration || 0 : au.currentTime);
    };
    au.addEventListener("loadedmetadata", progress); au.addEventListener("timeupdate", progress);
    au.addEventListener("play", () => play.replaceChildren(icon("pause")));
    au.addEventListener("pause", () => play.replaceChildren(icon("play")));
    au.addEventListener("ended", () => { au.currentTime = 0; progress(); });
    box.append(play, wave, time);
    return box;
  }
  function iconButton(name, label, cls, onclick) {
    const b = el("button", "icon-btn " + (cls || "")); b.type = "button"; b.onclick = onclick;
    b.setAttribute("aria-label", label); b.title = label; b.append(icon(name));
    return b;
  }
  async function toWav(blob) {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    const ctx = new Ctx();
    const decoded = await ctx.decodeAudioData(await blob.arrayBuffer());
    ctx.close && ctx.close();
    const rate = 16000, len = Math.max(1, Math.ceil(decoded.duration * rate));
    const off = new OfflineAudioContext(1, len, rate);
    const src = off.createBufferSource(); src.buffer = decoded; src.connect(off.destination); src.start();
    const pcm = (await off.startRendering()).getChannelData(0);
    const buf = new ArrayBuffer(44 + pcm.length * 2), v = new DataView(buf);
    const str = (o, s) => { for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)); };
    str(0, "RIFF"); v.setUint32(4, 36 + pcm.length * 2, true); str(8, "WAVE"); str(12, "fmt ");
    v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true); v.setUint32(24, rate, true);
    v.setUint32(28, rate * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); str(36, "data"); v.setUint32(40, pcm.length * 2, true);
    for (let i = 0; i < pcm.length; i++) { const x = Math.max(-1, Math.min(1, pcm[i])); v.setInt16(44 + i * 2, x < 0 ? x * 0x8000 : x * 0x7fff, true); }
    return new Blob([buf], { type: "audio/wav" });
  }
  // Instagram username when known, otherwise a short customer number.
  function who(peer) {
    const c = (state.contacts || {})[peer];
    // ⁦…⁩ keeps "@handle" left-to-right inside Persian text, so the @ stays in front.
    if (c && c.username) return "⁦@" + c.username + "⁩" + (c.name ? " (" + c.name + ")" : "");
    if (c && c.name) return c.name;
    const tail = String(peer).slice(-4);
    return "مشتری " + (/^\d+$/.test(tail) ? fa(tail).replace(/٬/g, "") : tail);
  }
  function attLabel(m) { return (m.attachments || []).some((a) => a.type === "audio") ? "ویس" : "پیوست"; }
  // Instagram accepts a reply only within 24h of the customer's last message.
  function windowLeft(msgs) {
    const last = msgs.filter((m) => m.dir === "in").reduce((a, m) => Math.max(a, Date.parse(m.at) || 0), 0);
    return last ? last + (state.dmWindowHours || 24) * 3600000 - Date.now() : 0;
  }
  function leftLabel(ms) {
    if (ms <= 0) return "مهلت جواب تمام شد";
    const h = Math.floor(ms / 3600000);
    return h >= 1 ? fa(h) + " ساعت تا بسته شدن" : fa(Math.max(1, Math.floor(ms / 60000))) + " دقیقه تا بسته شدن";
  }
  // Chats are grouped by what they need: the owner's answer (soonest Instagram deadline first), a booking to confirm,
  // answered by Yara, answered by the owner (newest first). Chats waiting past Instagram's 24h sit apart, folded.
  const DM_GROUPS = [["wait", "منتظر پاسخ شما"], ["near", "نزدیک رزرو"], ["yara", "یارا پاسخ داد"], ["mine", "شما پاسخ دادید"]];
  const NEAR_STATUS = ["پیشنهاد نوبت", "رزرو قطعی"];
  const TOPIC_LABEL = { "قیمت": "قیمت", "رزرو": "رزرو", "مراقبت": "مراقبت", "سایر": "متفرقه" };
  const TOPIC_CLASS = { "قیمت": "t-price", "رزرو": "t-booking", "مراقبت": "t-care", "سایر": "t-other" };
  // The chat's labels: its topic, "booked" when a booking was recorded, and "replying" while Yara writes. The tab already shows the status.
  function chatLabels(t) {
    const box = el("div", "labels");
    if (t.replying) box.append(el("span", "label l-yara", "یارا در حال پاسخ"));
    if (t.topic) box.append(el("span", "tag " + (TOPIC_CLASS[t.topic] || "t-other"), TOPIC_LABEL[t.topic] || t.topic));
    if (t.booked) box.append(el("span", "label l-yara", "رزرو شد"));
    return box;
  }
  let dmGroup = null;
  function dmThreads() {
    const map = {};
    for (const m of state.dms || []) if (m.kind === "dm" && m.peer) (map[m.peer] = map[m.peer] || []).push(m);
    return Object.entries(map).map(([peer, msgs]) => {
      msgs.sort((a, b) => Date.parse(a.at) - Date.parse(b.at));
      const live = msgs.filter((m) => !m.deleted); // what the customer took back no longer counts as waiting
      const last = live[live.length - 1] || msgs[msgs.length - 1];
      const rev = [...live].reverse();
      const open = rev.find((m) => m.needsOwner);
      const lastOut = rev.find((m) => m.dir === "out");
      const tagged = rev.find((m) => m.topic), status = rev.find((m) => m.aiStatus);
      const booked = (state.dmBookings || {})[peer];
      const left = windowLeft(msgs);
      // just arrived and auto-reply is on: Yara is about to answer
      const replying = last.dir === "in" && !open && state.autoReply && Date.now() - Date.parse(last.at) < 3 * 60000;
      // «جواب دادم» on the customer's last message means the owner answered it (perhaps from the Instagram app)
      const markedAnswered = last.dir === "in" && last.answered;
      const waits = !!open || (last.dir === "in" && !replying && !markedAnswered);
      const firstWaiting = live.find((m) => m.dir === "in" && (!lastOut || Date.parse(m.at) > Date.parse(lastOut.at))) || open || last;
      const near = !booked && status && NEAR_STATUS.includes(status.aiStatus) && Date.now() - Date.parse(status.at) < 3 * 86400000;
      const group = waits ? (left > 0 ? "wait" : "old") : near ? "near" : markedAnswered || (lastOut && lastOut.by === "owner") ? "mine" : "yara";
      return { peer, msgs, last, open, left, group, booked, replying, waitSince: Date.parse(firstWaiting.at),
        topic: tagged && tagged.topic, service: (status && status.service) || (tagged && tagged.service) || "" };
    });
  }
  function dmCounts() { const c = { wait: 0, near: 0 }; for (const t of dmThreads()) if (t.group in c) c[t.group]++; return c; }
  function sinceLabel(ms) {
    const m = Math.max(1, Math.floor(ms / 60000));
    return m < 60 ? fa(m) + " دقیقه" : m < 1440 ? fa(Math.floor(m / 60)) + " ساعت" : fa(Math.floor(m / 1440)) + " روز";
  }
  // Price of a service from the handbook, as a number, to prefill the booking value.
  function handbookPrice(service) {
    const row = ((state.handbook && state.handbook.services) || []).find((r) => r.name && service && (r.name.includes(service) || service.includes(r.name)));
    const digits = row && String(row.price || "").replace(/[۰-۹]/g, (d) => "۰۱۲۳۴۵۶۷۸۹".indexOf(d)).replace(/[^\d]/g, "");
    return digits || "";
  }
  function bookingForm(t, onDone) {
    const f = el("form", "booking stack"); f.noValidate = true;
    const field = (label, input) => { const w = el("div", "field"); const l = el("label", null, label); l.htmlFor = input.id; w.append(l, input); return w; };
    // service: a list from the handbook, with the one Yara picked up from the chat already chosen; free text only when the handbook has none
    const names = ((state.handbook && state.handbook.services) || []).map((r) => r.name).filter(Boolean);
    let svc;
    if (names.length) {
      svc = el("select"); svc.id = "bkService";
      svc.append(Object.assign(el("option", null, "انتخاب خدمت"), { value: "" }));
      names.forEach((n) => svc.append(Object.assign(el("option", null, n), { value: n })));
      svc.value = names.find((n) => t.service && (n === t.service || n.includes(t.service) || t.service.includes(n))) || "";
    } else { svc = el("input"); svc.type = "text"; svc.id = "bkService"; svc.value = t.service || ""; svc.placeholder = "مثلاً کاشت ناخن"; }
    const dep = el("input"); dep.type = "text"; dep.id = "bkDeposit"; dep.inputMode = "numeric"; dep.placeholder = "مثلاً ۲۰۰۰۰۰";
    // appointment: Shamsi date (today by default) and a half-hour time
    const day = jDateInput("bkDay", today(), 0, 1);
    const time = el("select"); time.id = "bkTime"; time.setAttribute("aria-label", "ساعت نوبت");
    time.append(Object.assign(el("option", null, "ساعت"), { value: "" }));
    for (let m = 8 * 60; m <= 22 * 60; m += 30) {
      const v = String(Math.floor(m / 60)).padStart(2, "0") + ":" + String(m % 60).padStart(2, "0");
      time.append(Object.assign(el("option", null, fa(Math.floor(m / 60)) + ":" + (m % 60 ? fa(30) : "۰۰")), { value: v }));
    }
    const when = el("div", "flex"); when.append(day, time);
    const whenField = el("div", "field"); whenField.append(el("label", null, "زمان نوبت"), when);
    const sub = el("button", "btn btn-primary btn-small", "ثبت رزرو"); sub.type = "submit";
    dirty = true; // keep the 20-second refresh from wiping the form
    const row = el("div", "flex"); row.append(sub, button("انصراف", null, () => { dirty = false; onDone(); }));
    f.append(el("p", "small muted", "رزرو قطعی شد؟ این‌ها را ثبت کنید تا در رزروهای ثبت‌شده و گزارش ماهانه بیاید."),
      field("نوع خدمت", svc), field("بیعانه (تومان)", dep), whenField, row);
    f.onsubmit = (e) => {
      e.preventDefault();
      if (names.length && !svc.value) { toast("نوع خدمت را انتخاب کنید"); return; }
      if (!day.value || !time.value) { toast(day.value === null ? "تاریخ نوبت درست نیست" : "تاریخ و ساعت نوبت را انتخاب کنید"); return; }
      // the service price from the handbook still feeds «ارزش رزرو» in the monthly report
      actChecked("/inbox-booking", { peer: t.peer, service: svc.value, deposit: dep.value, date: day.value, time: time.value, value: handbookPrice(svc.value) }, "رزرو ثبت شد");
    };
    return f;
  }
  function threadCard(t) {
    const it = el("div", "item dm-card");
    it.append(chatLabels(t), el("strong", null, who(t.peer)));
    const lastTxt = t.last.text || "[" + attLabel(t.last) + "]";
    if (t.group === "wait" || t.group === "old") {
      const meta = el("div", "flex"); meta.style.gap = "6px";
      meta.append(el("span", "small muted", sinceLabel(Date.now() - t.waitSince) + " منتظر"));
      if (t.group === "wait") meta.append(el("span", t.left < 3 * 3600000 ? "small chip bad" : "small chip warn", leftLabel(t.left)));
      it.append(meta);
      if (t.open) it.append(el("p", "small", "دلیل: " + t.open.needsOwner.reason));
      it.append(el("div", "caption", (t.open ? t.open.text || "[" + attLabel(t.open) + "]" : lastTxt)));
      if (t.open && t.open.needsOwner.note) it.append(el("p", "small muted", t.open.needsOwner.note));
    } else {
      it.append(el("p", "small muted", (t.last.dir === "out" ? (t.last.auto ? "یارا: " : t.last.by === "owner" ? "شما: " : "تیم یارا: ") : "") + lastTxt.slice(0, 90)));
      if (t.last.dir === "in" && t.last.answered) it.append(el("span", "small muted", "از اپ اینستاگرام جواب دادید"));
      it.append(el("span", "small muted", fmtTime(t.last.at)));
    }
    const row = el("div", "flex");
    row.append(button("دیدن گفتگو", null, () => { dmPeer = t.peer; chatScroll = {}; chatFit = true; window.scrollTo(0, 0); render(); }));
    if (t.group === "wait") row.append(button("جواب دادم", "btn btn-primary btn-small", () => act("/inbox-resolve", { peer: t.peer }, "POST", "ثبت شد")));
    if (t.group === "near") {
      const b = button("رزرو شد", "btn btn-primary btn-small", () => { row.replaceWith(bookingForm(t, () => render())); });
      row.append(b);
    }
    it.append(row);
    return it;
  }
  function drawDms() {
    const frag = document.createDocumentFragment();
    if (!state.instagram.connected) { const c = el("section", "card"); c.append(el("h2", null, "دایرکت‌ها"), el("p", "muted", "اول از بخش «نتایج» پیج اینستاگرام را وصل کنید.")); frag.append(c); return frag; }
    const threads = dmThreads();
    if (dmPeer && threads.some((t) => t.peer === dmPeer)) { frag.append(drawChat(threads.find((t) => t.peer === dmPeer))); return frag; }
    dmPeer = null;
    const by = (g) => threads.filter((t) => t.group === g);
    const counts = Object.fromEntries(DM_GROUPS.map(([g]) => [g, by(g).length]));
    const group = dmGroup || (counts.wait ? "wait" : counts.near ? "near" : "yara");
    const card = el("section", "card stack");
    const head = el("div", "item-top"); head.append(el("h2", null, "دایرکت‌ها"), el("span", state.autoReply ? "chip good" : "chip warn", state.autoReply ? "پاسخ خودکار روشن" : "پاسخ خودکار خاموش"));
    card.append(head);
    const seg = el("div", "seg"); seg.setAttribute("role", "tablist");
    for (const [g, label] of DM_GROUPS) {
      const b = el("button", "l-" + g); b.type = "button"; b.setAttribute("role", "tab"); b.setAttribute("aria-selected", String(g === group));
      b.append(el("span", "dot"), document.createTextNode(label));
      if (counts[g] && (g === "wait" || g === "near")) b.append(el("span", "count" + (g === "wait" ? " hot" : ""), fa(counts[g])));
      b.onclick = () => { dmGroup = g; render(); };
      seg.append(b);
    }
    card.append(seg);
    const hint = { wait: "یارا این‌ها را به شما سپرده یا هنوز جوابی نگرفته‌اند. هرکدام مهلت جوابش در اینستاگرام کمتر است بالاتر است. اگر از اپ اینستاگرام جواب دادید، «جواب دادم» را بزنید.",
      near: "یارا وقت پیشنهاد داده یا مشتری نوبت خواسته. وقتی رزرو قطعی شد «رزرو شد» را بزنید تا در آمار حساب شود.",
      yara: "گفتگوهایی که یارا جواب داده؛ جدیدترین بالا.", mine: "گفتگوهایی که خودتان از پنل جواب داده‌اید؛ جدیدترین بالا." }[group];
    card.append(el("p", "small muted", hint));
    const list = by(group).sort(group === "wait" ? (a, b) => a.left - b.left : (a, b) => Date.parse(b.last.at) - Date.parse(a.last.at));
    const l = el("div", "list");
    if (!list.length) l.append(el("p", "muted small", { wait: "فعلاً هیچ پیامی منتظر شما نیست.", near: "فعلاً گفتگویی نزدیک رزرو نیست.", yara: "الان گفتگویی نیست که آخرین جوابش را یارا داده باشد؛ گفتگوهایی که شما آخرین جوابشان را داده‌اید در «شما پاسخ دادید» هستند.", mine: "هنوز از پنل جوابی نداده‌اید." }[group]));
    list.forEach((t) => l.append(threadCard(t)));
    card.append(l);
    const old = by("old").sort((a, b) => Date.parse(b.last.at) - Date.parse(a.last.at));
    if (old.length) {
      const d = el("details", "old-chats");
      d.append(el("summary", null, "مهلت گذشته (" + fa(old.length) + ")"), el("p", "small muted", "بیش از ۲۴ ساعت از آخرین پیام این مشتری‌ها گذشته؛ اینستاگرام فقط از خود اپ اجازه جواب می‌دهد، یا وقتی مشتری دوباره پیام بدهد."));
      const ol = el("div", "list"); old.forEach((t) => ol.append(threadCard(t))); d.append(ol);
      card.append(d);
    }
    frag.append(card);
    return frag;
  }
  // One chat, full screen on phones: messages, booking, and the reply box.
  function drawChat(t) {
    const card = el("section", "card stack");
    const head = el("div", "item-top");
    head.append(button("→ بازگشت", null, () => { dmPeer = null; render(); }), el("strong", null, who(t.peer)));
    card.append(head);
    card.append(chatLabels(t));
    if (t.open) card.append(el("p", "small", "دلیل سپردن به شما: " + t.open.needsOwner.reason + (t.open.needsOwner.note ? SEP + t.open.needsOwner.note : "")));
    if (t.booked) card.append(el("p", "small", "رزرو ثبت‌شده: " + (t.booked.service || "—") + (t.booked.appointmentAt ? SEP + "نوبت " + dt.format(new Date(t.booked.appointmentAt)) : "")
      + (t.booked.deposit ? SEP + "بیعانه " + toman(t.booked.deposit) : !t.booked.appointmentAt && t.booked.value ? SEP + toman(t.booked.value) : "")));
    const msgs = el("div", "msgs");
    for (const m of t.msgs) {
      const b = el("div", "msg " + m.dir);
      if (m.deleted) b.append(el("em", "muted", "مشتری این پیام را حذف کرد"));
      if (m.text) b.append(document.createTextNode(m.text));
      if (m.edited) b.append(el("small", null, " (ویرایش شد)"));
      for (const a of m.attachments) {
        if (a.type === "audio" && a.src) b.append(voicePlayer(a.src));
        else if (/image|photo/i.test(a.type) && a.src) { const link = el("a"); link.href = a.src; link.target = "_blank"; link.rel = "noopener"; const img = el("img", "msg-photo"); img.src = a.src; img.alt = "عکس مشتری"; img.loading = "lazy"; link.append(img); b.append(link); }
        else b.append(document.createTextNode(" [" + (a.type === "audio" ? "ویس" : a.type) + "]"));
      }
      b.append(el("small", null, (m.dir === "out" ? (m.auto ? "پاسخ خودکار یارا" : m.by === "owner" ? "شما" : "تیم یارا") + SEP : "") + fmtTime(m.at) + (m.pending ? SEP + "در حال ارسال" : "") + (m.failed ? SEP + "ارسال نشد" : "") + (m.needsOwner ? SEP + "سپرده به شما: " + m.needsOwner.reason : "")));
      msgs.append(b);
    }
    // Like Instagram: open at the newest message, next to the reply box. A redraw keeps the owner's place if they scrolled up to read.
    const keep = chatScroll.peer === t.peer && !chatScroll.atBottom ? chatScroll.top : null;
    msgs.addEventListener("scroll", () => { chatScroll = { peer: t.peer, top: msgs.scrollTop, atBottom: msgs.scrollHeight - msgs.scrollTop - msgs.clientHeight < 40 }; });
    // The messages area shrinks so the whole chat, reply box included, fits on screen without scrolling the page.
    let end = msgs;
    // Measured again when the screen size changes (phone toolbar collapsing, rotating, keyboard).
    const fit = () => {
      if (!msgs.isConnected) return;
      const headBottom = document.querySelector("header").getBoundingClientRect().bottom;
      const bar = $("tabbar"), barH = bar && !bar.hidden && bar.offsetHeight ? bar.offsetHeight : 0;
      const room = innerHeight - barH - headBottom - 16;
      const atBottom = msgs.scrollHeight - msgs.scrollTop - msgs.clientHeight < 40;
      msgs.style.maxHeight = "";
      const over = end.getBoundingClientRect().bottom - card.getBoundingClientRect().top - room;
      if (over > 0) msgs.style.maxHeight = Math.max(160, msgs.clientHeight - over) + "px";
      if (atBottom) msgs.scrollTop = msgs.scrollHeight;
    };
    chatRefit = fit;
    requestAnimationFrame(() => {
      fit();
      if (chatFit) { chatFit = false; window.scrollBy(0, card.getBoundingClientRect().top - document.querySelector("header").getBoundingClientRect().bottom - 8); }
      msgs.scrollTop = keep == null ? msgs.scrollHeight : keep;
    });
    const acts = el("div", "flex");
    if (t.open) acts.append(button("جواب دادم", "btn btn-primary btn-small", () => act("/inbox-resolve", { peer: t.peer }, "POST", "ثبت شد")));
    // The customer's newest photo still waits for the owner: approving lets Yara offer free hours.
    const lastPhoto = Math.max(0, ...t.msgs.filter((m) => m.dir === "in" && m.attachments.some((a) => /image|photo/i.test(a.type))).map((m) => Date.parse(m.at)));
    const photoOk = (state.photoApprovals || {})[t.peer];
    if (lastPhoto && !(photoOk && Date.parse(photoOk.at) >= lastPhoto)) acts.append(button("تأیید عکس", "btn btn-primary btn-small", () => act("/inbox-photo-approve", { peer: t.peer }, "POST", "عکس تأیید شد")));
    if (t.booked) acts.append(button("لغو رزرو", null, () => act("/inbox-booking", { peer: t.peer, cancel: true }, "POST", "رزرو لغو شد")));
    else acts.append(button("رزرو شد", null, () => { acts.replaceWith(bookingForm(t, () => render())); }));
    card.append(msgs);
    // Reply box: the owner writes, or asks the AI for a suggestion, edits it, and sends. «جواب دادم» and «رزرو شد» sit right under it.
    const left = t.left;
    if (left <= 0) { card.append(el("p", "small chip warn", "بیش از ۲۴ ساعت از آخرین پیام مشتری گذشته و اینستاگرام اجازه جواب از این‌جا را نمی‌دهد. از اپ اینستاگرام جواب بدهید، یا صبر کنید مشتری دوباره پیام بدهد."), acts); end = acts; }
    else {
      if (left < 6 * 3600000) card.append(el("p", "small chip warn", leftLabel(left) + "؛ بعد از آن اینستاگرام اجازه جواب از این‌جا نمی‌دهد."));
      const ta = el("textarea"); ta.id = "ownerReply"; ta.placeholder = "پیام…"; ta.setAttribute("aria-label", "متن جواب");
      ta.rows = 1;
      const grow = () => { ta.style.height = "auto"; ta.style.height = ta.scrollHeight + 2 + "px"; }; // one line, grows with the text
      const hint = el("p", "small muted");
      // Reply bar like Instagram: AI suggestion, the text, and a mic that turns into send once there is text.
      const bar = el("div", "composer");
      const sendB = iconButton("send", "ارسال", "send", async () => {
        if (!ta.value.trim()) { toast("متن خالی است"); return; }
        sendB.disabled = true;
        const ok = await act("/inbox-send", { peer: t.peer, text: ta.value }, "POST", "فرستاده شد");
        if (!ok) sendB.disabled = false;
      });
      const canRecord = !!(window.MediaRecorder && navigator.mediaDevices);
      const micB = iconButton("mic", "ضبط ویس", "", () => recordVoice(bar, t.peer, hint, () => { bar.replaceChildren(...normal); swap(); }));
      const swap = () => { const has = !!ta.value.trim(); sendB.hidden = !has; micB.hidden = has || !canRecord; if (!canRecord) sendB.hidden = false; };
      const normal = [];
      if (state.aiReady) {
        const aiB = iconButton("sparkle", "پیشنهاد AI", "", async () => {
          aiB.disabled = true; hint.textContent = "در حال نوشتن پیشنهاد…";
          try {
            const r = await api("/inbox-draft", { peer: t.peer });
            if (r.reply) { ta.value = r.reply; grow(); swap(); dirty = true; hint.textContent = "پیشنهاد AI را بخوانید و اگر لازم است ویرایش کنید، بعد بفرستید."; }
            else hint.textContent = "AI جوابی پیشنهاد نکرد" + (r.reason ? " (" + r.reason + ")" : "") + "؛ خودتان جواب بنویسید.";
            if (r.groupNote) hint.textContent += SEP + r.groupNote;
            ta.focus();
          } catch (err) { hint.textContent = err.message; }
          aiB.disabled = false;
        });
        normal.push(aiB);
      }
      normal.push(ta, micB, sendB);
      bar.append(...normal); swap();
      ta.addEventListener("input", () => { dirty = !!ta.value; grow(); swap(); });
      end = acts;
      card.append(bar, acts, hint, el("p", "small muted", "جواب شما گفتگو را «حل‌شده» می‌کند و پاسخ خودکار ۱۰ دقیقه در این گفتگو صبر می‌کند. جواب‌هایی که از اپ اینستاگرام بدهید این‌جا دیده نمی‌شود."));
    }
    const frag = document.createDocumentFragment();
    frag.append(card);
    return frag;
  }
  function drawDmsAndComments() {
    const frag = drawDms();
    if (dmPeer) return frag;
    const comments = state.dms.filter((m) => m.kind === "comment" || m.kind === "mention").sort((a, b) => Date.parse(b.at) - Date.parse(a.at)).slice(0, 20);
    if (comments.length) {
      const cc = el("section", "card");
      cc.append(el("h2", null, "کامنت‌ها"));
      const ul = el("ul", "list");
      for (const c of comments) {
        const reply = state.dms.find((m) => m.replyTo === c.id && m.dir === "out");
        const li = el("li", "row");
        li.append(el("span", null, (c.peerName ? "⁦@" + c.peerName + "⁩: " : "") + c.text), el("span", "meta", fmtTime(c.at)));
        if (reply) li.append(el("span", "small muted", "جواب تیم یارا: " + reply.text));
        ul.append(li);
      }
      cc.append(ul);
      frag.append(cc);
    }
    return frag;
  }

  // ---------- handbook ----------
  function completeness(h) {
    const keys = ["address", "phone", "payments", "deposit", "cancel", "bookingInfo", "discount", "pronoun", "greeting", "samples"];
    let done = keys.filter((k) => h[k] && String(h[k]).trim()).length;
    if (Array.isArray(h.services) && h.services.some((r) => r.name && r.price)) done++;
    if (Array.isArray(h.staff) && h.staff.some((r) => r.name)) done++;
    return Math.round((done / (keys.length + 2)) * 100);
  }
  // Example shown faintly inside each handbook field; never saved.
  const EXAMPLES = {
    address: "تهران، سعادت‌آباد، خیابان سرو غربی، پلاک ۴۲، طبقه دوم",
    phone: "۰۳۱۳۲۲۲۲۲۲۲",
    payments: "کارت‌خوان در سالن؛ بیعانه با کارت‌به‌کارت",
    cardNumber: "شماره کارت و نام صاحب کارت",
    photoPricing: "خانم سارا در ساعت کاری ظرف یک ساعت قیمت را در گروه می‌گوید",
    deposit: "برای خدمات بالای ۲ میلیون، ۳۰٪ بیعانه کارت‌به‌کارت. برای خدماتی که بازه قیمت دارند، از حداقل قیمت حساب می‌شود.",
    cancel: "تا ۲۴ ساعت قبل: بیعانه به نوبت بعدی منتقل می‌شود. کمتر از ۲۴ ساعت: بیعانه برنمی‌گردد.",
    late: "بیش از ۲۰ دقیقه تأخیر ممکن است نوبت لغو شود",
    allergy: "اولین رنگ در سالن: تست حساسیت رایگان، دست‌کم ۴۸ ساعت قبل از نوبت",
    bookingInfo: "نام، شماره موبایل، خدمت، پرسنل دلخواه",
    discount: "حداکثر ۱۰٪، فقط برای مشتری مردد و فقط نوبت‌های شنبه تا سه‌شنبه؛ بالیاژ تخفیف ندارد",
    discountSteps: "پله‌ای: اول ۵٪، اگر باز مردد بود ۱۰٪",
    hesitant: "مشاوره رایگان رنگ قبل از نوبت",
    emoji: "حداکثر یکی در هر پیام، مثلاً 🌸",
    greeting: "سلام وقتتون بخیر",
    operatorName: "پذیرش سالن رز",
    colleague: "خانم احمدی",
    samples: "سلام وقتتون بخیر 🌸 کراتین از ۲٫۵ میلیون شروع می‌شه و به بلندی مو بستگی داره. یه عکس از موهاتون می‌فرستید؟\nسلام عزیزم، برای فردا ساعت ۱۴ با خانم نگار وقت داریم. براتون رزرو کنم؟",
    never: "«ارزون‌ترین سالن تهرانیم»، مقایسه با سالن‌های دیگر، قول نتیجه قطعی",
    escalateOther: "سؤال درباره استخدام آرایشگر",
  };
  function field(h, key, label, long) {
    const wrap = el("div");
    const lab = el("label", null, label); lab.htmlFor = "hb_" + key;
    const inp = long ? el("textarea") : el("input");
    if (!long) inp.type = "text";
    inp.id = "hb_" + key; inp.value = h[key] || ""; inp.dataset.key = key;
    if (EXAMPLES[key]) inp.placeholder = "مثال: " + EXAMPLES[key];
    wrap.append(lab, inp);
    return wrap;
  }
  function rowsEditor(h, key, title, cols, bools, addLabel) {
    const fs = el("fieldset"); fs.append(el("legend", null, title));
    const rows = el("div", "rows"); rows.dataset.rows = key;
    const add = (r = {}) => {
      const re = el("div", "rowedit");
      cols.forEach(([f, ph]) => { const i = el("input"); i.type = "text"; i.placeholder = ph; i.value = r[f] || ""; i.dataset.f = f; i.setAttribute("aria-label", ph); re.append(i); });
      bools.forEach(([f, lab]) => { const l = el("label", "check"); const c = el("input"); c.type = "checkbox"; c.checked = !!r[f]; c.dataset.b = f; l.append(c, document.createTextNode(lab)); re.append(l); });
      re.append(button("حذف", null, () => { re.remove(); dirty = true; }));
      rows.append(re);
    };
    (Array.isArray(h[key]) && h[key].length ? h[key] : [{}]).forEach(add);
    fs.append(rows, button(addLabel, null, () => { add(); dirty = true; }));
    return fs;
  }
  const ANSWER_TOPICS = [["address", "نشانی", "مثلاً مسیر از ایستگاه مترو را هم بگو"], ["phone", "شماره تماس", "مثلاً فقط اگر مشتری خواست تماس بگیرد"],
    ["card", "شماره کارت", "مثلاً فقط بعد از تأیید نوبت بده"], ["payments", "راه‌های پرداخت", "توضیحات بیشتر"], ["prices", "قیمت خدمات", "مثلاً قیمت‌ها را به صورت «شروع از» بگو"],
    ["durations", "مدت زمان خدمات", "توضیحات بیشتر"], ["booking", "پاسخگویی بر اساس برنامه هفته", "مثلاً پنجشنبه‌ها نوبت نده"], ["deposit", "بیعانه و قوانین لغو و تأخیر", "توضیحات بیشتر"],
    ["staff", "پرسنل و تخصص‌ها", "مثلاً اسم پرسنل را فقط اگر مشتری پرسید بگو"], ["faq", "سؤال‌های پرتکرار", "توضیحات بیشتر"],
    ["aftercare", "مراقبت بعد از خدمت", "مثلاً تا ۴۸ ساعت بعد از کراتین مو را نشویید"], ["discount", "تخفیف", "مثلاً فقط تا ۱۰٪ و فقط برای مشتری مردد"]];
  function drawHandbook() {
    const h = state.handbook || {};
    const form = el("form", "card stack"); form.noValidate = true;
    const pct = completeness(h);
    const top = el("div");
    top.append(el("h2", null, "دفترچه سالن"), el("p", "muted small", "هر چیزی که این‌جا نیست، تیم یارا به مشتری نمی‌گوید. هر وقت چیزی عوض شد، همین‌جا به‌روزش کنید."));
    const pr = el("div", "progress"); const bar = el("div"); bar.style.width = pct + "%"; pr.append(bar);
    top.append(el("p", "small", "تکمیل‌شده: " + fa(pct) + "٪"), pr);
    form.append(top);
    const basic = el("fieldset"); basic.append(el("legend", null, "اطلاعات پایه"));
    [["address", "آدرس دقیق، همان‌طور که به مشتری گفته می‌شود"], ["phone", "شماره تلفن سالن"], ["payments", "راه‌های پرداخت"], ["cardNumber", "شماره کارت"]]
      .forEach(([k, l, long]) => basic.append(field(h, k, l, long)));
    form.append(basic);
    form.append(rowsEditor(h, "services", "خدمات و قیمت‌ها", [["name", "خدمت (مثلاً کراتین)"], ["price", "قیمت (مثلاً از ۲٫۵ میلیون)"], ["duration", "مدت (مثلاً ۳ ساعت)"], ["staff", "پرسنل (مثلاً نگار)"]], [["needsPhoto", "قبل از قیمت قطعی و نوبت، عکس و تأیید لازم است"]], "افزودن خدمت"));
    const pp = el("fieldset"); pp.append(el("legend", null, "قیمت از روی عکس"), field(h, "photoPricing", "وقتی مشتری عکس فرستاد، چه کسی و با چه سرعتی قیمت را اعلام می‌کند؟")); form.append(pp);
    form.append(rowsEditor(h, "staff", "پرسنل", [["name", "نام (مثلاً سارا)"], ["specialty", "تخصص (مثلاً رنگ و مش)"], ["hours", "حضور (مثلاً شنبه تا چهارشنبه ۱۰ تا ۱۸)"]], [["selectable", "مشتری می‌تواند انتخابش کند"]], "افزودن پرسنل"));
    const bk = el("fieldset"); bk.append(el("legend", null, "قوانین رزرو"));
    [["deposit", "بیعانه: مبلغ، روش پرداخت، و برای خدماتی که بازه قیمت دارند تکلیف چیست", true], ["cancel", "لغو یا جابه‌جایی"], ["late", "اگر مشتری دیر برسد"], ["allergy", "خدماتی که تست حساسیت یا مشاوره قبلی لازم دارند"], ["bookingInfo", "اطلاعات لازم برای رزرو"]]
      .forEach(([k, l, long]) => bk.append(field(h, k, l, long)));
    form.append(bk);
    const dc = el("fieldset"); dc.append(el("legend", null, "تخفیف"));
    [["discount", "اجازه تخفیف دارد؟ سقف و شرط"], ["discountSteps", "یک‌جا یا پله‌ای؟"], ["hesitant", "برای مشتری مردد چه پیشنهادی معمولاً جواب می‌دهد؟"]].forEach(([k, l]) => dc.append(field(h, k, l)));
    form.append(dc);
    const tn = el("fieldset"); tn.append(el("legend", null, "لحن"));
    const g2 = el("div", "grid2");
    const pw = el("div"); const pl = el("label", null, "با مشتری"); pl.htmlFor = "hb_pronoun";
    const ps = el("select"); ps.id = "hb_pronoun"; ps.dataset.key = "pronoun";
    ["", "شما", "تو"].forEach((o) => { const op = el("option", null, o || "انتخاب کنید"); op.value = o; if ((h.pronoun || "") === o) op.selected = true; ps.append(op); });
    pw.append(pl, ps); g2.append(pw, field(h, "emoji", "ایموجی: کدام و چقدر"));
    tn.append(g2, field(h, "greeting", "شروع پیام، مثلاً «سلام وقتتون بخیر»"), field(h, "operatorName", "اسم پذیرش در پیام‌ها"),
      field(h, "colleague", "وقتی جواب سؤالی با شماست، به جای «همکارم» چه گفته شود؟ مثلاً اسم خودتان"),
      field(h, "samples", "پنج جواب قبلی که لحنش را دوست دارید (از دایرکت کپی کنید)", true), field(h, "never", "کلمه یا جمله‌ای که هرگز نباید گفته شود"));
    form.append(tn);
    const es = el("fieldset"); es.append(el("legend", null, "این موارد به خود شما ارجاع شود"));
    const chosen = new Set(h.escalate || ESCALATE);
    ESCALATE.forEach((x) => { const l = el("label", "check"); const c = el("input"); c.type = "checkbox"; c.checked = chosen.has(x); c.dataset.esc = x; l.append(c, document.createTextNode(x)); es.append(l); });
    es.append(field(h, "escalateOther", "سایر موارد"));
    form.append(es);
    form.append(rowsEditor(h, "faq", "سؤال‌های پرتکرار", [["q", "سؤال (مثلاً آقایان هم می‌پذیرید؟)"], ["a", "جواب (مثلاً نه، فقط بانوان)"]], [], "افزودن سؤال"));
    // What Yara may answer: a tick and a note for each topic
    const an = el("fieldset"); an.append(el("legend", null, "یارا به چه چیزهایی جواب بدهد؟"), el("p", "muted small", "موضوعی که تیک نخورد، یارا به آن جواب نمی‌دهد و پیام را به شما می‌سپارد. در توضیحات می‌توانید شرط بگذارید."));
    for (const [k, label, ph] of ANSWER_TOPICS) {
      const a = (h.answers && h.answers[k]) || {}, row = el("div", "answer-row"), l = el("label", "check"), c = el("input"), note = el("input");
      c.type = "checkbox"; c.checked = a.on !== false; c.dataset.ansOn = k;
      note.type = "text"; note.value = a.note || ""; note.placeholder = ph; note.dataset.ansNote = k; note.setAttribute("aria-label", "توضیحات " + label);
      l.append(c, document.createTextNode(label)); row.append(l, note); an.append(row);
    }
    form.append(an);
    const actions = el("div", "actions");
    const save = el("button", "btn btn-primary", "ذخیره دفترچه"); save.type = "submit";
    actions.append(save, el("span", "muted small", "تغییرات را قبل از خروج ذخیره کنید."));
    form.append(actions);
    form.addEventListener("input", () => { dirty = true; });
    form.addEventListener("submit", async (e) => { e.preventDefault(); save.disabled = true; await act("/handbook", { handbook: collect(form) }, "POST", "دفترچه ذخیره شد"); save.disabled = false; });
    return form;
  }
  function collect(form) {
    const h = {};
    form.querySelectorAll("[data-key]").forEach((i) => { h[i.dataset.key] = i.value; });
    form.querySelectorAll("[data-rows]").forEach((box) => {
      h[box.dataset.rows] = [...box.querySelectorAll(".rowedit")].map((re) => {
        const o = {};
        re.querySelectorAll("[data-f]").forEach((i) => { o[i.dataset.f] = i.value.trim(); });
        re.querySelectorAll("[data-b]").forEach((c) => { o[c.dataset.b] = c.checked; });
        return o;
      }).filter((o) => Object.values(o).some((v) => typeof v === "string" && v));
    });
    h.escalate = [...form.querySelectorAll("[data-esc]")].filter((c) => c.checked).map((c) => c.dataset.esc);
    h.answers = Object.fromEntries(ANSWER_TOPICS.map(([k]) => [k, { on: form.querySelector(`[data-ans-on="${k}"]`).checked, note: form.querySelector(`[data-ans-note="${k}"]`).value.trim() }]));
    return h;
  }

  // ---------- schedule: the weekly tab ----------
  // Every Saturday the owner sets each service's free hours for the week (or fills it from the weekly template). Bookings
  // («رزرو شد» in a DM, or added here) sit on the same days. Dates are Shamsi, weeks Saturday to Friday.
  const DAY_TITLE = new Intl.DateTimeFormat("fa-IR-u-ca-persian", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" });
  const WD_SHORT = ["ش", "ی", "د", "س", "چ", "پ", "ج"];
  const addDay = (iso, n) => new Date(Date.parse(iso + "T12:00:00Z") + n * 86400000).toISOString().slice(0, 10);
  const satIndex = (iso) => (new Date(iso + "T12:00:00Z").getUTCDay() + 1) % 7; // Saturday 0 … Friday 6
  const weekStartOf = (iso) => addDay(iso, -satIndex(iso));
  const faT = (t) => String(t).replace(/\d/g, (d) => "۰۱۲۳۴۵۶۷۸۹"[d]);
  const jOf = (iso) => g2j(...iso.split("-").map(Number));
  const toMin = (t) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));
  const dayItems = (iso) => (state.schedule || []).filter((x) => x.day === iso);
  // one colour per service, in the handbook's order; bookings are always red
  const SVC_COLORS = ["blue", "amber", "violet", "slate", "orchid"]; // never green or red: those mean free and booked
  function svcColor(service) {
    const names = ((state.handbook && state.handbook.services) || []).map((r) => r.name).filter(Boolean);
    const i = names.findIndex((n) => service && (n === service || n.includes(service) || service.includes(n)));
    return SVC_COLORS[(i < 0 ? names.length : i) % SVC_COLORS.length];
  }
  function rangeLabel(fromIso, toIso) {
    const [, m1, d1] = jOf(fromIso), [, m2, d2] = jOf(toIso);
    return m1 === m2 ? fa(d1) + " تا " + fa(d2) + " " + J_MONTHS[m1 - 1] : fa(d1) + " " + J_MONTHS[m1 - 1] + " تا " + fa(d2) + " " + J_MONTHS[m2 - 1];
  }
  function timeSelect(id, value, label) {
    const s = el("select"); s.id = id; s.setAttribute("aria-label", label);
    for (let m = 7 * 60; m <= 23 * 60; m += 30) {
      const v = String(Math.floor(m / 60)).padStart(2, "0") + ":" + String(m % 60).padStart(2, "0");
      s.append(Object.assign(el("option", null, faT(v)), { value: v }));
    }
    s.value = value;
    return s;
  }
  // The handbook's services as a list to pick from; free text when the handbook has none yet.
  function serviceInput(id, value) {
    const names = ((state.handbook && state.handbook.services) || []).map((r) => r.name).filter(Boolean);
    if (!names.length) { const i = el("input"); i.type = "text"; i.id = id; i.placeholder = "مثلاً کاشت ناخن"; i.value = value || ""; return i; }
    const s = el("select"); s.id = id;
    names.forEach((n) => s.append(Object.assign(el("option", null, n), { value: n })));
    s.append(Object.assign(el("option", null, "همه خدمات"), { value: "" }));
    if (value != null) s.value = value;
    return s;
  }
  // Saves, and when the server says the time is not free, lists why and asks before saving anyway.
  async function actChecked(path, body, msg) {
    try { state = await api(path, body); dirty = false; toast(msg); render(); return true; }
    catch (err) {
      if (err.status === 409 && err.data && err.data.clashes) {
        if (await askPanel({ title: "این زمان آزاد نیست", reasons: err.data.clashes, yes: "با این حال ثبت شود", no: "انصراف" })) return act(path, { ...body, force: true }, "POST", msg);
        return false;
      }
      toast(err.message); return false;
    }
  }
  // Previous/next buttons: in RTL the earlier week or month is on the right and its arrow points right.
  function navArrow(name, label, onclick) { const b = button("", "btn btn-ghost btn-small nav-arrow", onclick); b.setAttribute("aria-label", label); b.title = label; b.append(icon(name)); return b; }
  // A panel that slides up from the bottom (the same sheet as the «بیشتر» menu).
  // A question in the bottom panel, in place of the browser's confirm box. Answers true or false; dismissing it is false.
  // If a form was open in the panel, «no» goes back to it.
  function askPanel({ title, text, reasons, yes, no, danger }) {
    const sh = $("sheet"), before = sh.hidden ? null : [...sh.children];
    return new Promise((resolve) => {
      const done = (v) => { sheetCancel = null; if (v || !before) closeSheet(); else sh.replaceChildren(...before); resolve(v); };
      const box = el("div", "panel ask");
      box.setAttribute("role", "alertdialog"); box.setAttribute("aria-label", title);
      box.append(el("strong", "ask-title", title));
      if (text) box.append(el("p", "small muted", text));
      if (reasons) { const ul = el("ul", "ask-reasons"); reasons.forEach((r) => ul.append(el("li", null, r))); box.append(ul); }
      const row = el("div", "ask-actions");
      row.append(button(yes, "btn " + (danger ? "btn-danger" : "btn-primary"), () => done(true)), button(no, "btn btn-ghost", () => done(false)));
      box.append(row);
      sh.replaceChildren(box); sh.hidden = false;
      sh.onclick = (e) => { if (e.target === sh) closeSheet(); };
      sheetCancel = () => resolve(false);
      document.addEventListener("keydown", sheetKey);
    });
  }
  function openPanel(label, ...nodes) {
    const sh = $("sheet"), box = el("div", "panel");
    box.setAttribute("role", "dialog"); box.setAttribute("aria-label", label);
    const head = el("div", "item-top"); head.append(el("strong", null, label), button("بستن", "btn btn-ghost btn-small", closeSheet));
    box.append(head, ...nodes);
    sh.replaceChildren(box); sh.hidden = false;
    sh.onclick = (e) => { if (e.target === sh) closeSheet(); };
    document.addEventListener("keydown", sheetKey);
  }
  const hhmm = (m) => String(Math.floor(m / 60)).padStart(2, "0") + ":" + String(m % 60).padStart(2, "0");
  const sameSvc = (a, b) => !!a && !!b && (a === b || a.includes(b) || b.includes(a));
  // Add a booking (name, Instagram id or phone typed by hand) or a free range, for a service row, from a given hour.
  function addPanel(iso, service, kind = "booked", fromTime = "10:00") {
    const f = el("form", "stack"); f.noValidate = true;
    const seg = el("div", "seg"); seg.setAttribute("role", "tablist");
    const note = el("input"); note.type = "text"; note.id = "scNote"; note.placeholder = "نام، آیدی اینستاگرام یا شماره مشتری"; note.hidden = kind !== "booked";
    for (const [k, label] of [["booked", "نوبت"], ["free", "ساعت خالی"]]) {
      const b = el("button", null, label); b.type = "button"; b.setAttribute("role", "tab"); b.setAttribute("aria-selected", String(k === kind));
      b.onclick = () => { kind = k; [...seg.children].forEach((c) => c.setAttribute("aria-selected", String(c === b))); note.hidden = k !== "booked"; };
      seg.append(b);
    }
    const svc = serviceInput("scSvc", service);
    const startM = Math.min(toMin(fromTime), G_END - 60);
    const from = timeSelect("scFrom", hhmm(startM), "از ساعت"), to = timeSelect("scTo", hhmm(startM + 60), "تا ساعت");
    const times = el("div", "flex nowrap"); times.append(el("span", "small", "از"), from, el("span", "small", "تا"), to);
    const sub = el("button", "btn btn-primary", "ثبت"); sub.type = "submit";
    f.append(el("p", "small muted", DAY_TITLE.format(new Date(iso + "T12:00:00Z"))), seg, svc, times, note, sub);
    f.onsubmit = async (e) => {
      e.preventDefault();
      if (from.value >= to.value) { toast("ساعت پایان باید بعد از شروع باشد"); return; }
      sub.disabled = true;
      const ok = await actChecked("/schedule", { day: iso, kind, service: svc.value, from: from.value, to: to.value, note: note.value }, kind === "free" ? "ساعت خالی ثبت شد" : "نوبت ثبت شد");
      if (ok) closeSheet(); else sub.disabled = false;
    };
    openPanel("افزودن به برنامه", f);
    if (kind === "booked") note.focus();
  }
  const openChat = (peer) => { closeSheet(); dmPeer = peer; chatScroll = {}; chatFit = true; switchTab("dms"); };
  // A box tapped: its exact time, who booked it, and delete (a DM booking is cancelled, the chat stays).
  function itemPanel(x) {
    if (x.kind === "booked") return bookingPanel(x);
    const lines = el("div", "stack");
    lines.append(el("p", "big-time", faT(x.from) + " تا " + faT(x.to)),
      el("p", "small muted", "ساعت خالی" + SEP + (x.service || "همه خدمات") + SEP + DAY_TITLE.format(new Date(x.day + "T12:00:00Z"))),
      button("حذف", "btn btn-ghost danger", async () => { if (await act("/schedule/" + x.id, undefined, "DELETE", "حذف شد")) closeSheet(); }));
    openPanel("ساعت خالی", lines);
  }
  // A booking tapped: its day, time, service, customer and notes can all be changed here.
  function bookingPanel(x) {
    const f = el("form", "stack booking-edit"); f.noValidate = true;
    const field = (label, input) => { const w = el("div", "field"); const l = el("label", null, label); l.htmlFor = input.id; w.append(l, input); return w; };
    const svc = serviceInput("scSvc", x.service);
    if (svc.tagName === "SELECT" && x.service && ![...svc.options].some((o) => o.value === x.service)) { // a name no longer in the handbook stays selectable
      svc.append(Object.assign(el("option", null, x.service), { value: x.service })); svc.value = x.service;
    }
    const day = jDateInput("scDay", x.day, 1, 1);
    const from = timeSelect("scFrom", x.from, "از ساعت"), to = timeSelect("scTo", x.to, "تا ساعت");
    const times = el("div", "flex nowrap"); times.append(el("span", "small", "از"), from, el("span", "small", "تا"), to);
    const when = el("div", "field"); when.append(el("label", null, "زمان نوبت"), day, times);
    const name = el("input"); name.type = "text"; name.id = "scName"; name.value = x.note || ""; name.placeholder = "نام، آیدی اینستاگرام یا شماره مشتری";
    const desc = el("textarea"); desc.id = "scDesc"; desc.value = x.desc || ""; desc.placeholder = "مثلاً مشتری رنگ قبلی دارد";
    f.append(when, field("نوع خدمت", svc));
    if (x.peer) { const w = el("div", "field"); w.append(el("label", null, "مشتری"), button(who(x.peer), "btn btn-ghost", () => openChat(x.peer))); f.append(w); }
    else f.append(field("اسم مشتری", name));
    f.append(field("توضیحات", desc));
    const sub = el("button", "btn btn-primary", "ذخیره تغییرات"); sub.type = "submit";
    const del = x.source === "dm"
      ? button("لغو نوبت", "btn btn-ghost danger", async () => { if (await askPanel({ title: "این نوبت لغو شود؟", text: "نوبت از برنامه حذف می‌شود و گفتگو سر جایش می‌ماند.", yes: "لغو نوبت", no: "انصراف", danger: true }) && await act("/inbox-booking", { peer: x.peer, cancel: true }, "POST", "نوبت لغو شد")) closeSheet(); })
      : button("حذف نوبت", "btn btn-ghost danger", async () => { if (await act("/schedule/" + x.id, undefined, "DELETE", "حذف شد")) closeSheet(); });
    const row = el("div", "ask-actions"); row.append(sub, del);
    f.append(row);
    f.onsubmit = async (e) => {
      e.preventDefault();
      if (!day.value) { toast("تاریخ نوبت درست نیست"); return; }
      if (from.value >= to.value) { toast("ساعت پایان باید بعد از شروع باشد"); return; }
      sub.disabled = true;
      const ok = await actChecked("/schedule-edit", { id: x.id, day: day.value, from: from.value, to: to.value, service: svc.value, note: name.value, desc: desc.value }, "نوبت به‌روز شد");
      if (ok) closeSheet(); else sub.disabled = false;
    };
    openPanel("نوبت", f);
  }
  const dots = (iso) => {
    const d = el("span", "dots"), items = dayItems(iso);
    if (items.some((x) => x.kind === "free")) d.append(el("i", "free"));
    if (items.some((x) => x.kind === "booked")) d.append(el("i", "booked"));
    return d;
  };

  // Weekly: a strip of the week's days, then the chosen day as a grid: hours 8 to 21 across, one row per service.
  // The weekly template (free hours per weekday, no dates) is edited here too and fills a week in one tap.
  let weekStart = null, weekDay = null, tplMode = false, tplDay = 0;
  const WD_FULL = ["شنبه", "یکشنبه", "دوشنبه", "سه‌شنبه", "چهارشنبه", "پنجشنبه", "جمعه"];
  const tplItems = (dow) => (state.scheduleTemplate || []).filter((x) => x.dow === dow).map((x) => ({ ...x, kind: "free", template: true }));
  function legendRow() {
    const legend = el("div", "legend"); legend.append(el("span"), el("span"), el("span", null, "لبه‌ها را بکشید تا ساعت عوض شود"));
    legend.children[0].append(el("i", "free"), document.createTextNode(" ساعت خالی")); legend.children[1].append(el("i", "booked"), document.createTextNode(" نوبت"));
    return legend;
  }
  function drawSlots() {
    if (tplMode) return drawTemplate();
    const frag = document.createDocumentFragment(), td = today();
    if (!weekStart) weekStart = weekStartOf(td);
    if (!weekDay || weekStartOf(weekDay) !== weekStart) weekDay = weekStart === weekStartOf(td) ? td : weekStart;
    const card = el("section", "card stack sched");
    const head = el("div", "sched-head");
    const prev = navArrow("toRight", "هفته قبل", () => { weekStart = addDay(weekStart, -7); weekDay = null; render(); });
    const next = navArrow("toLeft", "هفته بعد", () => { weekStart = addDay(weekStart, 7); weekDay = null; render(); });
    const title = el("div"); title.append(el("h2", null, "برنامه هفتگی"), el("span", "small muted", rangeLabel(weekStart, addDay(weekStart, 6))));
    head.append(prev, title, next);
    card.append(head);
    if (weekStart !== weekStartOf(td)) card.append(button("برگشت به هفته جاری", "btn btn-ghost btn-small", () => { weekStart = null; weekDay = null; render(); }));
    // the template, where the owner sees it first
    const hasTpl = (state.scheduleTemplate || []).length > 0;
    const tpl = el("div", "tpl-bar");
    if (hasTpl) {
      tpl.append(el("span", "small", state.scheduleTemplateAuto ? "هر شنبه این هفته خودکار از الگوی هفتگی پر می‌شود." : "ساعت‌های خالی این هفته را از الگوی هفتگی پر کنید."),
        button("پر کردن این هفته از الگو", "btn btn-primary btn-small", () => act("/schedule-apply-template", { weekStart }, "POST", "این هفته از الگو پر شد")),
        button("ویرایش الگو", "btn btn-ghost btn-small", () => { tplMode = true; render(); window.scrollTo(0, 0); }));
    } else {
      tpl.append(el("span", "small", "یک بار ساعت‌های خالی معمول هر روز هفته را بچینید تا هر هفته لازم نباشد از اول بنویسید."),
        button("چیدن الگوی هفتگی", "btn btn-primary btn-small", () => { tplMode = true; render(); window.scrollTo(0, 0); }));
    }
    card.append(tpl);
    const strip = el("div", "daystrip"); strip.setAttribute("role", "tablist");
    for (let i = 0; i < 7; i++) {
      const iso = addDay(weekStart, i), b = el("button"); b.type = "button"; b.setAttribute("role", "tab");
      b.setAttribute("aria-selected", String(iso === weekDay)); b.setAttribute("aria-label", DAY_TITLE.format(new Date(iso + "T12:00:00Z")));
      if (iso === td) b.classList.add("is-today");
      b.append(el("span", null, WD_SHORT[i]), el("b", null, fa(jOf(iso)[2])), dots(iso));
      b.onclick = () => { weekDay = iso; render(); };
      strip.append(b);
    }
    card.append(strip, el("p", "small muted day-title", DAY_TITLE.format(new Date(weekDay + "T12:00:00Z")) + (weekDay === td ? " (امروز)" : "")));
    card.append(dayGrid({ key: weekDay, items: dayItems(weekDay), add: (svc, t) => addPanel(weekDay, svc, "booked", t), open: itemPanel, timePath: "/schedule-time" }));
    card.append(legendRow());
    frag.append(card);
    return frag;
  }
  // The template: the same grid for each weekday, free hours only, no dates.
  function drawTemplate() {
    const frag = document.createDocumentFragment();
    const card = el("section", "card stack sched");
    const head = el("div", "item-top");
    const t = el("div"); t.append(el("h2", null, "الگوی هفتگی"), el("span", "small muted", "ساعت‌های خالی معمول هر خدمت در هر روز هفته، بدون تاریخ"));
    head.append(t, button("بازگشت به برنامه هفتگی", "btn btn-ghost btn-small", () => { tplMode = false; render(); window.scrollTo(0, 0); }));
    card.append(head);
    const strip = el("div", "daystrip"); strip.setAttribute("role", "tablist");
    for (let i = 0; i < 7; i++) {
      const b = el("button"); b.type = "button"; b.setAttribute("role", "tab"); b.setAttribute("aria-selected", String(i === tplDay)); b.setAttribute("aria-label", WD_FULL[i]);
      const d = el("span", "dots"); if (tplItems(i).length) d.append(el("i", "free"));
      b.append(el("b", null, WD_SHORT[i]), d);
      b.onclick = () => { tplDay = i; render(); };
      strip.append(b);
    }
    card.append(strip, el("p", "small muted day-title", "هر " + WD_FULL[tplDay]));
    card.append(dayGrid({ key: "T" + tplDay, items: tplItems(tplDay), add: (svc, time) => tplPanel(tplDay, svc, time), open: tplItemPanel, timePath: "/schedule-template-time" }));
    const auto = el("label", "check"); const cb = el("input"); cb.type = "checkbox"; cb.checked = !!state.scheduleTemplateAuto;
    cb.onchange = () => act("/schedule-template-auto", { on: cb.checked }, "POST", cb.checked ? "هر شنبه خودکار پر می‌شود" : "پر شدن خودکار خاموش شد");
    auto.append(cb, el("span", null, "هر شنبه هفته جدید خودکار از این الگو پر شود (اگر آن هفته را خودتان نچیده باشید)"));
    card.append(auto, button("پر کردن هفته جاری از الگو", "btn btn-primary", () => act("/schedule-apply-template", { weekStart: weekStartOf(today()) }, "POST", "هفته جاری از الگو پر شد")));
    frag.append(card);
    return frag;
  }
  function tplPanel(dow, service, fromTime = "10:00") {
    const f = el("form", "stack"); f.noValidate = true;
    const svc = serviceInput("scSvc", service);
    const startM = Math.min(toMin(fromTime), G_END - 60);
    const from = timeSelect("scFrom", hhmm(startM), "از ساعت"), to = timeSelect("scTo", hhmm(Math.min(G_END, startM + 240)), "تا ساعت");
    const times = el("div", "flex nowrap"); times.append(el("span", "small", "از"), from, el("span", "small", "تا"), to);
    const sub = el("button", "btn btn-primary", "ثبت"); sub.type = "submit";
    f.append(el("p", "small muted", "هر " + WD_FULL[dow]), svc, times, sub);
    f.onsubmit = async (e) => {
      e.preventDefault();
      if (from.value >= to.value) { toast("ساعت پایان باید بعد از شروع باشد"); return; }
      sub.disabled = true;
      if (await act("/schedule-template", { dow, service: svc.value, from: from.value, to: to.value }, "POST", "به الگو اضافه شد")) closeSheet(); else sub.disabled = false;
    };
    openPanel("ساعت خالی در الگو", f);
  }
  function tplItemPanel(x) {
    const lines = el("div", "stack");
    lines.append(el("p", "big-time", faT(x.from) + " تا " + faT(x.to)), el("p", "small muted", "ساعت خالی" + SEP + (x.service || "همه خدمات") + SEP + "هر " + WD_FULL[x.dow]),
      button("حذف از الگو", "btn btn-ghost danger", async () => { if (await act("/schedule-template/" + x.id, undefined, "DELETE", "از الگو حذف شد")) closeSheet(); }));
    openPanel("ساعت خالی در الگو", lines);
  }
  const G_START = 8 * 60, G_END = 21 * 60, G_SPAN = G_END - G_START;
  const gPct = (m) => ((Math.min(G_END, Math.max(G_START, m)) - G_START) / G_SPAN) * 100;
  // src: { key, items, add(service, time), open(box), timePath } so one grid serves a dated day and a template weekday.
  function dayGrid(src) {
    const items = src.items;
    const rows = ((state.handbook && state.handbook.services) || []).map((r) => r.name).filter(Boolean);
    for (const x of items) if (x.service && !rows.some((n) => sameSvc(n, x.service))) rows.push(x.service);
    if (items.some((x) => !x.service) || !rows.length) rows.push("");
    const wrap = el("div", "gantt-wrap"), g = el("div", "gantt");
    const head = el("div", "g-row g-head"), ht = el("div", "g-track");
    for (let h = 8; h <= 21; h++) { const s = el("span", "g-hour", fa(h)); s.style.right = gPct(h * 60) + "%"; ht.append(s); }
    head.append(el("div", "g-label"), ht);
    g.append(head);
    for (const svc of rows) {
      const row = el("div", "g-row c-" + svcColor(svc));
      const lab = el("div", "g-label");
      const add = button("+", "g-add", () => src.add(svc)); add.setAttribute("aria-label", "افزودن " + (svc || "همه خدمات"));
      lab.append(add, el("span", null, svc || "همه خدمات"));
      const track = el("div", "g-track");
      for (let h = 9; h < 21; h++) { const l = el("i", "g-line"); l.style.right = gPct(h * 60) + "%"; track.append(l); }
      const mine = items.filter((x) => (svc ? sameSvc(x.service, svc) : !x.service));
      const lanes = [], laneOf = (x) => { let k = lanes.findIndex((end) => end <= toMin(x.from)); if (k < 0) { k = lanes.length; lanes.push(0); } lanes[k] = toMin(x.to); return k; };
      const books = mine.filter((x) => x.kind === "booked").sort((a, b) => toMin(a.from) - toMin(b.from)).map((x) => ({ x, k: laneOf(x) }));
      const n = Math.max(1, lanes.length);
      row.style.setProperty("--blanes", n);
      for (const x of mine.filter((y) => y.kind === "free")) track.append(gBar(x, 0, 1, src));
      for (const { x, k } of books) track.append(gBar(x, k, n, src));
      // tapping an empty spot adds from that half hour
      track.onclick = (e) => {
        if (e.target !== track && !e.target.classList.contains("g-line")) return;
        const r = track.getBoundingClientRect(), m = G_START + Math.floor(((r.right - e.clientX) / r.width) * G_SPAN / 30) * 30;
        src.add(svc, hhmm(m));
      };
      row.append(lab, track);
      g.append(row);
    }
    wrap.append(g);
    // a newly opened day scrolls to its first box; a redraw of the same day (after a save) keeps its place
    setTimeout(() => {
      // a free block's time hides when a booking sits over it
      for (const fb of wrap.querySelectorAll(".g-bar.free")) {
        const tr = fb.querySelector(".g-time").getBoundingClientRect();
        fb.classList.toggle("covered", [...fb.parentElement.querySelectorAll(".g-bar.booked")].some((bb) => {
          const r = bb.getBoundingClientRect(); return r.left < tr.right && r.right > tr.left && r.top < tr.bottom && r.bottom > tr.top;
        }));
      }
      if (gridShown === src.key) { wrap.scrollLeft = gridScroll; return; }
      gridShown = src.key;
      const first = [...wrap.querySelectorAll(".g-bar")].sort((a, b) => b.getBoundingClientRect().right - a.getBoundingClientRect().right)[0];
      if (first) wrap.scrollBy({ left: first.getBoundingClientRect().right - (wrap.getBoundingClientRect().right - 96 - 12) }); // just left of the service names
      gridScroll = wrap.scrollLeft;
    }, 0);
    wrap.addEventListener("scroll", () => { gridScroll = wrap.scrollLeft; });
    return wrap;
  }
  let gridShown = null, gridScroll = 0; // the day the grid last showed, and how far it was scrolled
  // A free range or booking in a service row. Its two edges drag in half-hour steps; a tap shows the exact time.
  function gBar(x, k, n, src) {
    const b = el("div", "g-bar " + x.kind);
    const place = (f, t) => { b.style.right = gPct(f) + "%"; b.style.width = gPct(t) - gPct(f) + "%"; };
    place(toMin(x.from), toMin(x.to));
    if (x.kind === "booked") { b.style.top = `calc(${k} * (100% - 6px) / ${n} + 3px)`; b.style.height = `calc((100% - 6px) / ${n} - 3px)`; }
    b.setAttribute("role", "button"); b.tabIndex = 0;
    b.setAttribute("aria-label", (x.kind === "free" ? "ساعت خالی " : "نوبت ") + faT(x.from) + " تا " + faT(x.to));
    const text = el("span", "g-text");
    const time = el("span", "g-time", faT(x.from) + " تا " + faT(x.to));
    if (x.kind === "booked") {
      if (x.peer) { const a = el("button", "g-name", who(x.peer)); a.type = "button"; a.onclick = (e) => { e.stopPropagation(); openChat(x.peer); }; text.append(a); }
      else text.append(el("span", "g-name plain", x.note || "نوبت"));
    }
    text.append(time);
    let dragged = false;
    const handle = (side) => {
      const h = el("span", "g-handle " + side);
      h.addEventListener("pointerdown", (e) => {
        e.stopPropagation(); e.preventDefault();
        try { h.setPointerCapture(e.pointerId); } catch (_) {} // keeps the drag when the finger leaves the edge
        const W = b.parentElement.getBoundingClientRect().width, x0 = e.clientX, f0 = toMin(x.from), t0 = toMin(x.to);
        let from = f0, to = t0;
        b.classList.add("dragging");
        const move = (ev) => {
          const d = Math.round(((x0 - ev.clientX) / W) * G_SPAN / 30) * 30; // right to left: dragging left is later
          if (side === "start") from = Math.min(t0 - 30, Math.max(G_START, f0 + d)); else to = Math.max(f0 + 30, Math.min(G_END, t0 + d));
          place(from, to); time.textContent = faT(hhmm(from)) + " تا " + faT(hhmm(to));
        };
        const up = async () => {
          h.removeEventListener("pointermove", move); h.removeEventListener("pointerup", up); h.removeEventListener("pointercancel", up);
          b.classList.remove("dragging"); dragged = true; setTimeout(() => { dragged = false; }, 300);
          if (from === f0 && to === t0) return;
          if (!(await actChecked(src.timePath, { id: x.id, from: hhmm(from), to: hhmm(to) }, "ساعت به‌روز شد"))) render();
        };
        h.addEventListener("pointermove", move); h.addEventListener("pointerup", up); h.addEventListener("pointercancel", up);
      });
      return h;
    };
    b.append(handle("start"), text, handle("end"));
    b.onclick = (e) => { e.stopPropagation(); if (!dragged) src.open(x); };
    b.onkeydown = (e) => { if (e.key === "Enter") src.open(x); };
    return b;
  }

  // ---------- content ----------
  function mediaThumb(m, url) {
    const t = el("div", "thumb");
    if (m.removed) { t.append(el("span", "muted", "پاک شده")); return t; }
    if (m.mime.startsWith("image/")) { const img = el("img"); img.src = url + "?inline=1"; img.alt = m.name; img.loading = "lazy"; t.append(img); }
    else t.append(el("span", null, "🎬 ویدیو\n" + fmtSize(m.size)));
    const a = el("a"); a.href = url; a.setAttribute("aria-label", "دانلود " + m.name); a.title = m.name; t.append(a);
    return t;
  }
  function uploadOne(file, note, onProgress, planId) {
    return new Promise((resolve, reject) => {
      const xhr = new XMLHttpRequest();
      xhr.open("POST", base + "/media?note=" + encodeURIComponent(note || "") + (planId ? "&plan=" + encodeURIComponent(planId) : ""));
      xhr.setRequestHeader("Content-Type", file.type || "application/octet-stream");
      xhr.setRequestHeader("X-File-Name", encodeURIComponent(file.name));
      xhr.upload.onprogress = (e) => { if (e.lengthComputable) onProgress(e.loaded / e.total); };
      xhr.onload = () => { let d = {}; try { d = JSON.parse(xhr.responseText); } catch (_) {} xhr.status < 300 ? resolve(d) : reject(new Error(d.error || "آپلود ناموفق بود")); };
      xhr.onerror = () => reject(new Error("اتصال قطع شد. دوباره امتحان کنید."));
      xhr.send(file);
    });
  }
  // Photos and videos for one idea of the plan: choosing them sends them right away.
  function ideaFiles(it) {
    const box = el("div", "idea-files");
    const mine = state.media.filter((m) => m.planId === it.id);
    box.append(el("strong", "small", "عکس و ویدیوی این ایده"));
    if (mine.length) { const th = el("div", "thumbs"); mine.forEach((m) => th.append(mediaThumb(m, base + "/media/" + m.id))); box.append(th); }
    const fi = el("input"); fi.type = "file"; fi.multiple = true; fi.accept = "image/*,video/*"; fi.id = "ideaFiles-" + it.id; fi.className = "visually-hidden";
    const fl = el("label", "btn btn-ghost btn-small", mine.length ? "افزودن فایل دیگر" : "افزودن عکس و ویدیو"); fl.htmlFor = fi.id;
    const status = el("span", "upload-status");
    fi.onchange = async () => {
      const files = [...fi.files];
      let ok = 0;
      for (let i = 0; i < files.length; i++) {
        try {
          await uploadOne(files[i], "", (p) => { status.textContent = "فایل " + fa(i + 1) + " از " + fa(files.length) + ": " + fa(Math.round(p * 100)) + "٪"; }, it.id);
          ok++;
        } catch (err) { toast(files[i].name + ": " + err.message); }
      }
      fi.value = "";
      status.textContent = "";
      if (ok) { toast(fa(ok) + " فایل ارسال شد"); await load(true); }
    };
    const row = el("div", "flex"); row.append(fl, status);
    const photos = mine.filter((m) => m.mime.startsWith("image/") && !m.removed).reverse();
    const job = state.reelJobs[it.id];
    if (job && job.state !== "failed") row.append(el("span", "chip plain", "ریلز در حال ساخت است…"));
    else if (photos.length >= 2) row.append(button("ساخت ریلز قبل و بعد", "btn btn-primary btn-small", () => reelPanel(it, photos)));
    box.append(fi, row);
    if (job && job.error) box.append(el("p", "small", job.error));
    else if (photos.length === 1) box.append(el("p", "muted small", "با یک عکس دیگر می‌توانید ریلز قبل و بعد بسازید."));
    if (state.posts.some((p) => p.planId === it.id)) box.append(el("p", "muted small", "ریلز این ایده در «پست‌های آماده» است."));
    return box;
  }
  // Pick the two photos by sight; the oldest upload starts as "before" and the newest as "after".
  function reelPanel(it, photos) {
    const picked = { before: photos[0].id, after: photos[photos.length - 1].id };
    const picker = (key, label) => {
      const wrap = el("div", "stack"), row = el("div", "reel-pick");
      wrap.append(el("strong", "small", label), row);
      const draw = () => row.replaceChildren(...photos.map((m) => {
        const b = el("button", m.id === picked[key] ? "reel-photo on" : "reel-photo"); b.type = "button";
        b.setAttribute("aria-pressed", String(m.id === picked[key])); b.setAttribute("aria-label", label + ": " + m.name);
        const img = el("img"); img.src = base + "/media/" + m.id + "?inline=1"; img.alt = "";
        b.append(img); b.onclick = () => { picked[key] = m.id; draw(); };
        return b;
      }));
      draw();
      return wrap;
    };
    const f = el("form", "stack"); f.noValidate = true;
    const text = el("input"); text.type = "text"; text.id = "reelText"; text.maxLength = 34; text.placeholder = "مثلاً کراتین با ماندگاری شش ماهه";
    const tl = el("label", null, "متن روی ویدیو (اختیاری)"); tl.htmlFor = "reelText";
    const send = el("button", "btn btn-primary", "ساخت ریلز"); send.type = "submit";
    f.append(picker("before", "عکس قبل"), picker("after", "عکس بعد"), tl, text,
      el("p", "muted small", "فقط از عکس مشتری‌هایی استفاده کنید که رضایت داده‌اند. آهنگ را موقع انتشار در اینستاگرام اضافه کنید."), send);
    f.onsubmit = async (e) => {
      e.preventDefault();
      if (picked.before === picked.after) { toast("عکس قبل و بعد باید متفاوت باشند"); return; }
      send.disabled = true;
      if (await act("/reel", { planId: it.id, before: picked.before, after: picked.after, text: text.value }, "POST", "ساخت ریلز شروع شد")) closeSheet();
      else send.disabled = false;
    };
    openPanel("ریلز قبل و بعد", f);
  }
  // What the weekly plan needs. Until all are done no plan is made; each row goes to where it is done.
  function contentChecksCard() {
    const ch = state.contentChecks;
    if (!ch || ch.ready) return null;
    const c = el("section", "card stack checks-card");
    c.append(el("h2", null, "برنامه محتوای هفته هنوز ساخته نمی‌شود"), el("p", "muted small", "برنامه محتوا از روی این موارد ساخته می‌شود. وقتی همه کامل شد، خودش ظرف حدود یک ساعت آماده می‌شود."));
    const rows = [[ch.analysis, "تحلیل پیج", "analysis", "گرفتن تحلیل"], [ch.rivals, "تحلیل رقبا", "competitors", "گرفتن تحلیل"],
      [ch.schedule, "برنامه هفتگی (" + rangeLabel(ch.weekStart, addDay(ch.weekStart, 6)) + ")", "slots", "چیدن برنامه"]];
    for (const [done, label, key, action] of rows) {
      if (done === null) continue; // not part of this salon's plan
      const r = el("div", "check-row" + (done ? " done" : ""));
      r.append(el("span", "check-mark", done ? "✓" : "✕"), el("span", null, label));
      if (done) r.append(el("span", "small muted", "انجام شده"));
      else r.append(button(action, "btn btn-primary btn-small", () => {
        if (key === "slots") { weekStart = ch.weekStart; weekDay = null; }
        switchTab(key);
      }));
      c.append(r);
    }
    return c;
  }
  function drawContent() {
    const frag = document.createDocumentFragment();
    const checks = contentChecksCard();
    if (checks) frag.append(checks);

    // Today's filming tip
    if (state.tips.length) {
      const tip = el("section", "card");
      tip.append(el("h2", null, "راهنمای فیلم‌برداری امروز"), el("p", null, state.tips[0].text), el("p", "muted small", fmtTime(state.tips[0].at)));
      frag.append(tip);
    }

    // Upload
    const up = el("section", "card stack");
    up.append(el("h2", null, "ارسال عکس و ویدیو"), el("p", "muted small", "نمونه‌کارها و ویدیوهای خام را بفرستید تا تیم یارا از آن‌ها پست آماده بسازد. حداکثر هر فایل " + fa(state.maxUploadMb) + " مگابایت. فایل‌ها بعد از " + fa(state.mediaDays) + " روز پاک می‌شوند."));
    // The native file input is hidden behind a Persian button; the count of chosen files shows next to it.
    const fi = el("input"); fi.type = "file"; fi.multiple = true; fi.accept = "image/*,video/*"; fi.id = "mediaFiles"; fi.className = "visually-hidden";
    const fl = el("label", "btn btn-ghost", "انتخاب عکس و ویدیو"); fl.htmlFor = "mediaFiles";
    const picked = el("span", "muted small", "فایلی انتخاب نشده");
    fi.onchange = () => { picked.textContent = fi.files.length ? fa(fi.files.length) + " فایل انتخاب شد" : "فایلی انتخاب نشده"; };
    const pickRow = el("div", "flex"); pickRow.append(fl, picked);
    const note = el("input"); note.type = "text"; note.id = "mediaNote"; note.placeholder = "توضیح کوتاه، مثلاً «بالیاژ مشتری امروز، قبل و بعد»";
    const nl = el("label", null, "توضیح"); nl.htmlFor = "mediaNote";
    const status = el("p", "upload-status");
    const send = el("button", "btn btn-primary", "ارسال"); send.type = "button";
    send.onclick = async () => {
      const files = [...fi.files];
      if (!files.length) { toast("اول فایل انتخاب کنید"); return; }
      send.disabled = true;
      let ok = 0;
      for (let i = 0; i < files.length; i++) {
        try {
          await uploadOne(files[i], note.value, (p) => { status.textContent = "فایل " + fa(i + 1) + " از " + fa(files.length) + ": " + fa(Math.round(p * 100)) + "٪"; });
          ok++;
        } catch (err) { toast(files[i].name + ": " + err.message); }
      }
      status.textContent = fa(ok) + " فایل ارسال شد.";
      send.disabled = false;
      if (ok) { fi.value = ""; note.value = ""; await load(true); }
    };
    up.append(fi, pickRow, nl, note, send, status);
    if (state.media.length) {
      const th = el("div", "thumbs");
      state.media.slice(0, 24).forEach((m) => th.append(mediaThumb(m, base + "/media/" + m.id)));
      up.append(el("h3", null, "فرستاده‌های شما"), th);
    }
    frag.append(up);

    // Ready posts
    const ps = el("section", "card");
    ps.append(el("h2", null, "پست‌های آماده"), el("p", "muted small", "فایل را دانلود کنید، کپشن را کپی کنید و منتشر کنید. بعد «منتشر کردم» را بزنید."));
    if (!state.posts.length) ps.append(el("p", "muted small", "هنوز پستی آماده نشده است. اولین پست‌ها بعد از رسیدن عکس و ویدیوهای شما این‌جا می‌آیند."));
    const pl = el("div", "list");
    for (const p of state.posts) {
      const it = el("div", "item");
      const top = el("div", "item-top");
      const ttl = el("span"); ttl.append(el("span", "chip", p.format), document.createTextNode("  " + (p.title || "پست")));
      top.append(ttl, el("span", p.publishedAt ? "chip good" : "chip plain", p.publishedAt ? "منتشر شد" : (p.scheduledFor ? "برای " + fmtDay(p.scheduledFor) : "آماده انتشار")));
      it.append(top);
      if (p.files.length) { const th = el("div", "thumbs"); p.files.forEach((m) => th.append(mediaThumb(m, base + "/media/" + m.id))); it.append(th); }
      if (p.caption) it.append(el("div", "caption", p.caption));
      const ac = el("div", "flex");
      if (p.caption) ac.append(button("کپی کپشن", null, () => copy(p.caption)));
      ac.append(button(p.publishedAt ? "برگرداندن به آماده" : "منتشر کردم", null, () => act("/posts/" + p.id + "/published", { published: !p.publishedAt }, "POST", p.publishedAt ? "برگشت" : "ثبت شد")));
      it.append(ac);
      pl.append(it);
    }
    ps.append(pl);
    frag.append(ps);

    // Weekly plan
    const wp = el("section", "card");
    wp.append(el("h2", null, "برنامه محتوای هفته"));
    const meta = state.contentPlanMeta;
    if (meta && meta.focus) { const p = el("p", null); p.append(el("strong", null, "تمرکز این هفته: "), document.createTextNode(meta.focus)); wp.append(p); }
    wp.append(el("p", "muted small", state.contentPlanRunning ? "برنامه هفته در حال ساخت است…" :
      "هر جمعه عصر برنامه هفته بعد از روی نوبت‌های ثبت‌شده، دفترچه و تحلیل پیج" + (state.features.competitors ? " و گزارش رقبای شما" : "") + " ساخته می‌شود. هر روز صبح ایده همان روز با نوبت‌های واقعی امروز هماهنگ می‌شود و در «راهنمای فیلم‌برداری امروز» می‌آید."));
    if (!state.contentPlan.length) wp.append(el("p", "muted small", "برنامه این هفته به‌زودی این‌جا قرار می‌گیرد."));
    const wl = el("div", "list");
    const today = new Date(Date.now() + 3.5 * 3600000).toISOString().slice(0, 10);
    for (const it of state.contentPlan) wl.append(planItem(it, today, true));
    wp.append(wl);
    frag.append(wp);

    // The free-slots story, folded here so it doesn't lengthen the tab
    if (state.features.story) {
      const st = el("details", "card story-fold");
      st.append(el("summary", null, "ساخت استوری وقت خالی"), drawStory());
      frag.append(st);
    }

    if (state.tips.length > 1) {
      const old = el("section", "card"); old.append(el("h2", null, "راهنماهای قبلی"));
      const ol = el("ul", "list");
      state.tips.slice(1).forEach((t) => { const r = el("li", "row"); r.append(el("span", null, t.text), el("span", "meta", fmtTime(t.at))); ol.append(r); });
      old.append(ol); frag.append(old);
    }
    return frag;
  }

  // ---------- analysis ----------
  function colorFor(pct) { return pct >= 70 ? "var(--good)" : pct >= 45 ? "var(--warn)" : "var(--bad)"; }
  const nextWeekday = (iso) => new Intl.DateTimeFormat("fa-IR-u-ca-persian", { weekday: "long", day: "numeric", month: "long", timeZone: "Asia/Tehran" }).format(new Date(iso));
  function drawAnalysis() {
    const frag = document.createDocumentFragment();
    const a = state.analysis;
    const req = el("section", "card flex");
    const running = !!state.analysisRunning;
    const pending = !state.analysisAuto && state.analysisRequestedAt && (!a || Date.parse(state.analysisRequestedAt) > Date.parse(a.at));
    const fresh = state.analysisNextAt && Date.now() < Date.parse(state.analysisNextAt);
    req.append(el("p", "muted small", running ? "پیج شما در حال تحلیل است؛ چند دقیقه دیگر این صفحه را دوباره باز کنید." :
      pending ? "درخواست تحلیل جدید ثبت شده (" + fmtTime(state.analysisRequestedAt) + "). نتیجه ظرف ۴۸ ساعت این‌جا می‌آید." :
      fresh ? "تحلیل پیج را هفته‌ای یک بار می‌توانید بگیرید. تحلیل بعدی از " + nextWeekday(state.analysisNextAt) + "." : "تحلیل پیج را هفته‌ای یک بار خودتان می‌گیرید؛ چند دقیقه طول می‌کشد."));
    if (!running && !pending && !fresh) req.append(button(a ? "گرفتن تحلیل تازه" : "گرفتن تحلیل پیج", "btn btn-primary btn-small", () => act("/analysis-request", {}, "POST", state.analysisAuto ? "تحلیل شروع شد" : "درخواست ثبت شد")));
    if (state.analysisError && !running) req.append(el("p", "small", state.analysisError));
    if (!a) { const c = el("section", "card"); c.append(el("h2", null, "تحلیل پیج"), el("p", "muted", running ? "اولین تحلیل پیج شما در حال ساخت است." : state.analysisError ? "هنوز تحلیلی ساخته نشده." : "هنوز تحلیل پیج نگرفته‌اید.")); frag.append(c, req); return frag; }
    const head = el("section", "card stack");
    const sc = el("div", "score"); const b = el("b", null, fa(a.score)); b.style.color = colorFor(a.score);
    const st = el("div"); st.append(el("h2", null, "امتیاز سلامت پیج"), el("p", "muted small", "از ۱۰۰" + SEP + "تحلیل " + fmtTime(a.at)));
    sc.append(b, st); head.append(sc);
    if (a.breakdown.length) {
      const bars = el("div", "stack");
      for (const x of a.breakdown) {
        const row = el("div", "bar"); const top = el("div", "bar-top"); top.append(el("span", null, x.label), el("span", "muted", fa(x.score) + " از ۲۰"));
        const tr = el("div", "track"); const fl = el("div", "fill"); fl.style.width = (x.score / 20 * 100) + "%"; fl.style.background = colorFor(x.score * 5); tr.append(fl);
        row.append(top, tr); if (x.note) row.append(el("p", "muted small", x.note)); bars.append(row);
      }
      head.append(bars);
    }
    if (a.summary) head.append(el("p", null, a.summary));
    frag.append(head);
    const lists = [["چه چیزی جواب داده", a.works, "chip good"], ["چه چیزی باید درست شود", a.fixes, "chip bad"], ["پیشنهادهای ماه بعد", a.recommendations, "chip"]];
    for (const [title, items, cls] of lists) {
      if (!items.length) continue;
      const c = el("section", "card"); c.append(el("span", cls, title));
      const ul = el("ul", "list"); items.forEach((t) => { const li = el("li", "row"); li.textContent = t; ul.append(li); }); c.append(ul); frag.append(c);
    }
    frag.append(req);
    return frag;
  }

  // ---------- story ----------
  const THEMES = {
    plum: { bg1: "#3d1a4f", bg2: "#a8346a", text: "#ffffff", accent: "#ffd6e8" },
    rose: { bg1: "#f6d5df", bg2: "#fbeef2", text: "#3a1a2a", accent: "#a8346a" },
    noir: { bg1: "#111111", bg2: "#2b2b2b", text: "#ffffff", accent: "#e6c27a" },
  };
  function wrapLines(ctx, text, maxW) {
    const out = [];
    for (const para of String(text).split("\n")) {
      let line = "";
      for (const w of para.split(/\s+/).filter(Boolean)) {
        const test = line ? line + " " + w : w;
        if (ctx.measureText(test).width > maxW && line) { out.push(line); line = w; } else line = test;
      }
      if (line) out.push(line);
    }
    return out;
  }
  async function drawStoryCanvas(canvas, o) {
    const W = 1080, H = 1920; canvas.width = W; canvas.height = H;
    const ctx = canvas.getContext("2d");
    try { await Promise.all([document.fonts.load("800 96px Vazirmatn"), document.fonts.load("500 54px Vazirmatn")]); } catch (_) {}
    const t = THEMES[o.theme] || THEMES.plum;
    const g = ctx.createLinearGradient(0, 0, W, H); g.addColorStop(0, t.bg1); g.addColorStop(1, t.bg2);
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    ctx.direction = "rtl"; ctx.textAlign = "center"; ctx.fillStyle = t.text;
    const F = '"Vazirmatn", Tahoma, sans-serif';
    let y = 300;
    ctx.font = "500 46px " + F; ctx.globalAlpha = .85; ctx.fillText(o.salon, W / 2, y); ctx.globalAlpha = 1;
    y += 170; ctx.font = "800 104px " + F;
    for (const l of wrapLines(ctx, o.title, W - 160)) { ctx.fillText(l, W / 2, y); y += 130; }
    y += 40; ctx.font = "700 62px " + F;
    for (const raw of o.lines.split("\n").map((s) => s.trim()).filter(Boolean).slice(0, 6)) {
      const pad = 26, bh = 104;
      ctx.fillStyle = t.accent; ctx.globalAlpha = .22; roundRect(ctx, 110, y - 74, W - 220, bh, 28); ctx.fill(); ctx.globalAlpha = 1;
      ctx.fillStyle = t.text; ctx.fillText(raw, W / 2, y); y += bh + pad;
    }
    if (o.offer) { y += 40; ctx.font = "800 64px " + F; ctx.fillStyle = t.accent; for (const l of wrapLines(ctx, o.offer, W - 200)) { ctx.fillText(l, W / 2, y); y += 84; } }
    ctx.fillStyle = t.text; ctx.font = "700 56px " + F;
    const cta = wrapLines(ctx, o.cta, W - 200); let cy = H - 260 - (cta.length - 1) * 70;
    for (const l of cta) { ctx.fillText(l, W / 2, cy); cy += 70; }
  }
  function roundRect(ctx, x, y, w, h, r) { ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath(); }
  function drawStory() {
    const card = el("section", "card story-wrap");
    const form = el("div", "stack");
    form.append(el("p", "muted small", "ساعت‌های خالی را بنویسید، پیشنهاد را انتخاب کنید و تصویر آماده را دانلود و در استوری منتشر کنید."));
    const mk = (id, label, tag, value) => { const w = el("div"); const l = el("label", null, label); l.htmlFor = id; const i = el(tag); if (tag === "input") i.type = "text"; i.id = id; i.value = value; w.append(l, i); form.append(w); return i; };
    const title = mk("stTitle", "عنوان", "input", "وقت خالی فردا");
    const lines = mk("stLines", "ساعت‌ها (هر خط یکی)", "textarea", "ساعت ۱۱ صبح، رنگ و مش\nساعت ۱۴، کراتین");
    const offer = mk("stOffer", "پیشنهاد (اختیاری)", "input", "۱۰٪ تخفیف برای دو نفر اول");
    const cta = mk("stCta", "دعوت به اقدام", "input", "برای رزرو دایرکت بدید");
    const tw = el("div"); const tl = el("label", null, "رنگ"); tl.htmlFor = "stTheme"; const theme = el("select"); theme.id = "stTheme";
    [["plum", "بنفش"], ["rose", "صورتی روشن"], ["noir", "مشکی و طلایی"]].forEach(([v, t]) => { const o = el("option", null, t); o.value = v; theme.append(o); });
    tw.append(tl, theme); form.append(tw);
    const hint = el("p", "muted small", "ساعت‌های خالی ثبت‌شده شما: " + (state.slotsText || "هنوز ثبت نشده"));
    const canvas = el("canvas"); canvas.setAttribute("aria-label", "پیش‌نمایش استوری");
    const dl = el("a", "btn btn-primary", "دانلود تصویر استوری"); dl.download = "story-vaght-khali.png"; dl.href = "#";
    const redraw = async () => { await drawStoryCanvas(canvas, { salon: state.name, title: title.value, lines: lines.value, offer: offer.value, cta: cta.value, theme: theme.value }); dl.href = canvas.toDataURL("image/png"); };
    form.addEventListener("input", redraw); theme.addEventListener("change", redraw);
    form.append(hint, dl);
    const prev = el("div", "stack"); prev.append(canvas);
    card.append(form, prev);
    setTimeout(redraw, 0);
    return card;
  }

  // ---------- customers and reminders ----------
  function smsLink(phone, text) { const a = el("a", "btn btn-ghost btn-small", "ارسال پیامک"); a.href = "sms:" + phone + "?&body=" + encodeURIComponent(text); return a; }
  function reminderItem(r, kind) {
    const it = el("div", "item");
    const top = el("div", "item-top");
    top.append(el("strong", null, r.name + (kind === "reminder" ? SEP + r.service : "")), el("span", "chip warn", kind === "reminder" ? "موعد: " + fmtDay(r.dueDate) : "آخرین مراجعه: " + fmtDay(r.lastVisit)));
    it.append(top, el("div", "caption", r.message));
    const ac = el("div", "flex");
    ac.append(button("کپی پیام", null, () => copy(r.message)));
    if (r.phone) ac.append(smsLink(r.phone, r.message));
    ac.append(button("ارسال شد", "btn btn-primary btn-small", () => act("/reminders-sent", { customerId: r.customerId, kind, service: r.service || "" }, "POST", "ثبت شد")));
    it.append(ac);
    return it;
  }
  function drawCustomers() {
    const frag = document.createDocumentFragment();
    const due = el("section", "card");
    due.append(el("h2", null, "یادآوری‌های امروز"), el("p", "muted small", "مشتری‌هایی که زمان ترمیم یا تمدیدشان رسیده یا تا سه روز دیگر می‌رسد. پیام از گوشی خودتان فرستاده می‌شود."));
    if (!state.reminders.due.length) due.append(el("p", "muted small", "امروز یادآوری‌ای نیست."));
    const dl = el("div", "list"); state.reminders.due.forEach((r) => dl.append(reminderItem(r, "reminder"))); due.append(dl);
    const wb = el("section", "card");
    wb.append(el("h2", null, "برگرداندن مشتری قدیمی"), el("p", "muted small", "مشتری‌هایی که بیش از " + fa(state.winbackDays) + " روز است نیامده‌اند."));
    if (!state.reminders.winback.length) wb.append(el("p", "muted small", "فعلاً موردی نیست."));
    const wl = el("div", "list"); state.reminders.winback.forEach((r) => wl.append(reminderItem(r, "winback"))); wb.append(wl);
    frag.append(due, wb);

    // Add customer + visit
    const add = el("section", "card stack");
    add.append(el("h2", null, "ثبت مشتری و مراجعه"));
    const cf = el("form", "grid3"); cf.noValidate = true;
    const inp = (id, label, type, ph) => { const w = el("div"); const l = el("label", null, label); l.htmlFor = id; const i = el("input"); i.type = type; i.id = id; if (ph) i.placeholder = ph; w.append(l, i); cf.append(w); return i; };
    const cn = inp("cuName", "نام مشتری", "text"), cp = inp("cuPhone", "شماره موبایل", "tel", "0912…");
    const cb = el("button", "btn btn-primary", "افزودن مشتری"); cb.type = "submit"; cf.append(cb);
    cf.onsubmit = (e) => { e.preventDefault(); act("/customers", { name: cn.value, phone: cp.value }, "POST", "مشتری اضافه شد"); };
    add.append(cf);
    const services = [...new Set([...state.reminderRules.map((r) => r.service), ...((state.handbook.services || []).map((s) => s.name).filter(Boolean))])];
    const vf = el("form", "grid3"); vf.noValidate = true;
    const vw = el("div"); const vl = el("label", null, "مشتری"); vl.htmlFor = "viCustomer"; const vs = el("select"); vs.id = "viCustomer";
    state.customers.forEach((c) => { const o = el("option", null, c.name + (c.phone ? SEP + c.phone : "")); o.value = c.id; vs.append(o); });
    vw.append(vl, vs); vf.append(vw);
    const sw = el("div"); const sl = el("label", null, "خدمت"); sl.htmlFor = "viService"; const si = el("input"); si.type = "text"; si.id = "viService"; si.setAttribute("list", "svcList");
    const dlst = el("datalist"); dlst.id = "svcList"; services.forEach((s) => { const o = el("option"); o.value = s; dlst.append(o); });
    sw.append(sl, si, dlst); vf.append(sw);
    const dw = el("div"); const dlb = el("label", null, "تاریخ مراجعه"); dlb.htmlFor = "viDate"; const di = jDateInput("viDate", today(), 3, 0); dw.append(dlb, di); vf.append(dw);
    const vb = el("button", "btn btn-primary", "ثبت مراجعه"); vb.type = "submit"; vf.append(vb);
    vf.onsubmit = (e) => { e.preventDefault(); if (!vs.value) { toast("اول مشتری را اضافه کنید"); return; } if (!di.value) { toast("تاریخ مراجعه درست نیست"); return; } act("/visits", { customerId: vs.value, service: si.value, date: di.value }, "POST", "مراجعه ثبت شد"); };
    add.append(el("p", "muted small", "بعد از هر خدمت، مراجعه را ثبت کنید تا یادآوری بعدی خودکار حساب شود."), vf);
    frag.append(add);

    // Customers list
    const cl = el("section", "card");
    cl.append(el("h2", null, "مشتری‌ها (" + fa(state.customers.length) + ")"));
    const last = {};
    state.visits.forEach((v) => { if (!last[v.customerId] || v.date > last[v.customerId].date) last[v.customerId] = v; });
    const tw = el("div", "table-wrap"); const tb = el("table");
    const thead = el("tr"); ["نام", "موبایل", "آخرین مراجعه", ""].forEach((h) => thead.append(el("th", null, h))); tb.append(thead);
    state.customers.forEach((c) => {
      const tr = el("tr"); const lv = last[c.id];
      tr.append(el("td", null, c.name), el("td", null, c.phone || "—"), el("td", null, lv ? fmtDay(lv.date) + SEP + lv.service : "—"));
      const td = el("td"); td.append(button("حذف", null, () => act("/customers/" + c.id, undefined, "DELETE", "حذف شد"))); tr.append(td);
      tb.append(tr);
    });
    tw.append(stackable(tb)); cl.append(tw);
    if (state.visits.length) {
      cl.append(el("h3", null, "مراجعه‌های اخیر"));
      const vlst = el("ul", "list");
      state.visits.slice(0, 15).forEach((v) => {
        const c = state.customers.find((x) => x.id === v.customerId);
        const r = el("li", "row"); r.append(el("span", null, (c ? c.name : "—") + SEP + v.service), el("span", "meta", fmtDay(v.date)));
        r.append(button("حذف", null, () => act("/visits/" + v.id, undefined, "DELETE", "حذف شد"))); vlst.append(r);
      });
      cl.append(vlst);
    }
    frag.append(cl);

    // Rules
    const rf = el("form", "card stack"); rf.noValidate = true;
    rf.append(el("h2", null, "قانون‌های یادآوری"), el("p", "muted small", "برای هر خدمت بگویید چند روز بعد یادآوری شود. در متن پیام می‌توانید {name}، {service} و {salon} بنویسید."));
    const rows = el("div", "rows");
    const addRule = (r = {}) => {
      const re = el("div", "rowedit");
      const a = el("input"); a.type = "text"; a.placeholder = "خدمت"; a.value = r.service || ""; a.dataset.f = "service"; a.setAttribute("aria-label", "خدمت");
      const b = el("input"); b.type = "number"; b.placeholder = "روز"; b.value = r.days || ""; b.dataset.f = "days"; b.setAttribute("aria-label", "تعداد روز");
      const m = el("textarea"); m.placeholder = "متن پیام"; m.value = r.message || ""; m.dataset.f = "message"; m.setAttribute("aria-label", "متن پیام"); m.style.gridColumn = "1 / -1";
      re.append(a, b, button("حذف", null, () => re.remove()), m); rows.append(re);
    };
    state.reminderRules.forEach(addRule);
    const save = el("button", "btn btn-primary", "ذخیره قانون‌ها"); save.type = "submit";
    rf.append(rows, el("div", "flex"));
    rf.lastChild.append(button("افزودن قانون", null, () => addRule()), save);
    rf.onsubmit = (e) => {
      e.preventDefault();
      const rules = [...rows.querySelectorAll(".rowedit")].map((re) => ({ service: re.querySelector('[data-f="service"]').value, days: re.querySelector('[data-f="days"]').value, message: re.querySelector('[data-f="message"]').value }));
      act("/reminder-rules", { rules }, "POST", "قانون‌ها ذخیره شد");
    };
    frag.append(rf);
    const priv = el("p", "muted small", "اطلاعات مشتری‌ها فقط برای یادآوری استفاده می‌شود و فقط شما و تیم یارا آن را می‌بینید.");
    frag.append(priv);
    return frag;
  }

  // ---------- competitors ----------
  function drawCompetitors() {
    const frag = document.createDocumentFragment();
    const rivals = state.rivals || [], rep = state.rivalReport;
    const handle = (h) => { const b = el("bdi", null, "@" + h); b.dir = "ltr"; return b; };
    const withHandle = (tag, cls, h, after) => { const x = el(tag, cls); x.append(handle(h)); if (after) x.append(document.createTextNode(after)); return x; };

    // Rival pages
    const pick = el("section", "card stack");
    pick.append(el("h2", null, "رقبای شما"), el("p", "muted small", "پیج اینستاگرام تا " + fa(state.maxRivals) + " سالن که رقیب خودتان می‌دانید را اضافه کنید و هفته‌ای یک بار گزارش بگیرید."));
    const chips = el("div", "flex");
    rivals.forEach((r) => { const ch = el("span", "chip"); ch.append(handle(r.handle), button("×", "chip-x", () => act("/rivals/" + encodeURIComponent(r.handle), undefined, "DELETE", "حذف شد"))); ch.lastChild.setAttribute("aria-label", "حذف " + r.handle); chips.append(ch); });
    if (!rivals.length) chips.append(el("span", "muted small", "هنوز رقیبی اضافه نشده."));
    pick.append(chips);
    if (rivals.length < state.maxRivals) {
      const f = el("form", "flex"); f.noValidate = true;
      const i = el("input"); i.type = "text"; i.dir = "ltr"; i.placeholder = "salon.example"; i.setAttribute("aria-label", "نام کاربری پیج رقیب"); i.style.flex = "1";
      const b = el("button", "btn btn-primary", "افزودن رقیب"); b.type = "submit";
      f.append(i, b); f.onsubmit = (e) => { e.preventDefault(); act("/rivals", { handle: i.value }, "POST", "اضافه شد"); };
      pick.append(f);
    }
    if (state.instagram.connected && state.rivalReady) {
      const sug = (state.rivalSuggestions || []).filter((x) => !rivals.some((r) => r.handle === x.handle));
      if (state.rivalSuggestions) {
        if (sug.length && rivals.length < state.maxRivals) {
          pick.append(el("p", "small", "پیج‌های مشابه پیج شما در اینستاگرام:"));
          const sl = el("div", "flex");
          sug.forEach((x) => { const b = button("+ ", "btn btn-ghost btn-small", () => act("/rivals", { handle: x.handle }, "POST", "اضافه شد")); b.append(handle(x.handle)); if (x.fullName) b.append(document.createTextNode(" (" + x.fullName + ")")); sl.append(b); });
          pick.append(sl);
        } else if (!sug.length) pick.append(el("p", "muted small", "پیشنهاد دیگری پیدا نشد."));
      } else pick.append(button("پیشنهاد رقبا از اینستاگرام", "btn btn-ghost btn-small", async (e) => { e.target.disabled = true; e.target.textContent = "در حال جستجو…"; await act("/rivals-suggest", {}, "POST"); }));
    }
    frag.append(pick);

    // Report
    const rc = el("section", "card stack");
    rc.append(el("h2", null, "گزارش رقبا"));
    if (state.rivalRunning) rc.append(el("p", "muted small", "در حال بررسی پیج رقبا؛ چند دقیقه دیگر این صفحه را دوباره باز کنید."));
    else if (state.rivalError) rc.append(el("p", "flag", state.rivalError));
    if (!state.rivalReady) rc.append(el("p", "muted small", "گزارش رقبا به‌زودی فعال می‌شود."));
    else if (rivals.length && !state.rivalRunning) {
      // One report a week, when the owner asks (Data API cost).
      const fresh = state.rivalNextAt && Date.now() < Date.parse(state.rivalNextAt);
      rc.append(el("p", "muted small", rep ? "گزارش رقبا را هفته‌ای یک بار می‌توانید بگیرید." + (fresh ? " گزارش بعدی از " + nextWeekday(state.rivalNextAt) + "." : "") : "اولین گزارش را بسازید؛ چند دقیقه طول می‌کشد."));
      if (!fresh) rc.append(button(rep ? "گزارش تازه" : "ساخت گزارش رقبا", "btn btn-primary btn-small", () => act("/rival-report", {}, "POST", "درخواست ثبت شد")));
    }
    if (rep) {
      rc.append(el("p", "meta muted small", "به‌روزرسانی: " + fmtTime(rep.at)));
      if (rep.summary) rc.append(el("p", null, rep.summary));
      const num = (x, suf) => (x == null ? "—" : fa(x) + (suf || ""));
      const tw = el("div", "table-wrap"); const tb = el("table");
      const hr = el("tr"); ["پیج", "فالوور", "پست ۳۰ روز", "میانگین لایک", "میانگین ویو ریل", "میانگین ریپست", "سهم ریل"].forEach((h) => hr.append(el("th", null, h))); tb.append(hr);
      const row = (m, label) => { const tr = el("tr", label ? "own" : null); tr.append(label ? withHandle("td", null, m.handle, " (شما)") : withHandle("td", null, m.handle), el("td", null, num(m.followers)), el("td", null, num(m.posts30)), el("td", null, num(m.avgLikes)), el("td", null, num(m.avgViews)), el("td", null, num(m.avgReposts)), el("td", null, num(m.reelShare, "٪"))); tb.append(tr); };
      if (rep.own) row(rep.own, true);
      rep.rivals.filter((r) => !r.error).forEach((r) => row(r));
      tw.append(tb); rc.append(tw);
      rc.append(el("p", "muted small", "اعداد از ۱۲ پست آخر هر پیج حساب شده است (پست‌های پین‌شده حساب نشده‌اند)."));
      if (rep.lessons && rep.lessons.length) {
        rc.append(el("h3", null, "سه کار برای این ماه شما"));
        const ol = el("ol"); rep.lessons.forEach((t) => ol.append(el("li", null, t))); rc.append(ol);
      }
      const l = el("div", "list");
      for (const r of rep.rivals) {
        const it = el("div", "item");
        it.append(withHandle("strong", null, r.handle, r.fullName ? SEP + r.fullName : ""));
        if (r.error) it.append(el("p", "small muted", r.error));
        [["چه چیزی برایشان جواب داده: ", r.works], ["تخفیف و پیشنهادها: ", r.offers], ["فرصت برای شما: ", r.weak]].forEach(([k, v]) => { if (v) { const p = el("p", "small"); p.append(el("strong", null, k), document.createTextNode(v)); it.append(p); } });
        const hl = r.highlights;
        if (hl) {
          const box = el("div", "hl");
          const line = (k, v) => { const p = el("p", "small"); p.append(el("strong", null, k), document.createTextNode(v)); box.append(p); };
          line("هایلایت‌ها: ", hl.titles.length ? hl.titles.join("، ") : "ندارد");
          if (hl.read) box.append(el("p", "small", hl.read));
          if (hl.prices.length) { line("قیمت‌های دیده‌شده در هایلایت:", ""); const ul = el("ul", "small"); hl.prices.forEach((t) => ul.append(el("li", null, t))); box.append(ul); }
          if (hl.offers.length) line("تخفیف و پکیج در هایلایت: ", hl.offers.join("؛ "));
          if (hl.note) line("درس هایلایت‌ها: ", hl.note);
          it.append(box);
        }
        l.append(it);
      }
      rc.append(l);
      if (rep.ownHighlights) rc.append(el("p", "muted small", "هایلایت‌های پیج شما: " + (rep.ownHighlights.length ? rep.ownHighlights.join("، ") : "هنوز هایلایتی ندارید.")));
    }
    frag.append(rc);

    // Notes written by the Yara team
    if (!state.competitors.length) return frag;
    const c = el("section", "card");
    c.append(el("h2", null, "یادداشت‌های تیم یارا درباره رقبا"));
    const l = el("div", "list");
    for (const x of state.competitors) {
      const it = el("div", "item");
      const top = el("div", "item-top"); top.append(el("strong", null, x.name + (x.handle ? SEP + x.handle : "")), el("span", "meta muted small", fmtTime(x.at))); it.append(top);
      const facts = [x.followers && "فالوور: " + x.followers, x.postsPerWeek && "پست در هفته: " + x.postsPerWeek].filter(Boolean);
      if (facts.length) it.append(el("p", "small muted", facts.join(SEP)));
      [["چه چیزی برایشان جواب داده: ", x.whatWorks], ["پیشنهادها و تخفیف‌ها: ", x.offers], ["درس برای ما: ", x.lesson]].forEach(([k, v]) => { if (v) { const p = el("p", "small"); p.append(el("strong", null, k), document.createTextNode(v)); it.append(p); } });
      l.append(it);
    }
    c.append(l);
    frag.append(c);
    return frag;
  }

  // ---------- report ----------
  function monthName(key) { const [y, m] = key.split("-"); return MONTHS[Number(m) - 1] + " " + fa(y).replace(/٬/g, ""); }
  const monthShare = (m) => m.replies ? fa(Math.round((100 * m.yaraReplies) / m.replies)) + "٪" : "—";
  function drawReport() {
    const frag = document.createDocumentFragment();
    const dms = state.features.results;
    // This month's DM numbers, then every month in the table, then the nightly reports.
    if (dms && state.report.length) {
      const m = state.report[0];
      const head = el("section", "stack"); head.style.gap = "8px";
      head.append(el("h2", null, "این ماه: " + monthName(m.month)));
      const k = el("div", "kpis four");
      for (const [v, l] of [[fa(m.bookings), "رزرو قطعی"], [fa(m.afterHours), "پیام بیرون از ساعت کاری که جواب گرفت"],
        [fa(m.handed), "گفتگوی سپرده‌شده به شما"], [monthShare(m), "پیام‌هایی که یارا جواب داد"]]) {
        const d = el("div", "kpi"); d.append(el("b", null, v), el("span", null, l)); k.append(d);
      }
      head.append(k);
      frag.append(head);
    }
    const c = el("section", "card");
    c.append(el("h2", null, "گزارش ماهانه"));
    if (!state.report.length) { c.append(el("p", "muted small", "اولین گزارش بعد از اولین فعالیت این‌جا می‌آید.")); frag.append(c); return frag; }
    const cols = [...(dms ? [["bookings", "رزرو قطعی"], ["bookingValue", "ارزش رزرو"], ["deposits", "بیعانه دریافتی"], ["afterHours", "جواب بیرون از ساعت کاری"], ["handed", "سپرده به شما"], ["share", "جواب یارا"]] : [["bookings", "رزرو"], ["bookingValue", "ارزش رزرو"]]),
      ["postsDelivered", "پست تحویلی"], ["postsPublished", "پست منتشرشده"], ["mediaReceived", "فایل دریافتی"], ["remindersSent", "یادآوری"], ["winbacksSent", "برگشت مشتری"],
      ["newCustomers", "مشتری جدید"], ["visits", "مراجعه ثبت‌شده"]];
    const tw = el("div", "table-wrap"); const t = el("table");
    const hr = el("tr"); hr.append(el("th", null, "ماه")); cols.forEach(([, l]) => hr.append(el("th", null, l))); t.append(hr);
    for (const m of state.report) {
      const tr = el("tr"); tr.append(el("td", null, monthName(m.month)));
      cols.forEach(([k]) => tr.append(el("td", null, k === "bookingValue" || k === "deposits" ? toman(m[k] || 0) : k === "share" ? monthShare(m) : fa(m[k]))));
      t.append(tr);
    }
    tw.append(stackable(t)); c.append(tw);
    frag.append(c);
    if (dms) {
      const notes = el("section", "card");
      notes.append(el("h2", null, "گزارش‌های روزانه"), el("p", "muted small", "هر شب ساعت ۱۰ خلاصه دایرکت‌های همان روز این‌جا می‌آید."));
      const nl = el("ul", "list");
      for (const n of state.dailyNotes) { const r = el("li", "row"); r.append(el("span", null, n.text), el("span", "meta", fmtTime(n.at))); nl.append(r); }
      notes.append(nl);
      frag.append(notes);
    }
    return frag;
  }

  // ---------- plans ----------
  function contactBox() {
    const box = el("div", "contact");
    if (!state.contact) { box.append(el("span", "muted", "برای فعال‌سازی با تیم یارا تماس بگیرید.")); return box; }
    box.append(el("span", null, "برای فعال‌سازی:"), el("code", null, state.contact), button("کپی", null, () => copy(state.contact)));
    return box;
  }
  // This month's use against the plan's quota; a full quota is shown in red.
  function quotaCard() {
    const q = state.quota, rows = [["dm", "پاسخ خودکار دایرکت"], ["analysis", "تحلیل پیج"], ["rivalReports", "تحلیل رقبا"], ["contentPlans", "برنامه محتوا"], ["reels", "ریلز قبل و بعد"]];
    const box = el("div", "quota");
    box.append(el("h3", null, "مصرف این ماه"));
    for (const [k, label] of rows) {
      const used = q.used[k] || 0, limit = q.limits[k];
      const r = el("div", "quota-row" + (used >= limit ? " full" : ""));
      r.append(el("span", null, label), el("span", null, fa(Math.min(used, limit)) + " از " + fa(limit)));
      box.append(r);
    }
    return box;
  }
  function plansSection() {
    const sec = el("section", "card");
    sec.append(el("h2", null, "پلن‌ها"));
    const box = el("div", "plans"); box.style.marginTop = "10px";
    for (const key of ["A", "B", "C"]) {
      const p = PLAN_INFO[key];
      const c = el("div", "plan" + (key === "B" ? " best" : ""));
      c.append(el("h3", null, p.name + (state.plan === key ? " (پلن فعلی شما)" : "")), el("p", "price", p.price + " تومان ماهانه"));
      const ul = el("ul"); p.items.forEach((t) => ul.append(el("li", null, t))); c.append(ul);
      box.append(c);
    }
    const pay = el("p", "muted small", "برای فعال‌سازی، مبلغ پلن را به کارت ");
    const card = el("bdi", null, "__SITE_CARD__"); card.dir = "ltr";
    const page = el("a", null, "@__SITE_INSTAGRAM__"); page.href = "https://instagram.com/__SITE_INSTAGRAM__"; page.target = "_blank"; page.rel = "noopener"; page.dir = "ltr"; pay.append(card, document.createTextNode(" به نام __SITE_CARD_OWNER__ واریز کنید و فیش را به "), page, document.createTextNode(" بفرستید. "), button("کپی کارت", "btn btn-ghost btn-small", () => copy("__SITE_CARD_NUMBER__"))); pay.style.marginBottom = "12px";
    if (state.quota && (state.status === "active" || state.status === "trial")) sec.append(quotaCard());
    sec.append(pay, box);
    const cb = contactBox(); cb.style.marginTop = "14px"; sec.append(cb);
    return sec;
  }
  function drawPlans() {
    const frag = document.createDocumentFragment();
    const sec = el("section", "card");
    sec.append(el("h2", null, "قابلیت‌ها"), el("p", "muted small", "قابلیت‌های قفل با خرید پلن باز می‌شوند."));
    const grid = el("div", "features"); grid.style.marginTop = "10px";
    for (const t of TABS.filter((x) => x.plan)) {
      const on = isOn(t);
      const c = el("div", "feature" + (on ? "" : " locked"));
      const top = el("div", "feature-top"); top.append(el("h3", null, t.label), el("span", on ? "chip good" : "chip", on ? (state.status === "trial" && state.plan === "trial" ? "فعال در دوره تست" : "فعال") : planLabel(t.plan)));
      if (!on) top.lastChild.prepend(ico("lock", "ico sm"));
      c.append(top, el("p", null, t.desc));
      c.onclick = () => switchTab(t.key); c.style.cursor = "pointer";
      grid.append(c);
    }
    sec.append(grid);
    frag.append(sec, plansSection());
    return frag;
  }

  function drawExpired() {
    const frag = document.createDocumentFragment();
    const lock = el("section", "card lockscreen");
    const icon = el("div", "icon"); icon.append(ico("lock"));
    lock.append(icon, el("h2", null, "دوره تست تمام شد"), el("p", "muted", "پنل قفل شده است. برای ادامه کار، یکی از پلن‌ها را فعال کنید. این نتیجه دوره تست است:"));
    frag.append(lock, kpiCards(state.summary), plansSection());
    return frag;
  }

  const DRAW = { home: drawHome, dms: drawDmsAndComments, handbook: drawHandbook, slots: drawSlots, content: drawContent, analysis: drawAnalysis,
    customers: drawCustomers, competitors: drawCompetitors, report: drawReport, plans: drawPlans };

  function render() {
    drawHeader();
    main.replaceChildren();
    if (state.status === "expired") { main.append(drawExpired()); return; }
    const t = TABS.find((x) => x.key === tab) || TABS[0];
    main.append(isOn(t) ? DRAW[t.key]() : lockedCard(t));
  }

  const PAGE_VERSION = "__PAGE_VERSION__"; // filled in by the server
  async function load(force, headerOnly) {
    try {
      const s = await api("/state");
      // a newer panel was deployed while this page stayed open: reload, unless the owner is in the middle of something
      if (s.pageVersion && PAGE_VERSION !== "__PAGE" + "_VERSION__" && s.pageVersion !== PAGE_VERSION && !dirty) { location.reload(); return; }
      state = s;
      if ((!dirty && !headerOnly) || force) render(); else drawHeader();
    } catch (err) { if (!headerOnly) main.replaceChildren(el("p", "muted", err.message)); }
  }
  load();
  // Live: the server says the moment DMs change, so the red count on the DMs tab updates at once.
  // On tabs that are not reloaded on their own (story, content) only the tabs bar is redrawn.
  if (window.EventSource) {
    const es = new EventSource(base + "/events");
    es.addEventListener("dms", () => load(false, tab === "content" && !(state && state.reelsRunning)));
  }
  setInterval(() => { if (state) drawHeader(); }, 30000); // a message Yara has not answered within 3 minutes starts counting as waiting
  setInterval(() => { if (tab !== "content" && !dirty) load(); }, 60000); // never wipe a reply or voice in progress
  setInterval(() => { if (tab === "dms" && !dirty) load(); }, 20000);
  setInterval(() => { if (state && (state.rivalRunning || state.analysisRunning || state.contentPlanRunning || state.reelsRunning) && !dirty) load(); }, 8000); // a report in progress shows up as soon as it's ready
  setInterval(() => { if (state && state.status === "trial") { $("statusChip").textContent = "تست رایگان" + SEP + remaining(); if (Date.parse(state.trialEndsAt) <= Date.now()) load(true); } }, 30000);
})();
