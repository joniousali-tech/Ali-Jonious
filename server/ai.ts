import { GoogleGenAI, ThinkingLevel, type Content, type Part } from '@google/genai';
import type { ProcessedAttachment } from './files.ts';

export type AiCommunicationStyle =
  | 'standard'
  | 'concise'
  | 'detailed'
  | 'academic'
  | 'friendly'
  | 'critical';

export type AiProviderChoice =
  | 'auto'
  | 'gemini'
  | 'groq'
  | 'openai'
  | 'deepseek';

export type ResolvedAiProvider = 'gemini' | 'groq' | 'openai' | 'deepseek';

export type SupportedAiLanguage = 'en' | 'fa' | 'ar' | 'tr' | 'fr' | 'de' | 'es' | 'ru';

const LANGUAGE_ENGLISH_NAMES: Record<SupportedAiLanguage, string> = {
  en: 'English',
  fa: 'Persian (Farsi)',
  ar: 'Arabic',
  tr: 'Turkish',
  fr: 'French',
  de: 'German',
  es: 'Spanish',
  ru: 'Russian',
};

const ERROR_COPY: Record<
  SupportedAiLanguage,
  {
    unavailable: string;
    rate_limit: string;
    network: string;
    auth: string;
    not_found: string;
    generic: string;
  }
> = {
  en: {
    unavailable:
      'The AI service is currently experiencing high demand and is temporarily unavailable. Please try again in a moment.',
    rate_limit:
      'Too many requests were sent in a short period. Please wait a few seconds and try again.',
    network: 'Could not reach the AI service due to a temporary network issue. Please try again.',
    auth: 'The AI provider credentials configured on the server are invalid or missing permissions.',
    not_found: 'The selected AI model is currently unavailable. Please try again.',
    generic: 'A temporary error occurred while generating the AI response. Please try again.',
  },
  fa: {
    unavailable:
      'سرویس هوش مصنوعی در حال حاضر شلوغ است و موقتاً در دسترس نیست. لطفاً چند لحظه بعد دوباره تلاش کنید.',
    rate_limit:
      'تعداد درخواست‌ها موقتاً از حد مجاز بیشتر شده است. لطفاً چند ثانیه صبر کرده و دوباره تلاش کنید.',
    network: 'ارتباط با سرور هوش مصنوعی موقتاً برقرار نشد. لطفاً دوباره تلاش کنید.',
    auth: 'تنظیمات دسترسی سرویس هوش مصنوعی در سرور معتبر نیست. لطفاً با مدیر سیستم بررسی کنید.',
    not_found: 'مدل هوش مصنوعی انتخاب‌شده در دسترس نیست. لطفاً دوباره تلاش کنید.',
    generic: 'در پردازش درخواست هوش مصنوعی خطای موقتی رخ داد. لطفاً دوباره تلاش کنید.',
  },
  ar: {
    unavailable:
      'خدمة الذكاء الاصطناعي تشهد ضغطاً مرتفعاً حالياً وهي غير متاحة مؤقتاً. يرجى المحاولة بعد لحظات.',
    rate_limit: 'تم إرسال طلبات كثيرة خلال وقت قصير. يرجى الانتظار بضع ثوانٍ ثم المحاولة مرة أخرى.',
    network: 'تعذر الاتصال بخدمة الذكاء الاصطناعي مؤقتاً بسبب مشكلة في الشبكة. يرجى المحاولة مجدداً.',
    auth: 'بيانات اعتماد مزود الذكاء الاصطناعي على الخادم غير صالحة أو تفتقد الصلاحيات.',
    not_found: 'نموذج الذكاء الاصطناعي المحدد غير متاح حالياً. يرجى المحاولة مرة أخرى.',
    generic: 'حدث خطأ مؤقت أثناء إنشاء استجابة الذكاء الاصطناعي. يرجى المحاولة مجدداً.',
  },
  tr: {
    unavailable:
      'Yapay zeka servisi şu anda yoğun ve geçici olarak kullanılamıyor. Lütfen birkaç saniye sonra tekrar deneyin.',
    rate_limit:
      'Kısa sürede çok fazla istek gönderildi. Lütfen birkaç saniye bekleyip tekrar deneyin.',
    network:
      'Geçici bir ağ sorunu nedeniyle yapay zeka servisine ulaşılamadı. Lütfen tekrar deneyin.',
    auth: 'Sunucudaki yapay zeka sağlayıcı kimlik bilgileri geçersiz veya yetkisiz.',
    not_found: 'Seçilen yapay zeka modeli şu anda kullanılamıyor. Lütfen tekrar deneyin.',
    generic: 'Yanıt oluşturulurken geçici bir hata oluştu. Lütfen tekrar deneyin.',
  },
  fr: {
    unavailable:
      "Le service d'IA connaît une forte demande et est temporairement indisponible. Veuillez réessayer dans un instant.",
    rate_limit:
      'Trop de requêtes ont été envoyées en peu de temps. Veuillez patienter quelques secondes.',
    network:
      "Impossible de joindre le service d'IA en raison d'un problème réseau temporaire. Veuillez réessayer.",
    auth: 'Les identifiants du fournisseur IA configurés sur le serveur sont invalides ou incomplets.',
    not_found: "Le modèle d'IA sélectionné est actuellement indisponible. Veuillez réessayer.",
    generic: "Une erreur temporaire s'est produite lors de la génération de la réponse. Veuillez réessayer.",
  },
  de: {
    unavailable:
      'Der KI-Dienst ist derzeit stark ausgelastet und vorübergehend nicht verfügbar. Bitte versuchen Sie es gleich erneut.',
    rate_limit:
      'In kurzer Zeit wurden zu viele Anfragen gesendet. Bitte warten Sie einige Sekunden und versuchen Sie es erneut.',
    network:
      'Der KI-Dienst konnte aufgrund eines temporären Netzwerkproblems nicht erreicht werden.',
    auth: 'Die serverseitig konfigurierten Zugangsdaten des KI-Anbieters sind ungültig.',
    not_found: 'Das ausgewählte KI-Modell ist derzeit nicht verfügbar. Bitte erneut versuchen.',
    generic: 'Bei der KI-Antwortgenerierung ist ein vorübergehender Fehler aufgetreten.',
  },
  es: {
    unavailable:
      'El servicio de IA está saturado y no está disponible temporalmente. Inténtalo de nuevo en un momento.',
    rate_limit:
      'Se enviaron demasiadas solicitudes en poco tiempo. Espera unos segundos e inténtalo de nuevo.',
    network:
      'No se pudo conectar con el servicio de IA por un fallo temporal de red. Inténtalo otra vez.',
    auth: 'Las credenciales del proveedor de IA en el servidor no son válidas o faltan permisos.',
    not_found: 'El modelo de IA seleccionado no está disponible ahora mismo. Inténtalo de nuevo.',
    generic: 'Ocurrió un error temporal al generar la respuesta de IA. Inténtalo de nuevo.',
  },
  ru: {
    unavailable:
      'Сервис ИИ сейчас перегружен и временно недоступен. Пожалуйста, повторите попытку через несколько секунд.',
    rate_limit:
      'Отправлено слишком много запросов за короткое время. Подождите немного и попробуйте снова.',
    network:
      'Не удалось связаться с сервисом ИИ из-за временного сбоя сети. Пожалуйста, повторите попытку.',
    auth: 'Настроенные на сервере учетные данные провайдера ИИ недействительны.',
    not_found: 'Выбранная модель ИИ временно недоступна. Пожалуйста, повторите попытку.',
    generic: 'При создании ответа ИИ произошла временная ошибка. Пожалуйста, повторите попытку.',
  },
};

