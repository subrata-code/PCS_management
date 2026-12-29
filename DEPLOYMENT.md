# Office Pulse — Deployment Guide

## 1. Before You Deploy (Security Checklist)
- **Rotate every credential** ever shared in chat or uploaded `.env` files:
  - MongoDB Atlas database user password
  - `GEMINI_API_KEY`
  - `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET` (minimum 32 random chars each)
  - `DATA_ENCRYPTION_KEY` (32-byte base64 key — losing it makes encrypted PAN/Aadhaar/bank fields unreadable)
  - `SEED_ADMIN_PASSWORD` (use a strong 14+ character passphrase)
- Set `NODE_ENV=production` and `COOKIE_SECURE=true` (requires HTTPS).
- Restrict `CORS_ORIGINS` strictly to your deployed frontend URL(s).
- Confirm **MongoDB Atlas Network Access** only allows your API host's egress IPs (avoid `0.0.0.0/0` in production).
- Have your accounts team verify all configurable PF, ESI, PT, and TDS rates on `/payroll` before locking any live payroll month.

## 2. Backend API (Render / Railway / Fly.io / VPS)
Build and run from `PCS_management/` using the included [Dockerfile](./Dockerfile):
- Port: `5000` (or `PORT` env var)
- Health check: `GET /api/health`
- Persistent volume: mount `/app/uploads/private` so uploaded private documents survive restarts (or swap to S3-compatible private object storage).
- Required production env vars:
  - `NODE_ENV=production`
  - `MONGODB_URI=mongodb+srv://.../office_pulse`
  - `CORS_ORIGINS=https://your-frontend.example`
  - `FRONTEND_URL=https://your-frontend.example`
  - `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`, `DATA_ENCRYPTION_KEY`
  - `AUTH_REQUIRE_ADMIN_EMAIL_OTP=true` (or `AUTH_REQUIRE_ADMIN_2FA=true` for TOTP)
  - `GEMINI_API_KEY`, `GEMINI_MODEL=gemini-2.5-flash` (optional; app works cleanly without it)
  - Email provider: `RESEND_API_KEY` + `EMAIL_FROM`, or `APPS_SCRIPT_EMAIL_URL` + `APPS_SCRIPT_EMAIL_SECRET`
- Seed the first Admin account **once** from a secure shell:
  ```bash
  node server/dist/scripts/seedAdmin.js
  ```

## 3. Frontend Client (Vercel / Netlify)
- Root directory: `client`
- Build command: `npm run build -w @office-pulse/client` (run from repo root) or `vite build`
- Output directory: `dist`
- Env var: `VITE_API_BASE_URL=https://your-api.example/api`
- SPA rewrite included in [client/vercel.json](./client/vercel.json).
