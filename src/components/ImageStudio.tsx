import React, { useEffect, useRef, useState } from 'react';
import { motion } from 'motion/react';
import { Download, ImagePlus, RotateCcw, SlidersHorizontal, Square } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { getTranslations } from '../i18n/translations';
import { authedFetch } from '../services/apiClient';
import { KineticCrimsonEmblem, KineticRedBackdrop } from './KineticRedBackdrop';
import { PhotoEditor } from './PhotoEditor';

type AspectRatio = '1:1' | '16:9' | '9:16' | '4:3';
type StylePreset = 'realistic' | 'digital_art' | 'minimal' | 'cinematic' | 'illustration';

interface GeneratedImageItem {
  id: string;
  prompt: string;
  translatedPrompt?: string;
  aspectRatio: AspectRatio;
  stylePreset: StylePreset;
  imageDataUrl: string;
  model: string;
  createdAt: string;
}

interface ImageStudioProps {
  initialPrompt?: string | null;
  onInitialPromptConsumed?: () => void;
}

export const ImageStudio: React.FC<ImageStudioProps> = ({
  initialPrompt,
  onInitialPromptConsumed,
}) => {
  const { locale } = useAuth();
  const t = getTranslations(locale);
  const isFa = locale === 'fa';

  const [studioMode, setStudioMode] = useState<'generate' | 'editor'>('generate');
  const [editorPendingImage, setEditorPendingImage] = useState<string | null>(null);

  const [prompt, setPrompt] = useState('');
  const [aspectRatio, setAspectRatio] = useState<AspectRatio>('1:1');
  const [stylePreset, setStylePreset] = useState<StylePreset>('realistic');
  const [isGenerating, setIsGenerating] = useState(false);
  const [queueInfo, setQueueInfo] = useState<{ queuePosition: number; waitTimeSeconds: number } | null>(
    null
  );
  const [translatedNote, setTranslatedNote] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [gallery, setGallery] = useState<GeneratedImageItem[]>([]);

  const cancelledRef = useRef(false);
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    if (initialPrompt && initialPrompt.trim()) {
      setPrompt(initialPrompt);
      setStudioMode('generate');
      onInitialPromptConsumed?.();
    }
  }, [initialPrompt, onInitialPromptConsumed]);

  const openInEditor = (imageDataUrl: string) => {
    setEditorPendingImage(imageDataUrl);
    setStudioMode('editor');
  };

  useEffect(() => {
    return () => {
      cancelledRef.current = true;
      if (timerRef.current) window.clearTimeout(timerRef.current);
    };
  }, []);

  const stopGeneration = () => {
    cancelledRef.current = true;
    if (timerRef.current) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    setIsGenerating(false);
    setQueueInfo(null);
  };

  const handleGenerate = async (customPrompt?: string) => {
    const activePrompt = (customPrompt ?? prompt).trim();
    if (!activePrompt || activePrompt.length < 3 || isGenerating) return;

    cancelledRef.current = false;
    setError(null);
    setQueueInfo(null);
    setTranslatedNote(null);
    setIsGenerating(true);

    try {
      const startResp = await authedFetch('/api/image/start', {
        method: 'POST',
        body: JSON.stringify({
          prompt: activePrompt,
          aspectRatio,
          stylePreset,
        }),
      });
      const startData = (await startResp.json()) as {
        jobId?: string;
        translatedPrompt?: string;
        wasTranslated?: boolean;
        error?: string;
      };

      if (!startResp.ok || !startData.jobId) {
        throw new Error(startData.error || 'Could not start image generation.');
      }

      if (startData.wasTranslated && startData.translatedPrompt) {
        setTranslatedNote(startData.translatedPrompt);
      }

      const jobId = startData.jobId;
      for (let attempt = 0; attempt < 55; attempt++) {
        if (cancelledRef.current) return;

        await new Promise<void>((resolve) => {
          timerRef.current = window.setTimeout(resolve, attempt === 0 ? 1800 : 2500);
        });
        if (cancelledRef.current) return;

        const statusResp = await authedFetch(`/api/image/status/${jobId}`);
        const statusData = (await statusResp.json()) as {
          done?: boolean;
          faulted?: boolean;
          queuePosition?: number;
          waitTimeSeconds?: number;
          imageDataUrl?: string;
          model?: string;
          error?: string;
        };

        if (!statusResp.ok) {
          throw new Error(statusData.error || 'Failed to check render status.');
        }

        if (statusData.faulted) {
          throw new Error(statusData.error || 'Image generation failed on worker.');
        }

        if (statusData.done && statusData.imageDataUrl) {
          setGallery((prev) => [
            {
              id: jobId,
              prompt: activePrompt,
              translatedPrompt: startData.wasTranslated ? startData.translatedPrompt : undefined,
              aspectRatio,
              stylePreset,
              imageDataUrl: statusData.imageDataUrl!,
              model: statusData.model || 'Stable Diffusion',
              createdAt: new Date().toLocaleTimeString(),
            },
            ...prev,
          ]);
          setIsGenerating(false);
          setQueueInfo(null);
          return;
        }

        setQueueInfo({
          queuePosition: Number(statusData.queuePosition ?? 0),
          waitTimeSeconds: Number(statusData.waitTimeSeconds ?? 0),
        });
      }

      throw new Error('Generation timed out while waiting in the free queue. Please try again.');
    } catch (err) {
      if (!cancelledRef.current) {
        setError(err instanceof Error ? err.message : 'Image generation failed.');
        setIsGenerating(false);
        setQueueInfo(null);
      }
    }
  };

  const starterPrompts = isFa
    ? [
        'یک نمای سینمایی از کوهستان برفی در طلوع خورشید با آسمان صاف و انعکاس قرمز ملایم',
        'طراحی مینیمال یک مجسمه مدرن سفید و قرمز در گالری روشن معماری',
        'پرتره دیجیتال یک فضانورد با کلاه ایمنی سفید و خط قرمز در ایستگاه مداری',
      ]
    : [
        'Minimalist white architectural pavilion with a crimson glass facade in soft morning light',
        'Snowy mountain ridge at sunrise with crisp atmospheric depth and warm crimson horizon',
        'Sleek futuristic white and crimson ceramic industrial robot on a clean studio pedestal',
      ];

  const aspectOptions: AspectRatio[] = ['1:1', '16:9', '9:16', '4:3'];
  const styleKeys: StylePreset[] = [
    'realistic',
    'digital_art',
    'minimal',
    'cinematic',
    'illustration',
  ];

  return (
    <div className="relative min-h-[calc(100vh-64px)] overflow-hidden">
      <KineticRedBackdrop />

      <div className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-6">
        {/* Studio Mode Switcher */}
        <div className="flex items-center justify-center">
          <div className="inline-flex p-1.5 rounded-2xl hepo-card gap-1.5">
            <button
              type="button"
              onClick={() => setStudioMode('generate')}
              className={`px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold inline-flex items-center gap-2 transition-all ${
                studioMode === 'generate'
                  ? 'text-white shadow-sm'
                  : 'hepo-text-muted hover:text-[var(--text-primary)]'
              }`}
              style={
                studioMode === 'generate'
                  ? { backgroundColor: 'var(--accent-red)' }
                  : undefined
              }
            >
              <ImagePlus className="w-4 h-4" />
              <span>{t.studioTabGenerate}</span>
            </button>
            <button
              type="button"
              onClick={() => setStudioMode('editor')}
              className={`px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold inline-flex items-center gap-2 transition-all ${
                studioMode === 'editor'
                  ? 'text-white shadow-sm'
                  : 'hepo-text-muted hover:text-[var(--text-primary)]'
              }`}
              style={
                studioMode === 'editor'
                  ? { backgroundColor: 'var(--accent-red)' }
                  : undefined
              }
            >
              <SlidersHorizontal className="w-4 h-4" />
              <span>{t.studioTabEditor}</span>
            </button>
          </div>
        </div>

        {studioMode === 'editor' ? (
          <PhotoEditor
            initialImageUrl={editorPendingImage}
            onInitialImageConsumed={() => setEditorPendingImage(null)}
          />
        ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Controls Panel */}
          <section className="lg:col-span-5 rounded-2xl hepo-card p-5 sm:p-6 space-y-5">
            <div className="flex items-start gap-3.5">
              <KineticCrimsonEmblem size={44} spinning={isGenerating} />
              <div className="space-y-1">
                <h1 className="text-xl font-bold tracking-tight">{t.studioTitle}</h1>
                <p className="text-xs hepo-text-muted leading-relaxed">{t.studioSubtitle}</p>
              </div>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                void handleGenerate();
              }}
              className="space-y-4"
            >
              <div>
                <textarea
                  rows={4}
                  value={prompt}
                  onChange={(e) => setPrompt(e.target.value)}
                  placeholder={t.imagePromptPlaceholder}
                  className="w-full rounded-xl border hepo-border bg-transparent px-3.5 py-2.5 text-sm resize-none focus:outline-none focus:ring-2 focus:ring-[var(--accent-red)]"
                />
              </div>

              <div className="space-y-2">
                <span className="block text-xs font-medium hepo-text-muted">
                  {t.aspectRatioLabel}
                </span>
                <div className="grid grid-cols-4 gap-2">
                  {aspectOptions.map((ratio) => (
                    <button
                      key={ratio}
                      type="button"
                      onClick={() => setAspectRatio(ratio)}
                      className={`py-2 px-2 rounded-lg text-xs font-medium tabular-nums border transition-colors ${
                        aspectRatio === ratio
                          ? 'text-white border-transparent'
                          : 'hepo-card hover:border-[var(--accent-red)]'
                      }`}
                      style={
                        aspectRatio === ratio
                          ? { backgroundColor: 'var(--accent-red)' }
                          : undefined
                      }
                    >
                      {ratio}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-2">
                <span className="block text-xs font-medium hepo-text-muted">
                  {t.stylePresetLabel}
                </span>
                <div className="flex flex-wrap gap-2">
                  {styleKeys.map((key) => (
                    <button
                      key={key}
                      type="button"
                      onClick={() => setStylePreset(key)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors ${
                        stylePreset === key
                          ? 'text-white border-transparent'
                          : 'hepo-card hover:border-[var(--accent-red)]'
                      }`}
                      style={
                        stylePreset === key
                          ? { backgroundColor: 'var(--accent-red)' }
                          : undefined
                      }
                    >
                      {t.stylePresets[key]}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex items-center gap-2 pt-1">
                {isGenerating ? (
                  <button
                    type="button"
                    onClick={stopGeneration}
                    className="w-full py-2.5 px-4 rounded-xl border border-red-500/50 text-red-600 dark:text-red-400 text-sm font-medium inline-flex items-center justify-center gap-2 min-h-[44px]"
                  >
                    <Square className="w-4 h-4" />
                    <span>{t.cancelGeneration}</span>
                  </button>
                ) : (
                  <button
                    type="submit"
                    disabled={prompt.trim().length < 3}
                    className="w-full py-2.5 px-4 rounded-xl text-sm font-semibold hepo-crimson-btn inline-flex items-center justify-center gap-2 disabled:opacity-40 min-h-[44px]"
                  >
                    <ImagePlus className="w-4 h-4" />
                    <span>{t.generateImageBtn}</span>
                  </button>
                )}
              </div>
            </form>

            {error && (
              <div className="p-3 rounded-xl border border-red-500/40 bg-red-500/10 text-red-600 dark:text-red-400 text-xs flex items-center justify-between gap-2">
                <span>{error}</span>
                <button
                  type="button"
                  onClick={() => void handleGenerate()}
                  className="inline-flex items-center gap-1 underline font-semibold shrink-0"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>{t.retry}</span>
                </button>
              </div>
            )}

            <div className="pt-2 border-t hepo-border space-y-2">
              {starterPrompts.map((sample) => (
                <button
                  key={sample}
                  type="button"
                  disabled={isGenerating}
                  onClick={() => {
                    setPrompt(sample);
                    void handleGenerate(sample);
                  }}
                  className="w-full text-start px-3 py-2 rounded-lg hepo-elevated text-xs hover:border-[var(--accent-red)] transition-colors disabled:opacity-40"
                >
                  {sample}
                </button>
              ))}
            </div>
          </section>

          {/* Render Viewport & Gallery */}
          <section className="lg:col-span-7 space-y-5">
            {isGenerating && (
              <motion.div
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                className="rounded-2xl hepo-card p-8 flex flex-col items-center justify-center text-center space-y-4 min-h-[280px]"
              >
                <KineticCrimsonEmblem size={68} spinning />
                <div className="space-y-1.5">
                  <p className="text-sm font-semibold">{t.generatingImage}</p>
                  {queueInfo && (
                    <p className="text-xs hepo-text-muted tabular-nums">
                      {t.queuePositionLabel}: {queueInfo.queuePosition} · {t.estimatedWaitLabel}:{' '}
                      {queueInfo.waitTimeSeconds}s
                    </p>
                  )}
                  {translatedNote && (
                    <p className="text-xs hepo-text-muted max-w-md">
                      {t.translatedPromptLabel}: {translatedNote}
                    </p>
                  )}
                </div>
              </motion.div>
            )}

            {!isGenerating && gallery.length === 0 ? (
              <div className="rounded-2xl hepo-card p-10 flex flex-col items-center justify-center text-center space-y-3 min-h-[360px]">
                <KineticCrimsonEmblem size={58} />
                <h2 className="text-lg font-bold">{t.emptyStudioTitle}</h2>
                <p className="text-sm hepo-text-muted max-w-md leading-relaxed">
                  {t.emptyStudioBody}
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-5">
                {gallery.map((item) => (
                  <motion.article
                    key={item.id}
                    initial={{ opacity: 0, scale: 0.98 }}
                    animate={{ opacity: 1, scale: 1 }}
                    transition={{ duration: 0.3 }}
                    className="rounded-2xl hepo-card overflow-hidden"
                  >
                    <div className="bg-[var(--bg-secondary)] flex items-center justify-center">
                      <img
                        src={item.imageDataUrl}
                        alt={item.prompt}
                        referrerPolicy="no-referrer"
                        className="w-full max-h-[520px] object-contain"
                      />
                    </div>
                    <div className="p-4 flex flex-wrap items-center justify-between gap-3 border-t hepo-border">
                      <div className="space-y-1 min-w-0 flex-1">
                        <p className="text-sm font-medium">{item.prompt}</p>
                        <div className="flex flex-wrap items-center gap-2 text-xs hepo-text-muted tabular-nums">
                          <span>{item.aspectRatio}</span>
                          <span aria-hidden="true">·</span>
                          <span>{t.stylePresets[item.stylePreset]}</span>
                          <span aria-hidden="true">·</span>
                          <span>{item.model}</span>
                          <span aria-hidden="true">·</span>
                          <span>{item.createdAt}</span>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => openInEditor(item.imageDataUrl)}
                          className="px-3.5 py-2 rounded-xl hepo-elevated hover:border-[var(--accent-red)] text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap transition-colors"
                        >
                          <SlidersHorizontal className="w-3.5 h-3.5" />
                          <span>{t.editInStudio}</span>
                        </button>
                        <a
                          href={item.imageDataUrl}
                          download={`heporanazi-${item.id.slice(0, 8)}.webp`}
                          className="px-4 py-2 rounded-xl hepo-crimson-btn text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap"
                        >
                          <Download className="w-3.5 h-3.5" />
                          <span>{t.downloadImage}</span>
                        </a>
                      </div>
                    </div>
                  </motion.article>
                ))}
              </div>
            )}
          </section>
        </div>
        )}
      </div>
    </div>
  );
};
