# FlowLens 2.0 — Repository Audit & Implementation Plan

Date: 2026-12-09 · Branch: `feat/sqlite-support` (includes the SQLite port and
local no-auth deployment; both are preserved by this plan).

## 1. Audit summary

FlowLens already contains a complete Phase-4-style Isolation Forest pipeline
plus the surrounding journey/master-graph analytics. FlowLens 2.0 therefore
extends existing modules instead of adding parallel ones. The five other
intelligence models exist only as registry specifications — no training or
inference pipelines are wired for them yet.

### Reusable inventory

| Subsystem | Existing implementation | State |
| --- | --- | --- |
| Tracking / ingestion | Umami `/api/send`, tracker + recorder SDKs, SQLite-backed Prisma store | Complete |
| Session journey | `src/lib/journey-engine.ts`, React Flow journey UI, anomaly banner/overlay (`SessionAnomalyBanner`, `JourneyGraphView`) | Complete |
| Master navigation graph | `src/lib/master-graph-engine.ts`, DFG aggregation query, master-graph UI + filters | Complete |
| Anomaly features | `ml/features.py` — 15 versioned features (`FEATURE_SCHEMA_VERSION = 1.0.0`), transition + trigram baselines, step diagnostics | Complete |
| Anomaly model | `ml/train.py`, `ml/predict.py` (StandardScaler + IsolationForest, versioned artifacts, calibrated scores) | Complete |
| Anomaly insights | `ml/insights.py` — historical comparisons, pattern summaries, supporting observations | Complete |
| Evaluation | `ml/evaluate.py` — synthetic held-out benchmark, sample-size sweep, per-scenario breakdown vs statistical baseline | Complete (synthetic only) |
| Synthetic data | `ml/dataset.py` — 6 normal + 6 unusual reproducible scenarios, clearly tagged `is_synthetic` | Complete |
| Model registry | `ml/registry.py` — specs for all 6 models (min/recommended samples, defaults, limitations) | Specs only for 5 models |
| Artifact store | `ml/model_store.py` — per-website/per-model dirs, atomic saves, training locks, version history, legacy anomaly mirror | Complete |
| Shared preprocessing | `ml/preprocessing.py` — feature-matrix extraction + safe scaling | Complete |
| TS bridge | `src/lib/ml-bridge.ts` — spawns `ml.cli` (JSON stdin/stdout), fast metadata reads, typed contracts for all 6 model types | Complete |
| Jobs/state | `src/lib/ml-jobs.ts` + `MlJob`/`MlModelState` Prisma models — serialized per-(website, model) background queue, status merging | Complete |
| ML API | `src/app/api/websites/[websiteId]/ml/models` — status + train/retrain/predict/evaluate (+ `background: true` enqueue) | Anomaly only; others return CLI "not yet implemented" |
| Anomaly persistence/API/UI | `SessionAnomaly` table, anomalies/session-anomaly routes, Anomalies page, queries in `src/queries/sql/anomalies/` | Complete |
| Dashboard Studio | Widget registry/templates/renderers incl. anomaly intelligence widgets | Complete (anomaly widgets only) |
| Demo data | `public/demo-store`, `scripts/demo-seed.ps1`, `scripts/seed/` generators | Complete |

### Gap matrix vs the 2.0 specification

| 2.0 module | Exists today | Missing (phase) |
| --- | --- | --- |
| Anomaly detection | Full pipeline + UI overlays | Richer rare-sequence/burst evidence (Phase 1); classification tuning for `rare_sequence` (Phase 7) |
| K-Means segmentation | Registry spec only | Training, silhouette selection, PCA projection, cluster profiles, API + UI (Phase 2) |
| Markov navigation prediction | Registry spec only (master graph provides transition data) | Markov training, top-k evaluation, predicted-path overlay (Phase 3) |
| UX friction | Components exist inside anomaly diagnostics/insights | Standalone adaptive scoring model, page/session scores, API + UI (Phase 4) |
| Conversion prediction | Registry spec only | Leakage-free prefix features, chronological validation, goal config, UI (Phase 5) |
| Traffic forecasting | Registry spec only | Holt-Winters + fallbacks, intervals, deviation detection, UI (Phase 5) |
| ML-first dashboard / nav reorg | Studio templates, anomalies page, current sidebar | Intelligence Overview, new sidebar sections, module pages (Phase 6) |
| Model management centre | Partial: `/ml/models` status API + jobs | Dedicated UI, health derivation (Phase 1), latency/eval display (Phase 6) |
| Explainable findings | Anomaly observations/patterns/historical comparisons | Unified finding contract across modules (Phase 6, reusing Phase 1 diagnostics) |

## 2. Phase 1 (this change): shared infrastructure + anomaly improvements

Delivered and verified:

- `ml/registry.py::assess_sufficiency()` — single sufficiency contract for all
  six models (min/recommended samples; both-classes requirement for the
  conversion classifier; seasonal-history flag for forecasting). Anomaly
  training now sources its thresholds from the registry (values unchanged:
  15 / 50) while preserving its public constants and response shape.
- `ml/health.py::build_model_health()` + CLI `health` action — deterministic
  per-model health (`healthy` / `preliminary` / `stale` (>30 days) /
  `untrained`) derived only from stored metadata/history, with warnings.
  No fabricated metrics.
