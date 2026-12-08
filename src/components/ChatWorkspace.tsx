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
  FileDown,
  FileText,
  History,
  Image as ImageIcon,
  Loader2,
  Mic,
  Paperclip,
  Plus,
  RotateCcw,
  Search,
  Send,
  Square,
  Trash2,
  Volume2,
  X,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { getTranslations, type AiStyle } from '../i18n/translations';
import { authedFetch } from '../services/apiClient';
import { exportDocument, type DocumentExportFormat } from '../utils/documentExport';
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

type AiProviderChoice = 'auto' | 'gemini' | 'groq' | 'openai' | 'deepseek';

interface AiCapabilities {
  geminiConfigured: boolean;
  groqConfigured: boolean;
  openaiConfigured: boolean;
  deepseekConfigured: boolean;
  anyConfigured: boolean;
  supportsVision: boolean;
}

interface PendingAttachment {
  id: string;
  name: string;
  mimeType: string;
  sizeBytes: number;
  base64Data: string;
  previewUrl?: string;
  kind: 'image' | 'audio' | 'file';
}

const MAX_FILES = 4;
const MAX_FILE_BYTES = 6 * 1024 * 1024;
const ACCEPTED_FILE_INPUT =
  'image/png,image/jpeg,image/webp,image/gif,audio/*,.mp3,.wav,.webm,.ogg,.m4a,.aac,.flac,application/pdf,.txt,.md,.csv,.json,.xml,.html,.htm,.css,.js,.jsx,.ts,.tsx,.py,.java,.c,.cpp,.h,.go,.rs,.sql,.yaml,.yml,.log';

const AUDIO_EXT_ALLOWLIST = new Set([
  '.mp3',
  '.wav',
  '.webm',
  '.ogg',
  '.m4a',
  '.aac',
  '.flac',
]);

const TEXT_EXT_ALLOWLIST = new Set([
  '.txt',
  '.md',
  '.csv',
  '.json',
  '.xml',
  '.html',
  '.htm',
  '.css',
  '.js',
  '.jsx',
  '.ts',
  '.tsx',
  '.py',
  '.java',
  '.c',
  '.cpp',
  '.h',
  '.go',
  '.rs',
  '.sql',
  '.yaml',
  '.yml',
  '.log',
]);

function readFileAsBase64(file: File): Promise<{ base64Data: string; dataUrl: string }> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = typeof reader.result === 'string' ? reader.result : '';
      const commaIdx = dataUrl.indexOf(',');
      if (commaIdx === -1) {
        reject(new Error('Failed to encode attached file.'));
        return;
      }
      resolve({
        base64Data: dataUrl.slice(commaIdx + 1),
        dataUrl,
      });
    };
    reader.onerror = () => reject(new Error(`Unable to read "${file.name}".`));
    reader.readAsDataURL(file);
  });
}

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function inferMimeType(file: File): string {
  if (file.type) return file.type;
  const lower = file.name.toLowerCase();
  if (lower.endsWith('.pdf')) return 'application/pdf';
  if (lower.endsWith('.json')) return 'application/json';
  if (lower.endsWith('.csv')) return 'text/csv';
  if (lower.endsWith('.md')) return 'text/markdown';
  if (lower.endsWith('.mp3')) return 'audio/mp3';
  if (lower.endsWith('.wav')) return 'audio/wav';
  if (lower.endsWith('.webm')) return 'audio/webm';
  if (lower.endsWith('.ogg')) return 'audio/ogg';
  if (lower.endsWith('.m4a')) return 'audio/mp4';
  if (lower.endsWith('.aac')) return 'audio/aac';
  if (lower.endsWith('.flac')) return 'audio/flac';
  return 'text/plain';
}

