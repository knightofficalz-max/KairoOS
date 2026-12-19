# KairoOS Environment Variable Reference

Copy `.env.example` to `.env` for local development. **Never commit `.env` or real secrets.**

| Variable | Default (Dev) | Purpose |
|---|---|---|
| `KAIROOS_ENV` | `development` | Runtime environment (`development`, `test`, `production`) |
| `KAIROOS_API_HOST` | `127.0.0.1` | FastAPI bind host |
| `KAIROOS_API_PORT` | `8000` | FastAPI bind port |
| `KAIROOS_CORS_ORIGINS` | `http://localhost:5173,http://127.0.0.1:5173` | Comma-separated allowed origins for browser clients |
| `KAIROOS_JWT_SECRET` | Generated dev fallback only in dev/test | HMAC signing key for access & refresh tokens |
| `KAIROOS_VAULT_MASTER_KEY` | Generated dev fallback only in dev/test | Fernet 32-byte base64 key encrypting stored AI provider API keys |
| `KAIROOS_ACCESS_TOKEN_MINUTES` | `30` | Access JWT lifetime |
| `KAIROOS_REFRESH_TOKEN_DAYS` | `14` | Refresh token lifetime |
| `KAIROOS_DATABASE_URL` | `sqlite:///./database/kairoos_dev.db` | SQLAlchemy database URI (`sqlite:///` or `postgresql+psycopg://`) |
| `KAIROOS_STORAGE_BACKEND` | `local` | File storage backend (`local` or `s3`) |
| `KAIROOS_LOCAL_STORAGE_DIR` | `./backend/storage_data` | Local upload directory when `local` storage is active |
| `KAIROOS_MAX_UPLOAD_MB` | `25` | Maximum uploaded file size in megabytes |
| `VITE_API_BASE_URL` | `http://127.0.0.1:8000/api/v1` | Web client API base URL |
