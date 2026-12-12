# EventCraft — Event Management & Registration Platform

Full-stack multi-tenant event management, no-code landing page builder, dynamic form registration, atomic ticketing, QR verification pass, and platform moderation system built on the **MERN** stack for the **Addon Shareware Private Limited** take-home hiring assignment.

---

## Table of Contents

1. [Project Overview](#1-project-overview)
2. [Tech Stack & Architecture Decisions](#2-tech-stack--architecture-decisions)
3. [Modules Breakdown (Modules 1–11)](#3-modules-breakdown-modules-111)
4. [Repository Structure](#4-repository-structure)
5. [Local Setup & Environment Configuration](#5-local-setup--environment-configuration)
6. [Database Schema & ER Diagram](#6-database-schema--er-diagram)
7. [Seeded Test Credentials](#7-seeded-test-credentials)
8. [API Endpoints Reference](#8-api-endpoints-reference)
9. [Security & Performance Architecture](#9-security--performance-architecture)
10. [Features Completed, Scoped / Skipped & Known Issues](#10-features-completed-scoped--skipped--known-issues)
11. [Assumptions Made](#11-assumptions-made)
12. [Free Cloud Deployment Guide (Vercel + Render + MongoDB Atlas)](#12-free-cloud-deployment-guide-vercel--render--mongodb-atlas)
13. [Verification & Test Commands](#13-verification--test-commands)
14. [Submission Links](#14-submission-links)

---

## 1. Project Overview

**EventCraft** allows organizations to register, manage their event portfolio, customize a public landing page without writing code, define arbitrary participant registration forms, configure capacity-capped free ticket tiers, publish events to a clean readable URL (`/event/:slug`), issue downloadable PNG QR passes with email confirmations, monitor live registration analytics, and export sanitized CSV rosters. It also includes a separate **Platform Admin Panel** (Bonus Module 10) for cross-tenant organization lifecycle control and event moderation.

---

## 2. Tech Stack & Architecture Decisions

| Layer | Technology | Rationale |
| --- | --- | --- |
| **Frontend** | **React 19** (`^19.2.8`), **React Router** (`^8.4.0`), **Vite** (`^8.3.0`), **Axios** (`^1.20.0`), **SCSS** (`^1.105.1`) | Component isolation per domain feature (`Auth`, `Dashboard`, `Events`, `LandingBuilder`, `FormBuilder`, `Tickets`, `PublicEvent`, `Admin`), route/tab code-splitting via Vite manual chunks, zero heavy UI-framework overhead, and GPU-composited animations via design-token SCSS. |
| **Backend** | **Node.js**, **Express 5** (`^5.2.1`), **CommonJS** | Lightweight REST API with async error handling, modular router → controller → service → validator separation, cookie & header authentication, and minimal runtime footprint. |
| **Database** | **MongoDB + Mongoose 9** (`^9.0.0`) | Explained below. |
| **Validation & Security** | **Zod 4** (`^4.6.7`), **`bcryptjs`** (`^3.0.3`), **`jsonwebtoken`** (`^9.0.3`), **`cookie-parser`** (`^1.4.7`), **CORS**, custom sanitization & rate-limiting middlewares | Strict client-and-server schema validation, salted password hashing (12 rounds), `HttpOnly` JWT cookies with server-side SHA-256 token blacklisting, CSRF origin guards, and magic-byte image inspection (`multer` memory storage). |
| **Email & QR Passes** | **`nodemailer`** (`^10.6.6`), **`qrcode`** (`^1.5.4`), Gmail REST API (`443`) | Primary **Gmail OAuth2 REST API over HTTPS (`port 443`)** with `multipart/related` root MIME for inline QR passes (immune to cloud SMTP port blocks), automatic IPv4 SMTP fallback, and zero-config JSON preview fallback in dev; generates scannable QR verification passes (`/ticket/:registrationId`). |
| **Testing** | Native **`node --test`** + **`mongodb-memory-server`** (`^12.0.0`) | Isolated, deterministic integration suites across all 10 modules plus a dedicated security hardening suite without polluting local or cloud databases. |

### Why MongoDB (NoSQL) Instead of a Relational Database?

EventCraft combines **strict multi-tenant invariants** (unique ticket caps, unique org emails, non-overlapping event slugs) with **highly polymorphic per-event schemas**:

1. **Dynamic No-Code Landing Pages (`events.landingPageConfig`)**: Each event stores a nested JSON configuration combining template IDs (`editorial-warm`, `summit-split`), theme/font presets, highlights, and an arbitrarily ordered array of heterogeneous section objects (`about`, `schedule`, `speakers`, `sponsors`, `venue`, `faqs`, `contact`). Representing this in SQL would require either rigid JSONB blobs anyway or 7+ separate normalized tables with expensive join assembly on every public page load.
2. **Dynamic Registration Schemas (`events.formFields`) & Answers (`registrations.submittedData`)**: Organizers define custom form schemas at runtime (different field labels, types, select options, numeric bounds, and string lengths per event). Storing per-event field definitions and attendee `submittedData` as BSON documents eliminates brittle Entity-Attribute-Value (EAV) pivot tables and avoids `ALTER TABLE` schema migrations while keeping core relational references (`organizationId`, `eventId`, `ticketCategoryId`) indexed for fast aggregation and CSV exports.
3. **Atomic Concurrency with Indexed Relational Lookups**: High-contention seat reservation uses atomic conditional `$inc` queries paired with indexed `ticketCategories` and `registrations` collections, giving ACID-safe single-document seat guarantees alongside schema flexibility.

---

## 3. Modules Breakdown (Modules 1–11)

The codebase is built modularly to match the hiring assignment specification end to end:

| Module | Priority | Capabilities Implemented | Key Backend Files | Key Frontend Files |
| --- | --- | --- | --- | --- |
| **1. Organization Auth & Isolation** | Core | Org sign-up (name, email, phone, password, magic-byte validated logo upload, description), login, logout (SHA-256 token blacklist), `HttpOnly` JWT cookie auth, and strict server-side org isolation. | `auth.controller.js`, `auth.validator.js`, `auth.middleware.js`, `ownership.middleware.js` | `Auth/pages/Login.jsx`, `Auth/pages/Register.jsx`, `Auth/auth.context.jsx`, `Auth/components/Protected.jsx` |
| **2. Organization Dashboard** | Core | Portfolio KPIs (total events, active published events, total registrations), Live Events default view + Past & Upcoming toggle tabs, recent registrations feed, and quick Create Event launchpad. | `dashboard.controller.js`, `dashboard.routes.js` | `Dashboard/pages/DashboardPage.jsx`, `Dashboard/dashboard.api.js` |
| **3. Event Creation & Media** | Core + Bonus | Event creation & editing (title, description, category, date, start/end time, `offline` / `online` / `hybrid` mode, venue/link, organizer & contact fields), banner & logo upload, plus **Bonus** multi-image gallery & promo video link. | `event.controller.js`, `event.validator.js`, `slug.service.js`, `upload.middleware.js` | `Events/pages/CreateEventPage.jsx`, `Events/components/EventDetailsTab.jsx`, `GalleryMediaUploader.jsx` |
| **4. Landing Page Builder** | Core *(Most Important)* | Zero-code visual page builder with **2 templates** (`editorial-warm`, `summit-split`), **5 color palettes**, **3 font presets**, customizable hero & highlight badges, **7 section types** (`about`, `schedule`, `speakers`, `sponsors`, `venue`, `faqs`, `contact`), section toggle/remove/Up-Down reorder, custom banner/logo upload, and live modal preview. | `builder.controller.js`, `builder.validator.js` | `LandingBuilder/components/LandingBuilderTab.jsx`, `SectionItemEditor.jsx`, `LandingPageRenderer.jsx` |
| **5. Dynamic Form Builder** | Core + Bonus | Configurable registration fields per event: mark mandatory/optional, reorder fields, custom options for `dropdown`/`radio`/`checkbox`, plus `short_text`, `long_text`, `email`, `phone`, `number`, `date`, optional custom min/max length & number range rules, and **Bonus** `file` field schema. Shared client+server validator runs on live submission. | `form.controller.js`, `form.validator.js` | `FormBuilder/components/FormBuilderTab.jsx`, `DynamicFormRenderer.jsx`, `FormBuilder/utils/validateForm.js` |
| **6. Ticket Categories & Capacity** | Core | Multiple complimentary ticket categories per event, per-tier `quantity` caps, global event `maxCapacity`, optional registration start/end dates, live seat counters, and atomic seat reservation (`$inc` conditional lock) preventing overbooking races. | `ticket.controller.js`, `ticket.validator.js`, `ticket.service.js` | `Tickets/components/TicketsTab.jsx` |
| **7. Publishing & Public Link** | Core | Readable collision-safe public URL (`/event/:slug`), public `/events` directory (Live Events vs Past & Upcoming toggle), publish readiness validation, publish / unpublish (`draft`) / close registrations / cancel state machine, and anonymous access blocking for `draft`, `takedown`, or inactive orgs. | `event.controller.js`, `publicEvent.controller.js` | `Events/pages/EventManagePage.jsx`, `PublicEvent/pages/PublicEventPage.jsx`, `PublicEventsDirectoryPage.jsx` |
| **8. Participant Registration & QR** | Core + Bonus | Anonymous participant registration saving all dynamic `submittedData`, unique `EVT-YYYY-HEX` ID, duplicate `(eventId, email/phone)` guard, server `_hp_website` spam check, confirmation screen, confirmation email (Gmail REST HTTPS / IPv4 SMTP / dev JSON fallback), and **Bonus** downloadable PNG QR ticket + live `/ticket/:registrationId` pass page. | `registration.controller.js`, `email.service.js`, `qr.service.js`, `email.templates.js` | `PublicEvent/components/PublicRegistrationFormCard.jsx`, `RegistrationConfirmation.jsx`, `PublicEvent/pages/TicketPassPage.jsx` |
| **9. Event Management Dashboard** | Core + Bonus | Per-event management hub featuring live `$facet` analytics (total registrations, remaining seats, tier fill breakdown, **Bonus** registrations-over-time bar chart), ReDoS-safe search (`name`, `email`, `phone`, `registrationId`), category/date filters, detail modal, formula-safe CSV export, and event lifecycle actions. | `management.controller.js`, `event.controller.js` | `Events/components/AnalyticsOverviewTab.jsx`, `ParticipantsTab.jsx`, `Events/pages/EventManagePage.jsx` |
| **10. Platform Admin Panel** | Bonus | Separate `/admin/login` RBAC authentication, platform-wide KPI overview, organization activate/deactivate enforcement (suspending logins & hiding org public pages), and event `takedown` / restore moderation. | `admin.controller.js`, `admin.middleware.js`, `admin.validator.js` | `Admin/pages/AdminLoginPage.jsx`, `Admin/pages/AdminDashboardPage.jsx` |
| **11. UI / UX** | Applies to All | Responsive `320px`–`1440px+` editorial layout, Light/Dark theme persistence, GPU-composited scroll reveals, skeleton/empty states, ARIA focus-trapped modals, and synchronized client/server validation feedback. | Global validation & structured JSON errors across all endpoints | `styles/`, `components/`, `hooks/useMotion.js`, `context/` |

---

## 4. Repository Structure

```text
.
├── .gitignore
├── README.md
├── Backend/
│   ├── .env.example
│   ├── package.json
│   ├── server.js
│   ├── uploads/                    # Local validated UUID image uploads (.gitkeep tracked)
│   ├── src/
│   │   ├── app.js                  # Express 5 app, CORS, CSRF cookie guard, headers, rate limiters
│   │   ├── config/
│   │   │   └── database.js         # Mongoose connection setup
│   │   ├── controllers/            # Auth, Dashboard, Event, Builder, Form, Ticket, Registration, Management, Admin
│   │   ├── middlewares/            # auth, requireAdmin, verifyEventOwnership, sanitize, upload, rateLimit
│   │   ├── models/                 # Organization, Event, TicketCategory, Registration, TokenBlacklist, UploadAsset
│   │   ├── routes/                 # /auth, /dashboard, /events, /public, /uploads, /admin
│   │   ├── services/               # email (OAuth2/SMTP/JSON), qr, ticket (atomic seat lock), seed
│   │   ├── templates/              # Ticket confirmation HTML & plain-text email templates
│   │   ├── utils/                  # security helpers (text/URL/media sanitization, magic bytes)
│   │   └── validators/             # Zod schemas (auth, event, builder, form, ticket, admin)
│   └── tests/                      # 11 integration & security suites (node --test)
└── Frontend/
    ├── .env.example
    ├── package.json
    ├── vite.config.js              # Security headers, code splitting, /api & /uploads proxy
    ├── public/                     # Static auditorium/banner assets
    └── src/
        ├── App.jsx
        ├── app.routes.jsx          # Client routes + lazy route bundles
        ├── style.scss              # Global layout & responsive shell styles
        ├── styles/                 # Tokens, theme variables, animations, base components
        ├── components/             # Shared UI controls, icons, modals, CountUpNumber, Reveal
        ├── context/                # Platform toast/theme context
        ├── hooks/                  # Scroll reveal, accessibility modal focus trap, counters
        ├── services/               # Shared Axios client, presets/templates metadata
        ├── utils/                  # Client validation, magic-byte check, spotlight helpers
        └── features/
            ├── Auth/               # Login, Register, Protected route guard, AuthContext
            ├── Dashboard/          # Organization KPIs, Live vs Past & Upcoming tabs, recent registrations
            ├── Events/             # CreateEventPage, EventManagePage, AnalyticsOverviewTab, ParticipantsTab
            ├── LandingBuilder/     # No-code LandingBuilderTab, SectionItemEditor, LandingPageRenderer
            ├── FormBuilder/        # Dynamic FormBuilderTab, DynamicFormRenderer, validateForm
            ├── Tickets/            # Ticket tiers & window manager (TicketsTab)
            ├── PublicEvent/        # PublicEventsDirectoryPage (/events), PublicEventPage (/event/:slug), TicketPassPage (/ticket/:id)
            └── Admin/              # AdminLoginPage (/admin/login), AdminDashboardPage (/admin)
```

---

## 5. Local Setup & Environment Configuration

### Prerequisites

- **Node.js** v20+ (tested with Node native `--test` runner and Vite 8)
- **npm** v10+
- **MongoDB** (local Community Server / MongoDB Compass or MongoDB Atlas cluster URI)

### Step 1: Clone & Install Dependencies

```bash
git clone https://github.com/eleshkapri/Event-Management-Registration-Platform.git
cd "Event Management & Registration Platform (Addon Shareware)"

# Install Backend dependencies
cd Backend
npm install

# Install Frontend dependencies
cd ../Frontend
npm install
```

### Step 2: Configure Environment Files

Copy each `.env.example` to `.env` (never commit `.env` files; both `Backend/.env` and `Frontend/.env` are excluded in `.gitignore`).

#### Backend (`Backend/.env` from [`Backend/.env.example`](Backend/.env.example))

```env
PORT=3000
MONGO_URI=mongodb+srv://<username>:<password>@cluster.mongodb.net/eventcraft_db
JWT_SECRET=replace_with_a_long_random_secret_key
CLIENT_URL=http://localhost:5173
# Optional deployed frontend base URL for QR pass links (automatically uses Wi-Fi LAN IP when running locally)
# PUBLIC_URL=https://your-deployed-app.vercel.app
UPLOAD_DIR=uploads

# Gmail OAuth2 Mailing System (supports GOOGLE_* or EMAIL_USER/CLIENT_ID keys)
GOOGLE_USER=your_gmail@gmail.com
GOOGLE_CLIENT_ID=your_google_oauth_client_id
GOOGLE_CLIENT_SECRET=your_google_oauth_client_secret
GOOGLE_REFRESH_TOKEN=your_google_oauth_refresh_token
EMAIL_FROM="EventCraft <your_gmail@gmail.com>"

# Optional SMTP fallback (used only if Gmail OAuth2 keys above are not configured)
# SMTP_HOST=smtp.gmail.com
# SMTP_PORT=587
# SMTP_USER=your_gmail@gmail.com
# SMTP_PASS=your_16_char_gmail_app_password
```

> **Note on optional Backend flags**:
> - If neither Gmail OAuth2 nor `SMTP_*` keys are configured in development, Nodemailer safely drops into **JSON transport mode** (`email.service.js`) so registrations, confirmation views, and QR downloads still work without crashing.
> - Optional deployment flags supported in `Backend/src`: `CORS_ORIGINS` (comma-separated allowed origins), `FRONTEND_URL`, `TRUST_PROXY=true`, `DISABLE_DEV_SEED=true`, `ADMIN_EMAIL`, and `ADMIN_PASSWORD`.

#### Frontend (`Frontend/.env` from [`Frontend/.env.example`](Frontend/.env.example))

```env
# Optional deployed API base URL (in local development Vite proxies /api and /uploads automatically)
# VITE_API_URL=https://api.your-domain.com
```

For local development, leaving `VITE_API_URL` commented out lets Vite dev server (`Frontend/vite.config.js`) proxy `/api` and `/uploads` cleanly to `http://127.0.0.1:3000`.

### Step 3: Start Development Servers

Run Backend and Frontend in separate terminals:

```bash
# Terminal 1 — Backend API (http://localhost:3000)
cd Backend
npm run dev
```

```bash
# Terminal 2 — Frontend Vite App (http://localhost:5173)
cd Frontend
npm run dev
```

On first startup (unless `DISABLE_DEV_SEED="true"`), `seed.service.js` automatically seeds the demo organization, 5 sample events (`techfest-2027` live 250-seat summit, `cloud-api-forum-2027` live 81-seat hybrid forum, `observability-devops-summit-2027` upcoming coming-soon summit, `web-accessibility-workshop-2027` draft, and `mongodb-api-bootcamp-2026` past), ticket categories, sample registrations, and the platform admin account (if no admin exists yet).

---

## 6. Database Schema & ER Diagram

EventCraft uses **6 MongoDB collections** defined under `Backend/src/models/`:

```mermaid
erDiagram
    ORGANIZATIONS ||--o{ EVENTS : "creates & owns"
    ORGANIZATIONS ||--o{ REGISTRATIONS : "receives"
    ORGANIZATIONS ||--o{ UPLOAD_ASSETS : "owns media"
    EVENTS ||--o{ TICKET_CATEGORIES : "offers tiers"
    EVENTS ||--o{ REGISTRATIONS : "collects"
    TICKET_CATEGORIES ||--o{ REGISTRATIONS : "allocates seat"

    ORGANIZATIONS {
        ObjectId _id PK
        string name
        string email UK
        string phone
        string password "bcrypt hash (select: false)"
        string logoUrl
        string description
        string role "org | admin"
        boolean isActive
        date createdAt
        date updatedAt
    }

    EVENTS {
        ObjectId _id PK
        ObjectId organizationId FK
        string slug UK
        string name
        string description
        string category
        string date
        string startTime
        string endTime
        string mode "offline | online | hybrid"
        string venue
        string meetingLink
        string organizerDetails
        string contactEmail
        string contactPhone
        string bannerUrl
        string logoUrl
        string_array galleryImages
        string promoVideoUrl
        string status "draft | published | closed | cancelled | takedown"
        string registrationStartDate
        string registrationEndDate
        number maxCapacity
        number claimedCount
        json_object landingPageConfig "Template, theme, font, and ordered sections"
        json_array formFields "Dynamic field definitions and rules"
        date createdAt
        date updatedAt
    }

    TICKET_CATEGORIES {
        ObjectId _id PK
        ObjectId eventId FK
        string name
        string description
        number quantity
        number registeredCount
        number order
        date createdAt
        date updatedAt
    }

    REGISTRATIONS {
        ObjectId _id PK
        string registrationId UK "EVT-YYYY-HEX"
        ObjectId eventId FK
        ObjectId organizationId FK
        ObjectId ticketCategoryId FK
        string ticketCategoryName
        string participantName
        string participantEmail
        string participantPhone
        string participantPhoneNormalized
        object submittedData "Dynamic form answers"
        string status "confirmed | cancelled"
        date createdAt
        date updatedAt
    }

    TOKEN_BLACKLISTS {
        ObjectId _id PK
        string token UK "SHA-256 digest of revoked JWT"
        date expiresAt "MongoDB TTL index (expireAfterSeconds: 0)"
        date createdAt
    }

    UPLOAD_ASSETS {
        ObjectId _id PK
        string filename UK "UUID.(png|jpg|webp)"
        ObjectId organizationId FK
        date createdAt
    }
```

### Key Indexes

- **`organizations`**: Unique `email`.
- **`events`**: Unique `slug`; `organizationId`; `status`; compound `{ organizationId: 1, date: 1 }`, `{ organizationId: 1, status: 1 }`, `{ createdAt: -1 }`.
- **`ticketCategories`**: `{ eventId: 1, order: 1 }`.
- **`registrations`**: Unique `registrationId`; compound `{ organizationId: 1, createdAt: -1 }`, `{ eventId: 1, participantEmail: 1 }`, `{ eventId: 1, createdAt: -1 }`, `{ eventId: 1, ticketCategoryId: 1 }`, `{ eventId: 1, status: 1, participantEmail: 1 }`, `{ eventId: 1, status: 1, participantPhoneNormalized: 1 }`.
- **`tokenBlacklists`**: Unique `token`; TTL index `{ expiresAt: 1 }` with `expireAfterSeconds: 0`.
- **`uploadAssets`**: Unique `filename`; indexed `organizationId`.

---

## 7. Seeded Test Credentials

Seeded automatically on startup by `Backend/src/services/seed.service.js` (unless `DISABLE_DEV_SEED=true`):

| Role | Login Route | Email | Password | Notes |
| --- | --- | --- | --- | --- |
| **Organization Account** | `/login` | `hello@northstarforum.in` | `Northstar@2027` | *Northstar Engineering Forum* — preloaded with 2 live events (`techfest-2027` [250 seats], `cloud-api-forum-2027` [81 seats]), 1 upcoming coming-soon event (`observability-devops-summit-2027`), `web-accessibility-workshop-2027` (draft), and `mongodb-api-bootcamp-2026` (past/closed) plus sample registrations. |
| **Platform Admin** | `/admin/login` | `admin@eventcraft.in` | `AdminCraft@2027` | Configurable via `ADMIN_EMAIL` / `ADMIN_PASSWORD`. Set `DISABLE_DEV_SEED=true` to turn off demo seeding in production. |

You can also create a fresh organization account at `/register` and test full multi-tenant isolation immediately.

---

## 8. API Endpoints Reference

All API routes are mounted under `/api` (`Backend/src/app.js`).

### Health & Auth (`/api/health`, `/api/auth`)

| Method | Endpoint | Auth | Purpose |
| --- | --- | --- | --- |
| `GET` | `/api/health` | Public | Health check (`{ status: "ok", stage: "module-10-admin" }`) |
| `POST` | `/api/auth/register` | Public (rate-limited) | Organization sign-up (`multipart/form-data` with optional `logo` image), sets `HttpOnly` JWT cookie |
| `POST` | `/api/auth/login` | Public (rate-limited) | Organization login, validates `isActive`, issues JWT cookie |
| `POST` | `/api/auth/logout` | Cookie / Bearer | Blacklists SHA-256 token hash in `tokenBlacklists` and clears session cookie |
| `GET` | `/api/auth/get-me` | `authOrganization` | Returns current authenticated organization profile |

### Organization Dashboard & Events (`/api/dashboard`, `/api/events`, `/api/uploads`)

| Method | Endpoint | Auth & Ownership | Purpose |
| --- | --- | --- | --- |
| `GET` | `/api/dashboard/summary` | `authOrganization` | KPI totals, upcoming vs past events, and recent registrations for logged-in org |
| `GET` | `/api/events` | `authOrganization` | List events owned by the organization |
| `POST` | `/api/events` | `authOrganization` | Create event with unique slug, default sections/form, and starter ticket tiers |
| `GET` | `/api/events/:id` | `authOrganization` + `verifyEventOwnership` | Fetch single owned event details & ticket categories |
| `PATCH` | `/api/events/:id` | `authOrganization` + `verifyEventOwnership` | Update core event metadata, venue/link, and media |
| `PATCH` | `/api/events/:id/status` | `authOrganization` + `verifyEventOwnership` | Publish, unpublish (`draft`), `closed`, or `cancelled` transition (with publish readiness checks) |
| `DELETE` | `/api/events/:id` | `authOrganization` + `verifyEventOwnership` | Delete owned event, ticket categories, registrations, and owned uploaded assets |
| `PUT` | `/api/events/:id/landing-page` | `authOrganization` + `verifyEventOwnership` | Save template, color palette, typography, hero banner/logo, highlights, and sections |
| `PUT` | `/api/events/:id/form` | `authOrganization` + `verifyEventOwnership` | Update dynamic `formFields` schema and validation rules |
| `PUT` | `/api/events/:id/tickets` | `authOrganization` + `verifyEventOwnership` | Configure ticket categories, per-tier capacities, `maxCapacity`, and registration window dates |
| `POST` | `/api/events/:id/tickets/sync` | `authOrganization` + `verifyEventOwnership` | Recalculate `claimedCount` and per-tier `registeredCount` directly from confirmed registrations |
| `GET` | `/api/events/:id/analytics` | `authOrganization` + `verifyEventOwnership` | Single `$facet` aggregation for total registrations, tier breakdown, seats remaining, and 7-day trend |
| `GET` | `/api/events/:id/participants` | `authOrganization` + `verifyEventOwnership` | Paginated/filtered participant list (`search`, `categoryId`, `date`) |
| `GET` | `/api/events/:id/participants/export` | `authOrganization` + `verifyEventOwnership` | Streaming formula-safe CSV export of all submitted participant answers |
| `POST` | `/api/uploads` | `authOrganization` | Upload PNG/JPG/WebP media images (max 3 MB, up to 6 files per batch) |

### Public Registration & QR Verification (`/api/public`)

| Method | Endpoint | Auth | Purpose |
| --- | --- | --- | --- |
| `GET` | `/api/public/events` | Public | List public live (open now), upcoming (registration coming soon), and closed/past events with optional `?filter=live\|upcoming\|past\|all` (excludes `draft`, `takedown`, and inactive orgs) |
| `GET` | `/api/public/events/:slug` | Public | Fetch published/closed/cancelled event landing page, custom form, and remaining ticket availability (blocks `draft`, `takedown`, and inactive orgs) |
| `POST` | `/api/public/events/:slug/register` | Public (rate-limited) | Validate dynamic answers, block `_hp_website` bots & duplicate `(eventId, email/phone)`, atomically claim seat, issue `EVT-YYYY-HEX`, generate QR assets, and dispatch confirmation email |
| `GET` | `/api/public/tickets/:registrationId` | Public (rate-limited) | Verify live ticket status by `EVT-YYYY-HEX` ID, returning masked email hint and QR assets (`/ticket/:registrationId`) |

### Platform Admin Panel (`/api/admin`)

| Method | Endpoint | Auth | Purpose |
| --- | --- | --- | --- |
| `POST` | `/api/admin/login` | Public (strict 10 req / 15 min) | Admin-only sign-in verifying `role === "admin"` |
| `GET` | `/api/admin/overview` | `authOrganization` + `requireAdmin` | Platform-wide metrics, all organizations (with event/registration counts), and all events |
| `PATCH` | `/api/admin/organizations/:id/status` | `authOrganization` + `requireAdmin` | Activate or deactivate an organization (`isActive`) |
| `PATCH` | `/api/admin/events/:id/status` | `authOrganization` + `requireAdmin` | Platform moderation takedown (`takedown`) or restore (`published` / `draft`) |

---

## 9. Security & Performance Architecture

- **Multi-Tenant Server Isolation**: Every `/api/events/:id*` route passes through `authOrganization` followed by `verifyEventOwnership`, ensuring an organization can never read, edit, export, or delete another organization's events or participant data via IDOR.
- **Session Hardening & CSRF Defense**: JWTs are delivered via `HttpOnly` cookies (`SameSite=Lax` in local dev, `SameSite=None; Secure` in cross-site production HTTPS) rather than readable `localStorage`. Logout hashes tokens with SHA-256 into `tokenBlacklists` (with TTL expiration). State-changing cookie-authenticated requests block `Origin: null` frames and enforce `Sec-Fetch-Site` + explicit `CLIENT_URL`/`CORS_ORIGINS` + `X-Requested-With: XMLHttpRequest` verification (`enforceCookieCsrfGuard` in `Backend/src/app.js`).
- **Cloud-Resilient Email & MIME Security**: Outbound confirmation emails use Gmail REST API (`oauth2.googleapis.com` + `gmail.googleapis.com` over HTTPS port `443`) with a `multipart/related` RFC-2822 builder (`buildRawMimeMessage`), unwrapped `EMAIL_FROM` header sanitization (`unwrapOuterQuotes`), IPv4 (`family: 4`) SMTP fallback, and automatic stripping of non-routable localhost/LAN links from email bodies.
- **Upload Security**: `multer.memoryStorage()` restricts payloads to 3 MB, checks MIME + extension, inspects raw **magic bytes** (`detectImageExtension`) before writing UUID-named files to disk, and tracks ownership in `uploadAssets` so organizations cannot unlink assets belonging to another tenant.
- **Injection & Abuse Mitigations**:
  - `sanitizeRequestPayload` recursively removes MongoDB `$`-prefixed keys and strips dangerous script/event vectors while preserving legitimate dotted question labels inside `submittedData` and `formFields`.
  - Participant search escapes regex metacharacters (`escapeRegexLiteral`) to prevent ReDoS.
  - CSV exports neutralize formula prefixes (`=`, `+`, `-`, `@`, `\t`, `\r`) with `escapeCsvCell`.
  - Duplicate ticket prevention blocks duplicate confirmed registrations per `(eventId, email)` and `(eventId, normalizedPhone)` alongside a server-side `_hp_website` spam payload guard (with no hidden DOM input that could trip browser Autofill).
  - HTTP hardening headers (`X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, strict CSP on API responses, `Referrer-Policy`, `Permissions-Policy`, disabled `X-Powered-By`) and sliding-window rate limiters across `/api`, `/api/auth/*`, `/api/admin/login`, and `/api/public/*`.
- **Database & UI Performance**: `$facet` analytics aggregation in `management.controller.js`, batched tier lookups avoiding N+1 loops in `listOrgEventsController`, Vite route/vendor chunk splitting (`vendor-react`, `vendor-axios`), `45s` client timeout tolerance for free-tier cloud cold starts (`Frontend/src/services/api.js`), cached OAuth2 access token / transporter reuse, and GPU-composited (`transform`/`opacity`) scroll reveals.

---

## 10. Features Completed, Scoped / Skipped & Known Issues

### Completed

- **Modules 1–9 (Core)**: Complete end-to-end implementation across Organization Auth, Dashboard, Event Creation, Landing Page Builder (2 templates, 5 theme palettes, 3 font presets, 7 customizable sections, Up/Down ordering, banner/logo uploads, live modal preview), Dynamic Registration Form Builder (10 field types, custom length/range validation), Ticket Categories & Atomic Capacity Control (per-tier caps, global cap, start/end dates), Publishing & Public URLs (`/event/:slug`), Participant Registration (Confirmation screen, `EVT-YYYY-HEX`, email delivery, PNG QR ticket download + `/ticket/:registrationId` pass verification), and Event Management Dashboard (Analytics, Over-Time Chart, Search/Filter, Participant Detail Modal, CSV Export, Lifecycle Actions).
- **Module 10 (Bonus Admin Panel)**: Dedicated Admin Login (`/admin/login`), platform overview metrics, organization activate/deactivate controls, and event moderation (`takedown` / restore).
- **Module 11 (UI/UX) & Extras**: Responsive layouts (`320px`–`1440px+` with wrapping topbar actions verified at `0px` horizontal overflow across `320px`, `375px`, `768px`, `1024px`, `1440px`), light/dark warm-stone editorial theme switcher, public `/events` directory (Live vs Past & Upcoming views), loading skeletons, accessible keyboard-trapped modals (`useModalAccessibility`), promo video link + multi-image gallery (Bonus Module 3), and **69 passing automated tests** across 11 suites.

### Scoped / Skipped Items

- **Drag-and-Drop Reordering (Bonus in Module 4)**: Intentionally implemented with accessible **Move Up / Move Down** controls instead of mouse-only HTML5 drag-and-drop so section reordering works seamlessly via keyboard and touch screens without external DnD library overhead.
- **Attendee Binary File Persistence for Dynamic `file` Fields (Bonus in Module 5)**: The form builder and public form support adding a `file` (*File Attachment*) field, validating safe filename/extensions on client and server, and persisting the validated **filename metadata** in `submittedData`. Raw binary uploads from unauthenticated visitors are intentionally not stored on disk to protect local server storage from arbitrary unauthenticated file abuse.
- **Cloud Object Storage (S3 / Cloudinary)**: Organizer banner, logo, and gallery images use validated local disk storage (`Backend/uploads` served via `/uploads`) rather than a third-party bucket so reviewers can run the entire stack locally with zero external storage keys.

### Known Issues & Limitations

- **Ephemeral Hosting Disk on Cloud Free Tiers**: Because uploaded organizer media defaults to `Backend/uploads/`, deploying the Backend onto stateless ephemeral dynos (such as Render free tier) clears newly uploaded local images across container restarts until `saveValidatedImage` (`Backend/src/middlewares/upload.middleware.js`) is wired to persistent object storage (S3/Cloudinary/R2). Stock assets under `Frontend/public/images` remain unaffected.
- **Single-Instance In-Memory Rate Limiters & Locks**: Rate limiting (`rateLimit.middleware.js`) and in-flight duplicate-registration identity locks (`activeRegistrationIdentityLocks`) live in Node process memory. Scaling to multiple backend replicas would require backing both with Redis.
- **Gmail OAuth2 Consent Mode & Send-As Name**: Personal Google Cloud OAuth2 apps require **`Gmail API` enabled** in Google Cloud Console for port-443 REST sending; in *Testing* publishing status, test-user limits apply until published, and Gmail Web's *Accounts and Import → Send mail as* display name governs the mailbox profile name shown by Gmail REST API.

---

## 11. Assumptions Made

1. **Duplicate Ticket Policy**: Complimentary events cap registrations at **1 confirmed ticket per `(eventId, email)` and 1 per `(eventId, normalizedPhone)`**, while deliberately allowing different attendees who share the same full name to register independently.
2. **Registration Mode**: Added `"hybrid"` alongside `"offline"` and `"online"` event formats so organizations running mixed auditorium + livestream events can supply both a venue and a meeting link; `meetingLink` is withheld from non-published QR/ticket verification endpoints.
3. **Complimentary / Free Registration Flow**: Per the assignment spec (*"All registrations are free, so no payment gateway is needed"*), all ticket categories represent free admission tiers gated strictly by tier quantity, event-wide `maxCapacity`, and optional registration start/end dates.
4. **QR Pass Base Origin**: When `PUBLIC_URL` (or `QR_BASE_URL`) is not set in local development, `qr.service.js` auto-resolves the machine's private LAN IPv4 address (`:5173`) so smartphones on the same Wi-Fi can scan the QR ticket directly, while outbound confirmation emails strip non-routable localhost/LAN links to reduce spam classification.
5. **Demo & Admin Seed Control**: On boot, `seed.service.js` idempotently ensures the showcase portfolio (`techfest-2027` + `hello@northstarforum.in`) and initial platform admin (`ADMIN_EMAIL` / `ADMIN_PASSWORD`) exist for evaluation unless `DISABLE_DEV_SEED=true` is set; in `NODE_ENV=production`, existing custom admin accounts are never overwritten.

---

## 12. Free Cloud Deployment Guide (Vercel + Render + MongoDB Atlas)

EventCraft can be deployed completely free using free tiers:

1. **Database — MongoDB Atlas (M0 Free Tier)**
   - Create a free M0 cluster, create a database user, allow network access (`0.0.0.0/0` for Render dynamic IPs), and copy the `mongodb+srv://...` connection string (`MONGO_URI`).
2. **Backend API — Render (Free Web Service)**
   - Connect your GitHub repository and set **Root Directory** to `Backend`.
   - **Build Command**: `npm install` | **Start Command**: `npm start`
   - Configure required environment variables on Render:
     - `NODE_ENV=production`
     - `TRUST_PROXY=true`
     - `MONGO_URI=<your_atlas_srv_uri>`
     - `JWT_SECRET=<random_string_at_least_24_chars>`
     - `CLIENT_URL=https://<your-app>.vercel.app`
     - `PUBLIC_URL=https://<your-app>.vercel.app`
     - `CORS_ORIGINS=https://<your-app>.vercel.app`
     - Gmail OAuth2 (`GOOGLE_USER`, `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_REFRESH_TOKEN`, `EMAIL_FROM=EventCraft <your_gmail@gmail.com>` — enable **Gmail API** in Google Cloud Console so port `443` delivery works cleanly on Render Free Tier) or SMTP (`SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`), or leave unset if testing UI/QR without external mail.
     - *(Optional)* Set `ADMIN_EMAIL` / `ADMIN_PASSWORD` to customize the hosted admin login, or `DISABLE_DEV_SEED=true` if deploying a blank database without showcase demo events.
3. **Frontend — Vercel (Hobby Free Tier)**
   - Import the same GitHub repository and set **Root Directory** to `Frontend` (**Framework Preset**: Vite).
   - Add Environment Variable: `VITE_API_URL=https://<your-render-service>.onrender.com`
   - `Frontend/vercel.json` is pre-configured with client-side SPA rewrites so direct visits/QR scans to `/event/:slug`, `/ticket/:registrationId`, and `/admin/login` resolve cleanly without 404s.
4. **Post-Deploy Checklist**
   - Once Vercel issues its domain (`https://your-app.vercel.app`), verify `CLIENT_URL`, `PUBLIC_URL`, and `CORS_ORIGINS` on Render match the exact `https://...` URL (no trailing slash).
   - *(Optional free-tier tip)* Render free services sleep after 15 minutes of inactivity (~45s wake latency); add a free monitor on `https://<your-render-service>.onrender.com/api/health` if showcasing live to recruiters.
   - *(Browser cookie note)* Cross-origin `*.vercel.app` -> `*.onrender.com` sessions use `SameSite=None; Secure` cookies (`auth.controller.js`). Standard desktop Chrome works out of the box; Safari or Brave Shields with strict third-party cookie blocking may block cross-domain cookies unless both apps share a custom domain or proxy `/api` from Vercel.

---

## 13. Verification & Test Commands

```bash
# Run all 11 Backend integration & security suites (uses in-memory MongoDB)
cd Backend
npm test

# Production dependency vulnerability checks
npm audit --omit=dev

# Frontend lint & production bundle verification
cd ../Frontend
npm run lint
npm run build
npm audit --omit=dev
```

---

## 14. Submission Links

- **GitHub Repository**: https://github.com/eleshkapri/Event-Management-Registration-Platform
- **Live Deployment URL (Frontend — Vercel)**: https://eventcraft-platform-s.vercel.app/
- **Live Backend API Health (Render)**: https://event-management-registration-platform-6v17.onrender.com/api/health
- **Walkthrough Demo Video (Loom, 2m 57s)**: https://www.loom.com/share/3836999c7f594ec5a623ac601497803d
