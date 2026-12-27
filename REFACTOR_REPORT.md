# REFACTOR_REPORT

> Authoring notes for the repository owner — this file documents how the private
> working copy ("Yara Panel") was turned into the public portfolio repository
> `ai-salon-assistant-platform`. It is safe to delete before publishing if you
> prefer, and it contains no secrets.

## 1. Original project assessment

**What the product is.** A Persian-language, zero-dependency Node.js SaaS for beauty
salons in Iran. Each salon gets a private link (the link is the credential) to a full
business panel; a service team runs everything from an operator dashboard. The core
value: an AI assistant that answers Instagram DMs on behalf of the salon, grounded in
a per-salon handbook, with hard code-level safety gates, plus page analysis, competitor
reports, weekly content plans, schedule/bookings, customer reminders and plan-based
monetization.

**Main features found in the original code.**

- Salon handbook (services, prices, staff, tone, discount policy, FAQ, escalation rules,
  per-topic answer permissions) rendered to a plain-text AI context.
- DM workspace with AI drafts (`send / partial / owner` decisions), owner-queue
  handovers, manual and voice replies, "booked" recording from a chat.
- Automatic replies: model proposes, code disposes — unknown-number gate, photo-approval
  gate, human-pause, hourly caps, plan quotas, Instagram 24-hour reply window.
- Automatic page analysis from computed statistics (never model-invented), 5-axis rubric.
- Competitor reports: public Data API + vision reading of rivals' highlight covers.
- Weekly content plan tied to services actually booked each day, with mourning-day
  suppression enforced in code and a morning re-fit to real bookings.
- Weekly schedule with clash detection, templates, DM bookings merged into one calendar.
- Customers, visit history, service reminders, win-back suggestions.
- Numbers-only nightly report, month-over-month reports (Persian calendar), reply metrics.
- Plans/trials with monthly per-feature quotas and per-salon AI cost tracking (USD).
- Before/after reel generation with FFmpeg (1080×1920, wipe, single-slot low-priority queue).
- Webhook ingestion (HMAC verification, event de-duplication), SSE live updates,
  invite-only landing page, invite links, operator health dashboard.

**AI-related components.** One shared chat-completions client, four feature prompts
(DM replies, page analysis, rival reports, content plan), model tiering
(Haiku → Sonnet → Opus), prompt caching of the handbook prefix, strict JSON parsing with
retry, and usage/cost accounting per salon per model.

**Architecture of the original.** A single `server.js` (2,594 lines, zero runtime
dependencies) plus four static HTML pages with all CSS/JS embedded (`salon.html` alone
is 2,315 lines), a JSON file store with atomic writes, SSE, and background timers.
Deployed with systemd + Nginx + Certbot.

**What needed changing before a public release.**

