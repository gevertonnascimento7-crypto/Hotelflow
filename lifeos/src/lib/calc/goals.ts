/** Metas: progresso, ritmo e projeção — indicadores objetivos, sem notas arbitrárias. */
import { addDays, diffDays, round2 } from "../format";

export interface GoalLike {
  start_value: number | string;
  target_value: number | string | null;
  current_value: number | string;
  start_date: string;
  deadline: string | null;
}

export function goalPercent(g: GoalLike): number {
  if (g.target_value == null) return 0;
  const s = Number(g.start_value);
  const t = Number(g.target_value);
  const c = Number(g.current_value);
  if (t === s) return c === t ? 100 : 0;
  return Math.max(0, Math.min(100, round2(((c - s) / (t - s)) * 100)));
}

export function goalRemaining(g: GoalLike): number {
  if (g.target_value == null) return 0;
  const t = Number(g.target_value);
  const c = Number(g.current_value);
  const increasing = t >= Number(g.start_value);
  return round2(Math.max(0, increasing ? t - c : c - t));
}

/** Quanto precisa avançar por mês para cumprir o prazo. */
export function monthlyNeeded(g: GoalLike, today: string): number | null {
  if (!g.deadline || g.target_value == null) return null;
  const days = diffDays(g.deadline, today);
  if (days <= 0) return goalRemaining(g);
  return round2(goalRemaining(g) / Math.max(1, days / 30.44));
}

/** Projeção pelo ritmo observado desde o início (linear). */
export function projectedDate(g: GoalLike, today: string): string | null {
  if (g.target_value == null) return null;
  const elapsed = diffDays(today, g.start_date);
  const progressed = Math.abs(Number(g.current_value) - Number(g.start_value));
  if (elapsed <= 0 || progressed <= 0) return null;
  const remaining = goalRemaining(g);
  if (remaining <= 0) return today;
  const rate = progressed / elapsed;
  return addDays(today, Math.ceil(remaining / rate));
}

/** Situação em relação ao prazo: compara % atingido com % de tempo decorrido. */
export function paceStatus(g: GoalLike, today: string): "ahead" | "on_track" | "behind" | "no_deadline" {
  if (!g.deadline || g.target_value == null) return "no_deadline";
  const total = diffDays(g.deadline, g.start_date);
  const elapsed = Math.min(total, Math.max(0, diffDays(today, g.start_date)));
  const timePct = total > 0 ? (elapsed / total) * 100 : 100;
  const p = goalPercent(g);
  if (p >= timePct + 10) return "ahead";
  if (p >= timePct - 10) return "on_track";
  return "behind";
}

export const HORIZON_DAYS: Record<string, number> = { "30d": 30, "90d": 90, "1y": 365, "3y": 1095, "5y": 1826, "10y": 3652 };
