import path from 'node:path';
import { extractText, getDocumentProxy } from 'unpdf';

export interface IncomingAttachment {
  name: string;
  mimeType: string;
  base64Data: string;
}

export interface ProcessedImageAttachment {
  kind: 'image';
  name: string;
  mimeType: string;
  base64Data: string;
  dataUrl: string;
}

export interface ProcessedTextAttachment {
  kind: 'text';
  name: string;
  mimeType: string;
  extractedText: string;
  truncated: boolean;
}

export interface ProcessedAudioAttachment {
  kind: 'audio';
  name: string;
  mimeType: string;
  base64Data: string;
}

export type ProcessedAttachment =
  | ProcessedImageAttachment
  | ProcessedTextAttachment
  | ProcessedAudioAttachment;

const MAX_FILE_BYTES = 6 * 1024 * 1024; // 6 MB per attachment
const MAX_EXTRACTED_CHARS = 28000;

const IMAGE_MIME_TYPES = new Set([
  'image/png',
  'image/jpeg',
  'image/webp',
  'image/gif',
]);

const AUDIO_MIME_MAP: Record<string, string> = {
  'audio/webm': 'audio/webm',
  'audio/ogg': 'audio/ogg',
  'audio/wav': 'audio/wav',
  'audio/x-wav': 'audio/wav',
  'audio/wave': 'audio/wav',
  'audio/mpeg': 'audio/mp3',
  'audio/mp3': 'audio/mp3',
  'audio/mp4': 'audio/mp4',
  'audio/m4a': 'audio/mp4',
  'audio/x-m4a': 'audio/mp4',
  'audio/aac': 'audio/aac',
  'audio/flac': 'audio/flac',
};

const AUDIO_EXT_MIME_MAP: Record<string, string> = {
  '.webm': 'audio/webm',
  '.ogg': 'audio/ogg',
  '.wav': 'audio/wav',
  '.mp3': 'audio/mp3',
  '.m4a': 'audio/mp4',
  '.mp4': 'audio/mp4',
  '.aac': 'audio/aac',
  '.flac': 'audio/flac',
};

const TEXT_MIME_TYPES = new Set([
  'text/plain',
  'text/markdown',
  'text/csv',
  'text/html',
  'text/css',
  'text/javascript',
  'application/json',
  'application/xml',
  'text/xml',
  'application/javascript',
  'application/typescript',
  'application/x-yaml',
  'text/yaml',
]);

const TEXT_EXTENSIONS = new Set([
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
  '.env',
]);

function sanitizeFilename(rawName: string): string {
  const base = path.basename(rawName || 'file').replace(/[\r\n\t\0<>:"/\\|?*]/g, '_');
  return base.slice(0, 120) || 'file';
}

function matchesImageSignature(buf: Buffer, mimeType: string): boolean {
  if (buf.length < 4) return false;
  if (mimeType === 'image/png') {
    return buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47;
  }
  if (mimeType === 'image/jpeg') {
    return buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff;
  }
  if (mimeType === 'image/gif') {
    return buf.subarray(0, 4).toString('ascii') === 'GIF8';
  }
  if (mimeType === 'image/webp') {
    return (
      buf.length >= 12 &&
      buf.subarray(0, 4).toString('ascii') === 'RIFF' &&
      buf.subarray(8, 12).toString('ascii') === 'WEBP'
    );
  }
  return false;
}

export function normalizeAudioMimeType(rawMime: string, filename?: string): string | null {
  const cleanMime = (rawMime || '').toLowerCase().split(';')[0].trim();
  if (AUDIO_MIME_MAP[cleanMime]) {
    return AUDIO_MIME_MAP[cleanMime];
  }
  if (filename) {
    const ext = path.extname(filename).toLowerCase();
    if (AUDIO_EXT_MIME_MAP[ext]) {
      return AUDIO_EXT_MIME_MAP[ext];
    }
  }
  return null;
}

export async function processAttachments(
  items: IncomingAttachment[]
): Promise<ProcessedAttachment[]> {
  const results: ProcessedAttachment[] = [];

  for (const item of items) {
    const safeName = sanitizeFilename(item.name);
    const mime = (item.mimeType || '').toLowerCase().split(';')[0].trim();
    const cleanBase64 = item.base64Data.replace(/^data:[^;]+;base64,/, '').trim();
    const buf = Buffer.from(cleanBase64, 'base64');

    if (buf.length === 0 || buf.length > MAX_FILE_BYTES) {
      throw new Error(`File "${safeName}" exceeds the 6 MB limit or is empty.`);
    }

    if (IMAGE_MIME_TYPES.has(mime)) {
      if (!matchesImageSignature(buf, mime)) {
        throw new Error(`Image "${safeName}" does not match its declared image format.`);
      }
      const normalizedBase64 = buf.toString('base64');
      results.push({
        kind: 'image',
        name: safeName,
        mimeType: mime,
        base64Data: normalizedBase64,
        dataUrl: `data:${mime};base64,${normalizedBase64}`,
      });
      continue;
    }

    const audioMime = normalizeAudioMimeType(mime, safeName);
    if (audioMime) {
      const normalizedBase64 = buf.toString('base64');
      results.push({
        kind: 'audio',
        name: safeName,
        mimeType: audioMime,
        base64Data: normalizedBase64,
      });
      continue;
    }

    if (mime === 'application/pdf' || safeName.toLowerCase().endsWith('.pdf')) {
      if (buf.subarray(0, 5).toString('ascii') !== '%PDF-') {
        throw new Error(`File "${safeName}" is not a valid PDF document.`);
      }
      const pdf = await getDocumentProxy(new Uint8Array(buf));
      const { text } = await extractText(pdf, { mergePages: true });
      const rawText = (text || '').trim();
      const truncated = rawText.length > MAX_EXTRACTED_CHARS;
      const extractedText = rawText
        ? rawText.slice(0, MAX_EXTRACTED_CHARS)
        : '(No selectable text found in this PDF. It may contain scanned images only.)';

      results.push({
        kind: 'text',
        name: safeName,
        mimeType: 'application/pdf',
        extractedText,
        truncated,
      });
      continue;
    }

    const ext = path.extname(safeName).toLowerCase();
    if (TEXT_MIME_TYPES.has(mime) || TEXT_EXTENSIONS.has(ext)) {
      const decoded = buf.toString('utf8');
      if (decoded.includes('\0')) {
        throw new Error(`File "${safeName}" appears to be binary and cannot be read as text.`);
      }
      const truncated = decoded.length > MAX_EXTRACTED_CHARS;
      results.push({
        kind: 'text',
        name: safeName,
        mimeType: mime || 'text/plain',
        extractedText: decoded.slice(0, MAX_EXTRACTED_CHARS),
        truncated,
      });
      continue;
    }

    throw new Error(
      `Unsupported file format for "${safeName}". Supported: PNG, JPEG, WEBP, GIF, MP3, WAV, WEBM, OGG, M4A, PDF, TXT, MD, CSV, JSON, and code files.`
    );
  }

  return results;
}
