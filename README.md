# AI Salon Assistant Platform

An AI-powered business assistant for beauty salons: it answers Instagram DMs, prepares bookings for human confirmation, analyzes the salon's page and its competitors, and plans a week of content — all grounded in a per-salon knowledge base, with a human always in the loop.

Built as a real, revenue-generating SaaS product (Persian/RTL UI, brand name **یارا / Yara**), running for beauty salons in Iran where Instagram DMs are the primary booking channel.

![Node](https://img.shields.io/badge/Node.js-%E2%89%A518-blue) ![Dependencies](https://img.shields.io/badge/runtime%20dependencies-0-brightgreen) ![License](https://img.shields.io/badge/license-MIT-green)

---

## Table of contents

- [Product overview](#product-overview)
- [The business problem](#the-business-problem)
- [The solution](#the-solution)
- [AI capabilities](#ai-capabilities)
- [Key features](#key-features)
- [Technology stack](#technology-stack)
- [Architecture overview](#architecture-overview)
- [Project structure](#project-structure)
- [Installation](#installation)
- [Environment variables](#environment-variables)
- [Local development](#local-development)
- [Deployment](#deployment)
- [Demo / screenshots](#demo--screenshots)
- [Future improvements](#future-improvements)
- [License](#license)

---

## Product overview

Each salon gets a **private link** that works as its login credential and opens a full business panel. An **operator dashboard** (`/admin`) is where the service team creates salons, starts trials, activates plans, connects Instagram pages and monitors everything from a live health dashboard.

The platform has two sides:

| Side | What it does |
| --- | --- |
| **Salon panel** (`/s/<token>`) | The salon owner fills in a "salon handbook" (services, prices, staff, tone, rules), publishes free weekly hours, watches DM conversations, records bookings and customers, and receives AI-generated content, page analysis and competitor reports. |
| **Operator panel** (`/admin`) | The service team runs every salon: plans and trials, Instagram connections, ready-made content delivery, AI DM drafts, dashboards and per-salon AI cost tracking. |

Monetization is built in: a timed trial, three monthly plans (Base / Pro / Max) with per-feature monthly quotas, graceful plan locks, and AI usage tracked per salon per model in USD.

## The business problem

For a typical beauty salon in Iran:

- **Instagram DMs are the storefront.** Customers ask prices, availability and book appointments in DMs — mostly in the evening, when the owner is mid-service and cannot answer.
- **Unanswered DMs are lost revenue.** A missed price question is a missed booking; a slow reply is a competitor's customer.
- **Owners answer from memory.** Prices, discounts and aftercare rules live in someone's head, so answers are inconsistent and mistakes (a wrong price sent to a customer) are expensive.
- **Marketing advice is generic.** Salons need analysis of *their* page and *their* neighborhood competitors, not generic tips.
- **Off-the-shelf chatbots are unsafe here.** A bot that invents a price or promises a slot that is already taken destroys trust — most salons would rather have no bot at all.

## The solution

A private assistant per salon that is **grounded, gated and measurable**:

1. **Grounded** — the owner fills a structured *salon handbook* (services, prices, durations, staff, discount rules, tone, FAQ, escalation cases) and weekly free hours. Every AI answer must come from that handbook and schedule.
2. **Gated** — the AI *decides* whether it can answer, but code enforces the hard rules: any number in an automatic reply must exist in the handbook, no time is offered for a "needs photo" service before the owner approves the photo, sensitive topics are always handed to a human, and a human reply always pauses the bot.
3. **Measurable** — reply times, after-hours coverage, bookings and booking value are computed from real DM data; the salon sees nightly numbers-only reports and month-over-month tables; the operator sees per-salon AI cost in USD.

The AI never sends on its own: automatic replies pass code-level gates, "partial" answers are sent only for the known part with the rest handed to the owner, and anything the model is unsure about becomes a handover note in the owner's queue.

## AI capabilities

All AI features are structured JSON calls over a shared chat-completions client (`src/ai.js`), with prompts in production Persian and output strictly validated in code:

| Capability | How it works |
| --- | --- |
| **DM reply drafts** (`DM_MODEL`) | Reads the last 30 messages of a chat plus the handbook and this week's schedule, and returns `{decision, reply, status, topic, service, groupNote}`. `decision` is `send`, `partial` (known part answered, rest handed over) or `owner` (never answer: complaints, medical questions, discounts beyond policy, off-topic, any doubt). |
| **Hard safety gates (in code)** | `unknownNumbers()` rejects replies containing any number that is not in the handbook or schedule; the photo gate blocks time offers for photo-required services until the owner approves the customer's photo; handovers, hourly caps, quotas and Instagram's 24-hour reply window are all enforced outside the model. |
| **Automatic page analysis** | Instagram profile + last 50 posts are fetched through the API; **all statistics are computed in code** (posting gaps, averages, engagement rate, best/worst posts, CTA ratio) and handed to the model as facts it may not invent. The model scores five axes (×20) with a strict rubric and returns actionable findings. |
| **Competitor reports** (`ECONOMY_MODEL`) | Reads up to 5 rival pages (12 recent posts each), detects pinned posts, and uses **vision** to read rivals' highlight covers — extracting real price lists and offers from images. Returns per-rival "what works / offers / weaknesses" plus exactly 3 lessons, rate-limited to weekly. |
| **Weekly content plan** | Built only when its inputs exist (page analysis + rival report + real schedule). Ideas must be tied to services actually booked that day; mourning-day and Ramadan suppression rules are enforced in code regardless of what the model wrote; each morning the plan is re-fitted to the day's real bookings. |
| **Model tiering & cost control** | Cheap model for high-volume DM drafts, mid model for reports, strong model for top-plan analysis — with per-model usage and **USD cost tracking per salon** (gateway-reported cost when available, token pricing table otherwise). |
| **Prompt caching** | The handbook+schedule prefix is cached (`ephemeral`, 1h) so each subsequent DM reply in the hour reads the big static context at ~1/20 price. |

## Key features

- **Salon handbook** — structured knowledge base (services, prices, staff, discount policy, tone, FAQ, escalation rules) with per-topic answer permissions: topics the owner has not allowed are removed from the AI's context, not just "not recommended".
- **DM workspace** — live chat view (SSE updates), owner-queue with reasons, one-tap AI drafts, manual and voice replies, "booked" button that records a real booking from the chat.
- **Weekly schedule** — free hours per service, bookings from DMs merged into one calendar, drag-and-drop editing, clash detection, weekly templates with auto-fill.
- **Content studio** — ready posts with files and captions, publish tracking, AI weekly plan, filming-guide tips, before/after reel generator (FFmpeg, 1080×1920, wipe transition).
- **Customers & reminders** — customer records, visit history, service-based reminder rules, win-back suggestions, SMS text prepared for one-tap sending.
- **Results & reports** — reply-time and after-hours metrics, bookings and value, numbers-only nightly report, month-over-month tables in the Persian calendar.
- **Operator dashboard** — urgent items (failing sends, chats about to exit Instagram's reply window, expiring trials), service health checks, webhook log, disk/memory monitoring.
- **Plans & trials** — timed trials, three plans with monthly quotas per AI feature, clean locks that never destroy data, per-salon AI cost tracking.

## Technology stack

| Layer | Choice | Why |
| --- | --- | --- |
| Runtime | **Node.js ≥ 18** (ES2022, built-in `fetch`, `Intl`) | Zero runtime dependencies — deploys anywhere with a single `npm start`, no build step, nothing to CVE-patch |
| HTTP | `node:http` + hand-rolled router | Full control over streaming uploads, SSE and cache headers without framework overhead |
| Persistence | Single `data.json` + atomic writes (`tmp` + rename) | Trivially backed up (it is one file), zero DB ops for a small-team SaaS |
| AI | OpenAI-compatible chat-completions gateway (Anthropic models) | Structured JSON outputs, vision for highlight images, model tiering per feature |
| Instagram | BoxAPI DM/comment API (webhook-driven) + public-pages Data API | Official-API-style messaging with HMAC-verified webhooks; public data for competitor analysis |
| Media | FFmpeg (spawned, low-priority queue) | Before/after reels without touching the 12MP originals |
| Frontend | Vanilla JS/CSS single-file pages, RTL, Vazirmatn (self-hosted) | No framework, no build step; the whole salon app is one cached page + one SSE stream |
| Deployment | systemd + Nginx + Certbot on Ubuntu | Cheap single-core VPS is enough (see `docs/DEPLOYMENT.fa.md`) |

## Architecture overview

```mermaid
flowchart LR
    owner["Salon owner<br>(private link)"] -->|HTTPS| router
    operator["Operator<br>(Basic auth)"] -->|HTTPS| router
    box["BoxAPI<br>webhook"] -->|HMAC + dedupe| router

    subgraph server["Node.js server — zero runtime dependencies"]
        router["Router + auth gates<br>(server.js)"]
        router --> domain
        subgraph domain["src/ domain modules"]
            plans["plans · quotas"]
            schedule["schedule · clashes"]
            analytics["metrics · reports"]
            handbook["handbook → AI context"]
            ai["AI features"]
            instagram["webhook · auto-reply engine"]
            media["uploads · voice · reels"]
        end
        domain --> store[("data.json<br>atomic writes")]
        domain --> files[("uploads/ · voice/")]
        ai -->|structured JSON| llm["LLM gateway"]
        instagram -->|actions| bx["BoxAPI API"]
    end
    bx --> ig[("Instagram")]
```

**The core design rule:** *the model proposes, code disposes.* Every AI output is validated, clipped, cross-checked against the handbook/schedule, and passed through hard gates before anything reaches a customer. Background work (nightly reports, weekly plans, reel rendering, media cleanup) runs on unref'd timers so the process stays a simple request/response server.

### Module map

| Module | Responsibility |
| --- | --- |
| `server.js` | Entry point: HTTP server, routing, static pages, boot |
| `src/config.js` | All environment variables and cross-feature constants |
| `src/util.js` | Shared helpers: Tehran/Persian-calendar time, text, HTTP responses |
| `src/db.js` | JSON store, schema back-filling, atomic saves |
| `src/plans.js` | Plans, monthly quotas, feature gates |
| `src/schedule.js` | Weekly calendar, clash detection, templates |
| `src/analytics.js` | DM metrics, nightly report, monthly reports, reminders |
| `src/handbook.js` | Handbook rendering for AI prompts + strict input cleaning |
| `src/boxapi.js` | Instagram API clients (DM API + public Data API) |
| `src/ai.js` | All LLM features: drafts, analysis, competitor reports, content plans |
| `src/instagram.js` | Webhook ingestion, auto-reply engine, manual/voice replies, OAuth connect |
| `src/media.js` | Uploads, voice storage, FFmpeg reels, media cleanup |
| `src/live.js` | Server-Sent Events for open panels |
| `src/pages.js` | Page shells, cache-busting versions, contact-data tokens |
| `src/views.js` | Read models for the salon and operator UIs |
| `src/routes-salon.js` | `/api/s/<token>/...` (token = credential) |
| `src/routes-admin.js` | `/api/admin/...` + operator dashboard |

## Project structure

```
ai-salon-assistant-platform/
├── server.js                  # entry point: HTTP server, routing, boot
├── src/                       # domain modules (see module map above)
├── public/
│   ├── index.html             # landing page (Persian)
│   ├── salon.html             # salon panel app (RTL SPA)
│   ├── admin.html             # operator panel app
│   ├── privacy.html           # privacy policy
│   ├── assets/
│   │   ├── css/               # extracted page styles
│   │   └── js/                # extracted page apps
│   ├── fonts/                 # self-hosted Vazirmatn (no Google Fonts dependency)
│   └── shots/                 # product screenshots used by the landing page
├── test/
│   └── smoke.js               # boot + API smoke test (npm test)
├── docs/
│   ├── USER-GUIDE.fa.md       # feature guide (Persian)
│   └── DEPLOYMENT.fa.md       # production deployment guide (Persian)
├── .env.example
├── package.json
├── LICENSE
└── README.md
```

## Installation

Requirements: **Node.js 18+**. There are no npm dependencies to install.

```bash
git clone https://github.com/mitra8814/ai-salon-assistant-platform.git
cd ai-salon-assistant-platform
cp .env.example .env
# edit .env: set ADMIN_PASSWORD (required) and CONTACT
npm start
```

The operator panel opens at `http://localhost:8090/admin` (any username + the password from `.env`). "Create salon" generates a private panel link for a salon — the link itself is the credential, so share it only with that salon owner.

Without `AI_API_KEY` / `BOXAPI_API_KEY` the platform runs fully and AI features return a clear "not configured" error — useful for trying the panels first.

## Environment variables

All configuration lives in `.env` (see [`.env.example`](.env.example) with full comments). The essentials:

| Variable | Default | Purpose |
| --- | --- | --- |
| `ADMIN_PASSWORD` | — (**required**) | Password for `/admin`; the server refuses to start without it |
| `CONTACT` | — | Phone/ID shown to salon owners for plan activation |
| `PORT` / `HOST` | `8090` / `127.0.0.1` | HTTP listener |
| `DATA_FILE` / `UPLOAD_DIR` | `./data.json` / `./uploads` | State and media locations |
| `TRIAL_HOURS` | `12` | Trial length |
| `SITE_OPEN` | invite-only | `1` opens the landing page to everyone |
| `SITE_PHONE`, `SITE_INSTAGRAM`, `SITE_CARD*` | placeholders | Landing-page contact tokens (no personal data in git) |
| `MAX_UPLOAD_MB`, `MEDIA_DAYS`, `MEDIA_QUOTA_MB`, `WINBACK_DAYS` | `300` / `30` / `3000` / `90` | Media and win-back policy |
| `BOXAPI_API_KEY`, `BOXAPI_WEBHOOK_SECRET` | — | Instagram DM/comment API |
| `BOXAPI_DATA_API_KEY` | — | Public-pages Data API (competitor reports) |
| `PUBLIC_URL`, `SITE_URL` | — | Public HTTPS URLs for webhooks/redirects and invite links |
| `AI_API_KEY`, `AI_BASE_URL` | — | Chat-completions gateway |
| `AI_MODEL`, `DM_MODEL`, `ECONOMY_MODEL`, `REPORT_MODEL` | Haiku / Haiku / Sonnet / Opus | Per-feature model routing |
| `AUTO_DELAY_MS`, `AUTO_MAX_PER_HOUR`, `HUMAN_PAUSE_MS`, `OWNER_HOLD_MS` | `20s` / `6` / `10m` / `12h` | Auto-reply safety tuning |
| `DAILY_REPORT_HOUR`, `PLAN_TIP_HOUR` | `22` / `8` | Tehran-time background jobs |
| `FFMPEG_BIN`, `REEL_FONT` | `ffmpeg` | Before/after reel rendering |

## Local development

```bash
npm start        # or: node server.js
npm test         # boot + 31-check API smoke test against an isolated temp store
```

- There is **no build step** — edit and restart.
- `data.json`, `uploads/` and `.env` are gitignored runtime data; the smoke test runs against its own temp store, so it never touches yours.
- The landing page is invite-only by default; set `SITE_OPEN=1` to browse it freely.
- To exercise the full AI flow you need an AI gateway key in `.env`; every AI endpoint degrades to a clear 503 without one.

## Deployment

The production setup is a cheap Ubuntu VPS behind Nginx with HTTPS:

1. Ubuntu 24.04, `apt install nodejs nginx certbot` — no external repositories, so sanctions/blocked CDNs are not a factor.
2. A dedicated system user runs the app via a `systemd` unit (`Restart=always`).
3. Nginx terminates TLS, sets `client_max_body_size 300m` and `proxy_request_buffering off` for video uploads, and proxies to `127.0.0.1:8090`.
4. Certbot handles certificates (or an Iranian CDN with free TLS when Let's Encrypt is unreachable).
5. `data.json` is one file — a daily `cron` copy to a cloud bucket is the whole backup story.

The complete step-by-step guide (server purchase, DNS, firewall, systemd, Nginx, HTTPS, backup cron) is in [`docs/DEPLOYMENT.fa.md`](docs/DEPLOYMENT.fa.md).

## Demo / screenshots

The Persian product UI in action:

| Content plan (salon panel) | DM workspace |
| --- | --- |
| ![Weekly content plan with filming guide and caption](public/shots/content.jpg) | ![DM tab: waiting for you, near booking, answered](public/shots/dms.jpg) |

- **Left:** the AI weekly content plan — each idea tied to a service actually booked that day, with a filming guide, ready caption and call-to-action.
- **Right:** the DM tab — chats are grouped into *waiting for your reply*, *near booking* and *answered*, with the assistant's handover reasons visible.

*(Screenshots come from a demo salon; no real customer data is included in this repository.)*

## Future improvements

- **More channels** — WhatsApp Business and website chat alongside Instagram, behind the same gating engine.
- **Real bookings insights** — richer funnel analytics (saved replies → held slots → confirmed bookings → repeat visits).
- **Persistence upgrade** — optional SQLite/Postgres store behind the same `db.js` interface for multi-instance deployments.
- **Test suite** — extend the smoke test with prompt-regression fixtures (golden transcripts per DM scenario) and CI.
- **Payments** — Iranian payment-gateway integration to replace manual card transfers.
- **Insights API** — official Instagram insights (reach/saves) to deepen the page analysis once API access allows it.
- **Hardening** — per-salon data encryption at rest, webhook replay-window metrics, optional Docker image.

## License

[MIT](LICENSE) — © 2026 Mitra Isaai
