# AivraSol (`mediqoo`) — Vercel Resource Usage Audit Report

> **Audit Mode:** Strictly read-only code & telemetry investigation  
> **Project:** `mediqoo` (`prj_67Fu556MALBwUvWes6g42mYEftwl`) — `https://mediqoo.vercel.app`  
> **Repository / App:** `aivrasol-admin-nextjs` (within `d:\aivrasol Pharmacy POS`)  
> **Team / Account:** `abdulrehmancs537-7854s-projects` (`team_CsnwoClPzATc4SW7xlUDTZbD`) / `abdulrehmancs537-7854`  
> **Vercel Plan:** Hobby (Free)  
> **Audit Window:** Verified API telemetry captured `2026-11-29T21:00Z → 2026-11-30T22:00Z` + live verification spot check `2026-12-01T08:18Z → 2026-12-01T09:19Z`

---

## 1. Executive Summary

### What Was Verified vs. What Is Unobservable on Hobby Plan
On the Vercel **Hobby** plan, the official Observability API (`POST https://api.vercel.com/metrics/v1`) enforces strict retention and breakdown limits:
- **Verified historical telemetry available via API:** Total requests (`vercel.request.count`) for **≤ 24 hours** grouped by `route`, and live serverless/middleware metrics (`vercel.function_invocation.*`, `vercel.middleware_invocation.*`) for **≤ 30 minutes** only.
- **Unobservable via API on Hobby (`payment_required` — Observability Plus required):** 30-day historical queries (`>24h`), Fast Data Transfer (`fdt_total_bytes`), ISR read/write metrics, breakdowns by `requestMethod`, `httpStatus` (on `request.count`), `cacheHitState`, `pathType`, and multi-project `--all` breakdowns.
- **User-provided 30-day Billing Period Screenshot Reference:** `272K` Function Invocations, `251K` CDN Requests, `2h 46m` Active CPU (**69.2%** of 4 CPU-hr limit), `41.6 GB-hrs` Provisioned Memory, `3.52 GB` Fast Origin Transfer (**35.2%** of 10 GB limit), `2.26 GB` Fast Data Transfer, `18K` ISR Reads, `1.6K` ISR Writes, `66` Cron Invocations. *(These are screenshot reference figures, not live API outputs.)*

### Top Findings
1. **#1 Single-Day Traffic Driver (`44.8%` of 24h requests): `/api/admin/central-images` (`1,403` hits in 23h).** Triggered by Super Admin activity in [`central-images/page.tsx`](src/app/%28authenticated%29/central-images/page.tsx) (tab loads issue multiple concurrent `view=` calls, batch matching loops, bulk ZIP uploads in chunks of 10). Only `view=library_index` has a 90s in-memory cache; other views proxy uncached to Cloudflare Worker (~283 KB FOT/invocation observed in 30m window).
2. **Critical Waste Bug Discovered in Cloud Backup Coordinator (`373` backup API hits in 23h from very few pharmacies).** In [`aivrasol-pos/src/lib/backup-coordinator.ts`](../aivrasol-pos/src/lib/backup-coordinator.ts), `evaluateAndRunBackup()` checks the 10-minute coalescing window (`MIN_CLOUD_BACKUP_INTERVAL_MS`) **only** when `triggerType === "continuous"`. The 3-minute `periodic` timer (`PERIODIC_CHECK_INTERVAL_MS = 3 * 60 * 1000`) passes `triggerType = "periodic"` and **bypasses the 10-minute cooldown**. Any active pharmacy writing a transaction marks backup `dirty`, triggering a full 3-call Vercel cycle (`recovery-secret` GET + `upload-session` POST + direct R2 PUT + `complete` POST) **every 3 minutes**. Confirmed live on `2026-12-01` at `09:14:00Z` and `09:17:00Z` (exact 3-minute interval).
3. **Backup Bytes Do NOT Transit Vercel.** Encrypted `.aivrabak` archives upload via `PUT` directly to Cloudflare R2 presigned URLs from the desktop POS main terminal; Vercel handles only small JSON metadata and R2 `HeadObject` verification.
4. **High Middleware Overhead (`33` middleware runs vs. `7` function runs in 30m; `79` runs / `1,040 ms` CPU in Dec 1 spot check).** [`src/proxy.ts`](src/proxy.ts) matches all non-static routes (`matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"]`), including Next.js `<Link prefetch>` RSC prefetches on `/portal/*` and `/admin/*`.
5. **Online Storefront Traffic Runs on Cloudflare Workers, Not Vercel.** Storefront browsing, search, cart/order creation, and mobile order inbox polling hit `aivrasol-storefront` Workers/D1/R2 directly. Only transactional order confirmation emails call [`/api/internal/storefront/order-invoice-email`](src/app/api/internal/storefront/order-invoice-email/route.ts).
6. **Hobby Quota Runway Warning for 100+ Pharmacies:** While current 30-day Active CPU (`2h 46m` / `4h` = **69.2%**) is the closest quota ceiling today, scaling to **100 active pharmacies** with the unfixed 3-minute backup periodic bug alone would generate **~60,000+ function calls/day (~1.8M/month)** and blow through Hobby Plan function invocations (`1M`), Active CPU (`4h`), and Fast Origin Transfer (`10 GB`).

---

## 2. Vercel Account, Project & Plan Baseline

| Item | Verified Value | Source |
|---|---|---|
| Vercel Account | `abdulrehmancs537-7854` | Vercel CLI `whoami` |
| Team / Scope | `abdulrehmancs537-7854s-projects` (`team_CsnwoClPzATc4SW7xlUDTZbD`) | `.vercel/project.json` / Vercel API |
| Project Name & ID | `mediqoo` (`prj_67Fu556MALBwUvWes6g42mYEftwl`) | `.vercel/project.json` |
| Production Domain | `https://mediqoo.vercel.app` | Vercel deployment list |
| Plan | **Hobby (Free)** | Vercel CLI / Observability API |
| Official Hobby Limits | Function Invocations: `1,000,000/mo`<br>Active CPU: `4 hrs/mo`<br>Provisioned Memory: `360 GB-hrs/mo`<br>Fast Origin Transfer (FOT): `10 GB/mo`<br>Fast Data Transfer (FDT): `100 GB/mo`<br>Cron Jobs: `2` documented (`3` deployed on legacy project) | Vercel Limits Docs |
| Deployed Cron Jobs | `/api/cron/license-renewal-reminders` (`0 2 * * *`)<br>/api/cron/migration-cleanup (`30 3 * * *`)<br>/api/cron/whatsapp-alerts (`0 17 * * *`) | [`vercel.json`](vercel.json) |
| Team Context | Hobby quotas are **shared across all projects** under `abdulrehmancs537-7854s-projects` | Vercel CLI team scope |

