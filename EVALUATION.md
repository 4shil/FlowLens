# FlowLens — Evaluation & Performance Benchmarks

All metrics below were measured directly on the Windows 11 host (`PostgreSQL 16.6`, `Python 3.14.9` CPU-only `scikit-learn 1.9.1`, `Node.js` production build).

---

## 1. Real-World Validation (210 Automated Test-Browser Sessions)

- **Target:** `FlowLens Demo Store` (`public/demo-store/index.html`) via `/script.js` -> `POST /api/send` -> PostgreSQL.
- **Dataset Composition (Automated Test-Browser Traffic, `FlowLens-TestBrowser/1.0`):**
  - `normal_browsing`: `105` sessions
  - `ordinary_exit`: `44` sessions
  - `repeated_navigation`: `21` sessions
  - `navigation_loop`: `21` sessions
  - `rapid_interactions`: `19` sessions
  - **Total:** `210` sessions (`0` failed), `1,118` pageviews recorded.
- **ML Execution on Demo Store (`n = 210`):**
  - Model: `iforest-v1` (`is_preliminary: false`)
  - Training duration: `99.11 ms`
  - Artifact size (`model.joblib`): `336,227` bytes (`328.3 KB`)
  - Inference latency (`210` sessions): `24.51 ms`
  - Dashboard summary (`200` bounded records): `17` unusual (`8.5%`), `183` normal.

---

## 2. ML Sample-Size Sensitivity Sweep (Synthetic Held-Out, `test_samples = 130`, `SEED = 42`)

| Train Samples | Preliminary? | IF Precision | IF Recall | IF F1 | IF ROC-AUC | IF FPR | Baseline F1 (`p95 >= 2`) | IF Train (ms) | IF Infer (ms) | Artifact (bytes) |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `15` | Yes | `0.8333` | `0.8333` | `0.8333` | `0.9733` | `0.0500` | `1.0000` | `111.72` | `22.57` | `33,069` |
| `30` | Yes | `0.8824` | `1.0000` | `0.9375` | `0.9997` | `0.0400` | `1.0000` | `99.56` | `20.07` | `56,424` |
| `50` | No | `1.0000` | `0.8333` | `0.9091` | `1.0000` | `0.0000` | `1.0000` | `95.40` | `18.84` | `72,177` |
| `100` | No | `1.0000` | `1.0000` | `1.0000` | `1.0000` | `0.0000` | `0.9091` | `108.90` | `20.19` | `98,599` |
| `200` | No | `1.0000` | `1.0000` | `1.0000` | `1.0000` | `0.0000` | `0.9091` | `123.79` | `16.99` | `180,364` |

**Interpretation:** False positives drop to `0.0%` at `n >= 50`, justifying `MIN_TRAINING_SAMPLES = 15` as a hard floor with a preliminary-model warning for `15–49` sessions. On larger datasets (`100`, `200`), Isolation Forest maintains `1.0000` F1 while the rigid `p95 >= 2` statistical baseline drops to `0.9091`.

---

## 3. Independent Scenario Breakdown (`SEED = 42`)

- **Normal Scenarios (20 each):** `homepage_browsing` (`1.00`), `product_search` (`1.00`), `product_comparison` (`1.00`), `cart_interaction` (`1.00`), `checkout_success` (`1.00`), `ordinary_exit` (`1.00`).
- **Unusual Scenarios (10 each):** `rapid_navigation` (`1.00`), `repeated_page_visits` (`1.00`), `repetitive_loop` (`1.00`), `extremely_long_session` (`1.00`), `high_event_frequency` (`1.00`), `rare_sequence` (`0.40`, mean score `0.5009`).

---

## 4. Application Latency & Overhead Benchmarks (Production Build + PostgreSQL)

| Metric | Measured Result |
| --- | --- |
| Tracker SDK (`public/script.js`) | `9,297` bytes raw / `4,152` bytes gzipped |
| Event Ingestion (`POST /api/send`, `n=20`) | Mean `11.99 ms` (p95 `28.94 ms`) |
| Session Activity Reconstruction (`n=5`) | Mean `37.13 ms` (p95 `74.56 ms`) |
| Master Graph Generation (`210` sessions, `n=5`) | Mean `77.73 ms` (p95 `145.95 ms`) |
| Mobile Viewport Overflow (`390x844`) | `0 px` overflow (`390/390`) across Overview, User Journey, Master Graph, Anomalies |
