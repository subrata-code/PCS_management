# Office Pulse — Employee Management System

Production-quality MERN + TypeScript Employee Management System built phase by phase following [PROJECT_PROMPT.md](./PROJECT_PROMPT.md).

## Workspace Structure
- `shared/` (`@office-pulse/shared`) — Shared constants, roles, Zod schemas, IST (`DD MMM YYYY`) and `INR` formatting helpers
- `server/` (`@office-pulse/server`) — Express + TypeScript + Mongoose API, Zod env config, Helmet, CORS allow-list, rate limiting, request IDs, error envelope, `GET /api/health`
- `client/` (`@office-pulse/client`) — React + Vite + TypeScript + Tailwind CSS v4, **Marigold and Peacock** light/dark design tokens, self-hosted `@fontsource` fonts, paper-object component library, and `/design-system` specimen sheet

## Phase Status
- **Phase 1: Setup, design tokens, component library** — complete
- **Phase 2: Auth, roles, permissions, and tests for every role** — complete
- **Phase 3: The Front Gate** — complete
- **Phase 4: Company setup, employees, departments** — complete
- **Phase 5: Attendance and leave** — complete
- **Phase 6: Three dashboards with real data** — complete
- **Phase 7: Payroll and documents** — complete

### Frontend Routes
- `/` — **The Front Gate** (interactive lanyard ID card, 3 doors, 3D flip, live preview, Skip animation, plain form on mobile `<768px`)
- `/verify-email` — Email token verification
- `/forgot-password` — Uniform password reset request
- `/reset-password` — Password reset with token
- `/workspace` — Role-routed real dashboard (**Control Room** for Admin, **People Desk** for HR, **My Desk** for Employee) + mandatory Admin TOTP 2FA gate
- `/attendance` — Hold-to-check-in, server IST hours, break timer, 70-day heatmap, corrections queue
- `/leave` — Balance tickets, holiday/weekly-off aware leave apply, timeline, clash warnings, stamp approvals
- `/payroll` — Configurable PF/ESI/PT/TDS (*verify with accounts team*), salary structures, `Draft → Reviewed → Approved → Locked` runs, printable PDF payslips
- `/documents` — Private upload storage (MIME/size guards), Offer/Experience letter generator, 5-min expiring signed download links
- `/company-setup` — Admin/HR setup tabs (Departments, Designations, Shifts, Holidays, Leave Types, Locations)
- `/employees` — Searchable Employee Directory with filters, Add modal, and Bulk CSV Import preview/commit
- `/employees/:id` — 8-tab Manila Folder Employee Profile (masked PAN/Aadhaar/bank, Offboard modal)
- `/design-system` — Phase 1 Marigold & Peacock specimen sheet

### Auth & Seed Admin (Phase 2)
- Copy `.env.example` to `.env`, set `MONGODB_URI`, strong `JWT_ACCESS_SECRET` / `JWT_REFRESH_SECRET` (>= 32 chars), 32-byte base64 `DATA_ENCRYPTION_KEY`, and `SEED_ADMIN_EMAIL` / `SEED_ADMIN_PASSWORD`.
- Seed the first Admin account (no public Admin registration exists):
  ```powershell
  npm run seed -w @office-pulse/server
  ```
- First Admin sign-in requires enrolling TOTP 2FA (`/api/auth/2fa/setup` and `/api/auth/2fa/verify-setup`).

### Phase 2 Key Endpoints
- `/api/auth`: `register/employee`, `register/hr-request`, `verify-email`, `resend-verification`, `login`, `refresh`, `logout`, `forgot-password`, `reset-password`, `change-password`, `me`, `2fa/setup`, `2fa/verify-setup`, `2fa/disable`
- `/api/users`: `directory`, `pending`, `:id/decision`, `:id/role`, `:id/manager`
- `/api/invites`: employee-only invite creation, list, revoke (Admin/HR)
- `/api/audit-logs`: append-only audit trail (Admin only)
- `/api/access-check`: Phase 2 permission, self-approval, and reporting-manager policy checks (replaced/expanded by domain modules in Phases 4–8)

### Quick Start
1. Node.js >= 20 and npm >= 10 are required.
2. Copy `.env.example` to `.env` and fill in `MONGODB_URI` when ready (Phase 1 runs without MongoDB and reports `disconnected (env unset)` on `/api/health` transparently).
3. Install dependencies:
   ```powershell
   npm install
   ```
   > **Note (Windows / OneDrive):** If `esbuild`'s postinstall check fails with a transient `EBUSY` file lock while OneDrive/AV scans `esbuild.exe`, rerun with `npm install --ignore-scripts` (the native `@esbuild/win32-x64` binary installs as an optional dependency).
4. Start both API and client:
   ```powershell
   npm run dev
   ```
   - Frontend (Specimen Sheet): `http://localhost:5173` (and `/design-system`)
   - API Health: `http://localhost:5000/api/health`

### Scripts
- `npm run dev` — Build `shared`, then start Express (`:5000`) and Vite (`:5173`)
- `npm run build` — Build `shared`, `server`, and `client`
- `npm run typecheck` — Type-check all workspaces
- `npm run lint` — ESLint across all workspaces
- `npm run format:check` — Prettier formatting check
- `npm test` — Run Vitest suites across `shared`, `server`, and `client`
