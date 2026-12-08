import React, { useEffect, useRef, useState } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import remarkMath from 'remark-math';
import rehypeKatex from 'rehype-katex';
import {
  Brain,
  Check,
  ChevronDown,
  ChevronUp,
  Code2,
  Columns2,
  Copy,
  FileDown,
  FileText,
  Film,
  ImagePlus,
  Languages,
  Loader2,
  Megaphone,
  Play,
  RotateCcw,
  Square,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import {
  getLocaleDefinition,
  getTranslations,
  SUPPORTED_LOCALES,
  type AiStyle,
  type AppLocale,
} from '../i18n/translations';
import { authedFetch } from '../services/apiClient';
import { exportDocument, type DocumentExportFormat } from '../utils/documentExport';
import { KineticCrimsonEmblem, KineticRedBackdrop } from './KineticRedBackdrop';

type SuiteModuleId = 'campaign' | 'motion' | 'council' | 'localize' | 'research' | 'code';

interface BrandBrainState {
  enabled: boolean;
  name: string;
  domain: string;
  audience: string;
  tone: string;
  notes: string;
}

const BRAND_BRAIN_STORAGE_KEY = 'hepo_brand_brain';

const DEFAULT_BRAND_BRAIN: BrandBrainState = {
  enabled: true,
  name: '',
  domain: '',
  audience: '',
  tone: '',
  notes: '',
};

function loadBrandBrain(): BrandBrainState {
  try {
    const raw = window.localStorage.getItem(BRAND_BRAIN_STORAGE_KEY);
    if (!raw) return DEFAULT_BRAND_BRAIN;
    const parsed = JSON.parse(raw) as Partial<BrandBrainState>;
    return {
      enabled: parsed.enabled !== false,
      name: typeof parsed.name === 'string' ? parsed.name : '',
      domain: typeof parsed.domain === 'string' ? parsed.domain : '',
      audience: typeof parsed.audience === 'string' ? parsed.audience : '',
      tone: typeof parsed.tone === 'string' ? parsed.tone : '',
      notes: typeof parsed.notes === 'string' ? parsed.notes : '',
    };
  } catch {
    return DEFAULT_BRAND_BRAIN;
  }
}

interface AiSuitePageProps {
  onSendToImageStudio: (prompt: string) => void;
}

export const AiSuitePage: React.FC<AiSuitePageProps> = ({ onSendToImageStudio }) => {
  const { locale, preferences } = useAuth();
  const t = getTranslations(locale);

  const [activeModule, setActiveModule] = useState<SuiteModuleId>('campaign');
  const [targetLocale, setTargetLocale] = useState<AppLocale>(locale);
  const [brandBrain, setBrandBrain] = useState<BrandBrainState>(() => loadBrandBrain());
  const [brainOpen, setBrainOpen] = useState(false);
  const [promptInput, setPromptInput] = useState('');

  const [isRunning, setIsRunning] = useState(false);
  const [outputA, setOutputA] = useState('');
  const [outputB, setOutputB] = useState('');
  const [suiteError, setSuiteError] = useState<string | null>(null);
  const [copiedSide, setCopiedSide] = useState<'a' | 'b' | null>(null);
  const [exportingKey, setExportingKey] = useState<string | null>(null);

  const controllersRef = useRef<AbortController[]>([]);

  useEffect(() => {
    setTargetLocale(locale);
  }, [locale]);

  useEffect(() => {
    try {
      window.localStorage.setItem(BRAND_BRAIN_STORAGE_KEY, JSON.stringify(brandBrain));
    } catch {
      // ignore
    }
  }, [brandBrain]);

  useEffect(() => {
    return () => {
      controllersRef.current.forEach((c) => c.abort());
    };
  }, []);

  const hasBrandContext =
    brandBrain.enabled &&
    Boolean(
      brandBrain.name.trim() ||
        brandBrain.domain.trim() ||
        brandBrain.audience.trim() ||
        brandBrain.tone.trim() ||
        brandBrain.notes.trim()
    );

  const buildBrandBlock = () => {
    if (!hasBrandContext) return '';
    const lines = ['[SHARED BRAND BRAIN CONTEXT]'];
    if (brandBrain.name.trim()) lines.push(`Brand/Project: ${brandBrain.name.trim()}`);
    if (brandBrain.domain.trim()) lines.push(`Domain/Industry: ${brandBrain.domain.trim()}`);
    if (brandBrain.audience.trim()) lines.push(`Target Audience: ${brandBrain.audience.trim()}`);
    if (brandBrain.tone.trim()) lines.push(`Tone of Voice: ${brandBrain.tone.trim()}`);
    if (brandBrain.notes.trim()) lines.push(`Core Brief & Rules: ${brandBrain.notes.trim()}`);
    return `${lines.join('\n')}\n\n`;
  };

  const buildModuleInstruction = (
    moduleId: SuiteModuleId,
    rawBrief: string,
    side?: 'a' | 'b'
  ): { prompt: string; style: AiStyle } => {
    const targetLangName = getLocaleDefinition(targetLocale).englishName;
    const brandBlock = buildBrandBlock();

    switch (moduleId) {
      case 'campaign':
        return {
          style: 'detailed',
          prompt: `${brandBlock}Write a high-converting campaign package strictly in ${targetLangName}.\nDeliverables:\n1. Three sharp campaign hooks & headlines\n2. Short social/ad copy + long-form storytelling copy\n3. Three clear CTA variants\n4. Visual Scene Concept (1 concise sentence suitable for an image generator)\n\nCampaign brief:\n${rawBrief}`,
        };
      case 'motion':
        return {
          style: 'detailed',
          prompt: `${brandBlock}Act as a Video & Motion Director. Create a complete 30-second video storyboard and script strictly in ${targetLangName}.\nUse a Markdown table with columns: Timecode | Visual & Camera Motion | Voiceover / Spoken Line | On-Screen Text.\nAt the end, include one short "Visual Keyframe Prompt" describing the hero frame for image generation.\n\nVideo concept:\n${rawBrief}`,
        };
      case 'council':
        if (side === 'b') {
          return {
            style: 'critical',
            prompt: `${brandBlock}You are Council Reviewer B (Technical & Critical Auditor). Respond strictly in ${targetLangName}.\nEvaluate the request constructively: identify hidden risks, edge cases, unrealistic assumptions, operational bottlenecks, and provide a concrete risk-mitigated execution checklist.\n\nTopic:\n${rawBrief}`,
          };
        }
        return {
          style: 'friendly',
          prompt: `${brandBlock}You are Council Strategist A (Creative & Growth Architect). Respond strictly in ${targetLangName}.\nPropose bold creative directions, high-leverage opportunities, differentiated positioning, and an actionable 3-step launch plan.\n\nTopic:\n${rawBrief}`,
        };
      case 'localize':
        return {
          style: 'standard',
          prompt: `${brandBlock}Translate and culturally localize the following text into natural, native-sounding ${targetLangName}.\nProvide:\n1. Primary Natural Localization\n2. Formal / Executive Variant\n3. Short Punchy Marketing Variant\n4. Key Cultural & Tone Notes\n\nSource text:\n${rawBrief}`,
        };
      case 'research':
        return {
          style: 'academic',
          prompt: `${brandBlock}Prepare a clean executive research brief strictly in ${targetLangName}, formatted with headings, bullet points, and a comparison table so the user can export it cleanly to Word or PDF.\nBe transparent about any assumptions or uncertainties without inventing citations.\n\nResearch request:\n${rawBrief}`,
        };
      case 'code':
        return {
          style: 'detailed',
          prompt: `${brandBlock}Act as a Principal Software Architect. Write your explanations in ${targetLangName} with clean TypeScript/code blocks in Markdown.\nProvide:\n1. Architecture & data flow\n2. Production-safe implementation snippet\n3. Edge cases, validation, and security checks.\n\nEngineering task:\n${rawBrief}`,
        };
    }
  };

  const streamSingleRun = async (params: {
    prompt: string;
    style: AiStyle;
    controller: AbortController;
    onChunk: (fullText: string) => void;
  }) => {
    const body = JSON.stringify({
      messages: [{ role: 'user', content: params.prompt }],
      provider: 'auto',
      style: params.style,
      language: targetLocale,
    });

    for (let attempt = 0; attempt < 2; attempt++) {
      let acc = '';
      try {
        const resp = await authedFetch('/api/chat/stream', {
          method: 'POST',
          signal: params.controller.signal,
          body,
        });

        if (!resp.ok || !resp.body) {
          const errBody = await resp.json().catch(() => ({}));
          throw new Error(errBody.error || t.chatErrorUnavailable);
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
            if (parsed?.error) throw new Error(parsed.error);
            if (parsed?.text) {
              acc += parsed.text;
              params.onChunk(acc);
            }
          }
        }

        if (!acc.trim() && !params.controller.signal.aborted) {
          throw new Error(t.chatErrorUnavailable);
        }
        return;
      } catch (err) {
        const isAbort = (err as Error)?.name === 'AbortError' || params.controller.signal.aborted;
        if (isAbort || acc.trim() || attempt >= 1) {
          throw err;
        }
        await new Promise<void>((resolve, reject) => {
          const timer = setTimeout(resolve, 1400);
          params.controller.signal.addEventListener(
            'abort',
            () => {
              clearTimeout(timer);
              const abortErr = new Error('Aborted');
              abortErr.name = 'AbortError';
              reject(abortErr);
            },
            { once: true }
          );
        });
      }
    }
  };

  const handleStop = () => {
    controllersRef.current.forEach((c) => c.abort());
    controllersRef.current = [];
    setIsRunning(false);
  };

  const handleRun = async (customPrompt?: string) => {
    const raw = (customPrompt ?? promptInput).trim();
    if (!raw || isRunning) return;

    controllersRef.current.forEach((c) => c.abort());
    controllersRef.current = [];

    setIsRunning(true);
    setSuiteError(null);
    setOutputA('');
    setOutputB('');

    try {
      if (activeModule === 'council') {
        const ctrlA = new AbortController();
        const ctrlB = new AbortController();
        controllersRef.current = [ctrlA, ctrlB];

        const specA = buildModuleInstruction('council', raw, 'a');
        const specB = buildModuleInstruction('council', raw, 'b');

        const [resA, resB] = await Promise.allSettled([
          streamSingleRun({
            prompt: specA.prompt,
            style: specA.style,
            controller: ctrlA,
            onChunk: (txt) => setOutputA(txt),
          }),
          streamSingleRun({
            prompt: specB.prompt,
            style: specB.style,
            controller: ctrlB,
            onChunk: (txt) => setOutputB(txt),
          }),
        ]);

        if (resA.status === 'rejected' && resB.status === 'rejected') {
          const reason = resA.reason;
          if ((reason as Error)?.name !== 'AbortError') {
            setSuiteError(
              reason instanceof Error && reason.message.length < 220
                ? reason.message
                : t.chatErrorUnavailable
            );
          }
        }
      } else {
        const ctrl = new AbortController();
        controllersRef.current = [ctrl];
        const spec = buildModuleInstruction(activeModule, raw);

        await streamSingleRun({
          prompt: spec.prompt,
          style: spec.style,
          controller: ctrl,
          onChunk: (txt) => setOutputA(txt),
        });
      }
    } catch (err) {
      if ((err as Error)?.name !== 'AbortError') {
        const msg = err instanceof Error ? err.message : '';
        setSuiteError(msg && !msg.startsWith('{') && msg.length < 220 ? msg : t.chatErrorUnavailable);
      }
    } finally {
      controllersRef.current = [];
      setIsRunning(false);
    }
  };

  const handleCopy = async (side: 'a' | 'b', text: string) => {
    if (!text) return;
    await navigator.clipboard.writeText(text);
    setCopiedSide(side);
    setTimeout(() => setCopiedSide(null), 1500);
  };

  const handleExport = async (format: DocumentExportFormat) => {
    const combined =
      activeModule === 'council' && outputB
        ? `## ${t.suiteCouncilTitleA}\n\n${outputA}\n\n---\n\n## ${t.suiteCouncilTitleB}\n\n${outputB}`
        : outputA;
    if (!combined.trim()) return;
    setExportingKey(format);
    setSuiteError(null);
    try {
      await exportDocument({
        format,
        title: brandBrain.name.trim() || t.suiteTitle,
        content: combined,
      });
    } catch (err) {
      setSuiteError(err instanceof Error ? err.message : t.exportFailed);
    } finally {
      setExportingKey(null);
    }
  };

  const handleHandoffToImageStudio = () => {
    const brief = promptInput.trim() || brandBrain.name.trim() || outputA.slice(0, 240);
    const cleaned = brief.replace(/\s+/g, ' ').slice(0, 320);
    onSendToImageStudio(cleaned);
  };

  const modules: Array<{
    id: SuiteModuleId;
    title: string;
    desc: string;
    icon: React.ComponentType<{ className?: string }>;
  }> = [
    { id: 'campaign', title: t.suiteModules.campaign, desc: t.suiteModules.campaignDesc, icon: Megaphone },
    { id: 'motion', title: t.suiteModules.motion, desc: t.suiteModules.motionDesc, icon: Film },
    { id: 'council', title: t.suiteModules.council, desc: t.suiteModules.councilDesc, icon: Columns2 },
    { id: 'localize', title: t.suiteModules.localize, desc: t.suiteModules.localizeDesc, icon: Languages },
    { id: 'research', title: t.suiteModules.research, desc: t.suiteModules.researchDesc, icon: FileText },
    { id: 'code', title: t.suiteModules.code, desc: t.suiteModules.codeDesc, icon: Code2 },
  ];

  const isFaOrRtl = locale === 'fa' || locale === 'ar';
  const starterExamples: Record<SuiteModuleId, string> = isFaOrRtl
    ? {
        campaign: 'معرفی یک اپلیکیشن یادگیری زبان هوشمند برای دانشجویان و مهندسان با تخفیف افتتاحیه',
        motion: 'ویدیو معرفی ۳۰ ثانیه‌ای برای یک پلتفرم هوش مصنوعی امن با تم مینیمال سفید و قرمز',
        council: 'آیا برای استارتاپ جدید بهتر است با اشتراک ماهانه شروع کنیم یا پرداخت به ازای مصرف؟',
        localize: 'Experience private, fast, multilingual AI built cleanly for your daily workflow.',
        research: 'مقایسه علمی معماری‌های Serverless در برابر کانتینرها برای پروژه‌های هوش مصنوعی',
        code: 'طراحی یک Rate Limiter توزیع‌شده با TypeScript و مدیریت خطای استاندارد',
      }
    : {
        campaign: 'Launch campaign for a private multilingual AI study & productivity workspace',
        motion: '30-second product reveal reel for a serene crimson-and-white AI studio interface',
        council: 'Should our new SaaS launch with freemium tiers or a simple 14-day trial?',
        localize: 'بستر هوش مصنوعی سریع، امن و خصوصی برای پژوهش، کدنویسی و ساخت محتوای چندزبانه.',
        research: 'Executive brief comparing serverless edge workers vs dedicated containers for AI apps',
        code: 'Design a resilient streaming retry wrapper in TypeScript with backoff and abort handling',
      };

  const hasAnyOutput = Boolean(outputA.trim() || outputB.trim());

  return (
    <div className="relative min-h-[calc(100vh-64px)] overflow-hidden">
      <KineticRedBackdrop />

      <div className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-6">
        {/* Header Bar */}
        <section className="rounded-2xl hepo-card p-5 sm:p-6 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-start gap-3.5 max-w-3xl">
            <KineticCrimsonEmblem size={46} spinning={isRunning} />
            <div className="space-y-1">
              <h1 className="text-xl sm:text-2xl font-bold tracking-tight">{t.suiteTitle}</h1>
              <p className="text-xs sm:text-sm hepo-text-muted leading-relaxed">{t.suiteSubtitle}</p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <label className="text-xs font-medium hepo-text-muted" htmlFor="suite-target-locale">
              {t.suiteOutputLangLabel}:
            </label>
            <select
              id="suite-target-locale"
              value={targetLocale}
              onChange={(e) => setTargetLocale(e.target.value as AppLocale)}
              className="text-xs sm:text-sm px-3 py-2 rounded-xl hepo-elevated font-medium focus:outline-none"
            >
              {SUPPORTED_LOCALES.map((loc) => (
                <option
                  key={loc.code}
                  value={loc.code}
                  className="bg-white text-slate-900 dark:bg-slate-900 dark:text-slate-100"
                >
                  {loc.nativeName} ({loc.shortLabel})
                </option>
              ))}
            </select>
          </div>
        </section>

        {/* Shared Brand Brain Context Bar */}
        <section className="rounded-2xl hepo-card overflow-hidden">
          <div className="px-5 py-3.5 flex flex-wrap items-center justify-between gap-3">
            <button
              type="button"
              onClick={() => setBrainOpen((v) => !v)}
              className="flex items-center gap-2.5 text-sm font-semibold text-start flex-1 min-w-[200px]"
            >
              <Brain className="w-4 h-4 shrink-0" style={{ color: 'var(--accent-red)' }} />
              <span>{t.suiteBrandBrainTitle}</span>
              <span className="text-xs font-normal hepo-text-muted">
                ·{' '}
                {brandBrain.name.trim()
                  ? brandBrain.name.trim()
                  : brandBrain.enabled
                    ? t.suiteBrandBrainActive
                    : t.suiteBrandBrainOff}
              </span>
              {brainOpen ? (
                <ChevronUp className="w-4 h-4 hepo-text-muted ms-1" />
              ) : (
                <ChevronDown className="w-4 h-4 hepo-text-muted ms-1" />
              )}
            </button>

            <button
              type="button"
              onClick={() =>
                setBrandBrain((prev) => ({ ...prev, enabled: !prev.enabled }))
              }
              className={`px-3 py-1 rounded-lg text-xs font-semibold border transition-colors ${
                brandBrain.enabled
                  ? 'text-white border-transparent'
                  : 'hepo-elevated hepo-text-muted'
              }`}
              style={
                brandBrain.enabled
                  ? { backgroundColor: 'var(--accent-red)' }
                  : undefined
              }
            >
              {brandBrain.enabled ? t.suiteBrandBrainActive : t.suiteBrandBrainOff}
            </button>
          </div>

          {brainOpen && (
            <div className="px-5 pb-5 pt-2 border-t hepo-border grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <input
                type="text"
                value={brandBrain.name}
                onChange={(e) => setBrandBrain((p) => ({ ...p, name: e.target.value }))}
                placeholder={t.suiteBrandNamePlaceholder}
                className="px-3 py-2 rounded-xl border hepo-border bg-transparent text-xs focus:outline-none focus:ring-1 focus:ring-[var(--accent-red)]"
              />
              <input
                type="text"
                value={brandBrain.domain}
                onChange={(e) => setBrandBrain((p) => ({ ...p, domain: e.target.value }))}
                placeholder={t.suiteBrandDomainPlaceholder}
                className="px-3 py-2 rounded-xl border hepo-border bg-transparent text-xs focus:outline-none focus:ring-1 focus:ring-[var(--accent-red)]"
              />
              <input
                type="text"
                value={brandBrain.audience}
                onChange={(e) => setBrandBrain((p) => ({ ...p, audience: e.target.value }))}
                placeholder={t.suiteBrandAudiencePlaceholder}
                className="px-3 py-2 rounded-xl border hepo-border bg-transparent text-xs focus:outline-none focus:ring-1 focus:ring-[var(--accent-red)]"
              />
              <input
                type="text"
                value={brandBrain.tone}
                onChange={(e) => setBrandBrain((p) => ({ ...p, tone: e.target.value }))}
                placeholder={t.suiteBrandTonePlaceholder}
                className="px-3 py-2 rounded-xl border hepo-border bg-transparent text-xs focus:outline-none focus:ring-1 focus:ring-[var(--accent-red)]"
              />
              <textarea
                rows={2}
                value={brandBrain.notes}
                onChange={(e) => setBrandBrain((p) => ({ ...p, notes: e.target.value }))}
                placeholder={t.suiteBrandNotesPlaceholder}
                className="sm:col-span-2 lg:col-span-4 px-3 py-2 rounded-xl border hepo-border bg-transparent text-xs resize-none focus:outline-none focus:ring-1 focus:ring-[var(--accent-red)]"
              />
            </div>
          )}
        </section>

        {/* 6 Workflow Mode Selector */}
        <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {modules.map((mod) => {
            const Icon = mod.icon;
            const selected = activeModule === mod.id;
            return (
              <button
                key={mod.id}
                type="button"
                onClick={() => setActiveModule(mod.id)}
                className={`p-4 rounded-2xl text-start border transition-all duration-150 flex items-start gap-3 ${
                  selected
                    ? 'hepo-elevated ring-2 ring-[var(--accent-red)]'
                    : 'hepo-card hepo-card-interactive hover:-translate-y-0.5'
                }`}
              >
                <span
                  className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0"
                  style={
                    selected
                      ? { backgroundColor: 'var(--accent-red)', color: '#fff' }
                      : { backgroundColor: 'var(--bg-secondary)', color: 'var(--accent-red)' }
                  }
                >
                  <Icon className="w-4 h-4" />
                </span>
                <div className="min-w-0 space-y-1">
                  <div className="text-sm font-bold truncate">{mod.title}</div>
                  <p className="text-xs hepo-text-muted leading-relaxed line-clamp-2">{mod.desc}</p>
                </div>
              </button>
            );
          })}
        </section>

        {/* Prompt Input & Output Workspace */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Brief Input Card */}
          <section className="lg:col-span-4 rounded-2xl hepo-card p-5 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <span className="text-sm font-bold">{t.suitePromptLabel}</span>
              <button
                type="button"
                disabled={isRunning}
                onClick={() => {
                  const sample = starterExamples[activeModule];
                  setPromptInput(sample);
                }}
                className="text-xs font-medium underline hepo-text-muted hover:text-[var(--accent-red)] disabled:opacity-40"
              >
                {preferences.aiStyle ? t.styles[preferences.aiStyle] : ''} · Sample
              </button>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                void handleRun();
              }}
              className="space-y-3"
            >
              <textarea
                rows={5}
                value={promptInput}
                onChange={(e) => setPromptInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && (e.ctrlKey || e.metaKey) && !e.nativeEvent.isComposing) {
                    e.preventDefault();
                    void handleRun(e.currentTarget.value);
                  }
                }}
                placeholder={starterExamples[activeModule]}
                className="w-full rounded-xl border hepo-border bg-transparent px-3.5 py-2.5 text-sm resize-none focus:outline-none focus:ring-2 focus:ring-[var(--accent-red)]"
              />

              <div className="flex items-center gap-2">
                {isRunning ? (
                  <button
                    type="button"
                    onClick={handleStop}
                    className="w-full py-2.5 px-4 rounded-xl border border-red-500/50 text-red-500 text-sm font-semibold inline-flex items-center justify-center gap-2 min-h-[44px]"
                  >
                    <Square className="w-4 h-4" />
                    <span>{t.stop}</span>
                  </button>
                ) : (
                  <button
                    type="submit"
                    disabled={!promptInput.trim()}
                    className="w-full py-2.5 px-4 rounded-xl hepo-crimson-btn text-sm font-semibold inline-flex items-center justify-center gap-2 disabled:opacity-40 min-h-[44px]"
                  >
                    <Play className="w-4 h-4" />
                    <span>{t.suiteRunBtn}</span>
                  </button>
                )}
              </div>
            </form>

            {suiteError && (
              <div className="p-3 rounded-xl border border-red-500/40 bg-red-500/10 text-red-500 text-xs flex items-center justify-between gap-2">
                <span>{suiteError}</span>
                <button
                  type="button"
                  onClick={() => void handleRun()}
                  className="inline-flex items-center gap-1 underline font-semibold shrink-0"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>{t.retry}</span>
                </button>
              </div>
            )}
          </section>

          {/* Output Canvas */}
          <section className="lg:col-span-8 space-y-4">
            {!hasAnyOutput && !isRunning ? (
              <div className="rounded-2xl hepo-card p-10 flex flex-col items-center justify-center text-center space-y-3 min-h-[340px]">
                <KineticCrimsonEmblem size={54} />
                <p className="text-sm hepo-text-muted max-w-md leading-relaxed">
                  {t.suiteEmptyHint}
                </p>
                <button
                  type="button"
                  onClick={() => {
                    const sample = starterExamples[activeModule];
                    setPromptInput(sample);
                    void handleRun(sample);
                  }}
                  className="px-4 py-2 rounded-xl hepo-elevated text-xs font-semibold hover:border-[var(--accent-red)] transition-colors"
                >
                  {t.suiteRunBtn}
                </button>
              </div>
            ) : (
              <div className="space-y-4">
                {activeModule === 'council' ? (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {(
                      [
                        { side: 'a' as const, title: t.suiteCouncilTitleA, content: outputA },
                        { side: 'b' as const, title: t.suiteCouncilTitleB, content: outputB },
                      ] as const
                    ).map((panel) => (
                      <div key={panel.side} className="rounded-2xl hepo-card p-4 sm:p-5 flex flex-col space-y-3 min-h-[280px]">
                        <div className="flex items-center justify-between gap-2 pb-2.5 border-b hepo-border">
                          <span className="text-xs font-bold" style={{ color: 'var(--accent-red)' }}>
                            {panel.title}
                          </span>
                          <button
                            type="button"
                            disabled={!panel.content}
                            onClick={() => void handleCopy(panel.side, panel.content)}
                            className="text-xs hepo-text-muted hover:text-[var(--text-primary)] inline-flex items-center gap-1 disabled:opacity-40"
                          >
                            {copiedSide === panel.side ? (
                              <Check className="w-3.5 h-3.5 text-emerald-500" />
                            ) : (
                              <Copy className="w-3.5 h-3.5" />
                            )}
                            <span>{copiedSide === panel.side ? t.copied : t.copy}</span>
                          </button>
                        </div>

                        {isRunning && !panel.content ? (
                          <div className="flex items-center gap-2 text-xs hepo-text-muted py-6">
                            <Loader2 className="w-4 h-4 animate-spin text-[var(--accent-red)]" />
                            <span>{t.suiteRunning}</span>
                          </div>
                        ) : (
                          <div className="hepo-prose text-sm leading-relaxed overflow-x-auto">
                            <ReactMarkdown
                              remarkPlugins={[remarkGfm, remarkMath]}
                              rehypePlugins={[rehypeKatex]}
                            >
                              {panel.content}
                            </ReactMarkdown>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="rounded-2xl hepo-card p-5 sm:p-6 space-y-4 min-h-[280px]">
                    <div className="flex items-center justify-between gap-2 pb-2.5 border-b hepo-border">
                      <span className="text-xs font-bold" style={{ color: 'var(--accent-red)' }}>
                        {modules.find((m) => m.id === activeModule)?.title} ·{' '}
                        {getLocaleDefinition(targetLocale).nativeName}
                      </span>
                      <button
                        type="button"
                        disabled={!outputA}
                        onClick={() => void handleCopy('a', outputA)}
                        className="text-xs hepo-text-muted hover:text-[var(--text-primary)] inline-flex items-center gap-1 disabled:opacity-40"
                      >
                        {copiedSide === 'a' ? (
                          <Check className="w-3.5 h-3.5 text-emerald-500" />
                        ) : (
                          <Copy className="w-3.5 h-3.5" />
                        )}
                        <span>{copiedSide === 'a' ? t.copied : t.copy}</span>
                      </button>
                    </div>

                    {isRunning && !outputA ? (
                      <div className="flex items-center gap-2 text-sm hepo-text-muted py-8">
                        <Loader2 className="w-4 h-4 animate-spin text-[var(--accent-red)]" />
                        <span>{t.generatingResponse}</span>
                      </div>
                    ) : (
                      <div className="hepo-prose text-sm leading-relaxed overflow-x-auto">
                        <ReactMarkdown
                          remarkPlugins={[remarkGfm, remarkMath]}
                          rehypePlugins={[rehypeKatex]}
                        >
                          {outputA}
                        </ReactMarkdown>
                      </div>
                    )}
                  </div>
                )}

                {/* Unified Export & Image Studio Handoff Bar */}
                {hasAnyOutput && (
                  <div className="rounded-2xl hepo-card p-3.5 flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-2">
                      <FileDown className="w-4 h-4 text-[var(--accent-red)]" />
                      {(['docx', 'pdf', 'html', 'txt'] as DocumentExportFormat[]).map((fmt) => (
                        <button
                          key={fmt}
                          type="button"
                          disabled={exportingKey === fmt}
                          onClick={() => void handleExport(fmt)}
                          className="px-2.5 py-1 rounded-lg border hepo-border text-xs font-semibold hover:border-[var(--accent-red)] hover:text-[var(--accent-red)] transition-colors disabled:opacity-50"
                        >
                          {exportingKey === fmt
                            ? '...'
                            : fmt === 'docx'
                              ? t.exportWord
                              : fmt.toUpperCase()}
                        </button>
                      ))}
                    </div>

                    <button
                      type="button"
                      onClick={handleHandoffToImageStudio}
                      className="px-3.5 py-1.5 rounded-xl hepo-elevated hover:border-[var(--accent-red)] text-xs font-semibold inline-flex items-center gap-1.5 transition-colors"
                    >
                      <ImagePlus className="w-3.5 h-3.5" style={{ color: 'var(--accent-red)' }} />
                      <span>{t.suiteSendToStudio}</span>
                    </button>
                  </div>
                )}
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
};
