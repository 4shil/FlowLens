'use client';

import { Column } from '@umami/react-zen';
import { useRef, useState } from 'react';
import { WebsiteControls } from '@/app/(main)/websites/[websiteId]/WebsiteControls';
import { AiVisualizationRenderer } from '@/components/ai/AiVisualizationRenderer';
import Link from '@/components/common/Link';
import { useApi, useDateRange, useWebsiteSessionsQuery } from '@/components/hooks';
import { ExternalLink, MessageSquarePlus, RefreshCw, Sparkles, Square, Trash2 } from '@/components/icons';
import styles from '@/components/intelligence/Intelligence.module.css';
import { saveAiChartToStudio } from '@/lib/ai/save-studio-chart';
import type { AiVisualizationSpec } from '@/lib/ai/visualization-schema';
import { getApiUrl } from '@/lib/api-url';
import { getClientAuthToken } from '@/lib/client';

interface ConversationSummary {
  id: string;
  title: string;
  updatedAt: string;
}

interface ChatMessageItem {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  toolCalls?: Array<{ tool: string; ok?: boolean }>;
  visualizations?: AiVisualizationSpec[];
  citations?: Array<{ label: string; href: string; source: string }>;
  tokenUsage?: { mode?: string; model?: string; totalTokens?: number; estimatedCostUsd?: number | null };
  createdAt?: string;
}

const STARTER_PROMPTS = [
  'Why has website traffic decreased or shifted?',
  'Which pages have the highest UX friction?',
  'Which visitor clusters are most likely to convert?',
  'Where are users experiencing navigation loops?',
  "What is tomorrow's predicted traffic?",
  'Explain the current ML model performance & sufficiency.',
  'What should I improve first on my website?',
];

