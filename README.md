# Office Pulse — Employee Management System

Production-quality MERN + TypeScript Employee Management System built phase by phase following [PROJECT_PROMPT.md](./PROJECT_PROMPT.md).

## Workspace Structure
- `shared/` (`@office-pulse/shared`) — Shared constants, roles, Zod schemas, IST (`DD MMM YYYY`) and `INR` formatting helpers
- `server/` (`@office-pulse/server`) — Express + TypeScript + Mongoose API, Zod env config, Helmet, CORS allow-list, rate limiting, request IDs, error envelope, `GET /api/health`
- `client/` (`@office-pulse/client`) — React + Vite + TypeScript + Tailwind CSS v4, **Marigold and Peacock** light/dark design tokens, self-hosted `@fontsource` fonts, paper-object component library, and `/design-system` specimen sheet

## Phase 1 Status
**Phase 1: Setup, design tokens, component library** is complete.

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
