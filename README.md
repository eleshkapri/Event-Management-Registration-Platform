# EventCraft — Event Management & Registration Platform

Full-stack multi-tenant event management, no-code landing page builder, dynamic form registration, atomic ticketing, QR verification pass, and platform moderation system built on the **MERN** stack for the **Addon Shareware Private Limited** take-home hiring assignment.

---

## Table of Contents

1. [Project Overview](#1-project-overview)
2. [Tech Stack & Architecture Decisions](#2-tech-stack--architecture-decisions)
3. [Repository Structure](#3-repository-structure)
4. [Local Setup & Environment Configuration](#4-local-setup--environment-configuration)
5. [Database Schema & ER Diagram](#5-database-schema--er-diagram)
6. [Seeded Test Credentials](#6-seeded-test-credentials)
7. [API Endpoints Reference](#7-api-endpoints-reference)
8. [Security & Performance Architecture](#8-security--performance-architecture)
9. [Features Completed, Scoped / Skipped & Known Issues](#9-features-completed-scoped--skipped--known-issues)
10. [Assumptions Made](#10-assumptions-made)
11. [Verification & Test Commands](#11-verification--test-commands)
12. [Submission Links](#12-submission-links)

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
| **Email & QR Passes** | **`nodemailer`** (`^10.6.6`), **`qrcode`** (`^1.5.4`) | Supports Gmail OAuth2 (`GOOGLE_*` / `CLIENT_*`), SMTP credentials, or zero-config JSON preview fallback in development; generates inline/downloadable QR passes linking to live verification passes (`/ticket/:registrationId`). |
| **Testing** | Native **`node --test`** + **`mongodb-memory-server`** (`^12.0.0`) | Isolated, deterministic integration suites across all 10 modules plus a dedicated security hardening suite without polluting local or cloud databases. |

### Why MongoDB (NoSQL) Instead of a Relational Database?

EventCraft combines **strict multi-tenant invariants** (unique ticket caps, unique org emails, non-overlapping event slugs) with **highly polymorphic per-event schemas**:

1. **Dynamic No-Code Landing Pages (`events.landingPageConfig`)**: Each event stores a nested JSON configuration combining template IDs (`editorial-warm`, `summit-split`), theme/font presets, highlights, and an arbitrarily ordered array of heterogeneous section objects (`about`, `schedule`, `speakers`, `sponsors`, `venue`, `faqs`, `contact`). Representing this in SQL would require either rigid JSONB blobs anyway or 7+ separate normalized tables with expensive join assembly on every public page load.
2. **Dynamic Registration Schemas (`events.formFields`) & Answers (`registrations.submittedData`)**: Organizers define custom form schemas at runtime (different field labels, types, select options, numeric bounds, and string lengths per event). Storing per-event field definitions and attendee `submittedData` as BSON documents eliminates brittle Entity-Attribute-Value (EAV) pivot tables and avoids `ALTER TABLE` schema migrations while keeping core relational references (`organizationId`, `eventId`, `ticketCategoryId`) indexed for fast aggregation and CSV exports.
3. **Atomic Concurrency with Indexed Relational Lookups**: High-contention seat reservation uses atomic conditional `$inc` queries paired with indexed `ticketCategories` and `registrations` collections, giving ACID-safe single-document seat guarantees alongside schema flexibility.

---

## 3. Repository Structure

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
            ├── Dashboard/          # Organization KPIs, upcoming/past tabs, recent registrations
            ├── Events/             # CreateEventPage, EventManagePage, AnalyticsOverviewTab, ParticipantsTab
            ├── LandingBuilder/     # No-code LandingBuilderTab, SectionItemEditor, LandingPageRenderer
            ├── FormBuilder/        # Dynamic FormBuilderTab, DynamicFormRenderer, validateForm
            ├── Tickets/            # Ticket tiers & window manager (TicketsTab)
            ├── PublicEvent/        # PublicEventPage (/event/:slug), TicketPassPage (/ticket/:id)
            └── Admin/              # AdminLoginPage (/admin/login), AdminDashboardPage (/admin)
```

---

## 4. Local Setup & Environment Configuration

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
> - Optional deployment flags supported in `Backend/src`: `CORS_ORIGINS` (comma-separated allowed origins), `TRUST_PROXY=true`, `DISABLE_DEV_SEED=true`, `ADMIN_EMAIL`, and `ADMIN_PASSWORD`.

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

On first non-production startup (`NODE_ENV !== "production"` and `DISABLE_DEV_SEED !== "true"`), `seed.service.js` automatically seeds the demo organization, 3 sample events (including `techfest-2027`), ticket categories, sample registrations, and the platform admin account.

---

## 5. Database Schema & ER Diagram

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

## 6. Seeded Test Credentials

Seeded automatically in non-production environments by `Backend/src/services/seed.service.js`:

| Role | Login Route | Email | Password | Notes |
| --- | --- | --- | --- | --- |
| **Organization Account** | `/login` | `hello@northstarforum.in` | `Northstar@2027` | *Northstar Engineering Forum* — preloaded with `techfest-2027` (published), `cloud-systems-workshop` (draft), and `backend-architecture-bootcamp` (past/full) plus sample registrations. |
| **Platform Admin** | `/admin/login` | `admin@eventcraft.in` | `AdminCraft@2027` | Configurable via `ADMIN_EMAIL` / `ADMIN_PASSWORD`. Disabled when `NODE_ENV=production` or `DISABLE_DEV_SEED=true`. |

You can also create a fresh organization account at `/register` and test full multi-tenant isolation immediately.

---

## 7. API Endpoints Reference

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
| `GET` | `/api/events/:id/analytics` | `authOrganization` + `verifyEventOwnership` | Single `$facet` aggregation for total registrations, tier breakdown, seats remaining, and 7-day trend |
| `GET` | `/api/events/:id/participants` | `authOrganization` + `verifyEventOwnership` | Paginated/filtered participant list (`search`, `categoryId`, `date`) |
| `GET` | `/api/events/:id/participants/export` | `authOrganization` + `verifyEventOwnership` | Streaming formula-safe CSV export of all submitted participant answers |
| `POST` | `/api/uploads` | `authOrganization` | Upload PNG/JPG/WebP media images (max 3 MB, up to 6 files per batch) |

### Public Registration & QR Verification (`/api/public`)

| Method | Endpoint | Auth | Purpose |
| --- | --- | --- | --- |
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

## 8. Security & Performance Architecture

- **Multi-Tenant Server Isolation**: Every `/api/events/:id*` route passes through `authOrganization` followed by `verifyEventOwnership`, ensuring an organization can never read, edit, export, or delete another organization's events or participant data via IDOR.
- **Session Hardening & CSRF Defense**: JWTs are delivered via `HttpOnly`, `SameSite=Lax` cookies rather than readable `localStorage`. Logout hashes tokens with SHA-256 into `tokenBlacklists` (with TTL expiration). State-changing cookie-authenticated requests enforce `Sec-Fetch-Site` and allowed `Origin`/`Referer` verification (`enforceCookieCsrfGuard` in `Backend/src/app.js`).
- **Upload Security**: `multer.memoryStorage()` restricts payloads to 3 MB, checks MIME + extension, inspects raw **magic bytes** (`detectImageExtension`) before writing UUID-named files to disk, and tracks ownership in `uploadAssets` so organizations cannot unlink assets belonging to another tenant.
- **Injection & Abuse Mitigations**:
  - `sanitizeRequestPayload` recursively removes MongoDB `$`-prefixed keys and strips dangerous script/event vectors while preserving legitimate dotted question labels inside `submittedData` and `formFields`.
  - Participant search escapes regex metacharacters (`escapeRegexLiteral`) to prevent ReDoS.
  - CSV exports neutralize formula prefixes (`=`, `+`, `-`, `@`, `\t`, `\r`) with `escapeCsvCell`.
  - Duplicate ticket prevention blocks duplicate confirmed registrations per `(eventId, email)` and `(eventId, normalizedPhone)` alongside an anti-bot honeypot (`_hp_website`).
  - HTTP hardening headers (`X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, strict CSP on API responses, `Referrer-Policy`, `Permissions-Policy`, disabled `X-Powered-By`) and sliding-window rate limiters across `/api`, `/api/auth/*`, `/api/admin/login`, and `/api/public/*`.
- **Database & UI Performance**: `$facet` analytics aggregation in `management.controller.js`, batched tier lookups avoiding N+1 loops in `listOrgEventsController`, Vite route/vendor chunk splitting (`vendor-react`, `vendor-axios`), cached OAuth2 email transporter reuse, and GPU-composited (`transform`/`opacity`) scroll reveals.

---

## 9. Features Completed, Scoped / Skipped & Known Issues

### Completed

- **Modules 1–9 (Core)**: Complete end-to-end implementation across Organization Auth, Dashboard, Event Creation, Landing Page Builder (2 templates, 5 theme palettes, 3 font presets, 7 customizable sections, Up/Down ordering, banner/logo uploads, live modal preview), Dynamic Registration Form Builder (10 field types, custom length/range validation), Ticket Categories & Atomic Capacity Control (per-tier caps, global cap, start/end dates), Publishing & Public URLs (`/event/:slug`), Participant Registration (Confirmation screen, `EVT-YYYY-HEX`, email delivery, PNG QR ticket download + `/ticket/:registrationId` pass verification), and Event Management Dashboard (Analytics, Over-Time Chart, Search/Filter, Participant Detail Modal, CSV Export, Lifecycle Actions).
- **Module 10 (Bonus Admin Panel)**: Dedicated Admin Login (`/admin/login`), platform overview metrics, organization activate/deactivate controls, and event moderation (`takedown` / restore).
- **Module 11 (UI/UX) & Extras**: Responsive layouts (`320px`–`1440px+`), light/dark warm-stone editorial theme switcher, loading skeletons, accessible keyboard-trapped modals (`useModalAccessibility`), promo video link + multi-image gallery (Bonus Module 3), and 66 passing automated tests across 11 suites.

### Scoped / Skipped Items

- **Drag-and-Drop Reordering (Bonus in Module 4)**: Intentionally implemented with accessible **Move Up / Move Down** controls instead of mouse-only HTML5 drag-and-drop so section reordering works seamlessly via keyboard and touch screens without external DnD library overhead.
- **Attendee Binary File Persistence for Dynamic `file` Fields (Bonus in Module 5)**: The form builder and public form support adding a `file` (*File Attachment*) field, validating safe filename/extensions on client and server, and persisting the validated **filename metadata** in `submittedData`. Raw binary uploads from unauthenticated visitors are intentionally not stored on disk to protect local server storage from arbitrary unauthenticated file abuse.
- **Cloud Object Storage (S3 / Cloudinary)**: Organizer banner, logo, and gallery images use validated local disk storage (`Backend/uploads` served via `/uploads`) rather than a third-party bucket so reviewers can run the entire stack locally with zero external storage keys.

### Known Issues & Limitations

- **Ephemeral Hosting Disk on Cloud Free Tiers**: Because uploaded organizer media defaults to `Backend/uploads/`, deploying the Backend onto stateless ephemeral dynos (such as Render free tier) clears newly uploaded local images across container restarts until `saveValidatedImage` (`Backend/src/middlewares/upload.middleware.js`) is wired to persistent object storage (S3/Cloudinary/R2). Stock assets under `Frontend/public/images` remain unaffected.
- **Single-Instance In-Memory Rate Limiters & Locks**: Rate limiting (`rateLimit.middleware.js`) and in-flight duplicate-registration identity locks (`activeRegistrationIdentityLocks`) live in Node process memory. Scaling to multiple backend replicas would require backing both with Redis.
- **Gmail OAuth2 Testing-Mode App Restriction**: If you connect a personal Google Cloud OAuth2 app in "Testing" publishing status for Gmail sending, Google delivers only to addresses added under OAuth *Test Users* until the Google OAuth app is published/verified or paired with a domain SMTP provider (Resend/SendGrid/Mailtrap).

---

## 10. Assumptions Made

1. **Duplicate Ticket Policy**: Complimentary events cap registrations at **1 confirmed ticket per `(eventId, email)` and 1 per `(eventId, normalizedPhone)`**, while deliberately allowing different attendees who share the same full name to register independently.
2. **Registration Mode**: Added `"hybrid"` alongside `"offline"` and `"online"` event formats so organizations running mixed auditorium + livestream events can supply both a venue and a meeting link; `meetingLink` is withheld from non-published QR/ticket verification endpoints.
3. **Complimentary / Free Registration Flow**: Per the assignment spec (*"All registrations are free, so no payment gateway is needed"*), all ticket categories represent free admission tiers gated strictly by tier quantity, event-wide `maxCapacity`, and optional registration start/end dates.
4. **QR Pass Base Origin**: When `PUBLIC_URL` (or `QR_BASE_URL`) is not set in local development, `qr.service.js` auto-resolves the machine's private LAN IPv4 address (`:5173`) so smartphones on the same Wi-Fi can scan the QR ticket directly, while outbound confirmation emails strip non-routable localhost/LAN links to reduce spam classification.
5. **Non-Production Seed Behavior**: Automatic demo org/event/admin seeding only runs when `NODE_ENV !== "production"` and `DISABLE_DEV_SEED !== "true"` so production databases stay completely clean.

---

## 11. Verification & Test Commands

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

## 12. Submission Links

- **GitHub Repository**: https://github.com/eleshkapri/Event-Management-Registration-Platform
- **Live Deployment URL**: *Pending deployment — ready for Vercel (Frontend) + Render/Railway (Backend) + MongoDB Atlas*
- **Walkthrough Demo Video (3–5 mins)**: *Pending recording after final submission freeze*