*(Note: `src/app/api/cron/` also contains unscheduled handler files `ai-health/route.ts` and `storage-maintenance/route.ts` that are not listed in `vercel.json` and therefore not triggered automatically by Vercel Cron.)*

---

## 3. Observability API Capability Matrix (Hobby Plan)

Tested directly against Vercel CLI v67.0.0 and `POST https://api.vercel.com/metrics/v1`:

| Query / Metric | Window | Grouping | Result on Hobby Plan |
|---|---|---|---|
| `vercel.request.count` | `<= 24h` | Total or `route` | **Supported (Verified Live)** |
| `vercel.request.count` | `> 24h` (or `--granularity 1d` pushing >24h) | Any | `payment_required` (Observability Plus) |
| `vercel.request.count` | `<= 24h` | `requestMethod`, `httpStatus`, `cacheHitState`, `pathType`, `projectName` (`--all`) | `payment_required` (Observability Plus) |
| `vercel.request.fdt_total_bytes` | `29m` or `23h` | Any | `payment_required` (Observability Plus) |
| `vercel.function_invocation.count`, `.function_cpu_time_ms`, `.function_duration_ms`, `.fot_total_bytes` | `<= 30m` | `route`, `httpStatus` | **Supported (Verified Live)** |
| `vercel.function_invocation.*` | `> 30m` | Any | `payment_required` (Observability Plus) |
| `vercel.middleware_invocation.count`, `.function_cpu_time_ms` | `<= 30m` | `route` | **Supported (Verified Live)** |
| `vercel.isr_operation.*` | Any (`29m`+) | Any | `payment_required` (Observability Plus) |
| `vercel.cron.invocation.count` | Any | Any | `invalid_request` (Metric ID does not exist; cron tracked via `vercel.request.count` on cron routes) |

---

## 4. Verified Telemetry vs. Reference Figures

### 4A. 30-Day Billing Period (User-Provided Screenshot Reference — Not Live API)
> **Important:** Cannot be independently fetched via API on Hobby plan; included strictly as user-supplied reference context.

| Metric | Screenshot Value (30d) | Official Hobby Limit | Reference % Used |
|---|---|---|---|
| Function Invocations | `272K` | `1,000,000` | `27.2%` |
| CDN Requests | `251K` | Included | — |
| Fluid Active CPU | `2h 46m` (`166 min`) | `4h` (`240 min`) | **`69.2%`** (Highest risk) |
| Fluid Provisioned Memory | `41.6 GB-hrs` | `360 GB-hrs` | `11.6%` |
| Fast Origin Transfer (FOT) | `3.52 GB` | `10 GB` | `35.2%` |
| Fast Data Transfer (FDT) | `2.26 GB` | `100 GB` | `2.3%` |
| ISR Reads | `18K` | Included | — |
| ISR Writes | `1.6K` | Included | — |
| Cron Invocations | `66` | `3` daily schedules × ~22 days | — |

### 4B. Verified Live Telemetry — 24h Window (`2026-11-29T21:00Z → 2026-11-30T22:00Z`)
Total requests over 25-hour effective bucket (`req24hTotal`): **`3,128` requests** (peak hour `10:00Z`: `1,012` requests during active admin Central Images work; secondary peak `15:00Z`: `379` requests).

#### Top Verified Routes (`req23hByRoute`, `2026-11-29T22:00Z → 2026-11-30T22:00Z`)
| Rank | Route | Verified Requests (23h) | Share of 3,128 | Primary Origin / Source | Evidence Basis |
|---|---|---|---|---|---|
| 1 | `/api/admin/central-images` | **1,403** | **44.8%** | Super Admin UI | Verified |
| 2 | `/api/public/backups/recovery-secret` | **126** | 4.0% | Main Desktop POS | Verified |
| 3 | `/api/public/backups/upload-session` | **124** | 4.0% | Main Desktop POS | Verified |
| 4 | `/api/public/backups/[id]/complete` | **123** | 3.9% | Main Desktop POS | Verified |
| 5 | `/api/public/license-status` | **84** | 2.7% | Desktop POS + Mobile App | Verified |
| 6 | `/api/public/analytics/snapshot` | **57** | 1.8% | Main POS + Mobile App | Verified |
| 7 | `/api/data/[model]` | **49** | 1.6% | Super Admin UI | Verified |
| 8 | `/api/auth/[...nextauth]` | **46** | 1.5% | Super Admin Browser | Verified |
| 9 | `/api/public/analytics/events` | **45** | 1.4% | Main POS + Mobile App | Verified |
| 10 | `/api/updates/check` | **44** | 1.4% | Desktop POS (`updater.cjs`) | Verified |
| 11 | `/favicon.ico` | **44** | 1.4% | Browsers / Prefetches | Verified |
| 12 | `/portal/purchases` | **43** | 1.4% | Owner Portal SSR + RSC prefetch | Verified |
| 13 | `/portal/returns` | **38** | 1.2% | Owner Portal SSR + RSC prefetch | Verified |
| 14 | `/portal/sales` | **38** | 1.2% | Owner Portal SSR + RSC prefetch | Verified |
| 15 | `/portal/reports` | **37** | 1.2% | Owner Portal SSR + RSC prefetch | Verified |
| 16 | `/portal/cash` | **32** | 1.0% | Owner Portal SSR + RSC prefetch | Verified |
| 17 | `/portal/khata` | **28** | 0.9% | Owner Portal SSR + RSC prefetch | Verified |
| 18 | `/api/portal/overview` | **20** | 0.6% | Owner Portal Dashboard (incl. 5m poll) | Verified |
| 19 | `/licenses`, `/migration`, `/pos-map`, `/quick-trial` | **16** each (64) | 2.0% | Super Admin Navigation + RSC prefetch | Verified |
| 20 | `/api/public/whatsapp/settings` | **15** | 0.5% | Main POS Settings / Test | Verified |
| 21 | `/central-images`, `/dashboard` | **15** each (30) | 1.0% | Super Admin SSR/RSC | Verified |
| 22 | `/api/portal/dashboard/trends`, `/api/public/billing/usage` | **14** each (28) | 0.9% | Owner Portal / Desktop POS Billing | Verified |
| 23 | Admin pages (`/ai-management`, `/billing`, `/clients`, `/packages`, `/pharmacy-websites`, `/projects`, `/releases`, `/templates`) | **14** each (112) | 3.6% | Super Admin Sidebar `<Link prefetch>` | Verified |
| 24 | `/api/portal/auth/me`, `/portal/dashboard` | **12** each (24) | 0.8% | Owner Portal | Verified |
| 25 | `/portal/inventory` | **10** | 0.3% | Owner Portal | Verified |
| 26 | `/`, `/api/admin/licenses/[id]/renew/preview`, `/api/portal/website` | **9** each (27) | 0.9% | Landing / Admin / Portal Orders Poll | Verified |
| 27 | `/api/portal/sales`, `/api/public/register-seat`, `/auth`, `/infrastructure/cloud-monitor` | **7** each (28) | 0.9% | Portal / POS Activation / Admin | Verified |
| 28 | Other admin pages, `/download`, `/portal/alerts`, renew POSTs | **6** each | — | Admin / Public / Portal | Verified |