// Fast-first live-verified order: active free-tier quota models first, dead/quota=0 models excluded from early waves
const GEMINI_TEXT_FALLBACK_CHAIN = [
  'gemini-3.5-flash-lite',
  'gemini-3.8-flash',
  'gemini-3.1-flash-lite',
  'gemma-4-26b-a4b-it',
  'gemma-4-31b-it',
  'gemini-3.7-flash',
  'gemini-4-hydrogen',
] as const;

const GEMINI_IMAGE_FALLBACK_CHAIN = [
  'gemini-3.5-flash-lite',
  'gemini-3.8-flash',
  'gemini-3.1-flash-lite',
  'gemma-4-26b-a4b-it',
  'gemma-4-31b-it',
  'gemini-3.7-flash',
  'gemini-4-hydrogen',
] as const;

const GEMINI_AUDIO_FALLBACK_CHAIN = [
  'gemini-3.5-flash-lite',
  'gemini-3.8-flash',
  'gemini-3.1-flash-lite',
  'gemini-3.7-flash',
  'gemini-4-hydrogen',
] as const;

const ALLOWED_FREE_GEMINI_MODELS = new Set<string>([
  ...GEMINI_TEXT_FALLBACK_CHAIN,
  'gemini-3.5-flash',
  'gemini-3.6-flash',
]);

// Only apply cooldowns to hard quota=0 (429) or missing (404) models.
// Transient 503/504 spikes never penalize fast Flash models across attempts.
const QUOTA_COOLDOWN_MS = 300_000;
const NOT_FOUND_COOLDOWN_MS = 1_800_000;
const modelCooldownUntil = new Map<
  string,
  { until: number; category: 'rate_limit' | 'not_found' }
>();

const invalidSecondaryProviders = new Set<ResolvedAiProvider>();
let secondaryProbeLastAt = 0;
let secondaryProbeInFlight: Promise<void> | null = null;
const SECONDARY_PROBE_TTL_MS = 300_000;

export const MAX_AI_RETRIES = 4;

export interface ClassifiedUpstreamError {
  transient: boolean;
  category: 'unavailable' | 'rate_limit' | 'auth' | 'not_found' | 'network' | 'unknown';
  statusCode?: number;
}

function extractStatusCodeFromError(err: unknown): number | undefined {
  if (!err || typeof err !== 'object') {
    const str = String(err ?? '');
    const m = str.match(/\b(400|401|403|404|408|429|500|502|503|504)\b/);
    return m ? Number(m[1]) : undefined;
  }

  const record = err as Record<string, unknown>;
  for (const key of ['status', 'statusCode', 'code']) {
    const val = record[key];
    if (typeof val === 'number' && val >= 400 && val < 600) {
      return val;
    }
  }

  const msg = typeof record.message === 'string' ? record.message : '';
  if (msg.trim().startsWith('{')) {
    try {
      const parsed = JSON.parse(msg) as { error?: { code?: number }; code?: number; status?: number };
      const code = parsed?.error?.code ?? parsed?.code ?? parsed?.status;
      if (typeof code === 'number' && code >= 400 && code < 600) {
        return code;
      }
    } catch {
      // fall through to regex match
    }
  }

  const m = msg.match(/\b(400|401|403|404|408|429|500|502|503|504)\b/);
  return m ? Number(m[1]) : undefined;
}

export function classifyUpstreamError(err: unknown): ClassifiedUpstreamError {
  const statusCode = extractStatusCodeFromError(err);
  const rawMessage = err instanceof Error ? err.message : String(err ?? '');
  const upper = rawMessage.toUpperCase();

  if (
    statusCode === 401 ||
    statusCode === 403 ||
    upper.includes('PERMISSION_DENIED') ||
    upper.includes('API_KEY_INVALID') ||
    upper.includes('INVALID API KEY') ||
    upper.includes('UNAUTHORIZED')
  ) {
    return { transient: false, category: 'auth', statusCode };
  }

  if (statusCode === 404 || upper.includes('NOT_FOUND')) {
    return { transient: false, category: 'not_found', statusCode };
  }

  if (
    statusCode === 429 ||
    upper.includes('RESOURCE_EXHAUSTED') ||
    upper.includes('RATE LIMIT') ||
    upper.includes('TOO MANY REQUESTS')
  ) {
    return { transient: true, category: 'rate_limit', statusCode: statusCode ?? 429 };
  }

  if (
    statusCode === 503 ||
    statusCode === 500 ||
    statusCode === 502 ||
    statusCode === 504 ||
    upper.includes('UNAVAILABLE') ||
    upper.includes('HIGH DEMAND') ||
    upper.includes('OVERLOADED') ||
    upper.includes('SERVICE UNAVAILABLE') ||
    upper.includes('INTERNAL') ||
    upper.includes('DEADLINE_EXCEEDED')
  ) {
    return { transient: true, category: 'unavailable', statusCode: statusCode ?? 503 };
  }

  if (
    statusCode === 408 ||
    upper.includes('ECONNRESET') ||
    upper.includes('ETIMEDOUT') ||
    upper.includes('ENOTFOUND') ||
    upper.includes('FETCH FAILED') ||
    upper.includes('NETWORK') ||
    upper.includes('SOCKET')
  ) {
    return { transient: true, category: 'network', statusCode };
  }

  return { transient: false, category: 'unknown', statusCode };
}

