# Phase 3 Completion Report — Aggregated Website Master Navigation Graph

## 1. Summary
- **Phase:** Phase 3 — Aggregated Website Master Navigation Graph (`/websites/[websiteId]/master-graph`)
- **Branch:** `phase/03-master-graph` (merged into `main` via merge commit and deleted)
- **PR URL:** https://github.com/4shil/FlowLens/pull/3
- **Merge Commit Hash:** `23e30f2ab` (`2026-12-01 06:58:29 +0530`)

---

## 2. Implemented Features

### 1. Aggregate Directly-Follows Graph (DFG) Engine (`src/lib/master-graph-engine.ts`)
- **Trace-Isolated DFG Aggregation:** Groups raw navigation events strictly by `${sessionId}::${visitId}` so unrelated sessions never produce artificial transitions.
- **URL Normalization & Sanitization:** Reuses `normalizeUrlPath` and `sanitizeQueryString` from Phase 2 (`src/lib/journey-engine.ts`), redacting sensitive parameters (`token`, `api_key`, `password`, etc.) with `[REDACTED]`.
- **Node & Edge Metrics:** Calculates `totalVisits`, `uniqueVisitors`, `incomingTransitions`, `outgoingTransitions`, `entryCount`, `exitCount`, `observedExitRate`, `mostCommonNextPages`, `transitionCount`, `uniqueSessions`, `avgDurationMs`, `minDurationMs`, `maxDurationMs`, and `percentageOfSourceOutgoing`.
- **Loop & Cycle Detection:** Identifies self-loops, bidirectional cycles, and repeated navigation loops (`loopPatterns`), tagging participating edges and nodes.
- **Layered DAG Placement & Scaling:** Computes deterministic left-to-right BFS ranks seeded by entry pages; scales node width by visit volume (`visualScale`) and edge thickness (`1.5px–6px`) by transition frequency.
- **Visual Encoding Roles:** Green (`#22c55e`) for common entry points, Blue (`#38bdf8`) for regular pages, Orange (`#f97316`) for high observed exit rates, Purple (`#a855f7`) for custom events, and Red (`#ef4444`) for recorded errors only.

### 2. Automated Statistical Insights Engine (`src/lib/master-graph-insights.ts`)
- Generates deterministic, explainable insights backed by exact numerical evidence across 7 categories:
  1. Highest traffic node
  2. Primary entry point
  3. Dominant navigation path
  4. High observed exit share / exit point (explicitly framed as last-observed telemetry rather than inferred abandonment)
  5. Repeated navigation loops
  6. Longest observed inter-event interval (explicitly noted as reading/idle time rather than performance latency)
  7. Rare single-occurrence paths

### 3. Bounded SQL Query & Secured API Endpoint
- **SQL Query (`src/queries/sql/journeys/getNavigationGraph.ts`):** Queries `website_event` joined with `session` metadata (`device`, `browser`, `os`, `country`) using Umami's `parseFilters(..., { joinSession: true })`, bounded by `limit` (default `5000`, max `10000`) to remain fast on ordinary laptops.
- **API Route (`src/app/api/websites/[websiteId]/journeys/master-graph/route.ts`):** Enforces `canViewWebsiteSection(auth, websiteId, 'journeys')` to prevent cross-website data leakage, validates query parameters via `masterGraphQuerySchema`, and returns `{ graph, insights, generatedAt }`.
- **OpenAPI & Client (`contract.ts`, `packages/api-client`):** Registered as explicit OpenAPI operation `getWebsiteMasterGraph` (`187/187` explicit operations).

### 4. Interactive Master Graph UI & Explorer Integration (`src/components/master-graph/`, `MasterGraphPage.tsx`)
- **Canvas (`MasterGraphView.tsx`):** Reuses `@xyflow/react` with zoom/pan, minimap, fit-to-view controls, draggable nodes, search highlighting, truncation notice for capped graphs, and fullscreen mode.
- **Obsidian Theme Scoping (`MasterGraph.module.css`):** Integrates seamlessly with Umami's Light/Dark modes for outer filter/insight cards while scoping Obsidian dark-slate tokens (`#0f172a` canvas, `#1e293b` cards, `#f8fafc` text) inside `.graphWrapper`.
- **Filtering Controls (`MasterGraphFilters.tsx`):** Supports Website, Umami Date Range & Filter Bar (`WebsiteControls`), Node Search, Event Types (`all`, `pageviews`, `events`), Device, Browser, Entry Page, Last Observed Page, Min Transition Frequency, Max Displayed Nodes, and Simplified View toggle.
- **Inspection Panels & Phase 2 Linking (`MasterNodeDetailPanel.tsx`, `MasterEdgeDetailPanel.tsx`):** Displays full node/edge metrics and clickable session ID links opening directly in `/websites/[websiteId]/user-journey?session=[id]`.
- **Lightweight Polling (`useMasterGraphQuery.ts`):** Refreshes every `15s` when enabled using `placeholderData: keepPreviousData`, preserving node drag positions, viewport, and selection state, plus manual refresh button, toggle, and last-updated timestamp.

