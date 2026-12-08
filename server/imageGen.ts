import { GoogleGenAI } from '@google/genai';

export type ImageAspectRatio = '1:1' | '16:9' | '9:16' | '4:3' | '3:4';
export type ImageStylePreset =
  | 'realistic'
  | 'digital_art'
  | 'minimal'
  | 'cinematic'
  | 'illustration';

const DIMENSION_MAP: Record<ImageAspectRatio, { width: number; height: number }> = {
  '1:1': { width: 512, height: 512 },
  '16:9': { width: 768, height: 448 },
  '9:16': { width: 448, height: 768 },
  '4:3': { width: 640, height: 512 },
  '3:4': { width: 512, height: 640 },
};

const STYLE_MODIFIERS: Record<ImageStylePreset, string> = {
  realistic: 'photorealistic, natural studio lighting, sharp focus, high detail',
  digital_art: 'refined digital artwork, clean composition, rich textures, crisp edges',
  minimal: 'minimalist modern design, clean negative space, balanced geometry, crisp finish',
  cinematic: 'cinematic wide composition, atmospheric depth, dramatic lighting, film grain',
  illustration: 'editorial illustration, crisp linework, balanced color palette, clean art',
};

function getHordeKey(): string {
  const raw = (process.env.AIHORDE_API_KEY || '').trim();
  if (!raw || /^(MY_|YOUR_|PLACEHOLDER)/i.test(raw)) {
    return '0000000000';
  }
  return raw;
}