- `ml/features.py` diagnostics (additive, feature schema stays `1.0.0` so
  existing artifacts remain loadable): per-trigram rarity scores and baseline
  counts (rare = unseen **or** rarity ≥ 0.8), `unseen_transition_count`,
  `unseen_trigram_count`, mean/max trigram rarity, `rapid_transition_count`,
  `burst_max_10s` (densest rolling 10-second window), and `loop_details`
  (node, revisits, first step).
- `ml/insights.py`: rare-sequence patterns now carry the actual unseen
  sequences (`sequences`, `unseen_trigrams`), and observations call out
  never-observed navigation sequences explicitly.
- `src/lib/ml-bridge.ts`: `MlModelHealth` type; pattern type gains
  `sequences` / `unseen_trigrams`.
- Tests: `ml/tests/test_health.py` (sufficiency + health) and diagnostics
  extensions in `ml/tests/test_features.py` — 19/19 Python tests pass.
- Evaluation refreshed on the SQLite build (see `EVALUATION.md` §5):
  Isolation Forest F1 0.9474 / ROC-AUC 1.0 / FPR 0.0 on held-out synthetic
  data. Known weakness unchanged: `rare_sequence` *classification* accuracy
  is 0.40 (mean score ≈ 0.50) — Phase 1 improves its evidence/diagnostics,
  not its classifier score; tuning is deferred to Phase 7 evaluation.

Existing artifacts remain compatible: the 15-feature schema version is
unchanged and all diagnostics additions are additive JSON fields.

## 3. Implementation plan (Phases 2–7)

- **Phase 2 — Behavioural clustering.** `ml/clustering.py`: shared
  `extract_feature_matrix` → `StandardScaler` → K-Means over k=2..6 selected
  by silhouette score → PCA(2) coordinates stored per session → centroid
  profiles (dominant features vs global median) with interpretable labels
  generated from centroid characteristics. CLI `train/predict` for
  `clustering`; extend `/ml/models` action handling + a
  `GET /websites/[id]/ml/clusters` route; scatter-plot UI page. Tests:
  silhouette > 0 on synthetic cohorts, schema/sufficiency guards.
- **Phase 3 — Navigation prediction.** `ml/markov.py`: Laplace-smoothed
  first-order transition matrix from chronological sequences (reuse
  `compute_transition_baseline` node ids); ranked top-k next-step
  predictions; held-out top-1/top-3 accuracy evaluation; deviation flag when
  an observed transition has probability below a configurable threshold.
  Overlay predicted paths on journey/master graphs via existing pattern
  payloads. API: `predict` for `navigation_prediction` + journey-scoped
  route.
- **Phase 4 — UX friction.** `ml/friction.py`: adaptive per-website scoring
  blending loop/repeat/error/rapid/duration evidence normalized against the
  website baseline (reuse `compute_baseline_stats` + diagnostics from
  Phase 1); session- and page-level scores with evidence lists; labelled
  synthetic scenarios for detection evaluation (extend `ml/dataset.py`).
- **Phase 5 — Conversion + forecasting.** `ml/conversion.py`: goal
  definition (event name or path), leakage-free prefix features (events
  before the goal event only), chronological split, RandomForest with
  probability calibration reporting, permutation/feature importance,
  insufficient-data states. `ml/forecasting.py`: daily series from
  `website_event` counts; Holt-Winters when ≥ 2 seasonal cycles, damped
  trend / naive fallbacks otherwise; MAE/RMSE vs naive baseline; deviation
  detection from prediction intervals (statsmodels ETS).
- **Phase 6 — ML-first dashboard.** Sidebar reorganization into
  Intelligence / Analytics / System (existing routes preserved: anomalies →
  Anomaly Explorer, sessions, master graph, funnels, reports, studio);
  Intelligence Overview page composing real API data (anomaly rate, health
  via Phase 1, clusters, friction, conversion, forecast, findings timeline);
  new pages per module; Dashboard Studio widgets for each visualization
  (PCA scatter, Sankey already exists for flows, friction heatmap,
  forecast/interval chart, feature importance, evaluation charts); Model
  Management page consuming `/ml/models` + `health`.
- **Phase 7 — Evaluation & hardening.** Per-model evaluation reports
  (clearly separating synthetic, automated-browser, and human traffic);
  contamination/threshold tuning for `rare_sequence`; load/performance
  checks on the 8–16 GB Windows target; docs sweep (`README`,
  `ARCHITECTURE`, `INSTALLATION`, `USER_GUIDE`, `LIMITATIONS`,
  `EVALUATION`); full test suites + production build.

## 4. Constraints and risks

- **Compatibility:** keep `FEATURE_SCHEMA_VERSION = 1.0.0` until a coordinated
  artifact bump; diagnostics additions are additive only.
- **Background work:** training already runs through the serialized
  per-(website, model) job queue (`ml-jobs.ts`) and Python training locks;
  new pipelines must reuse both, never block analytics requests.
- **SQLite (current deployment):** single-writer — background ML jobs are
  serialized in-process, which matches the queue design. Date bucketing is
  UTC-only (known limitation from the SQLite port).
- **Authentication:** this local deployment intentionally removed login
  (every request runs as admin). The 2.0 brief says "preserve authentication";
  restoring it for a hosted deployment means restoring `checkAuth` in
  `src/lib/auth.ts` — the ML APIs already call the permission helpers.
- **No fabricated metrics:** every dashboard number must trace to recorded
  data or a persisted model output; insufficient-data states are first-class.