export function AskFlowLensPage({ websiteId }: { websiteId: string }) {
  const { get, post, del, useQuery } = useApi();
  const { dateRange } = useDateRange();
  const { data: sessionsData } = useWebsiteSessionsQuery(websiteId, { pageSize: 20 });
  const recentSessions: Array<{ id: string; browser?: string; views?: number }> =
    sessionsData?.data || [];

  const [activeConvId, setActiveConvId] = useState<string | null>(null);
  const [draftMessages, setDraftMessages] = useState<ChatMessageItem[] | null>(null);
  const [isNewDraft, setIsNewDraft] = useState(false);
  const [input, setInput] = useState('');
  const [selectedSessionId, setSelectedSessionId] = useState<string>('');
  const [streaming, setStreaming] = useState(false);
  const [liveStatus, setLiveStatus] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  const { data: convRes, refetch } = useQuery<{
    conversations: ConversationSummary[];
    activeConversationId: string | null;
    messages: ChatMessageItem[];
  }>({
    queryKey: ['ai:conversations', { websiteId, activeConvId }],
    queryFn: () =>
      get(`/websites/${websiteId}/ai/conversations`, activeConvId ? { conversationId: activeConvId } : {}),
    enabled: Boolean(websiteId),
  });

  const conversations = convRes?.conversations || [];
  const effectiveConvId = isNewDraft ? null : activeConvId || convRes?.activeConversationId || null;
  const messages = draftMessages ?? (isNewDraft ? [] : convRes?.messages || []);

  const setMessages = (updater: (prev: ChatMessageItem[]) => ChatMessageItem[]) => {
    setDraftMessages(prev => updater(prev ?? (isNewDraft ? [] : convRes?.messages || [])));
  };

  const handleNewConversation = () => {
    setActiveConvId(null);
    setIsNewDraft(true);
    setDraftMessages([]);
    setErrorMsg(null);
  };

  const handleDeleteConversation = async (id: string) => {
    await del(`/websites/${websiteId}/ai/conversations?conversationId=${encodeURIComponent(id)}`);
    if (effectiveConvId === id) {
      setActiveConvId(null);
      setIsNewDraft(true);
      setDraftMessages([]);
    }
    await refetch();
  };

  const handleStopStreaming = () => {
    abortRef.current?.abort();
    setStreaming(false);
    setLiveStatus(null);
  };

  const sendMessage = async (questionText: string) => {
    const trimmed = questionText.trim();
    if (!trimmed || streaming) return;

    setInput('');
    setErrorMsg(null);
    setStreaming(true);
    setLiveStatus('Connecting to FlowLens AI Analyst...');

    const optimisticUserMsg: ChatMessageItem = {
      id: `user-${Date.now()}`,
      role: 'user',
      content: trimmed,
      createdAt: new Date().toISOString(),
    };
    const pendingAssistantId = `assistant-${Date.now()}`;
    const pendingAssistant: ChatMessageItem = {
      id: pendingAssistantId,
      role: 'assistant',
      content: '',
      toolCalls: [],
      visualizations: [],
      citations: [],
      createdAt: new Date().toISOString(),
    };

    setMessages(prev => [...prev, optimisticUserMsg, pendingAssistant]);

    const controller = new AbortController();
    abortRef.current = controller;

    try {
      const res = await fetch(getApiUrl(`/websites/${websiteId}/ai/chat`), {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          authorization: `Bearer ${getClientAuthToken()}`,
        },
        body: JSON.stringify({
          message: trimmed,
          conversationId: effectiveConvId || undefined,
          sessionId: selectedSessionId || undefined,
          startAt: +dateRange.startDate,
          endAt: +dateRange.endDate,
          stream: true,
        }),
        signal: controller.signal,
      });

      if (!res.ok || !res.body) {
        throw new Error(`Chat request failed (HTTP ${res.status})`);
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';

      const applyEvent = (ev: any) => {
        if (ev.type === 'conversation') {
          setIsNewDraft(false);
          setActiveConvId(ev.conversationId);
        } else if (ev.type === 'status') {
          setLiveStatus(ev.text);
        } else if (ev.type === 'tool_call') {
          setLiveStatus(`Querying ${ev.tool}...`);
          setMessages(prev =>
            prev.map(m =>
              m.id === pendingAssistantId
                ? { ...m, toolCalls: [...(m.toolCalls || []), { tool: ev.tool }] }
                : m,
            ),
          );
        } else if (ev.type === 'tool_result') {
          setMessages(prev =>
            prev.map(m =>
              m.id === pendingAssistantId
                ? {
                    ...m,
                    toolCalls: (m.toolCalls || []).map(tc =>
                      tc.tool === ev.tool ? { ...tc, ok: ev.ok } : tc,
                    ),
                  }
                : m,
            ),
          );
        } else if (ev.type === 'delta') {
          setMessages(prev =>
            prev.map(m =>
              m.id === pendingAssistantId ? { ...m, content: `${m.content}${ev.text}` } : m,
            ),
          );
        } else if (ev.type === 'visualizations') {
          setMessages(prev =>
            prev.map(m =>
              m.id === pendingAssistantId ? { ...m, visualizations: ev.items || [] } : m,
            ),
          );
        } else if (ev.type === 'citations') {
          setMessages(prev =>
            prev.map(m =>
              m.id === pendingAssistantId ? { ...m, citations: ev.items || [] } : m,
            ),
          );
        } else if (ev.type === 'usage') {
          setMessages(prev =>
            prev.map(m =>
              m.id === pendingAssistantId
                ? {
                    ...m,
                    tokenUsage: {
                      mode: ev.mode,
                      model: ev.model,
                      totalTokens: ev.usage?.totalTokens,
                      estimatedCostUsd: ev.estimatedCostUsd,
                    },
                  }
                : m,
            ),
          );
        } else if (ev.type === 'error') {
          setErrorMsg(ev.message);
        }
      };

      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split('\n');
        buffer = lines.pop() ?? '';
        for (const line of lines) {
          const t = line.trim();
          if (!t.startsWith('data:')) continue;
          try {
            applyEvent(JSON.parse(t.slice(5).trim()));
          } catch {
            // ignore incomplete frame
          }
        }
      }
      await refetch();
      setDraftMessages(null);
    } catch (err: any) {
      if (err?.name !== 'AbortError') {
        setErrorMsg(err instanceof Error ? err.message : 'Unable to complete AI request.');
      }
    } finally {
      setStreaming(false);
      setLiveStatus(null);
      abortRef.current = null;
    }
  };

  return (
    <Column gap="3" className={styles.pageContainer}>
      <WebsiteControls websiteId={websiteId} allowFilter={false} />

      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'minmax(220px, 260px) minmax(0, 1fr)',
          gap: 14,
          alignItems: 'start',
        }}
      >
        {/* Conversation History Sidebar */}
        <div className={styles.card} data-test="ask-conversations-sidebar">
          <div className={styles.toolbar}>
            <strong style={{ fontSize: 13 }}>Conversations</strong>
            <button
              type="button"
              className={styles.actionBtn}
              onClick={handleNewConversation}
              data-test="new-conversation-btn"
            >
              <MessageSquarePlus size={13} /> New
            </button>
          </div>
          {conversations.length === 0 ? (
            <div className={styles.kpiSub}>No saved conversations yet.</div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              {conversations.map(c => (
                <div
                  key={c.id}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 6,
                    padding: '6px 8px',
                    borderRadius: 8,
                    background:
                      activeConvId === c.id ? 'var(--zen-surface-sunken)' : 'transparent',
                    border:
                      effectiveConvId === c.id
                        ? '1px solid var(--zen-primary)'
                        : '1px solid transparent',
                    fontSize: 12,
                  }}
                >
                  <button
                    type="button"
                    onClick={() => {
                      setIsNewDraft(false);
                      setDraftMessages(null);
                      setActiveConvId(c.id);
                    }}
                    style={{
                      flex: 1,
                      textAlign: 'left',
                      background: 'none',
                      border: 'none',
                      cursor: 'pointer',
                      color: 'var(--zen-fg)',
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                      whiteSpace: 'nowrap',
                      fontWeight: effectiveConvId === c.id ? 600 : 400,
                    }}
                  >
                    {c.title}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDeleteConversation(c.id)}
                    title="Delete conversation"
                    style={{
                      background: 'none',
                      border: 'none',
                      cursor: 'pointer',
                      color: 'var(--zen-fg-muted)',
                    }}
                  >
                    <Trash2 size={12} />
                  </button>
                </div>
              ))}
            </div>
          )}

          <div style={{ borderTop: '1px solid var(--fl-border-subtle, var(--zen-border))', paddingTop: 10 }}>
            <div className={styles.kpiLabel} style={{ marginBottom: 4 }}>
              Optional Session Context
            </div>
            <select
              className={styles.selectInput}
              style={{ width: '100%' }}
              value={selectedSessionId}
              onChange={e => setSelectedSessionId(e.target.value)}
              data-test="ask-session-context-select"
            >
              <option value="">Website-wide (All sessions)</option>
              {recentSessions.map(s => (
                <option key={s.id} value={s.id}>
                  Session {s.id.slice(0, 8)} ({s.views ?? 0} views)
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Main Chat Canvas */}
        <div className={styles.card} style={{ minHeight: 540, justifyContent: 'space-between' }}>
          <Column gap="3">
            <div className={styles.toolbar}>
              <div>
                <div style={{ fontWeight: 700, fontSize: 15 }}>
                  <Sparkles size={14} style={{ verticalAlign: 'middle', marginRight: 6 }} />
                  Ask FlowLens — AI Behavioural Analyst
                </div>
                <div className={styles.kpiSub}>
                  Queries live analytics, Isolation Forest anomalies, K-Means clusters, Markov
                  predictions, UX friction, Random Forest conversions &amp; Holt-Winters forecasts.
                </div>
              </div>
              <button
                type="button"
                className={styles.actionBtn}
                onClick={() => refetch()}
                title="Refresh"
              >
                <RefreshCw size={13} />
              </button>
            </div>

            {messages.length === 0 && (
              <div
                style={{
                  padding: 16,
                  borderRadius: 10,
                  background: 'var(--zen-surface-sunken)',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 10,
                }}
                data-test="ask-starter-prompts"
              >
                <div style={{ fontWeight: 600, fontSize: 13 }}>Suggested Analytical Questions</div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                  {STARTER_PROMPTS.map(prompt => (
                    <button
                      key={prompt}
                      type="button"
                      className={styles.actionBtn}
                      onClick={() => sendMessage(prompt)}
                    >
                      {prompt}
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }} data-test="ask-messages-list">
              {messages.map(m => (
                <div
                  key={m.id}
                  style={{
                    padding: 12,
                    borderRadius: 10,
                    background:
                      m.role === 'user' ? 'var(--zen-surface-sunken)' : 'var(--zen-surface)',
                    border: '1px solid var(--fl-border-subtle, var(--zen-border))',
                    borderLeft: m.role === 'assistant' ? '4px solid var(--zen-primary)' : undefined,
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 8,
                    fontSize: 13,
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11, color: 'var(--zen-fg-muted)' }}>
                    <strong>{m.role === 'user' ? 'You' : 'FlowLens Analyst'}</strong>
                    <span>
                      {m.tokenUsage?.model ? `${m.tokenUsage.model}` : ''}
                      {m.tokenUsage?.totalTokens ? ` · ${m.tokenUsage.totalTokens} tokens` : ''}
                      {m.tokenUsage?.estimatedCostUsd != null
                        ? ` · $${Number(m.tokenUsage.estimatedCostUsd).toFixed(5)}`
                        : ''}
                    </span>
                  </div>

                  {m.toolCalls && m.toolCalls.length > 0 && (
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5 }}>
                      {m.toolCalls.map((tc, idx) => (
                        <span
                          key={`${tc.tool}-${idx}`}
                          className={styles.badge}
                          style={{
                            background: 'var(--zen-surface-sunken)',
                            color: 'var(--zen-fg-muted)',
                            fontSize: 11,
                          }}
                        >
                          Tool: {tc.tool}
                        </span>
                      ))}
                    </div>
                  )}

                  <div style={{ whiteSpace: 'pre-wrap', lineHeight: 1.55 }}>
                    {m.content || (streaming ? 'Thinking...' : '')}
                  </div>

                  {m.visualizations && m.visualizations.length > 0 && (
                    <div className={styles.twoColGrid}>
                      {m.visualizations.map((viz, vIdx) => (
                        <AiVisualizationRenderer
                          key={viz.id || vIdx}
                          spec={viz}
                          onSaveToStudio={async spec => {
                            await saveAiChartToStudio({ get, post }, websiteId, spec);
                          }}
                        />
                      ))}
                    </div>
                  )}

                  {m.citations && m.citations.length > 0 && (
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, paddingTop: 4 }}>
                      {m.citations.map(c => (
                        <Link
                          key={c.href}
                          href={c.href}
                          style={{
                            fontSize: 11.5,
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: 4,
                            color: 'var(--zen-primary)',
                          }}
                        >
                          {c.label} ({c.source}) <ExternalLink size={10} />
                        </Link>
                      ))}
                    </div>
                  )}
                </div>
              ))}
            </div>

            {liveStatus && (
              <div className={styles.kpiSub} style={{ fontStyle: 'italic' }}>
                {liveStatus}
              </div>
            )}
            {errorMsg && (
              <div style={{ fontSize: 12, color: '#ef4444' }}>{errorMsg}</div>
            )}
          </Column>

          <form
            onSubmit={e => {
              e.preventDefault();
              sendMessage(input);
            }}
            style={{
              display: 'flex',
              gap: 8,
              marginTop: 14,
              paddingTop: 12,
              borderTop: '1px solid var(--fl-border-subtle, var(--zen-border))',
            }}
          >
            <input
              type="text"
              className={styles.textInput}
              style={{ flex: 1 }}
              value={input}
              onChange={e => setInput(e.target.value)}
              placeholder="Ask about traffic changes, friction pages, conversion drivers, clusters, or forecasts..."
              data-test="ask-chat-input"
            />
            {streaming ? (
              <button type="button" className={styles.actionBtn} onClick={handleStopStreaming}>
                <Square size={12} /> Stop
              </button>
            ) : (
              <button
                type="submit"
                className={`${styles.actionBtn} ${styles.primaryBtn}`}
                disabled={!input.trim()}
                data-test="ask-send-btn"
              >
                <Sparkles size={13} /> Ask
              </button>
            )}
          </form>
        </div>
      </div>
    </Column>
  );
}
