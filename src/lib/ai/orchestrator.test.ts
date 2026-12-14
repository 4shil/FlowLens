import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  ALLOWED_AI_CHART_KINDS,
  extractAiVisualizationsFromMarkdown,
  validateAiVisualization,
} from './visualization-schema';
import { runChatOrchestrator, selectToolsForQuestion } from './orchestrator';

const mockGetDecryptedAiConfig = vi.fn();

vi.mock('./config', () => ({
  getDecryptedAiConfig: (...args: unknown[]) => mockGetDecryptedAiConfig(...args),
  isAiReady: (cfg: any) => Boolean(cfg?.enabled && cfg?.baseUrl && cfg?.model),
}));

vi.mock('./tools', () => ({
  AI_TOOL_DEFINITIONS: [],
  executeAiTool: vi.fn(async (tool: string) => ({
    tool,
    ok: true,
    data:
      tool === 'get_ux_friction'
        ? {
            modelVersion: 'friction-v1',
            metrics: { mean_friction_score: 48, high_friction_sessions: 3 },
            worstPages: [{ page: '/checkout', friction_score: 68, severity: 'high', loop_hits: 4, repeat_hits: 2, error_hits: 1 }],
            methodologyNote: 'Observed indicators only.',
          }
        : { stats: { pageviews: 420, visitors: 150 }, topPages: [{ x: '/demo-store', y: 200 }] },
    citations: [{ label: 'UX Friction Analysis', href: '/websites/site-1/intelligence/friction', source: 'UX Friction' }],
  })),
}));

vi.mock('./rate-limit', () => ({
  checkAiBudgetAndRateLimit: vi.fn(async () => ({ allowed: true })),
  estimateTokenCount: vi.fn((t: string) => Math.ceil((t || '').length / 4)),
  recordAiUsage: vi.fn(async () => ({ promptTokens: 20, completionTokens: 10, totalTokens: 30, estimatedCostUsd: null })),
}));

describe('Phase 3: Visualizations, Tool Selection & Chat Orchestrator', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('validates allowlisted chart kinds and strips invalid or executable content', () => {
    expect(ALLOWED_AI_CHART_KINDS).toHaveLength(9);
    const bad = validateAiVisualization({ kind: 'executable_svg_script', title: '<script>' });
    expect(bad).toBeNull();

    const parsed = extractAiVisualizationsFromMarkdown(
      'Here is your chart:\n```flowlens_chart\n{"kind":"bar_chart","title":"Top Pages","series":[{"name":"Views","data":[{"x":"/home","y":50}]}]}\n```\nDone.',
    );
    expect(parsed.cleanMarkdown).toBe('Here is your chart:\n\nDone.');
    expect(parsed.visualizations).toHaveLength(1);
    expect(parsed.visualizations[0].kind).toBe('bar_chart');
  });

  it('runs deterministic local fallback with grounded charts when external AI is disabled', async () => {
    mockGetDecryptedAiConfig.mockResolvedValue({ enabled: false });
    const tools = selectToolsForQuestion('Which pages have the highest friction?');
    expect(tools).toContain('get_ux_friction');

    const res = await runChatOrchestrator({
      question: 'Which pages have the highest friction?',
      history: [],
      toolContext: {
        auth: { user: { id: 'admin', isAdmin: true } } as any,
        websiteId: 'site-1',
        startDate: new Date('2026-10-01'),
        endDate: new Date('2026-10-07'),
      },
    });

    expect(res.mode).toBe('deterministic_fallback');
    expect(res.content).toContain('/checkout');
    expect(res.visualizations[0].kind).toBe('bar_chart');
    expect(res.citations[0].href).toBe('/websites/site-1/intelligence/friction');
  });
});
