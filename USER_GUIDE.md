# FlowLens — User Guide

## Navigation Overview

- **Dashboard Studio (`/dashboard` & `/dashboard/edit`):** Customizable bento-grid workspace with 6 predefined templates (**Executive Overview**, **Behavior Analytics**, **Anomaly Intelligence**, **Live Monitor**, **E-Commerce Funnel**, **Blank Custom Dashboard**), 14 live-data widgets, drag-and-drop reordering, width resizing, rename/duplicate/reset controls, PostgreSQL layout persistence, and JSON import/export (plus a **Classic Board** toggle).
- **Overview (`/websites/<id>`):** Standard Umami traffic KPIs, pageviews, referrers, and device/browser breakdowns.
- **Sessions (`/websites/<id>/sessions`):** Session list with visitor metadata and an embedded Journey Graph tab inside `SessionProfile`.
- **User Journey (`/websites/<id>/user-journey`):** Interactive React Flow session explorer with search, date-range selector, step-by-step playback (`Play`, `Pause`, `Step`, `0.5x/1x/2x`), node inspection drawer, and `SessionAnomalyBanner`.
- **Master Graph (`/websites/<id>/master-graph`):** Aggregated Directly-Follows Graph (DFG) combining recorded sessions into a website navigation map with filters (`Session Type`, `Event Types`, `Device`, `Browser`, `Min Transition Frequency`, `Simplified View`), node/edge inspection panels, and deterministic statistical insights.
- **Anomaly Detection (`/websites/<id>/anomalies`):** CPU-only Isolation Forest training/retraining/analysis controls, preliminary-model warning (`< 50` sessions), score distribution histogram, synthetic held-out benchmark comparison, and searchable flagged-session table.
- **Settings (`/settings/websites/<id>`):** Website configuration, tracking script snippet, and data management.

## Interpreting ML Anomaly Results

- **Normal (`anomaly_score` near `0.0–0.4`):** Session timing, revisit ratio, and transition structure align with the website's learned baseline.
- **Unusual (`classification = "unusual"`):** Session exhibits statistically unusual feature combinations (e.g., rapid bursts, repeated loops, high event frequency, or rare transitions). Supporting observations compare features directly against website `median` and `p95` distributions without claiming user intent.
