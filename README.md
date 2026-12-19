# KairoOS

**One Environment. Every Workflow.**  
*Work. Research. Create. Think.*

KairoOS is a cross-platform personal AI operating environment spanning **FastAPI Backend (`backend/`)**, **Normalized Relational Database (`database/`)**, **React + Vite Web Workspace & Public Site (`site/`)**, **Multi-Agent Orchestration (`agents/`)**, and **Flutter + Kotlin Android Application (`Android/`)**.

## Repository Layout

```
KairoOS/
├── Android/             # Flutter + Dart + Kotlin Android client (WebView browser, offline SQLite, Share Sheet)
├── site/                # React + TypeScript + Vite public site & authenticated workspace
├── backend/             # FastAPI API, auth, Fernet secret vault, SSRF-safe AI adapters, local/S3 storage
├── agents/              # Built-in 12-role agent catalog & permissioned execution boundaries
├── database/            # Alembic migration environment & SQLite/PostgreSQL schema management
├── shared/              # Shared brand design tokens & v1 API contract manifest
├── tests/               # Automated backend, security, sync conflict, and end-to-end API tests
├── docs/                # Architecture, security, environment variables, completion matrix, changelog
├── lightthemelogo.png   # Official light-theme brand logo
└── darkthemelogo.png    # Official dark-theme brand logo
```

## Quick Start (Backend & Web)

1. Copy `.env.example` to `.env` and configure `KAIROOS_JWT_SECRET` and `KAIROOS_VAULT_MASTER_KEY` for non-dev environments.
2. Backend (Python):
   ```bash
   pip install -r backend/requirements.txt
   uvicorn backend.app.main:app --host 127.0.0.1 --port 8000 --reload
   ```
3. Web (`site/`):
   ```bash
   cd site
   npm install
   npm run dev
   ```
4. Tests:
   ```bash
   pytest -v tests/
   ```

## Documentation

- [Architecture](docs/ARCHITECTURE.md)
- [Environment Variables](docs/ENV_REFERENCE.md)
- [Security & Privacy](docs/SECURITY_AND_PRIVACY.md)
- [Android Permissions & Build Guide](docs/ANDROID_PERMISSIONS.md)
- [Deployment Guide](docs/DEPLOYMENT_GUIDE.md)
- [Feature Completion Matrix](docs/FEATURE_MATRIX.md)
- [Changelog](docs/CHANGELOG.md)
