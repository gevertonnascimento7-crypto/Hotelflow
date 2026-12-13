/**
 * Formatação e datas. Padrões: pt-BR, BRL, DD/MM/AAAA, 24 horas, fuso America/Bahia.
 * Datas "de calendário" são strings ISO (AAAA-MM-DD) para evitar erros de fuso.
 */

let currentTZ = "America/Bahia";
let currentCurrency = "BRL";

export function setLocalePrefs(prefs: { timezone?: string | null; currency?: string | null }) {
  if (prefs.timezone) {
    try {
      new Intl.DateTimeFormat("pt-BR", { timeZone: prefs.timezone });
      currentTZ = prefs.timezone;
    } catch {
      currentTZ = "America/Bahia";
    }
  }
  if (prefs.currency && /^[A-Z]{3}$/.test(prefs.currency)) currentCurrency = prefs.currency;
}
export const getTimezone = () => currentTZ;
export const getCurrency = () => currentCurrency;

// ---------------------------------------------------------------- números

export function money(value: number | string | null | undefined, opts: { compact?: boolean; sign?: boolean } = {}): string {
  const n = Number(value ?? 0);
  const v = Number.isFinite(n) ? n : 0;
  const s = new Intl.NumberFormat("pt-BR", {
    style: "currency",
    currency: currentCurrency,
    notation: opts.compact && Math.abs(v) >= 10000 ? "compact" : "standard",
    maximumFractionDigits: opts.compact && Math.abs(v) >= 10000 ? 1 : 2,
    minimumFractionDigits: opts.compact && Math.abs(v) >= 10000 ? 0 : 2,
  }).format(v);
  return opts.sign && v > 0 ? `+${s}` : s;
}

export function num(value: number | string | null | undefined, digits = 0): string {
  const n = Number(value ?? 0);
  return new Intl.NumberFormat("pt-BR", { maximumFractionDigits: digits, minimumFractionDigits: 0 }).format(Number.isFinite(n) ? n : 0);
}

export function pct(value: number, digits = 0): string {
  return `${num(Number.isFinite(value) ? value : 0, digits)}%`;
}

/** Converte texto digitado ("1.234,56", "1234.56", "R$ 10") em número. */
export function parseNumber(input: string | number | null | undefined): number | null {
  if (input === null || input === undefined) return null;
  if (typeof input === "number") return Number.isFinite(input) ? input : null;
  let s = input.replace(/[^\d,.-]/g, "").trim();
  if (!s) return null;
  const lastComma = s.lastIndexOf(",");
  const lastDot = s.lastIndexOf(".");
  if (lastComma > lastDot) s = s.replace(/\./g, "").replace(",", ".");
  else if (lastDot > lastComma && lastComma >= 0) s = s.replace(/,/g, "");
  else if (lastComma === -1 && (s.match(/\./g) ?? []).length > 1) s = s.replace(/\./g, "");
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
}

export const round2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;

// ---------------------------------------------------------------- datas

function partsInTZ(d: Date, tz = currentTZ) {
  const f = new Intl.DateTimeFormat("en-CA", {
    timeZone: tz,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  });
  const p = Object.fromEntries(f.formatToParts(d).map((x) => [x.type, x.value]));
  return { date: `${p.year}-${p.month}-${p.day}`, time: `${p.hour}:${p.minute}` };
}

/** Data de hoje (AAAA-MM-DD) no fuso do usuário. */
export function todayISO(now = new Date()): string {
  return partsInTZ(now).date;
}
/** Hora atual (HH:MM) no fuso do usuário. */
export function nowTime(now = new Date()): string {
  return partsInTZ(now).time;
}
/** Data (AAAA-MM-DD) de um instante, no fuso do usuário. */
export function isoDateOf(ts: string | Date): string {
  return partsInTZ(typeof ts === "string" ? new Date(ts) : ts).date;
}
export function timeOf(ts: string | Date): string {
  return partsInTZ(typeof ts === "string" ? new Date(ts) : ts).time;
}

