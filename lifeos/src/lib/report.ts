/**
 * Relatórios semanais, mensais e anuais calculados no aparelho a partir dos dados registrados.
 * Função pura (sem rede) para poder ser testada e exportada em CSV.
 */

import { consistency } from "./calc/habits";
import { goalPercent } from "./calc/goals";
import { periodReport } from "./calc/work";
import { addDays, addMonths, daysInRange, endOfMonth, fmtDate, fmtMonth, isoDateOf, round2, startOfWeek } from "./format";
import type { LifeData } from "./life-data";

export type Period = "week" | "month" | "year";

export function periodRange(kind: Period, anchor: string, weekStartsOn: 0 | 1 = 0): { from: string; to: string; label: string } {
  if (kind === "week") {
    const from = startOfWeek(anchor, weekStartsOn);
    const to = addDays(from, 6);
    return { from, to, label: `Semana de ${fmtDate(from)} a ${fmtDate(to)}` };
  }
  if (kind === "month") {
    const from = `${anchor.slice(0, 7)}-01`;
    const m = fmtMonth(from);
    return { from, to: endOfMonth(from), label: m.charAt(0).toUpperCase() + m.slice(1) };
  }
  const y = anchor.slice(0, 4);
  return { from: `${y}-01-01`, to: `${y}-12-31`, label: `Ano de ${y}` };
}

export function shiftAnchor(kind: Period, anchor: string, dir: 1 | -1): string {
  if (kind === "week") return addDays(anchor, 7 * dir);
  if (kind === "month") return addMonths(`${anchor.slice(0, 7)}-01`, dir);
  return `${Number(anchor.slice(0, 4)) + dir}-01-01`;
}

const within = (d: string, from: string, to: string) => d >= from && d <= to;

export interface PeriodMetrics {
  from: string;
  to: string;
  days: number;
  finance: { income: number; expense: number; result: number; savingsRate: number; pending: number; byCategory: { name: string; total: number }[]; txCount: number };
  tasks: { done: number; created: number; overdueOpen: number };
  focusMin: number;
  studyMin: number;
  habits: { name: string; done: number; scheduled: number; rate: number }[];
  habitRate: number;
  health: { workouts: number; workoutMin: number; waterAvgMl: number; mealDays: number; mealsPartial: boolean };
  learning: { lessons: number };
  goals: { title: string; percent: number; status: string }[];
  work: { worked: number; expected: number; balance: number; night: number } | null;
}

export function metrics(d: LifeData, from: string, to: string): PeriodMetrics {
  const today = d.today;
  const end = to < today ? to : today; // para hábitos/contagens, não considera o futuro
  const tx = d.tx.filter((t) => t.kind !== "transfer" && within(t.date, from, to));
  const income = tx.filter((t) => t.kind === "income").reduce((s, t) => s + Number(t.amount), 0);
  const expense = tx.filter((t) => t.kind === "expense").reduce((s, t) => s + Number(t.amount), 0);
  const pending = tx.filter((t) => t.kind === "expense" && t.status === "pending").reduce((s, t) => s + Number(t.amount), 0);
  const catTotals = new Map<string, number>();
  for (const t of tx) if (t.kind === "expense") catTotals.set(t.category_id ?? "", (catTotals.get(t.category_id ?? "") ?? 0) + Number(t.amount));
  const byCategory = Array.from(catTotals, ([id, total]) => ({ name: d.categories.find((c) => c.id === id)?.name ?? "Sem categoria", total: round2(total) })).sort((a, b) => b.total - a.total);

  const habits = from <= end ? d.habits.filter((h) => isoDateOf(h.created_at) <= end).map((h) => ({ name: h.name, ...consistency(h, d.habitLogs, from < isoDateOf(h.created_at) ? isoDateOf(h.created_at) : from, end) })) : [];
  const sched = habits.reduce((s, h) => s + h.scheduled, 0);
  const doneH = habits.reduce((s, h) => s + h.done, 0);

  const sessions = d.sessions.filter((s) => within(s.date, from, to));
  const workoutMin = sessions.reduce((s, x) => (x.started_at && x.ended_at ? s + Math.max(0, (Date.parse(x.ended_at) - Date.parse(x.started_at)) / 60000) : s), 0);
  const waterDays = new Map<string, number>();
  for (const w of d.water) if (within(w.date, from, to)) waterDays.set(w.date, (waterDays.get(w.date) ?? 0) + Number(w.ml));
  const mealDays = new Set(d.meals.filter((m) => within(m.date, from, to)).map((m) => m.date)).size;

  const time = d.time.filter((t) => within(isoDateOf(t.started_at), from, to));
  const job = d.jobs.find((j) => j.is_current);
  let work: PeriodMetrics["work"] = null;
  if (job && from <= end) {
    const r = periodReport(job, d.workLogs.filter((l) => l.job_id === job.id), from, end, "bank");
    if (r.worked > 0 || r.expected > 0) work = { worked: r.worked, expected: r.expected, balance: r.balance, night: r.night };
  }

  return {
    from,
    to,
    days: daysInRange(from, to).length,
    finance: { income: round2(income), expense: round2(expense), result: round2(income - expense), savingsRate: income > 0 ? Math.round(((income - expense) / income) * 100) : 0, pending: round2(pending), byCategory, txCount: tx.length },
    tasks: {
      done: d.tasks.filter((t) => t.done_at && within(isoDateOf(t.done_at), from, to)).length,
      created: d.tasks.filter((t) => within(isoDateOf(t.created_at), from, to)).length,
      overdueOpen: d.tasks.filter((t) => t.status !== "done" && t.due_date && t.due_date < (to < today ? to : today)).length,
    },
    focusMin: Math.round(time.filter((t) => !t.study_plan_id).reduce((s, t) => s + t.duration_sec, 0) / 60),
    studyMin: Math.round(time.filter((t) => t.study_plan_id).reduce((s, t) => s + t.duration_sec, 0) / 60),
    habits,
    habitRate: sched ? Math.round((doneH / sched) * 100) : 0,
    health: {
      workouts: sessions.length,
      workoutMin: Math.round(workoutMin),
      waterAvgMl: waterDays.size ? Math.round(Array.from(waterDays.values()).reduce((a, b) => a + b, 0) / waterDays.size) : 0,
      mealDays,
      mealsPartial: from < addDays(today, -60),
    },
    learning: { lessons: d.lessons.filter((l) => within(isoDateOf(l.completed_at), from, to)).length },
    goals: d.goals.filter((g) => g.status === "active" || (g.status === "done" && g.updated_at && within(isoDateOf(g.updated_at), from, to))).map((g) => ({ title: g.title, percent: goalPercent(g), status: g.status })),
    work,
  };
}

