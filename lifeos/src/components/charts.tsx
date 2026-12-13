"use client";

/**
 * Gráficos leves em SVG (sem bibliotecas): linhas com cursor e dica, barras com dica por barra,
 * barras horizontais por categoria e calendário de consistência. Cada gráfico tem "Ver tabela".
 * Cores categóricas em ordem fixa (--series-1..8), validadas para daltonismo.
 */

import { useEffect, useRef, useState, type ReactNode } from "react";
import { cn } from "@/lib/cn";

export const SERIES = Array.from({ length: 8 }, (_, i) => `var(--series-${i + 1})`);

function useWidth<T extends HTMLElement>(): [React.RefObject<T | null>, number] {
  const ref = useRef<T>(null);
  const [w, setW] = useState(320);
  useEffect(() => {
    if (!ref.current) return;
    const ro = new ResizeObserver(([e]) => setW(Math.max(160, Math.floor(e.contentRect.width))));
    ro.observe(ref.current);
    return () => ro.disconnect();
  }, []);
  return [ref, w];
}

function niceMax(v: number): number {
  if (v <= 0) return 1;
  const p = Math.pow(10, Math.floor(Math.log10(v)));
  const n = v / p;
  return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 5 ? 5 : 10) * p;
}

function Legend({ items }: { items: { name: string; color: string }[] }) {
  if (items.length < 2) return null;
  return (
    <div className="mb-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted">
      {items.map((s) => (
        <span key={s.name} className="inline-flex items-center gap-1.5">
          <span className="inline-block size-2.5 rounded-full" style={{ background: s.color }} />
          {s.name}
        </span>
      ))}
    </div>
  );
}

