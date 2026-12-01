# Phase 4 Completion Report — CPU-Only ML Session Anomaly Detection

## 1. Summary
- **Phase:** Phase 4 — CPU-Only ML Session Anomaly Detection (`/websites/[websiteId]/anomalies`)
- **Branch:** `phase/04-machine-learning` (merged into `main` via merge commit and deleted)
- **PR URL:** https://github.com/4shil/FlowLens/pull/4
- **Merge Commit Hash:** `3e94f857a` (`2026-12-01 11:45:08 +0530`)

---

## 2. Implemented Architecture & Features

### 1. Python CPU-Only ML Pipeline (`ml/`)
- **Environment (`ml/requirements.txt`, `.venv`):** Managed with `uv` (Python `3.14.9`), pinned to CPU-only packages (`scikit-learn==1.9.1`, `numpy==2.5.5`, `scipy==1.18.1`, `joblib==1.6.0`, `pytest==8.4.2`). No GPU or CUDA dependencies.
- **Feature Engineering (`ml/features.py`):** Extracts 15 versioned numerical features (`FEATURE_SCHEMA_VERSION = "1.0.0"`) from anonymous session traces (`sessionId`, `createdAt`, `urlPath`, `eventType`, `eventName`) with jitter deduplication:
  - `total_page_visits`, `unique_pages_visited`, `total_custom_events`
  - `observed_duration_sec`, `avg_transition_sec`, `min_transition_sec`, `max_transition_sec`, `std_transition_sec`
  - `page_revisit_ratio`, `navigation_loop_count`, `events_per_minute`, `unique_page_ratio`
  - `repeated_action_frequency`, `navigation_path_rarity`, `recorded_error_frequency`
- **Reproducible Synthetic Dataset (`ml/dataset.py`):** Fixed-seed (`SEED = 42`) normal and unusual session generator (`is_synthetic=True`) with strict train/test separation preventing leakage.
- **Atomic Model Store & Locking (`ml/model_store.py`):** Per-website `model.joblib` and `metadata.json` saved atomically via temporary files + `os.replace`, guarded by `train.lock` to prevent concurrent training corruption.
- **Training & Inference (`ml/train.py`, `ml/predict.py`):** CPU-only `IsolationForest` (`n_estimators=100`, `n_jobs=1`, `MIN_TRAINING_SAMPLES = 15`), normalized `[0, 1]` anomaly scoring, and explicit `insufficient_data` guard when `< 15` sessions exist.
- **Statistical Baseline Insights (`ml/insights.py`):** Compares individual session features against website `median`, `p90`, and `p95` distributions to generate neutral supporting observations without inventing unsupported intent.
- **Synthetic Benchmark & CLI (`ml/evaluate.py`, `ml/cli.py`):** Evaluates `IsolationForest` against a `p95 >= 2` statistical baseline on held-out synthetic sessions and exposes JSON stdin/stdout actions (`status`, `train`, `retrain`, `predict`, `evaluate`).

### 2. Database, Bridge & API Layer
- **Database Schema (`prisma/schema.prisma`, `prisma/migrations/20261201054747_add_session_anomaly/`):** Added `SessionAnomaly` (`session_anomaly` table) storing `website_id`, `session_id`, `model_version`, `anomaly_score`, `classification`, `observations`, `features`, and `analyzed_at`.
- **Node-to-Python Bridge (`src/lib/ml-bridge.ts`):** Spawns `.venv` Python (`-m ml.cli`) with `resolveMlRuntimeRoot` walking up parent directories so both `next start` / dev and standalone builds locate `.venv` and `ml/cli.py`.
- **Bounded Queries (`src/queries/sql/anomalies/sessionAnomalies.ts`):** Bounded session trace extraction, upsert persistence, KPI summary/histogram aggregation, and single-session lookup.
- **Secured API Routes & OpenAPI (`src/app/api/websites/[websiteId]/anomalies/`, `src/app/api/websites/[websiteId]/sessions/[sessionId]/anomaly/`):** Enforces `canViewWebsiteSection(auth, websiteId, 'sessions')` for reads/analysis/evaluation and `canUpdateWebsite(auth, websiteId)` for `train`/`retrain`; OpenAPI spec updated (`190/190` explicit operations) and `packages/api-client` regenerated.

