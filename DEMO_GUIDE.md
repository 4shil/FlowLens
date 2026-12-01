# FlowLens — Demonstration & End-to-End Walkthrough Guide

## 1. Built-In E-Commerce Demonstration Storefront

FlowLens includes a static, privacy-safe e-commerce demonstration storefront at [`public/demo-store/index.html`](public/demo-store/index.html) connected directly to Umami/FlowLens's `/script.js` SDK.

Supported views:
1. **Homepage** (`/demo-store`)
2. **Product Catalog** (`/demo-store/catalog`) with category filters
3. **Product Details** (`/demo-store/product/<id>`) with `view_product` and `add_to_cart` events
4. **Search** (`/demo-store/search?q=<term>`) with `search_products` event
5. **Shopping Cart** (`/demo-store/cart`)
6. **Simulated Checkout** (`/demo-store/checkout`) — collects zero PII and zero real payment credentials
7. **Order Confirmation** (`/demo-store/order-confirmation`) with `complete_order` event

---

## 2. Generating 210 Automated Test-Browser Sessions

> **Note:** Generated sessions are clearly labeled as **automated test-browser traffic** (`FlowLens-TestBrowser/1.0`) and do not represent genuine human visitors.

With PostgreSQL and the FlowLens server running on `http://127.0.0.1:3000`:

```powershell
.\scripts\demo-seed.ps1 -Sessions 210 -Concurrency 6
```

This script:
1. Authenticates and ensures the `FlowLens Demo Store` website exists.
2. Launches headless Chromium via Playwright across 5 behavioral scenarios (`normal_browsing`, `ordinary_exit`, `repeated_navigation`, `navigation_loop`, `rapid_interactions`).
3. Routes every pageview and custom event through `/script.js` -> `POST /api/send` -> PostgreSQL.
4. Trains the per-website Isolation Forest model (`iforest-v1`) on the collected sessions and scores them.

---

## 3. End-to-End Demonstration Flow

1. **Overview (`/websites/<id>`):** Inspect total pageviews, visitors, and visits.
2. **Sessions (`/websites/<id>/sessions`):** Open any recorded session to view metadata and its embedded Journey Graph.
3. **User Journey (`/websites/<id>/user-journey`):** Select a session, inspect step-by-step React Flow nodes/edges, use **Play / Pause / Step / Speed** playback controls, and review the ML `SessionAnomalyBanner`.
4. **Master Graph (`/websites/<id>/master-graph`):** Inspect aggregated Directly-Follows Graph transitions across all 210 sessions, click nodes/edges for detailed metrics, and filter by `Session Type: Unusual Sessions`.
5. **Anomaly Detection (`/websites/<id>/anomalies`):** Review KPIs, score distribution histogram, searchable anomaly table, and run **Evaluate Benchmark** to compare Isolation Forest against the statistical baseline.
