/**
 * Automated Test-Browser Session Generator for FlowLens Real-World Validation.
 *
 * Clearly labeled as automated test-browser traffic (never genuine human visitors).
 * Executes real Playwright Chromium sessions against /demo-store/index.html so
 * every pageview and custom event flows through Umami/FlowLens's actual /script.js
 * and /api/send ingestion pipeline into SQLite/PostgreSQL.
 *
 * Optionally seeds simulated multi-day historical traffic waves (--seed-historical-days N)
 * strictly labeled as synthetic historical simulation data for Holt-Winters evaluation.
 */

import crypto from 'node:crypto';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const require = createRequire(import.meta.url);
const { chromium } = require('@playwright/test');

async function launchBrowser() {
  if (process.env.PLAYWRIGHT_EXECUTABLE_PATH) {
    return chromium.launch({
      headless: true,
      executablePath: process.env.PLAYWRIGHT_EXECUTABLE_PATH,
    });
  }
  try {
    return await chromium.launch({ headless: true });
  } catch {
    const pwCache = path.join(os.homedir(), 'AppData', 'Local', 'ms-playwright');
    if (fs.existsSync(pwCache)) {
      const dirs = fs
        .readdirSync(pwCache)
        .filter(d => d.startsWith('chromium-'))
        .sort()
        .reverse();
      for (const dir of dirs) {
        const exe = path.join(pwCache, dir, 'chrome-win64', 'chrome.exe');
        if (fs.existsSync(exe)) {
          return chromium.launch({ headless: true, executablePath: exe });
        }
      }
    }
    return chromium.launch({ headless: true, channel: 'msedge' });
  }
}

const BASE_URL = process.env.FLOWLENS_URL || 'http://127.0.0.1:3000';
const ADMIN_USERNAME = process.env.FLOWLENS_ADMIN_USER || 'admin';
const ADMIN_PASSWORD = process.env.FLOWLENS_ADMIN_PASSWORD || 'umami';
const DEMO_WEBSITE_ID = process.env.DEMO_WEBSITE_ID || '';
const TOTAL_SESSIONS = Number(process.env.DEMO_SESSION_COUNT || 210);
const CONCURRENCY = Number(process.env.DEMO_CONCURRENCY || 6);
const HISTORICAL_DAYS = Number(
  process.env.DEMO_HISTORICAL_DAYS ||
    (process.argv.includes('--seed-historical-days')
      ? process.argv[process.argv.indexOf('--seed-historical-days') + 1]
      : 0),
);

export const BEHAVIORAL_SCENARIOS = [
  'normal_browsing',
  'engaged_visitors',
  'exploratory_browsing',
  'returning_visitors',
  'navigation_loops',
  'rapid_interactions',
  'recorded_errors',
  'rare_navigation_paths',
  'successful_conversions',
  'abandoned_conversions',
];

const PRODUCTS = ['desk-lamp', 'mech-keycap', 'usb-hub', 'notebook', 'stand', 'mousepad'];
const SEARCH_TERMS = ['desk', 'hub', 'lamp', 'notebook', 'stand'];
// Documented public GeoIP test addresses resolved through geo/GeoLite2-City.mmdb (US, IN, NL, FR, JP, BR)
const DEMO_GEO_IPS = [
  '8.8.8.8',
  '49.44.0.1',
  '193.0.14.129',
  '193.51.24.1',
  '133.11.0.1',
  '200.160.2.3',
];

export function buildScenarioPlan(total) {
  const plan = [];
  const counts = {
    normal_browsing: Math.round(total * 0.2),
    engaged_visitors: Math.round(total * 0.12),
    exploratory_browsing: Math.round(total * 0.1),
    returning_visitors: Math.round(total * 0.08),
    navigation_loops: Math.round(total * 0.09),
    rapid_interactions: Math.round(total * 0.08),
    recorded_errors: Math.round(total * 0.08),
    rare_navigation_paths: Math.round(total * 0.06),
    successful_conversions: Math.round(total * 0.1),
    abandoned_conversions: 0,
  };
  const allocated = Object.values(counts).reduce((sum, n) => sum + n, 0);
  counts.abandoned_conversions = Math.max(0, total - allocated);

  const remaining = { ...counts };
  let idx = 0;
  const scenarioNames = Object.keys(counts);
  while (plan.length < total) {
    let added = false;
    for (const scenario of scenarioNames) {
      if (remaining[scenario] > 0) {
        plan.push({ index: idx++, scenario });
        remaining[scenario] -= 1;
        added = true;
      }
    }
    if (!added) break;
  }
  return { plan, counts };
}

