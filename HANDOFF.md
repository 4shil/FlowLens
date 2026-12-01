# FlowLens — Session Handoff

## Current Environment
- **Workspace:** `C:\Users\ashil\AI-Projects\WebAL` (GitHub remote `origin`: `https://github.com/4shil/FlowLens.git`, `upstream`: `https://github.com/umami-software/umami.git`)
- **Active Branch:** `main` (synced with `origin/main` at PR #4 merge `3e94f857a`)
- **Database:** PostgreSQL `16.6` (`%LOCALAPPDATA%\PostgreSQL\16`) running on `127.0.0.1:5432` (`flowlens` DB, 28 Prisma migrations applied including `session_anomaly`)
- **Python ML Runtime:** `.venv` managed via `uv` (`Python 3.14.9`, CPU-only `scikit-learn==1.9.1`, `numpy==2.5.5`, `scipy==1.18.1`, `joblib==1.6.0`, `pytest==8.4.2`)
- **App Server:** Verified production build (`pnpm run build` + `pnpm start` / standalone)

## Completed Milestones
1. **Phase 0:** Umami architecture baseline, environment setup, database verification, and core documentation.
2. **Phase 1:** FlowLens branding, navigation structure, and feature placeholders (PR #1).
3. **Phase 2:** Interactive User Journey Mapping with `@xyflow/react`, `journey-engine`, playback controls, session explorer, and `SessionProfile` integration (PR #2).
4. **Phase 3:** Aggregated Master Navigation Graph with DFG discovery (`master-graph-engine`), bounded SQL query (`getNavigationGraph`), statistical insights (`master-graph-insights`), filters, node/edge inspection drawers, and polling (PR #3).
5. **Phase 4:** CPU-only Isolation Forest anomaly detection (`ml/`), `session_anomaly` table, Node-to-Python bridge (`src/lib/ml-bridge.ts`), `/websites/[websiteId]/anomalies` dashboard, synthetic benchmark evaluation, and User Journey / Master Graph anomaly integrations (PR #4).

## Next Step (Phase 5)
1. Synchronize `main` and create branch `phase/05-behavioral-insights`.
2. Combine Master Graph navigation metrics and persisted `session_anomaly` summaries into unified automated behavioral insights.
3. Surface the insights summary card in the Overview / Journeys UI.
4. Complete final academic evaluation, documentation polish, and PR #5 lifecycle.