### 4C. Verified Live 30-Minute Function & Middleware Windows
- **Window `2026-11-30T21:11:35Z → 21:40:36Z`:**
  - `/api/admin/central-images` (HTTP 200): `4` invocations, `1,840 ms` CPU (`460 ms/inv`), `1,925.75 ms` avg duration, `1,132,903 bytes` FOT (**~283 KB/call**).
  - `/api/auth/[...nextauth]` (HTTP 200): `1` invocation, `360 ms` CPU, `917 ms` duration, `2,396 bytes` FOT.
  - `/dashboard` (HTTP 200): `2` invocations, `400 ms` CPU, `483 ms` avg duration, `4,851 bytes` FOT.
  - **Middleware (`/_middleware`):** `33` invocations consuming `430 ms` CPU in that same window (**4.7× more middleware invocations than serverless functions**).
- **Spot Check `2026-12-01T08:18Z → 09:19Z` (1 hour):**
  - Top routes: `/api/data/[model]` (`8`), `/api/public/backups/recovery-secret` (`8`), `/api/public/backups/[id]/complete` (`7`), `/api/public/backups/upload-session` (`7`), `/api/public/analytics/events` (`3`).
  - Minute-bucket trace directly confirmed `recovery-secret`, `upload-session`, and `[id]/complete` firing in lockstep at **`09:14:00Z`** and **`09:17:00Z`** (exact **3-minute** gap).
  - Middleware (`2026-12-01T08:50Z → 09:19Z`): **`79` invocations**, **`1,040 ms` CPU**.

---

## 5. Complete API Route Inventory (`147` Route Files in `src/app/api`)

All 147 route handlers inside `aivrasol-admin-nextjs/src/app/api/**`:

### 5A. Public POS, Desktop & Mobile Client APIs (`30` routes)
| Route | Methods | Purpose | Client Origin | Auth Mechanism | Trigger / Cadence | DB / External Deps |
|---|---|---|---|---|---|---|
| `/api/public/license-status` | `POST` | Signed Ed25519 license state check | Main/Peer POS + Mobile | License key + machine/device binding | Polling: `6h` active, `1h` expiring (≤7d), `30m` grace, `45m` blocked, `60m` suspended/revoked + `5s` startup | MongoDB `License`, `LicenseSeat`; Ed25519 sign |
| `/api/public/register-seat` | `POST` | Register terminal/mobile seat | POS / Mobile | License key + role | Activation / manual rebind | MongoDB `License`, `LicenseSeat` |
| `/api/public/activate-by-key` | `POST` | Initial key activation | POS / Mobile | License key | User activation action | MongoDB `License`, `Client` |
| `/api/public/license-status/request-fresh-start` | `POST` | Request destructive reset approval | Main POS | Signed license auth | Owner action (rare) | MongoDB |
| `/api/public/license-status/complete-fresh-start` | `POST` | Mark fresh start executed | Main POS | Signed license auth | Post-reset confirmation (rare) | MongoDB + cloud reset |
| `/api/public/analytics/bootstrap` | `POST` | Initial historical backfill | Main POS / Mobile | License/machine auth | Once per bootstrap version (`v3`) | MongoDB `AnalyticsEvent`, `OwnerPortalState` |
| `/api/public/analytics/events` | `POST` | Incremental financial outbox batch (`≤50`) | Main POS + Mobile | License/machine auth | At `≥20` pending or `15m` (POS) / `12m` (Mobile); `0` calls when idle | MongoDB `AnalyticsEvent` bulk upsert |
| `/api/public/analytics/snapshot` | `POST` | Current inventory/live KPI snapshot | Main POS + Mobile | License/machine auth | Every `30m` when dirty (+ `10s` startup on POS) | MongoDB `InventorySnapshot`, `OwnerPortalState` |
| `/api/public/backups/recovery-secret` | `GET,POST` | Check or sync KMS recovery secret | Main POS | License + machine header/query | **Every 3m periodic backup tick** when dirty + pre-backup | MongoDB `License`, `LicenseSeat`, KMS crypto |
| `/api/public/backups/upload-session` | `POST` | Create backup DB row + R2 presigned PUT URL | Main POS | License + machine | Each auto/manual backup (**currently every 3m when dirty!**) | MongoDB `CloudBackup`; AWS SDK presign R2 |
| `/api/public/backups/[id]/complete` | `POST` | Verify R2 `HeadObject` + finalize retention | Main POS | License + machine | After direct R2 PUT finishes | Cloudflare R2 `HeadObject`; MongoDB `CloudBackup` |
| `/api/public/billing/usage` | `POST` | Per-invoice billing telemetry/quota check | Main POS | License key + machine | Billing sync / startup (`14` hits/23h) | MongoDB `License`, `LicenseBillingPeriod` |
| `/api/public/branding` | `GET` | Fetch pharmacy name/logo metadata | POS / Mobile | `license_key` | Only when `brandingVersion` increments | MongoDB `Client` |
| `/api/public/branding/logo` | `POST,DELETE` | Upload/remove pharmacy logo | Main POS / Portal | License/auth | User settings update | Cloudflare R2 + MongoDB |
| `/api/public/whatsapp/settings` | `GET,PUT` | Read/update WhatsApp alert config | Main POS | License + machine | Settings open / save (`15` hits/23h) | MongoDB `WhatsAppIntegration` |
| `/api/public/whatsapp/connect/qr` | `POST` | Generate Green-API QR code | Main POS | License + machine | User setup | Green-API + MongoDB |
| `/api/public/whatsapp/status` | `GET` | Check WhatsApp connection state | Main POS | License + machine | Settings / connect flow | Green-API + MongoDB |
| `/api/public/whatsapp/events` | `POST` | Dispatch WhatsApp alert batch | Main POS | License + machine | Batched outbox (`2.5s` critical; `≥10` or `12m` normal; paused on disconnect) | MongoDB + Green-API |
| `/api/public/whatsapp/history` | `GET` | Alert delivery log | Main POS | License + machine | Settings UI view | MongoDB `WhatsAppAlertDelivery` |
| `/api/public/whatsapp/test` | `POST` | Send test alert | Main POS | License + machine | Manual button | Green-API + MongoDB |
| `/api/public/ai/status` | `GET` | Check AI entitlement & limits | POS / Mobile | License + machine | Feature open / check | MongoDB `AiLimit`, `AiSetting` |
| `/api/public/ai/chat` | `POST` | AI assistant chat proxy | POS / Mobile | License + machine | User AI prompt | Gemini/OpenAI/etc. + MongoDB `AiUsage` |
| `/api/public/ai/stt` | `POST` | Voice-to-text transcription | POS / Mobile | License + machine | User voice input | AI provider API |
| `/api/public/ai/tts` | `POST` | Text-to-speech synthesis | POS / Mobile | License + machine | Voice playback | AI provider API |
| `/api/public/storefront/connect` | `POST` | Link POS/Mobile to storefront | Main POS / Mobile | License + storefront secret | Setup / verify | Cloudflare Worker API + MongoDB |
| `/api/public/check-update` | `GET` | Legacy Desktop update check | Desktop POS | Query params | App update check (`2` hits/23h) | MongoDB `Release` |
| `/api/public/report-install` | `POST` | Report Desktop install | Desktop Installer | Public payload | Post-install (`2` hits/23h) | MongoDB |
| `/api/public/android-pos/check-update` | `GET` | Android APK update check | Mobile App | Version/package query | Startup / manual check | MongoDB `Release` |
| `/api/public/android-pos/report-install` | `POST` | Android APK install telemetry | Mobile App | Payload | Post-install | MongoDB |
| `/api/public/download-owner-app` | `GET` | Resolve/redirect Owner Android APK | Public download page | None | User download (`4` hits/23h) | MongoDB `Release` + R2 URL |
| `/api/public/download-pos` | `GET` | Resolve/redirect Windows installer | Public landing/download | None | User download | MongoDB `Release` + R2 URL |
| `/api/public/feedback` | `POST` | Submit landing/app feedback | Web / App | Public | Form submit | MongoDB `Feedback` |
| `/api/public/feedback/upload` | `POST` | Presign/upload feedback attachment | Web / App | Public | Form attachment | R2 |
| `/api/updates/check` | `GET` | Electron auto-updater (`updater.cjs`) | Desktop POS | `license_key` + `version` | `5s` after boot + **every 4 hours** (`44` hits/23h) | MongoDB `Release` |

