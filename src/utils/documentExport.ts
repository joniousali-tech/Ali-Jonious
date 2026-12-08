import {
  AlignmentType,
  BorderStyle,
  Document,
  HeadingLevel,
  Packer,
  Paragraph,
  ShadingType,
  Table,
  TableCell,
  TableRow,
  TextRun,
  WidthType,
} from 'docx';
import { jsPDF } from 'jspdf';

export type DocumentExportFormat = 'pdf' | 'docx' | 'html' | 'md' | 'txt';

const PERSIAN_ARABIC_REGEX = /[\u0600-\u06FF\u0750-\u077F\uFB50-\uFDFF\uFE70-\uFEFF]/;

function hasRtlChars(text: string): boolean {
  return PERSIAN_ARABIC_REGEX.test(text);
}

function sanitizeDownloadFilename(rawTitle: string, ext: string): string {
  const cleaned = rawTitle
    .replace(/[\r\n\t<>:"/\\|?*\0]/g, ' ')
    .replace(/\s+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60);
  return `${cleaned || 'heporanazi-document'}.${ext}`;
}

function triggerBlobDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 4000);
}

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

type ParsedBlock =
  | { type: 'heading'; level: 1 | 2 | 3; text: string }
  | { type: 'paragraph'; text: string }
  | { type: 'bullet'; text: string }
  | { type: 'numbered'; index: string; text: string }
  | { type: 'code'; lang: string; code: string }
  | { type: 'table'; rows: string[][] }
  | { type: 'hr' };

function stripInlineMarkdown(text: string): string {
  return text
    .replace(/\*\*(.+?)\*\*/g, '$1')
    .replace(/__(.+?)__/g, '$1')
    .replace(/\*(.+?)\*/g, '$1')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/\[([^\]]+)\]\(([^)]+)\)/g, '$1 ($2)');
}

function parseMarkdownBlocks(markdown: string): ParsedBlock[] {
  const lines = markdown.replace(/\r\n/g, '\n').split('\n');
  const blocks: ParsedBlock[] = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];
    const trimmed = line.trim();

    if (!trimmed) {
      i++;
      continue;
    }

    // Fenced code block
    if (trimmed.startsWith('```')) {
      const lang = trimmed.slice(3).trim();
      const codeLines: string[] = [];
      i++;
      while (i < lines.length && !lines[i].trim().startsWith('```')) {
        codeLines.push(lines[i]);
        i++;
      }
      if (i < lines.length) i++;
      blocks.push({ type: 'code', lang, code: codeLines.join('\n') });
      continue;
    }

    // Horizontal rule
    if (/^(-{3,}|\*{3,}|_{3,})$/.test(trimmed)) {
      blocks.push({ type: 'hr' });
      i++;
      continue;
    }

    // Heading
    const headingMatch = trimmed.match(/^(#{1,4})\s+(.+)$/);
    if (headingMatch) {
      const level = Math.min(3, headingMatch[1].length) as 1 | 2 | 3;
      blocks.push({ type: 'heading', level, text: headingMatch[2].trim() });
      i++;
      continue;
    }

    // Markdown table
    if (trimmed.startsWith('|') && trimmed.includes('|', 1)) {
      const tableLines: string[] = [];
      while (i < lines.length && lines[i].trim().startsWith('|')) {
        tableLines.push(lines[i].trim());
        i++;
      }
      const parsedRows = tableLines
        .filter((rowLine) => !/^\|[\s:|-]+\|$/.test(rowLine))
        .map((rowLine) =>
          rowLine
            .replace(/^\|/, '')
            .replace(/\|$/, '')
            .split('|')
            .map((cell) => cell.trim())
        );
      if (parsedRows.length > 0) {
        blocks.push({ type: 'table', rows: parsedRows });
      }
      continue;
    }

    // Bullet item
    const bulletMatch = trimmed.match(/^[-*•]\s+(.+)$/);
    if (bulletMatch) {
      blocks.push({ type: 'bullet', text: bulletMatch[1] });
      i++;
      continue;
    }

    // Numbered item
    const numberedMatch = trimmed.match(/^(\d+)[.)]\s+(.+)$/);
    if (numberedMatch) {
      blocks.push({ type: 'numbered', index: numberedMatch[1], text: numberedMatch[2] });
      i++;
      continue;
    }

    // Regular paragraph (merge consecutive plain lines)
    const paraLines: string[] = [trimmed];
    i++;
    while (i < lines.length) {
      const next = lines[i].trim();
      if (
        !next ||
        next.startsWith('```') ||
        next.startsWith('#') ||
        next.startsWith('|') ||
        /^[-*•]\s+/.test(next) ||
        /^\d+[.)]\s+/.test(next) ||
        /^(-{3,}|\*{3,}|_{3,})$/.test(next)
      ) {
        break;
      }
      paraLines.push(next);
      i++;
    }
    blocks.push({ type: 'paragraph', text: paraLines.join(' ') });
  }

  return blocks;
}

