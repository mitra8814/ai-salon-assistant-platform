// Operator admin app (extracted from admin.html).
(function () {
  "use strict";
  const $ = (id) => document.getElementById(id);
  const TOPICS = ["قیمت", "رزرو", "مراقبت", "سایر"];
  const OUTCOMES = ["رزرو", "پیگیری", "ارجاع به سالن", "از دست رفته", "غیرمشتری"];
  const FORMATS = ["پست", "ریل", "استوری", "کاروسل"];
  const BREAKDOWN = ["نظم انتشار", "کیفیت نمونه‌کار", "دعوت به رزرو", "استوری و تعامل", "پروفایل و هایلایت"];
  const STATUS = { not_started: "شروع نشده", trial: "در حال تست", expired: "تمام شده", active: "پلن فعال" };
  const SECTIONS = [["inbox", "دایرکت‌ها"], ["conv", "گفتگوها و گزارش"], ["content", "محتوا"], ["analysis", "تحلیل پیج"], ["competitors", "رقبا"], ["customers", "مشتری‌ها"], ["ai", "دفترچه برای AI"]];
  const SEP = "  |  ";
  let current = null, section = "inbox", thread = null, inboxTimer = null;

  function el(tag, cls, text) { const n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = String(text); return n; }
  const fa = (n) => Number(n || 0).toLocaleString("fa-IR");
  const dt = new Intl.DateTimeFormat("fa-IR-u-ca-persian", { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "Asia/Tehran" });
  const dd = new Intl.DateTimeFormat("fa-IR-u-ca-persian", { weekday: "short", day: "numeric", month: "short", timeZone: "Asia/Tehran" });
  const fmt = (iso) => (iso ? dt.format(new Date(iso)) : "—");
  const fmtDay = (d) => (d ? dd.format(new Date(d + "T12:00:00Z")) : "—");
  const btn = (text, cls, onclick) => { const b = el("button", "btn " + (cls || ""), text); b.type = "button"; b.onclick = onclick; return b; };
  function field(label, node) { const w = el("div"); const l = el("label", null, label); if (node.id) l.htmlFor = node.id; w.append(l, node); return w; }
  function input(id, type, value, ph) { const i = el("input"); i.type = type || "text"; i.id = id; if (value != null) i.value = value; if (ph) i.placeholder = ph; return i; }
  function select(id, opts, value) { const s = el("select"); s.id = id; opts.forEach((o) => { const op = el("option", null, Array.isArray(o) ? o[1] : o); op.value = Array.isArray(o) ? o[0] : o; op.selected = op.value === value; s.append(op); }); return s; }

  async function api(path, method, body) {
    const r = await fetch("/api/admin" + path, { method: method || "GET", headers: body ? { "Content-Type": "application/json" } : {}, body: body ? JSON.stringify(body) : undefined });
    const t = await r.text();
    let data; try { data = JSON.parse(t); } catch (_) { data = t; }
    if (!r.ok) throw new Error((data && data.error) || "خطا");
    return data;
  }
  async function upload(file, note) {
    const r = await fetch("/api/admin/salons/" + current.id + "/media?note=" + encodeURIComponent(note || ""), { method: "POST", headers: { "Content-Type": file.type || "application/octet-stream", "X-File-Name": encodeURIComponent(file.name) }, body: file });
    const d = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(d.error || "آپلود ناموفق بود");
    return d;
  }

  let invitesOpen = false;
  function invitesCard(items) {
    const d = el("details", "card"); d.open = invitesOpen; d.ontoggle = () => { invitesOpen = d.open; };
    d.append(el("summary", null, "اجازه ورود به سایت (" + fa(items.length) + ")"));
    const name = el("input"); name.placeholder = "نام شخص"; name.setAttribute("aria-label", "نام شخص");
    d.append(name, btn("ساخت لینک ورود", "primary", async () => { try { await api("/site-invites", "POST", { name: name.value }); await loadList(); } catch (err) { window.alert(err.message); } }));
    for (const x of items) {
      const r = el("div", "flex"); r.append(el("span", null, x.name + SEP + fmt(x.at)),
        btn("کپی لینک", "", () => navigator.clipboard.writeText(x.link).catch(() => {})),
        btn("حذف دسترسی", "danger", async () => { if (window.confirm("دسترسی " + x.name + " حذف شود؟")) { await api("/site-invites/" + x.id, "DELETE"); await loadList(); } }));
      d.append(r);
    }
    return d;
  }
  async function loadList() {
    const list = await api("/salons");
    const box = $("salons"); box.replaceChildren();
    for (const s of list) {
      const b = el("button", "btn salon");
      b.setAttribute("aria-current", String(!!current && current.id === s.id));
      b.append(el("strong", null, s.name), el("div", "muted", STATUS[s.status] + SEP + "پلن " + (s.plan === "trial" ? "تست" : s.plan) + SEP + fa(s.summary.bookings) + " رزرو"));
      const flags = [];
      if (s.newMedia) flags.push(fa(s.newMedia) + " فایل تازه");
      if (s.analysisRequested) flags.push("درخواست تحلیل");
      if (s.needsOwner) flags.push(fa(s.needsOwner) + " گفتگو برای صاحب سالن");
      if (flags.length) b.append(el("div", "flag", flags.join(SEP)));
      b.onclick = () => open(s.id);
      box.append(b);
    }
    box.append(invitesCard(await api("/site-invites")));
  }
  async function open(id) { current = await api("/salons/" + id); draw(); loadList(); }
  async function act(path, method, body) { try { current = await api("/salons/" + current.id + path, method || "POST", body || {}); draw(); loadList(); return true; } catch (e) { alertBox(e.message); return false; } }
  function alertBox(t) { const d = $("detail"); const n = el("div", "card", t); n.style.color = "var(--bad)"; d.prepend(n); setTimeout(() => n.remove(), 5000); }
  const mediaUrl = (m) => "/api/admin/salons/" + current.id + "/media/" + m.id;

  function draw() {
    const s = current, d = $("detail"); d.replaceChildren();
    const link = location.origin + "/s/" + s.token;
    const head = el("section", "card stack");
    head.append(el("h2", null, s.name + SEP + STATUS[s.status]));
    const lk = el("div", "flex"); lk.append(el("span", null, "لینک سالن‌دار:"), el("code", null, link), btn("کپی لینک", "", () => navigator.clipboard.writeText(link).catch(() => {})), btn("ساخت لینک تازه", "danger", () => { if (window.confirm("لینک فعلی این سالن فوراً از کار می‌افتد. ادامه می‌دهید؟")) act("/rotate-token"); })); head.append(lk);
    head.append(el("div", "muted", "شروع تست: " + fmt(s.trialStartedAt) + SEP + "پایان: " + fmt(s.trialEndsAt)));
    const ctl = el("div", "flex");
    ctl.append(btn(s.trialStartedAt ? "شروع دوباره تست از الان" : "شروع تست ۱۲ ساعته", "primary", () => act("/start")), btn("تمدید ۲۴ ساعت", "", () => act("/extend", "POST", { hours: 24 })));
    const plan = select("planSel", [["trial", "تست"], ["A", "پلن پایه"], ["B", "پلن پرو"], ["C", "پلن مکس"]], s.plan); plan.style.width = "auto";
    plan.onchange = () => act("/plan", "POST", { plan: plan.value });
    ctl.append(plan);
    head.append(ctl);
    const ig = el("div", "flex");
    if (s.instagram) {
      ig.append(el("span", null, "اینستاگرام: @" + (s.instagram.username || "?") + SEP + "account_id: " + s.instagram.accountId), btn("قطع اتصال", "danger", () => act("/instagram/disconnect")));
    } else {
      ig.append(el("span", "flag", "پیج اینستاگرام وصل نیست."));
      const out = el("code");
      ig.append(btn("ساخت لینک اتصال", "", async () => {
        try { const r = await api("/salons/" + s.id + "/instagram/connect-link", "POST", {}); out.textContent = r.url; } catch (e) { alertBox(e.message); }
      }), out);
    }
    head.append(ig);
    const auto = el("label", "flex"); const ac = el("input"); ac.type = "checkbox"; ac.style.width = "auto"; ac.checked = !!(s.autoReply && s.autoReply.enabled);
    ac.onchange = () => act("/auto-reply", "POST", { enabled: ac.checked });
    auto.append(ac, document.createTextNode("پاسخ خودکار AI"), el("span", s.autoActive ? "muted" : (ac.checked ? "flag" : "muted"),
      s.autoActive ? "فعال است: پیام‌های مناسب خودکار جواب می‌گیرند، بقیه به صاحب سالن می‌رسند." : (ac.checked ? "روشن است ولی کار نمی‌کند: پیج وصل نیست، کلید AI تنظیم نشده، یا پلن دایرکت ندارد." : "خاموش")));
    head.append(auto);
    const on = Object.entries(s.features).filter(([, v]) => v).map(([k]) => k);
    head.append(el("div", "muted", "بخش‌های باز برای سالن: " + (on.join("، ") || "هیچ")));
    const k = el("div", "kpis"); const m = s.summary;
    [["رزرو", fa(m.bookings)], ["ارزش", fa(m.bookingValue) + " تومان"], ["پیام‌هایی که یارا جواب داد", m.replies ? fa(Math.round((100 * m.yaraReplies) / m.replies)) + "٪" : "—"], ["گفتگو", fa(m.conversations)], ["بیرون از ساعت کاری", fa(m.afterHours)], ["پیگیری", fa(m.followUps)], ["ارجاع", fa(m.escalations)]]
      .forEach(([a, b]) => k.append(el("span", null, a + ": " + b)));
    head.append(k);
    const tabs = el("div", "tabs");
    SECTIONS.forEach(([key, label]) => { const b = btn(label, "", () => { section = key; draw(); }); b.setAttribute("aria-selected", String(section === key)); tabs.append(b); });
    head.append(tabs);
    d.append(head);
    clearInterval(inboxTimer);
    if (section === "inbox") inboxTimer = setInterval(async () => {
      if (document.activeElement && document.activeElement.tagName === "TEXTAREA" && document.activeElement.value) return;
      try { const fresh = await api("/salons/" + current.id); if (fresh.inbox.length !== current.inbox.length) { current = fresh; draw(); } } catch (_) {}
    }, 15000);
    ({ inbox: drawInbox, conv: drawConv, content: drawContent, analysis: drawAnalysis, competitors: drawCompetitors, customers: drawCustomers, ai: drawAi }[section])(d);
  }

  // ---------- direct messages and comments ----------
  function threadsOf(s) {
    const map = {};
    for (const m of s.inbox) {
      if (m.kind !== "dm" || !m.peer) continue;
      (map[m.peer] = map[m.peer] || []).push(m);
    }
    return Object.entries(map).map(([peer, msgs]) => {
      msgs.sort((a, b) => Date.parse(a.at) - Date.parse(b.at));
      const last = msgs[msgs.length - 1];
      const owner = msgs.find((m) => m.needsOwner && !m.needsOwner.resolvedAt);
      return { peer, msgs, last, waiting: last.dir === "in", owner: owner ? owner.needsOwner : null };
    }).sort((a, b) => Date.parse(b.last.at) - Date.parse(a.last.at));
  }
  function who(s, peer) {
    const c = (s.contacts || {})[peer];
    // ⁦…⁩ keeps "@handle" left-to-right inside Persian text, so the @ stays in front.
    if (c && c.username) return "⁦@" + c.username + "⁩" + (c.name ? " (" + c.name + ")" : "");
    if (c && c.name) return c.name;
    return "مشتری " + String(peer).slice(-6);
  }
  function transcript(t) {
    return t.msgs.map((m) => (m.dir === "in" ? "مشتری: " : "ما: ") + (m.text || (m.attachments || []).map((a) => "[" + a.type + "]").join(" "))).join("\n");
  }
  function firstReplyMinutes(t) {
    const firstIn = t.msgs.find((m) => m.dir === "in");
    if (!firstIn) return null;
    const firstOut = t.msgs.find((m) => m.dir === "out" && Date.parse(m.at) >= Date.parse(firstIn.at));
    return firstOut ? Math.round((Date.parse(firstOut.at) - Date.parse(firstIn.at)) / 60000) : null;
  }

  function drawInbox(d) {
    const s = current;
    if (!s.instagram) {
      d.append(el("div", "card muted", "اول پیج اینستاگرام این سالن را وصل کنید (لینک اتصال در بالای صفحه). بعد از اتصال، دایرکت‌ها و کامنت‌ها این‌جا می‌آیند."));
    }
    const threads = threadsOf(s);
    const box = el("section", "card inbox");
    const list = el("div", "threads");
    if (threads.some((t) => !(s.contacts && s.contacts[t.peer] && s.contacts[t.peer].username))) {
      list.append(btn("گرفتن آیدی مشتری‌ها", "", async () => {
        try { const r = await api("/salons/" + s.id + "/contacts/refresh", "POST", {}); alertBox("درخواست آیدی برای " + fa(r.asked) + " مشتری فرستاده شد؛ چند ثانیه بعد صفحه را تازه کنید."); } catch (e) { alertBox(e.message); }
      }));
    }
    if (!threads.length) list.append(el("p", "muted", "هنوز پیامی نرسیده."));
    for (const t of threads) {
      const b = el("button", "btn thread");
      b.setAttribute("aria-current", String(thread === t.peer));
      b.append(el("strong", null, who(s, t.peer)), el("div", "muted", (t.last.text || "پیوست").slice(0, 40)),
        el("div", t.waiting || t.owner ? "flag" : "muted", fmt(t.last.at) + (t.owner ? SEP + "با صاحب سالن: " + t.owner.reason : t.waiting ? SEP + "منتظر جواب" : "")));
      b.onclick = () => { thread = t.peer; draw(); };
      list.append(b);
    }
    const pane = el("div", "stack");
    const t = threads.find((x) => x.peer === thread) || null;
    if (!t) pane.append(el("p", "muted", "یک گفتگو را انتخاب کنید."));
    else {
      const msgs = el("div", "msgs");
      for (const m of t.msgs) {
        const b = el("div", "msg " + m.dir);
        b.append(document.createTextNode(m.text || ""));
        (m.attachments || []).forEach((a) => { if (a.type === "audio" && (a.local || a.url)) { const au = el("audio"); au.controls = true; au.preload = "none"; au.src = a.local ? "/v/" + a.local : a.url; b.append(au); } else if (a.url) { const l = el("a", null, " [" + a.type + "] "); l.href = a.url; l.target = "_blank"; l.rel = "noopener"; b.append(l); } else b.append(document.createTextNode(" [" + a.type + "] ")); });
        b.append(el("small", null, fmt(m.at) + (m.auto ? SEP + "پاسخ خودکار AI" : "") + (m.by === "owner" ? SEP + "صاحب سالن" : "") + (m.pending ? SEP + "در حال ارسال" : "") + (m.failed ? SEP + "ارسال نشد: " + (m.error || "") : "")
          + (m.needsOwner ? SEP + (m.needsOwner.resolvedAt ? "حل شد" : "به صاحب سالن سپرده شد: " + m.needsOwner.reason + (m.needsOwner.note ? " (" + m.needsOwner.note + ")" : "")) : "")));
        msgs.append(b);
      }
      // Instagram accepts a reply only within 24h of the customer's last message.
      const lastIn = t.msgs.filter((m) => m.dir === "in").reduce((x, m) => Math.max(x, Date.parse(m.at) || 0), 0);
      const left = lastIn + (s.dmWindowHours || 24) * 3600000 - Date.now();
      const windowNote = el("p", left < 6 * 3600000 ? "warn" : "muted", left <= 0 ? "مهلت ۲۴ ساعته تمام شده؛ ارسال از این‌جا ممکن نیست (فقط از اپ اینستاگرام)."
        : "مهلت جواب: " + (left >= 3600000 ? fa(Math.floor(left / 3600000)) + " ساعت" : fa(Math.max(1, Math.floor(left / 60000))) + " دقیقه") + " دیگر");
      const ta = el("textarea"); ta.id = "replyText"; ta.placeholder = "جواب (پیش‌نویس AI را این‌جا بچسبانید و بخوانید)";
      const sendB = btn("ارسال به مشتری", "primary", async () => {
        if (!ta.value.trim()) return;
        sendB.disabled = true;
        const okSent = await act("/inbox/send", "POST", { peer: t.peer, text: ta.value });
        if (!okSent) sendB.disabled = false;
      });
      const aiNote = el("p", "muted");
      const aiB = btn("پیش‌نویس AI", "", async () => {
        aiB.disabled = true; aiNote.className = "muted"; aiNote.textContent = "در حال نوشتن پیش‌نویس…";
        try {
          const r = await api("/salons/" + s.id + "/inbox/draft", "POST", { peer: t.peer });
          ta.value = r.reply;
          const parts = ["تصمیم AI: " + (r.decision === "send" ? "قابل ارسال" : (r.decision === "partial" ? "جواب بخش معلوم + سپردن بقیه به صاحب سالن" : "به صاحب سالن") + (r.reason ? " (" + r.reason + ")" : "")), "وضعیت: " + (r.status || "—")];
          if (r.decision !== "send") aiNote.className = "flag";
          if (r.groupNote) parts.push("برای صاحب سالن: " + r.groupNote);
          parts.push("مدل: " + r.model + SEP + fa(r.usage.input) + " + " + fa(r.usage.output) + " توکن");
          aiNote.textContent = parts.join(SEP);
          if (r.groupNote) aiNote.className = "flag";
          topic.value = r.topic; if (r.service) svc.value = r.service; if (r.value) val.value = r.value;
          if (r.status === "رزرو قطعی") outcome.value = "رزرو"; else if (r.status === "نیاز به صاحب سالن") outcome.value = "ارجاع به سالن"; else if (r.status === "غیرمشتری") outcome.value = "غیرمشتری";
          ta.focus();
        } catch (e) { aiNote.className = "flag"; aiNote.textContent = e.message; }
        aiB.disabled = false;
      });
      const copyB = btn("کپی برای AI", "", async () => {
        const hb = await fetch("/api/admin/salons/" + s.id + "/handbook.txt").then((r) => r.text());
        const text = "ساعت دریافت: " + fmt(t.last.at) + "\nگفتگو تا اینجا (قدیمی به جدید):\n" + transcript(t) + "\n\n----- دفترچه و ساعت‌های خالی -----\n" + hb;
        navigator.clipboard.writeText(text).catch(() => {});
      });
      const frm = firstReplyMinutes(t);
      const lg = el("div", "grid");
      const topic = select("lg_topic", TOPICS), outcome = select("lg_out", OUTCOMES), svc = input("lg_svc"), val = input("lg_val", "number");
      lg.append(field("موضوع", topic), field("نتیجه", outcome), field("خدمت", svc), field("ارزش (تومان)", val));
      const firstIn = t.msgs.find((m) => m.dir === "in");
      lg.append(btn("ثبت در نتایج سالن", "", () => act("/conversations", "POST", { at: firstIn ? firstIn.at : t.last.at, firstReplyMin: frm == null ? "" : frm, topic: topic.value, outcome: outcome.value, service: svc.value, value: val.value })));
      pane.append(msgs, windowNote, ta, el("div", "flex"), aiNote, el("h3", null, "ثبت نتیجه این گفتگو" + (frm != null ? SEP + "اولین جواب: " + fa(frm) + " دقیقه" : "")), lg);
      pane.children[2].append(aiB, sendB, copyB);
      if (t.owner) pane.children[2].append(btn("حل شد، AI دوباره جواب بدهد", "", () => act("/inbox/resolve", "POST", { peer: t.peer })));
      pane.children[2].append(el("span", "muted", "پیش‌نویس را بخوانید و بعد بفرستید. فقط به کسی که خودش پیام داده جواب بدهید."));
      if (aiNote && !aiNote.textContent && t.owner) { aiNote.className = "flag"; aiNote.textContent = "این گفتگو به صاحب سالن سپرده شده: " + t.owner.reason + (t.owner.note ? SEP + t.owner.note : ""); }
    }
    box.append(list, pane);
    d.append(box);

    const comments = s.inbox.filter((m) => m.kind === "comment" || m.kind === "mention").sort((a, b) => Date.parse(b.at) - Date.parse(a.at)).slice(0, 30);
    const cs = el("section", "card");
    cs.append(el("h2", null, "کامنت‌ها و منشن‌ها"));
    if (!comments.length) cs.append(el("p", "muted", "هنوز کامنتی نرسیده."));
    for (const c of comments) {
      const it = el("div", "row");
      const replied = s.inbox.some((m) => m.replyTo === c.id);
      it.append(el("span", null, (c.peerName ? "⁦@" + c.peerName + "⁩: " : "") + (c.text || c.raw || "")), el("span", replied ? "muted" : "flag", fmt(c.at) + (replied ? SEP + "جواب داده شد" : "")));
      if (c.kind === "comment") {
        const ri = input("", "text", "", "جواب"); ri.style.flex = "1 1 200px"; ri.setAttribute("aria-label", "جواب کامنت");
        it.append(ri, btn("جواب عمومی", "", () => act("/inbox/reply-comment", "POST", { commentId: c.id, text: ri.value, private: false })),
          btn("جواب در دایرکت", "", () => act("/inbox/reply-comment", "POST", { commentId: c.id, text: ri.value, private: true })));
      }
      cs.append(it);
    }
    cs.append(el("p", "muted", "جواب در دایرکت فقط تا ۷ روز بعد از کامنت و فقط برای شروع اولین گفتگو ممکن است."));
    if (s.actionLog.length) {
      const failed = s.actionLog.filter((a) => !a.success).slice(-5);
      if (failed.length) cs.append(el("p", "flag", "خطاهای اخیر ارسال: " + failed.map((a) => a.type + " " + (a.error || "")).join(SEP)));
    }
    d.append(cs);
  }

  async function drawBoxStatus() {
    const d = $("detail"); d.replaceChildren();
    const c = el("section", "card stack");
    c.append(el("h2", null, "وضعیت اتصال BoxAPI"), el("p", "muted", "در حال بررسی…"));
    d.append(c);
    let r;
    try { r = await api("/boxapi"); } catch (e) { c.lastChild.textContent = e.message; return; }
    c.replaceChildren(el("h2", null, "وضعیت اتصال BoxAPI"));
    const rows = [
      ["کلید API در .env", r.configured ? "تنظیم شده" : "تنظیم نشده"],
      ["Webhook Secret در .env", r.secretConfigured ? "تنظیم شده" : "تنظیم نشده"],
      ["آدرس وب‌هوک (در پنل BoxAPI بگذارید)", r.webhookUrl || "PUBLIC_URL در .env تنظیم نشده"],
      ["Redirect URL (در پنل BoxAPI بگذارید)", r.redirectUrl || "PUBLIC_URL در .env تنظیم نشده"],
    ];
    rows.push(["کلید AI در .env", r.aiConfigured ? "تنظیم شده" + SEP + "دایرکت: " + r.dmModel + SEP + "تحلیل پیج، رقبا و برنامه هفتگی: " + r.reportModel : "تنظیم نشده"]);
    if (r.configured) rows.push(["پاسخ BoxAPI", r.error ? "خطا: " + r.error : "وصل است" + (r.base ? SEP + r.base : "")], ["دامنه ثبت‌شده در BoxAPI", r.domain || "—"], ["Redirect ثبت‌شده در BoxAPI", r.loginRedirectUrl || "—"], ["لینک ورود اینستاگرام", r.hasLoginLink ? "آماده" : "—"], ["سقف پیج پلن", r.plan ? String(r.plan.account_limit) : "—"]);
    for (const [k, v] of rows) { const row = el("div", "row"); row.append(el("strong", null, k), el("code", null, v)); c.append(row); }
    if (r.accounts && r.accounts.length) {
      c.append(el("h3", null, "پیج‌های وصل در BoxAPI"));
      r.accounts.forEach((a) => { const row = el("div", "row"); row.append(el("span", null, "@" + (a.username || "?") + SEP + a.id), el("span", "muted", "انقضا: " + fmt(a.expiresAt))); if (current) row.append(btn("وصل به " + current.name, "", () => act("/instagram/link", "POST", { accountId: a.id, username: a.username }))); c.append(row); });
    }
    if (r.unmatched.length) {
      c.append(el("h3", null, "رویدادهای بدون سالن"));
      r.unmatched.forEach((u) => { const row = el("div", "row"); row.append(el("span", null, u.type + SEP + (u.username ? "@" + u.username + SEP : "") + (u.accountId || "—")), el("span", "muted", fmt(u.at))); c.append(row); });
    }
  }
  $("boxStatus").onclick = drawBoxStatus;
  async function drawDashboard() {
    current = null;
    const d = $("detail"); d.replaceChildren(el("div", "card muted", "در حال بررسی…"));
    let r;
    try { r = await api("/dashboard"); } catch (err) { d.replaceChildren(el("div", "card flag", err.message)); return; }
    const c = el("section", "card stack");
    c.append(el("h2", null, "نیاز به اقدام"));
    if (!r.urgent.length) c.append(el("p", "muted", "مورد فوری وجود ندارد."));
    for (const u of r.urgent) {
      const row = el("div", "row");
      row.append(el("span", u.level === "bad" ? "flag" : null, u.salon + SEP + u.text + (u.at ? SEP + fmt(u.at) : "")));
      if (u.salonId) row.append(btn("باز کردن", "", () => open(u.salonId)));
      c.append(row);
    }
    const h = el("section", "card stack");
    h.append(el("h2", null, "سلامت سرویس‌ها"), el("p", "muted", "آخرین بررسی: " + fmt(r.at)));
    const marks = { ok: "✓ سالم", warn: "! بررسی شود", bad: "✕ مشکل" };
    for (const x of r.health) {
      const row = el("div", "row");
      row.append(el("span", null, x.label + SEP + x.note + (x.at ? SEP + fmt(x.at) : "")), el("span", x.state === "ok" ? "muted" : "flag", marks[x.state]));
      h.append(row);
    }
    d.replaceChildren(c, h);
    loadList();
  }
  $("dashBtn").onclick = drawDashboard;

  function drawConv(d) {
    const s = current;
    const log = el("section", "card");
    log.append(el("h2", null, "ثبت گفتگو"));
    const f = el("form", "grid");
    const now = new Date(); now.setMinutes(now.getMinutes() - now.getTimezoneOffset());
    const at = input("c_at", "datetime-local", now.toISOString().slice(0, 16)), rep = input("c_rep", "number"), svc = input("c_svc"), val = input("c_val", "number"), note = input("c_note", "text", "", "بدون نام و شماره");
    const topic = select("c_topic", TOPICS), outcome = select("c_out", OUTCOMES);
    f.append(field("زمان پیام", at), field("زمان اولین جواب (دقیقه)", rep), field("موضوع", topic), field("نتیجه", outcome), field("خدمت", svc), field("ارزش (تومان)", val), field("یادداشت", note));
    const add = el("button", "btn primary", "ثبت"); f.append(add);
    f.onsubmit = (e) => { e.preventDefault(); act("/conversations", "POST", { at: new Date(at.value).toISOString(), firstReplyMin: rep.value, topic: topic.value, outcome: outcome.value, service: svc.value, value: val.value, note: note.value }); };
    log.append(f);
    const cl = el("div", "list");
    [...s.conversations].sort((a, b) => Date.parse(b.at) - Date.parse(a.at)).forEach((c) => {
      const r = el("div", "row");
      r.append(el("span", null, c.outcome + SEP + c.topic + (c.service ? SEP + c.service : "") + (c.note ? SEP + c.note : "")),
        el("span", "muted", fmt(c.at) + (c.firstReplyMin != null ? SEP + fa(c.firstReplyMin) + " دقیقه" : "") + (c.value ? SEP + fa(c.value) + " تومان" : "")), btn("حذف", "danger", () => act("/conversations/" + c.id, "DELETE")));
      cl.append(r);
    });
    log.append(cl);
    const nt = el("section", "card");
    nt.append(el("h2", null, "گزارش روزانه برای سالن‌دار"), el("p", "muted", "هر شب ساعت ۱۰ خودکار از دایرکت‌های همان روز ساخته می‌شود. این‌جا می‌توانید یادداشت دستی هم اضافه کنید."));
    const nf = el("form", "flex"); const ni = input("n_text", "text", "", "امروز ۱۲ گفتگو، ۳ رزرو، ۲ نفر در انتظار پیگیری"); ni.style.flex = "1 1 260px";
    nf.append(ni, el("button", "btn primary", "انتشار")); nf.onsubmit = (e) => { e.preventDefault(); act("/notes", "POST", { text: ni.value }); };
    nt.append(nf);
    const nl = el("div", "list");
    [...s.dailyNotes].reverse().forEach((n) => { const r = el("div", "row"); r.append(el("span", null, n.text), el("span", "muted", fmt(n.at)), btn("حذف", "danger", () => act("/notes/" + n.id, "DELETE"))); nl.append(r); });
    nt.append(nl);
    const rp = el("section", "card"); rp.append(el("h2", null, "گزارش ماهانه"));
    const tw = el("div", "table-wrap"); const t = el("table");
    const cols = [["month", "ماه"], ["conversations", "گفتگو"], ["bookings", "رزرو"], ["bookingValue", "ارزش"], ["postsDelivered", "پست"], ["postsPublished", "منتشر"], ["mediaReceived", "فایل"], ["remindersSent", "یادآوری"], ["winbacksSent", "برگشت"], ["newCustomers", "مشتری"]];
    const hr = el("tr"); cols.forEach(([, l]) => hr.append(el("th", null, l))); t.append(hr);
    s.report.forEach((mrow) => { const tr = el("tr"); cols.forEach(([k2]) => tr.append(el("td", null, k2 === "month" ? mrow[k2] : fa(mrow[k2])))); t.append(tr); });
    tw.append(t); rp.append(tw);
    d.append(log, nt, rp);
  }

  function drawContent(d) {
    const s = current;
    // inbox
    const inbox = el("section", "card");
    inbox.append(el("h2", null, "فایل‌های رسیده از سالن"));
    const fromSalon = s.media.filter((m) => m.by === "salon").sort((a, b) => Date.parse(b.at) - Date.parse(a.at));
    if (!fromSalon.length) inbox.append(el("p", "muted", "هنوز فایلی نرسیده."));
    const il = el("div", "list");
    fromSalon.forEach((m) => {
      const r = el("div", "row");
      r.append(el("span", null, m.name + (m.note ? SEP + m.note : "")), el("span", "muted", fmt(m.at) + SEP + Math.round(m.size / 1048576 * 10) / 10 + " MB"));
      if (m.removed) r.append(el("span", "muted", "پاک شده"));
      else { const a = el("a", "btn", "دانلود"); a.href = mediaUrl(m); r.append(a); }
      il.append(r);
    });
    inbox.append(il);
    // new post
    const np = el("section", "card stack");
    np.append(el("h2", null, "پست آماده جدید"));
    const g = el("div", "grid");
    const title = input("p_title", "text", "", "مثلاً بالیاژ عسلی"), format = select("p_format", FORMATS), sched = input("p_date", "date");
    const files = el("input"); files.type = "file"; files.multiple = true; files.accept = "image/*,video/*"; files.id = "p_files";
    g.append(field("عنوان", title), field("نوع", format), field("تاریخ انتشار پیشنهادی", sched), field("فایل‌های آماده", files));
    const cap = el("textarea"); cap.id = "p_cap"; cap.style.minHeight = "120px";
    const stat = el("p", "muted");
    const send = btn("ارسال به پنل سالن", "primary", async () => {
      send.disabled = true;
      try {
        const ids = [];
        for (const f of files.files) { stat.textContent = "آپلود " + f.name + "…"; ids.push((await upload(f, title.value)).id); }
        stat.textContent = "";
        await act("/posts", "POST", { title: title.value, format: format.value, scheduledFor: sched.value, caption: cap.value, fileIds: ids });
      } catch (e) { alertBox(e.message); stat.textContent = ""; }
      send.disabled = false;
    });
    np.append(g, field("کپشن", cap), send, stat);
    const pl = el("div", "list");
    [...s.posts].sort((a, b) => Date.parse(b.at) - Date.parse(a.at)).forEach((p) => {
      const r = el("div", "row");
      r.append(el("span", null, p.format + SEP + (p.title || "پست") + SEP + fa(p.fileIds.length) + " فایل"), el("span", "muted", (p.publishedAt ? "منتشر شد " + fmt(p.publishedAt) : "منتشر نشده") + (p.scheduledFor ? SEP + "برای " + fmtDay(p.scheduledFor) : "")), btn("حذف", "danger", () => act("/posts/" + p.id, "DELETE")));
      pl.append(r);
    });
    np.append(pl);
    // content plan
    const cp = el("section", "card stack");
    cp.append(el("h2", null, "برنامه محتوای هفته"), el("p", "muted", "هر جمعه عصر AI برنامه ۷ روز بعد را می‌سازد و مستقیم برای سالن منتشر می‌شود (روزهای عزاداری خودکار حذف می‌شوند). این‌جا می‌شود ویرایش کرد؛ کل برنامه با هر ذخیره جایگزین می‌شود."));
    const pm = s.contentPlanMeta;
    if (pm) cp.append(el("p", "muted", "آخرین برنامه خودکار: " + fmt(pm.at) + SEP + fmtDay(pm.from) + " تا " + fmtDay(pm.to) + (pm.dropped ? SEP + fa(pm.dropped) + " آیتم به‌خاطر روز عزاداری حذف شد" : "") + (pm.focus ? SEP + "تمرکز: " + pm.focus : "")));
    if (s.contentPlanError) cp.append(el("p", "flag", "خطای آخرین ساخت برنامه: " + s.contentPlanError));
    if (s.contentPlanRunning) cp.append(el("p", "muted", "برنامه در حال ساخت است."), btn("به‌روزرسانی وضعیت", "", async () => { try { current = await api("/salons/" + current.id); draw(); } catch (e) { alertBox(e.message); } }));
    else cp.append(btn("ساخت برنامه ۷ روز بعد با AI الان", "", () => act("/content-plan-auto", "POST", {})));
    const rows = el("div", "stack");
    const addRow = (it = {}) => {
      const r = el("div", "planrow"); if (it.id) r.dataset.id = it.id;
      const day = el("input"); day.type = "date"; day.value = it.day || ""; day.dataset.f = "day"; day.setAttribute("aria-label", "روز");
      const fm = select("", FORMATS, it.format || "پست"); fm.dataset.f = "format"; fm.setAttribute("aria-label", "نوع");
      const idea = el("input"); idea.type = "text"; idea.placeholder = "ایده"; idea.value = it.idea || ""; idea.dataset.f = "idea";
      const c2 = el("textarea"); c2.placeholder = "کپشن"; c2.value = it.caption || ""; c2.dataset.f = "caption";
      const shot = el("input"); shot.type = "text"; shot.placeholder = "راهنمای فیلم‌برداری"; shot.value = it.shot || ""; shot.dataset.f = "shot"; shot.className = "wide";
      const cta = el("input"); cta.type = "text"; cta.placeholder = "دعوت به اقدام"; cta.value = it.cta || ""; cta.dataset.f = "cta"; cta.className = "wide";
      const del = btn("حذف", "danger", () => r.remove()); del.className += " wide";
      r.append(day, fm, idea, c2, shot, cta, del); rows.append(r);
    };
    (s.contentPlan.length ? s.contentPlan : [{}]).forEach(addRow);
    cp.append(rows, el("div", "flex"));
    cp.lastChild.append(btn("افزودن روز", "", () => addRow()), btn("ذخیره برنامه", "primary", () => {
      const items = [...rows.children].map((r) => { const o = { id: r.dataset.id }; r.querySelectorAll("[data-f]").forEach((i) => { o[i.dataset.f] = i.value; }); return o; });
      act("/content-plan", "POST", { items });
    }));
    // tips
    const tp = el("section", "card");
    tp.append(el("h2", null, "راهنمای فیلم‌برداری روزانه"));
    const tf = el("form", "flex"); const ti = input("t_text", "text", "", "امروز از رنگ مشتری ساعت ۱۴ سه کلیپ کوتاه بگیرید: قبل، حین کار، نتیجه کنار پنجره"); ti.style.flex = "1 1 300px";
    tf.append(ti, el("button", "btn primary", "انتشار")); tf.onsubmit = (e) => { e.preventDefault(); act("/tips", "POST", { text: ti.value }); };
    tp.append(tf);
    const tl = el("div", "list");
    [...s.tips].reverse().slice(0, 10).forEach((t) => { const r = el("div", "row"); r.append(el("span", null, t.text), el("span", "muted", fmt(t.at)), btn("حذف", "danger", () => act("/tips/" + t.id, "DELETE"))); tl.append(r); });
    tp.append(tl);
    d.append(inbox, np, cp, tp);
  }

  function drawAnalysis(d) {
    const s = current, a = s.analysis || {};
    const c = el("section", "card stack");
    c.append(el("h2", null, "تحلیل پیج"));
    if (s.analysisRequestedAt) c.append(el("p", "flag", "سالن‌دار در " + fmt(s.analysisRequestedAt) + " تحلیل جدید خواسته."));
    if (a.at) c.append(el("p", "muted", "آخرین تحلیل: " + fmt(a.at) + (a.source === "auto" ? " (خودکار، از " + a.posts + " پست)" : " (دستی)")));
    if (s.instagram) {
      const pf = s.pageFetch;
      c.append(el("p", "muted", s.analysisRunning ? "تحلیل خودکار در حال ساخت است (" + fmt(pf.requestedAt) + ")." :
        "تحلیل پست‌ها و فالوور پیج را از اینستاگرام می‌خواند و با AI تحلیل می‌سازد؛ سالن‌دار هفته‌ای یک بار خودش می‌گیرد."));
      if (s.analysisError) c.append(el("p", "flag", "خطای آخرین تحلیل خودکار: " + s.analysisError));
      if (!s.analysisRunning) c.append(btn("ساخت خودکار تحلیل از پیج", "primary", () => act("/analysis-auto", "POST", {})));
      else c.append(btn("به‌روزرسانی وضعیت", "", async () => { try { current = await api("/salons/" + current.id); draw(); } catch (e) { alertBox(e.message); } }));
    }
    const score = input("a_score", "number", a.score);
    c.append(field("امتیاز کل از ۱۰۰", score));
    const br = el("div", "stack");
    BREAKDOWN.forEach((label, i) => {
      const prev = (a.breakdown || [])[i] || {};
      const r = el("div", "grid");
      const l = input("", "text", prev.label || label); l.dataset.f = "label"; l.setAttribute("aria-label", "محور");
      const sc = input("", "number", prev.score); sc.dataset.f = "score"; sc.placeholder = "از ۲۰"; sc.setAttribute("aria-label", "امتیاز از ۲۰");
      const nt = input("", "text", prev.note || ""); nt.dataset.f = "note"; nt.placeholder = "یک جمله دلیل"; nt.setAttribute("aria-label", "دلیل");
      r.append(l, sc, nt); br.append(r);
    });
    c.append(el("h3", null, "پنج محور (هر کدام از ۲۰)"), br);
    const ta = (id, label, val) => { const t = el("textarea"); t.id = id; t.value = val || ""; c.append(field(label, t)); return t; };
    const summary = ta("a_sum", "جمع‌بندی", a.summary);
    const works = ta("a_works", "چه چیزی جواب داده (هر خط یکی)", (a.works || []).join("\n"));
    const fixes = ta("a_fixes", "چه چیزی باید درست شود (هر خط یکی)", (a.fixes || []).join("\n"));
    const recs = ta("a_recs", "پیشنهادهای ماه بعد (هر خط یکی)", (a.recommendations || []).join("\n"));
    c.append(btn("انتشار تحلیل در پنل سالن", "primary", () => {
      const breakdown = [...br.children].map((r) => ({ label: r.querySelector('[data-f="label"]').value, score: r.querySelector('[data-f="score"]').value, note: r.querySelector('[data-f="note"]').value }));
      act("/analysis", "POST", { score: score.value, breakdown, summary: summary.value, works: works.value, fixes: fixes.value, recommendations: recs.value });
    }));
    d.append(c);
  }

  function drawCompetitors(d) {
    const s = current;
    const a = el("section", "card stack");
    a.append(el("h2", null, "گزارش خودکار رقبا"));
    if (!s.rivalReady) a.append(el("p", "flag", "BOXAPI_DATA_API_KEY در .env سرور تنظیم نشده؛ گزارش خودکار ساخته نمی‌شود."));
    a.append(el("p", "muted", "رقبا: " + (s.rivals.length ? s.rivals.map((r) => "@" + r.handle + (r.by === "salon" ? "" : " (ادمین)")).join("، ") : "هنوز اضافه نشده") +
      SEP + "درخواست‌های Data API تا الان: " + fa((s.dataUsage || {}).calls || 0) + SEP + "هزینه AI این سالن تا الان (همه بخش‌ها): " + s.aiCostUsd + " دلار"));
    const rl = el("div", "list");
    s.rivals.forEach((r) => { const row = el("div", "row"); row.append(el("span", null, "@" + r.handle), btn("حذف", "danger", () => act("/rivals/" + encodeURIComponent(r.handle), "DELETE"))); rl.append(row); });
    a.append(rl);
    if (s.rivals.length < s.maxRivals) {
      const h = input("rv_handle", "text", "", "@salon.example");
      a.append(field("افزودن رقیب", h), btn("افزودن", "", () => act("/rivals", "POST", { handle: h.value })));
    }
    if (s.rivalRunning) a.append(el("p", "muted", "گزارش در حال ساخت است."), btn("به‌روزرسانی وضعیت", "", async () => { try { current = await api("/salons/" + current.id); draw(); } catch (e) { alertBox(e.message); } }));
    else if (s.rivals.length) a.append(btn("ساخت گزارش رقبا الان", "primary", () => act("/rival-report", "POST", {})));
    if (s.rivalError) a.append(el("p", "flag", "خطای آخرین گزارش: " + s.rivalError));
    const rep = s.rivalReport;
    if (rep) {
      a.append(el("p", "muted", "آخرین گزارش: " + fmt(rep.at)), el("p", null, rep.summary || ""));
      rep.rivals.forEach((r) => a.append(el("p", "muted", "@" + r.handle + SEP + (r.error || ("فالوور " + fa(r.followers) + SEP + "پست ۳۰ روز " + fa(r.posts30) + SEP + "لایک " + fa(r.avgLikes))))));
    }
    d.append(a);
    const c = el("section", "card stack");
    c.append(el("h2", null, "یادداشت دستی درباره رقیب"));
    const g = el("div", "grid");
    const name = input("k_name"), handle = input("k_handle", "text", "", "@"), fol = input("k_fol"), ppw = input("k_ppw");
    g.append(field("نام سالن رقیب", name), field("پیج", handle), field("فالوور", fol), field("پست در هفته", ppw));
    const ww = el("textarea"); ww.id = "k_ww"; const of = el("textarea"); of.id = "k_of"; const le = el("textarea"); le.id = "k_le";
    c.append(g, field("چه چیزی برایشان جواب داده", ww), field("پیشنهادها و تخفیف‌ها", of), field("درس برای این سالن", le));
    c.append(btn("افزودن", "primary", () => act("/competitors", "POST", { name: name.value, handle: handle.value, followers: fol.value, postsPerWeek: ppw.value, whatWorks: ww.value, offers: of.value, lesson: le.value })));
    const l = el("div", "list");
    [...s.competitors].reverse().forEach((x) => { const r = el("div", "row"); r.append(el("span", null, x.name + (x.handle ? SEP + x.handle : "")), el("span", "muted", fmt(x.at)), btn("حذف", "danger", () => act("/competitors/" + x.id, "DELETE"))); l.append(r); });
    c.append(l);
    d.append(c);
  }

  function drawCustomers(d) {
    const s = current;
    const c = el("section", "card");
    c.append(el("h2", null, "مشتری‌ها و یادآوری‌ها"), el("p", "muted", fa(s.customers.length) + " مشتری" + SEP + fa(s.visits.length) + " مراجعه" + SEP + fa(s.remindersSent.length) + " پیام فرستاده‌شده"));
    c.append(el("h3", null, "یادآوری‌های موعدرسیده (" + fa(s.reminders.due.length) + ")"));
    const l = el("div", "list");
    s.reminders.due.forEach((r) => { const row = el("div", "row"); row.append(el("span", null, r.name + SEP + r.service), el("span", "muted", "موعد " + fmtDay(r.dueDate))); l.append(row); });
    c.append(l, el("h3", null, "برگرداندن مشتری قدیمی (" + fa(s.reminders.winback.length) + ")"));
    const w = el("div", "list");
    s.reminders.winback.forEach((r) => { const row = el("div", "row"); row.append(el("span", null, r.name), el("span", "muted", "آخرین مراجعه " + fmtDay(r.lastVisit))); w.append(row); });
    c.append(w, el("p", "muted", "سالن‌دار این پیام‌ها را از پنل خودش با گوشی خودش می‌فرستد."));
    d.append(c);
  }

  function drawAi(d) {
    const hb = el("section", "card");
    hb.append(el("h2", null, "دفترچه و ساعت‌های خالی (برای دستور AI)"));
    const pre = el("pre", null, "در حال بارگذاری…");
    const copy = btn("کپی برای AI", "", () => navigator.clipboard.writeText(pre.textContent).catch(() => {}));
    hb.append(copy, pre);
    d.append(hb);
    fetch("/api/admin/salons/" + current.id + "/handbook.txt").then((r) => r.text()).then((t) => { pre.textContent = t; });
  }

  $("newSalon").onsubmit = async (e) => {
    e.preventDefault();
    const name = $("newName").value.trim(); if (!name) return;
    try { const s = await api("/salons", "POST", { name }); $("newName").value = ""; current = s; draw(); loadList(); } catch (err) { alertBox(err.message); }
  };
  loadList();
  drawDashboard();
})();