### 5B. Owner Portal APIs (`20` routes — JWT Cookie `portal_token`)
| Route | Methods | Purpose | Trigger / Cadence |
|---|---|---|---|
| `/api/portal/auth/login` | `POST` | Owner email/password login, sets `portal_token` cookie | User login |
| `/api/portal/auth/logout` | `POST` | Clear `portal_token` cookie | User logout |
| `/api/portal/auth/me` | `GET` | Session + pharmacy profile verification | Mount in `portal/layout.tsx` |
| `/api/portal/auth/change-password` | `POST` | Change password | Profile action |
| `/api/portal/auth/set-password` | `POST` | Invite password activation | Onboarding |
| `/api/portal/overview` | `GET` | Dashboard KPIs (`today`/`7d`/`30d`), shifts, recent sales, alerts | Dashboard load + **5m `POLL_INTERVAL_MS`** when tab visible |
| `/api/portal/dashboard/summary` | `GET` | Summary widget data | Dashboard / widget |
| `/api/portal/dashboard/trends` | `GET` | Revenue/profit trend chart series | Dashboard period switch (`5m` poll) |
| `/api/portal/dashboard/top` | `GET` | Top products | On demand |
| `/api/portal/dashboard/inventory` | `GET` | Inventory alerts slice | On demand |
| `/api/portal/sales` | `GET` | Paginated sales invoices | Sales tab load/filter |
| `/api/portal/sales/[id]` | `GET` | Invoice detail | Modal click |
| `/api/portal/purchases` | `GET` | Purchases + supplier ledger view | Purchases tab load |
| `/api/portal/returns` | `GET` | Sales & purchase returns | Returns tab load |
| `/api/portal/inventory` | `GET,POST` | Stock & expiry view | Inventory tab load |
| `/api/portal/cash` | `GET` | Cashbook & shifts | Cash tab load |
| `/api/portal/customers` | `GET` | Customer list & balances | Khata tab load |
| `/api/portal/customers/[id]` | `GET,PATCH` | Customer ledger / edit | Modal |
| `/api/portal/suppliers/[id]` | `GET` | Supplier ledger detail | Modal |
| `/api/portal/reports` | `GET,POST` | P&L / financial reports | Reports tab load |
| `/api/portal/alerts` | `GET,POST` | Owner anomaly alerts list/ack | Alerts tab |
| `/api/portal/backups` | `GET` | List cloud backups for license | Backups tab |
| `/api/portal/backups/[id]/download` | `GET` | Generate signed R2 GET URL | Download click (bytes stream from R2, not Vercel) |
| `/api/portal/billing` | `GET` | License billing history & status | Billing view |
| `/api/portal/installations` | `GET` | Connected terminals & mobile seats | Installations tab |
| `/api/portal/profile` | `GET,PATCH` | Owner/pharmacy profile | Settings tab |
| `/api/portal/profile/card-pdf` | `GET` | Generate pharmacy profile PDF card | Button click |
| `/api/portal/branding/logo` | `GET,POST,DELETE` | Manage pharmacy logo | Settings tab |
| `/api/portal/website` | `GET,POST` | Manage storefront & online orders | Website tab + **background poll every `3m→6m→10m`** when storefront exists (`?notifications_only=1`) |

*(Total `/api/portal/**` route files = 28; note `/api/portal/auth/*` = 5 + 23 resource routes.)*

