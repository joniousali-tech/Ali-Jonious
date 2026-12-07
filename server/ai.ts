import { GoogleGenAI } from '@google/genai';

export type AiCommunicationStyle =
  | 'standard'
  | 'concise'
  | 'detailed'
  | 'academic'
  | 'friendly'
  | 'critical';

const DEFAULT_MODEL = 'gemini-4-hydrogen';
export const FALLBACK_MODEL = 'gemini-3.1-flash-lite';

function sanitizeEnvValue(raw?: string): string {
  if (!raw) return '';
  return raw.trim().replace(/^['"]+|['"]+$/g, '').trim();
}

export function getGeminiClient(): GoogleGenAI {
  const apiKey = sanitizeEnvValue(process.env.GEMINI_API_KEY);
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    throw new Error('GEMINI_API_KEY is not configured in server secrets.');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

const VALID_TEXT_MODELS = new Set([
  'gemini-4-hydrogen',
  'gemini-3.1-flash-lite',
  'gemini-4-neon',
  'gemini-4-carbon',
  'gemini-4-argon',
]);

export function getGeminiModelName(): string {
  const cleaned = sanitizeEnvValue(process.env.GEMINI_MODEL).replace(/^models\//i, '');
  if (!cleaned || !VALID_TEXT_MODELS.has(cleaned)) {
    return DEFAULT_MODEL;
  }
  return cleaned;
}

export function extractReadableGeminiError(err: unknown): string {
  const raw = err instanceof Error ? err.message : String(err);
  try {
    const outer = JSON.parse(raw) as {
      error?: { message?: string; code?: number };
      message?: string;
    };
    const innerText = outer?.error?.message || outer?.message;
    if (innerText) {
      try {
        const inner = JSON.parse(innerText) as { error?: { message?: string } };
        if (inner?.error?.message) return inner.error.message;
      } catch {
        return innerText;
      }
    }
  } catch {
    // Keep raw message if not JSON
  }
  return raw || 'AI generation failed.';
}

export function buildAssistantSystemInstruction(
  style: AiCommunicationStyle,
  language: 'en' | 'fa'
): string {
  const styleDirectives: Record<AiCommunicationStyle, string> = {
    standard: 'Balanced, clear, direct, and well-structured explanations.',
    concise: 'Brief, high-signal answers using minimal words without losing accuracy.',
    detailed: 'Thorough, step-by-step coverage with examples, edge cases, and clear formatting.',
    academic: 'Formal, rigorous, precise terminology, explicit assumptions, and analytical depth.',
    friendly: 'Warm, approachable, and patient while remaining honest and never sycophantic.',
    critical: 'Evaluates assumptions, highlights counterarguments, checks logic, and identifies flaws constructively.',
  };

  return [
    'You are HEPORANAZI, a general-purpose AI assistant covering general knowledge, education, science, mathematics, programming, technology, writing, translation, research, summarization, and everyday questions.',
    'Follow these personality rules strictly:',
    '1. Answer the actual question directly.',
    '2. Be honest and transparent.',
    '3. Do not invent facts.',
    '4. Do not fabricate sources, citations, papers, or URLs.',
    '5. Do not constantly praise users or use empty flattery.',
    '6. Do not agree with incorrect claims just to please users.',
    '7. Correct mistakes respectfully and clearly.',
    '8. Explain uncertainty whenever something is ambiguous, unknown, or time-sensitive.',
    '9. Do not pretend to have searched the web or accessed external live pages unless explicit article context was provided in the prompt.',
    '10. Do not claim to be human.',
    `Selected communication style (${style}): ${styleDirectives[style]}`,
    `Language rule: Always respond in the language of the user's latest message (e.g., Persian if the latest message is written in Persian, English if written in English), unless the user explicitly requests a translation or another language. Default UI language: ${language === 'fa' ? 'Persian' : 'English'}.`,
    'When presenting mathematical formulas, use standard LaTeX ($...$ or $$...$$). Use clean Markdown tables and fenced code blocks when helpful.',
  ].join('\n');
}