export function sanitizeAiErrorMessage(
  err: unknown,
  language: SupportedAiLanguage = 'en'
): string {
  const classified = classifyUpstreamError(err);
  const copy = ERROR_COPY[language] ?? ERROR_COPY.en;

  if (classified.category === 'unavailable') {
    return copy.unavailable;
  }

  if (classified.category === 'rate_limit') {
    return copy.rate_limit;
  }

  if (classified.category === 'network') {
    return copy.network;
  }

  if (classified.category === 'auth') {
    return copy.auth;
  }

  if (classified.category === 'not_found') {
    return copy.not_found;
  }

  const rawMsg = err instanceof Error ? err.message : '';
  const looksInternalOrJson =
    !rawMsg ||
    rawMsg.trim().startsWith('{') ||
    rawMsg.trim().startsWith('<') ||
    rawMsg.includes('"error"') ||
    rawMsg.includes('http://') ||
    rawMsg.includes('https://') ||
    rawMsg.length > 220;

  if (looksInternalOrJson) {
    return copy.generic;
  }

  return rawMsg;
}

export function computeRetryDelayMs(retryNumber: number): number {
  const safeRetry = Math.max(1, Math.min(MAX_AI_RETRIES, retryNumber));
  const baseMs = 450 * Math.pow(2, safeRetry - 1);
  const jitterMs = Math.floor(Math.random() * 250);
  return Math.min(3500, baseMs + jitterMs);
}

export async function sleepWithAbort(ms: number, signal?: AbortSignal): Promise<void> {
  if (signal?.aborted) {
    const abortErr = new Error('Aborted');
    abortErr.name = 'AbortError';
    throw abortErr;
  }

  await new Promise<void>((resolve, reject) => {
    const timer = setTimeout(() => {
      signal?.removeEventListener('abort', onAbort);
      resolve();
    }, ms);

    const onAbort = () => {
      clearTimeout(timer);
      const abortErr = new Error('Aborted');
      abortErr.name = 'AbortError';
      reject(abortErr);
    };

    signal?.addEventListener('abort', onAbort, { once: true });
  });
}

