"use client";

/**
 * Renderizador de Markdown seguro e mínimo: gera elementos React (nunca HTML bruto),
 * então nenhum conteúdo da anotação é interpretado como HTML/script.
 * Suporta: títulos, listas, tarefas, citações, blocos de código, negrito, itálico,
 * código inline, links http(s) e [[ligações internas]].
 */

import Link from "next/link";
import { Fragment, type ReactNode } from "react";

export type WikiResolver = (title: string) => string | null;

const SAFE_URL = /^(https?:\/\/|mailto:)/i;

function inline(text: string, resolve: WikiResolver | undefined, key: string): ReactNode[] {
  const out: ReactNode[] = [];
  const re = /(\[\[([^\]]{1,200})\]\])|(\[([^\]]{1,300})\]\(([^)\s]{1,1000})\))|(`([^`]+)`)|(\*\*([^*]+)\*\*)|(\*([^*\s][^*]*)\*)|(https?:\/\/[^\s<>()]+)/g;
  let last = 0;
  let m: RegExpExecArray | null;
  let i = 0;
  while ((m = re.exec(text))) {
    if (m.index > last) out.push(text.slice(last, m.index));
    const k = `${key}-${i++}`;
    if (m[1]) {
      const title = m[2].trim();
      const id = resolve?.(title);
      out.push(id ? <Link key={k} href={`/cerebro/${id}`} className="text-accent underline decoration-dotted">{title}</Link> : <span key={k} className="text-muted" title="Anotação não encontrada">[[{title}]]</span>);
    } else if (m[3]) {
      const url = m[5];
      out.push(SAFE_URL.test(url) ? <a key={k} href={url} target="_blank" rel="noopener noreferrer" className="text-accent underline">{m[4]}</a> : <span key={k}>{m[4]}</span>);
    } else if (m[6]) out.push(<code key={k} className="rounded bg-subtle px-1 font-mono text-[0.9em]">{m[7]}</code>);
    else if (m[8]) out.push(<strong key={k}>{inline(m[9], resolve, k)}</strong>);
    else if (m[10]) out.push(<em key={k}>{inline(m[11], resolve, k)}</em>);
    else if (m[12]) out.push(<a key={k} href={m[12]} target="_blank" rel="noopener noreferrer" className="break-all text-accent underline">{m[12]}</a>);
    last = re.lastIndex;
  }
  if (last < text.length) out.push(text.slice(last));
  return out;
}

export function Markdown({ text, resolve, onToggleTask }: { text: string; resolve?: WikiResolver; onToggleTask?: (line: number) => void }) {
  const lines = text.replace(/\r\n?/g, "\n").split("\n");
  const blocks: ReactNode[] = [];
  let i = 0;
  while (i < lines.length) {
    const line = lines[i];
    const k = `b${i}`;
    if (/^```/.test(line)) {
      const buf: string[] = [];
      i++;
      while (i < lines.length && !/^```/.test(lines[i])) buf.push(lines[i++]);
      i++;
      blocks.push(<pre key={k} className="overflow-x-auto rounded-lg bg-subtle p-3 font-mono text-xs">{buf.join("\n")}</pre>);
      continue;
    }
    const h = /^(#{1,4})\s+(.*)$/.exec(line);
    if (h) {
      const cls = ["text-xl font-semibold", "text-lg font-semibold", "text-base font-semibold", "text-sm font-semibold"][h[1].length - 1];
      blocks.push(<p key={k} role="heading" aria-level={h[1].length + 1} className={`${cls} mt-3`}>{inline(h[2], resolve, k)}</p>);
      i++;
      continue;
    }
    if (/^>\s?/.test(line)) {
      const buf: string[] = [];
      while (i < lines.length && /^>\s?/.test(lines[i])) buf.push(lines[i++].replace(/^>\s?/, ""));
      blocks.push(<blockquote key={k} className="border-l-2 border-border pl-3 text-muted">{buf.map((b, j) => <p key={j}>{inline(b, resolve, `${k}-${j}`)}</p>)}</blockquote>);
      continue;
    }
    if (/^\s*([-*]|\d+[.)])\s+/.test(line)) {
      const ordered = /^\s*\d+[.)]\s+/.test(line);
      const items: ReactNode[] = [];
      while (i < lines.length && /^\s*([-*]|\d+[.)])\s+/.test(lines[i])) {
        const ln = i;
        const body = lines[i].replace(/^\s*([-*]|\d+[.)])\s+/, "");
        const task = /^\[( |x|X)\]\s+(.*)$/.exec(body);
        items.push(
          task ? (
            <li key={ln} className="flex list-none items-start gap-2 -ml-5">
              <input type="checkbox" className="mt-1 size-4 accent-[var(--accent)]" checked={task[1] !== " "} disabled={!onToggleTask} onChange={() => onToggleTask?.(ln)} aria-label={task[2]} />
              <span className={task[1] !== " " ? "text-muted line-through" : ""}>{inline(task[2], resolve, `${k}-${ln}`)}</span>
            </li>
          ) : (
            <li key={ln}>{inline(body, resolve, `${k}-${ln}`)}</li>
          ),
        );
        i++;
      }
      blocks.push(ordered ? <ol key={k} className="list-decimal space-y-1 pl-5">{items}</ol> : <ul key={k} className="list-disc space-y-1 pl-5">{items}</ul>);
      continue;
    }
    if (/^(-{3,}|\*{3,})$/.test(line.trim())) {
      blocks.push(<hr key={k} className="my-3 border-border" />);
      i++;
      continue;
    }
    if (!line.trim()) {
      i++;
      continue;
    }
    const buf: string[] = [];
    while (i < lines.length && lines[i].trim() && !/^(#{1,4}\s|>|```|\s*([-*]|\d+[.)])\s+)/.test(lines[i])) buf.push(lines[i++]);
    blocks.push(<p key={k}>{buf.map((b, j) => <Fragment key={j}>{j > 0 && <br />}{inline(b, resolve, `${k}-${j}`)}</Fragment>)}</p>);
  }
  return <div className="space-y-2 break-words text-sm leading-relaxed">{blocks}</div>;
}

/** Títulos citados como [[título]] no texto. */
export function wikiTitles(text: string): string[] {
  return Array.from(new Set(Array.from(text.matchAll(/\[\[([^\]]{1,200})\]\]/g), (m) => m[1].trim()))).filter(Boolean);
}
