import 'dotenv/config';
import express from 'express';
import rateLimit from 'express-rate-limit';
import path from 'node:path';
import { z } from 'zod';
import {
  buildAssistantSystemInstruction,
  extractReadableGeminiError,
  FALLBACK_MODEL,
  getGeminiClient,
  getGeminiModelName,
} from './server/ai.ts';
import {
  requireAdminAuth,
  requireFirebaseAuth,
  requireVerifiedEmail,
  type AuthenticatedRequest,
} from './server/auth.ts';

const app = express();
const PORT = Number(process.env.PORT || 3000);

app.set('trust proxy', 1);
app.use(express.json({ limit: '1mb' }));

// Security headers compatible with AI Studio iframe and Firebase Google Auth popups
app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  next();
});

const apiLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 90,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many requests. Please slow down and try again shortly.' },
});

const aiLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 24,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'AI rate limit reached. Please wait a minute before sending another request.' },
});

app.use('/api/', apiLimiter);

// Privacy-preserving operational metrics (never logs conversation content or PII)
interface ServerErrorEntry {
  id: string;
  scope: string;
  message: string;
  at: string;
}

const serverStats = {
  startedAt: new Date().toISOString(),
  totalChatRequests: 0,
  recentErrors: [] as ServerErrorEntry[],
};

function recordServerError(scope: string, message: string) {
  serverStats.recentErrors.unshift({
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    scope,
    message: message.slice(0, 240),
    at: new Date().toISOString(),
  });
  if (serverStats.recentErrors.length > 40) {
    serverStats.recentErrors.length = 40;
  }
}

// =====================================================
// HEALTH ROUTE
// =====================================================
app.get('/api/health', (_req, res) => {
  res.json({
    ok: true,
    service: 'HEPORANAZI',
    aiConfigured: Boolean(process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY !== 'MY_GEMINI_API_KEY'),
  });
});

// =====================================================
// AUTHENTICATED AI ASSISTANT ROUTES
// =====================================================
const ChatStreamSchema = z.object({
  messages: z
    .array(
      z.object({
        role: z.enum(['user', 'assistant']),
        content: z.string().min(1).max(20000),
      })
    )
    .min(1)
    .max(24),
  style: z
    .enum(['standard', 'concise', 'detailed', 'academic', 'friendly', 'critical'])
    .default('standard'),
  language: z.enum(['en', 'fa']).default('en'),
});

app.post(
  '/api/chat/stream',
  aiLimiter,
  requireFirebaseAuth,
  requireVerifiedEmail,
  async (req: AuthenticatedRequest, res) => {
    const parsed = ChatStreamSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid chat request payload.' });
      return;
    }

    let ai;
    try {
      ai = getGeminiClient();
    } catch (err) {
      res.status(503).json({
        error: err instanceof Error ? err.message : 'AI provider not configured.',
      });
      return;
    }

    serverStats.totalChatRequests++;

    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');

    const abortController = new AbortController();
    req.on('close', () => abortController.abort());

    try {
      const contents = parsed.data.messages.map((m) => ({
        role: m.role === 'assistant' ? 'model' : 'user',
        parts: [{ text: m.content }],
      }));

      const systemInstruction = buildAssistantSystemInstruction(
        parsed.data.style,
        parsed.data.language
      );

      const primaryModel = getGeminiModelName();
      const modelsToTry =
        primaryModel === FALLBACK_MODEL
          ? [primaryModel]
          : [primaryModel, FALLBACK_MODEL];

      let streamed = false;
      let lastErr: unknown;

      for (const modelName of modelsToTry) {
        try {
          const stream = await ai.models.generateContentStream({
            model: modelName,
            contents,
            config: { systemInstruction },
          });

          for await (const chunk of stream) {
            if (abortController.signal.aborted) break;
            if (chunk.text) {
              res.write(`data: ${JSON.stringify({ text: chunk.text })}\n\n`);
            }
          }
          streamed = true;
          break;
        } catch (err) {
          lastErr = err;
          const msg = err instanceof Error ? err.message : String(err);
          const isTransient = msg.includes('503') || msg.includes('UNAVAILABLE') || msg.includes('high demand');
          if (!isTransient || abortController.signal.aborted) {
            throw err;
          }
        }
      }

      if (!streamed && lastErr) {
        throw lastErr;
      }

      if (!abortController.signal.aborted) {
        res.write('data: [DONE]\n\n');
      }
      res.end();
    } catch (err) {
      const msg = extractReadableGeminiError(err);
      recordServerError('ai:chat', msg);
      if (!res.headersSent) {
        res.status(500).json({ error: msg });
        return;
      }
      res.write(`data: ${JSON.stringify({ error: msg })}\n\n`);
      res.end();
    }
  }
);

// =====================================================
// ADMIN ROUTES (Never expose private user conversations)
// =====================================================
app.get(
  '/api/admin/overview',
  requireFirebaseAuth,
  requireAdminAuth,
  (_req, res) => {
    res.json({
      system: {
        status: 'operational',
        startedAt: serverStats.startedAt,
        uptimeSeconds: Math.floor(process.uptime()),
        aiModel: getGeminiModelName(),
        aiConfigured: Boolean(process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY !== 'MY_GEMINI_API_KEY'),
      },
      usage: {
        totalChatRequests: serverStats.totalChatRequests,
      },
      recentErrors: serverStats.recentErrors,
    });
  }
);

// =====================================================
// VITE DEV MIDDLEWARE OR PRODUCTION STATIC HOSTING
// =====================================================
async function startServer() {
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`HEPORANAZI server running on http://0.0.0.0:${PORT}`);
  });
}

void startServer();
