import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  BookmarkCheck,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Columns,
  Copy,
  Check,
  Eye,
  HelpCircle,
  Info,
  Lightbulb,
  Sparkles,
  XCircle,
} from 'lucide-react';

interface RichLessonContentProps {
  markdown: string;
  className?: string;
}

export interface LessonHeading {
  id: string;
  level: 2 | 3;
  text: string;
}

function stripInlineMarkdown(text: string): string {
  return text
    .replace(/`([^`]+)`/g, '$1')
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/\*([^*]+)\*/g, '$1')
    .replace(/\[([^\]]+)\]\(([^)]+)\)/g, '$1')
    .trim();
}

function slugifyHeading(text: string): string {
  const clean = text
    .replace(/[`*_[\]()#]/g, '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9\u0980-\u09ff]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return clean || 'section';
}

/** Extracts top-level H2/H3 outline entries matching rendered anchor IDs. */
export function extractLessonHeadings(markdown: string): LessonHeading[] {
  const segments = splitSegments(markdown);
  const headings: LessonHeading[] = [];
  let seq = 0;

  for (const seg of segments) {
    if (seg.type !== 'markdown') continue;
    const lines = seg.content.split(/\r?\n/);
    let inFence = false;
    for (const raw of lines) {
      const trimmed = raw.trim();
      if (trimmed.startsWith('```')) {
        inFence = !inFence;
        continue;
      }
      if (inFence) continue;
      if (trimmed.startsWith('### ')) {
        const rawText = trimmed.slice(4).trim();
        headings.push({
          id: `sec-${seq++}-${slugifyHeading(rawText)}`,
          level: 3,
          text: stripInlineMarkdown(rawText),
        });
      } else if (trimmed.startsWith('## ')) {
        const rawText = trimmed.slice(3).trim();
        headings.push({
          id: `sec-${seq++}-${slugifyHeading(rawText)}`,
          level: 2,
          text: stripInlineMarkdown(rawText),
        });
      }
    }
  }
  return headings;
}

interface DirectiveBlock {
  type: 'directive';
  name: string;
  attrs: Record<string, string>;
  body: string;
}

interface MarkdownBlock {
  type: 'markdown';
  content: string;
}

type Segment = DirectiveBlock | MarkdownBlock;

function parseAttrs(raw: string): Record<string, string> {
  const attrs: Record<string, string> = {};
  const re = /([a-zA-Z0-9_-]+)=(?:"([^"]*)"|'([^']*)'|([^\s]+))/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(raw)) !== null) {
    attrs[m[1]] = m[2] ?? m[3] ?? m[4] ?? '';
  }
  return attrs;
}

function splitSegments(input: string): Segment[] {
  const lines = (input || '').split(/\r?\n/);
  const segments: Segment[] = [];
  let mdLines: string[] = [];
  let inCode = false;
  let i = 0;

  const flushMd = () => {
    const joined = mdLines.join('\n').trim();
    if (joined) segments.push({ type: 'markdown', content: joined });
    mdLines = [];
  };

  while (i < lines.length) {
    const line = lines[i];
    if (line.trim().startsWith('```')) {
      inCode = !inCode;
      mdLines.push(line);
      i++;
      continue;
    }

    if (!inCode) {
      const m = line.match(/^:::([a-zA-Z0-9_-]+)\s*(.*)$/);
      if (m) {
        flushMd();
        const name = m[1].toLowerCase();
        const attrs = parseAttrs(m[2] || '');
        const bodyLines: string[] = [];
        i++;
        let innerCode = false;
        while (i < lines.length) {
          const inner = lines[i];
          if (inner.trim().startsWith('```')) {
            innerCode = !innerCode;
            bodyLines.push(inner);
            i++;
            continue;
          }
          if (!innerCode && inner.trim() === ':::') {
            i++;
            break;
          }
          bodyLines.push(inner);
          i++;
        }
        segments.push({ type: 'directive', name, attrs, body: bodyLines.join('\n').trim() });
        continue;
      }
    }

    mdLines.push(line);
    i++;
  }
  flushMd();
  return segments;
}

