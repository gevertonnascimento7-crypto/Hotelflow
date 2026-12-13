"use client";

import { Award, Lock } from "lucide-react";
import { BarChart, LineChart } from "@/components/charts";
import { useAuth } from "@/components/providers";
import { Card, CardTitle, Empty, Loading, PageHeader, Progress } from "@/components/ui";
import { activityCounts } from "@/lib/assistant/engine";
import { monthSummary } from "@/lib/calc/finance";
import { ACHIEVEMENTS, levelFrom, xpFrom } from "@/lib/calc/gamification";
import { consistency } from "@/lib/calc/habits";
import { cn } from "@/lib/cn";
import { addMonths, endOfMonth, fmtDate, fmtMonthShort, isoDateOf, money, num } from "@/lib/format";
import { useLifeData, type LifeData } from "@/lib/life-data";

function monthMetrics(d: LifeData, m: string) {
  const from = `${m}-01`;
  const to = endOfMonth(from) < d.today ? endOfMonth(from) : d.today;
  const fin = monthSummary(d.tx, m);
  const habitRates = d.habits.map((h) => consistency(h, d.habitLogs, from, to)).filter((c) => c.scheduled > 0);
  return {
    tasks: d.tasks.filter((t) => t.done_at && isoDateOf(t.done_at).startsWith(m)).length,
    habits: habitRates.length ? Math.round(habitRates.reduce((s, c) => s + c.rate, 0) / habitRates.length) : null,
    workouts: d.sessions.filter((s) => s.date.startsWith(m)).length,
    studyMin: Math.round(d.time.filter((t) => t.study_plan_id && isoDateOf(t.started_at).startsWith(m)).reduce((s, t) => s + t.duration_sec, 0) / 60),
    focusMin: Math.round(d.time.filter((t) => isoDateOf(t.started_at).startsWith(m)).reduce((s, t) => s + t.duration_sec, 0) / 60),
    saved: fin.income - fin.expense,
    lessons: d.lessons.filter((l) => (l.completed_at ?? "").startsWith(m)).length,
  };
}

export default function EvolutionPage() {
  const d = useLifeData();
  const { settings } = useAuth();
  if (d.loading) return <><PageHeader title="Minha evolução" back="/metas" /><Loading /></>;
  const cur = d.today.slice(0, 7);
  const prev = addMonths(`${cur}-01`, -1).slice(0, 7);
  const a = monthMetrics(d, cur);
  const b = monthMetrics(d, prev);
  const months = Array.from({ length: 6 }, (_, i) => addMonths(`${cur}-01`, i - 5).slice(0, 7));
  const series = months.map((m) => monthMetrics(d, m));
  const counts = activityCounts(d);
  const lvl = levelFrom(xpFrom(counts));
  const done = d.goals.filter((g) => g.status === "done").sort((x, y) => (y.completed_at ?? "").localeCompare(x.completed_at ?? ""));
  const weights = d.body.filter((x) => x.weight_kg != null).slice(-24);
  const rows: [string, number | null, number | null, (v: number) => string, boolean][] = [
    ["Tarefas concluídas", a.tasks, b.tasks, String, true],
    ["Consistência dos hábitos", a.habits, b.habits, (v) => `${v}%`, true],
    ["Treinos", a.workouts, b.workouts, String, true],
    ["Minutos de estudo", a.studyMin, b.studyMin, String, true],
    ["Minutos de foco", a.focusMin, b.focusMin, String, true],
    ["Lições de idiomas", a.lessons, b.lessons, String, true],
    ["Sobra financeira", a.saved, b.saved, (v) => money(v), true],
  ];
  return (
    <div>
      <PageHeader title="Minha evolução" back="/metas" />
      <div className="space-y-3">
        <Card>
          <CardTitle>Este mês × mês anterior</CardTitle>
          <p className="mb-2 text-xs text-muted">O mês atual ainda está em andamento (até hoje).</p>
          <table className="w-full text-sm">
            <thead><tr className="text-xs text-muted"><th className="text-left font-normal" /><th className="text-right font-normal">{fmtMonthShort(prev)}</th><th className="text-right font-normal">{fmtMonthShort(cur)}</th></tr></thead>
            <tbody>
              {rows.map(([label, x, y, f, upGood]) => {
                const better = x != null && y != null && (upGood ? x > y : x < y);
                const worse = x != null && y != null && (upGood ? x < y : x > y);
                return (
                  <tr key={label} className="border-t border-border">
                    <td className="py-2">{label}</td>
                    <td className="py-2 text-right tabular text-muted">{y == null ? "—" : f(y)}</td>
                    <td className={cn("py-2 text-right tabular", better && "text-good", worse && "text-warn")}>{x == null ? "—" : f(x)} {better ? "▲" : worse ? "▼" : ""}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </Card>
        <Card>
          <CardTitle>Últimos 6 meses</CardTitle>
          <BarChart labels={months.map(fmtMonthShort)} series={[{ name: "Tarefas", values: series.map((s) => s.tasks) }, { name: "Treinos", values: series.map((s) => s.workouts) }]} />
        </Card>
        {d.netWorth.length >= 2 && (
          <Card>
            <CardTitle>Patrimônio líquido</CardTitle>
            <LineChart labels={d.netWorth.slice(-12).map((n) => fmtMonthShort(n.month))} series={[{ name: "Patrimônio", values: d.netWorth.slice(-12).map((n) => Number(n.net_worth)) }]} format={(v) => money(v, { compact: true })} />
          </Card>
        )}
        {weights.length >= 2 && (
          <Card>
            <CardTitle>Peso</CardTitle>
            <LineChart labels={weights.map((w) => fmtDate(w.date).slice(0, 5))} series={[{ name: "Peso (kg)", values: weights.map((w) => Number(w.weight_kg)) }]} format={(v) => `${num(v)} kg`} zeroBased={false} />
          </Card>
        )}
        <Card>
          <CardTitle>Metas concluídas</CardTitle>
          {!done.length ? <Empty title="Nenhuma ainda" text="Quando concluir uma meta ela aparece aqui." /> : done.map((g) => (
            <p key={g.id} className="flex justify-between py-1 text-sm"><span>{g.title}</span><span className="text-muted">{g.completed_at ? fmtDate(isoDateOf(g.completed_at)) : ""}</span></p>
          ))}
        </Card>
        {settings.gamification !== false && (
          <Card>
            <CardTitle>Nível {lvl.level}</CardTitle>
            <Progress value={lvl.pct} />
            <p className="mt-1 text-xs text-muted">{lvl.into} / {lvl.needed} XP para o próximo nível. XP vem só dos seus registros reais.</p>
            <div className="mt-3 grid grid-cols-2 gap-2">
              {ACHIEVEMENTS.map((x) => {
                const ok = x.test(counts);
                return (
                  <div key={x.key} className={cn("rounded-xl border border-border p-2.5", !ok && "opacity-50")}>
                    <p className="flex items-center gap-1 text-sm font-medium">{ok ? <Award className="size-4 text-accent" /> : <Lock className="size-3.5" />}{x.title}</p>
                    <p className="text-xs text-muted">{x.description}</p>
                  </div>
                );
              })}
            </div>
          </Card>
        )}
      </div>
    </div>
  );
}
