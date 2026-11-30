# Phase 2 Completion Report — Interactive User Journey Mapping

## 1. Summary
- **Phase:** Phase 2 — Interactive User Journey Mapping
- **Branch:** `phase/02-user-journeys` (merged into `main` and deleted)
- **PR URL:** https://github.com/4shil/FlowLens/pull/2
- **Merge Commit Hash:** `c704350b3` (`2026-12-01 01:33:50 +0530`)

---

## 2. Implemented Features

### 1. Journey Reconstruction Engine (`src/lib/journey-engine.ts`)
- **Chronological Sorting & Event Categorization:** Reconstructs sessions from Umami's raw `SessionActivity` stream, ordering events by timestamp and identifying pageviews vs custom events vs errors.
- **Privacy Parameter Sanitization:** Automatically redacts sensitive query parameters (`token`, `access_token`, `refresh_token`, `id_token`, `password`, `pwd`, `secret`, `key`, `api_key`, `auth`, `credit_card`, `ssn`, `email`, `session`, `jwt`, `code`) while preserving parameter names.
- **Dwell Time & Transition Calculation:** Measures observed delta durations between consecutive steps (`durationMs`, human-readable `durationText`) and calculates average transition times across the session.
- **Behavioral Loop & Revisit Detection:** Identifies repeated page visits and directed cycles/loops in visitor navigation, tagging cycle nodes with badges.
- **Deterministic Multi-Row Snake Layout:** Generates clean 2D layout coordinates without third-party heavy layout algorithms, keeping bundles compact.
- **Unit Tests (`src/lib/journey-engine.test.ts`):** 10 exhaustive unit tests covering ordering, loop detection, duration formatting, parameter redaction, and multi-row snake positioning.

### 2. Playback State Management (`src/components/journey/useJourneyPlayback.ts`)
- **Comprehensive Controls:** Implements `play`, `pause`, `restart`, `nextStep`, `prevStep`, `seekToStep`, and `setSpeed`.
- **Variable Speeds:** Supports `0.5x`, `1.0x`, and `2.0x` multipliers.
- **Active State Highlights:** Exposes active step index, timeline progress, and step transitions.
- **Unit Tests (`src/components/journey/useJourneyPlayback.test.ts`):** 4 unit tests validating stepping, boundaries, timer clearing, and playback completion.

### 3. Interactive Graph Visualization (`src/components/journey/`)
- **Custom `JourneyNode` (`JourneyNode.tsx`):**
  - High-contrast color role system:
    - **Green (`#22c55e`):** Session Entry
    - **Blue (`#38bdf8`):** Page View
    - **Purple (`#a855f7`):** Custom Event
    - **Orange (`#f97316`):** Repeated Visit / Navigation Loop
    - **Gray (`#94a3b8`):** Last Activity / Session Exit
    - **Red (`#ef4444`):** Error Event (never default exit to failure)
  - Obsidian-inspired slate styling (`JourneyGraph.module.css`) with status borders, step numbering, dwell time badges, and pulse animation during active playback.
- **Node Detail Inspection Panel (`NodeDetailPanel.tsx`):**
  - Floating inspection drawer opening upon clicking any graph node.
  - Displays formatted URL, sanitized query parameters with redacted indicator badges, exact dwell time, timestamps, hostname, and behavioral tags.
- **Session Journey Statistics Card (`JourneyStatsCard.tsx`):**
  - Metric summary grid: total steps, unique pages, observed session duration, average transition time, and navigation loop count.
  - Detail breakdown: entry page, exit page, most revisited page with count, and view vs event breakdown.
- **Canvas View (`JourneyGraphView.tsx`):**
  - Integrates `@xyflow/react` (`ReactFlow`, `Controls`, `MiniMap`, `Background`).
  - Floating playback bar with scrubber track, step buttons, speed select, and auto-zoom fit view.

### 4. Session Explorer & Page Integration
- **User Journey Page (`src/app/(main)/websites/[websiteId]/user-journey/UserJourneyPage.tsx`):**
  - Split layout:
    - **Left Sidebar:** Searchable session explorer with anonymous avatars, relative timestamps (`DateDistance`), pageviews, events, browser and country badges.
    - **Right Canvas:** Active session header with refresh button, external profile link, floating graph canvas, and stats card.
  - URL synchronization (`?session=<id>`) for direct linking and bookmarking.
  - Full compatibility with Umami's `WebsiteControls` (date ranges, compare, export).
- **Session Profile Integration (`src/app/(main)/websites/[websiteId]/sessions/SessionProfile.tsx`):**
  - Added a dedicated "Journey" tab in the session profile drawer/modal alongside "Activity", "Properties", and "Replays".

---

