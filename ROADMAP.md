# FlowLens — Development Roadmap

## Phase 0: Foundation & Baseline Verification (Sep 4–7, 2026)
- [x] Clone upstream Umami (`v3.5.0`) into `FlowLens` (`4shil/FlowLens`) on branch `phase-0`.
- [x] Inspect repository architecture, Prisma schema, event collection, session queries, and UI components.
- [x] Configure Windows local environment (Node.js, `pnpm 12.3.4`, PostgreSQL 16).
- [x] Build and run stock Umami locally; verify login, website registration, and `/api/send` event collection.
- [x] Author `PRD.md`, `ARCHITECTURE.md`, `ROADMAP.md`, and `AGENTS.md`.
- [x] Commit Phase 0 documentation locally.

## Phase 1: Individual User Journey Graph (Sep 8–11, 2026)
- Install `@xyflow/react`.
- Build a pure TypeScript event-sequence-to-graph transformer (`src/lib/journey-graph.ts`) with unit tests.
- Add `SessionJourneyGraph.tsx` and integrate it as a tab in `SessionProfile.tsx`, reusing `useSessionActivityQuery`.

## Phase 2: Aggregated Website Navigation Graph (Sep 12–21, 2026)
- Implement `getNavigationGraph.ts` SQL query in `src/queries/sql/journeys/` to compute page-to-page transition counts and drop-offs.
- Add `GET /api/websites/[websiteId]/journeys/graph` route with existing auth/filter guards.
- Add interactive React Flow site navigation graph view under `(reports)/journeys/`.

## Phase 3: ML-Based Session Anomaly Detection (Sep 22–29, 2026)
- Initialize `uv` Python environment with `scikit-learn` and `numpy` (CPU-only).
- Implement `ml/anomaly_detector.py` using `IsolationForest` on anonymous session behavioral features + unit tests (`pytest`).
- Add `POST /api/websites/[websiteId]/sessions/anomalies` and surface anomaly badges/scores in `SessionsTable.tsx` and `SessionProfile.tsx`.

## Phase 4: Automated Behavioral Insights (Sep 30–Oct 7, 2026)
- Generate deterministic behavioral insights from top navigation paths, drop-off nodes, and Isolation Forest anomaly summaries.
- Display insights card in the Journeys / Overview UI.

## Phase 5: Integration Testing, Evaluation & Final Polish (Oct 8–13, 2026)
- Run full test suite (`pnpm test`, `pytest`), lint, type-check, and production build verification.
- Finalize academic documentation and Phase completion reports.
