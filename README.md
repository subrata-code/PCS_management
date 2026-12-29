# Office Pulse — Employee Management System

**Office Pulse** is a production-quality MERN + TypeScript Employee Management System (EMS) for a single company in India (`INR`, `Asia/Kolkata` IST, dates formatted as `DD MMM YYYY`). It is designed around the **"Marigold and Peacock"** paper-object design system (ID cards, rubber stamps, tickets, folders) with flat surfaces, crisp `1.5px` borders, hard offset shadows, light & dark themes, and strict role-based access control.

---

## Table of Contents
1. [Tech Stack](#tech-stack)
2. [Monorepo Structure](#monorepo-structure)
3. [All Features by Module](#all-features-by-module)
4. [Roles & Permission Matrix](#roles--permission-matrix)
5. [Frontend Routes](#frontend-routes)
6. [Complete API Endpoint Reference](#complete-api-endpoint-reference)
7. [Data Models](#data-models)
8. [Design Language ("Marigold and Peacock")](#design-language-marigold-and-peacock)
9. [Security & AI Safety Rules](#security--ai-safety-rules)
10. [Complete Local Setup Guide](#complete-local-setup-guide)
11. [Environment Variables Reference](#environment-variables-reference)
12. [Scripts & Testing](#scripts--testing)
13. [Troubleshooting](#troubleshooting)
14. [Deployment](#deployment)

---

## Tech Stack
- **Frontend (`client/`):** React 19, Vite 6, TypeScript, Tailwind CSS v4, React Router, TanStack Query, React Hook Form + Zod, Motion (Framer Motion), Recharts 3, Lucide icons, self-hosted `@fontsource` fonts (`bricolage-grotesque`, `ibm-plex-sans`, `ibm-plex-mono`)
- **Backend (`server/`):** Node.js (>= 20), Express, TypeScript, MongoDB + Mongoose, Zod validation, `bcryptjs`, `jsonwebtoken`, `cookie-parser`, Helmet, CORS allow-list, `express-rate-limit`
- **Shared (`shared/`):** Shared TypeScript types, Zod validation schemas, RBAC permission matrix, `INR` & `IST` formatting helpers
- **Crypto & Files:** Node built-in `crypto` (AES-256-GCM field encryption, RFC 6238 TOTP, HMAC-SHA256 expiring download URLs, `crypto.randomInt` 6-digit Email OTP)
- **Email:** Resend HTTP API or Google Apps Script webhook (with development console preview fallback)
- **AI:** Server-side Gemini REST API (`gemini-2.5-flash` default) with PII/salary sanitization and graceful local fallbacks
- **Testing & Quality:** Vitest, Supertest, Testing Library, ESLint, Prettier

---

## Monorepo Structure
```text
PCS_management/
├── shared/          # @office-pulse/shared — types, Zod schemas, RBAC, IST/INR formatters
│   └── src/         # auth, permissions, org, attendance, dashboard, payroll, operations, ai
├── server/          # @office-pulse/server — Express API, Mongoose models, stores, security, tests
│   └── src/
│       ├── config/      # Zod env loader & MongoDB connector
│       ├── domain/      # Pure attendance, leave, and payroll calculation rules
│       ├── middleware/  # Request ID, error envelope, auth & RBAC guards
│       ├── models/      # Mongoose schemas (auditFields + soft delete)
│       ├── routes/      # auth, admin, org, attendance, leave, dashboard, payroll, documents, operations, ai
│       ├── scripts/     # seedAdmin.ts (creates first Admin account)
│       ├── security/    # crypto, totp, jwt, cookies, queryScopes, signedUrls
│       ├── services/    # Store interfaces, Mongoose implementations, aiService, email dispatch
│       └── test/        # In-memory test stores matching Mongoose contracts
├── client/          # @office-pulse/client — React + Vite SPA with route-level code splitting
│   └── src/
│       ├── components/  # ui/ paper-object kit, layout/AppShell, auth/RequireAuth
│       ├── features/    # gate, dashboard, org, employees, attendance, leave, payroll, documents,
│       │                # recruitment, performance, assets, helpdesk, announcements, ai
│       ├── lib/         # Typed API wrappers, auth context, theme context
│       ├── pages/       # DesignSystemPage (/design-system specimen sheet)
│       └── styles/      # tokens.css & index.css
├── Dockerfile       # Multi-stage production API image (non-root node user)
├── DEPLOYMENT.md    # Production deployment & security checklist
├── .env.example     # Documented environment variable template (no real secrets)
└── README.md
```

---

## All Features by Module

### 1. The Front Gate & Auth (`/`, `/verify-email`, `/forgot-password`, `/reset-password`)
- Interactive hanging **Lanyard ID Card** with swing physics, pointer tilt, drag-to-door interaction, 3D card flip (**Sign in** / **Join**), and live name/role/department/photo preview.
- Three doors: **Employee**, **HR**, **Admin** (door selection is visual only — real role always comes from MongoDB).
- **Skip animation** option and plain accessible forms on mobile (`< 768px`).
- Password field with shutter toggle and Caps Lock warning; wrong-password shake + Brick reader blink.
- **No public Admin registration** — the first Admin is created only via the seed script.
- Employee join via single-use **Invite code** or **HR approval request**; HR join requests can **only** be approved by an Admin.
- **Email verification**, **forgot/reset password**, **account lockout** after repeated failures, rotating `httpOnly` refresh tokens with **replay/reuse detection**, and CSRF double-submit cookies.
- **Admin second-factor options:**
  - **6-digit Email OTP** (`AUTH_REQUIRE_ADMIN_EMAIL_OTP=true`, default configured for local setup) — 10-min expiry, 5-attempt cap, 30s resend cooldown, SHA-256 hashed in DB.
  - **TOTP Authenticator App 2FA** (`AUTH_REQUIRE_ADMIN_2FA=true`) — RFC 6238 compatible with Google Authenticator / Microsoft Authenticator / Authy + single-use backup codes.

### 2. Three Role-Based Dashboards (`/workspace`)
- **Admin — Control Room:** live office floor map (click department rooms for details), KPIs (headcount, attendance today, pending approvals, attrition), Recharts visualizations (headcount trend, department split, leave pattern), HR/payroll approval inbox, audit log access.
- **HR — People Desk:** today strip (absentees, late arrivals, pending requests, birthdays, work anniversaries, probation ending), recruitment/leave/helpdesk summaries.
- **Employee — My Desk:** hold-to-check-in status, today's hours, leave balance tickets, journey timeline, upcoming holidays, org tree (work details only).

### 3. Company Setup & Employees (`/company-setup`, `/employees`, `/employees/:id`)
- **Company Setup** (6 tabs): Departments, Designations, Shifts, Holidays, Leave Types, Locations.
- **Employee Directory:** search, filters, Add Employee modal, and **Bulk CSV Import** with RFC 4180 preview and validation errors before commit.
- **Employee Profile (8-tab Manila Folder):** Personal, Job, Documents, Attendance, Leave, Salary, Assets, Performance + Offboard modal.
- **PAN, Aadhaar, and Bank Account numbers** are encrypted at rest with AES-256-GCM and masked on screen.

### 4. Attendance & Leave (`/attendance`, `/leave`)
- Server-time UTC storage, **IST (`DD MMM YYYY`)** display, hold-to-check-in button, break timer, automatic late/half-day/overtime calculation from shift settings.
- One attendance record per employee per day (unique DB index).
- **70-day attendance heatmap** and **attendance correction request** workflow (no self-approval).
- Leave balances shown as perforated **TicketCards**; excludes holidays & weekly offs; blocks overlapping dates and negative balances (unless unpaid leave); **clash warnings**; rubber-stamp approvals; full status timeline.

### 5. Payroll & Private Documents (`/payroll`, `/documents`)
- Configurable statutory **PF, ESI, PT, and TDS** rates (no hardcoded tax percentages) with prominent **"Verify rates with accounts team"** warning.
- Salary structures (self-edit blocked; reporting managers **never** see team salary).
- Payroll run workflow: **Draft → Reviewed → Approved → Locked**. Locked months are strictly immutable.
- Printable **PDF payslip modal** (Indian numbering `INR`).
- Private document uploads under `uploads/private` with MIME/size validation, **Offer & Experience letter generator**, and **5-minute HMAC-SHA256 expiring signed download URLs** served with `X-Content-Type-Options: nosniff` and `Content-Disposition: attachment`.

### 6. Recruitment, Performance, Assets, Helpdesk & Announcements
- **Hiring (`/recruitment`):** open job postings, candidate pipeline (**Applied → Screening → Interview → Offer → Joined → Rejected**), and **referral-only** visibility for Employees.
- **Performance, Goals & Tasks (`/performance`):** review cycles, self-reviews, Admin finalization (no self-review finalization), personal/team goals, and task tracking (reporting managers see direct reports' tasks/goals, never salary).
- **Assets (`/assets`):** Admin-only inventory creation/retirement, Admin/HR assign & return, Employee assigned device list + issue reporting (restricted to current assignee).
- **Helpdesk (`/helpdesk`):** unique `TKT-XXXXXX` tickets with category/priority/status, threaded comments, and privacy scoping (Employees see only own tickets).
- **Notice Board (`/announcements`):** pinned and categorized notices, Admin/HR posting, idempotent **Acknowledge** stamp (**READ**).

### 7. AI Features (`/assistant` & global `Ctrl+K`)
- **Ask HR:** chat grounded strictly in uploaded `PolicyDocument` sections with source citations. When an answer isn't found, it explicitly says so and offers a **Helpdesk ticket** button.
- **Command Bar (`Ctrl+K` / `Cmd+K`):** plain-English commands (e.g. `"apply leave next Friday"`, `"raise ticket"`, `"open payroll"`). Mutating intents always show a **confirmation preview** before acting and respect role permissions.
- **Leave Clash Insight** (Admin/HR): warns when too many team members overlap on leave, with risk level (`low` / `medium` / `high`).
- **Draft Helper** (Admin/HR): generates editable announcement, offer letter, and experience letter drafts marked *"Draft only — review and edit before sending"*.
- **Weekly Attendance Summary** (Admin/HR): 7-day aggregate late, half-day, overtime, and absent counts with anomaly flags.
- Works cleanly with **zero** `GEMINI_API_KEY` (deterministic local search/template fallbacks) and upgrades automatically when `GEMINI_API_KEY` is configured.

---

## Roles & Permission Matrix
> **Note:** A "reporting manager" is a **relation** between employees (`reportingManagerId`), NOT a fourth role. Managers can view their direct reports' leave, goals, and tasks — **never** their salary.

| Feature | Admin | HR | Employee |
|---|---|---|---|
| Company settings, roles, audit log | Full | None | None |
| Approve HR accounts | Yes | No | No |
| Add, edit, offboard employees | Yes | Yes | No |
| Approve employee join requests | Yes | Yes | No |
| Departments & designations | Full | Edit | View |
| Attendance | All | All, correct with reason | Own, request correction |
| Leave | All, set policy | Approve / reject | Apply, cancel own pending |
| Payroll | Approve & lock | Prepare | Own payslips |
| Salary structure | Full | Edit | View own |
| Recruitment | Full | Full | Referrals only |
| Performance reviews | All | Manage cycles | Self review, own result |
| Assets | Full | Assign | View own, report issue |
| Helpdesk tickets | All | Handle | Raise, track own |
| Announcements | Create | Create | Read, acknowledge |
| AI Insights & Draft Helper | Yes | Yes | No (Ask HR & Ctrl+K only) |

---

## Frontend Routes
| Route | Page | Access |
|---|---|---|
| `/` | The Front Gate (Login / Join) | Public |
| `/verify-email` | Email token verification | Public |
| `/forgot-password` | Request password reset | Public |
| `/reset-password` | Complete password reset | Public |
| `/workspace` | Control Room / People Desk / My Desk | Authenticated |
| `/attendance` | Check-in, breaks, heatmap, corrections | Authenticated |
| `/leave` | Leave tickets, apply, team queue | Authenticated |
| `/payroll` | Statutory rates, salaries, runs, payslips | Authenticated |
| `/documents` | Private docs, letters, signed downloads | Authenticated |
| `/recruitment` | Open roles, pipeline, referrals | Authenticated |
| `/performance` | Review cycles, self-reviews, goals, tasks | Authenticated |
| `/assets` | Asset inventory, assignments, issues | Authenticated |
| `/helpdesk` | Support tickets & threaded replies | Authenticated |
| `/announcements` | Notice board & acknowledgements | Authenticated |
| `/assistant` | Ask HR, Draft Helper, Insights, Policy Docs | Authenticated |
| `/company-setup` | Org config (6 tabs) | Admin / HR |
| `/employees` | Searchable directory & CSV import | Authenticated (scoped) |
| `/employees/:id` | 8-tab Manila Folder profile | Admin / HR / Self |
| `/design-system` | Marigold & Peacock UI specimen sheet | Public |

---

## Complete API Endpoint Reference
All routes are prefixed with `/api`. Responses follow `{ success: true, data, meta }` or `{ success: false, error: { code, message } }`.

- **Health:** `GET /api/health`
- **Auth (`/api/auth`):** `POST /register/employee`, `POST /register/hr-request`, `POST /verify-email`, `POST /resend-verification`, `POST /login`, `POST /resend-login-otp`, `POST /refresh`, `POST /logout`, `POST /forgot-password`, `POST /reset-password`, `POST /change-password`, `GET /me`, `POST /2fa/setup`, `POST /2fa/verify-setup`, `POST /2fa/disable`
- **Admin & Users:** `/api/users` (`directory`, `pending`, `:id/decision`, `:id/role`, `:id/manager`), `/api/invites`, `/api/audit-logs` (Admin only), `/api/access-check`
- **Organization & Employees:** `/api/org` (departments, designations, shifts, holidays, leave-types, locations), `/api/employees` (CRUD, CSV preview/import, offboard)
- **Attendance & Leave:** `/api/attendance` (check-in, check-out, break start/end, summary, heatmap, corrections), `/api/leave` (balances, requests, apply, cancel, decide, clash check)
- **Dashboards:** `/api/dashboard/control-room`, `/api/dashboard/people-desk`, `/api/dashboard/my-desk`
- **Payroll & Documents:** `/api/payroll` (settings, salaries, runs, transitions, payslips), `/api/documents` (upload, list, generate letter, signed download URL, download)
- **Operations (Phase 8):**
  - `/api/recruitment` (`GET/POST /jobs`, `PATCH /jobs/:id`, `GET/POST /candidates`, `PATCH /candidates/:id`, `POST /referrals`)
  - `/api/performance` (`GET/POST /cycles`, `PATCH /cycles/:id`, `GET /reviews`, `POST /reviews/self`, `PATCH /reviews/:id`, `GET/POST /goals`, `PATCH /goals/:id`, `GET/POST /tasks`, `PATCH /tasks/:id`)
  - `/api/assets` (`GET/POST /`, `PATCH /:id`, `POST /:id/assign`, `POST /:id/return`, `POST /:id/report-issue`)
  - `/api/helpdesk` (`GET/POST /`, `GET/PATCH /:id`, `POST /:id/comments`)
  - `/api/announcements` (`GET/POST /`, `POST /:id/acknowledge`)
- **AI (`/api/ai`):** `GET/POST /policies`, `DELETE /policies/:id`, `POST /ask-hr`, `POST /command`, `POST /leave-clash-insight`, `POST /draft-helper`, `GET /weekly-summary`

---

## Data Models
All domain schemas apply `auditFields` (`createdAt`, `updatedAt`, `createdBy`, `isDeleted`, `deletedAt`) for soft deletion and auditing:

`User`, `RefreshToken`, `Invite`, `AuditLog`, `Employee`, `Department`, `Designation`, `Shift`, `Location`, `Holiday`, `LeaveType`, `LeaveBalance`, `LeaveRequest`, `Attendance`, `AttendanceCorrection`, `SalaryStructure`, `PayrollSettings`, `PayrollRun`, `Payslip`, `Document`, `JobOpening`, `Candidate`, `ReviewCycle`, `Review`, `Goal`, `Task`, `Asset`, `AssetAssignment`, `Ticket`, `Announcement`, `PolicyDocument`.

Key unique indexes: user `email`, employee `employeeCode`, `{ employeeId, dateKey }` on `Attendance`, `{ employeeId, leaveTypeId, year }` on `LeaveBalance`, `{ cycleId, userId }` on `Review`, `assetTag` on `Asset`, `ticketCode` on `Ticket`.

---

## Design Language ("Marigold and Peacock")
| Token | Hex | Usage |
|---|---|---|
| Ink | `#16201F` | Primary text (also **always** paired with Marigold) |
| Chalk | `#F7F7F2` | Page background |
| White | `#FFFFFF` | Card & form surfaces |
| Peacock | `#0F4C4A` | Primary brand, navigation, buttons |
| Marigold | `#F2A900` | Highlight & accents (always Ink `#16201F` text) |
| Brick | `#B83A20` | Danger, errors, rejections |
| Leaf | `#2E6B3F` | Success, approvals |

- **Typography (self-hosted via `@fontsource`):** Bricolage Grotesque (headings), IBM Plex Sans (body), IBM Plex Mono (IDs, timestamps, currency).
- **Rules:** WCAG AA contrast, full keyboard navigation, `prefers-reduced-motion` support, responsive down to `360px`, light & dark modes, and status shown with **icon + text** (never colour alone).

---

## Security & AI Safety Rules
- Every API route enforces permissions in middleware **and** scopes database queries.
- **No self-approval:** nobody can approve their own leave, salary change, attendance correction, account request, or performance review.
- **Secrets never committed:** all credentials live in `.env` (gitignored); see `.env.example`.
- **Encryption:** PAN, Aadhaar, and bank account numbers use AES-256-GCM and are masked on screen.
- **Hardening:** Helmet, CORS allow-list, rate limiting (dedicated auth & AI limiters), double-submit CSRF cookies, Zod request validation, MIME/size checks on uploads, HMAC expiring signed file URLs.
- **Audit logging:** sensitive actions (role changes, payroll transitions, approvals, AI calls, logins) are logged to `AuditLog` with recursive secret redaction.
- **AI safety:** Gemini runs server-side only; `sanitizeForAi` strips PAN, Aadhaar, bank account numbers, and salary figures before outbound prompts; policy docs are delimited in `<policy_data>` tags as reference data only; AI never decides hiring, firing, ratings, salary, or approvals.

---

## Complete Local Setup Guide

### Prerequisites
- **Node.js** `>= 20` and **npm** `>= 10`
- **MongoDB** (local instance or MongoDB Atlas cluster; isolate the DB path to `/office_pulse`)

### Step-by-step Setup
1. **Install dependencies** inside `PCS_management/`:
   ```powershell
   npm install
   ```
   > **Windows / OneDrive tip:** If `esbuild`'s postinstall fails with a transient `EBUSY` file lock while OneDrive/AV scans `esbuild.exe`, rerun with `npm install --ignore-scripts`.

2. **Create `.env`** from the template:
   ```powershell
   Copy-Item .env.example .env
   ```
   Fill in `MONGODB_URI`, strong `JWT_ACCESS_SECRET` / `JWT_REFRESH_SECRET` (>= 32 chars), a 32-byte base64 `DATA_ENCRYPTION_KEY`, `SEED_ADMIN_EMAIL`, `SEED_ADMIN_PASSWORD`, and optional `GEMINI_API_KEY` / email provider keys.

3. **Generate strong secrets** (optional PowerShell/Node one-liners):
   ```powershell
   node -e "console.log(require('crypto').randomBytes(32).toString('base64url'))"  # JWT secrets
   node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"     # DATA_ENCRYPTION_KEY
   ```

4. **Build all workspaces** (`shared`, `server`, `client`):
   ```powershell
   npm run build
   ```

5. **Seed the first Admin account** (no public Admin signup exists):
   ```powershell
   node server/dist/scripts/seedAdmin.js
   ```

6. **Run the app** (compiled mode is recommended on memory-constrained Windows machines):
   ```powershell
   # Terminal 1 — API server (http://localhost:5000)
   node server/dist/index.js

   # Terminal 2 — Client preview (http://localhost:5173)
   npm run preview -w @office-pulse/client -- --host localhost --port 5173
   ```
   Or for hot-reload development:
   ```powershell
   npm run dev
   ```

7. **Verify health & sign in:**
   - API health: `http://localhost:5000/api/health`
   - Web app: `http://localhost:5173` (or the port printed by Vite if `5173` is busy)
   - Select **Admin**, enter `SEED_ADMIN_EMAIL` / `SEED_ADMIN_PASSWORD`, and complete **Email OTP** (or **TOTP 2FA** if `AUTH_REQUIRE_ADMIN_2FA=true`).

---

## Environment Variables Reference
| Variable | Purpose | Notes |
|---|---|---|
| `NODE_ENV` | `development` / `test` / `production` | Use `development` for local HTTP preview |
| `PORT` | API server port | Default `5000` |
| `APP_NAME` | App display name | Default `Office Pulse` |
| `APP_TIMEZONE` | Display timezone | Default `Asia/Kolkata` |
| `APP_CURRENCY` | Payroll/money currency | Default `INR` |
| `CORS_ORIGINS` | Allowed browser origins (comma-separated) | Include `http://localhost:5173` in dev |
| `FRONTEND_URL` | Base URL for email verification/reset links | Default `http://localhost:5173` |
| `MONGODB_URI` | MongoDB connection string | Isolate to `/office_pulse` DB |
| `JWT_ACCESS_SECRET` | Access token secret (>= 32 chars) | Required in production |
| `JWT_REFRESH_SECRET` | Refresh token secret (>= 32 chars) | Required in production |
| `DATA_ENCRYPTION_KEY` | 32-byte base64 AES-256-GCM key | Required in production; back it up safely |
| `COOKIE_SECURE` | HTTPS-only cookie flag | `false` on local HTTP, `true` in production |
| `AUTH_REQUIRE_ADMIN_EMAIL_OTP` | Enforce 6-digit Email OTP for Admin login | `true` / `false` |
| `AUTH_REQUIRE_ADMIN_2FA` | Enforce authenticator-app TOTP 2FA for Admin | `true` / `false` |
| `AUTH_MAX_FAILED_ATTEMPTS` | Failed logins before lockout | Default `5` |
| `AUTH_LOCKOUT_MINUTES` | Lockout duration in minutes | Default `15` |
| `SEED_ADMIN_NAME` / `EMAIL` / `PASSWORD` | First Admin seed script inputs | Never commit real passwords |
| `RESEND_API_KEY` / `EMAIL_FROM` | Optional Resend email delivery | Falls back to dev console preview |
| `APPS_SCRIPT_EMAIL_URL` / `SECRET` | Optional Google Apps Script email webhook | Preserved for Apps Script setups |
| `GEMINI_API_KEY` / `GEMINI_MODEL` | Optional server-side Gemini AI | Default model `gemini-2.5-flash` |
| `VITE_API_BASE_URL` | Frontend API base path | Default `/api` (proxied by Vite) |

---

## Scripts & Testing
| Command | Description |
|---|---|
| `npm run dev` | Build `shared` and start dev servers |
| `npm run build` | Build `shared`, `server`, and `client` (route-split production bundle) |
| `npm run typecheck` | Type-check all workspaces |
| `npm run lint` | Run ESLint across the entire monorepo |
| `npm run format:check` | Check Prettier formatting |
| `npm test` | Run Vitest suites across `shared`, `server`, and `client` |

### Verified Baseline (Phase 10)
- `shared`: 3 test files, **12/12 passed**
- `server`: 11 test files, **38/38 passed**
- `client`: 3 test files, **11/11 passed**
- **Total:** **17 test files, 61/61 tests passed**
- `client` production build: initial entry **620.64 kB (188.44 kB gzip)** with lazy-loaded routes (**5–15 kB** per page)
- `eslint .`: **0 errors** (2 non-blocking `react-refresh/only-export-components` warnings in `Toast.tsx` and `theme.tsx`)

---

## Troubleshooting
- **Email OTP didn't arrive in inbox:** In `development`, check the API server console log for the fallback `otpPreview` entry (or verify your Google Apps Script / Resend response).
- **Port `5173` already in use:** Vite preview automatically picks the next port (e.g. `http://localhost:5174/`). Check the terminal output for the active URL.
- **Stale UI tabs after an update:** Perform a hard refresh (`Ctrl + Shift + R`) in the browser.
- **Windows low virtual memory (`errno=1455`):** Stop running servers before compiling/testing, and run `tsc`, `vite build`, and Vitest (`--no-file-parallelism`) sequentially instead of `concurrently`.
- **`esbuild.exe EBUSY` on `npm install`:** Use `npm install --ignore-scripts`.
- **Node 26 `localStorage` test warning:** Handled cleanly via the shim in `client/src/test/setup.ts`.

---

## Deployment
See [DEPLOYMENT.md](./DEPLOYMENT.md) for the full production checklist covering:
- **API container:** [Dockerfile](./Dockerfile) (Render / Railway / Fly.io / VPS)
- **Frontend SPA rewrite:** [client/vercel.json](./client/vercel.json) (Vercel / Netlify)
- Credential rotation, Atlas IP allow-listing, HTTPS cookies, persistent `/app/uploads/private` storage, and statutory payroll rate verification with your accounts team.