---

## 3. Graph Aggregation Algorithm Summary
1. Filter events (`eventType !== 5`, optional `device`/`browser` match) and partition chronologically per trace (`sessionId::visitId`).
2. Normalize page paths/custom events/errors and deduplicate double-fire jitter within `250ms`.
3. Apply `eventMode` filter before edge pairing so stripping custom events cleanly bridges page-to-page transitions within the same trace; filter traces matching `entryPage` and `exitPage`.
4. Accumulate node frequency/unique session sets/entry-exit counts and directed `source => target` transitions with inter-event $\Delta t$ durations and loop slice tracking.
5. Keep top `maxNodes` nodes by visit volume, filter edges by `minTransitionFrequency`, assign BFS ranks from entry nodes, and emit React Flow nodes/edges plus statistical insights.

---

## 4. Validation, Performance & Browser Verification Results

### Static Analysis, Tests & Production Build
- **Biome Check (`pnpm exec biome check` on all 22 Phase 3 files):** Passed (`0` errors, `0` warnings).
- **TypeScript (`pnpm exec tsc --noEmit`):** Passed (`0` errors across full repository).
- **OpenAPI Spec Validation (`pnpm openapi:check`):** Passed (`187/187` explicit operations, `0` inferred).
- **Phase 3 Unit & Integration Tests (`vitest`):** `5/5` test files passed, `16/16` tests passed:
  - `src/lib/master-graph-engine.test.ts` (5 tests)
  - `src/lib/master-graph-insights.test.ts` (2 tests)
  - `src/app/api/websites/[websiteId]/journeys/master-graph/route.test.ts` (2 tests)
  - `src/components/master-graph/MasterGraphView.test.tsx` (5 tests)
  - `src/app/(main)/websites/[websiteId]/master-graph/MasterGraphPage.test.tsx` (2 tests)
- **Full-Repository Vitest (`pnpm vitest run`):** `195/196` test files passed, `1410/1411` tests passed. The 1 failing test is a pre-existing upstream timezone test (`src/lib/date.test.ts > getPeriodDateRange > resolves today using the supplied timezone before converting to UTC`) unrelated to Phase 3 files.
- **Production Build (`pnpm run build`):** Passed cleanly with Next.js Turbopack, building `/api/websites/[websiteId]/journeys/master-graph` and `/websites/[websiteId]/master-graph`.

### Live Database & Browser Verification (`http://localhost:3000`)
- **Known Navigation Patterns Ingested via `POST /api/send`:**
  - Pattern A (Chrome): `/` -> `/features` -> `/pricing` -> custom event `signup-click`
  - Pattern B (Firefox): `/` -> `/features` -> `/pricing`
  - Pattern C (Mobile Safari, loop): `/` -> `/docs` -> `/` -> `/docs` -> `/checkout`
  - Pattern D (Android Chrome, error): `/blog` -> `/404`
- **Observed API Results (`GET /api/websites/[websiteId]/journeys/master-graph`):**
  - Unauthenticated authorization test: `401 Unauthorized` (tenant/website isolation verified).
  - Authorized query response: `200 OK`, latency measured **`10ms–16ms`** across PostgreSQL `16.6` (`5` sessions, `16` events, `11` transitions, `10` nodes, `8` edges, exact edge counts verified: `/ -> /features` = `2`, `/features -> /pricing` = `2`, `/ -> /docs` = `2`, `/docs -> /` = `1`, `/docs -> /checkout` = `1`, `/blog -> /404` = `1`).
