"use client";

import { LogIn, LogOut } from "lucide-react";
import { useEffect, useState } from "react";
import { EntitySheet, type FieldDef } from "@/components/entity-form";
import { useCrud } from "@/components/forms";
import { MonthPicker } from "@/components/pickers";
import { useAction } from "@/components/providers";
import { Badge, Button, Card, CardTitle, Empty, Loading, Notice, PageHeader, Segmented, Stat } from "@/components/ui";
import { dayResult, hourBank, isWorkDay, monthReport } from "@/lib/calc/work";
import { cn } from "@/lib/cn";
import { insertRow, updateRow, useRows } from "@/lib/data";
import { daysInRange, endOfMonth, fmtDay, fmtMinutes, money, nowTime, todayISO, WEEKDAYS_SHORT, weekday } from "@/lib/format";
import { opts, WORK_KIND } from "@/lib/labels";
import type { Job, WorkLog } from "@/lib/types";
import { CareerNav } from "../nav";

const FIELDS: FieldDef[] = [
  { name: "kind", label: "Tipo do dia", type: "select", options: opts(WORK_KIND), required: true },
  { name: "clock_in", label: "Entrada", type: "time", half: true, show: (v) => ["work", "holiday_work"].includes(String(v.kind)) },
  { name: "clock_out", label: "Saída", type: "time", half: true, hint: "Se passar da meia-noite, informe a hora do dia seguinte.", show: (v) => ["work", "holiday_work"].includes(String(v.kind)) },
  { name: "break_min", label: "Intervalo (min)", type: "number", integer: true, min: 0, max: 600, show: (v) => ["work", "holiday_work"].includes(String(v.kind)) },
  { name: "note", label: "Observação", type: "text", maxLength: 200 },
];