function buildDocxTextRuns(text: string, rtl: boolean, baseSizeHalfPt = 22): TextRun[] {
  const tokens = text.split(/(\*\*[^*]+\*\*|`[^`]+`)/g).filter(Boolean);
  const font = rtl ? 'Vazirmatn' : 'Calibri';

  return tokens.map((token) => {
    if (token.startsWith('**') && token.endsWith('**') && token.length > 4) {
      return new TextRun({
        text: token.slice(2, -2),
        bold: true,
        size: baseSizeHalfPt,
        font,
        rightToLeft: rtl,
      });
    }
    if (token.startsWith('`') && token.endsWith('`') && token.length > 2) {
      return new TextRun({
        text: token.slice(1, -1),
        font: 'Consolas',
        size: Math.max(18, baseSizeHalfPt - 2),
        color: '991B1B',
      });
    }
    return new TextRun({
      text: token,
      size: baseSizeHalfPt,
      font,
      rightToLeft: rtl,
    });
  });
}

async function exportToDocx(title: string, markdown: string): Promise<void> {
  const blocks = parseMarkdownBlocks(markdown);
  const titleRtl = hasRtlChars(title) || hasRtlChars(markdown.slice(0, 120));
  const children: Array<Paragraph | Table> = [];

  children.push(
    new Paragraph({
      heading: HeadingLevel.TITLE,
      bidirectional: titleRtl,
      alignment: titleRtl ? AlignmentType.RIGHT : AlignmentType.LEFT,
      spacing: { after: 120 },
      children: [
        new TextRun({
          text: title,
          bold: true,
          size: 36,
          color: 'B91C1C',
          font: titleRtl ? 'Vazirmatn' : 'Calibri',
          rightToLeft: titleRtl,
        }),
      ],
    })
  );

  children.push(
    new Paragraph({
      bidirectional: titleRtl,
      alignment: titleRtl ? AlignmentType.RIGHT : AlignmentType.LEFT,
      spacing: { after: 280 },
      border: {
        bottom: { color: 'DC2626', size: 8, style: BorderStyle.SINGLE },
      },
      children: [
        new TextRun({
          text: `HEPORANAZI · ${new Date().toLocaleDateString(titleRtl ? 'fa-IR' : 'en-US')}`,
          size: 18,
          color: '64748B',
          font: titleRtl ? 'Vazirmatn' : 'Calibri',
        }),
      ],
    })
  );

  for (const block of blocks) {
    if (block.type === 'hr') {
      children.push(
        new Paragraph({
          spacing: { before: 120, after: 120 },
          border: {
            bottom: { color: 'E2E8F0', size: 6, style: BorderStyle.SINGLE },
          },
        })
      );
      continue;
    }

    if (block.type === 'heading') {
      const rtl = hasRtlChars(block.text);
      const headingLevel =
        block.level === 1
          ? HeadingLevel.HEADING_1
          : block.level === 2
            ? HeadingLevel.HEADING_2
            : HeadingLevel.HEADING_3;
      const size = block.level === 1 ? 30 : block.level === 2 ? 26 : 23;
      children.push(
        new Paragraph({
          heading: headingLevel,
          bidirectional: rtl,
          alignment: rtl ? AlignmentType.RIGHT : AlignmentType.LEFT,
          spacing: { before: 220, after: 100 },
          children: [
            new TextRun({
              text: stripInlineMarkdown(block.text),
              bold: true,
              size,
              color: '991B1B',
              font: rtl ? 'Vazirmatn' : 'Calibri',
              rightToLeft: rtl,
            }),
          ],
        })
      );
      continue;
    }

    if (block.type === 'bullet') {
      const rtl = hasRtlChars(block.text);
      children.push(
        new Paragraph({
          bidirectional: rtl,
          alignment: rtl ? AlignmentType.RIGHT : AlignmentType.LEFT,
          spacing: { after: 80 },
          indent: rtl ? { right: 360 } : { left: 360 },
          children: [
            new TextRun({
              text: '• ',
              bold: true,
              color: 'DC2626',
              size: 22,
            }),
            ...buildDocxTextRuns(block.text, rtl, 22),
          ],
        })
      );
      continue;
    }

    if (block.type === 'numbered') {
      const rtl = hasRtlChars(block.text);
      children.push(
        new Paragraph({
          bidirectional: rtl,
          alignment: rtl ? AlignmentType.RIGHT : AlignmentType.LEFT,
          spacing: { after: 80 },
          indent: rtl ? { right: 360 } : { left: 360 },
          children: [
            new TextRun({
              text: `${block.index}. `,
              bold: true,
              color: 'DC2626',
              size: 22,
            }),
            ...buildDocxTextRuns(block.text, rtl, 22),
          ],
        })
      );
      continue;
    }

    if (block.type === 'code') {
      const codeLines = block.code.split('\n');
      for (const codeLine of codeLines) {
        children.push(
          new Paragraph({
            alignment: AlignmentType.LEFT,
            spacing: { after: 40 },
            shading: { type: ShadingType.CLEAR, fill: 'F8FAFC' },
            children: [
              new TextRun({
                text: codeLine || ' ',
                font: 'Consolas',
                size: 19,
                color: '0F172A',
              }),
            ],
          })
        );
      }
      children.push(new Paragraph({ spacing: { after: 100 } }));
      continue;
    }

    if (block.type === 'table') {
      const maxCols = Math.max(...block.rows.map((r) => r.length), 1);
      const docRows = block.rows.map((row, rIdx) => {
        const padded = [...row];
        while (padded.length < maxCols) padded.push('');
        return new TableRow({
          children: padded.map((cellText) => {
            const cellRtl = hasRtlChars(cellText);
            return new TableCell({
              width: { size: Math.floor(100 / maxCols), type: WidthType.PERCENTAGE },
              shading:
                rIdx === 0 ? { type: ShadingType.CLEAR, fill: 'FEF2F2' } : undefined,
              children: [
                new Paragraph({
                  bidirectional: cellRtl,
                  alignment: cellRtl ? AlignmentType.RIGHT : AlignmentType.LEFT,
                  children: [
                    new TextRun({
                      text: stripInlineMarkdown(cellText),
                      bold: rIdx === 0,
                      size: 20,
                      color: rIdx === 0 ? '991B1B' : '1E293B',
                      font: cellRtl ? 'Vazirmatn' : 'Calibri',
                      rightToLeft: cellRtl,
                    }),
                  ],
                }),
              ],
            });
          }),
        });
      });

      children.push(
        new Table({
          width: { size: 100, type: WidthType.PERCENTAGE },
          rows: docRows,
        })
      );
      children.push(new Paragraph({ spacing: { after: 140 } }));
      continue;
    }

    const rtl = hasRtlChars(block.text);
    children.push(
      new Paragraph({
        bidirectional: rtl,
        alignment: rtl ? AlignmentType.RIGHT : AlignmentType.LEFT,
        spacing: { after: 140 },
        children: buildDocxTextRuns(block.text, rtl, 22),
      })
    );
  }

  const doc = new Document({
    sections: [
      {
        properties: {},
        children,
      },
    ],
  });

  const blob = await Packer.toBlob(doc);
  triggerBlobDownload(blob, sanitizeDownloadFilename(title, 'docx'));
}

function wrapTextForCanvas(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  if (words.length === 0) return [''];
  const lines: string[] = [];
  let current = '';

  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (ctx.measureText(candidate).width <= maxWidth) {
      current = candidate;
      continue;
    }
    if (current) {
      lines.push(current);
      current = word;
    } else {
      // Split overly long unbreakable tokens
      let chunk = '';
      for (const ch of word) {
        if (ctx.measureText(chunk + ch).width > maxWidth && chunk) {
          lines.push(chunk);
          chunk = ch;
        } else {
          chunk += ch;
        }
      }
      current = chunk;
    }
  }
  if (current) lines.push(current);
  return lines;
}

async function exportToPdf(title: string, markdown: string): Promise<void> {
  if (typeof document !== 'undefined' && document.fonts?.ready) {
    await document.fonts.ready;
  }

  const PAGE_W = 1240;
  const PAGE_H = 1754; // A4 @ ~150 DPI crisp ratio
  const MARGIN_X = 88;
  const CONTENT_W = PAGE_W - MARGIN_X * 2;
  const TOP_Y = 104;
  const BOTTOM_Y = PAGE_H - 96;

  const pages: HTMLCanvasElement[] = [];

  const createPage = (): { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D } => {
    const canvas = document.createElement('canvas');
    canvas.width = PAGE_W;
    canvas.height = PAGE_H;
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, PAGE_W, PAGE_H);

    // Subtle top crimson bar
    ctx.fillStyle = '#DC2626';
    ctx.fillRect(0, 0, PAGE_W, 8);

    pages.push(canvas);
    return { canvas, ctx };
  };

  let { ctx } = createPage();
  let y = TOP_Y;

  const ensureSpace = (neededHeight: number) => {
    if (y + neededHeight > BOTTOM_Y) {
      const next = createPage();
      ctx = next.ctx;
      y = TOP_Y;
    }
  };

  // Document Header
  const docRtl = hasRtlChars(title) || hasRtlChars(markdown.slice(0, 120));
  ctx.font = docRtl
    ? '700 34px Vazirmatn, Tahoma, sans-serif'
    : '700 34px "Plus Jakarta Sans", "DM Sans", sans-serif';
  ctx.fillStyle = '#991B1B';
  ctx.direction = docRtl ? 'rtl' : 'ltr';
  ctx.textAlign = docRtl ? 'right' : 'left';
  const titleLines = wrapTextForCanvas(ctx, title, CONTENT_W);
  for (const tl of titleLines) {
    ensureSpace(44);
    ctx.fillText(tl, docRtl ? PAGE_W - MARGIN_X : MARGIN_X, y);
    y += 44;
  }

  ctx.font = docRtl
    ? '500 18px Vazirmatn, Tahoma, sans-serif'
    : '500 18px "DM Sans", sans-serif';
  ctx.fillStyle = '#64748B';
  ctx.fillText(
    `HEPORANAZI · ${new Date().toLocaleDateString(docRtl ? 'fa-IR' : 'en-US')}`,
    docRtl ? PAGE_W - MARGIN_X : MARGIN_X,
    y + 4
  );
  y += 26;

  ctx.strokeStyle = '#FECACA';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(MARGIN_X, y);
  ctx.lineTo(PAGE_W - MARGIN_X, y);
  ctx.stroke();
  y += 34;

  const blocks = parseMarkdownBlocks(markdown);

  for (const block of blocks) {
    if (block.type === 'hr') {
      ensureSpace(26);
      ctx.strokeStyle = '#E2E8F0';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(MARGIN_X, y);
      ctx.lineTo(PAGE_W - MARGIN_X, y);
      ctx.stroke();
      y += 24;
      continue;
    }

    if (block.type === 'heading') {
      const rtl = hasRtlChars(block.text);
      const fontSize = block.level === 1 ? 28 : block.level === 2 ? 24 : 21;
      const lineH = fontSize + 14;
      y += 8;
      ctx.font = rtl
        ? `700 ${fontSize}px Vazirmatn, Tahoma, sans-serif`
        : `700 ${fontSize}px "Plus Jakarta Sans", "DM Sans", sans-serif`;
      ctx.fillStyle = '#991B1B';
      ctx.direction = rtl ? 'rtl' : 'ltr';
      ctx.textAlign = rtl ? 'right' : 'left';

      const wrapped = wrapTextForCanvas(ctx, stripInlineMarkdown(block.text), CONTENT_W);
      for (const line of wrapped) {
        ensureSpace(lineH);
        ctx.fillText(line, rtl ? PAGE_W - MARGIN_X : MARGIN_X, y);
        y += lineH;
      }
      y += 8;
      continue;
    }

    if (block.type === 'code') {
      const rawLines = block.code.split('\n');
      ctx.font = '400 18px "JetBrains Mono", monospace';
      ctx.direction = 'ltr';
      ctx.textAlign = 'left';

      const wrappedCodeLines: string[] = [];
      for (const rawLine of rawLines) {
        if (!rawLine.trim()) {
          wrappedCodeLines.push('');
        } else {
          // Preserve indentation on wrapped code lines
          const chunks = wrapTextForCanvas(ctx, rawLine, CONTENT_W - 40);
          wrappedCodeLines.push(...chunks);
        }
      }

      const lineH = 26;
      for (let idx = 0; idx < wrappedCodeLines.length; idx++) {
        ensureSpace(lineH + 10);
        ctx.fillStyle = '#F8FAFC';
        ctx.fillRect(MARGIN_X, y - 20, CONTENT_W, lineH + 4);
        ctx.fillStyle = '#DC2626';
        ctx.fillRect(MARGIN_X, y - 20, 4, lineH + 4);
        ctx.fillStyle = '#0F172A';
        ctx.fillText(wrappedCodeLines[idx], MARGIN_X + 20, y);
        y += lineH;
      }
      y += 16;
      continue;
    }

    if (block.type === 'table') {
      const maxCols = Math.max(...block.rows.map((r) => r.length), 1);
      const colW = CONTENT_W / maxCols;
      for (let rIdx = 0; rIdx < block.rows.length; rIdx++) {
        const row = block.rows[rIdx];
        const rowH = 40;
        ensureSpace(rowH + 6);
        ctx.fillStyle = rIdx === 0 ? '#FEF2F2' : rIdx % 2 === 0 ? '#FFFFFF' : '#FAFAFC';
        ctx.fillRect(MARGIN_X, y - 24, CONTENT_W, rowH);
        ctx.strokeStyle = '#E2E8F0';
        ctx.lineWidth = 1;
        ctx.strokeRect(MARGIN_X, y - 24, CONTENT_W, rowH);

        for (let cIdx = 0; cIdx < maxCols; cIdx++) {
          const cell = stripInlineMarkdown(row[cIdx] ?? '');
          const cellRtl = hasRtlChars(cell);
          ctx.font = cellRtl
            ? `${rIdx === 0 ? 700 : 400} 18px Vazirmatn, Tahoma, sans-serif`
            : `${rIdx === 0 ? 700 : 400} 18px "DM Sans", sans-serif`;
          ctx.fillStyle = rIdx === 0 ? '#991B1B' : '#18181B';
          ctx.direction = cellRtl ? 'rtl' : 'ltr';
          ctx.textAlign = cellRtl ? 'right' : 'left';
          const x = cellRtl
            ? MARGIN_X + (cIdx + 1) * colW - 12
            : MARGIN_X + cIdx * colW + 12;
          let clipped = cell;
          while (clipped.length > 3 && ctx.measureText(clipped).width > colW - 24) {
            clipped = `${clipped.slice(0, -4)}…`;
          }
          ctx.fillText(clipped, x, y);
        }
        y += rowH;
      }
      y += 18;
      continue;
    }

    const isList = block.type === 'bullet' || block.type === 'numbered';
    const rawText = stripInlineMarkdown(block.text);
    const rtl = hasRtlChars(rawText);
    const prefix =
      block.type === 'bullet'
        ? '• '
        : block.type === 'numbered'
          ? `${block.index}. `
          : '';
    const lineH = 34;

    ctx.font = rtl
      ? '400 21px Vazirmatn, Tahoma, sans-serif'
      : '400 21px "DM Sans", sans-serif';
    ctx.fillStyle = '#18181B';
    ctx.direction = rtl ? 'rtl' : 'ltr';
    ctx.textAlign = rtl ? 'right' : 'left';

    const indent = isList ? 28 : 0;
    const wrapped = wrapTextForCanvas(ctx, `${prefix}${rawText}`, CONTENT_W - indent);
    for (const line of wrapped) {
      ensureSpace(lineH);
      const drawX = rtl ? PAGE_W - MARGIN_X - indent : MARGIN_X + indent;
      ctx.fillText(line, drawX, y);
      y += lineH;
    }
    y += isList ? 6 : 14;
  }

  // Page numbers footer
  pages.forEach((canvas, idx) => {
    const pageCtx = canvas.getContext('2d')!;
    pageCtx.font = '500 16px "DM Sans", sans-serif';
    pageCtx.fillStyle = '#71717A';
    pageCtx.direction = 'ltr';
    pageCtx.textAlign = 'center';
    pageCtx.fillText(
      `HEPORANAZI · ${idx + 1} / ${pages.length}`,
      PAGE_W / 2,
      PAGE_H - 42
    );
  });

  const pdf = new jsPDF({
    orientation: 'portrait',
    unit: 'pt',
    format: 'a4',
    compress: true,
  });

  const pdfW = pdf.internal.pageSize.getWidth();
  const pdfH = pdf.internal.pageSize.getHeight();

  pages.forEach((canvas, idx) => {
    if (idx > 0) pdf.addPage();
    const imgData = canvas.toDataURL('image/jpeg', 0.92);
    pdf.addImage(imgData, 'JPEG', 0, 0, pdfW, pdfH, undefined, 'FAST');
  });

  pdf.save(sanitizeDownloadFilename(title, 'pdf'));
}

function exportToHtml(title: string, markdown: string): void {
  const rtl = hasRtlChars(title) || hasRtlChars(markdown.slice(0, 120));
  const blocks = parseMarkdownBlocks(markdown);

  const renderInline = (raw: string) =>
    escapeHtml(raw)
      .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
      .replace(/`([^`]+)`/g, '<code>$1</code>');

  const bodyHtml = blocks
    .map((b) => {
      if (b.type === 'hr') return '<hr />';
      if (b.type === 'heading') {
        const tag = `h${b.level}`;
        return `<${tag}>${renderInline(b.text)}</${tag}>`;
      }
      if (b.type === 'bullet') {
        return `<p class="list-item">• ${renderInline(b.text)}</p>`;
      }
      if (b.type === 'numbered') {
        return `<p class="list-item">${escapeHtml(b.index)}. ${renderInline(b.text)}</p>`;
      }
      if (b.type === 'code') {
        return `<pre><code>${escapeHtml(b.code)}</code></pre>`;
      }
      if (b.type === 'table') {
        const rowsHtml = b.rows
          .map(
            (r, idx) =>
              `<tr>${r
                .map((c) => (idx === 0 ? `<th>${renderInline(c)}</th>` : `<td>${renderInline(c)}</td>`))
                .join('')}</tr>`
          )
          .join('');
        return `<table>${rowsHtml}</table>`;
      }
      return `<p>${renderInline(b.text)}</p>`;
    })
    .join('\n');

  const htmlDoc = `<!doctype html>
<html lang="${rtl ? 'fa' : 'en'}" dir="${rtl ? 'rtl' : 'ltr'}">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${escapeHtml(title)}</title>
  <style>
    body { font-family: system-ui, -apple-system, Tahoma, sans-serif; max-width: 820px; margin: 40px auto; padding: 0 24px; color: #18181b; background: #ffffff; line-height: 1.75; }
    header { border-bottom: 2px solid #dc2626; padding-bottom: 12px; margin-bottom: 28px; }
    h1.doc-title { color: #991b1b; margin: 0 0 6px; font-size: 1.75rem; }
    .meta { color: #71717a; font-size: 0.85rem; }
    h1, h2, h3 { color: #991b1b; margin-top: 1.4em; }
    code { background: #fef2f2; color: #991b1b; padding: 2px 6px; border-radius: 4px; font-family: monospace; }
    pre { background: #f8fafc; border-left: 3px solid #dc2626; padding: 14px; overflow-x: auto; border-radius: 8px; direction: ltr; text-align: left; }
    pre code { background: transparent; color: #0f172a; padding: 0; }
    table { width: 100%; border-collapse: collapse; margin: 18px 0; }
    th, td { border: 1px solid #e2e8f0; padding: 8px 12px; text-align: start; }
    th { background: #fef2f2; color: #991b1b; }
    hr { border: 0; border-top: 1px solid #e2e8f0; margin: 22px 0; }
  </style>
</head>
<body>
  <header>
    <h1 class="doc-title">${escapeHtml(title)}</h1>
    <div class="meta">HEPORANAZI · ${escapeHtml(new Date().toLocaleDateString(rtl ? 'fa-IR' : 'en-US'))}</div>
  </header>
  <main>${bodyHtml}</main>
</body>
</html>`;

  const blob = new Blob([htmlDoc], { type: 'text/html;charset=utf-8' });
  triggerBlobDownload(blob, sanitizeDownloadFilename(title, 'html'));
}

function exportToMarkdown(title: string, markdown: string): void {
  const full = `# ${title}\n\n${markdown}`;
  const blob = new Blob([full], { type: 'text/markdown;charset=utf-8' });
  triggerBlobDownload(blob, sanitizeDownloadFilename(title, 'md'));
}

function exportToPlainText(title: string, markdown: string): void {
  const plain = `${title}\n${'='.repeat(Math.min(40, title.length))}\n\n${stripInlineMarkdown(
    markdown
      .replace(/```[\s\S]*?```/g, (block) => block.replace(/```[^\n]*\n?/g, ''))
      .replace(/^#{1,4}\s+/gm, '')
  )}`;
  const blob = new Blob([plain], { type: 'text/plain;charset=utf-8' });
  triggerBlobDownload(blob, sanitizeDownloadFilename(title, 'txt'));
}

export async function exportDocument(params: {
  format: DocumentExportFormat;
  title: string;
  content: string;
}): Promise<void> {
  const safeTitle = (params.title || 'HEPORANAZI').trim();
  const safeContent = (params.content || '').trim();
  if (!safeContent) return;

  switch (params.format) {
    case 'docx':
      await exportToDocx(safeTitle, safeContent);
      break;
    case 'pdf':
      await exportToPdf(safeTitle, safeContent);
      break;
    case 'html':
      exportToHtml(safeTitle, safeContent);
      break;
    case 'md':
      exportToMarkdown(safeTitle, safeContent);
      break;
    case 'txt':
      exportToPlainText(safeTitle, safeContent);
      break;
  }
}
