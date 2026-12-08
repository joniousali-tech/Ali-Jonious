import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Crop,
  Download,
  Eye,
  FlipHorizontal,
  FlipVertical,
  ImagePlus,
  RotateCcw,
  RotateCw,
  SlidersHorizontal,
  Sparkles,
  Square,
  Type,
  Undo2,
  Upload,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { getTranslations } from '../i18n/translations';
import { authedFetch } from '../services/apiClient';
import { KineticCrimsonEmblem } from './KineticRedBackdrop';

type EditorTab = 'adjust' | 'transform' | 'text' | 'ai';
type CropAspect = 'original' | '1:1' | '16:9' | '4:3' | '9:16';
type TextPos = 'top' | 'center' | 'bottom';
type ExportFormat = 'image/png' | 'image/jpeg' | 'image/webp';
type StylePreset = 'realistic' | 'digital_art' | 'minimal' | 'cinematic' | 'illustration';

interface Adjustments {
  brightness: number;
  contrast: number;
  saturation: number;
  sepia: number;
  hue: number;
  blur: number;
  vignette: number;
  invert: boolean;
}

const DEFAULT_ADJUSTMENTS: Adjustments = {
  brightness: 100,
  contrast: 100,
  saturation: 100,
  sepia: 0,
  hue: 0,
  blur: 0,
  vignette: 0,
  invert: false,
};

type PresetKey =
  | 'original'
  | 'vivid'
  | 'cinema'
  | 'noir'
  | 'vintage'
  | 'arctic'
  | 'contrast'
  | 'matte';

const FILTER_PRESETS: Record<PresetKey, Adjustments> = {
  original: { ...DEFAULT_ADJUSTMENTS },
  vivid: { ...DEFAULT_ADJUSTMENTS, brightness: 106, contrast: 114, saturation: 142 },
  cinema: {
    ...DEFAULT_ADJUSTMENTS,
    brightness: 98,
    contrast: 118,
    saturation: 110,
    sepia: 18,
    vignette: 32,
  },
  noir: { ...DEFAULT_ADJUSTMENTS, contrast: 128, saturation: 0, vignette: 28 },
  vintage: {
    ...DEFAULT_ADJUSTMENTS,
    brightness: 104,
    contrast: 92,
    saturation: 78,
    sepia: 38,
    vignette: 22,
  },
  arctic: {
    ...DEFAULT_ADJUSTMENTS,
    brightness: 105,
    contrast: 106,
    saturation: 90,
    hue: -14,
  },
  contrast: { ...DEFAULT_ADJUSTMENTS, brightness: 102, contrast: 138, saturation: 120 },
  matte: { ...DEFAULT_ADJUSTMENTS, brightness: 108, contrast: 84, saturation: 88, sepia: 8 },
};

interface RenderOptions {
  adjustments: Adjustments;
  rotation: number;
  flipH: boolean;
  flipV: boolean;
  cropAspect: CropAspect;
  overlayText: string;
  textSize: number;
  textColor: string;
  textPosition: TextPos;
  compareOriginal: boolean;
  maxDimension?: number;
}

function getTargetRatio(aspect: CropAspect): number | null {
  switch (aspect) {
    case '1:1':
      return 1;
    case '16:9':
      return 16 / 9;
    case '4:3':
      return 4 / 3;
    case '9:16':
      return 9 / 16;
    default:
      return null;
  }
}

