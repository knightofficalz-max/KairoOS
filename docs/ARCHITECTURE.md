# KairoOS System Architecture

## 1. Platform Stack

- **Backend (`backend/`):** Python FastAPI REST + SSE streaming service. Uses SQLAlchemy 2.x ORM with workspace isolation enforced on every protected route via `get_current_context()`.
- **Database (`database/`):** Normalized relational schema (`users`, `user_sessions`, `workspaces`, `workspace_members`, `ai_provider_connections`, `conversations`, `messages`, `notebooks`, `notes`, `note_versions`, `projects`, `tasks`, `subtasks`, `documents`, `document_annotations`, `research_projects`, `research_sources`, `research_evidence`, `knowledge_items`, `agent_definitions`, `agent_executions`, `automation_workflows`, `automation_executions`, `browser_bookmarks`, `browser_captures`, `video_analyses`, `usage_events`, `audit_logs`, `notifications`).
- **Web (`site/`):** React + TypeScript + Vite SPA serving both the public website (`/`, `/features`, `/agents`, `/research`, `/notes`, `/browser`, `/about`, `/privacy`, `/terms`, `/contact`, `/login`, `/register`) and authenticated workspace (`/app/*`).
- **Android (`Android/`):** Flutter + Dart application with native Kotlin integrations (`MainActivity.kt`, `KairoQuickTileService.kt`), Android Keystore-backed `flutter_secure_storage`, local `sqflite` offline note cache, and `webview_flutter` Kairo Browser.
- **Agents (`agents/`):** 12 built-in agent specs and sandboxed custom agent execution with explicit read/write permission checks and approval pauses for write actions.

## 2. Cross-Platform Synchronization

- Notes and tasks carry `sync_revision` integers.
- Offline edits on Android are stored locally in SQLite (`local_notes` with `pending_sync = 1` and `base_revision`).
- On reconnect, `POST /api/v1/sync/push-notes` compares `base_revision` against the server's `sync_revision`. Any mismatch returns an explicit conflict record containing the server version rather than silently overwriting newer edits.

## 3. AI Routing & Provider Adapters

- Supported formats: `openai_compat`, `anthropic_compat`, `custom_http`, and `bedrock` (guarded until AWS IAM/STS credentials are present).
- Providers are resolved strictly by explicit selection or workspace default; KairoOS never silently falls back to a different AI provider or transmits unattached workspace records.