function safeHref(url: string): string | null {
  const trimmed = url.trim();
  if (trimmed.startsWith('/') || trimmed.startsWith('#')) return trimmed;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') return trimmed;
  } catch {
    return null;
  }
  return null;
}

/** Safe inline formatter supporting **bold**, *italic*, `code`, and [link](url). */
export function renderInline(text: string, depth = 0): React.ReactNode[] {
  if (depth > 2) return [text];
  const nodes: React.ReactNode[] = [];
  const tokenRe = /(\*\*[^*]+\*\*|\*[^*]+\*|`[^`]+`|\[[^\]]+\]\([^)]+\))/g;
  let last = 0;
  let match: RegExpExecArray | null;
  let k = 0;

  while ((match = tokenRe.exec(text)) !== null) {
    if (match.index > last) {
      nodes.push(text.slice(last, match.index));
    }
    const tok = match[0];
    if (tok.startsWith('**') && tok.endsWith('**')) {
      nodes.push(
        <strong key={k++} className="font-semibold text-[var(--text-main)]">
          {renderInline(tok.slice(2, -2), depth + 1)}
        </strong>
      );
    } else if (tok.startsWith('*') && tok.endsWith('*')) {
      nodes.push(
        <em key={k++} className="italic">
          {renderInline(tok.slice(1, -1), depth + 1)}
        </em>
      );
    } else if (tok.startsWith('`') && tok.endsWith('`')) {
      nodes.push(
        <code
          key={k++}
          className="rounded bg-[var(--surface-hover)] px-1.5 py-0.5 font-mono text-[0.85em] text-[var(--primary)]"
        >
          {tok.slice(1, -1)}
        </code>
      );
    } else if (tok.startsWith('[')) {
      const lm = tok.match(/^\[([^\]]+)\]\(([^)]+)\)$/);
      if (lm) {
        const href = safeHref(lm[2]);
        if (href) {
          nodes.push(
            <a key={k++} href={href} target="_blank" rel="noopener noreferrer" className="underline">
              {lm[1]}
            </a>
          );
        } else {
          nodes.push(lm[1]);
        }
      } else {
        nodes.push(tok);
      }
    }
    last = match.index + tok.length;
  }
  if (last < text.length) nodes.push(text.slice(last));
  return nodes;
}

const UNSAFE_SVG_TAGS = new Set(['script', 'foreignobject', 'iframe', 'object', 'embed', 'style']);

function sanitizeSvgMarkup(raw: string): string | null {
  const trimmed = raw.trim();
  if (!/^<svg[\s>]/i.test(trimmed)) return null;
  if (typeof DOMParser === 'undefined' || typeof XMLSerializer === 'undefined') return null;

  const parseSvgDoc = (): SVGSVGElement | null => {
    const parser = new DOMParser();
    const xmlDoc = parser.parseFromString(trimmed, 'image/svg+xml');
    const xmlRoot = xmlDoc.documentElement;
    if (xmlRoot && xmlRoot.tagName.toLowerCase() === 'svg' && !xmlDoc.querySelector('parsererror')) {
      return xmlRoot as unknown as SVGSVGElement;
    }
    const htmlDoc = parser.parseFromString(trimmed, 'text/html');
    const found = htmlDoc.body.querySelector('svg');
    return found && found.tagName.toLowerCase() === 'svg' ? (found as SVGSVGElement) : null;
  };

  const svg = parseSvgDoc();
  if (!svg) return null;

  const cleanNode = (el: Element) => {
    for (const child of Array.from(el.children)) {
      if (UNSAFE_SVG_TAGS.has(child.tagName.toLowerCase())) {
        child.remove();
      } else {
        cleanNode(child);
      }
    }
    for (const attr of Array.from(el.attributes)) {
      const name = attr.name.toLowerCase();
      const val = attr.value.trim();
      if (name.startsWith('on')) {
        el.removeAttribute(attr.name);
      } else if ((name === 'href' || name === 'xlink:href') && !val.startsWith('#')) {
        el.removeAttribute(attr.name);
      }
    }
  };

  cleanNode(svg);
  if (!svg.getAttribute('preserveAspectRatio')) {
    svg.setAttribute('preserveAspectRatio', 'xMidYMid meet');
  }
  return new XMLSerializer().serializeToString(svg);
}

function SvgDiagram({
  code,
  maxWidth,
  alt,
}: {
  code: string;
  maxWidth?: number;
  alt?: string;
}) {
  const sanitized = useMemo(() => sanitizeSvgMarkup(code), [code]);
  if (!sanitized) {
    return <CodeBlock lang="svg" code={code} />;
  }

  const widthPx = maxWidth && maxWidth > 120 ? maxWidth : 520;
  return (
    <div
      className="prep-svg-diagram mx-auto w-full select-none overflow-x-auto"
      style={{ maxWidth: `${widthPx}px` }}
      role="img"
      aria-label={alt || 'Lesson diagram'}
      dangerouslySetInnerHTML={{ __html: sanitized }}
    />
  );
}

function CodeBlock({ lang, code }: { lang?: string; code: string }) {
  const [copied, setCopied] = useState(false);
  const handleCopy = () => {
    navigator.clipboard?.writeText(code);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  return (
    <div className="my-3 min-w-0 max-w-full overflow-hidden rounded-xl border border-zinc-800 bg-zinc-950 text-zinc-100">
      <div className="flex items-center justify-between border-b border-zinc-800 px-3.5 py-1.5 text-[11px] text-zinc-400">
        <span className="font-mono uppercase tracking-wider">{lang || 'code'}</span>
        <button
          type="button"
          onClick={handleCopy}
          className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-zinc-300 hover:bg-zinc-800"
        >
          {copied ? <Check size={12} className="text-emerald-400" /> : <Copy size={12} />}
          <span>{copied ? 'Copied' : 'Copy'}</span>
        </button>
      </div>
      <pre className="overflow-x-auto p-3.5 text-xs sm:text-[13px] leading-relaxed font-mono">
        <code>{code}</code>
      </pre>
    </div>
  );
}

function MarkdownSection({
  content,
  figureMaxWidth,
  figureAlt,
  headingSeq,
}: {
  content: string;
  figureMaxWidth?: number;
  figureAlt?: string;
  headingSeq?: { value: number };
}) {
  const lines = content.split(/\r?\n/);
  const elements: React.ReactNode[] = [];
  let i = 0;
  let key = 0;

  while (i < lines.length) {
    const line = lines[i];
    const trimmed = line.trim();

    if (!trimmed) {
      i++;
      continue;
    }

    // Fenced code block (render SVG diagrams inline instead of source code)
    if (trimmed.startsWith('```')) {
      const lang = trimmed.slice(3).trim();
      const codeLines: string[] = [];
      i++;
      while (i < lines.length && !lines[i].trim().startsWith('```')) {
        codeLines.push(lines[i]);
        i++;
      }
      if (i < lines.length) i++;
      const joined = codeLines.join('\n');
      const isSvgFence =
        (lang.toLowerCase() === 'svg' || !lang) && /^<svg[\s>]/i.test(joined.trim());
      if (isSvgFence) {
        elements.push(
          <SvgDiagram key={key++} code={joined} maxWidth={figureMaxWidth} alt={figureAlt} />
        );
      } else {
        elements.push(<CodeBlock key={key++} lang={lang} code={joined} />);
      }
      continue;
    }

    // Raw unfenced <svg ...>...</svg> diagram block
    if (/^<svg[\s>]/i.test(trimmed)) {
      const svgLines: string[] = [lines[i]];
      if (!/<\/svg>/i.test(lines[i])) {
        i++;
        while (i < lines.length) {
          svgLines.push(lines[i]);
          if (/<\/svg>/i.test(lines[i])) {
            i++;
            break;
          }
          i++;
        }
      } else {
        i++;
      }
      const joinedSvg = svgLines.join('\n');
      if (/<\/svg>/i.test(joinedSvg)) {
        elements.push(
          <SvgDiagram key={key++} code={joinedSvg} maxWidth={figureMaxWidth} alt={figureAlt} />
        );
      } else {
        elements.push(<CodeBlock key={key++} lang="svg" code={joinedSvg} />);
      }
      continue;
    }

    // Markdown table
    if (trimmed.startsWith('|') && i + 1 < lines.length && /^\s*\|?[\s:|-]+\|/.test(lines[i + 1])) {
      const tableLines: string[] = [trimmed];
      i += 2; // skip delimiter row
      while (i < lines.length && lines[i].trim().startsWith('|')) {
        tableLines.push(lines[i].trim());
        i++;
      }
      const parseRow = (r: string) =>
        r
          .replace(/^\|/, '')
          .replace(/\|$/, '')
          .split('|')
          .map((c) => c.trim());
      const headers = parseRow(tableLines[0]);
      const rows = tableLines.slice(1).map(parseRow);
      elements.push(
        <div key={key++} className="my-3 overflow-x-auto rounded-xl border border-[var(--border)]">
          <table className="w-full border-collapse text-left text-xs sm:text-sm">
            <thead>
              <tr className="bg-[var(--surface-hover)] border-b border-[var(--border)]">
                {headers.map((h, idx) => (
                  <th key={idx} className="px-3 py-2 font-semibold text-[var(--text-main)]">
                    {renderInline(h)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((row, rIdx) => (
                <tr key={rIdx} className="border-b border-[var(--border)] last:border-b-0">
                  {row.map((cell, cIdx) => (
                    <td key={cIdx} className="px-3 py-2 text-[var(--text-muted)]">
                      {renderInline(cell)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );
      continue;
    }

    // Headings
    if (trimmed.startsWith('#### ')) {
      elements.push(
        <h4 key={key++} className="mt-4 mb-1.5 text-sm font-semibold text-[var(--text-main)]">
          {renderInline(trimmed.slice(5))}
        </h4>
      );
      i++;
      continue;
    }
    if (trimmed.startsWith('### ')) {
      const rawText = trimmed.slice(4).trim();
      const headingId = headingSeq ? `sec-${headingSeq.value++}-${slugifyHeading(rawText)}` : undefined;
      elements.push(
        <h3
          key={key++}
          id={headingId}
          tabIndex={headingId ? -1 : undefined}
          className="scroll-mt-24 mt-6 mb-2 text-base sm:text-[17px] font-semibold text-[var(--text-main)] focus:outline-none"
        >
          {renderInline(rawText)}
        </h3>
      );
      i++;
      continue;
    }
    if (trimmed.startsWith('## ')) {
      const rawText = trimmed.slice(3).trim();
      const headingId = headingSeq ? `sec-${headingSeq.value++}-${slugifyHeading(rawText)}` : undefined;
      elements.push(
        <h2
          key={key++}
          id={headingId}
          tabIndex={headingId ? -1 : undefined}
          className="scroll-mt-24 mt-8 mb-3 border-b border-[var(--border)] pb-2 text-lg sm:text-xl font-bold text-[var(--text-main)] focus:outline-none"
        >
          {renderInline(rawText)}
        </h2>
      );
      i++;
      continue;
    }
    if (trimmed.startsWith('# ')) {
      elements.push(
        <h1 key={key++} className="mb-3 text-xl sm:text-2xl font-bold text-[var(--text-main)]">
          {renderInline(trimmed.slice(2))}
        </h1>
      );
      i++;
      continue;
    }

    // Horizontal rule
    if (trimmed === '---' || trimmed === '***') {
      elements.push(<hr key={key++} className="my-4 border-[var(--border)]" />);
      i++;
      continue;
    }

    // Blockquote
    if (trimmed.startsWith('> ')) {
      const qLines: string[] = [];
      while (i < lines.length && lines[i].trim().startsWith('> ')) {
        qLines.push(lines[i].trim().slice(2));
        i++;
      }
      elements.push(
        <blockquote
          key={key++}
          className="my-3 border-l-3 border-[var(--primary)] bg-[var(--primary-soft)]/50 px-4 py-2.5 rounded-r-xl text-sm text-[var(--text-main)]"
        >
          {qLines.map((ql, idx) => (
            <p key={idx} className="leading-relaxed">
              {renderInline(ql)}
            </p>
          ))}
        </blockquote>
      );
      continue;
    }

    // Unordered list
    if (/^[-*]\s+/.test(trimmed)) {
      const items: string[] = [];
      while (i < lines.length && /^[-*]\s+/.test(lines[i].trim())) {
        items.push(lines[i].trim().replace(/^[-*]\s+/, ''));
        i++;
      }
      elements.push(
        <ul key={key++} className="my-2.5 space-y-1.5 pl-5 list-disc text-sm sm:text-[15px] text-[var(--text-main)]/90">
          {items.map((it, idx) => (
            <li key={idx} className="leading-relaxed">
              {renderInline(it)}
            </li>
          ))}
        </ul>
      );
      continue;
    }

    // Ordered list
    if (/^\d+\.\s+/.test(trimmed)) {
      const items: string[] = [];
      while (i < lines.length && /^\d+\.\s+/.test(lines[i].trim())) {
        items.push(lines[i].trim().replace(/^\d+\.\s+/, ''));
        i++;
      }
      elements.push(
        <ol key={key++} className="my-2.5 space-y-1.5 pl-5 list-decimal text-sm sm:text-[15px] text-[var(--text-main)]/90">
          {items.map((it, idx) => (
            <li key={idx} className="leading-relaxed">
              {renderInline(it)}
            </li>
          ))}
        </ol>
      );
      continue;
    }

    // Paragraph (coalesce adjacent plain lines)
    const paraLines: string[] = [trimmed];
    i++;
    while (
      i < lines.length &&
      lines[i].trim() &&
      !lines[i].trim().startsWith('#') &&
      !lines[i].trim().startsWith('```') &&
      !lines[i].trim().startsWith('>') &&
      !lines[i].trim().startsWith('|') &&
      !/^<svg[\s>]/i.test(lines[i].trim()) &&
      !/^[-*]\s+/.test(lines[i].trim()) &&
      !/^\d+\.\s+/.test(lines[i].trim())
    ) {
      paraLines.push(lines[i].trim());
      i++;
    }
    elements.push(
      <p key={key++} className="my-2.5 text-sm sm:text-[15px] leading-relaxed text-[var(--text-main)]/90">
        {renderInline(paraLines.join(' '))}
      </p>
    );
  }

  return <>{elements}</>;
}

function CheckQuizCard({ body }: { body: string }) {
  const [selected, setSelected] = useState<number | null>(null);
  const lines = body.split(/\r?\n/);
  const optStart = lines.findIndex((l) => /^- \[[ xX]\] /.test(l.trim()));
  const stem = (optStart === -1 ? lines : lines.slice(0, optStart)).join('\n').trim();
  const rest = optStart === -1 ? [] : lines.slice(optStart);
  const options: { label: string; correct: boolean }[] = [];
  const explanationLines: string[] = [];
  let parsingOptions = true;

  for (const l of rest) {
    const tr = l.trim();
    const m = tr.match(/^- \[([ xX])\]\s+(.*)$/);
    if (parsingOptions && m) {
      options.push({ correct: m[1].toLowerCase() === 'x', label: m[2] });
    } else if (tr || !parsingOptions) {
      parsingOptions = false;
      explanationLines.push(l);
    }
  }

  return (
    <div className="my-4 rounded-2xl border border-[var(--primary)]/30 bg-[var(--primary-soft)]/35 p-4 space-y-3">
      <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[var(--primary)]">
        <HelpCircle size={15} />
        <span>Quick Self-Check</span>
      </div>
      <div className="text-sm font-medium text-[var(--text-main)]">
        <MarkdownSection content={stem} />
      </div>
      <div className="space-y-2">
        {options.map((opt, idx) => {
          const isPicked = selected === idx;
          const revealed = selected !== null;
          let cls = 'border-[var(--border)] bg-[var(--surface)] hover:border-[var(--primary)]';
          if (revealed) {
            if (opt.correct) cls = 'border-emerald-500/60 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300';
            else if (isPicked) cls = 'border-red-500/60 bg-red-500/10 text-red-700 dark:text-red-300';
          }
          return (
            <button
              key={idx}
              type="button"
              onClick={() => setSelected(idx)}
              className={`flex w-full items-center gap-2.5 rounded-xl border px-3.5 py-2.5 text-left text-xs sm:text-sm transition-colors ${cls}`}
            >
              {revealed && opt.correct ? (
                <CheckCircle2 size={16} className="shrink-0 text-emerald-500" />
              ) : revealed && isPicked && !opt.correct ? (
                <XCircle size={16} className="shrink-0 text-red-500" />
              ) : (
                <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full border border-[var(--border)] text-[11px] font-semibold">
                  {String.fromCharCode(65 + idx)}
                </span>
              )}
              <span>{renderInline(opt.label)}</span>
            </button>
          );
        })}
      </div>
      {selected !== null && explanationLines.length > 0 && (
        <div className="rounded-xl bg-[var(--surface)] p-3 text-xs text-[var(--text-muted)] border border-[var(--border)]">
          <MarkdownSection content={explanationLines.join('\n')} />
        </div>
      )}
    </div>
  );
}

function RevealCard({ label, body }: { label: string; body: string }) {
  const [open, setOpen] = useState(false);
  const parts = body.split(/\n---\n/);
  const prompt = parts[0] || '';
  const answer = parts.slice(1).join('\n---\n').trim();

  return (
    <div className="my-4 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4 space-y-3">
      <div className="text-sm text-[var(--text-main)]">
        <MarkdownSection content={prompt} />
      </div>
      {answer && (
        <>
          <button
            type="button"
            onClick={() => setOpen((o) => !o)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--primary-soft)] px-3 py-1.5 text-xs font-semibold text-[var(--primary)] hover:opacity-90"
          >
            <Eye size={14} />
            <span>{open ? 'Hide explanation' : label || 'Reveal answer'}</span>
            {open ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
          </button>
          {open && (
            <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-hover)]/60 p-3.5 text-sm">
              <MarkdownSection content={answer} />
            </div>
          )}
        </>
      )}
    </div>
  );
}

function CompareCard({ caption, body }: { caption?: string; body: string }) {
  const panes = body.split(/\n---\n/).map((p) => p.trim()).filter(Boolean);
  return (
    <div className="my-4 rounded-2xl border border-[var(--border)] bg-[var(--surface)] overflow-hidden">
      {caption && (
        <div className="flex items-center gap-2 border-b border-[var(--border)] bg-[var(--surface-hover)] px-4 py-2 text-xs font-semibold text-[var(--text-main)]">
          <Columns size={14} className="text-[var(--primary)]" />
          <span>{caption}</span>
        </div>
      )}
      <div className={`grid gap-0 divide-y md:divide-y-0 md:divide-x divide-[var(--border)] ${panes.length >= 2 ? 'md:grid-cols-2' : 'grid-cols-1'}`}>
        {panes.map((pane, idx) => (
          <div key={idx} className="p-4">
            <MarkdownSection content={pane} />
          </div>
        ))}
      </div>
    </div>
  );
}

function DirectiveSection({ block }: { block: DirectiveBlock }) {
  const { name, attrs, body } = block;

  if (name === 'check') return <CheckQuizCard body={body} />;
  if (name === 'reveal') return <RevealCard label={attrs.label || 'Reveal answer'} body={body} />;
  if (name === 'compare') return <CompareCard caption={attrs.caption || attrs.title} body={body} />;

  if (name === 'figure' || name === 'widget') {
    const maxW = Number(attrs.maxw) || undefined;
    const hasSvg = /<svg[\s>]/i.test(body);
    return (
      <figure className="my-4 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4 sm:p-5 space-y-3">
        {name === 'widget' && attrs.title && (
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[var(--primary)]">
            <Sparkles size={14} />
            <span>{attrs.title}</span>
          </div>
        )}
        {body && <MarkdownSection content={body} figureMaxWidth={maxW} figureAlt={attrs.alt} />}
        {(attrs.caption || (!hasSvg && attrs.alt)) && (
          <figcaption className="text-xs text-center text-[var(--text-muted)] leading-relaxed pt-1">
            {attrs.caption || attrs.alt}
          </figcaption>
        )}
      </figure>
    );
  }

  if (name === 'trap') {
    return (
      <div className="my-4 rounded-2xl border border-amber-500/35 bg-amber-500/10 p-4 space-y-1.5">
        <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-amber-600 dark:text-amber-400">
          <AlertTriangle size={15} />
          <span>{attrs.title || 'Exam Trap'}</span>
        </div>
        <MarkdownSection content={body} />
      </div>
    );
  }

  if (name === 'mnemonic') {
    return (
      <div className="my-4 rounded-2xl border border-indigo-500/35 bg-indigo-500/10 p-4 space-y-1.5">
        <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-indigo-600 dark:text-indigo-400">
          <Lightbulb size={15} />
          <span>{attrs.title || 'Memory Aid'}</span>
        </div>
        <MarkdownSection content={body} />
      </div>
    );
  }

  if (name === 'shortcut' || name === 'steps' || name === 'recap') {
    return (
      <div className="my-4 rounded-2xl border border-emerald-500/35 bg-emerald-500/10 p-4 space-y-1.5">
        <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
          <BookmarkCheck size={15} />
          <span>{attrs.title || (name === 'recap' ? 'Key Takeaway' : name === 'steps' ? 'Step-by-Step' : 'Quick Shortcut')}</span>
        </div>
        <MarkdownSection content={body} />
      </div>
    );
  }

  if (name === 'askedin') {
    const qIds = body
      .split(/\r?\n/)
      .map((l) => l.replace(/^[-*]\s*/, '').trim())
      .filter(Boolean);
    return (
      <div className="my-4 rounded-xl border border-[var(--border)] bg-[var(--surface-hover)]/40 px-4 py-3">
        <span className="text-[11px] font-bold uppercase tracking-wider text-[var(--text-muted)] block mb-1.5">
          Previously asked in exam questions ({qIds.length})
        </span>
        <div className="flex flex-wrap gap-1.5">
          {qIds.slice(0, 18).map((id) => (
            <span key={id} className="rounded-md bg-[var(--surface)] border border-[var(--border)] px-2 py-0.5 font-mono text-[11px] text-[var(--text-muted)]">
              {id}
            </span>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="my-4 rounded-2xl border border-[var(--border)] bg-[var(--surface-hover)]/45 p-4 space-y-1.5">
      <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[var(--text-muted)]">
        <Info size={14} />
        <span>{attrs.title || (name === 'why' ? 'Exam Weightage' : name === 'story' ? 'Real-World Context' : name === 'next' ? 'Up Next' : 'Note')}</span>
      </div>
      <MarkdownSection content={body} />
    </div>
  );
}

export function RichLessonContent({ markdown, className = '' }: RichLessonContentProps) {
  const segments = splitSegments(markdown);
  const headingSeq = { value: 0 };
  return (
    <div className={`mwg-prose min-w-0 max-w-full space-y-1.5 ${className}`}>
      {segments.map((seg, idx) =>
        seg.type === 'directive' ? (
          <DirectiveSection key={idx} block={seg} />
        ) : (
          <MarkdownSection key={idx} content={seg.content} headingSeq={headingSeq} />
        )
      )}
    </div>
  );
}