function formatRecordingTimer(totalSeconds: number): string {
  const mins = Math.floor(totalSeconds / 60);
  const secs = totalSeconds % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

function isRetryableClientError(err: unknown): boolean {
  const raw = err instanceof Error ? err.message : String(err ?? '');
  const upper = raw.toUpperCase();
  return (
    upper.includes('503') ||
    upper.includes('502') ||
    upper.includes('504') ||
    upper.includes('500') ||
    upper.includes('UNAVAILABLE') ||
    upper.includes('HIGH DEMAND') ||
    upper.includes('OVERLOADED') ||
    upper.includes('FAILED TO FETCH') ||
    upper.includes('NETWORK') ||
    upper.includes('شلوغ') ||
    upper.includes('موقت')
  );
}

function formatClientFriendlyError(
  err: unknown,
  messages: {
    chatErrorUnavailable: string;
    chatErrorRateLimit: string;
    chatErrorGeneric: string;
  }
): string {
  const raw = err instanceof Error ? err.message : String(err ?? '');
  const upper = raw.toUpperCase();

  if (
    upper.includes('429') ||
    upper.includes('RESOURCE_EXHAUSTED') ||
    upper.includes('RATE LIMIT')
  ) {
    return messages.chatErrorRateLimit;
  }

  if (
    upper.includes('503') ||
    upper.includes('502') ||
    upper.includes('504') ||
    upper.includes('500') ||
    upper.includes('UNAVAILABLE') ||
    upper.includes('HIGH DEMAND') ||
    upper.includes('OVERLOADED')
  ) {
    return messages.chatErrorUnavailable;
  }

  const trimmed = raw.trim();
  const looksRawOrInternal =
    !trimmed ||
    trimmed.startsWith('{') ||
    trimmed.trim().startsWith('<') ||
    trimmed.includes('"error"') ||
    trimmed.includes('Request failed (') ||
    trimmed.length > 220;

  return looksRawOrInternal ? messages.chatErrorGeneric : trimmed;
}

export const ChatWorkspace: React.FC = () => {
  const { user, authReady, locale, preferences, updatePreferences } = useAuth();
  const t = getTranslations(locale);

  const [conversations, setConversations] = useState<ConversationRecord[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [messages, setMessages] = useState<ChatMessageRecord[]>([]);
  const [syncState, setSyncState] = useState<SyncState>('idle');
  const [isOnline, setIsOnline] = useState(
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [searchQuery, setSearchQuery] = useState('');
  const [input, setInput] = useState('');
  const [provider, setProvider] = useState<AiProviderChoice>('auto');
  const [capabilities, setCapabilities] = useState<AiCapabilities | null>(null);
  const [pendingAttachments, setPendingAttachments] = useState<PendingAttachment[]>([]);
  const [isDragging, setIsDragging] = useState(false);
  const [streamingText, setStreamingText] = useState('');
  const [pendingUserBubble, setPendingUserBubble] = useState<{
    id: string;
    content: string;
    attachmentNames: string[];
  } | null>(null);
  const [isGenerating, setIsGenerating] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameText, setRenameText] = useState('');
  const [chatError, setChatError] = useState<string | null>(null);
  const [mobileHistoryOpen, setMobileHistoryOpen] = useState(false);
  const [isRecording, setIsRecording] = useState(false);
  const [recordingSeconds, setRecordingSeconds] = useState(0);
  const [isTranscribing, setIsTranscribing] = useState(false);
  const [exportingKey, setExportingKey] = useState<string | null>(null);

  const abortRef = useRef<AbortController | null>(null);
  const inFlightRef = useRef(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const lastRetryAttachmentsRef = useRef<PendingAttachment[]>([]);
  const lastFailedTurnRef = useRef<{ prompt: string; attachments: PendingAttachment[] } | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const recordingChunksRef = useRef<Blob[]>([]);
  const recordingTimerRef = useRef<number | null>(null);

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
    let cancelled = false;
    fetch('/api/ai/capabilities')
      .then((r) => (r.ok ? r.json() : null))
      .then((data: AiCapabilities | null) => {
        if (!cancelled && data) {
          setCapabilities(data);
          setProvider((prev) => {
            if (prev === 'groq' && !data.groqConfigured) return 'auto';
            if (prev === 'openai' && !data.openaiConfigured) return 'auto';
            if (prev === 'deepseek' && !data.deepseekConfigured) return 'auto';
            if (prev === 'gemini' && !data.geminiConfigured) return 'auto';
            return prev;
          });
        }
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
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

  const addFiles = async (fileList: FileList | File[]) => {
    const incoming = Array.from(fileList);
    if (incoming.length === 0) return;
    setChatError(null);

    if (pendingAttachments.length + incoming.length > MAX_FILES) {
      setChatError(t.maxFilesLimit);
      return;
    }

    const added: PendingAttachment[] = [];
    for (const file of incoming) {
      if (file.size === 0 || file.size > MAX_FILE_BYTES) {
        setChatError(t.attachmentsTooLarge);
        return;
      }

      const mimeType = inferMimeType(file);
      const cleanMime = mimeType.toLowerCase().split(';')[0].trim();
      const isImage = ['image/png', 'image/jpeg', 'image/webp', 'image/gif'].includes(cleanMime);
      const isPdf = cleanMime === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf');
      const dotIdx = file.name.lastIndexOf('.');
      const ext = dotIdx >= 0 ? file.name.slice(dotIdx).toLowerCase() : '';
      const isAudio = cleanMime.startsWith('audio/') || AUDIO_EXT_ALLOWLIST.has(ext);
      const isText =
        cleanMime.startsWith('text/') ||
        cleanMime === 'application/json' ||
        TEXT_EXT_ALLOWLIST.has(ext);

      if (!isImage && !isAudio && !isPdf && !isText) {
        setChatError(`${t.supportedFilesHint}`);
        return;
      }

      const { base64Data, dataUrl } = await readFileAsBase64(file);
      added.push({
        id: crypto.randomUUID(),
        name: file.name,
        mimeType: cleanMime || mimeType,
        sizeBytes: file.size,
        base64Data,
        previewUrl: isImage ? dataUrl : undefined,
        kind: isImage ? 'image' : isAudio ? 'audio' : 'file',
      });
    }

    setPendingAttachments((prev) => [...prev, ...added].slice(0, MAX_FILES));
  };

  const removePendingAttachment = (id: string) => {
    setPendingAttachments((prev) => prev.filter((item) => item.id !== id));
  };

  useEffect(() => {
    return () => {
      if (recordingTimerRef.current) {
        window.clearInterval(recordingTimerRef.current);
      }
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
        try {
          mediaRecorderRef.current.stop();
        } catch {
          // ignore
        }
      }
      mediaStreamRef.current?.getTracks().forEach((track) => track.stop());
    };
  }, []);

  const blobToBase64 = (blob: Blob): Promise<string> =>
    new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => {
        const res = typeof reader.result === 'string' ? reader.result : '';
        const idx = res.indexOf(',');
        if (idx === -1) {
          reject(new Error('Failed to encode audio recording.'));
          return;
        }
        resolve(res.slice(idx + 1));
      };
      reader.onerror = () => reject(new Error('Failed to read recorded audio.'));
      reader.readAsDataURL(blob);
    });

  const stopVoiceRecording = () => {
    if (recordingTimerRef.current) {
      window.clearInterval(recordingTimerRef.current);
      recordingTimerRef.current = null;
    }
    const recorder = mediaRecorderRef.current;
    if (recorder && recorder.state !== 'inactive') {
      recorder.stop();
    }
    setIsRecording(false);
  };

  const startVoiceRecording = async () => {
    if (isRecording) {
      stopVoiceRecording();
      return;
    }
    if (
      typeof navigator === 'undefined' ||
      !navigator.mediaDevices?.getUserMedia ||
      typeof MediaRecorder === 'undefined'
    ) {
      setChatError(t.micUnsupportedError);
      return;
    }

    setChatError(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      mediaStreamRef.current = stream;

      const preferredTypes = [
        'audio/webm;codecs=opus',
        'audio/webm',
        'audio/mp4',
        'audio/ogg;codecs=opus',
      ];
      const chosenType = preferredTypes.find((type) => MediaRecorder.isTypeSupported(type));
      const recorder = chosenType
        ? new MediaRecorder(stream, { mimeType: chosenType })
        : new MediaRecorder(stream);

      recordingChunksRef.current = [];
      mediaRecorderRef.current = recorder;

      recorder.ondataavailable = (event) => {
        if (event.data && event.data.size > 0) {
          recordingChunksRef.current.push(event.data);
        }
      };

      recorder.onstop = async () => {
        mediaStreamRef.current?.getTracks().forEach((track) => track.stop());
        mediaStreamRef.current = null;

        const recordedMime = recorder.mimeType || 'audio/webm';
        const blob = new Blob(recordingChunksRef.current, { type: recordedMime });
        recordingChunksRef.current = [];
        setRecordingSeconds(0);

        if (blob.size < 400) return;
        if (blob.size > MAX_FILE_BYTES) {
          setChatError(t.attachmentsTooLarge);
          return;
        }

        setIsTranscribing(true);
        try {
          const base64Data = await blobToBase64(blob);
          const resp = await authedFetch('/api/audio/transcribe', {
            method: 'POST',
            body: JSON.stringify({
              audioBase64: base64Data,
              mimeType: recordedMime,
              language: locale,
            }),
          });
          const data = (await resp.json().catch(() => ({}))) as {
            text?: string;
            error?: string;
          };
          if (!resp.ok || !data.text) {
            throw new Error(data.error || 'Unable to transcribe audio.');
          }

          setInput((prev) => {
            const trimmedPrev = prev.trim();
            return trimmedPrev ? `${trimmedPrev} ${data.text}` : data.text!;
          });
          textareaRef.current?.focus();
        } catch (err) {
          setChatError(err instanceof Error ? err.message : 'Unable to transcribe audio.');
        } finally {
          setIsTranscribing(false);
        }
      };

      recorder.start();
      setIsRecording(true);
      setRecordingSeconds(0);
      recordingTimerRef.current = window.setInterval(() => {
        setRecordingSeconds((prev) => {
          if (prev >= 120) {
            stopVoiceRecording();
            return prev;
          }
          return prev + 1;
        });
      }, 1000);
    } catch {
      mediaStreamRef.current?.getTracks().forEach((track) => track.stop());
      mediaStreamRef.current = null;
      setIsRecording(false);
      setChatError(t.micPermissionError);
    }
  };

  const handleExportDocument = async (
    key: string,
    format: DocumentExportFormat,
    title: string,
    content: string
  ) => {
    setExportingKey(key);
    setChatError(null);
    try {
      await exportDocument({ format, title, content });
    } catch (err) {
      setChatError(err instanceof Error ? err.message : t.exportFailed);
    } finally {
      setExportingKey(null);
    }
  };

  const handleExportConversation = async (format: DocumentExportFormat) => {
    if (messages.length === 0) return;
    const activeConv = conversations.find((c) => c.id === activeId);
    const title = activeConv?.title || t.brand;
    const userLabel = locale === 'fa' ? 'کاربر' : 'User';
    const assistantLabel = 'HEPORANAZI';
    const compiled = messages
      .map(
        (m) =>
          `## ${m.role === 'user' ? userLabel : assistantLabel}\n\n${m.content}`
      )
      .join('\n\n---\n\n');
    await handleExportDocument(`conv-${format}`, format, title, compiled);
  };

  const sendPrompt = async (
    promptText: string,
    reuseLastUser = false,
    explicitAttachments?: PendingAttachment[]
  ) => {
    const attachmentsToSend = explicitAttachments ?? pendingAttachments;
    const rawTrimmed = promptText.trim();
    if (!user || inFlightRef.current || isGenerating) return;
    if (!rawTrimmed && attachmentsToSend.length === 0) return;

    const cleanText = rawTrimmed || t.defaultFilePrompt;
    const hasImages = attachmentsToSend.some((a) => a.kind === 'image');
    const hasAudio = attachmentsToSend.some((a) => a.kind === 'audio');

    if (
      (provider === 'deepseek' || provider === 'groq') &&
      (hasImages || hasAudio)
    ) {
      setChatError(t.visionRequiresOpenAI);
      return;
    }
    if (provider === 'openai' && hasAudio) {
      setChatError(t.visionRequiresOpenAI);
      return;
    }

    // Lock synchronously before any async Firestore or fetch call so no message is ever double-sent or silently dropped
    inFlightRef.current = true;
    const controller = new AbortController();
    abortRef.current = controller;
    setIsGenerating(true);
    setStreamingText('');
    setChatError(null);
    lastRetryAttachmentsRef.current = attachmentsToSend;
    lastFailedTurnRef.current = { prompt: cleanText, attachments: attachmentsToSend };
    if (!reuseLastUser && !explicitAttachments) {
      setInput('');
      setPendingAttachments([]);
    }

    const existingConvId = activeId;
    const targetConvId =
      existingConvId || crypto.randomUUID().replace(/[^a-zA-Z0-9_-]/g, '');
    const isFresh = !existingConvId || messages.length === 0;
    const titleSeed = rawTrimmed || attachmentsToSend[0]?.name || cleanText;

    if (!existingConvId) {
      setActiveId(targetConvId);
    }

    const attachmentNames = attachmentsToSend.map((a) => a.name);
    const userMsgId = crypto.randomUUID().replace(/[^a-zA-Z0-9_-]/g, '');
    if (!reuseLastUser) {
      setPendingUserBubble({
        id: userMsgId,
        content: cleanText,
        attachmentNames,
      });
    }

    // Snapshot conversation history synchronously BEFORE background Firestore writes mutate local cache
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
    const historyContext = [...completedTurns, { role: 'user' as const, content: cleanText }];

    // Persist conversation & user message concurrently so Firestore latency NEVER delays or drops the AI request
    const persistUserPromise: Promise<boolean> = (async () => {
      try {
        setSyncState(isOnline ? 'saving' : 'offline');
        if (!existingConvId) {
          await createConversation(user.uid, targetConvId, titleSeed.slice(0, 80));
        } else if (isFresh) {
          await renameConversation(user.uid, targetConvId, titleSeed.slice(0, 80));
        }

        if (!reuseLastUser) {
          await saveMessageIdempotent(user.uid, targetConvId, userMsgId, {
            role: 'user',
            content: cleanText,
            style: preferences.aiStyle,
            attachmentNames,
          });
        }
        setSyncState(isOnline ? 'saved' : 'offline');
        return true;
      } catch {
        setSyncState(isOnline ? 'failed' : 'offline');
        return false;
      }
    })();

    let accumulated = '';
    try {
      const requestBody = JSON.stringify({
        messages: historyContext,
        attachments: attachmentsToSend.map((a) => ({
          name: a.name,
          mimeType: a.mimeType,
          base64Data: a.base64Data,
        })),
        provider,
        style: preferences.aiStyle,
        language: locale,
      });

      const maxClientAttempts = 2;
      for (let clientAttempt = 0; clientAttempt < maxClientAttempts; clientAttempt++) {
        try {
          const resp = await authedFetch('/api/chat/stream', {
            method: 'POST',
            signal: controller.signal,
            body: requestBody,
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

          if (!accumulated.trim() && !controller.signal.aborted) {
            throw new Error('503 Empty response stream');
          }
          break;
        } catch (attemptErr) {
          const isAbort = (attemptErr as Error)?.name === 'AbortError' || controller.signal.aborted;
          const canRetry =
            !isAbort &&
            !accumulated.trim() &&
            clientAttempt < maxClientAttempts - 1 &&
            isRetryableClientError(attemptErr);

          if (!canRetry) {
            throw attemptErr;
          }

          await new Promise<void>((resolve, reject) => {
            const timer = setTimeout(resolve, 1400);
            controller.signal.addEventListener(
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

      await persistUserPromise;

      if (accumulated.trim()) {
        const assistantMsgId = crypto.randomUUID().replace(/[^a-zA-Z0-9_-]/g, '');
        setSyncState(isOnline ? 'saving' : 'offline');
        try {
          await saveMessageIdempotent(user.uid, targetConvId, assistantMsgId, {
            role: 'assistant',
            content: accumulated,
            style: preferences.aiStyle,
          });
          setSyncState(isOnline ? 'saved' : 'offline');
        } catch {
          setMessages((prev) =>
            prev.some((m) => m.id === assistantMsgId)
              ? prev
              : [
                  ...prev,
                  {
                    id: assistantMsgId,
                    ownerId: user.uid,
                    conversationId: targetConvId,
                    role: 'assistant',
                    content: accumulated,
                    style: preferences.aiStyle,
                  },
                ]
          );
          setSyncState(isOnline ? 'failed' : 'offline');
        }
        lastRetryAttachmentsRef.current = [];
        lastFailedTurnRef.current = null;
      } else if (!controller.signal.aborted) {
        setChatError(t.chatErrorUnavailable);
      }
    } catch (err) {
      await persistUserPromise;
      if ((err as Error).name === 'AbortError') {
        if (accumulated.trim()) {
          const stoppedId = crypto.randomUUID().replace(/[^a-zA-Z0-9_-]/g, '');
          await saveMessageIdempotent(user.uid, targetConvId, stoppedId, {
            role: 'assistant',
            content: `${accumulated}\n\n_[Stopped]_`,
            style: preferences.aiStyle,
          }).catch(() => undefined);
          lastFailedTurnRef.current = null;
        }
      } else {
        setChatError(formatClientFriendlyError(err, t));
      }
    } finally {
      inFlightRef.current = false;
      setPendingUserBubble(null);
      setIsGenerating(false);
      setStreamingText('');
      abortRef.current = null;
    }
  };

  const handleStop = () => {
    abortRef.current?.abort();
  };

  const handleRegenerate = () => {
    if (lastFailedTurnRef.current) {
      void sendPrompt(
        lastFailedTurnRef.current.prompt,
        true,
        lastFailedTurnRef.current.attachments
      );
      return;
    }
    const lastUserMsg = [...messages].reverse().find((m) => m.role === 'user');
    if (lastUserMsg) {
      void sendPrompt(lastUserMsg.content, true, lastRetryAttachmentsRef.current);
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
    locale === 'fa'
      ? [
          'یک گزارش حرفه‌ای قابل دانلود به صورت Word و PDF درباره هوش مصنوعی در پزشکی بنویس.',
          'تفاوت یادگیری نظارت‌شده و بدون نظارت چیست؟',
          'این کد تایپ‌اسکریپت را بررسی و بهینه کن.',
        ]
      : [
          'Write a structured report on AI in healthcare ready to export as Word or PDF.',
          'Explain the difference between supervised and unsupervised learning.',
          'Derive the quadratic formula step by step in LaTeX.',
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

            <div className="flex flex-wrap items-center gap-2">
              {messages.length > 0 && (
                <div className="flex items-center gap-1 border hepo-border rounded-lg px-2 py-1 hepo-elevated">
                  <FileDown className="w-3.5 h-3.5 text-[var(--accent-red)]" />
                  <span className="text-[11px] hepo-text-muted hidden sm:inline">
                    {t.exportChatLabel}:
                  </span>
                  {(['pdf', 'docx'] as const).map((fmt) => {
                    const key = `conv-${fmt}`;
                    return (
                      <button
                        key={fmt}
                        type="button"
                        disabled={exportingKey === key}
                        onClick={() => void handleExportConversation(fmt)}
                        className="text-[11px] font-semibold px-1.5 py-0.5 rounded hover:bg-[var(--accent-red)] hover:text-white transition-colors disabled:opacity-50"
                      >
                        {exportingKey === key ? '...' : fmt === 'docx' ? t.exportWord : t.exportPdf}
                      </button>
                    );
                  })}
                </div>
              )}

              <select
                aria-label={t.providerLabel}
                value={provider}
                onChange={(e) => setProvider(e.target.value as AiProviderChoice)}
                className="text-xs px-3 py-1.5 rounded-lg hepo-elevated font-medium focus:outline-none"
              >
                <option
                  value="auto"
                  className="bg-white text-slate-900 dark:bg-slate-900 dark:text-slate-100"
                >
                  {t.providerAuto}
                </option>
                {(!capabilities || capabilities.geminiConfigured) && (
                  <option
                    value="gemini"
                    className="bg-white text-slate-900 dark:bg-slate-900 dark:text-slate-100"
                  >
                    {t.providerGemini}
                  </option>
                )}
                {capabilities?.groqConfigured && (
                  <option
                    value="groq"
                    className="bg-white text-slate-900 dark:bg-slate-900 dark:text-slate-100"
                  >
                    {t.providerGroq}
                  </option>
                )}
                {capabilities?.openaiConfigured && (
                  <option
                    value="openai"
                    className="bg-white text-slate-900 dark:bg-slate-900 dark:text-slate-100"
                  >
                    {t.providerOpenAI}
                  </option>
                )}
                {capabilities?.deepseekConfigured && (
                  <option
                    value="deepseek"
                    className="bg-white text-slate-900 dark:bg-slate-900 dark:text-slate-100"
                  >
                    {t.providerDeepSeek}
                  </option>
                )}
              </select>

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

          {capabilities && !capabilities.anyConfigured && (
            <div className="px-4 py-2.5 border-b hepo-border bg-amber-500/10 text-amber-500 text-xs flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>{t.noApiKeyConfigured}</span>
            </div>
          )}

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
                    {msg.attachmentNames && msg.attachmentNames.length > 0 && (
                      <div className="flex flex-wrap gap-1.5 mb-2">
                        {msg.attachmentNames.map((fileName, idx) => (
                          <span
                            key={`${msg.id}-att-${idx}`}
                            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border hepo-border text-xs hepo-text-muted"
                          >
                            <Paperclip className="w-3 h-3" />
                            <span className="truncate max-w-[180px]">{fileName}</span>
                          </span>
                        ))}
                      </div>
                    )}

                    <div className="hepo-prose">
                      <ReactMarkdown
                        remarkPlugins={[remarkGfm, remarkMath]}
                        rehypePlugins={[rehypeKatex]}
                      >
                        {msg.content}
                      </ReactMarkdown>
                    </div>

                    {msg.role === 'assistant' && (
                      <div className="mt-3 pt-2 border-t hepo-border flex flex-wrap items-center justify-between gap-3 text-xs hepo-text-muted">
                        <div className="flex items-center gap-4">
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

                        <div className="flex items-center gap-1.5">
                          <FileDown className="w-3.5 h-3.5 text-[var(--accent-red)]" />
                          {(
                            [
                              ['pdf', t.exportPdf],
                              ['docx', t.exportWord],
                              ['html', t.exportHtml],
                              ['txt', t.exportTxt],
                            ] as Array<[DocumentExportFormat, string]>
                          ).map(([fmt, label]) => {
                            const key = `${msg.id}-${fmt}`;
                            const activeConvTitle =
                              conversations.find((c) => c.id === activeId)?.title || t.brand;
                            return (
                              <button
                                key={fmt}
                                type="button"
                                disabled={exportingKey === key}
                                onClick={() =>
                                  void handleExportDocument(key, fmt, activeConvTitle, msg.content)
                                }
                                className="px-2 py-0.5 rounded border hepo-border text-[11px] font-medium hover:border-[var(--accent-red)] hover:text-[var(--accent-red)] transition-colors disabled:opacity-50"
                              >
                                {exportingKey === key ? '...' : label}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              ))
            )}

            {pendingUserBubble &&
              !messages.some((m) => m.id === pendingUserBubble.id) && (
                <div className="flex flex-col items-end">
                  <div className="max-w-3xl rounded-2xl px-4 py-3 text-sm leading-relaxed border hepo-border hepo-elevated">
                    {pendingUserBubble.attachmentNames.length > 0 && (
                      <div className="flex flex-wrap gap-1.5 mb-2">
                        {pendingUserBubble.attachmentNames.map((fileName, idx) => (
                          <span
                            key={`pending-att-${idx}`}
                            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border hepo-border text-xs hepo-text-muted"
                          >
                            <Paperclip className="w-3 h-3" />
                            <span className="truncate max-w-[180px]">{fileName}</span>
                          </span>
                        ))}
                      </div>
                    )}
                    <div className="hepo-prose whitespace-pre-wrap">{pendingUserBubble.content}</div>
                  </div>
                </div>
              )}

            {isGenerating && !streamingText && (
              <div className="flex flex-col items-start">
                <div
                  className="rounded-2xl px-4 py-3 text-xs sm:text-sm border hepo-surface-secondary inline-flex items-center gap-2 hepo-text-muted"
                  style={{ borderColor: 'var(--accent-blue)' }}
                >
                  <Loader2 className="w-4 h-4 animate-spin text-[var(--accent-red)]" />
                  <span>{t.generatingResponse}</span>
                </div>
              </div>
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

          <footer
            className={`p-3 sm:p-4 border-t hepo-border transition-colors ${
              isDragging ? 'bg-[rgba(220,38,38,0.06)]' : ''
            }`}
            onDragOver={(e) => {
              e.preventDefault();
              setIsDragging(true);
            }}
            onDragLeave={() => setIsDragging(false)}
            onDrop={(e) => {
              e.preventDefault();
              setIsDragging(false);
              if (e.dataTransfer.files?.length) {
                void addFiles(e.dataTransfer.files);
              }
            }}
          >
            {pendingAttachments.length > 0 && (
              <div className="flex flex-wrap gap-2 mb-2.5">
                {pendingAttachments.map((att) => (
                  <div
                    key={att.id}
                    className="flex items-center gap-2 px-2.5 py-1.5 rounded-xl border hepo-border hepo-elevated text-xs max-w-[240px]"
                  >
                    {att.previewUrl ? (
                      <img
                        src={att.previewUrl}
                        alt={att.name}
                        className="w-8 h-8 rounded-lg object-cover shrink-0"
                      />
                    ) : att.kind === 'audio' ? (
                      <Volume2 className="w-4 h-4 shrink-0" style={{ color: 'var(--accent-red)' }} />
                    ) : (
                      <FileText className="w-4 h-4 shrink-0" style={{ color: 'var(--accent-blue)' }} />
                    )}
                    <div className="min-w-0 flex-1">
                      <div className="truncate font-medium">{att.name}</div>
                      <div className="text-[10px] hepo-text-muted tabular-nums">
                        {formatFileSize(att.sizeBytes)}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => removePendingAttachment(att.id)}
                      className="p-1 rounded hover:bg-black/10 dark:hover:bg-white/10"
                      aria-label={`Remove ${att.name}`}
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}

            {(isRecording || isTranscribing) && (
              <div className="mb-2.5 px-3 py-2 rounded-xl border border-red-500/30 bg-red-500/5 text-xs flex items-center justify-between gap-3">
                <div className="flex items-center gap-2 font-medium text-[var(--accent-red)]">
                  {isTranscribing ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      <span>{t.transcribingVoice}</span>
                    </>
                  ) : (
                    <>
                      <span className="w-2 h-2 rounded-full bg-red-600 animate-pulse" />
                      <span className="tabular-nums">
                        {formatRecordingTimer(recordingSeconds)}
                      </span>
                    </>
                  )}
                </div>
                {isRecording && (
                  <button
                    type="button"
                    onClick={stopVoiceRecording}
                    className="px-2.5 py-1 rounded-lg bg-red-600 text-white text-[11px] font-semibold"
                  >
                    {t.stopRecording}
                  </button>
                )}
              </div>
            )}

            <input
              ref={fileInputRef}
              type="file"
              multiple
              accept={ACCEPTED_FILE_INPUT}
              className="hidden"
              onChange={(e) => {
                if (e.target.files?.length) {
                  void addFiles(e.target.files);
                }
                e.target.value = '';
              }}
            />

            <form
              onSubmit={(e) => {
                e.preventDefault();
                void sendPrompt(input);
              }}
              className="flex items-end gap-2"
            >
              <button
                type="button"
                disabled={isGenerating || pendingAttachments.length >= MAX_FILES}
                onClick={() => fileInputRef.current?.click()}
                title={t.supportedFilesHint}
                aria-label={t.attachFiles}
                className="p-2.5 rounded-xl hepo-elevated text-sm disabled:opacity-40 min-h-[44px] min-w-[44px] inline-flex items-center justify-center"
              >
                {pendingAttachments.some((a) => a.kind === 'image') ? (
                  <ImageIcon className="w-4 h-4" style={{ color: 'var(--accent-blue)' }} />
                ) : pendingAttachments.some((a) => a.kind === 'audio') ? (
                  <Volume2 className="w-4 h-4" style={{ color: 'var(--accent-red)' }} />
                ) : (
                  <Paperclip className="w-4 h-4" />
                )}
              </button>

              <button
                type="button"
                disabled={isGenerating || isTranscribing}
                onClick={() => void startVoiceRecording()}
                title={isRecording ? t.stopRecording : t.recordVoice}
                aria-label={isRecording ? t.stopRecording : t.recordVoice}
                className={`p-2.5 rounded-xl text-sm disabled:opacity-40 min-h-[44px] min-w-[44px] inline-flex items-center justify-center transition-colors ${
                  isRecording
                    ? 'bg-red-600 text-white border border-red-600'
                    : 'hepo-elevated hover:border-[var(--accent-red)]'
                }`}
              >
                {isTranscribing ? (
                  <Loader2 className="w-4 h-4 animate-spin text-[var(--accent-red)]" />
                ) : isRecording ? (
                  <Square className="w-4 h-4" />
                ) : (
                  <Mic className="w-4 h-4 text-[var(--accent-red)]" />
                )}
              </button>

              <textarea
                ref={textareaRef}
                rows={2}
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onPaste={(e) => {
                  const files = e.clipboardData?.files;
                  if (files && files.length > 0) {
                    e.preventDefault();
                    void addFiles(files);
                  }
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
                    e.preventDefault();
                    void sendPrompt(e.currentTarget.value);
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
                  disabled={!input.trim() && pendingAttachments.length === 0}
                  className="px-4 py-2.5 rounded-xl text-white text-sm font-medium inline-flex items-center gap-1.5 disabled:opacity-40 min-h-[44px]"
                  style={{ backgroundColor: 'var(--accent-blue)' }}
                >
                  <Send className="w-4 h-4" />
                  <span className="hidden sm:inline">{t.send}</span>
                </button>
              )}
            </form>
            <p className="text-[11px] hepo-text-muted mt-2 text-center">
              {t.aiDisclaimer} · {t.supportedFilesHint}
            </p>
          </footer>
        </section>
      </div>
    </div>
  );
};
