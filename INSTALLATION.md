# FlowLens — Windows 11 Installation & Deployment Guide

This guide provides reproducible setup instructions for a fresh Windows 11 installation using native PowerShell. No WSL or Docker is required.

---

## 1. Prerequisites

- **Node.js:** `20.19+` (LTS recommended)
- **pnpm:** `12.3.4` (`corepack enable` or `npm install -g pnpm@12.3.4`)
- **PostgreSQL:** `16+` running on `127.0.0.1:5432`
- **Python & `uv`:** `uv` package manager (`winget install astral-sh.uv` or `pip install uv`)

---

## 2. Environment Configuration

Copy `.env.example` to `.env` in the repository root and set your PostgreSQL credentials and application secret:

```powershell
Copy-Item .env.example .env
```

Edit `.env`:
```env
DATABASE_URL="postgresql://postgres:postgres@127.0.0.1:5432/flowlens"
APP_SECRET="replace-with-a-random-32-character-secret"
DISABLE_TELEMETRY="1"
```

---

## 3. PostgreSQL Initialization & Prisma Migrations

1. Create the `flowlens` database in PostgreSQL:
```powershell
createdb -h 127.0.0.1 -U postgres flowlens
```
2. Install Node dependencies and apply all 28 Prisma migrations (including `session_anomaly`):
```powershell
pnpm install
pnpm exec prisma migrate deploy
pnpm run build:db
```
Default seeded login credentials (created by Umami's initial migration):
- **Username:** `admin`
- **Password:** `umami` (change immediately upon first browser login)

---

## 4. Python CPU-Only ML Environment (`uv`)

Create `.venv` and install pinned CPU-only `scikit-learn`, `numpy`, `scipy`, `joblib`, and `pytest`:

```powershell
uv venv .venv --python 3.12
uv pip install --python .venv\Scripts\python.exe -r ml\requirements.txt
```

Verify the Python ML test suite:
```powershell
.venv\Scripts\python.exe -m pytest ml\tests -v
```

---

## 5. Development & Production Startup Commands

### Development Mode
```powershell
pnpm dev
```

### Production Build & Startup
```powershell
pnpm run build
$env:PORT = "3000"
$env:HOSTNAME = "127.0.0.1"
pnpm start
```
> **Note on Standalone Mode:** If launching `node .next/standalone/server.js` directly, first copy static assets (`Copy-Item -Recurse -Force .next\static .next\standalone\.next\static; Copy-Item -Recurse -Force public .next\standalone\public`).

---

## 6. Automated Demo Data Generation

With the production server running on `http://127.0.0.1:3000`:
```powershell
.\scripts\demo-seed.ps1 -Sessions 210 -Concurrency 6
```
See [`DEMO_GUIDE.md`](DEMO_GUIDE.md) for a step-by-step walkthrough.