export default function TimesheetPage() {
  const today = todayISO();
  const action = useAction();
  const crud = useCrud("work_logs");
  const [month, setMonth] = useState(today.slice(0, 7));
  const [mode, setMode] = useState<"paid" | "bank">("paid");
  const [edit, setEdit] = useState<{ date: string; log?: WorkLog } | null>(null);
  useEffect(() => {
    const m = localStorage.getItem("lifeos-overtime-mode");
    if (m === "bank" || m === "paid") setMode(m);
  }, []);
  const { data: jobs = [], isLoading } = useRows<Job>("jobs", { filters: [["is_current", "eq", true]] });
  const job = jobs[0];
  const { data: logs = [] } = useRows<WorkLog>("work_logs", { filters: [["job_id", "eq", job?.id ?? "00000000-0000-0000-0000-000000000000"]], order: [["date"]] }, { enabled: !!job });
  if (isLoading) return <><PageHeader title="Ponto e horas" /><Loading /></>;
  if (!job) return <><PageHeader title="Ponto e horas" /><CareerNav /><Empty title="Nenhum trabalho atual" text="Cadastre seu trabalho em Carreira → Trabalho." /></>;

  const rep = monthReport(job, logs, month, mode);
  const bank = hourBank(job, logs);
  const todayLog = logs.find((l) => l.date === today);
  const days = daysInRange(`${month}-01`, endOfMonth(`${month}-01`));

  async function clock(kind: "in" | "out") {
    const t = nowTime();
    if (kind === "in") {
      if (todayLog) await action(() => updateRow("work_logs", todayLog.id, { clock_in: t, kind: "work" }), `Entrada às ${t}.`);
      else await action(() => insertRow("work_logs", { job_id: job.id, date: today, kind: "work", clock_in: t, break_min: job.break_min ?? 0 }), `Entrada às ${t}.`);
    } else if (todayLog) await action(() => updateRow("work_logs", todayLog.id, { clock_out: t }), `Saída às ${t}.`);
  }
  function changeMode(m: "paid" | "bank") {
    setMode(m);
    localStorage.setItem("lifeos-overtime-mode", m);
  }

  return (
    <div>
      <PageHeader title="Ponto e horas" />
      <CareerNav />
      <div className="space-y-3">
        <Card>
          <CardTitle>Hoje</CardTitle>
          <p className="mb-3 text-sm text-muted">
            {isWorkDay(job, today) ? "Dia de trabalho pela escala." : "Folga pela escala."}
            {todayLog?.clock_in ? ` Entrada ${todayLog.clock_in.slice(0, 5)}` : ""}{todayLog?.clock_out ? ` · saída ${todayLog.clock_out.slice(0, 5)}` : ""}
          </p>
          <div className="flex gap-2">
            <Button icon={<LogIn className="size-4" />} onClick={() => clock("in")} disabled={!!todayLog?.clock_in}>Registrar entrada</Button>
            <Button variant="outline" icon={<LogOut className="size-4" />} onClick={() => clock("out")} disabled={!todayLog?.clock_in || !!todayLog?.clock_out}>Registrar saída</Button>
          </div>
        </Card>
        <MonthPicker month={month} onChange={setMonth} />
        <Segmented value={mode} onChange={changeMode} options={[{ value: "paid", label: "Extras pagas" }, { value: "bank", label: "Banco de horas" }]} />
        <Card>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            <Stat label="Trabalhadas" value={fmtMinutes(rep.worked)} />
            <Stat label="Previstas (dias registrados)" value={fmtMinutes(rep.expected)} />
            <Stat label="Saldo do mês" value={fmtMinutes(rep.balance)} tone={rep.balance < 0 ? "bad" : rep.balance > 0 ? "good" : undefined} />
            <Stat label="Horas extras" value={fmtMinutes(rep.overtime)} />
            <Stat label="Noturnas" value={fmtMinutes(rep.night)} />
            <Stat label="Banco acumulado" value={fmtMinutes(bank)} tone={bank < 0 ? "bad" : undefined} />
          </div>
        </Card>
        <Card>
          <CardTitle>Estimativa de remuneração bruta</CardTitle>
          <dl className="space-y-1 text-sm">
            <Row k="Salário base" v={money(rep.estimates.base)} />
            {mode === "paid" && <Row k={`Horas extras (+${job.overtime_pct}%)`} v={money(rep.estimates.overtimePay)} />}
            <Row k={`Adicional noturno (${job.night_pct}%)`} v={money(rep.estimates.nightPay)} />
            <Row k={`Feriados trabalhados (+${job.holiday_pct}%)`} v={money(rep.estimates.holidayPay)} />
            <Row k="Total estimado" v={money(rep.estimates.total)} strong />
          </dl>
          <p className="mt-2 text-xs text-muted">Valor-hora {money(rep.hourly)} (salário ÷ {job.monthly_hours}h). Não inclui DSR sobre extras, INSS, IRRF nem benefícios. Use como referência para conferir o holerite.</p>
        </Card>
        <Card className="divide-y divide-border p-0">
          {days.map((date) => {
            const log = logs.find((l) => l.date === date);
            const r = dayResult(job, log, date);
            const sched = isWorkDay(job, date);
            return (
              <button key={date} onClick={() => setEdit({ date, log })} className={cn("flex w-full items-center gap-3 px-4 py-2.5 text-left", date === today && "bg-accent-soft")}>
                <span className="w-14 text-xs text-muted">{WEEKDAYS_SHORT[weekday(date)]} {fmtDay(date)}</span>
                <span className="min-w-0 flex-1 text-sm">
                  {log ? (
                    <>
                      {WORK_KIND[log.kind]}
                      {log.clock_in && <span className="text-muted"> · {log.clock_in.slice(0, 5)}–{log.clock_out?.slice(0, 5) ?? "…"}</span>}
                    </>
                  ) : <span className="text-muted">{sched ? "não registrado" : "folga (escala)"}</span>}
                </span>
                {log && r.balance !== 0 && <Badge tone={r.balance > 0 ? "good" : "bad"}>{r.balance > 0 ? "+" : ""}{fmtMinutes(r.balance)}</Badge>}
                {r.night > 0 && <Badge>noturno</Badge>}
              </button>
            );
          })}
        </Card>
        <Notice>Dias sem registro não contam como falta automaticamente. Registre também folgas, férias, atestados e feriados para o saldo ficar correto.</Notice>
      </div>
      <EntitySheet open={!!edit} onClose={() => setEdit(null)} title={edit ? `Dia ${fmtDay(edit.date)}` : ""} fields={FIELDS}
        initial={edit?.log ?? { kind: edit && isWorkDay(job, edit.date) ? "work" : "day_off", break_min: job.break_min ?? 0, clock_in: job.start_time, clock_out: job.end_time }}
        onSubmit={(v) => crud.save(edit?.log, { ...v, job_id: job.id, date: edit!.date, break_min: v.break_min ?? 0 })}
        onDelete={edit?.log ? () => crud.remove(edit.log!.id, "o registro do dia") : undefined} />
    </div>
  );
}

function Row({ k, v, strong }: { k: string; v: string; strong?: boolean }) {
  return <div className={cn("flex justify-between", strong && "border-t border-border pt-1 font-medium")}><dt className={strong ? "" : "text-muted"}>{k}</dt><dd className="tabular">{v}</dd></div>;
}