function toUTC(iso: string): Date {
  const [y, m, d] = iso.slice(0, 10).split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d));
}
function fromUTC(d: Date): string {
  return d.toISOString().slice(0, 10);
}
export function addDays(iso: string, n: number): string {
  const d = toUTC(iso);
  d.setUTCDate(d.getUTCDate() + n);
  return fromUTC(d);
}
/** Soma meses mantendo o dia (limitado ao fim do mês). */
export function addMonths(iso: string, n: number, keepDay?: number): string {
  const [y, m, d] = iso.slice(0, 10).split("-").map(Number);
  const target = new Date(Date.UTC(y, m - 1 + n, 1));
  const last = new Date(Date.UTC(target.getUTCFullYear(), target.getUTCMonth() + 1, 0)).getUTCDate();
  target.setUTCDate(Math.min(keepDay ?? d, last));
  return fromUTC(target);
}
export function diffDays(a: string, b: string): number {
  return Math.round((toUTC(a).getTime() - toUTC(b).getTime()) / 86400000);
}
/** 0 = domingo ... 6 = sábado */
export function weekday(iso: string): number {
  return toUTC(iso).getUTCDay();
}
export function startOfMonth(iso: string): string {
  return `${iso.slice(0, 7)}-01`;
}
export function endOfMonth(iso: string): string {
  return addDays(addMonths(startOfMonth(iso), 1), -1);
}
export function startOfWeek(iso: string, weekStartsOn = 0): string {
  const wd = weekday(iso);
  return addDays(iso, -((wd - weekStartsOn + 7) % 7));
}
export function daysInRange(from: string, to: string): string[] {
  const out: string[] = [];
  for (let d = from; d <= to; d = addDays(d, 1)) out.push(d);
  return out;
}
export function monthKey(iso: string): string {
  return iso.slice(0, 7);
}

/** DD/MM/AAAA */
export function fmtDate(iso: string | null | undefined): string {
  if (!iso) return "—";
  const [y, m, d] = iso.slice(0, 10).split("-");
  return `${d}/${m}/${y}`;
}
/** DD/MM */
export function fmtDay(iso: string | null | undefined): string {
  if (!iso) return "—";
  const [, m, d] = iso.slice(0, 10).split("-");
  return `${d}/${m}`;
}
export const WEEKDAYS = ["domingo", "segunda", "terça", "quarta", "quinta", "sexta", "sábado"];
export const WEEKDAYS_SHORT = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];
export const MONTHS = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];
export const MONTHS_SHORT = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];

export function fmtMonth(iso: string): string {
  const [y, m] = iso.split("-").map(Number);
  return `${MONTHS[m - 1]} de ${y}`;
}
export function fmtMonthShort(iso: string): string {
  const [y, m] = iso.split("-").map(Number);
  return `${MONTHS_SHORT[m - 1]}/${String(y).slice(2)}`;
}
export function fmtLongDate(iso: string): string {
  const [, m, d] = iso.split("-").map(Number);
  return `${WEEKDAYS[weekday(iso)]}, ${d} de ${MONTHS[m - 1]}`;
}
export function fmtDateTime(ts: string | null | undefined): string {
  if (!ts) return "—";
  return `${fmtDate(isoDateOf(ts))} ${timeOf(ts)}`;
}
export function fmtTime(t: string | null | undefined): string {
  return t ? t.slice(0, 5) : "—";
}
/** "hoje", "amanhã", "ontem", "em 3 dias", "há 2 dias" */
export function relativeDay(iso: string, today = todayISO()): string {
  const d = diffDays(iso, today);
  if (d === 0) return "hoje";
  if (d === 1) return "amanhã";
  if (d === -1) return "ontem";
  return d > 0 ? `em ${d} dias` : `há ${-d} dias`;
}
export function fmtDuration(sec: number): string {
  const s = Math.max(0, Math.round(sec));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  if (h) return `${h}h${m ? ` ${String(m).padStart(2, "0")}min` : ""}`;
  if (m) return `${m}min`;
  return `${s}s`;
}
export function fmtHours(hours: number): string {
  const sign = hours < 0 ? "-" : "";
  const total = Math.round(Math.abs(hours) * 60);
  return `${sign}${Math.floor(total / 60)}h${String(total % 60).padStart(2, "0")}`;
}

/** Converte uma data + hora local (fuso do usuário) para ISO UTC. */
export function localToISO(date: string, time = "00:00", tz = currentTZ): string {
  const [y, mo, d] = date.split("-").map(Number);
  const [h, mi] = time.split(":").map(Number);
  const guess = Date.UTC(y, mo - 1, d, h, mi);
  // diferença entre o horário no fuso e UTC naquele instante
  const p = partsInTZ(new Date(guess), tz);
  const [py, pmo, pd] = p.date.split("-").map(Number);
  const [ph, pmi] = p.time.split(":").map(Number);
  const asTz = Date.UTC(py, pmo - 1, pd, ph, pmi);
  return new Date(guess - (asTz - guess)).toISOString();
}

export function uuid(): string {
  const c = globalThis.crypto as Crypto;
  if (typeof c.randomUUID === "function") return c.randomUUID();
  const b = new Uint8Array(16);
  c.getRandomValues(b);
  b[6] = (b[6] & 0x0f) | 0x40;
  b[8] = (b[8] & 0x3f) | 0x80;
  const h = [...b].map((x) => x.toString(16).padStart(2, "0")).join("");
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}

/** Minutos → "7h20" (com sinal se negativo). */
export function fmtMinutes(min: number): string {
  return fmtHours(min / 60);
}

/** Minúsculas sem acentos, para buscas tolerantes. */
export function fold(s: string): string {
  return s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
}
