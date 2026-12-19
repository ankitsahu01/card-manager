# Card Manager

A lightweight web app for storing encrypted debit/credit card details, built as a split **React + Vite** frontend and **Express** backend deployed separately on Vercel.

> **Status:** Deployment skeleton complete. Google SSO, Turso storage, and encrypted card CRUD are planned next.

## Stack
- **Frontend (`frontend/`):** React 19, Vite, TypeScript
- **Backend (`backend/`):** Express 5, TypeScript (Vercel zero-config serverless export)
- **Planned:** Direct Google Sign-In (`HttpOnly` cookie via `/api/*` rewrite), Turso (SQLite/libSQL), AES-256-GCM encryption

## Project Structure
```text
card-manager/
├── backend/    # Express + TypeScript API
└── frontend/   # React + Vite SPA
```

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
# Backend
npm --prefix backend run build
npm --prefix backend start

# Frontend
npm --prefix frontend run dev
```

## Vercel Deployment (Two Projects, One Repo)
Import this repository twice in Vercel:
- **Backend:** Root Directory = `backend`
- **Frontend:** Root Directory = `frontend`

Set **Settings → Build and Deployment → Ignored Build Step** in both projects to **Custom** (or *Only build if there are changes in a folder*):
```bash
git diff HEAD^ HEAD --quiet -- .
```
This ensures changes in `backend/` only deploy the backend, and changes in `frontend/` only deploy the frontend.

## Environment Variables
See [backend/.env.example](backend/.env.example) and [frontend/.env.example](frontend/.env.example) for required keys. Never commit `.env` files, and keep `JWT_SECRET` and `ENCRYPTION_KEY` separate.
