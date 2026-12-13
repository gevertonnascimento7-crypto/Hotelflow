/**
 * Hábitos: sequência, consistência e metas semanais.
 * Filosofia: dias não programados não quebram a sequência, e o dia de hoje ainda em aberto também não.
 */
import { addDays, startOfWeek, weekday } from "../format";

export interface HabitLike {
  id: string;
  days: number[];
  target_count: number;
  weekly_target: number | null;
  created_at: string;
}
export interface LogLike {
  habit_id: string;
  date: string;
  count: number;
}

export function isScheduled(h: Pick<HabitLike, "days">, date: string) {
  return h.days.includes(weekday(date));
}
export function isDone(h: Pick<HabitLike, "target_count">, count: number | undefined) {
  return (count ?? 0) >= h.target_count;
}

function logMap(logs: LogLike[], habitId: string) {
  const m = new Map<string, number>();
  for (const l of logs) if (l.habit_id === habitId) m.set(l.date, l.count);
  return m;
}

/** Sequência atual de dias programados cumpridos. */
export function currentStreak(h: HabitLike, logs: LogLike[], today: string): number {
  const m = logMap(logs, h.id);
  const start = h.created_at.slice(0, 10);
  let streak = 0;
  let d = today;
  // hoje em aberto não quebra
  if (isScheduled(h, d) && !isDone(h, m.get(d))) d = addDays(d, -1);
  for (let i = 0; i < 3650 && d >= start; i++, d = addDays(d, -1)) {
    if (!isScheduled(h, d)) continue;
    if (isDone(h, m.get(d))) streak++;
    else break;
  }
  return streak;
}

export function bestStreak(h: HabitLike, logs: LogLike[], today: string): number {
  const m = logMap(logs, h.id);
  let best = 0;
  let cur = 0;
  for (let d = h.created_at.slice(0, 10); d <= today; d = addDays(d, 1)) {
    if (!isScheduled(h, d)) continue;
    if (isDone(h, m.get(d))) best = Math.max(best, ++cur);
    else if (d !== today) cur = 0;
  }
  return best;
}

/** Percentual de dias programados cumpridos no período (dias antes da criação não contam). */
export function consistency(h: HabitLike, logs: LogLike[], from: string, to: string): { done: number; scheduled: number; rate: number } {
  const m = logMap(logs, h.id);
  const start = h.created_at.slice(0, 10) > from ? h.created_at.slice(0, 10) : from;
  let done = 0;
  let scheduled = 0;
  for (let d = start; d <= to; d = addDays(d, 1)) {
    if (!isScheduled(h, d)) continue;
    scheduled++;
    if (isDone(h, m.get(d))) done++;
  }
  return { done, scheduled, rate: scheduled ? Math.round((done / scheduled) * 100) : 0 };
}

/** Progresso na meta semanal (ex.: 3x por semana). */
export function weeklyProgress(h: HabitLike, logs: LogLike[], today: string, weekStartsOn = 0) {
  const from = startOfWeek(today, weekStartsOn);
  const m = logMap(logs, h.id);
  let done = 0;
  for (let d = from; d <= today; d = addDays(d, 1)) if (isDone(h, m.get(d))) done++;
  const target = h.weekly_target ?? h.days.length;
  return { done, target, rate: target ? Math.min(100, Math.round((done / target) * 100)) : 0 };
}