async function translatePromptIfPersian(prompt: string): Promise<{ text: string; translated: boolean }> {
  const hasPersianOrArabic = /[\u0600-\u06FF]/.test(prompt);
  if (!hasPersianOrArabic) {
    return { text: prompt, translated: false };
  }

  const geminiKey = (process.env.GEMINI_API_KEY || '').trim();
  if (!geminiKey || geminiKey === 'MY_GEMINI_API_KEY') {
    return { text: prompt, translated: false };
  }

  try {
    const ai = new GoogleGenAI({
      apiKey: geminiKey,
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    });
    for (const model of ['gemini-3.5-flash-lite', 'gemini-3.8-flash', 'gemini-3.7-flash', 'gemini-3.1-flash-lite']) {
      try {
        const resp = await ai.models.generateContent({
          model,
          contents: `Translate this image generation prompt into concise, vivid English visual keywords only. Output only the English prompt without quotes or explanations:\n\n${prompt}`,
          config: { abortSignal: AbortSignal.timeout(8000) },
        });
        const out = (resp.text || '').trim().replace(/^["']+|["']+$/g, '');
        if (out && out.length >= 3) {
          return { text: out.slice(0, 500), translated: true };
        }
      } catch {
        // try next fallback translation model
      }
    }
  } catch {
    // Graceful fallback to original prompt if translation call is unavailable
  }

  return { text: prompt, translated: false };
}

export async function startFreeImageGeneration(params: {
  prompt: string;
  aspectRatio: ImageAspectRatio;
  stylePreset: ImageStylePreset;
}): Promise<{ jobId: string; translatedPrompt: string; wasTranslated: boolean }> {
  const cleanPrompt = params.prompt.trim().slice(0, 800);
  const { text: basePrompt, translated } = await translatePromptIfPersian(cleanPrompt);
  const styledPrompt = `${basePrompt}, ${STYLE_MODIFIERS[params.stylePreset]}`;
  const dims = DIMENSION_MAP[params.aspectRatio];

  const resp = await fetch('https://aihorde.net/api/v2/generate/async', {
    method: 'POST',
    signal: AbortSignal.timeout(15000),
    headers: {
      'Content-Type': 'application/json',
      apikey: getHordeKey(),
      'Client-Agent': 'HEPORANAZI:1.0:web',
    },
    body: JSON.stringify({
      prompt: styledPrompt,
      params: {
        width: dims.width,
        height: dims.height,
        steps: 20,
        n: 1,
        sampler_name: 'k_euler_a',
      },
      nsfw: false,
      censor_nsfw: true,
      r2: true,
    }),
  });

  if (!resp.ok) {
    const errText = await resp.text().catch(() => '');
    let msg = `Image generation service returned HTTP ${resp.status}`;
    try {
      const parsed = JSON.parse(errText) as { message?: string };
      if (parsed.message) msg = parsed.message;
    } catch {
      if (errText) msg = errText.slice(0, 200);
    }
    throw new Error(msg);
  }

  const data = (await resp.json()) as { id?: string; message?: string };
  if (!data.id || !/^[a-fA-F0-9-]{8,64}$/.test(data.id)) {
    throw new Error(data.message || 'Image generation queue did not return a valid job ID.');
  }

  return {
    jobId: data.id,
    translatedPrompt: basePrompt,
    wasTranslated: translated,
  };
}

function snapToMultipleOf64(value: number, min = 384, max = 768): number {
  const clamped = Math.max(min, Math.min(max, value));
  return Math.max(min, Math.min(max, Math.round(clamped / 64) * 64));
}

export async function startFreeImageRestyle(params: {
  prompt: string;
  sourceImageBase64: string;
  width: number;
  height: number;
  denoisingStrength: number;
  stylePreset: ImageStylePreset;
}): Promise<{ jobId: string; translatedPrompt: string; wasTranslated: boolean }> {
  const cleanPrompt = params.prompt.trim().slice(0, 800);
  const { text: basePrompt, translated } = await translatePromptIfPersian(cleanPrompt);
  const styledPrompt = `${basePrompt}, ${STYLE_MODIFIERS[params.stylePreset]}`;

  const cleanBase64 = params.sourceImageBase64
    .replace(/^data:image\/[a-zA-Z0-9+.-]+;base64,/, '')
    .trim();

  if (!cleanBase64 || cleanBase64.length < 64) {
    throw new Error('Invalid source image payload.');
  }

  const width = snapToMultipleOf64(params.width);
  const height = snapToMultipleOf64(params.height);
  const denoising = Math.max(0.2, Math.min(0.85, Number(params.denoisingStrength) || 0.55));

  const resp = await fetch('https://aihorde.net/api/v2/generate/async', {
    method: 'POST',
    signal: AbortSignal.timeout(20000),
    headers: {
      'Content-Type': 'application/json',
      apikey: getHordeKey(),
      'Client-Agent': 'HEPORANAZI:1.0:web',
    },
    body: JSON.stringify({
      prompt: styledPrompt,
      source_image: cleanBase64,
      source_processing: 'img2img',
      params: {
        width,
        height,
        steps: 22,
        n: 1,
        denoising_strength: denoising,
        sampler_name: 'k_euler_a',
      },
      nsfw: false,
      censor_nsfw: true,
      r2: true,
    }),
  });

  if (!resp.ok) {
    const errText = await resp.text().catch(() => '');
    let msg = `Image restyle service returned HTTP ${resp.status}`;
    try {
      const parsed = JSON.parse(errText) as { message?: string };
      if (parsed.message) msg = parsed.message;
    } catch {
      if (errText) msg = errText.slice(0, 200);
    }
    throw new Error(msg);
  }

  const data = (await resp.json()) as { id?: string; message?: string };
  if (!data.id || !/^[a-fA-F0-9-]{8,64}$/.test(data.id)) {
    throw new Error(data.message || 'Image restyle queue did not return a valid job ID.');
  }

  return {
    jobId: data.id,
    translatedPrompt: basePrompt,
    wasTranslated: translated,
  };
}

export type ImageJobStatusResult =
  | {
      done: false;
      faulted: false;
      queuePosition: number;
      waitTimeSeconds: number;
    }
  | {
      done: true;
      faulted: true;
      error: string;
    }
  | {
      done: true;
      faulted: false;
      imageDataUrl: string;
      model: string;
      seed: string;
    };

function isAllowedHordeAssetUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:') return false;
    const host = parsed.hostname.toLowerCase();
    return (
      host.endsWith('.r2.cloudflarestorage.com') ||
      host === 'aihorde.net' ||
      host.endsWith('.aihorde.net') ||
      host === 'stablehorde.net' ||
      host.endsWith('.stablehorde.net')
    );
  } catch {
    return false;
  }
}

