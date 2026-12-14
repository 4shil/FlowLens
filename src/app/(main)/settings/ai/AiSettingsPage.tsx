'use client';

import { Column, Loading } from '@umami/react-zen';
import { useEffect, useState } from 'react';
import { PageBody } from '@/components/common/PageBody';
import { PageHeader } from '@/components/common/PageHeader';
import { useApi } from '@/components/hooks';
import { AlertTriangle, Check, KeyRound, RefreshCw, ShieldAlert, Sparkles } from '@/components/icons';
import styles from '@/components/intelligence/Intelligence.module.css';

type PresetKey = 'openai' | 'openrouter' | 'deepseek' | 'local' | 'custom';

interface PublicConfig {
  enabled: boolean;
  configured: boolean;
  providerPreset: PresetKey;
  baseUrl: string;
  model: string;
  hasApiKey: boolean;
  maskedApiKey: string;
  maxTokens: number;
  temperature: number;
  timeoutMs: number;
  dailyRequestBudget: number;
  dailyTokenBudget: number;
  promptPricePer1M: number | null;
  completionPricePer1M: number | null;
  updatedAt: string | null;
}

const PRESETS: Record<PresetKey, { label: string; baseUrl: string; defaultModel: string }> = {
  openai: { label: 'OpenAI', baseUrl: 'https://api.openai.com/v1', defaultModel: 'gpt-4o-mini' },
  openrouter: { label: 'OpenRouter', baseUrl: 'https://openrouter.ai/api/v1', defaultModel: 'openai/gpt-4o-mini' },
  deepseek: { label: 'DeepSeek', baseUrl: 'https://api.deepseek.com/v1', defaultModel: 'deepseek-chat' },
  local: { label: 'Local Inference (Ollama / LM Studio / vLLM)', baseUrl: 'http://127.0.0.1:11434/v1', defaultModel: 'llama3.1:8b' },
  custom: { label: 'Custom OpenAI-Compatible', baseUrl: 'https://api.openai.com/v1', defaultModel: 'gpt-4o-mini' },
};

