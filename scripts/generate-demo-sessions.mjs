/**
 * Automated Test-Browser Session Generator for FlowLens Real-World Validation.
 *
 * Clearly labeled as automated test-browser traffic (never genuine human visitors).
 * Executes real Playwright Chromium sessions against /demo-store/index.html so
 * every pageview and custom event flows through Umami/FlowLens's actual /script.js
 * and /api/send ingestion pipeline into PostgreSQL.
 */

import fs from 'node:fs';
import { createRequire } from 'node:module';
import os from 'node:os';
import path from 'node:path';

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

function buildScenarioPlan(total) {
  const plan = [];
  const counts = {
    normal_browsing: Math.round(total * 0.5),
    ordinary_exit: Math.round(total * 0.21),
    repeated_navigation: Math.round(total * 0.1),
    navigation_loop: Math.round(total * 0.1),
    rapid_interactions: 0,
  };
  counts.rapid_interactions =
    total -
    counts.normal_browsing -
    counts.ordinary_exit -
    counts.repeated_navigation -
    counts.navigation_loop;

  let idx = 0;
  for (const [scenario, count] of Object.entries(counts)) {
    for (let i = 0; i < count; i += 1) {
      plan.push({ index: idx++, scenario });
    }
  }
  return { plan, counts };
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
      await page.waitForTimeout(140);
      await page.click('#cta-browse');
      await page.waitForTimeout(160);
      await page.click(`[data-product="${product}"]`);
      await page.waitForTimeout(180);
      await page.click('#add-to-cart-btn');
      await page.waitForTimeout(140);
      await page.click('#nav-cart');
      await page.waitForTimeout(160);
      if (index % 2 === 0) {
        await page.click('#proceed-checkout-btn');
        await page.waitForTimeout(160);
        await page.click('#complete-order-btn');
        await page.waitForTimeout(120);
      }
    } else if (scenario === 'ordinary_exit') {
      await page.waitForTimeout(120);
      await page.click('#cta-browse');
      await page.waitForTimeout(180);
    } else if (scenario === 'repeated_navigation') {
      for (let r = 0; r < 3; r += 1) {
        await page.click('#cta-browse').catch(() => page.click('[data-nav="/demo-store/catalog"]'));
        await page.waitForTimeout(110);
        await page.click(`[data-product="${product}"]`);
        await page.waitForTimeout(110);
        await page.click('[data-nav="/demo-store/catalog"]');
        await page.waitForTimeout(100);
      }
    } else if (scenario === 'navigation_loop') {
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

  const endAt = Date.now() + 60_000;
  const startAt = endAt - 24 * 60 * 60 * 1000;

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

  console.log(
    JSON.stringify(
      {
        status: 'ok',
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
      },
      null,
      2,
    ),
  );
}

main().catch(err => {
  console.error(err);
  process.exit(1);
});