### 5C. Super Admin & Management APIs (`77` routes — NextAuth JWT + `requireSuperAdmin` / Admin)
- **Central Images & Catalog (`2`):**
  - `GET,POST /api/admin/central-images` (`requireSuperAdmin`, `maxDuration=60`, `1,403` hits/23h): Proxies Cloudflare Storefront Worker manage API (`overview`, `library_index` [90s TTL], `medicines`, `submissions`, `discovery_*`, `batch_match`, `bulk_upload_verified`, etc.).
  - `GET,POST /api/admin/master-catalog`: Searches/edits `pk-medicines.json` / Mongo catalog.
- **Infrastructure Monitoring (`2`):**
  - `GET,PATCH /api/admin/infrastructure/cloud-monitor` (`requireSuperAdmin`): MongoDB + R2 + Worker resource monitor.
  - `GET /api/admin/infrastructure/vercel-usage` (`requireSuperAdmin`, `maxDuration=60`, **added in this task**): Read-only collector for Vercel `/metrics/v1` (24h routes, 30m fn/middleware), `/v6/deployments`, plus Hobby limits notice (`Cache-Control: private, no-store`, 5m server cache, 60s refresh cooldown).
- **AI Management (`16`):**
  - `/api/admin/ai/alerts`, `/api/admin/ai/alerts/[id]`, `/api/admin/ai/audit`, `/api/admin/ai/keys`, `/api/admin/ai/keys/[id]`, `/api/admin/ai/keys/[id]/history`, `/api/admin/ai/keys/[id]/test`, `/api/admin/ai/limits`, `/api/admin/ai/limits/[licenseId]`, `/api/admin/ai/limits/[licenseId]/adjust`, `/api/admin/ai/models`, `/api/admin/ai/models/[id]`, `/api/admin/ai/models/sync`, `/api/admin/ai/overview`, `/api/admin/ai/settings`, `/api/admin/ai/usage`.
- **Licenses & Billing Lifecycle (`15`):**
  - `/api/admin/licenses/[id]/adjustments` (`GET,POST`), `backup-secret` (`GET`), `billing` (`PATCH`), `billing-eligibility` (`GET`), `cloud` (`POST`), `cloud-backup` (`POST`), `cloud-services` (`GET,POST`), `fresh-start` (`POST`), `online-orders` (`POST`), `payments` (`GET,POST`), `renew` (`POST`), `renew/preview` (`GET`), `usage` (`GET`), `voucher` (`POST`), `whatsapp` (`GET`).
- **Invoices, Payments & Vouchers (`8`):**
  - `/api/admin/invoices/[id]/pdf` (`GET`), `resend` (`POST`); `/api/admin/payments/[id]/pdf` (`GET`), `resend` (`POST`), `voucher` (`POST`), `/api/admin/payments/statement-pdf` (`GET`); `/api/admin/vouchers/[id]` (`GET`), `email` (`POST`).
- **Data Migration Pipeline (`10`):**
  - `/api/admin/migration` (`GET,POST`), `[id]` (`GET,DELETE`), `analyze` (`POST`), `cancel` (`POST`), `convert` (`POST`), `download` (`GET`), `output` (`PATCH,DELETE`), `restore-key` (`POST`), `pharmacies` (`GET`), `backups/cleanup` (`POST`).
- **Releases, Storage & Storefronts (`10`):**
  - `/api/admin/releases` (`GET,POST`), `[id]` (`PATCH,DELETE`), `[id]/download` (`GET`), `upload-url` (`POST`); `/api/admin/storage` (`GET,PATCH`), `cleanup` (`POST`); `/api/admin/storefronts` (`GET,POST`), `[id]` (`GET,PATCH,POST`), `status` (`GET`); `/api/admin/pos-locations` (`GET,PATCH`).
- **Users, Team, Activity, Backfills & Generic CRUD (`14`):**
  - `/api/admin/activity` (`GET`), `/api/admin/analytics-bootstrap` (`GET`), `/api/admin/backfill-terminals` (`POST`), `/api/admin/portal-users` (`GET,POST`), `[id]` (`PATCH,DELETE`), `[id]/resend-invite` (`POST`), `/api/admin/quick-trial` (`GET,POST,PATCH`), `/api/admin/roles` (`GET,POST,PATCH,DELETE`), `/api/admin/team` (`POST,PATCH,DELETE`), `/api/data/[model]` (`GET,POST,PATCH,DELETE`, `49` hits/23h), `/api/feedbacks/[id]/email` (`POST`), `/api/settings` (`GET,POST`), `/api/upload` (`POST`), `/api/auth/[...nextauth]` (`46` hits/23h).

### 5D. Cron, Internal Webhooks & Public Media (`10` routes)
| Route | Methods | Purpose | Trigger / Auth |
|---|---|---|---|
| `/api/cron/license-renewal-reminders` | `GET` | Daily expiry email reminders + `LicenseBillingPeriod` creation | Vercel Cron `0 2 * * *` (`CRON_SECRET` Bearer) |
| `/api/cron/migration-cleanup` | `GET` | R2 retention & migration sweep (`maxDuration=300`) | Vercel Cron `30 3 * * *` (`CRON_SECRET` Bearer) |
| `/api/cron/whatsapp-alerts` | `GET` | Process up to 30 due retries + daily/weekly/monthly WhatsApp summaries (`maxDuration=60`) | Vercel Cron `0 17 * * *` (`CRON_SECRET` Bearer) |
| `/api/cron/ai-health` | `GET` | AI provider health check (manual/unscheduled) | Manual / external (`CRON_SECRET`) |
| `/api/cron/storage-maintenance` | `GET` | Storage maintenance (unscheduled in `vercel.json`) | Manual / external (`CRON_SECRET`) |
| `/api/internal/storefront/order-invoice-email` | `POST` | Sends customer order confirmation email when storefront order created | `aivrasol-storefront` Worker (`STOREFRONT_INTERNAL_SECRET`) |
| `/api/v1/public/media/[mediaId]` | `GET` | Redirect/serve shared medicine media | Public (legacy/direct) |

*(Exact total: `147` `route.*` files under `src/app/api`.)*

---

## 6. Subsystem Investigations