export function AiSettingsPage() {
  const { get, post, useQuery } = useApi();
  const [enabled, setEnabled] = useState(false);
  const [providerPreset, setProviderPreset] = useState<PresetKey>('openai');
  const [baseUrl, setBaseUrl] = useState('https://api.openai.com/v1');
  const [model, setModel] = useState('gpt-4o-mini');
  const [apiKeyInput, setApiKeyInput] = useState('');
  const [maxTokens, setMaxTokens] = useState(1400);
  const [temperature, setTemperature] = useState(0.2);
  const [timeoutMs, setTimeoutMs] = useState(45000);
  const [dailyRequestBudget, setDailyRequestBudget] = useState(200);
  const [dailyTokenBudget, setDailyTokenBudget] = useState(500000);
  const [promptPricePer1M, setPromptPricePer1M] = useState('');
  const [completionPricePer1M, setCompletionPricePer1M] = useState('');
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [testResult, setTestResult] = useState<{
    ok: boolean;
    latencyMs: number;
    model: string;
    reply?: string;
    error?: string;
  } | null>(null);

  const { data, isLoading, refetch } = useQuery<{ config: PublicConfig; usage: any }>({
    queryKey: ['settings:ai'],
    queryFn: () => get('/settings/ai'),
  });

  useEffect(() => {
    const cfg = data?.config;
    if (!cfg) return;
    setEnabled(cfg.enabled);
    setProviderPreset(cfg.providerPreset);
    setBaseUrl(cfg.baseUrl);
    setModel(cfg.model);
    setMaxTokens(cfg.maxTokens);
    setTemperature(cfg.temperature);
    setTimeoutMs(cfg.timeoutMs);
    setDailyRequestBudget(cfg.dailyRequestBudget);
    setDailyTokenBudget(cfg.dailyTokenBudget);
    setPromptPricePer1M(cfg.promptPricePer1M != null ? String(cfg.promptPricePer1M) : '');
    setCompletionPricePer1M(cfg.completionPricePer1M != null ? String(cfg.completionPricePer1M) : '');
  }, [data]);

  const handlePresetChange = (next: PresetKey) => {
    setProviderPreset(next);
    const p = PRESETS[next];
    if (p) {
      setBaseUrl(p.baseUrl);
      setModel(p.defaultModel);
    }
  };

  const buildPayload = (clearApiKey = false) => ({
    enabled,
    providerPreset,
    baseUrl,
    model,
    ...(apiKeyInput.trim() ? { apiKey: apiKeyInput.trim() } : {}),
    ...(clearApiKey ? { clearApiKey: true } : {}),
    maxTokens: Number(maxTokens),
    temperature: Number(temperature),
    timeoutMs: Number(timeoutMs),
    dailyRequestBudget: Number(dailyRequestBudget),
    dailyTokenBudget: Number(dailyTokenBudget),
    promptPricePer1M: promptPricePer1M.trim() === '' ? null : Number(promptPricePer1M),
    completionPricePer1M: completionPricePer1M.trim() === '' ? null : Number(completionPricePer1M),
  });

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setNotice(null);
    setErrorMsg(null);
    try {
      await post('/settings/ai', buildPayload());
      setApiKeyInput('');
      setNotice('Encrypted server-side AI configuration saved.');
      await refetch();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to save AI configuration.');
    } finally {
      setSaving(false);
    }
  };

  const handleClearKey = async () => {
    setSaving(true);
    setNotice(null);
    setErrorMsg(null);
    try {
      await post('/settings/ai', { clearApiKey: true, enabled: false });
      setApiKeyInput('');
      setNotice('API key removed and external AI transmission disabled.');
      await refetch();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to clear API key.');
    } finally {
      setSaving(false);
    }
  };

  const handleTest = async () => {
    setTesting(true);
    setTestResult(null);
    setErrorMsg(null);
    try {
      const res: any = await post('/settings/ai/test', buildPayload());
      setTestResult(res);
      await refetch();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Connection test failed.');
    } finally {
      setTesting(false);
    }
  };

  const cfg = data?.config;
  const usage = data?.usage;

  return (
    <PageBody>
      <Column gap="4" className={styles.pageContainer}>
        <PageHeader title="AI Configuration (External OpenAI-Compatible LLM)" />

        <div className={`${styles.noticeBanner} ${styles.warningBanner}`}>
          <ShieldAlert size={16} color="#f59e0b" />
          <div>
            <strong>Explicit Opt-In &amp; Security Policy:</strong> All six CPU-only ML engines
            (Isolation Forest, K-Means, Markov Chain, UX Friction, Random Forest, Holt-Winters) run
            independently with zero external network calls. When enabled below, API credentials are
            encrypted with AES-256-GCM on the server and never sent to browser clients. Only
            aggregated ML outputs and sanitized summaries are transmitted—never raw PII.
          </div>
        </div>

        {notice && (
          <div className={`${styles.noticeBanner} ${styles.successBanner}`}>
            <Check size={14} color="#22c55e" />
            <span>{notice}</span>
          </div>
        )}
        {errorMsg && (
          <div className={`${styles.noticeBanner} ${styles.warningBanner}`} style={{ color: '#ef4444' }}>
            <AlertTriangle size={14} />
            <span>{errorMsg}</span>
          </div>
        )}

        {isLoading ? (
          <div className={styles.card} style={{ padding: 36, alignItems: 'center' }}>
            <Loading />
          </div>
        ) : (
          <div className={styles.twoColGrid}>
            <form onSubmit={handleSave} className={styles.card} data-test="ai-settings-form">
              <div className={styles.toolbar}>
                <div style={{ fontWeight: 600, fontSize: 15 }}>
                  <Sparkles size={14} style={{ verticalAlign: 'middle', marginRight: 6 }} />
                  Provider &amp; Credentials
                </div>
                <span
                  className={styles.badge}
                  style={{
                    background: cfg?.configured ? '#dcfce7' : 'var(--zen-surface-sunken)',
                    color: cfg?.configured ? '#166534' : 'var(--zen-fg-muted)',
                  }}
                >
                  {cfg?.configured ? 'Active & Ready' : 'Disabled / Deterministic Mode'}
                </span>
              </div>

              <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13, fontWeight: 600 }}>
                <input
                  type="checkbox"
                  checked={enabled}
                  onChange={e => setEnabled(e.target.checked)}
                  data-test="ai-enabled-checkbox"
                />
                Enable external LLM briefings, Ask FlowLens assistant, and contextual explanations
              </label>

              <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12 }}>
                <span className={styles.kpiLabel}>Provider Preset</span>
                <select
                  className={styles.selectInput}
                  value={providerPreset}
                  onChange={e => handlePresetChange(e.target.value as PresetKey)}
                  data-test="ai-preset-select"
                >
                  {Object.entries(PRESETS).map(([k, v]) => (
                    <option key={k} value={k}>
                      {v.label}
                    </option>
                  ))}
                </select>
              </label>

              <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12 }}>
                <span className={styles.kpiLabel}>OpenAI-Compatible Base URL</span>
                <input
                  type="url"
                  className={styles.textInput}
                  value={baseUrl}
                  onChange={e => setBaseUrl(e.target.value)}
                  placeholder="https://api.openai.com/v1"
                  required
                  data-test="ai-baseurl-input"
                />
              </label>

              <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12 }}>
                <span className={styles.kpiLabel}>Model Name</span>
                <input
                  type="text"
                  className={styles.textInput}
                  value={model}
                  onChange={e => setModel(e.target.value)}
                  placeholder="gpt-4o-mini"
                  required
                  data-test="ai-model-input"
                />
              </label>

              <div style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12 }}>
                <span className={styles.kpiLabel}>
                  <KeyRound size={11} /> API Key{' '}
                  {cfg?.hasApiKey ? `(Stored securely: ${cfg.maskedApiKey})` : '(Optional for local servers)'}
                </span>
                <div className={styles.buttonRow}>
                  <input
                    type="password"
                    className={styles.textInput}
                    style={{ flex: 1 }}
                    value={apiKeyInput}
                    onChange={e => setApiKeyInput(e.target.value)}
                    placeholder={cfg?.hasApiKey ? 'Leave blank to keep stored key' : 'Enter API key...'}
                    autoComplete="new-password"
                    data-test="ai-apikey-input"
                  />
                  {cfg?.hasApiKey && (
                    <button type="button" className={styles.actionBtn} onClick={handleClearKey}>
                      Clear Key
                    </button>
                  )}
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 10 }}>
                <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12 }}>
                  <span className={styles.kpiLabel}>Max Tokens</span>
                  <input
                    type="number"
                    className={styles.textInput}
                    min={128}
                    max={16384}
                    value={maxTokens}
                    onChange={e => setMaxTokens(Number(e.target.value))}
                  />
                </label>
                <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12 }}>
                  <span className={styles.kpiLabel}>Temperature</span>
                  <input
                    type="number"
                    step={0.1}
                    min={0}
                    max={2}
                    className={styles.textInput}
                    value={temperature}
                    onChange={e => setTemperature(Number(e.target.value))}
                  />
                </label>
                <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12 }}>
                  <span className={styles.kpiLabel}>Timeout (ms)</span>
                  <input
                    type="number"
                    min={5000}
                    max={120000}
                    step={1000}
                    className={styles.textInput}
                    value={timeoutMs}
                    onChange={e => setTimeoutMs(Number(e.target.value))}
                  />
                </label>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 10 }}>
                <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12 }}>
                  <span className={styles.kpiLabel}>Daily Request Budget</span>
                  <input
                    type="number"
                    min={1}
                    max={10000}
                    className={styles.textInput}
                    value={dailyRequestBudget}
                    onChange={e => setDailyRequestBudget(Number(e.target.value))}
                  />
                </label>
                <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12 }}>
                  <span className={styles.kpiLabel}>Daily Token Budget</span>
                  <input
                    type="number"
                    min={1000}
                    max={50000000}
                    className={styles.textInput}
                    value={dailyTokenBudget}
                    onChange={e => setDailyTokenBudget(Number(e.target.value))}
                  />
                </label>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 10 }}>
                <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12 }}>
                  <span className={styles.kpiLabel}>Input Price ($ / 1M tokens, optional)</span>
                  <input
                    type="number"
                    step="0.01"
                    min={0}
                    className={styles.textInput}
                    placeholder="e.g. 0.15"
                    value={promptPricePer1M}
                    onChange={e => setPromptPricePer1M(e.target.value)}
                  />
                </label>
                <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12 }}>
                  <span className={styles.kpiLabel}>Output Price ($ / 1M tokens, optional)</span>
                  <input
                    type="number"
                    step="0.01"
                    min={0}
                    className={styles.textInput}
                    placeholder="e.g. 0.60"
                    value={completionPricePer1M}
                    onChange={e => setCompletionPricePer1M(e.target.value)}
                  />
                </label>
              </div>

              <div className={styles.buttonRow} style={{ marginTop: 6 }}>
                <button
                  type="submit"
                  className={`${styles.actionBtn} ${styles.primaryBtn}`}
                  disabled={saving}
                  data-test="ai-save-btn"
                >
                  {saving ? 'Saving...' : 'Save Configuration'}
                </button>
                <button
                  type="button"
                  className={styles.actionBtn}
                  onClick={handleTest}
                  disabled={testing}
                  data-test="ai-test-btn"
                >
                  <RefreshCw size={13} />
                  <span>{testing ? 'Testing...' : 'Test Connection'}</span>
                </button>
              </div>

              {testResult && (
                <div
                  className={`${styles.noticeBanner} ${testResult.ok ? styles.successBanner : styles.warningBanner}`}
                  data-test="ai-test-result"
                >
                  {testResult.ok ? <Check size={14} color="#22c55e" /> : <AlertTriangle size={14} />}
                  <div>
                    {testResult.ok
                      ? `Connected to ${testResult.model} in ${testResult.latencyMs}ms (reply: "${testResult.reply || 'OK'}")`
                      : `Connection failed (${testResult.latencyMs}ms): ${testResult.error}`}
                  </div>
                </div>
              )}
            </form>

            <Column gap="4">
              <div className={styles.card}>
                <div style={{ fontWeight: 600, fontSize: 14 }}>Token Usage &amp; Cost Ledger</div>
                <div className={styles.kpiGrid} style={{ gridTemplateColumns: 'repeat(2, minmax(0, 1fr))' }}>
                  <div style={{ padding: 10, borderRadius: 8, background: 'var(--zen-surface-sunken)' }}>
                    <div className={styles.kpiLabel}>Today Requests</div>
                    <div className={styles.kpiValue} style={{ fontSize: 18 }}>
                      {usage?.today?.requests ?? 0} / {dailyRequestBudget}
                    </div>
                  </div>
                  <div style={{ padding: 10, borderRadius: 8, background: 'var(--zen-surface-sunken)' }}>
                    <div className={styles.kpiLabel}>Today Tokens</div>
                    <div className={styles.kpiValue} style={{ fontSize: 18 }}>
                      {(usage?.today?.totalTokens ?? 0).toLocaleString()}
                    </div>
                  </div>
                  <div style={{ padding: 10, borderRadius: 8, background: 'var(--zen-surface-sunken)' }}>
                    <div className={styles.kpiLabel}>Month Tokens</div>
                    <div className={styles.kpiValue} style={{ fontSize: 18 }}>
                      {(usage?.month?.totalTokens ?? 0).toLocaleString()}
                    </div>
                  </div>
                  <div style={{ padding: 10, borderRadius: 8, background: 'var(--zen-surface-sunken)' }}>
                    <div className={styles.kpiLabel}>Estimated Cost (Month)</div>
                    <div className={styles.kpiValue} style={{ fontSize: 18 }}>
                      ${(usage?.month?.estimatedCostUsd ?? 0).toFixed(4)}
                    </div>
                  </div>
                </div>
              </div>

              <div className={styles.card}>
                <div style={{ fontWeight: 600, fontSize: 14 }}>Recent External AI Calls</div>
                {!(usage?.recent?.length > 0) ? (
                  <div className={styles.kpiSub}>No external AI calls recorded yet.</div>
                ) : (
                  <div className={styles.tableWrap}>
                    <table className={styles.table}>
                      <thead>
                        <tr>
                          <th>Type</th>
                          <th>Model</th>
                          <th>Tokens</th>
                          <th>Latency</th>
                          <th>Cost</th>
                        </tr>
                      </thead>
                      <tbody>
                        {usage.recent.map((row: any) => (
                          <tr key={row.id}>
                            <td>{row.kind}</td>
                            <td style={{ fontFamily: 'monospace' }}>{row.model}</td>
                            <td>{row.totalTokens}</td>
                            <td>{Math.round(row.latencyMs)}ms</td>
                            <td>
                              {row.estimatedCostUsd != null
                                ? `$${Number(row.estimatedCostUsd).toFixed(5)}`
                                : '—'}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </Column>
          </div>
        )}
      </Column>
    </PageBody>
  );
}
