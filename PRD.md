# FlowLens — Product Requirements Document (PRD)

## 1. Overview
**FlowLens** is a simplified BCA final-year project built on top of **Umami** (`v3.5.0`, MIT License), an open-source, privacy-first web analytics platform. FlowLens preserves Umami's core analytics, authentication, and cookie-less event collection while extending it with visual user journey graphs, CPU-only ML session anomaly detection, and automated behavioral insights.

## 2. Problem Statement
Standard web analytics dashboards show aggregate pageview counts and tabular session logs, making it difficult to:
1. Visually trace how an individual anonymous visitor navigated step-by-step within a session.
2. See the overall website navigation topology (common paths, loops, and drop-off points) as an interactive graph.
3. Automatically detect unusual or anomalous session behavior (e.g., bot-like rapid bursts, erratic navigation loops, or extreme dwell times) without manual log inspection.

## 3. Core Objectives & Scope
1. **Interactive Individual User Journey Graph (Phase 1)**
   - Render a directed node-edge graph of a single session's chronological pageviews and custom events inside the existing `SessionProfile` view.
   - Display transition order, timestamps, and dwell-time deltas between steps.
2. **Aggregated Website Navigation Graph (Phase 2)**
   - Render an interactive site-wide navigation graph showing pages/events as nodes and transition frequencies as weighted edges.
   - Support filtering by date range and highlighting high-traffic paths and drop-offs.
3. **ML-Based Session Anomaly Detection (Phase 3)**
   - Train and run a CPU-only `scikit-learn` `IsolationForest` model on anonymous session behavioral features (pageviews, custom events, visit count, session duration, unique paths, inter-event timing).
   - Surface anomaly scores and flags in the Sessions table and Session Profile.
4. **Automated Behavioral Insights (Phase 4)**
   - Generate concise, data-backed behavioral summaries (top entry/exit pages, dominant transition paths, and anomaly highlights) directly from computed SQL/ML outputs.

## 4. Non-Goals & Constraints
- **No Architectural Rewrites:** Keep Umami's Next.js App Router, Prisma + PostgreSQL, and `@umami/react-zen` UI system intact.
- **No Heavy Microservices:** Run ML via a lightweight on-demand CPU-only Python script rather than separate always-on services or containers.
- **Privacy-First:** Maintain Umami's anonymous `session_id` / `visit_id` hashing. Never capture PII, keystrokes, or sensitive form inputs.
- **Licensing:** Preserve Umami's MIT License and upstream attribution (`Copyright (c) 2022 Umami Software, Inc.`).
