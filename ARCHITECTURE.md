# FlowLens — System Architecture

FlowLens extends Umami (`v3.5.0`, MIT) with behavioral graph analytics and CPU-only session anomaly detection while preserving Umami's Next.js App Router monolith, Prisma ORM, and PostgreSQL storage.

## High-Level Architecture

```mermaid
flowchart LR
  Browser["Tracked Browser / Demo Store (/script.js)"] -->|POST /api/send| Ingest["Umami Event Ingestion API"]
  Ingest --> PG[("PostgreSQL (Session, WebsiteEvent, SessionAnomaly)")]
  PG --> JourneyEngine["Phase 2: Journey Engine (src/lib/journey-engine.ts)"]
  PG --> MasterEngine["Phase 3: DFG Master Graph (src/lib/master-graph-engine.ts)"]
  PG --> Bridge["Phase 4: Node-to-Python Bridge (src/lib/ml-bridge.ts)"]
  Bridge -->|JSON stdin/stdout| PythonML["CPU-Only Isolation Forest (ml/cli.py)"]
  PythonML -->|Atomic save| Artifacts["ml/artifacts/<websiteId>/ (model.joblib, metadata.json)"]
  JourneyEngine --> UI["Next.js React Flow & Zen UI"]
  MasterEngine --> UI
  Bridge --> UI
```

## Database Design

FlowLens reuses Umami's `Website`, `Session`, and `WebsiteEvent` tables and adds `SessionAnomaly` (`session_anomaly` via Prisma migration `20261201054747_add_session_anomaly`):
- Unique composite key `(website_id, session_id)` with cascading delete on `Website` and `Session`.
- Stores `model_version`, `anomaly_score` (`Float`), `classification` (`normal` | `unusual`), `observations` (`Json`), `features` (`Json`), and `analyzed_at`.
- Indexed on `(website_id, classification, analyzed_at)` for bounded dashboard queries (`limit <= 200`).

## CPU-Only ML Pipeline (`ml/`)

- **15 Versioned Features (`FEATURE_SCHEMA_VERSION = "1.0.0"`):** `total_page_visits`, `unique_pages_visited`, `total_custom_events`, `observed_duration_sec`, `avg_transition_sec`, `min_transition_sec`, `max_transition_sec`, `std_transition_sec`, `page_revisit_ratio`, `navigation_loop_count`, `events_per_minute`, `unique_page_ratio`, `repeated_action_frequency`, `navigation_path_rarity`, `recorded_error_frequency`.
- **Algorithm:** `StandardScaler` + `IsolationForest(n_estimators=100, contamination=0.08, random_state=42, n_jobs=1)`.
- **Performance Optimization:** `status` lookups read `metadata.json` directly in Node (`readModelMetadataFast`) without spawning Python; only `train`, `retrain`, `predict`, and `evaluate` invoke `.venv` Python.

## Security & Privacy Controls

- **RBAC & Isolation:** All journey, master-graph, and anomaly APIs enforce `canViewWebsiteSection` / `canUpdateWebsite` and return `401`/`403` for unauthorized or cross-website access.
- **URL Sanitization:** Sensitive query keys (`token`, `password`, `api_key`, `secret`, `auth`) are redacted to `[REDACTED]` in journey and master-graph engines.
- **Path Traversal & Process Safety:** `website_id` is sanitized to `[a-zA-Z0-9_-]` in both Node and Python; `spawn` runs with `shell: false` and timeout enforcement.