## 3. Added and Modified Files (20 files)
- `package.json`, `pnpm-lock.yaml` (installed `@xyflow/react`)
- `src/lib/journey-engine.ts`, `src/lib/journey-engine.test.ts`
- `src/components/journey/useJourneyPlayback.ts`, `src/components/journey/useJourneyPlayback.test.ts`
- `src/components/journey/JourneyGraph.module.css`, `src/components/journey/JourneyNode.tsx`
- `src/components/journey/JourneyStatsCard.module.css`, `src/components/journey/JourneyStatsCard.tsx`, `src/components/journey/JourneyStatsCard.test.tsx`
- `src/components/journey/NodeDetailPanel.module.css`, `src/components/journey/NodeDetailPanel.tsx`, `src/components/journey/NodeDetailPanel.test.tsx`
- `src/components/journey/JourneyGraphView.tsx`, `src/components/journey/JourneyGraphView.test.tsx`
- `src/app/(main)/websites/[websiteId]/user-journey/UserJourneyPage.tsx`, `UserJourneyPage.module.css`, `UserJourneyPage.test.tsx`, `page.tsx`
- `src/app/(main)/websites/[websiteId]/sessions/SessionProfile.tsx`

---

## 4. Commits on `phase/02-user-journeys` (Actual Timestamps)

| Hash | Actual Timestamp | Message |
|---|---|---|
| `9cfce130e` | `2026-12-01 00:53:51 +0530` | `feat(graph): install @xyflow/react for journey visualization` |
| `d82d02baf` | `2026-12-01 00:53:51 +0530` | `feat(journey): implement chronological reconstruction and URL sanitization` |
| `b6b3ab535` | `2026-12-01 00:53:51 +0530` | `test(journey): validate event ordering, loops, and transition calculations` |
| `2da59abc9` | `2026-12-01 00:55:01 +0530` | `feat(playback): implement session playback state management` |
| `9e38e7aa0` | `2026-12-01 00:55:02 +0530` | `test(playback): validate playback controls, stepping, and speed adjustment` |
| `9d3d3f844` | `2026-12-01 00:59:08 +0530` | `feat(graph): implement Obsidian-inspired JourneyNode and canvas styles` |
| `f0f15b5f5` | `2026-12-01 01:00:26 +0530` | `feat(analytics): add session journey statistics card` |
| `838512708` | `2026-12-01 01:01:42 +0530` | `feat(graph): add node detail inspection panel` |
| `c2b3d8942` | `2026-12-01 01:04:29 +0530` | `feat(graph): implement interactive React Flow journey graph with playback` |
| `5c6c7a7bf` | `2026-12-01 01:13:24 +0530` | `feat(sessions): implement user journey session explorer` |
| `981a272c8` | `2026-12-01 01:15:43 +0530` | `feat(sessions): integrate journey graph tab into session profile` |
| `9c74caeb7` | `2026-12-01 01:23:15 +0530` | `fix(journey): apply Biome lint and formatting fixes` |
| `c704350b3` | `2026-12-01 01:33:50 +0530` | `Merge pull request #2 from 4shil/phase/02-user-journeys` |

---

## 5. Verification & Quality Gates

1. **Unit Testing (`vitest`):**
   - 6 test suites and 23 tests run and passed (`src/lib/journey-engine.test.ts`, `useJourneyPlayback.test.ts`, `JourneyStatsCard.test.tsx`, `NodeDetailPanel.test.tsx`, `JourneyGraphView.test.tsx`, `UserJourneyPage.test.tsx`).
   - Full upstream test suite: 58 test files / 247 tests pass.
2. **TypeScript Compilation (`pnpm exec tsc --noEmit`):**
   - Passed with 0 errors across entire repository.
3. **Biome Linter & Formatter (`pnpm exec biome check`):**
   - Checked 18 Phase 2 files; passed with 0 errors and 0 warnings.
4. **Production Build (`pnpm run build`):**
   - Passed cleanly with Next.js Turbopack, building dynamic SSR routes including `/websites/[websiteId]/user-journey`.
5. **Runtime Smoke Verification:**
   - Standalone Next.js server executed on `http://localhost:3000`.
   - `/api/heartbeat` returned `{"ok":true}`.
   - Admin authentication tested via `/api/auth/login`.
   - Session activity endpoint `/api/websites/[websiteId]/sessions/[sessionId]/activity` verified returning real recorded event sequence.
   - Route `/websites/[websiteId]/user-journey` verified responding `200 OK`.

---

## 6. Proposed Phase 3 Scope (Aggregated Website Navigation Graph / Master Graph)
- **Aggregation Engine:** Aggregate multi-session event logs into weighted transition graph (nodes = unique URLs, edges = transition probabilities and frequencies).
- **Graph Clustering / High-Traffic Paths:** Highlight primary entry-to-conversion funnels and bounce bottlenecks.
- **Graph Pruning & Threshold Controls:** Filter low-frequency long-tail transitions.
- **Master Graph Canvas Page (`/websites/[websiteId]/master-graph`):** Canvas with zoom, pan, layout grouping, and edge weight tooltips.