- **Headless Chromium Playwright Verification:**
  - Verified login, React Flow canvas rendering, node click (`MasterNodeDetailPanel`), Phase 2 session explorer link (`/websites/.../user-journey?session=...`), insight click -> `MasterEdgeDetailPanel`, and Fullscreen toggle with `0` React/JS page errors.
  - Verified screenshots captured in conversation artifacts:
    - `master-graph-overview.png`
    - `master-graph-node-detail.png`
    - `master-graph-insights.png`
    - `master-graph-edge-detail.png`

---

## 5. Commits on `phase/03-master-graph` (Actual Timestamps)

| Hash | Actual Timestamp | Message |
|---|---|---|
| `4aae676d5` | `2026-12-01 06:15:20 +0530` | `feat(master-graph): implement aggregate DFG process discovery engine` |
| `334682f5c` | `2026-12-01 06:15:20 +0530` | `test(master-graph): validate DFG transitions, sanitization, loops, and filters` |
| `3e704a186` | `2026-12-01 06:15:20 +0530` | `feat(insights): implement deterministic behavioral insights engine` |
| `e15c7425d` | `2026-12-01 06:18:28 +0530` | `feat(master-graph): add bounded getNavigationGraph SQL query` |
| `cef3d5df9` | `2026-12-01 06:18:28 +0530` | `feat(api): add master-graph analytics endpoint with OpenAPI contract` |
| `9b3fb0c12` | `2026-12-01 06:18:28 +0530` | `test(auth): validate master-graph website authorization and aggregation` |
| `18a04a369` | `2026-12-01 06:21:25 +0530` | `feat(hooks): add useMasterGraphQuery polling hook` |
| `0ad9eacb0` | `2026-12-01 06:21:25 +0530` | `feat(ui): implement MasterGraphNode and weighted MasterGraphEdge` |
| `715a09ad2` | `2026-12-01 06:21:25 +0530` | `feat(ui): add node and edge inspection panels with session explorer links` |
| `31e4f9f5f` | `2026-12-01 06:21:26 +0530` | `feat(ui): add graph filters and automated statistical insights card` |
| `5973525e7` | `2026-12-01 06:21:26 +0530` | `feat(ui): implement interactive MasterGraphView canvas and component tests` |
| `3de059c6b` | `2026-12-01 06:22:45 +0530` | `feat(ui): implement MasterGraphPage with polling and insights` |
| `5fe3c8626` | `2026-12-01 06:22:45 +0530` | `test(master-graph): validate MasterGraphPage rendering, polling, and filters` |
| `2f9e68e44` | `2026-12-01 06:26:23 +0530` | `chore(api-client): regenerate generated client for master-graph` |
| `49bce390d` | `2026-12-01 06:37:45 +0530` | `fix(ui): scope Obsidian dark-slate CSS tokens inside MasterGraph canvas` |
| `c8322e86f` | `2026-12-01 06:43:07 +0530` | `docs(graph): document process discovery algorithm` |
| `23e30f2ab` | `2026-12-01 06:58:29 +0530` | `Merge pull request #3 from 4shil/phase/03-master-graph` |

- **Daily Commit Count (`2026-12-01`):** `16` Phase 3 commits + `1` merge commit (`23e30f2ab`) + `1` Phase 3 docs commit on `main` (`18` Phase 3 commits total; `48` total commits across repository on `2026-12-01`). Planning targets of `200–240` multi-day commits were not artificially padded with empty commits, in accordance with strict git integrity rules.

---

## 6. Known Limitations & Phase 4 Readiness
- **Event Sampling Bound:** `getNavigationGraphEvents` caps retrieval at `5000` recent events (`MAX_EVENT_LIMIT = 10000`) per request to prevent browser/server stalls on ordinary laptops; extremely high-volume multi-month periods display transitions computed over the most recent `5000–10000` events.
- **Remote CI Secret Scan Delay:** PR #3 was merged after local validation passed (`tsc`, `biome`, `vitest`, `openapi:check`, `next build`, and Playwright) while GitHub-hosted Actions runners were queued, per explicit user directive (`skip cicd`).
- **Phase 4 Readiness:** All Phase 3 graph infrastructure is merged into `main`. Phase 4 (`CPU-Only ML Session Anomaly Detection` via `scikit-learn` `IsolationForest` under `ml/anomaly_detector.py` and `/websites/[websiteId]/anomalies`) is ready to begin from `main`.