/** Série de receitas/despesas por subperíodo (dias da semana, semanas do mês, meses do ano). */
export function financeSeries(d: LifeData, kind: Period, from: string, to: string) {
  const buckets: { label: string; from: string; to: string }[] = [];
  if (kind === "year") for (let i = 0; i < 12; i++) { const f = addMonths(from, i); buckets.push({ label: fmtMonth(f).slice(0, 3), from: f, to: endOfMonth(f) }); }
  else if (kind === "month") { let f = from; let n = 1; while (f <= to) { const t = addDays(f, 6) > to ? to : addDays(f, 6); buckets.push({ label: `S${n++}`, from: f, to: t }); f = addDays(t, 1); } }
  else for (const day of daysInRange(from, to)) buckets.push({ label: fmtDate(day).slice(0, 5), from: day, to: day });
  return buckets.map((b) => {
    const tx = d.tx.filter((t) => t.kind !== "transfer" && within(t.date, b.from, b.to));
    return { label: b.label, income: round2(tx.filter((t) => t.kind === "income").reduce((s, t) => s + Number(t.amount), 0)), expense: round2(tx.filter((t) => t.kind === "expense").reduce((s, t) => s + Number(t.amount), 0)) };
  });
}

/** CSV (separador ";" e vírgula decimal, como o Excel em pt-BR espera). */
export function toCSV(rows: (string | number)[][]): string {
  const cell = (v: string | number) => {
    const s = typeof v === "number" ? String(v).replace(".", ",") : v;
    return /[";\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  return "﻿" + rows.map((r) => r.map(cell).join(";")).join("\r\n");
}

export function reportRows(m: PeriodMetrics, prev: PeriodMetrics, label: string): (string | number)[][] {
  const rows: (string | number)[][] = [["Relatório LifeOS", label], ["Período", `${fmtDate(m.from)} a ${fmtDate(m.to)}`], [], ["Seção", "Indicador", "Período", "Período anterior"]];
  const add = (s: string, k: string, a: number | string, b: number | string = "") => rows.push([s, k, a, b]);
  add("Finanças", "Receitas (R$)", m.finance.income, prev.finance.income);
  add("Finanças", "Despesas (R$)", m.finance.expense, prev.finance.expense);
  add("Finanças", "Resultado (R$)", m.finance.result, prev.finance.result);
  add("Finanças", "Taxa de poupança (%)", m.finance.savingsRate, prev.finance.savingsRate);
  add("Finanças", "Despesas pendentes (R$)", m.finance.pending, prev.finance.pending);
  for (const c of m.finance.byCategory) add("Despesas por categoria", c.name, c.total);
  add("Produtividade", "Tarefas concluídas", m.tasks.done, prev.tasks.done);
  add("Produtividade", "Tarefas criadas", m.tasks.created, prev.tasks.created);
  add("Produtividade", "Minutos de foco", m.focusMin, prev.focusMin);
  add("Hábitos", "Consistência geral (%)", m.habitRate, prev.habitRate);
  for (const h of m.habits) add("Hábitos", h.name, `${h.done}/${h.scheduled} (${h.rate}%)`);
  add("Saúde", "Treinos", m.health.workouts, prev.health.workouts);
  add("Saúde", "Minutos de treino", m.health.workoutMin, prev.health.workoutMin);
  add("Saúde", "Água média por dia registrado (ml)", m.health.waterAvgMl, prev.health.waterAvgMl);
  add("Aprendizado", "Lições concluídas", m.learning.lessons, prev.learning.lessons);
  add("Aprendizado", "Minutos de estudo", m.studyMin, prev.studyMin);
  if (m.work) {
    add("Trabalho", "Horas trabalhadas", round2(m.work.worked / 60), prev.work ? round2(prev.work.worked / 60) : "");
    add("Trabalho", "Saldo de horas", round2(m.work.balance / 60), prev.work ? round2(prev.work.balance / 60) : "");
  }
  for (const g of m.goals) add("Metas", g.title, `${g.percent}%`);
  return rows;
}