/**
 * Generates deterministic multi-day simulated historical traffic directly into SQLite
 * (`tag = 'synthetic_historical'`) so daily/hourly Holt-Winters forecasting can be
 * tested immediately without waiting weeks. Clearly separated from automated test-browser
 * sessions and genuine human traffic.
 */
function seedSimulatedHistoricalTraffic(websiteId, days = 21) {
  if (!days || days <= 0) return { seededDays: 0, seededEvents: 0 };
  const dbUrl = process.env.DATABASE_URL || 'file:./flowlens.db';
  if (!dbUrl.startsWith('file:')) {
    console.warn('Historical traffic SQLite seeder skipped: non-file DATABASE_URL.');
    return { seededDays: 0, seededEvents: 0 };
  }
  const Database = require('better-sqlite3');
  const dbPath = path.resolve(process.cwd(), dbUrl.replace(/^file:/, ''));
  const db = new Database(dbPath);
  let seededEvents = 0;

  try {
    const insertSession = db.prepare(`
      INSERT OR IGNORE INTO session (
        session_id, website_id, browser, os, device, screen, language, country, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    const insertEvent = db.prepare(`
      INSERT INTO website_event (
        event_id, website_id, session_id, visit_id, created_at,
        url_path, referrer_domain, event_type, event_name, tag
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    const now = Date.now();
    const pages = ['/demo-store', '/demo-store/catalog', '/demo-store/product/desk-lamp', '/demo-store/cart'];
    const tx = db.transaction(() => {
      for (let d = days; d >= 1; d -= 1) {
        const dayBase = now - d * 24 * 60 * 60 * 1000;
        const seasonal = 12 + Math.round(6 * Math.sin((d * Math.PI) / 3.5));
        const trend = Math.round((days - d) * 0.4);
        const dailySessions = Math.max(4, seasonal + trend);

        for (let s = 0; s < dailySessions; s += 1) {
          const ts = new Date(dayBase + ((s * 97) % 24) * 3600 * 1000).toISOString();
          const sessionId = crypto.randomUUID();
          const visitId = crypto.randomUUID();
          insertSession.run(
            sessionId,
            websiteId,
            'chrome',
            'Windows 11',
            'desktop',
            '1280x800',
            'en-US',
            'US',
            ts,
          );
          for (let p = 0; p < 2; p += 1) {
            insertEvent.run(
              crypto.randomUUID(),
              websiteId,
              sessionId,
              visitId,
              ts,
              pages[(s + p) % pages.length],
              'direct',
              1,
              null,
              'synthetic_historical',
            );
            seededEvents += 1;
          }
          if ((d + s) % 7 === 0) {
            const checkoutTs = new Date(dayBase + (((s * 97) % 24) * 3600 + 45) * 1000).toISOString();
            insertEvent.run(
              crypto.randomUUID(),
              websiteId,
              sessionId,
              visitId,
              checkoutTs,
              '/demo-store/checkout',
              'direct',
              2,
              'complete_order',
              'synthetic_historical',
            );
            seededEvents += 1;
          }
        }
      }
    });
    tx();
    return { seededDays: days, seededEvents };
  } finally {
    db.close();
  }
}

async function apiJson(path, { method = 'GET', token, body } = {}) {
  const headers = { 'Content-Type': 'application/json' };
  if (token) headers.Authorization = `Bearer ${token}`;

  const res = await fetch(`${BASE_URL}${path}`, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
  });

  const text = await res.text();
  let json = {};
  try {
    json = text ? JSON.parse(text) : {};
  } catch {
    json = { raw: text };
  }
  if (!res.ok) {
    throw new Error(`${method} ${path} failed (${res.status}): ${JSON.stringify(json)}`);
  }
  return json;
}

async function ensureDemoWebsite(token) {
  const list = await apiJson('/api/websites?pageSize=50', { token });
  const existing = (list.data || []).find(w => w.name === 'FlowLens Demo Store');
  if (existing) return existing;

  return apiJson('/api/websites', {
    method: 'POST',
    token,
    body: {
      name: 'FlowLens Demo Store',
      domain: 'demo-store.flowlens.local',
    },
  });
}

async function runSingleSession(browser, websiteId, item) {
  const { index, scenario } = item;
  const context = await browser.newContext({
    userAgent: `Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0.0.0 Safari/537.36 FlowLens-TestBrowser/1.0 Session/${index} Scenario/${scenario}`,
    viewport: { width: 1280, height: 800 },
    extraHTTPHeaders: {
      'x-forwarded-for': DEMO_GEO_IPS[index % DEMO_GEO_IPS.length],
    },
  });

  const page = await context.newPage();
  const product = PRODUCTS[index % PRODUCTS.length];
  const product2 = PRODUCTS[(index + 2) % PRODUCTS.length];
  const term = SEARCH_TERMS[index % SEARCH_TERMS.length];

  try {
    await page.goto(`${BASE_URL}/demo-store/index.html?websiteId=${websiteId}`, {
      waitUntil: 'networkidle',
      timeout: 20000,
    });
    await page.waitForFunction(
      () => Boolean(window.umami && typeof window.umami.track === 'function'),
      {
        timeout: 10000,
      },
    );

    if (scenario === 'normal_browsing') {
      await page.waitForTimeout(150);
      await page.click('#cta-browse');
      await page.waitForTimeout(180);
      await page.click(`[data-product="${product}"]`);
      await page.waitForTimeout(160);
    } else if (scenario === 'engaged_visitors') {
      await page.waitForTimeout(140);
      await page.click('#cta-guides');
      await page.waitForTimeout(180);
      await page.click('[data-nav="/demo-store/compare"]');
      await page.waitForTimeout(170);
      await page.click(`[data-product="${product}"]`);
      await page.waitForTimeout(160);
      await page.click('#add-to-cart-btn');
      await page.waitForTimeout(150);
      await page.click('[data-nav="/demo-store/catalog"]');
      await page.waitForTimeout(140);
      await page.click(`[data-product="${product2}"]`);
      await page.waitForTimeout(140);
    } else if (scenario === 'exploratory_browsing') {
      const workspaceProducts = ['desk-lamp', 'stand', 'mousepad'];
      const wp = workspaceProducts[index % workspaceProducts.length];
      await page.fill('#search-input', term);
      await page.click('#search-form button[type="submit"]');
      await page.waitForTimeout(140);
      await page.click('[data-nav="/demo-store/catalog"]');
      await page.waitForTimeout(140);
      await page.click('[data-cat="Workspace"]');
      await page.waitForTimeout(150);
      await page.click(`[data-product="${wp}"]`);
      await page.waitForTimeout(160);
    } else if (scenario === 'returning_visitors') {
      // Simulate second return visit flow inside the same context (first browse -> pause -> direct to compare/cart)
      await page.click('#cta-browse');
      await page.waitForTimeout(130);
      await page.click(`[data-product="${product}"]`);
      await page.waitForTimeout(140);
      await page.click('#add-to-cart-btn');
      await page.waitForTimeout(200);
      await page.goto(`${BASE_URL}/demo-store/index.html?websiteId=${websiteId}`, {
        waitUntil: 'networkidle',
        timeout: 20000,
      });
      await page.waitForTimeout(130);
      await page.click('#nav-cart');
      await page.waitForTimeout(150);
    } else if (scenario === 'navigation_loops') {
      await page.click('#cta-browse');
      await page.waitForTimeout(90);
      for (let loop = 0; loop < 3; loop += 1) {
        await page.click(`[data-product="${product}"]`);
        await page.waitForTimeout(80);
        await page.click('#add-to-cart-btn');
        await page.waitForTimeout(70);
        await page.click('[data-nav="/demo-store/cart"]');
        await page.waitForTimeout(80);
        await page.click('[data-nav="/demo-store/catalog"]');
        await page.waitForTimeout(80);
      }
    } else if (scenario === 'rapid_interactions') {
      await page.fill('#search-input', term);
      await page.click('#search-form button[type="submit"]');
      await page.waitForTimeout(20);
      await page.click('[data-nav="/demo-store/catalog"]');
      await page.waitForTimeout(20);
      await page.click(`[data-product="${product}"]`);
      await page.waitForTimeout(20);
      await page.click('#add-to-cart-btn');
      await page.waitForTimeout(20);
      await page.click('[data-nav="/demo-store/catalog"]');
      await page.waitForTimeout(20);
      await page.click(`[data-product="${product2}"]`);
      await page.waitForTimeout(20);
      await page.click('#add-to-cart-btn');
      await page.waitForTimeout(20);
      await page.click('#nav-cart');
      await page.waitForTimeout(20);
      await page.click('#proceed-checkout-btn');
      await page.waitForTimeout(20);
      await page.click('#complete-order-btn');
    } else if (scenario === 'recorded_errors') {
      await page.click('#cta-guides');
      await page.waitForTimeout(110);
      await page.click('#trigger-js-error-btn');
      await page.waitForTimeout(120);
      await page.click('#emit-runtime-error-btn');
      await page.waitForTimeout(120);
      await page.click('[data-nav="/demo-store"]');
      await page.waitForTimeout(100);
      await page.click('#cta-browse');
      await page.waitForTimeout(100);
      await page.click(`[data-product="${product}"]`);
      await page.waitForTimeout(100);
      await page.click('#add-to-cart-btn');
      await page.waitForTimeout(100);
      await page.click('#nav-cart');
      await page.waitForTimeout(100);
      await page.click('#proceed-checkout-btn');
      await page.waitForTimeout(100);
      await page.click('#apply-broken-coupon-btn');
      await page.waitForTimeout(120);
    } else if (scenario === 'rare_navigation_paths') {
      const rarePaths = ['/demo-store/admin-probe', '/demo-store/internal-config', '/demo-store/404'];
      for (const rPath of rarePaths) {
        await page.evaluate(nextPath => {
          window.history.pushState({}, '', nextPath);
          window.dispatchEvent(new PopStateEvent('popstate'));
        }, rPath);
        await page.waitForTimeout(110);
      }
    } else if (scenario === 'successful_conversions') {
      await page.waitForTimeout(120);
      await page.click('#cta-browse');
      await page.waitForTimeout(130);
      await page.click(`[data-product="${product}"]`);
      await page.waitForTimeout(140);
      await page.click('#add-to-cart-btn');
      await page.waitForTimeout(120);
      await page.click('#nav-cart');
      await page.waitForTimeout(130);
      await page.click('#proceed-checkout-btn');
      await page.waitForTimeout(140);
      await page.click('#complete-order-btn');
      await page.waitForTimeout(120);
    } else if (scenario === 'abandoned_conversions') {
      await page.waitForTimeout(120);
      await page.click('#cta-browse');
      await page.waitForTimeout(120);
      await page.click(`[data-product="${product}"]`);
      await page.waitForTimeout(120);
      await page.click('#add-to-cart-btn');
      await page.waitForTimeout(120);
      await page.click('#nav-cart');
      await page.waitForTimeout(120);
      await page.click('#proceed-checkout-btn');
      await page.waitForTimeout(150);
      await page.click('#apply-broken-coupon-btn');
      await page.waitForTimeout(100);
      await page.click('#abandon-checkout-btn');
      await page.waitForTimeout(110);
    }

    // Give /api/send beacon requests a moment to flush before closing context
    await page.waitForTimeout(180);
  } finally {
    await context.close();
  }
}

async function main() {
  const t0 = Date.now();
  let token = '';
  let website = null;

  if (DEMO_WEBSITE_ID) {
    website = { id: DEMO_WEBSITE_ID, name: 'FlowLens Demo Store' };
  } else {
    const login = await apiJson('/api/auth/login', {
      method: 'POST',
      body: { username: ADMIN_USERNAME, password: ADMIN_PASSWORD },
    });
    token = login.token;
    if (!token) throw new Error('Failed to authenticate admin user.');
    website = await ensureDemoWebsite(token);
  }
  const { plan, counts } = buildScenarioPlan(TOTAL_SESSIONS);

  console.log(
    JSON.stringify({
      label: 'automated_test_browser_sessions',
      websiteId: website.id,
      websiteName: website.name,
      plannedSessions: plan.length,
      scenarioBreakdown: counts,
    }),
  );

  const browser = await launchBrowser();
  let completed = 0;
  let failed = 0;

  try {
    let cursor = 0;
    const workers = Array.from({ length: CONCURRENCY }, async () => {
      while (cursor < plan.length) {
        const item = plan[cursor++];
        try {
          await runSingleSession(browser, website.id, item);
          completed += 1;
        } catch (err) {
          failed += 1;
          console.error(`Session ${item.index} (${item.scenario}) failed:`, err.message);
        }
        if ((completed + failed) % 30 === 0) {
          console.log(`Progress: ${completed + failed}/${plan.length} sessions`);
        }
      }
    });
    await Promise.all(workers);
  } finally {
    await browser.close();
  }

  if (!token) {
    console.log(
      JSON.stringify(
        {
          status: 'ok',
          elapsedSec: Number(((Date.now() - t0) / 1000).toFixed(2)),
          completedSessions: completed,
          failedSessions: failed,
          websiteId: website.id,
        },
        null,
        2,
      ),
    );
    return;
  }

  const historicalResult =
    HISTORICAL_DAYS > 0 ? seedSimulatedHistoricalTraffic(website.id, HISTORICAL_DAYS) : { seededDays: 0, seededEvents: 0 };

  const endAt = Date.now() + 60_000;
  const startAt = endAt - Math.max(1, HISTORICAL_DAYS || 1) * 24 * 60 * 60 * 1000;

  const stats = await apiJson(
    `/api/websites/${website.id}/stats?startAt=${startAt}&endAt=${endAt}`,
    { token },
  );
  const trainRes = await apiJson(`/api/websites/${website.id}/anomalies`, {
    method: 'POST',
    token,
    body: { action: 'train', startAt, endAt, contamination: 0.08 },
  });
  const analyzeRes = await apiJson(`/api/websites/${website.id}/anomalies`, {
    method: 'POST',
    token,
    body: { action: 'analyze', startAt, endAt },
  });
  const anomaliesSummary = await apiJson(
    `/api/websites/${website.id}/anomalies?startAt=${startAt}&endAt=${endAt}`,
    { token },
  );
  const masterGraph = await apiJson(
    `/api/websites/${website.id}/journeys/master-graph?startAt=${startAt}&endAt=${endAt}`,
    { token },
  );

  // Also train/update FlowLens 2.0 behavioral intelligence modules
  const clusterRes = await apiJson(`/api/websites/${website.id}/ml/models`, {
    method: 'POST',
    token,
    body: { modelType: 'clustering', action: 'train', startAt, endAt },
  }).catch(err => ({ error: err.message }));
  const navRes = await apiJson(`/api/websites/${website.id}/ml/models`, {
    method: 'POST',
    token,
    body: { modelType: 'navigation_prediction', action: 'train', startAt, endAt },
  }).catch(err => ({ error: err.message }));
  const frictionRes = await apiJson(`/api/websites/${website.id}/ml/models`, {
    method: 'POST',
    token,
    body: { modelType: 'ux_friction', action: 'train', startAt, endAt },
  }).catch(err => ({ error: err.message }));
  const forecastRes = await apiJson(`/api/websites/${website.id}/ml/models`, {
    method: 'POST',
    token,
    body: { modelType: 'traffic_forecasting', action: 'train', startAt, endAt },
  }).catch(err => ({ error: err.message }));
  await apiJson(`/api/websites/${website.id}/ml/conversion`, {
    method: 'POST',
    token,
    body: {
      action: 'save_goal',
      name: 'Order Complete',
      goalType: 'event',
      targetValue: 'complete_order',
    },
  }).catch(() => undefined);
  const convRes = await apiJson(`/api/websites/${website.id}/ml/conversion`, {
    method: 'POST',
    token,
    body: { action: 'train', startAt, endAt },
  }).catch(err => ({ error: err.message }));

  console.log(
    JSON.stringify(
      {
        status: 'ok',
        trafficSource: 'automated_test_browser',
        historicalSimulation: historicalResult,
        elapsedSec: Number(((Date.now() - t0) / 1000).toFixed(2)),
        completedSessions: completed,
        failedSessions: failed,
        websiteId: website.id,
        stats,
        trainStatus: trainRes.modelStatus?.status,
        modelVersion: trainRes.modelStatus?.model_version,
        sampleCount: trainRes.sessionCount,
        isPreliminary: trainRes.modelStatus?.is_preliminary,
        trainingDurationMs: trainRes.modelStatus?.training_duration_ms,
        artifactSizeBytes: trainRes.modelStatus?.artifact_size_bytes,
        analyzeResult: analyzeRes,
        anomaliesSummary: anomaliesSummary.summary,
        masterGraphMetrics: masterGraph.graph?.metrics,
        intelligenceModels: {
          clustering: clusterRes?.modelStatus?.status || clusterRes?.status || clusterRes?.error,
          navigation_prediction: navRes?.modelStatus?.status || navRes?.status || navRes?.error,
          ux_friction: frictionRes?.modelStatus?.status || frictionRes?.status || frictionRes?.error,
          conversion_prediction: convRes?.modelStatus?.status || convRes?.status || convRes?.error,
          traffic_forecasting: forecastRes?.modelStatus?.status || forecastRes?.status || forecastRes?.error,
        },
      },
      null,
      2,
    ),
  );
}

const isEntrypoint =
  process.argv[1] && pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url;
if (isEntrypoint) {
  main().catch(err => {
    console.error(err);
    process.exit(1);
  });
}
