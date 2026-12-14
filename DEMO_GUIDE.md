# FlowLens 2.0 — Demonstration & Scenario Simulation Guide

## 1. Built-In E-Commerce Demonstration Storefront

FlowLens includes a static, cookie-less demonstration e-commerce storefront at [`public/demo-store/index.html`](public/demo-store/index.html) connected directly to `/script.js` and `/api/send`.

Supported routes & interactive actions:
1. **Homepage** (`/demo-store`)
2. **Product Catalog** (`/demo-store/catalog`) with category filters (`filter_category`)
3. **Product Comparison** (`/demo-store/compare`) with `compare_products` event
4. **Setup Guides** (`/demo-store/guides`) with `view_guides` event
5. **Product Details** (`/demo-store/product/<id>`) with `view_product` and `add_to_cart`
6. **Search** (`/demo-store/search?q=<term>`) with `search_products`
7. **Shopping Cart** (`/demo-store/cart`) with `remove_from_cart` and `begin_checkout`
8. **Simulated Checkout** (`/demo-store/checkout`) — zero PII or real payments; includes simulated promo validation error (`checkout_error`) and abandonment flow
9. **Order Confirmation** (`/demo-store/order-confirmation`) with `complete_order`
10. **Synthetic Diagnostic / Rare Routes** (`/demo-store/error`, `/demo-store/404`, `/demo-store/admin-probe`, `/demo-store/internal-config`) with `page_error` / `runtime_error`

---

## 2. Multi-Scenario Automated Test-Browser & Historical Generator

> **Traffic Source Notice:** Generated Playwright sessions are explicitly tagged as **automated test-browser traffic** (`FlowLens-TestBrowser/1.0`), and multi-day historical seed waves are tagged `synthetic_historical`. Neither represents genuine human production visitors.

Run against a running local FlowLens server (`http://127.0.0.1:3000`):

```powershell
# Run 210 automated Playwright Chromium sessions across all 10 interactive behavioral scenarios
node scripts/generate-demo-sessions.mjs

# Optional: also seed 21 days of simulated historical daily traffic for Holt-Winters seasonal forecasting
node scripts/generate-demo-sessions.mjs --seed-historical-days 21
```

Supported scenarios in `scripts/generate-demo-sessions.mjs`:
1. `normal_browsing`
2. `engaged_visitors`
3. `exploratory_browsing`
4. `returning_visitors`
5. `navigation_loops`
6. `rapid_interactions`
7. `recorded_errors`
8. `rare_navigation_paths`
9. `successful_conversions`
10. `abandoned_conversions`
11. `simulated_historical_traffic` (via `--seed-historical-days <N>`)

After generating sessions, the script calls FlowLens APIs to train/analyze Anomaly Detection, K-Means Clustering, Markov Navigation Prediction, UX Friction Analysis, and Traffic Forecasting.

---

## 3. Recommended Walkthrough in UI

1. **Intelligence Overview (`/websites/<id>`):** Inspect Behavioral Health, Explainable Findings, Model Health, PCA Clusters, Navigation Predictions, Traffic Forecast, and Top Friction Pages.
2. **Anomaly Explorer (`/websites/<id>/anomalies`):** Filter unusual sessions, view rare trigram/hop evidence, and click into **User Journey** (`/websites/<id>/user-journey`) with predicted next steps overlaid directly on the graph.
3. **Behavioural Clusters (`/websites/<id>/intelligence/clusters`):** Click cluster dots in the 2D PCA plot to inspect cluster sessions.
4. **Journey Predictor (`/websites/<id>/intelligence/predictor`):** Explore ranked transition trees and transition deviations.
5. **UX Friction (`/websites/<id>/intelligence/friction`):** Review page heatmap, error/loop counts, and methodology separation between observed indicators and confirmed frustration.
6. **Conversion Intelligence (`/websites/<id>/intelligence/conversion`):** Add goal `complete_order` (event) and train leakage-free Random Forest probabilities.
7. **Traffic Forecasting (`/websites/<id>/intelligence/forecasting`):** Compare hourly/daily Holt-Winters predictions vs naive baselines.
8. **Dashboard Studio & Model Management (`/dashboard`, `/websites/<id>/intelligence/models`):** Compose custom ML dashboards and inspect model versions/latency/sufficiency warnings.
