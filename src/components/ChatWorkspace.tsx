import React, { useEffect, useMemo, useRef, useState } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import remarkMath from 'remark-math';
import rehypeKatex from 'rehype-katex';
import 'katex/dist/katex.min.css';
import {
  AlertTriangle,
  Check,
  Cloud,
  CloudOff,
  Copy,
  Edit3,
  History,
  Loader2,
  Plus,
  RotateCcw,
  Search,
  Send,
  Square,
  Trash2,
  X,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { translations, type AiStyle } from '../i18n/translations';
import { authedFetch } from '../services/apiClient';
import {
  createConversation,
  deleteConversationCascade,
  renameConversation,
  saveMessageIdempotent,
  subscribeToConversations,
  subscribeToMessages,
  type ChatMessageRecord,
  type ConversationRecord,
  type SyncState,
} from '../services/firestoreSync';

export const ChatWorkspace: React.FC = () => {
  const { user, authReady, preferences, updatePreferences } = useAuth();
  const t = translations[preferences.language];

  const [conversations, setConversations] = useState<ConversationRecord[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [messages, setMessages] = useState<ChatMessageRecord[]>([]);
  const [syncState, setSyncState] = useState<SyncState>('idle');
  const [isOnline, setIsOnline] = useState(
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [searchQuery, setSearchQuery] = useState('');
  const [input, setInput] = useState('');
  const [streamingText, setStreamingText] = useState('');
  const [isGenerating, setIsGenerating] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameText, setRenameText] = useState('');
  const [chatError, setChatError] = useState<string | null>(null);
  const [mobileHistoryOpen, setMobileHistoryOpen] = useState(false);

  const abortRef = useRef<AbortController | null>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onOnline = () => setIsOnline(true);
    const onOffline = () => {
      setIsOnline(false);
      setSyncState('offline');
    };
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  useEffect(() => {
    if (!authReady || !user || !user.emailVerified) return;
    const unsub = subscribeToConversations(
      user.uid,
      (items, state) => {
        setConversations(items);
        setSyncState(isOnline ? state : 'offline');
        setActiveId((prev) => {
          if (prev && items.some((c) => c.id === prev)) return prev;
          return items[0]?.id ?? null;
        });
      },
      () => setSyncState('failed')
    );
    return () => unsub();
  }, [authReady, user, isOnline]);

  useEffect(() => {
    if (!authReady || !user || !user.emailVerified || !activeId) {
      setMessages([]);
      return;
    }
    const unsub = subscribeToMessages(
      user.uid,
      activeId,
      (items, state) => {
        setMessages(items);
        setSyncState(isOnline ? state : 'offline');
      },
      () => setSyncState('failed')
    );
    return () => unsub();
  }, [authReady, user, activeId, isOnline]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length, streamingText]);

  const filteredConversations = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return conversations;
    return conversations.filter((c) => c.title.toLowerCase().includes(q));
  }, [conversations, searchQuery]);

  const handleNewChat = async () => {
    if (!user) return;
    const newId = crypto.randomUUID().replace(/[^a-zA-Z0-9_-]/g, '');
    setActiveId(newId);
    setMessages([]);
    setChatError(null);
    setMobileHistoryOpen(false);
    setSyncState(isOnline ? 'saving' : 'offline');
    try {
      await createConversation(user.uid, newId, t.newChat);
      setSyncState(isOnline ? 'saved' : 'offline');
    } catch {
      setSyncState('failed');
    }
  };

  const handleDeleteChat = async (convId: string) => {
    if (!user) return;
    setSyncState(isOnline ? 'saving' : 'offline');
    try {
      await deleteConversationCascade(user.uid, convId);
      if (activeId === convId) {
        setActiveId(null);
        setMessages([]);
      }
      setSyncState(isOnline ? 'saved' : 'offline');
    } catch {
      setSyncState('failed');
    }
  };

  const handleRenameSubmit = async (convId: string) => {
    if (!user) return;
    const trimmed = renameText.trim();
    setRenamingId(null);
    if (!trimmed) return;
    setSyncState(isOnline ? 'saving' : 'offline');
    try {
      await renameConversation(user.uid, convId, trimmed);
      setSyncState(isOnline ? 'saved' : 'offline');
    } catch {
      setSyncState('failed');
    }
  };

  const sendPrompt = async (promptText: string, reuseLastUser = false) => {
    if (!user || !promptText.trim() || isGenerating) return;
    const cleanText = promptText.trim();
    setChatError(null);

    let convId = activeId;
    const isFresh = !convId || messages.length === 0;
    if (!convId) {
      convId = crypto.randomUUID().replace(/[^a-zA-Z0-9_-]/g, '');
      setActiveId(convId);
      setSyncState(isOnline ? 'saving' : 'offline');
      await createConversation(user.uid, convId, cleanText.slice(0, 80));
    } else if (isFresh) {
      await renameConversation(user.uid, convId, cleanText.slice(0, 80));
    }

    if (!reuseLastUser) {
      const userMsgId = crypto.randomUUID().replace(/[^a-zA-Z0-9_-]/g, '');
      setSyncState(isOnline ? 'saving' : 'offline');
      await saveMessageIdempotent(user.uid, convId, userMsgId, {
        role: 'user',
        content: cleanText,
        style: preferences.aiStyle,
      });
    }

    const controller = new AbortController();
    abortRef.current = controller;
    setIsGenerating(true);
    setStreamingText('');

    const completedTurns: Array<{ role: 'user' | 'assistant'; content: string }> = [];
    const recent = messages.slice(-14);
    for (let i = 0; i < recent.length; i++) {
      const curr = recent[i];
      if (curr.role === 'user') {
        const next = recent[i + 1];
        if (next && next.role === 'assistant') {
          completedTurns.push({ role: 'user', content: curr.content });
          completedTurns.push({ role: 'assistant', content: next.content });
          i++;
        }
      }
    }

    const historyContext = reuseLastUser
      ? [...completedTurns, { role: 'user' as const, content: cleanText }]
      : [...completedTurns, { role: 'user' as const, content: cleanText }];

    let accumulated = '';
    try {
      const resp = await authedFetch('/api/chat/stream', {
        method: 'POST',
        signal: controller.signal,
        body: JSON.stringify({
          messages: historyContext,
          style: preferences.aiStyle,
          language: preferences.language,
        }),
      });

      if (!resp.ok || !resp.body) {
        const errBody = await resp.json().catch(() => ({}));
        throw new Error(errBody.error || `Request failed (${resp.status})`);
      }

      const reader = resp.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split('\n');
        buffer = lines.pop() ?? '';

        for (const line of lines) {
          if (!line.startsWith('data: ')) continue;
          const payload = line.slice(6).trim();
          if (payload === '[DONE]') continue;
          let parsed: { text?: string; error?: string } | null = null;
          try {
            parsed = JSON.parse(payload) as { text?: string; error?: string };
          } catch {
            parsed = null;
          }
          if (parsed?.error) {
            throw new Error(parsed.error);
          }
          if (parsed?.text) {
            accumulated += parsed.text;
            setStreamingText(accumulated);
          }
        }
      }

      if (accumulated.trim()) {
        const assistantMsgId = crypto.randomUUID().replace(/[^a-zA-Z0-9_-]/g, '');
        setSyncState(isOnline ? 'saving' : 'offline');
        await saveMessageIdempotent(user.uid, convId, assistantMsgId, {
          role: 'assistant',
          content: accumulated,
          style: preferences.aiStyle,
        });
        setSyncState(isOnline ? 'saved' : 'offline');
      }
    } catch (err) {
      if ((err as Error).name === 'AbortError') {
        if (accumulated.trim()) {
          const stoppedId = crypto.randomUUID().replace(/[^a-zA-Z0-9_-]/g, '');
          await saveMessageIdempotent(user.uid, convId, stoppedId, {
            role: 'assistant',
            content: `${accumulated}\n\n_[Stopped]_`,
            style: preferences.aiStyle,
          });
        }
      } else {
        setChatError(err instanceof Error ? err.message : 'Failed to generate AI response.');
      }
    } finally {
      setIsGenerating(false);
      setStreamingText('');
      abortRef.current = null;
    }
  };

  const handleStop = () => {
    abortRef.current?.abort();
  };

  const handleRegenerate = () => {
    const lastUserMsg = [...messages].reverse().find((m) => m.role === 'user');
    if (lastUserMsg) {
      void sendPrompt(lastUserMsg.content, true);
    }
  };

  const handleCopy = async (id: string, content: string) => {
    await navigator.clipboard.writeText(content);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 1500);
  };

  const renderSyncIndicator = () => {
    if (!isOnline || syncState === 'offline') {
      return (
        <span className="inline-flex items-center gap-1.5 text-xs text-amber-500">
          <CloudOff className="w-3.5 h-3.5" />
          <span>{t.syncOffline}</span>
        </span>
      );
    }
    if (syncState === 'failed') {
      return (
        <span className="inline-flex items-center gap-1.5 text-xs text-red-500">
          <AlertTriangle className="w-3.5 h-3.5" />
          <span>{t.syncFailed}</span>
        </span>
      );
    }
    if (syncState === 'saving') {
      return (
        <span className="inline-flex items-center gap-1.5 text-xs" style={{ color: 'var(--accent-blue)' }}>
          <Loader2 className="w-3.5 h-3.5 animate-spin" />
          <span>{t.syncSaving}</span>
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1.5 text-xs hepo-text-muted">
        <Cloud className="w-3.5 h-3.5 text-emerald-500" />
        <span>{t.syncSaved}</span>
      </span>
    );
  };

  const starterPrompts =
    preferences.language === 'fa'
      ? [
          'تفاوت یادگیری نظارت‌شده و بدون نظارت چیست؟',
          'این کد تایپ‌اسکریپت را بررسی و بهینه کن.',
          'یک جمع‌بندی علمی درباره انرژی همجوشی هسته‌ای بده.',
        ]
      : [
          'Explain the difference between supervised and unsupervised learning.',
          'Derive the quadratic formula step by step in LaTeX.',
          'Compare Persian and English poetic meter concisely.',
        ];

  const sidebarContent = (
    <div className="flex flex-col h-full">
      <div className="flex items-center justify-between gap-2 mb-3">
        <button
          type="button"
          onClick={() => void handleNewChat()}
          className="flex-1 py-2.5 px-3 rounded-xl text-sm font-medium text-white flex items-center justify-center gap-2 min-h-[40px]"
          style={{ backgroundColor: 'var(--accent-blue)' }}
        >
          <Plus className="w-4 h-4" />
          <span>{t.newChat}</span>
        </button>

        <button
          type="button"
          onClick={() => setMobileHistoryOpen(false)}
          className="lg:hidden p-2 rounded-lg hepo-elevated"
          aria-label="Close history"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <div className="relative mb-3">
        <Search className="w-4 h-4 absolute top-2.5 start-3 hepo-text-muted" />
        <input
          type="text"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder={t.searchChats}
          className="w-full ps-9 pe-3 py-2 rounded-lg border hepo-border bg-transparent text-xs focus:outline-none focus:ring-1 focus:ring-[var(--accent-blue)]"
        />
      </div>

      <div className="flex-1 overflow-y-auto space-y-1">
        {filteredConversations.length === 0 ? (
          <p className="text-xs hepo-text-muted px-2 py-4 text-center">{t.noConversations}</p>
        ) : (
          filteredConversations.map((conv) => (
            <div
              key={conv.id}
              onClick={() => {
                setActiveId(conv.id);
                setMobileHistoryOpen(false);
              }}
              className={`group flex items-center justify-between gap-2 px-3 py-2 rounded-lg cursor-pointer text-sm transition-colors ${
                activeId === conv.id
                  ? 'hepo-card font-medium'
                  : 'hepo-text-muted hover:bg-black/5 dark:hover:bg-white/5'
              }`}
            >
              {renamingId === conv.id ? (
                <input
                  autoFocus
                  value={renameText}
                  onClick={(e) => e.stopPropagation()}
                  onChange={(e) => setRenameText(e.target.value)}
                  onBlur={() => void handleRenameSubmit(conv.id)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') void handleRenameSubmit(conv.id);
                    if (e.key === 'Escape') setRenamingId(null);
                  }}
                  className="flex-1 bg-transparent border rounded px-1.5 py-0.5 text-xs"
                  style={{ borderColor: 'var(--accent-blue)' }}
                />
              ) : (
                <span className="truncate flex-1">{conv.title}</span>
              )}

              <div className="flex items-center gap-1 opacity-80 lg:opacity-0 lg:group-hover:opacity-100 transition-opacity">
                <button
                  type="button"
                  title={t.rename}
                  onClick={(e) => {
                    e.stopPropagation();
                    setRenamingId(conv.id);
                    setRenameText(conv.title);
                  }}
                  className="p-1 rounded hover:bg-black/10 dark:hover:bg-white/10"
                >
                  <Edit3 className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  title={t.deleteLabel}
                  onClick={(e) => {
                    e.stopPropagation();
                    void handleDeleteChat(conv.id);
                  }}
                  className="p-1 rounded text-red-500 hover:bg-red-500/10"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-4">
      <div className="grid grid-cols-1 lg:grid-cols-[280px_1fr] gap-4 h-[calc(100vh-104px)] min-h-[540px]">
        {/* Desktop Sidebar */}
        <aside className="hidden lg:flex flex-col rounded-2xl p-3 hepo-surface-secondary border hepo-border overflow-hidden">
          {sidebarContent}
        </aside>

        {/* Mobile History Drawer */}
        {mobileHistoryOpen && (
          <div className="fixed inset-0 z-50 lg:hidden flex">
            <div
              className="fixed inset-0 bg-black/50"
              onClick={() => setMobileHistoryOpen(false)}
            />
            <aside className="relative z-10 w-72 max-w-[85vw] h-full p-4 hepo-surface-secondary border-e hepo-border">
              {sidebarContent}
            </aside>
          </div>
        )}

        {/* Main Chat Area */}
        <section className="rounded-2xl hepo-card flex flex-col overflow-hidden">
          <header className="px-4 py-3 border-b hepo-border flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => setMobileHistoryOpen(true)}
                className="lg:hidden px-2.5 py-1.5 rounded-lg hepo-elevated text-xs font-medium inline-flex items-center gap-1.5"
              >
                <History className="w-3.5 h-3.5" />
                <span>{t.newChat}</span>
              </button>
              {renderSyncIndicator()}
            </div>

            <div className="flex items-center gap-2">
              <select
                aria-label="AI communication style"
                value={preferences.aiStyle}
                onChange={(e) =>
                  void updatePreferences({ aiStyle: e.target.value as AiStyle })
                }
                className="text-xs px-3 py-1.5 rounded-lg hepo-elevated font-medium focus:outline-none"
              >
                {(Object.keys(t.styles) as AiStyle[]).map((styleKey) => (
                  <option
                    key={styleKey}
                    value={styleKey}
                    className="bg-white text-slate-900 dark:bg-slate-900 dark:text-slate-100"
                  >
                    {t.styles[styleKey]}
                  </option>
                ))}
              </select>
            </div>
          </header>

          <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-5">
            {messages.length === 0 && !streamingText ? (
              <div className="h-full flex flex-col items-center justify-center text-center max-w-xl mx-auto space-y-5 py-8">
                <div className="space-y-2">
                  <h2 className="text-xl font-bold">{t.emptyChatTitle}</h2>
                  <p className="text-sm hepo-text-muted leading-relaxed">{t.emptyChatBody}</p>
                </div>
                <div className="grid grid-cols-1 gap-2 w-full">
                  {starterPrompts.map((prompt) => (
                    <button
                      key={prompt}
                      type="button"
                      onClick={() => void sendPrompt(prompt)}
                      className="px-4 py-3 rounded-xl hepo-elevated text-xs sm:text-sm text-start hover:border-[var(--accent-blue)] transition-colors"
                    >
                      {prompt}
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              messages.map((msg) => (
                <div
                  key={msg.id}
                  className={`flex flex-col ${msg.role === 'user' ? 'items-end' : 'items-start'}`}
                >
                  <div
                    className={`max-w-3xl rounded-2xl px-4 py-3 text-sm leading-relaxed border hepo-border ${
                      msg.role === 'user' ? 'hepo-elevated' : 'hepo-surface-secondary'
                    }`}
                  >
                    <div className="hepo-prose">
                      <ReactMarkdown
                        remarkPlugins={[remarkGfm, remarkMath]}
                        rehypePlugins={[rehypeKatex]}
                      >
                        {msg.content}
                      </ReactMarkdown>
                    </div>

                    {msg.role === 'assistant' && (
                      <div className="mt-3 pt-2 border-t hepo-border flex items-center gap-4 text-xs hepo-text-muted">
                        <button
                          type="button"
                          onClick={() => void handleCopy(msg.id, msg.content)}
                          className="inline-flex items-center gap-1 hover:text-[var(--text-primary)]"
                        >
                          {copiedId === msg.id ? (
                            <Check className="w-3.5 h-3.5 text-emerald-500" />
                          ) : (
                            <Copy className="w-3.5 h-3.5" />
                          )}
                          <span>{copiedId === msg.id ? t.copied : t.copy}</span>
                        </button>

                        <button
                          type="button"
                          disabled={isGenerating}
                          onClick={handleRegenerate}
                          className="inline-flex items-center gap-1 hover:text-[var(--text-primary)] disabled:opacity-40"
                        >
                          <RotateCcw className="w-3.5 h-3.5" />
                          <span>{t.regenerate}</span>
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              ))
            )}

            {streamingText && (
              <div className="flex flex-col items-start">
                <div
                  className="max-w-3xl rounded-2xl px-4 py-3 text-sm leading-relaxed border hepo-surface-secondary"
                  style={{ borderColor: 'var(--accent-blue)' }}
                >
                  <div className="hepo-prose">
                    <ReactMarkdown
                      remarkPlugins={[remarkGfm, remarkMath]}
                      rehypePlugins={[rehypeKatex]}
                    >
                      {streamingText}
                    </ReactMarkdown>
                  </div>
                </div>
              </div>
            )}

            {chatError && (
              <div className="p-3 rounded-xl border border-red-500/40 bg-red-500/10 text-red-500 text-xs flex items-center justify-between gap-3">
                <span>{chatError}</span>
                <button
                  type="button"
                  onClick={handleRegenerate}
                  className="underline font-semibold whitespace-nowrap"
                >
                  {t.retry}
                </button>
              </div>
            )}
            <div ref={messagesEndRef} />
          </div>

          <footer className="p-3 sm:p-4 border-t hepo-border">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const text = input;
                setInput('');
                void sendPrompt(text);
              }}
              className="flex items-end gap-2"
            >
              <textarea
                rows={2}
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault();
                    const text = input;
                    setInput('');
                    void sendPrompt(text);
                  }
                }}
                placeholder={t.askPlaceholder}
                className="flex-1 rounded-xl border hepo-border bg-transparent px-3.5 py-2.5 text-sm resize-none focus:outline-none focus:ring-2 focus:ring-[var(--accent-blue)]"
              />

              {isGenerating ? (
                <button
                  type="button"
                  onClick={handleStop}
                  className="px-4 py-2.5 rounded-xl border border-red-500/50 text-red-500 text-sm font-medium inline-flex items-center gap-1.5 min-h-[44px]"
                >
                  <Square className="w-4 h-4" />
                  <span>{t.stop}</span>
                </button>
              ) : (
                <button
                  type="submit"
                  disabled={!input.trim()}
                  className="px-4 py-2.5 rounded-xl text-white text-sm font-medium inline-flex items-center gap-1.5 disabled:opacity-40 min-h-[44px]"
                  style={{ backgroundColor: 'var(--accent-blue)' }}
                >
                  <Send className="w-4 h-4" />
                  <span className="hidden sm:inline">{t.send}</span>
                </button>
              )}
            </form>
            <p className="text-[11px] hepo-text-muted mt-2 text-center">{t.aiDisclaimer}</p>
          </footer>
        </section>
      </div>
    </div>
  );
};