function renderEditedCanvas(
  canvas: HTMLCanvasElement,
  img: HTMLImageElement,
  opts: RenderOptions
) {
  const natW = img.naturalWidth || img.width;
  const natH = img.naturalHeight || img.height;
  if (!natW || !natH) return;

  const normRot = ((opts.rotation % 360) + 360) % 360;
  const swapped = normRot === 90 || normRot === 270;
  const rotW = swapped ? natH : natW;
  const rotH = swapped ? natW : natH;

  let cropW = rotW;
  let cropH = rotH;
  const desiredRatio = opts.compareOriginal ? null : getTargetRatio(opts.cropAspect);

  if (desiredRatio) {
    const currentRatio = rotW / rotH;
    if (currentRatio > desiredRatio) {
      cropW = Math.round(rotH * desiredRatio);
      cropH = rotH;
    } else {
      cropW = rotW;
      cropH = Math.round(rotW / desiredRatio);
    }
  }

  let outW = cropW;
  let outH = cropH;
  const cap = opts.maxDimension ?? 2048;
  if (Math.max(outW, outH) > cap) {
    const scale = cap / Math.max(outW, outH);
    outW = Math.max(1, Math.round(outW * scale));
    outH = Math.max(1, Math.round(outH * scale));
  }

  canvas.width = outW;
  canvas.height = outH;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  ctx.clearRect(0, 0, outW, outH);

  const scaleFactor = outW / cropW;
  const adj = opts.adjustments;

  ctx.save();
  if (!opts.compareOriginal) {
    const blurPx = (adj.blur * scaleFactor).toFixed(2);
    ctx.filter = [
      `brightness(${adj.brightness}%)`,
      `contrast(${adj.contrast}%)`,
      `saturate(${adj.saturation}%)`,
      `sepia(${adj.sepia}%)`,
      `hue-rotate(${adj.hue}deg)`,
      `blur(${blurPx}px)`,
      adj.invert ? 'invert(100%)' : '',
    ]
      .filter(Boolean)
      .join(' ');
  } else {
    ctx.filter = 'none';
  }

  ctx.translate(outW / 2, outH / 2);
  if (!opts.compareOriginal) {
    ctx.rotate((normRot * Math.PI) / 180);
    ctx.scale(opts.flipH ? -1 : 1, opts.flipV ? -1 : 1);
  } else {
    ctx.rotate((normRot * Math.PI) / 180);
  }

  const drawW = natW * scaleFactor;
  const drawH = natH * scaleFactor;
  ctx.drawImage(img, -drawW / 2, -drawH / 2, drawW, drawH);
  ctx.restore();

  if (opts.compareOriginal) {
    return;
  }

  if (adj.vignette > 0) {
    ctx.save();
    ctx.filter = 'none';
    const maxRadius = Math.hypot(outW / 2, outH / 2);
    const grad = ctx.createRadialGradient(
      outW / 2,
      outH / 2,
      maxRadius * 0.35,
      outW / 2,
      outH / 2,
      maxRadius
    );
    const alpha = Math.min(0.85, (adj.vignette / 100) * 0.95);
    grad.addColorStop(0, 'rgba(0,0,0,0)');
    grad.addColorStop(1, `rgba(0,0,0,${alpha.toFixed(3)})`);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, outW, outH);
    ctx.restore();
  }

  const cleanText = opts.overlayText.trim();
  if (cleanText) {
    ctx.save();
    ctx.filter = 'none';
    const fontSize = Math.max(14, Math.round(opts.textSize * (outW / 760)));
    ctx.font = `700 ${fontSize}px "Vazirmatn", "DM Sans", sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = opts.textColor;
    ctx.shadowColor = opts.textColor.toLowerCase() === '#0f172a'
      ? 'rgba(255,255,255,0.65)'
      : 'rgba(0,0,0,0.72)';
    ctx.shadowBlur = Math.max(4, Math.round(fontSize * 0.28));
    ctx.shadowOffsetY = Math.max(1, Math.round(fontSize * 0.06));

    const y =
      opts.textPosition === 'top'
        ? Math.max(fontSize, outH * 0.1)
        : opts.textPosition === 'bottom'
          ? Math.min(outH - fontSize, outH * 0.9)
          : outH * 0.5;

    ctx.fillText(cleanText, outW / 2, y, outW * 0.9);
    ctx.restore();
  }
}

interface PhotoEditorProps {
  initialImageUrl: string | null;
  onInitialImageConsumed?: () => void;
}

export const PhotoEditor: React.FC<PhotoEditorProps> = ({
  initialImageUrl,
  onInitialImageConsumed,
}) => {
  const { locale } = useAuth();
  const t = getTranslations(locale);

  const [sourceUrl, setSourceUrl] = useState<string | null>(null);
  const [undoStack, setUndoStack] = useState<string[]>([]);
  const [loadedImage, setLoadedImage] = useState<HTMLImageElement | null>(null);
  const [activeTab, setActiveTab] = useState<EditorTab>('adjust');

  const [adjustments, setAdjustments] = useState<Adjustments>({ ...DEFAULT_ADJUSTMENTS });
  const [activePreset, setActivePreset] = useState<PresetKey>('original');
  const [rotation, setRotation] = useState(0);
  const [flipH, setFlipH] = useState(false);
  const [flipV, setFlipV] = useState(false);
  const [cropAspect, setCropAspect] = useState<CropAspect>('original');

  const [overlayText, setOverlayText] = useState('');
  const [textSize, setTextSize] = useState(42);
  const [textColor, setTextColor] = useState('#ffffff');
  const [textPosition, setTextPosition] = useState<TextPos>('bottom');

  const [compareOriginal, setCompareOriginal] = useState(false);
  const [exportFormat, setExportFormat] = useState<ExportFormat>('image/png');
  const [isDragging, setIsDragging] = useState(false);

  // Free AI Restyle state
  const [aiPrompt, setAiPrompt] = useState('');
  const [aiStrength, setAiStrength] = useState(0.55);
  const [aiStyle, setAiStyle] = useState<StylePreset>('realistic');
  const [isAiProcessing, setIsAiProcessing] = useState(false);
  const [aiQueueInfo, setAiQueueInfo] = useState<{
    queuePosition: number;
    waitTimeSeconds: number;
  } | null>(null);
  const [aiError, setAiError] = useState<string | null>(null);

  const previewCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const aiCancelledRef = useRef(false);
  const aiTimerRef = useRef<number | null>(null);

  const resetAllSettings = useCallback(() => {
    setAdjustments({ ...DEFAULT_ADJUSTMENTS });
    setActivePreset('original');
    setRotation(0);
    setFlipH(false);
    setFlipV(false);
    setCropAspect('original');
    setOverlayText('');
    setTextSize(42);
    setTextColor('#ffffff');
    setTextPosition('bottom');
    setCompareOriginal(false);
  }, []);

  useEffect(() => {
    if (initialImageUrl) {
      setSourceUrl(initialImageUrl);
      setUndoStack([]);
      resetAllSettings();
      setAiError(null);
      onInitialImageConsumed?.();
    }
  }, [initialImageUrl, onInitialImageConsumed, resetAllSettings]);

  useEffect(() => {
    if (!sourceUrl) {
      setLoadedImage(null);
      return;
    }
    let cancelled = false;
    const img = new Image();
    img.onload = () => {
      if (!cancelled) setLoadedImage(img);
    };
    img.src = sourceUrl;
    return () => {
      cancelled = true;
    };
  }, [sourceUrl]);

  useEffect(() => {
    return () => {
      aiCancelledRef.current = true;
      if (aiTimerRef.current) window.clearTimeout(aiTimerRef.current);
    };
  }, []);

  useEffect(() => {
    const canvas = previewCanvasRef.current;
    if (!canvas || !loadedImage) return;
    renderEditedCanvas(canvas, loadedImage, {
      adjustments,
      rotation,
      flipH,
      flipV,
      cropAspect,
      overlayText,
      textSize,
      textColor,
      textPosition,
      compareOriginal,
      maxDimension: 1200,
    });
  }, [
    loadedImage,
    adjustments,
    rotation,
    flipH,
    flipV,
    cropAspect,
    overlayText,
    textSize,
    textColor,
    textPosition,
    compareOriginal,
  ]);

  const handleLoadFile = (file: File | null | undefined) => {
    if (!file || !file.type.startsWith('image/')) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setSourceUrl(reader.result);
        setUndoStack([]);
        resetAllSettings();
        setAiError(null);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleDownload = () => {
    if (!loadedImage) return;
    const exportCanvas = document.createElement('canvas');
    renderEditedCanvas(exportCanvas, loadedImage, {
      adjustments,
      rotation,
      flipH,
      flipV,
      cropAspect,
      overlayText,
      textSize,
      textColor,
      textPosition,
      compareOriginal: false,
      maxDimension: 2048,
    });

    exportCanvas.toBlob(
      (blob) => {
        if (!blob) return;
        const ext =
          exportFormat === 'image/jpeg'
            ? 'jpg'
            : exportFormat === 'image/webp'
              ? 'webp'
              : 'png';
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = `heporanazi-edited-${Date.now()}.${ext}`;
        document.body.appendChild(link);
        link.click();
        link.remove();
        window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      },
      exportFormat,
      0.92
    );
  };

  const stopAiRestyle = () => {
    aiCancelledRef.current = true;
    if (aiTimerRef.current) {
      window.clearTimeout(aiTimerRef.current);
      aiTimerRef.current = null;
    }
    setIsAiProcessing(false);
    setAiQueueInfo(null);
  };

  const handleRunAiRestyle = async () => {
    if (!loadedImage || !sourceUrl || aiPrompt.trim().length < 3 || isAiProcessing) return;

    aiCancelledRef.current = false;
    setAiError(null);
    setAiQueueInfo(null);
    setIsAiProcessing(true);

    try {
      // Snapshot current edited canvas at safe multiple-of-64 dimensions (max 768px)
      const tempCanvas = document.createElement('canvas');
      renderEditedCanvas(tempCanvas, loadedImage, {
        adjustments,
        rotation,
        flipH,
        flipV,
        cropAspect,
        overlayText,
        textSize,
        textColor,
        textPosition,
        compareOriginal: false,
        maxDimension: 768,
      });

      const snap = (n: number) => Math.max(384, Math.min(768, Math.round(n / 64) * 64));
      const targetW = snap(tempCanvas.width);
      const targetH = snap(tempCanvas.height);

      const sendCanvas = document.createElement('canvas');
      sendCanvas.width = targetW;
      sendCanvas.height = targetH;
      const sendCtx = sendCanvas.getContext('2d');
      if (!sendCtx) throw new Error('Canvas context unavailable.');
      sendCtx.drawImage(tempCanvas, 0, 0, targetW, targetH);

      const jpegDataUrl = sendCanvas.toDataURL('image/jpeg', 0.88);
      const cleanBase64 = jpegDataUrl.replace(/^data:image\/jpeg;base64,/, '');

      const startResp = await authedFetch('/api/image/restyle', {
        method: 'POST',
        body: JSON.stringify({
          prompt: aiPrompt.trim(),
          sourceImageBase64: cleanBase64,
          width: targetW,
          height: targetH,
          denoisingStrength: aiStrength,
          stylePreset: aiStyle,
        }),
      });

      const startData = (await startResp.json()) as { jobId?: string; error?: string };
      if (!startResp.ok || !startData.jobId) {
        throw new Error(startData.error || 'Unable to start AI restyle.');
      }

      const jobId = startData.jobId;
      for (let attempt = 0; attempt < 55; attempt++) {
        if (aiCancelledRef.current) return;

        await new Promise<void>((resolve) => {
          aiTimerRef.current = window.setTimeout(resolve, attempt === 0 ? 1800 : 2500);
        });
        if (aiCancelledRef.current) return;

        const statusResp = await authedFetch(`/api/image/status/${jobId}`);
        const statusData = (await statusResp.json()) as {
          done?: boolean;
          faulted?: boolean;
          queuePosition?: number;
          waitTimeSeconds?: number;
          imageDataUrl?: string;
          error?: string;
        };

        if (!statusResp.ok) {
          throw new Error(statusData.error || 'Failed to check AI restyle status.');
        }

        if (statusData.faulted) {
          throw new Error(statusData.error || 'AI restyle failed on worker.');
        }

        if (statusData.done && statusData.imageDataUrl) {
          setUndoStack((prev) => [...prev.slice(-4), sourceUrl]);
          setSourceUrl(statusData.imageDataUrl);
          resetAllSettings();
          setIsAiProcessing(false);
          setAiQueueInfo(null);
          return;
        }

        setAiQueueInfo({
          queuePosition: Number(statusData.queuePosition ?? 0),
          waitTimeSeconds: Number(statusData.waitTimeSeconds ?? 0),
        });
      }

      throw new Error('AI restyle timed out in the free queue. Please try again.');
    } catch (err) {
      if (!aiCancelledRef.current) {
        setAiError(err instanceof Error ? err.message : 'AI restyle failed.');
        setIsAiProcessing(false);
        setAiQueueInfo(null);
      }
    }
  };

  const handleUndoAi = () => {
    if (undoStack.length === 0) return;
    const prev = undoStack[undoStack.length - 1];
    setUndoStack((s) => s.slice(0, -1));
    setSourceUrl(prev);
    resetAllSettings();
  };

  const presetKeys: PresetKey[] = [
    'original',
    'vivid',
    'cinema',
    'noir',
    'vintage',
    'arctic',
    'contrast',
    'matte',
  ];

  const cropOptions: CropAspect[] = ['original', '1:1', '16:9', '4:3', '9:16'];
  const styleKeys: StylePreset[] = [
    'realistic',
    'digital_art',
    'minimal',
    'cinematic',
    'illustration',
  ];

  const textSwatches = ['#ffffff', '#0f172a', '#dc2626', '#f59e0b'];

  return (
    <div className="space-y-6">
      <input
        ref={fileInputRef}
        type="file"
        accept="image/png,image/jpeg,image/webp,image/gif"
        className="hidden"
        onChange={(e) => {
          handleLoadFile(e.target.files?.[0]);
          e.target.value = '';
        }}
      />

      {!sourceUrl ? (
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setIsDragging(true);
          }}
          onDragLeave={() => setIsDragging(false)}
          onDrop={(e) => {
            e.preventDefault();
            setIsDragging(false);
            handleLoadFile(e.dataTransfer.files?.[0]);
          }}
          className={`rounded-2xl hepo-card border-2 border-dashed p-10 sm:p-16 flex flex-col items-center justify-center text-center space-y-5 min-h-[420px] transition-colors ${
            isDragging ? 'border-[var(--accent-red)] bg-[var(--accent-red-soft)]' : 'hepo-border'
          }`}
        >
          <KineticCrimsonEmblem size={64} />
          <div className="space-y-2 max-w-md">
            <h2 className="text-xl font-bold">{t.editorUploadTitle}</h2>
            <p className="text-sm hepo-text-muted leading-relaxed">{t.editorUploadSubtitle}</p>
          </div>
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="px-6 py-3 rounded-xl text-sm font-semibold hepo-crimson-btn inline-flex items-center gap-2"
          >
            <Upload className="w-4 h-4" />
            <span>{t.editorChooseFile}</span>
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Controls Column */}
          <section className="lg:col-span-5 rounded-2xl hepo-card p-5 space-y-5">
            {/* Tool Mode Selector */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 p-1 rounded-xl hepo-elevated">
              {(
                [
                  { id: 'adjust', icon: SlidersHorizontal, label: t.editorTabAdjust },
                  { id: 'transform', icon: Crop, label: t.editorTabTransform },
                  { id: 'text', icon: Type, label: t.editorTabText },
                  { id: 'ai', icon: Sparkles, label: t.editorTabAi },
                ] as const
              ).map((tab) => {
                const Icon = tab.icon;
                const active = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setActiveTab(tab.id)}
                    className={`px-2.5 py-2 rounded-lg text-xs font-medium inline-flex items-center justify-center gap-1.5 transition-all ${
                      active ? 'text-white shadow-sm' : 'hepo-text-muted hover:text-[var(--text-primary)]'
                    }`}
                    style={active ? { backgroundColor: 'var(--accent-red)' } : undefined}
                  >
                    <Icon className="w-3.5 h-3.5 shrink-0" />
                    <span className="truncate">{tab.label}</span>
                  </button>
                );
              })}
            </div>

            {/* Tab 1: Adjustments & Presets */}
            {activeTab === 'adjust' && (
              <div className="space-y-5">
                <div className="space-y-2">
                  <span className="block text-xs font-medium hepo-text-muted">
                    {t.editorPresetsLabel}
                  </span>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                    {presetKeys.map((key) => (
                      <button
                        key={key}
                        type="button"
                        onClick={() => {
                          setActivePreset(key);
                          setAdjustments({ ...FILTER_PRESETS[key] });
                        }}
                        className={`px-2.5 py-1.5 rounded-lg text-xs font-medium border transition-colors truncate ${
                          activePreset === key
                            ? 'text-white border-transparent'
                            : 'hepo-card hover:border-[var(--accent-red)]'
                        }`}
                        style={
                          activePreset === key
                            ? { backgroundColor: 'var(--accent-red)' }
                            : undefined
                        }
                      >
                        {t.editorPresets[key]}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-3">
                  {(
                    [
                      { key: 'brightness', label: t.editorBrightness, min: 50, max: 150, unit: '%' },
                      { key: 'contrast', label: t.editorContrast, min: 50, max: 150, unit: '%' },
                      { key: 'saturation', label: t.editorSaturation, min: 0, max: 200, unit: '%' },
                      { key: 'sepia', label: t.editorSepia, min: 0, max: 100, unit: '%' },
                      { key: 'hue', label: t.editorHue, min: -180, max: 180, unit: '°' },
                      { key: 'blur', label: t.editorBlur, min: 0, max: 10, unit: 'px' },
                      { key: 'vignette', label: t.editorVignette, min: 0, max: 80, unit: '%' },
                    ] as const
                  ).map((slider) => {
                    const value = adjustments[slider.key];
                    return (
                      <div key={slider.key} className="space-y-1">
                        <div className="flex items-center justify-between text-xs">
                          <span className="hepo-text-muted">{slider.label}</span>
                          <span className="font-medium tabular-nums">
                            {value}
                            {slider.unit}
                          </span>
                        </div>
                        <input
                          type="range"
                          min={slider.min}
                          max={slider.max}
                          value={value}
                          onChange={(e) => {
                            const nextVal = Number(e.target.value);
                            setAdjustments((prev) => ({ ...prev, [slider.key]: nextVal }));
                          }}
                          className="w-full accent-[var(--accent-red)] cursor-pointer"
                        />
                      </div>
                    );
                  })}

                  <label className="flex items-center justify-between pt-2 border-t hepo-border cursor-pointer">
                    <span className="text-xs font-medium">{t.editorInvert}</span>
                    <input
                      type="checkbox"
                      checked={adjustments.invert}
                      onChange={(e) =>
                        setAdjustments((prev) => ({ ...prev, invert: e.target.checked }))
                      }
                      className="w-4 h-4 accent-[var(--accent-red)] rounded"
                    />
                  </label>
                </div>
              </div>
            )}

            {/* Tab 2: Crop & Transform */}
            {activeTab === 'transform' && (
              <div className="space-y-5">
                <div className="grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={() => setRotation((r) => (r - 90 + 360) % 360)}
                    className="py-2.5 px-3 rounded-xl hepo-elevated text-xs font-medium inline-flex items-center justify-center gap-2 hover:border-[var(--accent-red)]"
                  >
                    <RotateCcw className="w-4 h-4" />
                    <span>{t.editorRotateLeft}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setRotation((r) => (r + 90) % 360)}
                    className="py-2.5 px-3 rounded-xl hepo-elevated text-xs font-medium inline-flex items-center justify-center gap-2 hover:border-[var(--accent-red)]"
                  >
                    <RotateCw className="w-4 h-4" />
                    <span>{t.editorRotateRight}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setFlipH((v) => !v)}
                    className={`py-2.5 px-3 rounded-xl text-xs font-medium inline-flex items-center justify-center gap-2 border transition-colors ${
                      flipH ? 'text-white border-transparent' : 'hepo-elevated'
                    }`}
                    style={flipH ? { backgroundColor: 'var(--accent-red)' } : undefined}
                  >
                    <FlipHorizontal className="w-4 h-4" />
                    <span>{t.editorFlipH}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setFlipV((v) => !v)}
                    className={`py-2.5 px-3 rounded-xl text-xs font-medium inline-flex items-center justify-center gap-2 border transition-colors ${
                      flipV ? 'text-white border-transparent' : 'hepo-elevated'
                    }`}
                    style={flipV ? { backgroundColor: 'var(--accent-red)' } : undefined}
                  >
                    <FlipVertical className="w-4 h-4" />
                    <span>{t.editorFlipV}</span>
                  </button>
                </div>

                <div className="space-y-2">
                  <span className="block text-xs font-medium hepo-text-muted">
                    {t.editorCropAspect}
                  </span>
                  <div className="grid grid-cols-5 gap-1.5">
                    {cropOptions.map((ratio) => (
                      <button
                        key={ratio}
                        type="button"
                        onClick={() => setCropAspect(ratio)}
                        className={`py-2 px-1.5 rounded-lg text-xs font-medium tabular-nums border transition-colors ${
                          cropAspect === ratio
                            ? 'text-white border-transparent'
                            : 'hepo-card hover:border-[var(--accent-red)]'
                        }`}
                        style={
                          cropAspect === ratio
                            ? { backgroundColor: 'var(--accent-red)' }
                            : undefined
                        }
                      >
                        {ratio === 'original' ? t.editorCropOriginal : ratio}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {/* Tab 3: Text & Watermark */}
            {activeTab === 'text' && (
              <div className="space-y-4">
                <div>
                  <input
                    type="text"
                    value={overlayText}
                    onChange={(e) => setOverlayText(e.target.value)}
                    placeholder={t.editorTextPlaceholder}
                    maxLength={80}
                    className="w-full rounded-xl border hepo-border bg-transparent px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-[var(--accent-red)]"
                  />
                </div>

                <div className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="hepo-text-muted">{t.editorTextSize}</span>
                    <span className="font-medium tabular-nums">{textSize}px</span>
                  </div>
                  <input
                    type="range"
                    min={18}
                    max={96}
                    value={textSize}
                    onChange={(e) => setTextSize(Number(e.target.value))}
                    className="w-full accent-[var(--accent-red)] cursor-pointer"
                  />
                </div>

                <div className="space-y-2">
                  <span className="block text-xs font-medium hepo-text-muted">
                    {t.editorTextColor}
                  </span>
                  <div className="flex items-center gap-2.5">
                    {textSwatches.map((hex) => (
                      <button
                        key={hex}
                        type="button"
                        onClick={() => setTextColor(hex)}
                        className={`w-8 h-8 rounded-lg border-2 transition-transform ${
                          textColor === hex ? 'scale-110 border-[var(--accent-red)]' : 'hepo-border'
                        }`}
                        style={{ backgroundColor: hex }}
                        aria-label={hex}
                      />
                    ))}
                  </div>
                </div>

                <div className="space-y-2">
                  <span className="block text-xs font-medium hepo-text-muted">
                    {t.editorTextPosition}
                  </span>
                  <div className="grid grid-cols-3 gap-2">
                    {(
                      [
                        { id: 'top', label: t.editorPosTop },
                        { id: 'center', label: t.editorPosCenter },
                        { id: 'bottom', label: t.editorPosBottom },
                      ] as const
                    ).map((pos) => (
                      <button
                        key={pos.id}
                        type="button"
                        onClick={() => setTextPosition(pos.id)}
                        className={`py-2 rounded-lg text-xs font-medium border transition-colors ${
                          textPosition === pos.id
                            ? 'text-white border-transparent'
                            : 'hepo-card hover:border-[var(--accent-red)]'
                        }`}
                        style={
                          textPosition === pos.id
                            ? { backgroundColor: 'var(--accent-red)' }
                            : undefined
                        }
                      >
                        {pos.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {/* Tab 4: Free AI Restyle (Img2Img) */}
            {activeTab === 'ai' && (
              <div className="space-y-4">
                <p className="text-xs hepo-text-muted leading-relaxed">{t.editorAiDesc}</p>

                <textarea
                  rows={3}
                  value={aiPrompt}
                  onChange={(e) => setAiPrompt(e.target.value)}
                  placeholder={t.editorAiPlaceholder}
                  className="w-full rounded-xl border hepo-border bg-transparent px-3.5 py-2.5 text-sm resize-none focus:outline-none focus:ring-2 focus:ring-[var(--accent-red)]"
                />

                <div className="space-y-2">
                  <span className="block text-xs font-medium hepo-text-muted">
                    {t.editorAiStrength}
                  </span>
                  <div className="grid grid-cols-3 gap-2">
                    {(
                      [
                        { value: 0.35, label: t.editorAiStrengthSubtle },
                        { value: 0.55, label: t.editorAiStrengthBalanced },
                        { value: 0.75, label: t.editorAiStrengthCreative },
                      ] as const
                    ).map((opt) => (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() => setAiStrength(opt.value)}
                        className={`py-2 rounded-lg text-xs font-medium border transition-colors ${
                          aiStrength === opt.value
                            ? 'text-white border-transparent'
                            : 'hepo-card hover:border-[var(--accent-red)]'
                        }`}
                        style={
                          aiStrength === opt.value
                            ? { backgroundColor: 'var(--accent-red)' }
                            : undefined
                        }
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-2">
                  <span className="block text-xs font-medium hepo-text-muted">
                    {t.stylePresetLabel}
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    {styleKeys.map((key) => (
                      <button
                        key={key}
                        type="button"
                        onClick={() => setAiStyle(key)}
                        className={`px-2.5 py-1 rounded-lg text-xs font-medium border transition-colors ${
                          aiStyle === key
                            ? 'text-white border-transparent'
                            : 'hepo-card hover:border-[var(--accent-red)]'
                        }`}
                        style={
                          aiStyle === key
                            ? { backgroundColor: 'var(--accent-red)' }
                            : undefined
                        }
                      >
                        {t.stylePresets[key]}
                      </button>
                    ))}
                  </div>
                </div>

                {isAiProcessing ? (
                  <button
                    type="button"
                    onClick={stopAiRestyle}
                    className="w-full py-2.5 px-4 rounded-xl border border-red-500/50 text-red-600 dark:text-red-400 text-sm font-medium inline-flex items-center justify-center gap-2"
                  >
                    <Square className="w-4 h-4" />
                    <span>{t.cancelGeneration}</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={aiPrompt.trim().length < 3}
                    onClick={() => void handleRunAiRestyle()}
                    className="w-full py-2.5 px-4 rounded-xl text-sm font-semibold hepo-crimson-btn inline-flex items-center justify-center gap-2 disabled:opacity-40"
                  >
                    <ImagePlus className="w-4 h-4" />
                    <span>{t.editorAiRunBtn}</span>
                  </button>
                )}

                {aiError && (
                  <div className="p-3 rounded-xl border border-red-500/40 bg-red-500/10 text-red-600 dark:text-red-400 text-xs">
                    {aiError}
                  </div>
                )}
              </div>
            )}

            {/* Action Bar */}
            <div className="pt-3 border-t hepo-border flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={resetAllSettings}
                className="px-3 py-2 rounded-xl hepo-elevated text-xs font-medium inline-flex items-center gap-1.5 hover:border-[var(--accent-red)]"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>{t.editorResetAll}</span>
              </button>

              {undoStack.length > 0 && (
                <button
                  type="button"
                  onClick={handleUndoAi}
                  className="px-3 py-2 rounded-xl hepo-elevated text-xs font-medium inline-flex items-center gap-1.5 hover:border-[var(--accent-red)]"
                >
                  <Undo2 className="w-3.5 h-3.5" />
                  <span>{t.editorUndoAi}</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="px-3 py-2 rounded-xl hepo-elevated text-xs font-medium inline-flex items-center gap-1.5 hover:border-[var(--accent-red)] ms-auto"
              >
                <Upload className="w-3.5 h-3.5" />
                <span>{t.editorChangePhoto}</span>
              </button>
            </div>
          </section>

          {/* Canvas Preview & Export Column */}
          <section className="lg:col-span-7 rounded-2xl hepo-card overflow-hidden">
            <div className="px-4 py-3 border-b hepo-border flex flex-wrap items-center justify-between gap-3">
              <button
                type="button"
                onClick={() => setCompareOriginal((v) => !v)}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium inline-flex items-center gap-1.5 border transition-colors ${
                  compareOriginal ? 'text-white border-transparent' : 'hepo-elevated'
                }`}
                style={
                  compareOriginal ? { backgroundColor: 'var(--accent-red)' } : undefined
                }
              >
                <Eye className="w-3.5 h-3.5" />
                <span>{t.editorCompareHold}</span>
              </button>

              <div className="flex items-center gap-2 ms-auto">
                <select
                  value={exportFormat}
                  onChange={(e) => setExportFormat(e.target.value as ExportFormat)}
                  aria-label={t.editorDownloadFormat}
                  className="rounded-lg border hepo-border bg-transparent px-2.5 py-1.5 text-xs font-medium focus:outline-none focus:ring-2 focus:ring-[var(--accent-red)]"
                >
                  <option value="image/png" className="text-black">
                    PNG
                  </option>
                  <option value="image/jpeg" className="text-black">
                    JPEG
                  </option>
                  <option value="image/webp" className="text-black">
                    WEBP
                  </option>
                </select>

                <button
                  type="button"
                  onClick={handleDownload}
                  className="px-4 py-1.5 rounded-xl hepo-crimson-btn text-xs font-semibold inline-flex items-center gap-1.5"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>{t.downloadImage}</span>
                </button>
              </div>
            </div>

            <div className="relative bg-[var(--bg-secondary)] p-4 flex items-center justify-center min-h-[380px] sm:min-h-[460px]">
              <canvas
                ref={previewCanvasRef}
                className="max-w-full max-h-[540px] object-contain rounded-lg shadow-sm"
              />

              {isAiProcessing && (
                <div className="absolute inset-0 backdrop-blur-sm bg-[var(--bg-primary)]/75 flex flex-col items-center justify-center text-center p-6 space-y-3">
                  <KineticCrimsonEmblem size={60} spinning />
                  <p className="text-sm font-semibold">{t.editorAiProcessing}</p>
                  {aiQueueInfo && (
                    <p className="text-xs hepo-text-muted tabular-nums">
                      {t.queuePositionLabel}: {aiQueueInfo.queuePosition} · {t.estimatedWaitLabel}:{' '}
                      {aiQueueInfo.waitTimeSeconds}s
                    </p>
                  )}
                </div>
              )}
            </div>
          </section>
        </div>
      )}
    </div>
  );
};
