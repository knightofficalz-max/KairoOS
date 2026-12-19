# KairoOS Development Changelog

All notable milestone changes are documented here with verified build/test status.

## [1.7.0-alpha] - Phase 8 Release & Verification - 2026-12-19

### Verified & Fixed
- **Full Backend & Migration Audit:** Re-ran `pytest -v tests/` (**21/21 passed**) and verified clean Alembic upgrade `0001_initial_schema -> 0002_phase3_saved_prompts (head)` across 30 application tables + `alembic_version`.
- **Security, Secret & Asset Hygiene:** Confirmed zero XSS sinks (`dangerouslySetInnerHTML`, `.innerHTML`, `eval(`) or leaked secret patterns across `backend/app`, `site/src`, `Android/lib`, and `agents/`; verified SHA-256 identity of `lightthemelogo.png` and `darkthemelogo.png` across root, `site/public/`, `site/dist/`, and `Android/assets/`.
- **CI Fix:** Updated [.github/workflows/ci.yml](file:///storage/emulated/0/Venter/HopWeb/Projects/KairoOS/.github/workflows/ci.yml) `site-build` job from `npm ci` to `npm install` (no `site/package-lock.json` committed from Termux FUSE host).
- **Testing Report:** Added [TESTING_REPORT.md](file:///storage/emulated/0/Venter/HopWeb/Projects/KairoOS/docs/TESTING_REPORT.md) documenting verified checks, Android APK local blocker, unconfigured adapters, and Git commit/push readiness.

## [1.6.0-alpha] - Phase 7 Public Website Polish - 2026-12-19

### Added & Upgraded
- **SEO & Metadata:** Enriched [index.html](file:///storage/emulated/0/Venter/HopWeb/Projects/KairoOS/site/index.html) with Open Graph, Twitter Card, theme-color, and honest `SoftwareApplication` JSON-LD; added zero-dependency [PageMeta.tsx](file:///storage/emulated/0/Venter/HopWeb/Projects/KairoOS/site/src/components/PageMeta.tsx) for per-route titles/descriptions across all public and auth routes; added [robots.txt](file:///storage/emulated/0/Venter/HopWeb/Projects/KairoOS/site/public/robots.txt) and [sitemap.xml](file:///storage/emulated/0/Venter/HopWeb/Projects/KairoOS/site/public/sitemap.xml) (with `YOUR_DEPLOYED_DOMAIN` placeholder).
- **Responsive Navigation & Accessibility:** Added skip-to-content link, accessible mobile slide-down navigation drawer, and 4-column editorial footer in [PublicLayout.tsx](file:///storage/emulated/0/Venter/HopWeb/Projects/KairoOS/site/src/components/PublicLayout.tsx) and [global.css](file:///storage/emulated/0/Venter/HopWeb/Projects/KairoOS/site/src/styles/global.css).
- **Editorial Polish & 404 Route:** Added 4-step workflow loop, updated honest release-status matrix, closing CTA banner, cross-linked feature detail pages, honest no-fake-form contact card, and a dedicated [`NotFoundPage`](file:///storage/emulated/0/Venter/HopWeb/Projects/KairoOS/site/src/pages/PublicPages.tsx) in [PublicPages.tsx](file:///storage/emulated/0/Venter/HopWeb/Projects/KairoOS/site/src/pages/PublicPages.tsx) and [App.tsx](file:///storage/emulated/0/Venter/HopWeb/Projects/KairoOS/site/src/App.tsx).

## [1.5.0-alpha] - Phase 6 Advanced Modules - 2026-12-19

### Added & Upgraded
- **Automation Studio:** Built-in templates (`GET /api/v1/automations/templates`: `weekly_research_summary`, `daily_learning_report`, `project_followup_tasks`), pause/resume/edit (`PATCH /api/v1/automations/{workflow_id}`), delete (`DELETE /api/v1/automations/{workflow_id}`), `run_agent` workflow action wired through `_execute_single_agent`, and execution history viewer in `AutomationsPage`.
- **Kairo Browser Captures & Bookmarks:** Added delete endpoints for bookmarks and captures, wired `save_to_knowledge` in `POST /api/v1/browser/captures`, added `POST /api/v1/browser/captures/{id}/to-note` and `/to-knowledge` (always setting `is_verified_source=False`, `source_kind="browser_capture"`, SHA-256 deduplication, normalized term-vector embeddings), and added a Bookmarks tab + conversion actions in `BrowserCapturesPage`.
- **Video Intelligence:** Added `DELETE /api/v1/video/analyses/{analysis_id}`, `POST /api/v1/video/analyses/{analysis_id}/to-note` (summary, timestamped chapters, study flashcards), optional source URL input, and interactive flashcard reveal/flip UI in `VideoIntelligencePage`.
- **Productivity Analytics:** Added `GET /api/v1/analytics/trends?days=7` aggregating strictly measured daily UTC `UsageEvent` rows (zero simulated metrics) with a 7-day trend bar view in `AnalyticsPage`.

### Verified
- `pytest -v tests/`: 21/21 tests passed (including [test_phase6_advanced.py](file:///storage/emulated/0/Venter/HopWeb/Projects/KairoOS/tests/test_phase6_advanced.py)).

## [1.4.0-alpha] - Phase 5 Multi-Agent Center - 2026-12-19

### Added & Upgraded
- **Tool Registry & Real Tool Dispatch:** Added `TOOL_REGISTRY` in [registry.py](file:///storage/emulated/0/Venter/HopWeb/Projects/KairoOS/agents/registry.py), `GET /api/v1/agents/tools`, and workspace-scoped tool execution inside `_run_allowed_tools` capped at `max_steps` with read/write permission enforcement.
- **Agent Lifecycle & Orchestration:** Added `PATCH`/`DELETE /api/v1/agents/{agent_id}` (protecting built-ins from deletion), agent handoff chaining (`POST /api/v1/agents/handoff`), execution cancel & retry (`POST /api/v1/agents/executions/{id}/cancel`, `/retry`), and agent audit logs (`GET /api/v1/agents/audit-logs`).
- **Web UI (`AgentsCenterPage`):** Added Custom Agent Builder (instructions, tool checkboxes, write-approval flag, max steps), enable/disable/delete controls, handoff chain runner, structured step traces, Approve/Cancel/Retry buttons, and live Audit Log feed.

### Verified
- `pytest -v tests/`: 18/18 tests passed (including [test_phase5_agents.py](file:///storage/emulated/0/Venter/HopWeb/Projects/KairoOS/tests/test_phase5_agents.py)).

## [1.3.0-alpha] - Phase 4 Knowledge & Research - 2026-12-19

### Added & Upgraded
- **Document & Book Studio:** In-document page-numbered search (`GET /documents/{id}/search`), grounded AI actions (`summarize`, `key_points`, `flashcards`, `ask` preserving `[p. X]`), side-by-side document comparison (`POST /documents/compare`), annotation deletion, and Markdown notes export (`GET /documents/{id}/export`).
- **Research Studio:** Cross-source Q&A preserving source titles/URLs/capture timestamps (`POST /research/{id}/ask`), contradiction/negation-cue claim comparison (`POST /research/{id}/compare-claims`), verification status selector (`sourced_fact`, `user_claim`, `ai_suggestion`, `unverified`), source/evidence deletion, and structured Markdown report export (`POST /research/{id}/generate-report`).
- **Knowledge Library:** Persistent normalized term-vector embeddings stored in `KnowledgeItem.embedding_json`, tag/scope filters, verify/draft toggle, delete, and related content/backlinks across Notes, Documents, and sibling Knowledge items (`GET /knowledge/{id}/related`).

### Verified
- `pytest -v tests/`: 17/17 tests passed (including [test_phase4_knowledge_research.py](file:///storage/emulated/0/Venter/HopWeb/Projects/KairoOS/tests/test_phase4_knowledge_research.py)).

## [1.2.0-alpha] - Phase 3 AI Infrastructure - 2026-12-19

### Added & Upgraded
- **Capability-Aware AI Router:** Added `select_routed_provider` in [ai_providers.py](file:///storage/emulated/0/Venter/HopWeb/Projects/KairoOS/backend/app/services/ai_providers.py) and `POST /api/v1/ai/router/preview` routing strictly by user choice, task defaults, vision/streaming capabilities, and context requirements with zero silent fallback.
- **Database Migration:** Added `SavedPrompt` and `Message.attachments_json` in [0002_phase3_saved_prompts.py](file:///storage/emulated/0/Venter/HopWeb/Projects/KairoOS/database/versions/0002_phase3_saved_prompts.py).
- **AI Command Center & Key Vault:** SSE streaming with `AbortController` Stop, Regenerate, Continue, Saved Prompts CRUD, file/image attachments, conversation search/rename/archive/export (Markdown/JSON), temporary chats, model discovery (`GET /ai/providers/{id}/models`), key rotation, measured usage breakdown (`GET /ai/usage`), and XSS-safe code-block renderer ([MarkdownMessage.tsx](file:///storage/emulated/0/Venter/HopWeb/Projects/KairoOS/site/src/components/MarkdownMessage.tsx)).
- **SSRF NAT64 Fix:** Unwrapped NAT64 (`64:ff9b::/96`) and IPv4-mapped IPv6 addresses in [security.py](file:///storage/emulated/0/Venter/HopWeb/Projects/KairoOS/backend/app/core/security.py) so real public hosts resolve cleanly on mobile NAT64 networks while blocking private/loopback/metadata IPv4 destinations.
- **Bedrock Adapter Guard:** Checks AWS IAM/STS environment credentials and `boto3`; explicitly reports `unconfigured` when missing.

### Verified
- `alembic -c database/alembic.ini upgrade head`: clean upgrade `0001_initial_schema -> 0002_phase3_saved_prompts`.
- `pytest -v tests/`: 15/15 tests passed (including [test_phase3_ai.py](file:///storage/emulated/0/Venter/HopWeb/Projects/KairoOS/tests/test_phase3_ai.py)).

## [1.1.0-alpha] - Phase 2 Core Workspace - 2026-12-18

### Added & Upgraded
- **Dashboard & Global Navigation:** Quick-Create topbar menu, Workspace creation modal, Notifications popover (`/notifications`), Recent Activity feed (`/activity/recent`), and online/offline sync indicator in [WorkspaceLayout.tsx](file:///storage/emulated/0/Venter/HopWeb/Projects/KairoOS/site/src/components/WorkspaceLayout.tsx) and [WorkspaceModules.tsx](file:///storage/emulated/0/Venter/HopWeb/Projects/KairoOS/site/src/pages/WorkspaceModules.tsx).
- **Notes Studio:** Notebooks creation & filtering, Pinned/Favorites/Archived/Trash views, Trash restore, Note duplication, Templates (Meeting, Research, Spec), debounced autosave, Markdown import/export, side-by-side Version Comparison, Note AI Actions (summarize, extract & create tasks, generate questions, rewrite), and Web offline queue + conflict resolution ([offlineSync.ts](file:///storage/emulated/0/Venter/HopWeb/Projects/KairoOS/site/src/lib/offlineSync.ts)).
- **Projects & Tasks:** Project editing, progress percentage, Goal-to-Tasks breakdown (`POST /projects/{id}/break-goal`), Board/List/Schedule views with overdue badges, interactive Subtask add & toggle, and task sync (`POST /sync/push-tasks`).
- **Android Sync & Offline Editing:** Protected `pendingSync` local notes from remote overwrite, enabled editing existing notes offline-first, and added interactive conflict resolution UI (`Use Server` vs `Keep Local`) in [home_shell.dart](file:///storage/emulated/0/Venter/HopWeb/Projects/KairoOS/Android/lib/screens/home_shell.dart).

### Verified
- `pytest -v tests/`: 13/13 tests passed (including `tests/test_phase2_workspace.py`).
- `site/`: `tsc -b` and `vite build` verified.

## [1.0.0-alpha] - 2026-12-18

### Added
- **Foundation & Brand:** `.gitignore`, `.env.example`, shared design tokens (`shared/tokens/design-tokens.json`), v1 API contract (`shared/contracts/api_v1.json`), and preserved official theme logos across root, `site/public/`, and `Android/assets/`.
- **Backend & Database:** FastAPI application (`backend/app/main.py`), normalized 29-table schema (`backend/app/db/models.py`), Alembic migration (`database/versions/0001_initial_schema.py`), bcrypt + JWT rotation auth, Fernet secret vault, SSRF outbound URL validator, and path-traversal-safe local storage.
- **Core & AI Modules:** Notes with version history & conflict-safe sync (`/sync/push-notes`), Projects & Tasks, AI Providers & strict router, Document Studio, Research Studio, Knowledge Library, 12 built-in + custom Agents (`agents/registry.py`) with write-approval gates, Automations, Browser Captures, Video Intelligence, and measured Productivity Analytics.
- **Web (`site/`):** Public marketing/legal/auth pages plus full responsive authenticated workspace (`/app/*`) built with React, TypeScript, and Vite.
- **Android (`Android/`):** Flutter + Dart application (`main.dart`, `api_client.dart`, `offline_store.dart`, `home_shell.dart`) with Kotlin `MainActivity.kt` (Share Sheet, deep links, notifications) and `KairoQuickTileService.kt`, plus GitHub Actions CI (`.github/workflows/ci.yml`).

### Verified
- `pytest -v tests/`: 11/11 tests passed (auth, isolation, SSRF, key masking, sync conflict detection, documents, research, knowledge, agents, automations, analytics, AI provider mock HTTP test).
- `alembic -c database/alembic.ini upgrade head`: verified clean SQLite schema creation (29 tables + `alembic_version`).
- `site/`: `tsc -b` and `vite build` succeeded (production bundle generated in `site/dist/`).

### Known Blockers / Limitations
- Android APK compilation (`flutter build apk`) could not run locally inside Termux `aarch64` because Flutter SDK and Android SDK build-tools are not packaged for Termux; `.github/workflows/ci.yml` is provided for CI APK builds.
- Amazon Bedrock and external OAuth integrations remain unconfigured until valid runtime credentials are supplied.
