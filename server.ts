import 'dotenv/config';
import express from 'express';
import rateLimit from 'express-rate-limit';
import path from 'node:path';
import { z } from 'zod';
import {
  buildAssistantSystemInstruction,
  getAiCapabilities,
  getAiCapabilitiesAsync,
  probeSecondaryProviderKeys,
  resolveProviderCandidates,
  sanitizeAiErrorMessage,
  streamUnifiedCompletion,
  transcribeAudioWithGemini,
} from './server/ai.ts';
import {
  requireAdminAuth,
  requireFirebaseAuth,
  requireVerifiedEmail,
  type AuthenticatedRequest,
} from './server/auth.ts';
import {
  normalizeAudioMimeType,
  processAttachments,
  type ProcessedAttachment,
} from './server/files.ts';
import {
  getFreeImageStatus,
  startFreeImageGeneration,
  startFreeImageRestyle,
} from './server/imageGen.ts';

const app = express();
const PORT = Number(process.env.PORT || 3000);

app.set('trust proxy', 1);

// Security headers compatible with AI Studio iframe and Firebase Google Auth popups
app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  next();
});

const apiLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 240,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many requests. Please slow down and try again shortly.' },
});

const aiLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 45,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many requests were sent in a short time. Please wait a moment and try again.' },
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
// HEALTH & AI CAPABILITY ROUTES
// =====================================================
app.get('/api/health', async (_req, res) => {
  const caps = await getAiCapabilitiesAsync();
  res.json({
    ok: true,
    service: 'HEPORANAZI',
    ...caps,
    imageGenerationFree: true,
    aiConfigured: caps.anyConfigured,
  });
});

app.get('/api/ai/capabilities', async (_req, res) => {
  const caps = await getAiCapabilitiesAsync();
  res.json({
    ...caps,
    imageGenerationFree: true,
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
  attachments: z
    .array(
      z.object({
        name: z.string().min(1).max(160),
        mimeType: z.string().min(1).max(120),
        base64Data: z.string().min(1).max(9_000_000),
      })
    )
    .max(4)
    .optional(),
  provider: z
    .enum(['auto', 'gemini', 'groq', 'openai', 'deepseek'])
    .default('auto'),
  style: z
    .enum(['standard', 'concise', 'detailed', 'academic', 'friendly', 'critical'])
    .default('standard'),
  language: z.enum(['en', 'fa', 'ar', 'tr', 'fr', 'de', 'es', 'ru']).default('en'),
});

app.post(
  '/api/chat/stream',
  express.json({ limit: '24mb' }),
  aiLimiter,
  requireFirebaseAuth,
  requireVerifiedEmail,
  async (req: AuthenticatedRequest, res) => {
    const parsed = ChatStreamSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid chat request or attachment payload.' });
      return;
    }

    let processedAttachments: ProcessedAttachment[] = [];
    try {
      if (parsed.data.attachments && parsed.data.attachments.length > 0) {
        processedAttachments = await processAttachments(parsed.data.attachments);
      }
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : 'Unable to process attached file.',
      });
      return;
    }

    const hasImages = processedAttachments.some((a) => a.kind === 'image');
    const hasAudio = processedAttachments.some((a) => a.kind === 'audio');

    await probeSecondaryProviderKeys().catch(() => undefined);

    let providerCandidates;
    try {
      providerCandidates = resolveProviderCandidates(parsed.data.provider, hasImages, hasAudio);
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : 'AI provider not configured.',
      });
      return;
    }
    const providerConfig = providerCandidates[0];

    serverStats.totalChatRequests++;

    const abortController = new AbortController();
    let heartbeatTimer: ReturnType<typeof setInterval> | null = null;
    const stopHeartbeat = () => {
      if (heartbeatTimer) {
        clearInterval(heartbeatTimer);
        heartbeatTimer = null;
      }
    };

    res.on('close', () => {
      stopHeartbeat();
      if (!res.writableEnded) {
        abortController.abort();
      }
    });

    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    res.flushHeaders?.();
    res.write(': connected\n\n');

    heartbeatTimer = setInterval(() => {
      if (!res.writableEnded && !abortController.signal.aborted) {
        res.write(': keepalive\n\n');
      }
    }, 2500);

    let emittedAny = false;

    try {
      const systemInstruction = buildAssistantSystemInstruction(
        parsed.data.style,
        parsed.data.language
      );

      await streamUnifiedCompletion({
        providerConfig,
        fallbackConfigs: providerCandidates,
        systemInstruction,
        history: parsed.data.messages,
        attachments: processedAttachments,
        signal: abortController.signal,
        onTextChunk: (text) => {
          if (!emittedAny) {
            emittedAny = true;
            stopHeartbeat();
          }
          res.write(`data: ${JSON.stringify({ text })}\n\n`);
        },
      });

      stopHeartbeat();
      if (!abortController.signal.aborted) {
        if (!emittedAny) {
          res.write(
            `data: ${JSON.stringify({ error: sanitizeAiErrorMessage(new Error('503'), parsed.data.language) })}\n\n`
          );
        } else {
          res.write('data: [DONE]\n\n');
        }
      }
      res.end();
    } catch (err) {
      stopHeartbeat();
      if ((err as Error).name === 'AbortError') {
        res.end();
        return;
      }
      const rawMsg = err instanceof Error ? err.message : 'AI generation failed.';
      recordServerError(`ai:${providerConfig.provider}`, rawMsg);
      const userSafeMsg = sanitizeAiErrorMessage(err, parsed.data.language);
      if (!res.headersSent) {
        res.status(503).json({ error: userSafeMsg });
        return;
      }
      res.write(`data: ${JSON.stringify({ error: userSafeMsg })}\n\n`);
      res.end();
    }
  }
);

