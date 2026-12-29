# Office Pulse — Employee Management System

Production-quality MERN + TypeScript Employee Management System built phase by phase following [PROJECT_PROMPT.md](./PROJECT_PROMPT.md).

## Workspace Structure
- `shared/` (`@office-pulse/shared`) — Shared constants, roles, RBAC matrix, Zod schemas, IST (`DD MMM YYYY`) and `INR` formatting helpers
- `server/` (`@office-pulse/server`) — Express + TypeScript + Mongoose API, Zod env config, Helmet, CORS allow-list, CSRF double-submit cookies, rate limiting, AES-256-GCM field encryption, HMAC signed download URLs, request IDs, append-only audit logs, and server-side Gemini AI integration
- `client/` (`@office-pulse/client`) — React + Vite + TypeScript + Tailwind CSS v4, **Marigold and Peacock** light/dark design tokens, self-hosted `@fontsource` fonts (`bricolage-grotesque`, `ibm-plex-sans`, `ibm-plex-mono`), route-level code splitting, paper-object component library, and global `Ctrl+K` command bar

## Phase Status (All 10 Complete)
| Phase | Scope | Status |
|---|---|---|
| 1 | Setup, design tokens, component library | Complete |
| 2 | Auth, roles, permissions, and tests for every role | Complete |
| 3 | The Front Gate (interactive lanyard ID card, 3 doors, 3D flip) | Complete |
| 4 | Company setup, employees, departments, CSV import | Complete |
| 5 | Attendance and leave (IST server time, heatmap, clash warnings) | Complete |
| 6 | Three dashboards with real data (Control Room, People Desk, My Desk) | Complete |
| 7 | Payroll and documents (Draft→Reviewed→Approved→Locked, signed URLs) | Complete |
| 8 | Recruitment, performance, assets, helpdesk, announcements | Complete |
| 9 | AI features (Ask HR, Ctrl+K bar, clash insight, draft helper, weekly summary) | Complete |
| 10 | Testing, accessibility, performance splitting, deployment, README | Complete |

### Frontend Routes
- `/` — **The Front Gate** (interactive lanyard ID card, Employee/HR/Admin doors, 3D flip, live preview, Email OTP / 2FA challenge, Skip animation)
- `/verify-email`, `/forgot-password`, `/reset-password` — Email verification and password reset flows
- `/workspace` — Role-routed real dashboard (**Control Room** for Admin, **People Desk** for HR, **My Desk** for Employee)
- `/attendance` — Hold-to-check-in, server IST hours, break timer, 70-day heatmap, corrections queue
- `/leave` — Balance tickets, holiday/weekly-off aware leave apply, timeline, clash warnings, stamp approvals
- `/payroll` — Configurable PF/ESI/PT/TDS (*verify with accounts team*), salary structures, `Draft → Reviewed → Approved → Locked` runs, printable PDF payslips
- `/documents` — Private upload storage (MIME/size guards), Offer/Experience letter generator, 5-min expiring signed download links
- `/recruitment` — Open roles, candidate pipeline (`applied → screening → interview → offer → joined → rejected`), referral-only isolation for Employees
- `/performance` — Review cycles, self-reviews, Admin finalization (no self-review), goals, and team tasks for reporting managers
- `/assets` — Admin inventory, HR/Admin assign & return, Employee assigned devices + issue reporting
- `/helpdesk` — Ticket queue with threaded replies and priority/status tracking
- `/announcements` — Notice board with pinning and idempotent **Acknowledge** stamps
- `/assistant` — **Ask HR** (policy-grounded chat with citations & ticket handoff), **Draft Helper**, **Leave Clash Insight**, **Weekly Attendance Summary**, and **Policy Docs**
- `/company-setup` — Admin/HR setup tabs (Departments, Designations, Shifts, Holidays, Leave Types, Locations)
- `/employees` & `/employees/:id` — Searchable Employee Directory, bulk CSV import, and 8-tab Manila Folder profile (masked PAN/Aadhaar/bank)
- `/design-system` — Marigold and Peacock UI specimen sheet

## Security & AI Safety
- Roles (`admin`, `hr`, `employee`) are always verified from MongoDB on every request; reporting manager is a relation between employees (never sees team salary).
- Nobody can approve their own leave, salary change, attendance correction, account request, or performance review.
- Aadhaar, PAN, and bank numbers are encrypted with AES-256-GCM and masked on screen.
- Admin sign-in supports **Email OTP** (`AUTH_REQUIRE_ADMIN_EMAIL_OTP=true`) or **TOTP Authenticator 2FA** (`AUTH_REQUIRE_ADMIN_2FA=true`).
- Private files require HMAC-SHA256 expiring download links served with `X-Content-Type-Options: nosniff` and `Content-Disposition: attachment`.
- **AI safety:** Gemini is called strictly from the server; `sanitizeForAi` strips PAN, Aadhaar, bank numbers, and salary figures before outbound prompts; policy docs are wrapped as data inside `<policy_data>` tags; AI actions are rate-limited and audit-logged; the app falls back gracefully when `GEMINI_API_KEY` is unset or unreachable.

## Quick Start
1. Node.js >= 20 and npm >= 10 are required.
2. Copy `.env.example` to `.env` and fill in `MONGODB_URI`, `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`, `DATA_ENCRYPTION_KEY`, `SEED_ADMIN_EMAIL`, `SEED_ADMIN_PASSWORD`, and optional `GEMINI_API_KEY`.
3. Install dependencies (on Windows/OneDrive, use `--ignore-scripts` if `esbuild.exe` hits a transient `EBUSY` lock):
   ```powershell
   npm install
   ```
4. Seed the first Admin account (no public Admin registration exists):
   ```powershell
   npm run seed -w @office-pulse/server
   ```
5. Build and run:
   ```powershell
   npm run build
   node server/dist/index.js
   npm run preview -w @office-pulse/client -- --host localhost --port 5173
   ```
   - Frontend: `http://localhost:5173`
   - API Health: `http://localhost:5000/api/health`

## Scripts
- `npm run dev` — Build `shared`, then start Express (`:5000`) and Vite (`:5173`)
- `npm run build` — Build `shared`, `server`, and `client`
- `npm run typecheck` — Type-check all workspaces
- `npm run lint` — ESLint across all workspaces
- `npm run format:check` — Prettier formatting check
- `npm test` — Run Vitest suites across `shared`, `server`, and `client`

## Deployment
See [DEPLOYMENT.md](./DEPLOYMENT.md), [Dockerfile](./Dockerfile), and [client/vercel.json](./client/vercel.json).