### 6.1 Cloud Sync (`analytics-sync.ts`, `analytics-bootstrap.ts`, Mobile `analytics-cloud-sync.ts`)
- **Main Desktop POS (`isPrimaryTerminal()` = true when `activation.role !== "client"`):**
  - **Bootstrap (`analytics-bootstrap.ts`):** Version `3` (`CURRENT_ANALYTICS_BOOTSTRAP_VERSION = 3`). Runs once after activation or when server signals `analytics_bootstrap_needed === true`.
  - **Incremental Events (`/api/public/analytics/events`):** Buffered in `AnalyticsOutbox`. Sends immediately when pending queue `≥ 20` (`BATCH_THRESHOLD`), or flushes at most once every **`15m`** (`MAX_DELAY_MS = 15 * 60_000`), max **`50`** events/batch (`MAX_BATCH_SIZE`). Safety timer (`5m`) wakes locally with **0 HTTP requests if queue is empty**. Backoff on failure: `30s → 5m`.
  - **Inventory Snapshot (`/api/public/analytics/snapshot`):** Runs **`10s` after startup** (`STARTUP_SNAPSHOT_DELAY`) and at most every **`30m`** (`SNAPSHOT_INTERVAL = 30 * 60_000`) when inventory/live state changed.
- **Peer Desktop POS (`role === "client"`):**
  - `isPrimaryTerminal()` returns `false`. Peer terminals **do NOT** run `analytics-bootstrap`, **do NOT** upload incremental `analytics/events`, and **do NOT** upload `analytics/snapshot`. Peer terminals sync operational data over local LAN to the Main POS.
- **Mobile App (`aivrasol-mobile/src/services/analytics-cloud-sync.ts`):**
  - Uses same batching philosophy: `BATCH_THRESHOLD = 20`, `MAX_BATCH_SIZE = 50`, `MAX_DELAY_MS = 12 * 60_000` (12m), `SAFETY_INTERVAL_MS = 5m`, `SNAPSHOT_INTERVAL_MS = 30m`, startup delay `12s`.
  - **Potential duplication note:** If a single pharmacy activates both a Main Desktop POS and a standalone Mobile POS, each independent primary device uploads its own stream (`events` + `snapshot`). Notice `analytics-events` uses idempotent event keys per source record, whereas snapshots overwrite server state per terminal/license.
- **Idle vs. Active Request Rate (1 Pharmacy, Cloud Sync Only):**
  - Idle (no transactions, 24h): `0` `/analytics/events` requests (after startup), `0–1` `/analytics/snapshot` (on boot only if dirty; 0 once clean). Observed live 23h total across active deployments: `45` `/analytics/events` + `57` `/analytics/snapshot`.
  - Active busy retail day (10 operating hours, ~200 sales/day): ~`40` `/analytics/events` calls/day (1 every 15m) + ~`20` `/analytics/snapshot` calls/day (1 every 30m) = **~60 analytics requests/day**.

### 6.2 License Polling
- **Configured Intervals (shared between Desktop `license-polling-service.ts` and Mobile `app-store.ts` via `@aivrasol/pos-core`):**
  - Startup check: **`5 seconds`** after boot (`LICENSE_POLL_INITIAL_DELAY_MS = 5000`), with `±10%` jitter in `LicensePollingService`.
  - `active` (`>7 days` remaining): **`6 hours`** (`4` requests/24h continuously running, or ~`2–3`/day across 10–12h shifts + startup).
  - `expiring` (`≤7 days` remaining): **`1 hour`** (`24` requests/day).
  - `grace`: **`30 minutes`** (`48` requests/day).
  - `blocked`: **`45 minutes`** (`32` requests/day).
  - `suspended` / `revoked`: **`60 minutes`** (`24` requests/day).
- **Main vs. Peer vs. Mobile:** Every activated seat (Main, Peer, Mobile) maintains its own `seatId` and runs its own license status poll against `/api/public/license-status` (`84` observed hits in 23h).
- **Server-Side CPU Cost:** Moderate — queries MongoDB `License` + `LicenseSeat`, performs lightweight Ed25519 signing, returns signed JSON payload. Notice if `brandingVersion` increases on server, triggers one extra `GET /api/public/branding`.

### 6.3 Cloud Backup (`backup-coordinator.ts`, `cloud-backup.ts`, `recovery-secret.ts`)
- **Transfer Path (Confirmed):** Backup bytes **do NOT** flow through Vercel.
  1. Main terminal verifies/syncs recovery secret (`GET /api/public/backups/recovery-secret`).
  2. Main terminal requests presigned URL (`POST /api/public/backups/upload-session`) → small JSON to Vercel → MongoDB insert + R2 presign.
  3. Main terminal uploads encrypted `.aivrabak` directly to Cloudflare R2 (`PUT <presigned-url>` → **0 Vercel FOT/CPU**).
  4. Main terminal confirms upload (`POST /api/public/backups/[id]/complete`) → Vercel runs R2 `HeadObject` + retention cleanup.