const TranscribeSchema = z.object({
  audioBase64: z.string().min(16).max(9_000_000),
  mimeType: z.string().min(3).max(120).default('audio/webm'),
  language: z.enum(['en', 'fa', 'ar', 'tr', 'fr', 'de', 'es', 'ru']).default('fa'),
});

app.post(
  '/api/audio/transcribe',
  express.json({ limit: '10mb' }),
  aiLimiter,
  requireFirebaseAuth,
  requireVerifiedEmail,
  async (req: AuthenticatedRequest, res) => {
    const parsed = TranscribeSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid audio payload.' });
      return;
    }

    const cleanBase64 = parsed.data.audioBase64.replace(/^data:[^;]+;base64,/, '').trim();
    const buf = Buffer.from(cleanBase64, 'base64');
    if (buf.length === 0 || buf.length > 6 * 1024 * 1024) {
      res.status(400).json({ error: 'Audio recording exceeds the 6 MB limit or is empty.' });
      return;
    }

    const normalizedMime = normalizeAudioMimeType(parsed.data.mimeType);
    if (!normalizedMime) {
      res.status(400).json({ error: 'Unsupported audio format.' });
      return;
    }

    try {
      const text = await transcribeAudioWithGemini({
        base64Data: buf.toString('base64'),
        mimeType: normalizedMime,
        language: parsed.data.language,
      });
      res.json({ text });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to transcribe audio.';
      recordServerError('audio:transcribe', msg);
      res.status(502).json({ error: sanitizeAiErrorMessage(err, parsed.data.language) });
    }
  }
);

// =====================================================
// FREE IMAGE GENERATION ROUTES (AI HORDE SERVER PROXY)
// =====================================================
const ImageStartSchema = z.object({
  prompt: z.string().trim().min(3).max(800),
  aspectRatio: z.enum(['1:1', '16:9', '9:16', '4:3', '3:4']).default('1:1'),
  stylePreset: z
    .enum(['realistic', 'digital_art', 'minimal', 'cinematic', 'illustration'])
    .default('realistic'),
});

app.post(
  '/api/image/start',
  express.json({ limit: '64kb' }),
  aiLimiter,
  requireFirebaseAuth,
  requireVerifiedEmail,
  async (req: AuthenticatedRequest, res) => {
    const parsed = ImageStartSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Please provide an image prompt (3 to 800 characters).' });
      return;
    }

    try {
      const started = await startFreeImageGeneration(parsed.data);
      res.json(started);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to start image generation.';
      recordServerError('image:start', msg);
      res.status(502).json({ error: msg });
    }
  }
);

app.get(
  '/api/image/status/:jobId',
  requireFirebaseAuth,
  requireVerifiedEmail,
  async (req: AuthenticatedRequest, res) => {
    const jobId = String(req.params.jobId || '');
    if (!/^[a-fA-F0-9-]{8,64}$/.test(jobId)) {
      res.status(400).json({ error: 'Invalid image job ID.' });
      return;
    }

    try {
      const status = await getFreeImageStatus(jobId);
      res.json(status);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to check image status.';
      recordServerError('image:status', msg);
      res.status(502).json({ error: msg });
    }
  }
);

const ImageRestyleSchema = z.object({
  prompt: z.string().trim().min(3).max(800),
  sourceImageBase64: z.string().min(64).max(6_000_000),
  width: z.number().int().min(128).max(1024).default(512),
  height: z.number().int().min(128).max(1024).default(512),
  denoisingStrength: z.number().min(0.2).max(0.85).default(0.55),
  stylePreset: z
    .enum(['realistic', 'digital_art', 'minimal', 'cinematic', 'illustration'])
    .default('realistic'),
});

app.post(
  '/api/image/restyle',
  express.json({ limit: '7mb' }),
  aiLimiter,
  requireFirebaseAuth,
  requireVerifiedEmail,
  async (req: AuthenticatedRequest, res) => {
    const parsed = ImageRestyleSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid image restyle request or image payload.' });
      return;
    }

    try {
      const started = await startFreeImageRestyle(parsed.data);
      res.json(started);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to start AI image restyle.';
      recordServerError('image:restyle', msg);
      res.status(502).json({ error: msg });
    }
  }
);

// =====================================================
// ADMIN ROUTES (Never expose private user conversations)
// =====================================================
app.use(express.json({ limit: '1mb' }));

app.get(
  '/api/admin/overview',
  requireFirebaseAuth,
  requireAdminAuth,
  (_req, res) => {
    const caps = getAiCapabilities();
    res.json({
      system: {
        status: 'operational',
        startedAt: serverStats.startedAt,
        uptimeSeconds: Math.floor(process.uptime()),
        aiModel: caps.activeDefaultModel,
        aiConfigured: caps.anyConfigured,
        geminiConfigured: caps.geminiConfigured,
        groqConfigured: caps.groqConfigured,
        openaiConfigured: caps.openaiConfigured,
        deepseekConfigured: caps.deepseekConfigured,
      },
      usage: {
        totalChatRequests: serverStats.totalChatRequests,
      },
      recentErrors: serverStats.recentErrors,
    });
  }
);

app.use(
  '/api',
  (
    err: Error & { status?: number; type?: string },
    _req: express.Request,
    res: express.Response,
    _next: express.NextFunction
  ) => {
    const status = typeof err?.status === 'number' && err.status >= 400 ? err.status : 400;
    if (res.headersSent) {
      res.end();
      return;
    }
    res.status(status).json({
      error:
        err?.type === 'entity.too.large'
          ? 'Attached payload exceeds the allowed size limit.'
          : 'Unable to process request payload.',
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
    void probeSecondaryProviderKeys().catch(() => undefined);
  });
}

void startServer();
