"use client";

import { ChevronLeft, ChevronRight, Download, Printer } from "lucide-react";
import { useMemo, useState } from "react";
import { BarChart, HBarList, SERIES } from "@/components/charts";
import { useAuth } from "@/components/providers";
import { Card, CardTitle, IconButton, Loading, Notice, PageHeader, Segmented, Stat } from "@/components/ui";
import { fmtMinutes, money, todayISO } from "@/lib/format";
import { useLifeData } from "@/lib/life-data";
import { financeSeries, metrics, periodRange, reportRows, shiftAnchor, toCSV, type Period, type PeriodMetrics } from "@/lib/report";

function delta(a: number, b: number, unit = "") {
  if (!b && !a) return null;
  const diff = a - b;
  if (diff === 0) return "igual ao anterior";
  return `${diff > 0 ? "+" : "−"}${unit === "R$" ? money(Math.abs(diff)) : `${Math.abs(diff)}${unit}`} vs. anterior`;
}

export default function ReportsPage() {
  const d = useLifeData();
  const { settings } = useAuth();
  const wso = settings.week_starts_on ?? 0;
  const [kind, setKind] = useState<Period>("month");
  const [anchor, setAnchor] = useState(todayISO());
  const range = periodRange(kind, anchor, wso);
  const prevRange = periodRange(kind, shiftAnchor(kind, anchor, -1), wso);
  const isFuture = range.from > d.today;

  const m = useMemo(() => (d.loading ? null : metrics(d, range.from, range.to)), [d, range.from, range.to]);
  const p = useMemo(() => (d.loading ? null : metrics(d, prevRange.from, prevRange.to)), [d, prevRange.from, prevRange.to]);
  const series = useMemo(() => (d.loading ? [] : financeSeries(d, kind, range.from, range.to)), [d, kind, range.from, range.to]);

  if (d.loading || !m || !p) return <Loading />;

  function exportCsv() {
    const csv = toCSV(reportRows(m as PeriodMetrics, p as PeriodMetrics, range.label));
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = `lifeos-relatorio-${kind}-${range.from}.csv`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  const empty = !m.finance.txCount && !m.tasks.done && !m.tasks.created && !m.habits.length && !m.health.workouts && !m.learning.lessons && !m.focusMin && !m.work;

  return (
    <div>
      <PageHeader
        title="Relatórios"
        actions={
          <div className="no-print flex">
            <IconButton label="Exportar CSV" onClick={exportCsv}><Download className="size-5" /></IconButton>
            <IconButton label="Imprimir ou salvar em PDF" onClick={() => window.print()}><Printer className="size-5" /></IconButton>
          </div>
        }
      />
      <div className="no-print">
        <Segmented value={kind} onChange={(k) => { setKind(k); setAnchor(d.today); }} options={[{ value: "week", label: "Semanal" }, { value: "month", label: "Mensal" }, { value: "year", label: "Anual" }]} />
      </div>
      <div className="my-3 flex items-center justify-between">
        <IconButton className="no-print" label="Período anterior" onClick={() => setAnchor(shiftAnchor(kind, anchor, -1))}><ChevronLeft className="size-5" /></IconButton>
        <h2 className="text-center font-semibold">{range.label}</h2>
        <IconButton className="no-print" label="Próximo período" disabled={range.to >= d.today} onClick={() => setAnchor(shiftAnchor(kind, anchor, 1))}><ChevronRight className="size-5" /></IconButton>
      </div>
      <p className="print-only mb-3 text-xs text-muted">Gerado pelo LifeOS em {new Date().toLocaleString("pt-BR")} a partir dos dados registrados. Comparações com {prevRange.label.toLowerCase()}.</p>

      {isFuture ? <Notice>Período futuro: ainda não há dados.</Notice> : empty ? <Notice>Nada registrado neste período. Os relatórios usam somente o que você cadastrou no app.</Notice> : null}

      <div className="space-y-3">
        <Card>
          <CardTitle>Finanças</CardTitle>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <Stat label="Receitas" value={money(m.finance.income)} hint={delta(m.finance.income, p.finance.income, "R$")} />
            <Stat label="Despesas" value={money(m.finance.expense)} hint={delta(m.finance.expense, p.finance.expense, "R$")} />
            <Stat label="Resultado" value={money(m.finance.result, { sign: true })} tone={m.finance.result >= 0 ? "good" : "bad"} />
            <Stat label="Poupança" value={m.finance.income ? `${m.finance.savingsRate}%` : "—"} hint={m.finance.pending ? `${money(m.finance.pending)} pendente` : undefined} />
          </div>
          <div className="mt-4">
            <BarChart labels={series.map((s) => s.label)} series={[{ name: "Receitas", values: series.map((s) => s.income), color: SERIES[0] }, { name: "Despesas", values: series.map((s) => s.expense), color: SERIES[1] }]} format={(v) => money(v, { compact: true })} />
          </div>
          {m.finance.byCategory.length > 0 && (
            <div className="mt-4">
              <p className="mb-2 text-sm font-medium">Despesas por categoria</p>
              <HBarList items={m.finance.byCategory.slice(0, 8).map((c) => ({ label: c.name, value: c.total, sub: m.finance.expense ? `${Math.round((c.total / m.finance.expense) * 100)}%` : undefined }))} format={(v) => money(v)} />
            </div>
          )}
        </Card>

        <Card>
          <CardTitle>Produtividade e foco</CardTitle>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <Stat label="Tarefas concluídas" value={m.tasks.done} hint={delta(m.tasks.done, p.tasks.done)} />
            <Stat label="Tarefas criadas" value={m.tasks.created} />
            <Stat label="Atrasadas em aberto" value={m.tasks.overdueOpen} tone={m.tasks.overdueOpen ? "warn" : undefined} />
            <Stat label="Tempo de foco" value={fmtMinutes(m.focusMin)} hint={delta(m.focusMin, p.focusMin, " min")} />
          </div>
        </Card>

        <Card>
          <CardTitle>Hábitos</CardTitle>
          {!m.habits.length ? <p className="text-sm text-muted">Sem hábitos no período.</p> : (
            <>
              <p className="mb-3 text-sm">Consistência geral: <strong>{m.habitRate}%</strong> {delta(m.habitRate, p.habitRate, " p.p.") ? <span className="text-muted">({delta(m.habitRate, p.habitRate, " p.p.")})</span> : null}</p>
              <HBarList items={m.habits.map((h) => ({ label: h.name, value: h.rate, sub: `${h.done}/${h.scheduled}` }))} format={(v) => `${v}%`} max={100} />
            </>
          )}
        </Card>

        <Card>
          <CardTitle>Saúde</CardTitle>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <Stat label="Treinos" value={m.health.workouts} hint={delta(m.health.workouts, p.health.workouts)} />
            <Stat label="Tempo treinando" value={fmtMinutes(m.health.workoutMin)} />
            <Stat label="Água (média/dia)" value={m.health.waterAvgMl ? `${(m.health.waterAvgMl / 1000).toFixed(1).replace(".", ",")} L` : "—"} hint="dias com registro" />
            <Stat label="Dias com refeições" value={m.health.mealDays} hint={m.health.mealsPartial ? "só últimos 60 dias" : undefined} />
          </div>
        </Card>

        <Card>
          <CardTitle>Aprendizado</CardTitle>
          <div className="grid grid-cols-2 gap-3">
            <Stat label="Lições concluídas" value={m.learning.lessons} hint={delta(m.learning.lessons, p.learning.lessons)} />
            <Stat label="Tempo de estudo" value={fmtMinutes(m.studyMin)} hint={delta(m.studyMin, p.studyMin, " min")} />
          </div>
        </Card>

        {m.work && (
          <Card>
            <CardTitle>Trabalho (ponto)</CardTitle>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <Stat label="Trabalhadas" value={fmtMinutes(m.work.worked)} />
              <Stat label="Previstas" value={fmtMinutes(m.work.expected)} />
              <Stat label="Saldo" value={`${m.work.balance < 0 ? "−" : "+"}${fmtMinutes(Math.abs(m.work.balance))}`} tone={m.work.balance < 0 ? "bad" : "good"} />
              <Stat label="Noturnas" value={fmtMinutes(m.work.night)} />
            </div>
            <p className="mt-2 text-xs text-muted">Calculado com os registros de ponto até hoje. Valores trabalhistas são estimativas; confira com seu holerite.</p>
          </Card>
        )}

        {m.goals.length > 0 && (
          <Card>
            <CardTitle>Metas (situação atual)</CardTitle>
            <HBarList items={m.goals.map((g) => ({ label: g.title, value: g.percent, sub: g.status === "done" ? "concluída" : undefined }))} format={(v) => `${v}%`} max={100} />
          </Card>
        )}
      </div>
      <p className="no-print mt-4 text-xs text-muted">Para PDF: toque em imprimir e escolha “Salvar como PDF”. O CSV abre no Excel ou Planilhas Google.</p>
    </div>
  );
}