- **Peer & Mobile:**
  - Peer POS (`role !== "main"`): Skipped at [`backup-coordinator.ts:286-288`](../aivrasol-pos/src/lib/backup-coordinator.ts#L286-L288). Zero Vercel backup calls.
  - Mobile (`aivrasol-mobile/src/services/backup-service.ts`): Purely local `.aivrabak` file export/restore + Capacitor Share (`0` Vercel HTTP calls found).
- **Critical Defect Found — Periodic Timer Bypasses 10-Minute Coalescing Window:**
  - [`backup-coordinator.ts:304`](../aivrasol-pos/src/lib/backup-coordinator.ts#L304) only enforces `elapsedSinceLast < MIN_CLOUD_BACKUP_INTERVAL_MS` (`10 min`) when `triggerType === "continuous"`.
  - `initBackupCoordinator()` runs `evaluateAndRunBackup("periodic")` every **`3 minutes`** (`PERIODIC_CHECK_INTERVAL_MS = 3 * 60 * 1000`).
  - Whenever `db.ts:457` marks `dirty: true` (on any write to products, invoices, purchases, cashbook, operator sessions, settings, etc.), the next 3-minute tick skips the 10-minute guard, hits `recovery-secret`, `upload-session`, uploads to R2, and hits `complete`.
  - **Live Telemetry Proof:** Both 23h data (`126` `recovery-secret`, `124` `upload-session`, `123` `complete`) and Dec 1 1h minute buckets (`09:14Z` and `09:17Z`, 1 hit each to all 3 endpoints) confirm full backup cycles executing every **3 minutes**.

### 6.4 Owner Portal (`src/app/portal/**`)
- **Verified Observed Traffic (23h):** Portal page routes accumulated `~226` requests (`/portal/purchases` `43`, `/portal/returns` `38`, `/portal/sales` `38`, `/portal/reports` `37`, `/portal/cash` `32`, `/portal/khata` `28`, `/portal/dashboard` `12`, `/portal/inventory` `10`, `/portal/alerts` `6`, `/portal/login` `4`) plus portal APIs (`/api/portal/overview` `20`, `/api/portal/dashboard/trends` `14`, `/api/portal/auth/me` `12`, `/api/portal/website` `9`, `/api/portal/sales` `7`, auth/cash `11`).
- **Polling Behavior:**
  - `portal/dashboard/page.tsx:44` auto-polls overview + trends every **`5 minutes`** (`POLL_INTERVAL_MS = 5 * 60 * 1000`) while the browser tab is visible.
  - `portal/layout.tsx:397-445` polls `/api/portal/website?notifications_only=1` with exponential idle backoff (**`3m → 6m → 10m`**) and automatically stops (`stopped = true`) if the pharmacy has no storefront (`!json.exists`).
  - `Cache-Control: private, no-store` set on all `/portal/*` responses in `proxy.ts` disables CDN caching (intentionally, for tenant isolation), which causes every Next.js `<Link>` hover/viewport prefetch across sidebar links (`/portal/purchases`, `/sales`, `/returns`, `/reports`, etc.) to execute SSR/RSC + `proxy.ts` JWT verification.

### 6.5 WhatsApp Alerts
- **POS Side (`whatsapp-alerts.ts`):** Offline-first outbox; emits **0 HTTP requests when idle** or disconnected (`not_configured` / `disconnected`). Critical events coalesce over `2.5s`; normal events batch at `≥10` events or `12 min` (`MAX_DELAY`).
- **Server Side (`src/lib/whatsapp/service.ts` + `/api/cron/whatsapp-alerts`):** Cron executes once daily at `17:00 UTC` (22:00 PKT), processes up to 30 due retries (`RETRY_DELAYS_MS = [1m, 5m, 15m, 60m]`, `maxAttempts = 4`) and evaluates scheduled daily/weekly/monthly summaries. Minimal footprint (`1` cron run/day + `15` `settings` calls/23h).

### 6.6 Central Image Library (`/api/admin/central-images`)
- **Verified 23h Load:** **`1,403` requests** (**44.8%** of all `mediqoo` traffic), peaking at `1,012` requests in the `10:00Z` hour.
- **Verified 30m CPU/FOT Cost:** `4` calls consumed `1,840 ms` Active CPU (`460 ms`/call), `1,926 ms` avg wall duration, and `1.13 MB` FOT (`~283 KB`/call).
- **Root Cause:** Strictly manual Super Admin tooling (`central-images/page.tsx`): tab mounts issue parallel `view=` fetches (`overview`, `library_index`, `submissions`, `discovery_overview`, `discovery_queue`, `medicines`), bulk ZIP ingestion uploads chunks of 10 with retries, and `batch_match` loops sequentially. Only `view=library_index` uses the 90s in-memory cache in `route.ts`. Because Active CPU bills on runtime execution while awaiting the proxied Cloudflare Worker response if work overlaps, heavy bulk matching noticeably consumes the monthly `4h` Hobby Active CPU pool.

### 6.7 Online Stores (`aivrasol-storefront`)
- **Architecture:** Storefront rendering, product search (`SmartSearchBar`), R2 medicine images, stock checks, checkout, and Mobile order inbox polling (`ONLINE_ORDER_POLL_INTERVAL_MS = 3m` in `aivrasol-mobile`) execute on Cloudflare Workers + D1 + R2.
- **Vercel Interaction:** Only `POST https://mediqoo.vercel.app/api/internal/storefront/order-invoice-email` (`public-routes.ts:2362`) touches Vercel, triggered solely when an online customer places an order requiring invoice email delivery. Minimal impact.

### 6.8 Middleware & ISR
- **Middleware (`src/proxy.ts`):** `matcher` runs on every non-static request (`/((?!_next/static|_next/image|favicon.ico).*)`), invoking `getToken()` (NextAuth JWT) or `jwtVerify()` (jose) even for static files in `public/` or sidebar RSC `<Link>` prefetches — producing `33` middleware runs per `7` serverless invocations (`430 ms` CPU in 30m) and `79` runs (`1,040 ms` CPU) in the Dec 1 30m check.
- **ISR (`18K` reads / `1.6K` writes in 30d screenshot):** [`src/app/page.tsx`](src/app/page.tsx) sets `export const revalidate = 60` (`60` seconds!). Any bot, crawler, uptime ping, or landing visit exceeding 60s triggers ISR regeneration (write) + edge cache read. Meanwhile `/download/page.tsx` uses `export const dynamic = "force-dynamic"`.

---

## 7. Potential Resource Waste Summary (Recommendations — Not Implemented)

| Priority | File / Component | Observed Behavior | Supporting Evidence | Estimated Impact | Safe Improvement Suggestion | Change Risk |
|---|---|---|---|---|---|---|
| **Critical** | [`aivrasol-pos/src/lib/backup-coordinator.ts`](../aivrasol-pos/src/lib/backup-coordinator.ts#L304) | `triggerType === "periodic"` (3m timer) bypasses `MIN_CLOUD_BACKUP_INTERVAL_MS` (`10m`), uploading full backup + hitting 3 Vercel APIs every 3m while transactions occur | Live telemetry `09:14Z` & `09:17Z` hits; `373` backup hits/23h | **3×–20×** excess backup invocations; catastrophic at 100 pharmacies | Enforce `elapsedSinceLast < MIN_CLOUD_BACKUP_INTERVAL_MS` for `"periodic"` too; check `navigator.onLine` before hitting `recovery-secret` unless upload is actually due | **Low** (restores intended 10–15m coalescing design) |
| **High** | [`src/app/api/admin/central-images/route.ts`](src/app/api/admin/central-images/route.ts) & [`page.tsx`](src/app/%28authenticated%29/central-images/page.tsx) | Uncached Worker proxies (`overview`, `discovery_*`, `medicines`) + chunk-10 bulk loops | `1,403` hits/23h; `~460ms` CPU & `~283KB` FOT/call | Largest single Active CPU & FOT consumer during admin sessions | Cache `overview` & `discovery_overview` for 60s; have Admin browser upload/query Cloudflare Worker via signed token or larger batch sizes (`25–50`) | **Low–Med** |
| **High** | [`src/proxy.ts`](src/proxy.ts#L151-L153) | Middleware matches `public/` assets & unauthenticated paths; runs `33`–`79` times per 30m | `mw29mCpu`: `430ms`–`1,040ms` per 30m | ~`30–50+ min`/month Active CPU burned on NextAuth/JWT checks + prefetch storms | Exclude public assets (`.png`, `.svg`, `.ico`, `.txt`, `manifest`), `/api/public/*`, `/api/updates/*`, and disable aggressive `prefetch` on rarely visited admin sidebar links | **Medium** (must verify `/portal/*` & `/api/portal/*` cookie auth stays enforced) |
| **Medium** | [`src/app/page.tsx`](src/app/page.tsx#L10) | `export const revalidate = 60` regenerates landing page every 60s on traffic/bots | Screenshot shows `18K` ISR reads & `1.6K` ISR writes / 30d | Unnecessary ISR writes & origin renders on static marketing page | Increase `revalidate = 3600` (1h) or `86400` (24h) since landing copy rarely changes | **Low** |
| **Medium** | [`src/app/portal/dashboard/page.tsx`](src/app/portal/dashboard/page.tsx#L44) | Auto-polls `/api/portal/overview` + `trends` every `5m` while portal tab stays visible | Code constant + `34` combined calls in 23h | Scales linearly with open Owner tabs at 100 pharmacies | Keep manual refresh + stale-while-revalidate or extend auto-poll to `10–15m` | **Low** |
| **Low** | [`src/app/api/public/backups/recovery-secret`](src/app/api/public/backups/recovery-secret/route.ts) | Checked on every dirty periodic run via DB lookup | `126` hits/23h | Extra MongoDB round-trip before every upload session | Cache verified `hasRecoverySecret` flag in POS settings once confirmed | **Low** |

---

## 8. Capacity Analysis: Scaling from 10 to 200 Active Pharmacies

Assumptions derived from verified code intervals (10-hour active operating day per pharmacy, 1 Main POS + avg 1 Peer POS + 0.5 active Mobile POS, 0.3 average open Owner Portal hours/day/pharmacy, 30 days/month):

### Per-Pharmacy Baseline (Expected Requests to Vercel / Day)
1. **Desktop Main POS (Current Buggy 3m Backup):**
   - License poll (`6h` active): `~3/day`
   - Updater (`4h`): `~3/day`
   - Analytics (`15m` events + `30m` snapshot during 10h): `~40 + 20 = 60/day`
   - Backups *(if active writes occur every ≤3m over 10h)*: up to `200 cycles × 3 calls = 600/day` (**Bug Case**) vs. `~40 cycles × 2 calls = 80/day` if fixed to 15m without redundant `recovery-secret` GETs (**Fixed Case**).
   - Realistic average active pharmacy today (intermittent bursts): ~`120–200` backup calls/day + `~66` telemetry/license = **~190–270 req/day/pharmacy** (**Current**), dropping to **~90–140 req/day** (**Fixed**).
2. **Each Peer POS + Active Mobile POS:**
   - Peer POS: License (`~3/day`) + Updater (`~3/day`) = **`~6 req/day`**.
   - Mobile POS (standalone active): License (`~3/day`) + Analytics (`12m` events + `30m` snapshot = `~70/day`) = **`~73 req/day`**.
3. **Owner Portal & Storefront Emails:**
   - Avg owner session + 5m dashboard polls + online order checks: **`~20–30 req/day/pharmacy`**.

### Monthly Projection Scenarios (Using Current vs. Fixed Backup Cadence)

| Active Pharmacies | Daily Requests (Current Unfixed) | Monthly Requests (Current Unfixed) | Daily Requests (Fixed 15m Backup) | Monthly Requests (Fixed) | Est. Active CPU / Month (Current → Fixed, ~`120–180ms` avg fn) | Hobby Plan Verdict |
|---|---|---|---|---|---|---|
| **10** | `2,500 – 3,500` | `75K – 105K` | `1,300 – 1,800` | `39K – 54K` | `~3.5 – 5.2 hrs` → `~1.8 – 2.5 hrs` *(plus Admin usage)* | **Tight on CPU** (already 69% CPU today with manual Admin use) |
| **25** | `6,250 – 8,750` | `188K – 263K` | `3,250 – 4,500` | `98K – 135K` | **Exceeds 4h Hobby CPU limit** | **Vercel Pro Recommended** |
| **50** | `12,500 – 17,500` | `375K – 525K` | `6,500 – 9,000` | `195K – 270K` | `~15+ hrs` current / `~7–10 hrs` fixed | **Requires Vercel Pro** (`40 hrs` Fluid Active CPU included) |
| **100** | `25,000 – 35,000` | `750K – 1.05M` *(Peak worst-case `2M+`)* | `13,000 – 18,000` | `390K – 540K` | `~30+ hrs` current / `~14–20 hrs` fixed | **Requires Vercel Pro** + backup fix + MongoDB M10+ connection pooling |
| **200** | `50,000 – 70,000` | `1.5M – 2.1M` | `26,000 – 36,000` | `780K – 1.08M` | `~60+ hrs` current / `~28–40 hrs` fixed | **Vercel Pro + Pro Compute/Usage** (approaching Pro `1M` base fn included at unfixed rate) |

*Note: Active CPU estimation assumes ~`150–250ms` Active CPU per API call depending on MongoDB cold-connection TLS overhead; actual FOT on `100` pharmacies remains moderate (~`2–5 GB/mo` excluding heavy `/central-images` proxying) provided backups stay direct-to-R2.*

---

## 9. Super Admin Read-Only Monitoring Dashboard Implemented

To fulfill Objective 2 without disturbing any operational code:
- **Collector (`src/lib/infrastructure/vercel-usage.ts`):** Server-side only; authenticates using `VERCEL_API_TOKEN` and `VERCEL_TEAM_ID`, scoped strictly to project `prj_67Fu556MALBwUvWes6g42mYEftwl` via `POST https://api.vercel.com/metrics/v1`. Enforces 5-minute response cache and 60-second manual refresh cooldown. Clearly marks Hobby-restricted 30-day metrics as `"Unavailable"` with links to the official Vercel Dashboard (`https://vercel.com/abdulrehmancs537-7854s-projects/~/usage`).
- **API Route (`src/app/api/admin/infrastructure/vercel-usage/route.ts`):** Protected by `requireSuperAdmin(req)`, sets `Cache-Control: private, no-store, no-cache, must-revalidate`.
- **UI Page (`src/app/(authenticated)/infrastructure/vercel-usage/page.tsx`) & Sidebar (`src/components/app-sidebar.tsx`):** Added **Infrastructure → Vercel Usage** (`/infrastructure/vercel-usage`). Zero auto-polling loops (manual **Refresh** button only); zero secret exposure in client bundle.