export async function getFreeImageStatus(jobId: string): Promise<ImageJobStatusResult> {
  if (!/^[a-fA-F0-9-]{8,64}$/.test(jobId)) {
    throw new Error('Invalid image job identifier.');
  }

  const checkResp = await fetch(`https://aihorde.net/api/v2/generate/check/${jobId}`, {
    signal: AbortSignal.timeout(10000),
    headers: { 'Client-Agent': 'HEPORANAZI:1.0:web' },
  });

  if (!checkResp.ok) {
    throw new Error(`Failed to check image status (${checkResp.status}).`);
  }

  const check = (await checkResp.json()) as {
    done?: boolean;
    faulted?: boolean;
    queue_position?: number;
    wait_time?: number;
    is_possible?: boolean;
  };

  if (check.faulted || check.is_possible === false) {
    return {
      done: true,
      faulted: true,
      error: 'No image worker was available to render this request. Please try again.',
    };
  }

  if (!check.done) {
    return {
      done: false,
      faulted: false,
      queuePosition: Number(check.queue_position ?? 0),
      waitTimeSeconds: Number(check.wait_time ?? 0),
    };
  }

  const statusResp = await fetch(`https://aihorde.net/api/v2/generate/status/${jobId}`, {
    signal: AbortSignal.timeout(12000),
    headers: { 'Client-Agent': 'HEPORANAZI:1.0:web' },
  });

  if (!statusResp.ok) {
    throw new Error(`Failed to retrieve generated image (${statusResp.status}).`);
  }

  const statusData = (await statusResp.json()) as {
    generations?: Array<{
      img?: string;
      model?: string;
      seed?: string;
      censored?: boolean;
    }>;
  };

  const gen = statusData.generations?.[0];
  if (!gen || !gen.img) {
    return {
      done: true,
      faulted: true,
      error: 'No generated image was returned.',
    };
  }

  if (gen.censored) {
    return {
      done: true,
      faulted: true,
      error: 'The prompt was filtered by safety checks. Please adjust the description.',
    };
  }

  let imageDataUrl: string;
  if (gen.img.startsWith('https://')) {
    if (!isAllowedHordeAssetUrl(gen.img)) {
      throw new Error('Unexpected image asset host.');
    }
    const imgResp = await fetch(gen.img, { signal: AbortSignal.timeout(15000) });
    if (!imgResp.ok) {
      throw new Error('Failed to download generated image from worker storage.');
    }
    const contentType = (imgResp.headers.get('content-type') || 'image/webp')
      .split(';')[0]
      .trim()
      .toLowerCase();
    if (!contentType.startsWith('image/')) {
      throw new Error('Invalid image payload received.');
    }
    const arrayBuf = await imgResp.arrayBuffer();
    if (arrayBuf.byteLength === 0 || arrayBuf.byteLength > 10 * 1024 * 1024) {
      throw new Error('Generated image size out of allowed bounds.');
    }
    imageDataUrl = `data:${contentType};base64,${Buffer.from(arrayBuf).toString('base64')}`;
  } else {
    // Base64 WebP fallback when R2 is bypassed
    imageDataUrl = `data:image/webp;base64,${gen.img}`;
  }

  return {
    done: true,
    faulted: false,
    imageDataUrl,
    model: String(gen.model || 'Stable Diffusion'),
    seed: String(gen.seed || ''),
  };
}
