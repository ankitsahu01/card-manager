# CC Manage

A lightweight web app for storing encrypted debit/credit card details, built as a split **React + Vite** frontend and **Express** backend deployed separately on Vercel.

## Stack
- **Frontend (`frontend/`):** React 19, Vite, TypeScript, `@react-oauth/google` (VaultCard design system from Stitch)
- **Backend (`backend/`):** Express 5, TypeScript, Turso (`@libsql/client`), `google-auth-library`, `jsonwebtoken`, `cookie-parser`, `helmet`, `zod`

## Security Highlights
- Google Sign-In required for all card APIs (`HttpOnly` session cookies)
- Per-user ownership enforcement on every read, update, and delete
- Card payloads encrypted at rest (AES-256-GCM) with masked UI display
- Strict input validation, security headers, and no-store API caching

## Local Development

Install dependencies:
```bash
npm --prefix backend install
npm --prefix frontend install
```

Copy env examples to `.env` and fill in values:
- `backend/.env.example` → `backend/.env`
- `frontend/.env.example` → `frontend/.env`

Build and run:
```bash
# Backend (port 3001)
npm --prefix backend run build
npm --prefix backend start

# Frontend (port 5173, proxies /api/* to localhost:3001)
npm --prefix frontend run dev
```

## Vercel Deployment (Two Projects, One Repo)
Import this repository twice in Vercel:
- **Backend:** Root Directory = `backend` (set `GOOGLE_CLIENT_ID`, `JWT_SECRET`, `ENCRYPTION_KEY`, `TURSO_DATABASE_URL`, `TURSO_AUTH_TOKEN`, `CORS_ORIGIN`)
- **Frontend:** Root Directory = `frontend` (set `VITE_GOOGLE_CLIENT_ID`, plus `/api/*` rewrite in `frontend/vercel.json` pointing to the backend URL)

Set **Settings → Build and Deployment → Ignored Build Step** in both projects to **Custom** (so only the changed folder deploys — `frontend/` or `backend/`, including multi-commit pushes):
```bash
if [ -n "$VERCEL_GIT_PREVIOUS_SHA" ]; then git diff "$VERCEL_GIT_PREVIOUS_SHA" "$VERCEL_GIT_COMMIT_SHA" --quiet -- .; else exit 1; fi
```

## Environment Variables
See [backend/.env.example](backend/.env.example) and [frontend/.env.example](frontend/.env.example). Never commit `.env` files, and keep `JWT_SECRET` and `ENCRYPTION_KEY` separate.