function DataTable({ head, rows }: { head: string[]; rows: (string | number)[][] }) {
  return (
    <details className="mt-1 text-xs text-muted no-print">
      <summary className="cursor-pointer select-none py-1">Ver tabela</summary>
      <div className="max-h-56 overflow-auto">
        <table className="w-full text-left tabular">
          <thead>
            <tr>{head.map((h) => <th key={h} className="py-1 pr-2 font-medium text-fg">{h}</th>)}</tr>
          </thead>
          <tbody>
            {rows.map((r, i) => (
              <tr key={i} className="border-t border-border">
                {r.map((c, j) => <td key={j} className="py-1 pr-2">{c}</td>)}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </details>
  );
}

export interface LineSeries {
  name: string;
  values: (number | null)[];
  color?: string;
}

export function LineChart({
  labels,
  series,
  height = 180,
  format = (v: number) => String(v),
  zeroBased = true,
  emptyText = "Sem dados no período.",
}: {
  labels: string[];
  series: LineSeries[];
  height?: number;
  format?: (v: number) => string;
  zeroBased?: boolean;
  emptyText?: string;
}) {
  const [ref, width] = useWidth<HTMLDivElement>();
  const [hover, setHover] = useState<number | null>(null);
  const all = series.flatMap((s) => s.values.filter((v): v is number => v != null));
  if (!all.length || labels.length === 0) return <p className="py-8 text-center text-sm text-muted">{emptyText}</p>;
  const pad = { l: 8, r: 8, t: 10, b: 22 };
  const rawMin = Math.min(...all);
  const rawMax = Math.max(...all);
  const min = zeroBased ? Math.min(0, rawMin) : rawMin - (rawMax - rawMin || Math.abs(rawMax) || 1) * 0.1;
  const max = zeroBased ? niceMax(Math.max(rawMax, 0)) : rawMax + (rawMax - rawMin || Math.abs(rawMax) || 1) * 0.1;
  const iw = width - pad.l - pad.r;
  const ih = height - pad.t - pad.b;
  const x = (i: number) => pad.l + (labels.length === 1 ? iw / 2 : (i / (labels.length - 1)) * iw);
  const y = (v: number) => pad.t + ih - ((v - min) / (max - min || 1)) * ih;
  const colors = series.map((s, i) => s.color ?? SERIES[i % 8]);
  const step = Math.max(1, Math.ceil(labels.length / Math.max(2, Math.floor(iw / 56))));

  function onMove(e: React.PointerEvent<SVGSVGElement>) {
    const rect = e.currentTarget.getBoundingClientRect();
    const px = e.clientX - rect.left;
    const i = labels.length === 1 ? 0 : Math.round(((px - pad.l) / iw) * (labels.length - 1));
    setHover(Math.max(0, Math.min(labels.length - 1, i)));
  }

  return (
    <div ref={ref} className="relative w-full">
      <Legend items={series.map((s, i) => ({ name: s.name, color: colors[i] }))} />
      <svg
        width={width}
        height={height}
        role="img"
        aria-label={`Gráfico de linhas: ${series.map((s) => s.name).join(", ")}`}
        onPointerMove={onMove}
        onPointerDown={onMove}
        onPointerLeave={() => setHover(null)}
        className="touch-pan-y select-none"
      >
        {[0, 0.5, 1].map((f) => (
          <line key={f} x1={pad.l} x2={width - pad.r} y1={pad.t + ih * f} y2={pad.t + ih * f} stroke="var(--grid)" strokeWidth={1} />
        ))}
        {min < 0 && max > 0 && <line x1={pad.l} x2={width - pad.r} y1={y(0)} y2={y(0)} stroke="var(--muted)" strokeWidth={1} opacity={0.5} />}
        {series.map((s, si) => {
          const pts = s.values.map((v, i) => (v == null ? null : `${x(i)},${y(v)}`));
          const segments: string[][] = [[]];
          pts.forEach((p) => (p ? segments[segments.length - 1].push(p) : segments.push([])));
          return (
            <g key={s.name}>
              {segments.filter((seg) => seg.length).map((seg, k) => (
                <polyline key={k} points={seg.join(" ")} fill="none" stroke={colors[si]} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
              ))}
              {labels.length <= 16 &&
                s.values.map((v, i) => v != null && <circle key={i} cx={x(i)} cy={y(v)} r={hover === i ? 4.5 : 2.5} fill={colors[si]} stroke="var(--surface)" strokeWidth={2} />)}
            </g>
          );
        })}
        {labels.map((l, i) =>
          i % step === 0 || i === labels.length - 1 ? (
            <text key={i} x={x(i)} y={height - 6} textAnchor={i === 0 ? "start" : i === labels.length - 1 ? "end" : "middle"} fontSize={10} fill="var(--muted)">
              {l}
            </text>
          ) : null,
        )}
        <text x={pad.l + 2} y={pad.t + 9} fontSize={10} fill="var(--muted)">{format(max)}</text>
        {hover != null && <line x1={x(hover)} x2={x(hover)} y1={pad.t} y2={pad.t + ih} stroke="var(--muted)" strokeDasharray="3 3" strokeWidth={1} />}
      </svg>
      {hover != null && (
        <div
          className="pointer-events-none absolute top-6 z-10 rounded-lg border border-border bg-surface px-2.5 py-1.5 text-xs shadow-lg"
          style={{ left: Math.min(Math.max(0, x(hover) - 70), width - 150) }}
        >
          <div className="mb-0.5 font-medium">{labels[hover]}</div>
          {series.map((s, si) => (
            <div key={s.name} className="flex items-center gap-1.5 tabular">
              <span className="inline-block size-2 rounded-full" style={{ background: colors[si] }} />
              <span className="text-muted">{s.name}:</span> {s.values[hover] == null ? "—" : format(s.values[hover]!)}
            </div>
          ))}
        </div>
      )}
      <DataTable head={["", ...series.map((s) => s.name)]} rows={labels.map((l, i) => [l, ...series.map((s) => (s.values[i] == null ? "—" : format(s.values[i]!)))])} />
    </div>
  );
}

export interface BarSeries {
  name: string;
  values: number[];
  color?: string;
}

/** Barras verticais (agrupadas quando há mais de uma série). */
export function BarChart({
  labels,
  series,
  height = 180,
  format = (v: number) => String(v),
  emptyText = "Sem dados no período.",
}: {
  labels: string[];
  series: BarSeries[];
  height?: number;
  format?: (v: number) => string;
  emptyText?: string;
}) {
  const [ref, width] = useWidth<HTMLDivElement>();
  const [hover, setHover] = useState<number | null>(null);
  const all = series.flatMap((s) => s.values);
  if (!labels.length || all.every((v) => !v)) return <p className="py-8 text-center text-sm text-muted">{emptyText}</p>;
  const pad = { l: 4, r: 4, t: 14, b: 22 };
  const rawMin = Math.min(0, ...all);
  const max = niceMax(Math.max(0, ...all));
  const min = rawMin < 0 ? -niceMax(-rawMin) : 0;
  const iw = width - pad.l - pad.r;
  const ih = height - pad.t - pad.b;
  const group = iw / labels.length;
  const gap = 2;
  const barW = Math.max(3, Math.min(28, (group * 0.72 - gap * (series.length - 1)) / series.length));
  const y = (v: number) => pad.t + ih - ((v - min) / (max - min || 1)) * ih;
  const colors = series.map((s, i) => s.color ?? SERIES[i % 8]);
  const step = Math.max(1, Math.ceil(labels.length / Math.max(2, Math.floor(iw / 44))));

  return (
    <div ref={ref} className="relative w-full">
      <Legend items={series.map((s, i) => ({ name: s.name, color: colors[i] }))} />
      <svg width={width} height={height} role="img" aria-label={`Gráfico de barras: ${series.map((s) => s.name).join(", ")}`} onPointerLeave={() => setHover(null)} className="select-none">
        {[0, 0.5, 1].map((f) => (
          <line key={f} x1={pad.l} x2={width - pad.r} y1={pad.t + ih * f} y2={pad.t + ih * f} stroke="var(--grid)" strokeWidth={1} />
        ))}
        {labels.map((l, i) => {
          const gx = pad.l + i * group + (group - (barW * series.length + gap * (series.length - 1))) / 2;
          return (
            <g key={i} onPointerEnter={() => setHover(i)} onPointerDown={() => setHover(i)}>
              <rect x={pad.l + i * group} y={pad.t} width={group} height={ih} fill="transparent" />
              {series.map((s, si) => {
                const v = s.values[i] ?? 0;
                const top = y(Math.max(0, v));
                const h = Math.max(v === 0 ? 0 : 1.5, Math.abs(y(v) - y(0)));
                const r = Math.min(4, barW / 2, h);
                const bx = gx + si * (barW + gap);
                return v >= 0 ? (
                  <path
                    key={si}
                    d={`M${bx},${top + h} V${top + r} Q${bx},${top} ${bx + r},${top} H${bx + barW - r} Q${bx + barW},${top} ${bx + barW},${top + r} V${top + h} Z`}
                    fill={colors[si]}
                    opacity={hover == null || hover === i ? 1 : 0.45}
                  />
                ) : (
                  <path
                    key={si}
                    d={`M${bx},${y(0)} V${y(0) + h - r} Q${bx},${y(0) + h} ${bx + r},${y(0) + h} H${bx + barW - r} Q${bx + barW},${y(0) + h} ${bx + barW},${y(0) + h - r} V${y(0)} Z`}
                    fill={colors[si]}
                    opacity={hover == null || hover === i ? 1 : 0.45}
                  />
                );
              })}
              {(i % step === 0 || i === labels.length - 1) && (
                <text x={pad.l + i * group + group / 2} y={height - 6} textAnchor="middle" fontSize={10} fill="var(--muted)">
                  {l}
                </text>
              )}
            </g>
          );
        })}
        {min < 0 && <line x1={pad.l} x2={width - pad.r} y1={y(0)} y2={y(0)} stroke="var(--muted)" strokeWidth={1} opacity={0.6} />}
        <text x={pad.l + 2} y={pad.t - 4} fontSize={10} fill="var(--muted)">{format(max)}</text>
      </svg>
      {hover != null && (
        <div
          className="pointer-events-none absolute top-6 z-10 rounded-lg border border-border bg-surface px-2.5 py-1.5 text-xs shadow-lg"
          style={{ left: Math.min(Math.max(0, pad.l + hover * group + group / 2 - 70), width - 150) }}
        >
          <div className="mb-0.5 font-medium">{labels[hover]}</div>
          {series.map((s, si) => (
            <div key={s.name} className="flex items-center gap-1.5 tabular">
              <span className="inline-block size-2 rounded-full" style={{ background: colors[si] }} />
              {series.length > 1 && <span className="text-muted">{s.name}:</span>} {format(s.values[hover] ?? 0)}
            </div>
          ))}
        </div>
      )}
      <DataTable head={["", ...series.map((s) => s.name)]} rows={labels.map((l, i) => [l, ...series.map((s) => format(s.values[i] ?? 0))])} />
    </div>
  );
}

/** Lista de barras horizontais (ex.: despesas por categoria). Rótulos e valores em cor de texto. */
export function HBarList({
  items,
  format = (v: number) => String(v),
  max,
}: {
  items: { label: ReactNode; value: number; sub?: ReactNode; over?: boolean }[];
  format?: (v: number) => string;
  max?: number;
}) {
  if (!items.length) return <p className="py-6 text-center text-sm text-muted">Sem dados no período.</p>;
  const m = max ?? Math.max(...items.map((i) => i.value), 1);
  return (
    <ul className="space-y-2.5">
      {items.map((it, i) => (
        <li key={i}>
          <div className="mb-1 flex items-baseline justify-between gap-2 text-sm">
            <span className="min-w-0 truncate">{it.label}</span>
            <span className="shrink-0 tabular text-muted">
              {format(it.value)}
              {it.sub ? <span className="ml-1 text-xs">{it.sub}</span> : null}
            </span>
          </div>
          <div className="h-1.5 w-full overflow-hidden rounded-full bg-subtle">
            <div className={cn("h-full rounded-full", it.over ? "bg-bad" : "bg-accent")} style={{ width: `${Math.min(100, (it.value / m) * 100)}%` }} />
          </div>
        </li>
      ))}
    </ul>
  );
}

/** Calendário de consistência (intensidade = fração da meta do dia). */
export function Heatmap({
  days,
  value,
  title,
  weeks = 15,
}: {
  days: string[];
  value: (iso: string) => number | null; // null = não programado
  title?: (iso: string) => string;
  weeks?: number;
}) {
  const last = days.slice(-weeks * 7);
  const first = last[0];
  const lead = first ? new Date(first + "T12:00:00Z").getUTCDay() : 0;
  const cells: (string | null)[] = [...Array(lead).fill(null), ...last];
  const cols = Math.ceil(cells.length / 7);
  return (
    <div className="overflow-x-auto no-scrollbar">
      <div className="grid grid-flow-col gap-[3px]" style={{ gridTemplateRows: "repeat(7, 12px)", gridTemplateColumns: `repeat(${cols}, 12px)` }}>
        {cells.map((d, i) => {
          if (!d) return <span key={i} />;
          const v = value(d);
          return (
            <span
              key={d}
              title={title?.(d) ?? d}
              className="rounded-[3px]"
              style={{
                background: v == null ? "transparent" : v <= 0 ? "var(--subtle)" : "var(--accent)",
                opacity: v == null ? 1 : v <= 0 ? 1 : 0.35 + Math.min(1, v) * 0.65,
                outline: v == null ? "1px dashed var(--border)" : undefined,
                outlineOffset: -1,
              }}
            />
          );
        })}
      </div>
      <div className="mt-2 flex items-center gap-3 text-[11px] text-muted">
        <span className="inline-flex items-center gap-1"><span className="size-2.5 rounded-[3px] bg-subtle" /> não feito</span>
        <span className="inline-flex items-center gap-1"><span className="size-2.5 rounded-[3px] bg-accent" /> feito</span>
        <span className="inline-flex items-center gap-1"><span className="size-2.5 rounded-[3px] outline-1 outline-dashed outline-border" /> não programado</span>
      </div>
    </div>
  );
}

export function Ring({ value, size = 56, stroke = 6, label }: { value: number; size?: number; stroke?: number; label?: ReactNode }) {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const v = Math.max(0, Math.min(100, value));
  return (
    <div className="relative inline-flex items-center justify-center" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90" aria-hidden>
        <circle cx={size / 2} cy={size / 2} r={r} stroke="var(--subtle)" strokeWidth={stroke} fill="none" />
        <circle cx={size / 2} cy={size / 2} r={r} stroke="var(--accent)" strokeWidth={stroke} fill="none" strokeLinecap="round" strokeDasharray={`${(v / 100) * c} ${c}`} />
      </svg>
      <span className="absolute text-xs font-semibold tabular">{label ?? `${Math.round(v)}%`}</span>
    </div>
  );
}