| Issue | Severity | Action taken |
| --- | --- | --- |
| Real contact data embedded in pages (phone, Instagram handle, bank card number, person's name) | Critical | Replaced with `__SITE_*__` tokens filled from env config |
| Real production domain in the deployment guide | Critical | Replaced with `example.com` placeholders |
| 2.4 MB of private marketing media in `instagram/` | High | Removed from the repository |
| Monolithic 2,594-line server file | High | Split verbatim into 16 domain modules |
| Embedded CSS/JS in HTML (hard to maintain/review) | Medium | Extracted into real asset files with cache-busting |
| No `package.json`, no license, no `.gitignore` | Medium | Added |
| Dead code (`slotsUpdatedAt`, `MAX_RIVALS`) | Low | Removed |
| No tests in the repository | Medium | Added a 31-check boot/API smoke test (`npm test`) |
| Docs referenced files that do not exist in the repo (`dm-test/…`) | Low | Reworded |

## 2. Final repository structure

```
ai-salon-assistant-platform/
├── server.js                  # entry point (127 lines): HTTP server, routing, boot
├── src/                       # 16 domain modules (code moved verbatim from the monolith)
│   ├── config.js              ├── handbook.js        ├── pages.js
│   ├── util.js                ├── boxapi.js          ├── views.js
│   ├── live.js                ├── ai.js              ├── routes-salon.js
│   ├── db.js                  ├── media.js           └── routes-admin.js
│   ├── plans.js               ├── instagram.js
│   ├── schedule.js            └── analytics.js
├── public/
│   ├── index.html · salon.html · admin.html · privacy.html   (shells only)
│   ├── assets/css/{index,privacy,salon,admin}.css
│   ├── assets/js/{salon,admin}.js
│   ├── fonts/Vazirmatn-*.woff2
│   └── shots/ (favicon, apple-touch-icon, product screenshots)
├── test/smoke.js              # npm test — 31 checks, isolated temp store
├── docs/USER-GUIDE.fa.md      # feature guide (Persian, sanitized)
├── docs/DEPLOYMENT.fa.md      # deployment guide (Persian, placeholder domain)
├── .env.example               # full configuration catalog with comments
├── package.json               # npm start / npm test, engines >= 18
├── .gitignore                 # .env, data.json, uploads/, logs
├── LICENSE                    # MIT
├── README.md                  # portfolio README (English)
└── REFACTOR_REPORT.md         # this file
```

Verification: every original server line was moved, explicitly relocated to the new
entry point, or is a documented dead-code removal (line-coverage check in the build
script); all 19 JS files pass `node --check`; `npm test` passes 31/31 against an
isolated temp store (routing, auth, plans/quotas, clash detection, handbook rendering,
page/asset serving, token substitution, webhook gating, dashboard).

## 3. Files added

| File | Purpose |
| --- | --- |
| `package.json` | Name, scripts (`start`, `test`), engines, license |
| `.gitignore` | Secrets and runtime data never enter git |
| `LICENSE` | MIT |
| `README.md` | Professional English portfolio README |
| `.env.example` | Expanded from 5 variables to the full 40-variable catalog |
| `src/*.js` (16 files) | The modularized backend |
| `public/assets/css/*.css` (4) | Styles extracted from the page shells |
| `public/assets/js/{salon,admin}.js` | Apps extracted from the page shells |
| `test/smoke.js` | Boot + API smoke test (isolated temp store) |
| `docs/USER-GUIDE.fa.md` | The original Persian feature guide, updated for the new paths |
| `docs/DEPLOYMENT.fa.md` | The original deployment guide, sanitized and updated |
| `REFACTOR_REPORT.md` | This document |

## 4. Files removed

| Path | Reason |
| --- | --- |
| `instagram/` (post1.mp4, reel2.mp4, reel3-cover.jpg, reel3-grid.jpg, reel4-cover.jpg, reel4-end.jpg, reel4-grid.jpg, voice2-final.mp3, voice-sample.mp3 — ≈2.4 MB) | Private marketing/content media, not used by any code |
| `yara-profile.png` | Not referenced anywhere |
| `uploads/` (empty runtime directory) | Recreated at boot; gitignored |
| root `README.md`, `DEPLOY.md` | Replaced by the English portfolio README and sanitized `docs/` versions |
| `slotsUpdatedAt()` and `MAX_RIVALS` (in server.js) | Dead code — defined, never called |

Nothing else was deleted; no feature code was dropped.

## 5. Files modified

| File | Change |
| --- | --- |
| `server.js` | 2,594-line monolith → thin entry point; all logic moved **verbatim** into `src/` modules with computed imports/exports; new static-asset route; `currentBase()` accessor replaces a cross-module mutable read |
| `public/index.html` | Style block extracted; all real contact data replaced by tokens |
| `public/privacy.html` | Style extracted; contact link tokenized |
| `public/salon.html` | Two style blocks and the 1,947-line script extracted; payment card, card number, owner name and Instagram handle replaced by tokens; `__PAGE_VERSION__` mechanism preserved |
| `public/admin.html` | Styles + script extracted; contact tokens |
| `public/assets/js/salon.js` | (new) contains the salon app; token replacement now server-side |

Functional behavior was preserved: same routes, same Persian UI, same prompts, same
gates. The only behavioral additions are the token-filled contact details, the
immutable `/assets/*` route, and `npm test`.

## 6. Security fixes

1. **Real phone number** (`tel:` links, landing page ×5) → `__SITE_PHONE_TEL__` / `__SITE_PHONE_DISPLAY__` tokens, filled from `SITE_PHONE` / `SITE_PHONE_DISPLAY`.
2. **Real Instagram handle** (landing page, privacy page, salon payment box) → `__SITE_INSTAGRAM__` from `SITE_INSTAGRAM`.
3. **Real bank card number** (landing page, salon panel, and the copy-to-clipboard string) → `__SITE_CARD__` / `__SITE_CARD_NUMBER__`.
4. **Real person's full name** in the payment instruction → `__SITE_CARD_OWNER__`.
5. **Real production domain** (the operator team's subdomain, 12 occurrences in the deployment guide) → `panel.example.com` placeholders.
6. **Secret scan**: pattern search for API-key/token formats (`sk-…`, `AIza…`, `ghp_…`, JWTs, AWS keys), passwords, private URLs and personal identifiers across every file — no hardcoded secrets were found; all keys were already environment-only, and that design is now documented and enforced by `.gitignore`.
7. **Automated leak gate**: the build pipeline greps the final tree for the removed identifiers (phone, handle, card, name, domain) and fails on any hit — final run: clean.
8. Existing security behaviors preserved: HMAC-verified webhook, timing-safe auth compares, admin brute-force lock, upload MIME allow-list, sandboxed CSP on media streaming, path-sanitized uploads, invite-only landing page.

## 7. Remaining limitations before publishing to GitHub

1. **Screenshots need a visual check.** `public/shots/content.jpg` and `public/shots/dms.jpg`
   are product screenshots served by the landing page and embedded in the README.
   Verify they show demo data only (no real customer names/numbers) before publishing.
2. **Clone URL placeholder.** Replace `<your-username>` in the README installation
   section with the actual GitHub username.
3. **LICENSE copyright name.** Currently "Mitra Isaai" — adjust if you prefer a handle.
4. **Pricing is real business data.** Plan prices (in the landing page and
   `PLAN_INFO` in `public/assets/js/salon.js`) are genuine prices. Decide whether to
   keep them (they show a real product) or genericize them for the portfolio.
5. **Vendor naming.** The Instagram integration targets the BoxAPI service
   (`boxapi.ir` endpoints, configurable via env). These are public vendor URLs, not
   secrets — but remove/rename them if you prefer not to advertise the provider.
6. **First commit hygiene.** Initialize git in this folder only (`git init` here);
   the original project folder must never be pushed. `data.json`, `uploads/`, `.env`
   are already ignored, but double-check `git status` before the first push.
7. **Platform-policy caveat.** Instagram DM automation can conflict with platform
   terms of service; be ready to discuss the human-in-the-loop design (which is a
   strength here) if asked in interviews.
8. **CI.** The smoke test runs locally (`npm test`); add a GitHub Actions workflow
   (Node 18/20/22 matrix) as a fast follow.
9. **Language.** The product UI and AI prompts are in Persian by design; the README
   and code comments (in the new modules) are in English. Interviewers may ask about
   this — it is a feature (real users are Persian-speaking), not an accident.