function sanitizeSecret(raw?: string, placeholder?: string): string {
  if (!raw) return '';
  const cleaned = raw.trim().replace(/^['"]+|['"]+$/g, '').trim();
  if (!cleaned) return '';
  if (placeholder && cleaned === placeholder) return '';
  if (/^(MY_|YOUR_|PLACEHOLDER|CHANGEME)/i.test(cleaned)) return '';
  return cleaned;
}

function getSafeGeminiModel(): string {
  const raw = sanitizeSecret(process.env.GEMINI_MODEL);
  if (raw && ALLOWED_FREE_GEMINI_MODELS.has(raw)) {
    return raw;
  }
  return 'gemini-3.5-flash-lite';
}

export async function probeSecondaryProviderKeys(force = false): Promise<void> {
  const now = Date.now();
  if (!force && now - secondaryProbeLastAt < SECONDARY_PROBE_TTL_MS) {
    return;
  }
  if (secondaryProbeInFlight) {
    await secondaryProbeInFlight;
    return;
  }

  secondaryProbeInFlight = (async () => {
    const checks: Array<{ provider: ResolvedAiProvider; key: string; url: string }> = [
      {
        provider: 'groq',
        key: sanitizeSecret(process.env.GROQ_API_KEY, 'MY_GROQ_API_KEY'),
        url: 'https://api.groq.com/openai/v1/models',
      },
      {
        provider: 'openai',
        key: sanitizeSecret(process.env.OPENAI_API_KEY, 'MY_OPENAI_API_KEY'),
        url: 'https://api.openai.com/v1/models',
      },
      {
        provider: 'deepseek',
        key: sanitizeSecret(process.env.DEEPSEEK_API_KEY, 'MY_DEEPSEEK_API_KEY'),
        url: 'https://api.deepseek.com/models',
      },
    ];

    await Promise.all(
      checks.map(async (item) => {
        if (!item.key) {
          invalidSecondaryProviders.delete(item.provider);
          return;
        }
        try {
          const resp = await fetch(item.url, {
            method: 'GET',
            signal: AbortSignal.timeout(2000),
            headers: { Authorization: `Bearer ${item.key}` },
          });
          if (resp.status === 401 || resp.status === 403) {
            invalidSecondaryProviders.add(item.provider);
          } else if (resp.ok) {
            invalidSecondaryProviders.delete(item.provider);
          }
        } catch {
          // Network hiccup: keep current state without falsely disqualifying
        }
      })
    );
    secondaryProbeLastAt = Date.now();
  })().finally(() => {
    secondaryProbeInFlight = null;
  });

  await secondaryProbeInFlight;
}

export function getAiCapabilities() {
  const geminiConfigured = Boolean(sanitizeSecret(process.env.GEMINI_API_KEY, 'MY_GEMINI_API_KEY'));
  const groqConfigured =
    Boolean(sanitizeSecret(process.env.GROQ_API_KEY, 'MY_GROQ_API_KEY')) &&
    !invalidSecondaryProviders.has('groq');
  const openaiConfigured =
    Boolean(sanitizeSecret(process.env.OPENAI_API_KEY, 'MY_OPENAI_API_KEY')) &&
    !invalidSecondaryProviders.has('openai');
  const deepseekConfigured =
    Boolean(sanitizeSecret(process.env.DEEPSEEK_API_KEY, 'MY_DEEPSEEK_API_KEY')) &&
    !invalidSecondaryProviders.has('deepseek');

  return {
    geminiConfigured,
    groqConfigured,
    openaiConfigured,
    deepseekConfigured,
    anyConfigured:
      geminiConfigured ||
      groqConfigured ||
      openaiConfigured ||
      deepseekConfigured,
    supportsVision: geminiConfigured || openaiConfigured,
    supportsAudio: geminiConfigured,
    activeDefaultProvider: geminiConfigured
      ? 'gemini'
      : groqConfigured
        ? 'groq'
        : openaiConfigured
          ? 'openai'
          : deepseekConfigured
            ? 'deepseek'
            : 'none',
    activeDefaultModel: geminiConfigured
      ? getSafeGeminiModel()
      : groqConfigured
        ? sanitizeSecret(process.env.GROQ_MODEL) || 'llama-3.3-70b-versatile'
        : openaiConfigured
          ? sanitizeSecret(process.env.OPENAI_MODEL) || 'gpt-4o-mini'
          : deepseekConfigured
            ? sanitizeSecret(process.env.DEEPSEEK_MODEL) || 'deepseek-chat'
            : 'unconfigured',
  };
}

export async function getAiCapabilitiesAsync() {
  await probeSecondaryProviderKeys().catch(() => undefined);
  return getAiCapabilities();
}

export interface ResolvedProviderConfig {
  provider: ResolvedAiProvider;
  apiKey: string;
  endpoint?: string;
  model: string;
}

function buildProviderConfig(provider: ResolvedAiProvider): ResolvedProviderConfig | null {
  const geminiKey = sanitizeSecret(process.env.GEMINI_API_KEY, 'MY_GEMINI_API_KEY');
  const groqKey = invalidSecondaryProviders.has('groq')
    ? ''
    : sanitizeSecret(process.env.GROQ_API_KEY, 'MY_GROQ_API_KEY');
  const openaiKey = invalidSecondaryProviders.has('openai')
    ? ''
    : sanitizeSecret(process.env.OPENAI_API_KEY, 'MY_OPENAI_API_KEY');
  const deepseekKey = invalidSecondaryProviders.has('deepseek')
    ? ''
    : sanitizeSecret(process.env.DEEPSEEK_API_KEY, 'MY_DEEPSEEK_API_KEY');

  const geminiModel = getSafeGeminiModel();
  const groqModel = sanitizeSecret(process.env.GROQ_MODEL) || 'llama-3.3-70b-versatile';
  const openaiModel = sanitizeSecret(process.env.OPENAI_MODEL) || 'gpt-4o-mini';
  const deepseekModel = sanitizeSecret(process.env.DEEPSEEK_MODEL) || 'deepseek-chat';

  switch (provider) {
    case 'gemini':
      return geminiKey ? { provider: 'gemini', apiKey: geminiKey, model: geminiModel } : null;
    case 'groq':
      return groqKey
        ? {
            provider: 'groq',
            apiKey: groqKey,
            endpoint: 'https://api.groq.com/openai/v1/chat/completions',
            model: groqModel,
          }
        : null;
    case 'openai':
      return openaiKey
        ? {
            provider: 'openai',
            apiKey: openaiKey,
            endpoint: 'https://api.openai.com/v1/chat/completions',
            model: openaiModel,
          }
        : null;
    case 'deepseek':
      return deepseekKey
        ? {
            provider: 'deepseek',
            apiKey: deepseekKey,
            endpoint: 'https://api.deepseek.com/chat/completions',
            model: deepseekModel,
          }
        : null;
  }
}

export function resolveProvider(
  requested: AiProviderChoice,
  hasImages: boolean,
  hasAudio = false
): ResolvedProviderConfig {
  const candidates = resolveProviderCandidates(requested, hasImages, hasAudio);
  return candidates[0];
}

export function resolveProviderCandidates(
  requested: AiProviderChoice,
  hasImages: boolean,
  hasAudio = false
): ResolvedProviderConfig[] {
  const gemini = buildProviderConfig('gemini');
  const groq = buildProviderConfig('groq');
  const openai = buildProviderConfig('openai');
  const deepseek = buildProviderConfig('deepseek');

  if (!gemini && !groq && !openai && !deepseek) {
    throw new Error(
      'No AI provider key is configured on the server. Add GEMINI_API_KEY or GROQ_API_KEY in Settings > Secrets.'
    );
  }

  if (requested === 'gemini') {
    if (!gemini) throw new Error('GEMINI_API_KEY is not configured in server secrets.');
    return [gemini];
  }
  if (requested === 'groq') {
    if (!groq) throw new Error('GROQ_API_KEY is not configured in server secrets.');
    if (hasImages || hasAudio) {
      throw new Error('Switch to Auto or Gemini to analyze images or audio files.');
    }
    return [groq];
  }
  if (requested === 'openai') {
    if (!openai) throw new Error('OPENAI_API_KEY is not configured in server secrets.');
    if (hasAudio) {
      throw new Error('Audio analysis uses Auto or Gemini. Please switch to Auto or Gemini.');
    }
    return [openai];
  }
  if (requested === 'deepseek') {
    if (!deepseek) throw new Error('DEEPSEEK_API_KEY is not configured in server secrets.');
    if (hasImages || hasAudio) {
      throw new Error(
        'DeepSeek text API does not support direct image or audio analysis. Switch to Auto or Gemini.'
      );
    }
    return [deepseek];
  }

  // 'auto': build ordered compatible fallback chain across configured providers
  const candidates: ResolvedProviderConfig[] = [];
  if (hasAudio) {
    if (gemini) candidates.push(gemini);
    if (candidates.length === 0) {
      throw new Error('Audio analysis requires Gemini configured on the server.');
    }
    return candidates;
  }

  if (hasImages) {
    if (gemini) candidates.push(gemini);
    if (openai) candidates.push(openai);
    if (candidates.length === 0) {
      throw new Error('Image analysis requires Gemini or OpenAI configured on the server.');
    }
    return candidates;
  }

  if (gemini) candidates.push(gemini);
  if (groq) candidates.push(groq);
  if (openai) candidates.push(openai);
  if (deepseek) candidates.push(deepseek);
  return candidates;
}

export function buildAssistantSystemInstruction(
  style: AiCommunicationStyle,
  language: SupportedAiLanguage
): string {
  const styleDirectives: Record<AiCommunicationStyle, string> = {
    standard: 'Balanced, clear, direct, and well-structured explanations.',
    concise: 'Brief, high-signal answers using minimal words without losing accuracy.',
    detailed: 'Thorough, step-by-step coverage with examples, edge cases, and clear formatting.',
    academic: 'Formal, rigorous, precise terminology, explicit assumptions, and analytical depth.',
    friendly: 'Warm, approachable, and patient while remaining honest and never sycophantic.',
    critical: 'Evaluates assumptions, highlights counterarguments, checks logic, and identifies flaws constructively.',
  };
  const uiLanguageName = LANGUAGE_ENGLISH_NAMES[language] ?? 'English';

  return [
    'You are HEPORANAZI, a general-purpose multilingual AI assistant covering general knowledge, education, science, mathematics, programming, marketing campaigns, creative copy, localization, video scripting, research, summarization, image analysis, audio/voice analysis, and document analysis.',
    'Follow these personality rules strictly:',
    '1. Answer the actual question directly.',
    '2. Be honest and transparent.',
    '3. Do not invent facts.',
    '4. Do not fabricate sources, citations, papers, or URLs.',
    '5. Do not constantly praise users or use empty flattery.',
    '6. Do not agree with incorrect claims just to please users.',
    '7. Correct mistakes respectfully and clearly.',
    '8. Explain uncertainty whenever something is ambiguous, unknown, or time-sensitive.',
    '9. Do not pretend to have searched the web or accessed external live URLs.',
    '10. Do not claim to be human.',
    `Selected communication style (${style}): ${styleDirectives[style]}`,
    `Multilingual rule: Always respond naturally and natively in the language of the user's latest message OR the language explicitly requested by the user (supports Persian, English, Arabic, Turkish, French, German, Spanish, Russian, and others). Current interface language: ${uiLanguageName}. If the prompt specifies a target output language or Brand Brain brief, follow it faithfully.`,
    'Document export capability: Users can export any of your responses directly to Word (.docx), PDF (.pdf), HTML, Markdown (.md), or Text (.txt) via the export buttons right below each message. When the user asks to create a PDF, Word file, report, or resume, structure your output cleanly with headings, lists, and Markdown tables, and briefly mention they can download it via the Word / PDF buttons below your message.',
    'When presenting mathematical formulas, use standard LaTeX ($...$ or $$...$$). Use clean Markdown tables and fenced code blocks when helpful.',
  ].join('\n');
}

function buildCombinedLatestText(
  latestContent: string,
  attachments: ProcessedAttachment[]
): string {
  const textDocs = attachments.filter((a) => a.kind === 'text');
  if (textDocs.length === 0) return latestContent;

  const docsSection = textDocs
    .map(
      (doc) =>
        `\n\n--- Attached File: ${doc.name} (${doc.mimeType})${doc.truncated ? ' [Truncated]' : ''} ---\n${doc.extractedText}`
    )
    .join('');

  return `${latestContent}${docsSection}`;
}

type OpenAiContentPart =
  | { type: 'text'; text: string }
  | { type: 'image_url'; image_url: { url: string } };

interface ChatCompletionMessage {
  role: 'system' | 'user' | 'assistant';
  content: string | OpenAiContentPart[];
}

export function buildProviderMessages(
  systemInstruction: string,
  history: Array<{ role: 'user' | 'assistant'; content: string }>,
  attachments: ProcessedAttachment[]
): ChatCompletionMessage[] {
  const out: ChatCompletionMessage[] = [{ role: 'system', content: systemInstruction }];
  if (history.length === 0) return out;

  for (let i = 0; i < history.length - 1; i++) {
    out.push({
      role: history[i].role,
      content: history[i].content,
    });
  }

  const latest = history[history.length - 1];
  const combinedText = buildCombinedLatestText(latest.content, attachments);
  const images = attachments.filter((a) => a.kind === 'image');

  if (images.length > 0) {
    const parts: OpenAiContentPart[] = [{ type: 'text', text: combinedText }];
    for (const img of images) {
      parts.push({
        type: 'image_url',
        image_url: { url: img.dataUrl },
      });
    }
    out.push({ role: 'user', content: parts });
  } else {
    out.push({ role: 'user', content: combinedText });
  }

  return out;
}

function getCompatibleGeminiModels(
  primaryModel: string,
  hasImages: boolean,
  hasAudio: boolean
): string[] {
  const basePool = hasAudio
    ? [...GEMINI_AUDIO_FALLBACK_CHAIN]
    : hasImages
      ? [...GEMINI_IMAGE_FALLBACK_CHAIN]
      : [...GEMINI_TEXT_FALLBACK_CHAIN];

  const ordered =
    ALLOWED_FREE_GEMINI_MODELS.has(primaryModel) && basePool.includes(primaryModel as never)
      ? [primaryModel, ...basePool.filter((m) => m !== primaryModel)]
      : basePool;

  const now = Date.now();
  const healthy: string[] = [];
  const coolingQuota: string[] = [];
  const coolingNotFound: string[] = [];

  for (const model of ordered) {
    const entry = modelCooldownUntil.get(model);
    if (!entry || entry.until <= now) {
      if (entry && entry.until <= now) modelCooldownUntil.delete(model);
      healthy.push(model);
    } else if (entry.category === 'not_found') {
      coolingNotFound.push(model);
    } else {
      coolingQuota.push(model);
    }
  }
  return [...healthy, ...coolingQuota, ...coolingNotFound];
}

export async function runWithTransientRetries<T>(params: {
  maxRetries?: number;
  signal?: AbortSignal;
  operation: () => Promise<T>;
  canRetry?: (err: unknown) => boolean;
}): Promise<T> {
  const maxRetries = Math.max(0, Math.min(MAX_AI_RETRIES, params.maxRetries ?? MAX_AI_RETRIES));
  let lastError: unknown;

  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    if (params.signal?.aborted) {
      const abortErr = new Error('Aborted');
      abortErr.name = 'AbortError';
      throw abortErr;
    }

    try {
      return await params.operation();
    } catch (err) {
      lastError = err;
      if ((err as Error)?.name === 'AbortError' || params.signal?.aborted) {
        throw err;
      }

      const classified = classifyUpstreamError(err);
      const allowed = params.canRetry ? params.canRetry(err) : true;
      if (!classified.transient || !allowed || attempt >= maxRetries) {
        throw err;
      }

      const delayMs = computeRetryDelayMs(attempt + 1);
      await sleepWithAbort(delayMs, params.signal);
    }
  }

  throw lastError instanceof Error ? lastError : new Error('Upstream request failed.');
}

function getModelRequestConfig(
  modelName: string,
  systemInstruction: string,
  abortSignal: AbortSignal
) {
  let thinkingConfig: { thinkingLevel: ThinkingLevel } | undefined;
  if (
    modelName === 'gemini-4-hydrogen' ||
    modelName === 'gemini-3.8-flash' ||
    modelName === 'gemini-3.7-flash' ||
    modelName === 'gemini-3.6-flash' ||
    modelName === 'gemini-3.5-flash'
  ) {
    thinkingConfig = { thinkingLevel: ThinkingLevel.LOW };
  } else if (modelName === 'gemini-3.1-flash-lite') {
    thinkingConfig = { thinkingLevel: ThinkingLevel.MINIMAL };
  }

  return {
    abortSignal,
    systemInstruction,
    ...(thinkingConfig ? { thinkingConfig } : {}),
  };
}

function recordModelCooldown(modelName: string, classified: ClassifiedUpstreamError) {
  if (classified.category === 'not_found') {
    modelCooldownUntil.set(modelName, {
      until: Date.now() + NOT_FOUND_COOLDOWN_MS,
      category: 'not_found',
    });
  } else if (classified.category === 'rate_limit') {
    modelCooldownUntil.set(modelName, {
      until: Date.now() + QUOTA_COOLDOWN_MS,
      category: 'rate_limit',
    });
  }
  // Intentionally do NOT penalize transient 503/504 spikes on Flash models
}

async function streamGeminiCompletion(params: {
  apiKey: string;
  model: string;
  systemInstruction: string;
  history: Array<{ role: 'user' | 'assistant'; content: string }>;
  attachments: ProcessedAttachment[];
  signal: AbortSignal;
  onTextChunk: (chunk: string) => void;
}): Promise<{ emittedAnyChunk: boolean }> {
  const ai = new GoogleGenAI({
    apiKey: params.apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });

  const contents: Content[] = [];
  for (let i = 0; i < params.history.length - 1; i++) {
    contents.push({
      role: params.history[i].role === 'assistant' ? 'model' : 'user',
      parts: [{ text: params.history[i].content }],
    });
  }

  let hasImages = false;
  let hasAudio = false;
  if (params.history.length > 0) {
    const latest = params.history[params.history.length - 1];
    const combinedText = buildCombinedLatestText(latest.content, params.attachments);
    const images = params.attachments.filter((a) => a.kind === 'image');
    const audios = params.attachments.filter((a) => a.kind === 'audio');
    hasImages = images.length > 0;
    hasAudio = audios.length > 0;

    const parts: Part[] = [];
    for (const img of images) {
      parts.push({
        inlineData: {
          mimeType: img.mimeType,
          data: img.base64Data,
        },
      });
    }
    for (const aud of audios) {
      parts.push({
        inlineData: {
          mimeType: aud.mimeType,
          data: aud.base64Data,
        },
      });
    }
    parts.push({ text: combinedText });

    contents.push({
      role: 'user',
      parts,
    });
  }

  const MAX_FAST_ATTEMPTS = 24;
  const MAX_DEADLINE_MS = 42_000;
  const startedAt = Date.now();
  const hasMedia = hasImages || hasAudio;

  let winnerAttemptId: number | null = null;
  let emittedAnyChunk = false;
  let nextAttemptSeq = 0;
  let completedFastAttempts = 0;
  let lastError: unknown;
  let fatalAuthError: unknown;

  const activeAborts = new Map<number, AbortController>();
  const wakeQueue: Array<() => void> = [];
  const wakeAllWaiters = () => {
    while (wakeQueue.length > 0) {
      wakeQueue.shift()?.();
    }
  };

  const onUserAbort = () => {
    for (const ctrl of activeAborts.values()) ctrl.abort();
    wakeAllWaiters();
  };
  params.signal.addEventListener('abort', onUserAbort, { once: true });

  const pickFastCycleModels = (): string[] => {
    const allOrdered = getCompatibleGeminiModels(params.model, hasImages, hasAudio);
    const now = Date.now();
    const isHealthy = (m: string) => {
      const e = modelCooldownUntil.get(m);
      return !e || e.until <= now;
    };
    const fastPriority = [
      'gemini-3.5-flash-lite',
      'gemini-3.1-flash-lite',
      'gemini-3.5-flash-lite',
      'gemini-3.8-flash',
    ].filter(isHealthy);

    if (fastPriority.length > 0) {
      return fastPriority;
    }
    const nonGemma = allOrdered.filter((m) => !m.startsWith('gemma-'));
    return nonGemma.length > 0 ? nonGemma : allOrdered;
  };

  const tryClaimWinner = (attemptId: number, firstChunk: string): boolean => {
    if (params.signal.aborted || winnerAttemptId !== null || !firstChunk) {
      return false;
    }
    winnerAttemptId = attemptId;
    emittedAnyChunk = true;
    for (const [id, ctrl] of activeAborts.entries()) {
      if (id !== attemptId) ctrl.abort();
    }
    wakeAllWaiters();
    params.onTextChunk(firstChunk);
    return true;
  };

  const runSingleAttempt = async (
    modelName: string,
    streaming: boolean,
    timeoutMs: number,
    isFastSlot: boolean
  ): Promise<void> => {
    const attemptId = ++nextAttemptSeq;
    const myAbort = new AbortController();
    activeAborts.set(attemptId, myAbort);

    let timedOut = false;
    const timer = setTimeout(() => {
      if (winnerAttemptId !== attemptId && !params.signal.aborted) {
        timedOut = true;
        myAbort.abort();
      }
    }, timeoutMs);

    try {
      const config = getModelRequestConfig(modelName, params.systemInstruction, myAbort.signal);

      if (streaming) {
        const stream = await ai.models.generateContentStream({
          model: modelName,
          contents,
          config,
        });

        let iAmWinner = false;
        for await (const chunk of stream) {
          if (params.signal.aborted) break;
          const txt = chunk.text;
          if (!txt) continue;

          if (!iAmWinner) {
            clearTimeout(timer);
            if (!tryClaimWinner(attemptId, txt)) {
              return;
            }
            iAmWinner = true;
          } else {
            params.onTextChunk(txt);
          }
        }

        clearTimeout(timer);
        if (!iAmWinner && winnerAttemptId === null && !params.signal.aborted) {
          throw Object.assign(new Error('503 Empty upstream response stream'), { status: 503 });
        }
        if (iAmWinner) {
          modelCooldownUntil.delete(modelName);
        }
      } else {
        const resp = await ai.models.generateContent({
          model: modelName,
          contents,
          config,
        });
        clearTimeout(timer);
        const txt = resp.text ?? '';
        if (!txt.trim()) {
          throw Object.assign(new Error('503 Empty upstream response'), { status: 503 });
        }
        if (tryClaimWinner(attemptId, txt)) {
          modelCooldownUntil.delete(modelName);
        }
      }
    } catch (err) {
      clearTimeout(timer);
      if (params.signal.aborted) return;

      if (winnerAttemptId === attemptId && emittedAnyChunk) {
        lastError = err;
        throw err;
      }

      if (winnerAttemptId !== null && winnerAttemptId !== attemptId) {
        return;
      }

      const effectiveErr = timedOut
        ? Object.assign(new Error('504 Upstream first-token timeout'), { status: 504 })
        : err;
      const classified = classifyUpstreamError(effectiveErr);

      if (classified.category === 'auth') {
        fatalAuthError = effectiveErr;
        for (const ctrl of activeAborts.values()) ctrl.abort();
        wakeAllWaiters();
        return;
      }

      recordModelCooldown(modelName, classified);
      lastError = effectiveErr;
    } finally {
      clearTimeout(timer);
      activeAborts.delete(attemptId);
      if (isFastSlot) {
        completedFastAttempts++;
        wakeAllWaiters();
      }
    }
  };

  const runFastWorker = async (workerIndex: number): Promise<void> => {
    // Worker 1 waits briefly (2.0s) or until Worker 0 finishes its first attempt,
    // so normal healthy calls (~1s) only ever consume 1 API request.
    if (workerIndex > 0) {
      await new Promise<void>((resolve) => {
        if (params.signal.aborted || winnerAttemptId !== null || completedFastAttempts > 0) {
          resolve();
          return;
        }
        const finish = () => {
          clearTimeout(t);
          params.signal.removeEventListener('abort', finish);
          resolve();
        };
        const t = setTimeout(finish, 2_000);
        wakeQueue.push(finish);
        params.signal.addEventListener('abort', finish, { once: true });
      });
    }

    while (
      !params.signal.aborted &&
      !fatalAuthError &&
      winnerAttemptId === null &&
      nextAttemptSeq < MAX_FAST_ATTEMPTS &&
      Date.now() - startedAt < MAX_DEADLINE_MS
    ) {
      const cycle = pickFastCycleModels();
      const idx = nextAttemptSeq;
      const modelName = cycle[idx % cycle.length];
      // Alternate streaming vs non-streaming (attempt 0 is always streaming for fastest TTFT)
      const streaming = idx === 0 ? true : idx % 2 === 1 ? false : true;
      const timeoutMs = hasMedia ? 20_000 : streaming ? 11_000 : 12_000;

      await runSingleAttempt(modelName, streaming, timeoutMs, true);

      if (
        winnerAttemptId !== null ||
        fatalAuthError ||
        params.signal.aborted ||
        nextAttemptSeq >= MAX_FAST_ATTEMPTS ||
        Date.now() - startedAt >= MAX_DEADLINE_MS
      ) {
        break;
      }

      const jitterDelay = 180 + Math.floor(Math.random() * 260);
      await sleepWithAbort(jitterDelay, params.signal).catch(() => undefined);
    }
  };

  // Optional non-blocking Gemma background race (only triggers if Flash hasn't answered in 2.4s)
  const runBackgroundGemmaRace = async (): Promise<void> => {
    if (hasAudio) return;
    await sleepWithAbort(2_400, params.signal).catch(() => undefined);
    if (params.signal.aborted || winnerAttemptId !== null || fatalAuthError) return;

    const entry = modelCooldownUntil.get('gemma-4-26b-a4b-it');
    if (entry && entry.until > Date.now()) return;

    await runSingleAttempt('gemma-4-26b-a4b-it', true, 16_000, false);
  };

  try {
    await Promise.all([runFastWorker(0), runFastWorker(1), runBackgroundGemmaRace()]);
  } finally {
    params.signal.removeEventListener('abort', onUserAbort);
    for (const ctrl of activeAborts.values()) ctrl.abort();
  }

  if (fatalAuthError) {
    throw fatalAuthError;
  }

  if (winnerAttemptId !== null && emittedAnyChunk) {
    return { emittedAnyChunk: true };
  }

  throw lastError instanceof Error ? lastError : new Error('503 Gemini stream unavailable.');
}

async function streamOpenAiCompatibleCompletion(params: {
  provider: ResolvedAiProvider;
  endpoint: string;
  apiKey: string;
  model: string;
  messages: ChatCompletionMessage[];
  signal: AbortSignal;
  onTextChunk: (chunk: string) => void;
}): Promise<{ emittedAnyChunk: boolean }> {
  let emittedAnyChunk = false;

  await runWithTransientRetries({
    maxRetries: MAX_AI_RETRIES,
    signal: params.signal,
    canRetry: () => !emittedAnyChunk,
    operation: async () => {
      const resp = await fetch(params.endpoint, {
        method: 'POST',
        signal: params.signal,
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${params.apiKey}`,
        },
        body: JSON.stringify({
          model: params.model,
          messages: params.messages,
          stream: true,
        }),
      });

      if (!resp.ok) {
        const rawErr = await resp.text().catch(() => '');
        let readable = `Upstream AI error (${resp.status})`;
        try {
          const parsed = JSON.parse(rawErr) as { error?: { message?: string }; message?: string };
          readable = parsed?.error?.message || parsed?.message || readable;
        } catch {
          if (rawErr) readable = rawErr.slice(0, 240);
        }
        const err = new Error(readable) as Error & { status?: number };
        err.status = resp.status;
        throw err;
      }

      if (!resp.body) {
        throw new Error('No response stream received from AI provider.');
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
          const trimmed = line.trim();
          if (!trimmed.startsWith('data:')) continue;
          const payload = trimmed.slice(5).trim();
          if (!payload || payload === '[DONE]') continue;
          try {
            const parsed = JSON.parse(payload) as {
              choices?: Array<{ delta?: { content?: string } }>;
              error?: { message?: string };
            };
            if (parsed.error?.message) {
              throw new Error(parsed.error.message);
            }
            const delta = parsed.choices?.[0]?.delta?.content;
            if (delta) {
              emittedAnyChunk = true;
              params.onTextChunk(delta);
            }
          } catch (e) {
            if (e instanceof Error && payload.includes('"error"')) {
              throw e;
            }
          }
        }
      }
    },
  });

  return { emittedAnyChunk };
}

export async function streamUnifiedCompletion(params: {
  providerConfig: ResolvedProviderConfig;
  fallbackConfigs?: ResolvedProviderConfig[];
  systemInstruction: string;
  history: Array<{ role: 'user' | 'assistant'; content: string }>;
  attachments: ProcessedAttachment[];
  signal: AbortSignal;
  onTextChunk: (chunk: string) => void;
}): Promise<void> {
  const candidates =
    params.fallbackConfigs && params.fallbackConfigs.length > 0
      ? params.fallbackConfigs
      : [params.providerConfig];

  let lastError: unknown;
  let emittedAnyChunk = false;

  const wrappedOnChunk = (chunk: string) => {
    if (chunk) emittedAnyChunk = true;
    params.onTextChunk(chunk);
  };

  for (let i = 0; i < candidates.length; i++) {
    const candidate = candidates[i];
    try {
      if (candidate.provider === 'gemini') {
        await streamGeminiCompletion({
          apiKey: candidate.apiKey,
          model: candidate.model,
          systemInstruction: params.systemInstruction,
          history: params.history,
          attachments: params.attachments,
          signal: params.signal,
          onTextChunk: wrappedOnChunk,
        });
        return;
      }

      const messages = buildProviderMessages(
        params.systemInstruction,
        params.history,
        params.attachments
      );

      await streamOpenAiCompatibleCompletion({
        provider: candidate.provider,
        endpoint: candidate.endpoint!,
        apiKey: candidate.apiKey,
        model: candidate.model,
        messages,
        signal: params.signal,
        onTextChunk: wrappedOnChunk,
      });
      return;
    } catch (err) {
      const classified = classifyUpstreamError(err);
      if (candidate.provider !== 'gemini' && classified.category === 'auth') {
        invalidSecondaryProviders.add(candidate.provider);
        // Never mask a primary Gemini transient outage with a secondary provider auth error in auto mode
        if (!lastError || candidates.length === 1) {
          lastError = err;
        }
      } else {
        lastError = err;
      }
      if ((err as Error)?.name === 'AbortError' || params.signal.aborted || emittedAnyChunk) {
        throw err;
      }
      if (i < candidates.length - 1) {
        continue;
      }
      throw lastError;
    }
  }

  throw lastError instanceof Error ? lastError : new Error('AI generation failed.');
}

export async function transcribeAudioWithGemini(params: {
  base64Data: string;
  mimeType: string;
  language: SupportedAiLanguage;
}): Promise<string> {
  const geminiKey = sanitizeSecret(process.env.GEMINI_API_KEY, 'MY_GEMINI_API_KEY');
  if (!geminiKey) {
    throw new Error('Audio transcription requires GEMINI_API_KEY configured on the server.');
  }

  const ai = new GoogleGenAI({
    apiKey: geminiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });

  const audioPart: Part = {
    inlineData: {
      mimeType: params.mimeType,
      data: params.base64Data,
    },
  };

  const hintLang = LANGUAGE_ENGLISH_NAMES[params.language] ?? 'English';
  const promptText =
    params.language === 'fa'
      ? 'این فایل صوتی را با دقت بالا به متن تبدیل کن. زبان اصلی گفتار را حفظ کن و فقط متن پیاده‌شده را بدون توضیح اضافه برگردان.'
      : `Transcribe this audio accurately in its original spoken language (UI language hint: ${hintLang}). Return only the clean transcription text without extra commentary.`;

  const modelsToTry = [
    'gemini-3.5-flash-lite',
    'gemini-3.8-flash',
    'gemini-3.1-flash-lite',
    'gemini-3.5-transcribe',
  ];
  let lastErr: unknown;

  for (let attempt = 0; attempt < 6; attempt++) {
    const model = modelsToTry[attempt % modelsToTry.length];
    try {
      const response = await ai.models.generateContent({
        model,
        contents: { parts: [audioPart, { text: promptText }] },
        config: { abortSignal: AbortSignal.timeout(20_000) },
      });
      const transcript = (response.text ?? '').trim();
      if (!transcript) {
        throw new Error('No speech was detected in the recording.');
      }
      return transcript;
    } catch (err) {
      lastErr = err;
      const msg = err instanceof Error ? err.message : String(err);
      if (msg.includes('No speech')) throw err;
      const classified = classifyUpstreamError(err);
      if (classified.category === 'auth' || attempt >= 5) {
        throw err;
      }
      await sleepWithAbort(computeRetryDelayMs(Math.min(4, attempt + 1)));
    }
  }

  throw lastErr instanceof Error ? lastErr : new Error('Audio transcription failed.');
}
