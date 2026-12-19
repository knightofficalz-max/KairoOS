# KairoOS Deployment Guide

## Backend (FastAPI + PostgreSQL/SQLite)
1. Provision a PostgreSQL database (or SQLite for single-node local setups) and set `KAIROOS_DATABASE_URL`.
2. Generate strong secrets:
   - `KAIROOS_JWT_SECRET` (64+ hex characters)
   - `KAIROOS_VAULT_MASTER_KEY` (32-byte URL-safe base64 Fernet key)
3. Set `KAIROOS_ENV=production` and `KAIROOS_CORS_ORIGINS` to your production HTTPS origin.
4. Run database migrations:
   ```bash
   alembic -c database/alembic.ini upgrade head
   ```
5. Start the API server behind an HTTPS reverse proxy (e.g., Nginx, Caddy, or Cloud Load Balancer):
   ```bash
   uvicorn backend.app.main:app --host 0.0.0.0 --port 8000 --workers 4
   ```

## Web Frontend (`site/`)
1. Configure `VITE_API_BASE_URL` pointing to your HTTPS `/api/v1` endpoint.
2. Build static assets:
   ```bash
   cd site
   npm ci
   npm run build
   ```
3. Serve `site/dist/` from your CDN or reverse proxy with SPA fallback to `index.html`.