### 3. Dashboard, User Journey & Master Graph Integration
- **Anomaly Detection Dashboard (`/websites/[websiteId]/anomalies`):** Features KPI cards, `Train Model` / `Retrain Model` / `Analyze Sessions` / `Evaluate Benchmark` controls, anomaly score distribution chart, synthetic benchmark comparison table, searchable session anomaly table, and insufficient-data/empty/error states.
- **User Journey & Session Profile (`SessionAnomalyBanner.tsx`, `JourneyGraphView.tsx`, `UserJourneyPage.tsx`, `SessionProfile.tsx`):** Displays the session's anomaly score, classification, and supporting observations alongside rapid-transition edge highlights.
- **Master Graph (`MasterGraphFilters.tsx`, `MasterNodeDetailPanel.tsx`, `MasterEdgeDetailPanel.tsx`, `MasterGraphPage.tsx`):** Adds `Session Type` (`all` | `normal` | `unusual`) filtering and surfaces `unusualSessionCount` / `unusualTransitionCount`.

---

## 3. Verification & Measured Metrics

### 1. Automated Test Suites (Post-Final-Edit)
- **Python ML Suite (`.venv\Scripts\python.exe -m pytest ml\tests -v`):** **9/9 passed** in `3.27s` (`test_features.py` 3/3, `test_ml.py` 6/6).
- **Phase 4 Vitest Suites (`pnpm vitest run ...`):** **5/5 files, 14/14 tests passed**:
  - `src/lib/master-graph-engine.test.ts` (5/5)
  - `src/app/api/websites/[websiteId]/journeys/master-graph/route.test.ts` (2/2)
  - `src/app/api/websites/[websiteId]/anomalies/route.test.ts` (3/3)
  - `src/app/(main)/websites/[websiteId]/user-journey/UserJourneyPage.test.tsx` (2/2)
  - `src/app/(main)/websites/[websiteId]/anomalies/AnomaliesPage.test.tsx` (2/2)
- **Build & Static Checks:** `pnpm exec biome check`, `pnpm exec tsc --noEmit`, `pnpm openapi:generate` (`190/190` explicit ops), and `pnpm run build` all exited `0`.

### 2. Live PostgreSQL + Production Server + Playwright Verification
- **Real Sessions Tested:** `17` sessions in `flowlens` PostgreSQL (`15` normal, `2` unusual flagged; `11.8%` anomaly rate).
- **Model Training & Persistence:** Trained `iforest-v1` in `80.22 ms`, artifact size `31,677` bytes (`31.7 KB`).
- **Live Inference Latency:** `11.83 ms` for `17` sessions.
- **Auth Check:** Unauthenticated `GET /api/websites/[websiteId]/anomalies` returned `401`.
- **Browser UI:** Verified Anomaly Detection dashboard, benchmark table, User Journey anomaly banner, and Master Graph `Unusual Sessions` filter in live Chromium.

### 3. Synthetic Held-Out Benchmark (`SEED = 42`, `is_synthetic = true`, `110` train / `80` test: `60` normal, `20` unusual)
| Metric | Isolation Forest (`iforest-v1`) | Statistical Baseline (`p95 >= 2`) |
| --- | --- | --- |
| Precision | `1.0000` | `1.0000` |
| Recall | `0.9000` | `0.8500` |
| F1 Score | `0.9474` | `0.9189` |
| ROC-AUC | `1.0000` | `0.9950` |
| False Positive Rate | `0.0000` | `0.0000` |
| Confusion Matrix | `TN=60, FP=0, FN=2, TP=18` | `TN=60, FP=0, FN=3, TP=17` |
| Training Duration | `79.18 ms` | — |
| Inference Latency | `19.30 ms` | `6.29 ms` |
| Artifact Size | `105,378` bytes | — |

---

## 4. Known Limitations & Phase 5 Readiness
- **Standalone Mode Tracing:** Next.js `output: 'standalone'` copies `ml/` into `.next/standalone/ml/` without `.venv/`, so standalone deployments must ensure `.venv/` is reachable in parent directories or run from project root.
- **Pre-existing Upstream Test:** Full-repo `pnpm vitest run` has 1 pre-existing upstream timezone test failure in `src/lib/date.test.ts`, unrelated to FlowLens.
- **Phase 5 Readiness:** Persisted `session_anomaly` records, statistical baselines, and Master Graph navigation metrics are ready to power Phase 5 automated behavioral insights and final academic evaluation.
