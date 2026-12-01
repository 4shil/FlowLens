# FlowLens — Session Handoff

## Current Environment
- **Workspace:** `C:\Users\ashil\AI-Projects\WebAL` (GitHub remote `origin`: `https://github.com/4shil/FlowLens.git`, `upstream`: `https://github.com/umami-software/umami.git`)
- **Active Branch:** `main` (synced with `origin/main` at PR #3 merge `23e30f2ab`)
- **Database:** PostgreSQL `16.6` (`%LOCALAPPDATA%\PostgreSQL\16`) running on `127.0.0.1:5432` (`flowlens` DB, 27 Prisma migrations applied)
- **App Server:** Built `.next/standalone` bundle verified cleanly on `http://localhost:3000` (when running standalone manually, copy `.next/static` and `public` into `.next/standalone`)

## Completed Milestones
1. **Phase 0:** Umami architecture baseline, environment setup, database verification, and core documentation.
2. **Phase 1:** FlowLens branding, navigation structure, and feature placeholders (PR #1).
3. **Phase 2:** Interactive User Journey Mapping with `@xyflow/react`, `journey-engine`, playback controls, session explorer, and `SessionProfile` integration (PR #2).
4. **Phase 3:** Aggregated Master Navigation Graph with DFG discovery (`master-graph-engine`), bounded SQL query (`getNavigationGraph`), statistical insights (`master-graph-insights`), filters, node/edge inspection drawers, and polling (PR #3).

## Next Step (Phase 4)
1. Synchronize `main` and create branch `phase/04-anomaly-detection`.
2. Initialize CPU-only Python `3.12` environment via `uv` (`scikit-learn`, `numpy`, `pytest`) without GPU/CUDA dependencies.
3. Implement `ml/anomaly_detector.py` using `IsolationForest` on anonymous session behavioral features (`views`, `events`, `visits`, `totaltime`, `unique_paths`, `events_per_minute`, loops/dwell metrics) + `pytest` suite.
4. Expose `/api/websites/[websiteId]/sessions/anomalies` and surface anomaly scores and explainable reason tags in `/websites/[websiteId]/anomalies`, `SessionsTable.tsx`, and `SessionProfile.tsx`.
5. Run full validation, build, and automated PR lifecycle.
