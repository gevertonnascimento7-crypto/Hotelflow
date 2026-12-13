"use client";

import { Plus } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { LineChart } from "@/components/charts";
import { EntitySheet } from "@/components/entity-form";
import { useCrud } from "@/components/forms";
import { Badge, Button, Card, CardTitle, Empty, Loading, Notice, PageHeader, Stat } from "@/components/ui";
import { hourBank, monthReport, SCHEDULE_PRESETS } from "@/lib/calc/work";
import { useRows } from "@/lib/data";
import { fmtDate, fmtMinutes, fmtMonthShort, money, todayISO, WEEKDAYS_SHORT } from "@/lib/format";
import { useLifeData } from "@/lib/life-data";
import { APP_STATUS } from "@/lib/labels";
import type { Job, SalaryHistory } from "@/lib/types";
import { CareerNav } from "./nav";
import { JOB_FIELDS } from "./job-fields";

export default function CareerPage() {
  const d = useLifeData();
  const [edit, setEdit] = useState<Job | null | undefined>();
  const [sal, setSal] = useState<SalaryHistory | null | undefined>();
  const jobCrud = useCrud("jobs");
  const salCrud = useCrud("salary_history");
  const { data: salaries = [] } = useRows<SalaryHistory>("salary_history", { order: [["date"]] });
  if (d.loading) return <><PageHeader title="Carreira" /><Loading /></>;
  const job = d.jobs.find((j) => j.is_current);
  const month = d.today.slice(0, 7);
  const logs = job ? d.workLogs.filter((l) => l.job_id === job.id) : [];
  const rep = job ? monthReport(job, logs, month) : null;
  const bank = job ? hourBank(job, logs) : 0;
  const activeApps = d.applications.filter((a) => ["applied", "interview", "test", "offer"].includes(a.status));
  return (
    <div>
      <PageHeader title="Carreira" />
      <CareerNav />
      <div className="space-y-3">
        {!job ? (
          <Empty title="Cadastre seu trabalho atual" text="Com a escala (5x2, 6x1, 12x36 ou personalizada) o LifeOS calcula jornada, extras, banco de horas e adicional noturno." action={<Button onClick={() => setEdit(null)}>Cadastrar trabalho</Button>} />
        ) : (
          <Card>
            <CardTitle action={<Button size="sm" variant="ghost" onClick={() => setEdit(job)}>Editar</Button>}>{job.role}</CardTitle>
            <p className="text-sm text-muted">{job.company}{job.start_date ? ` · desde ${fmtDate(job.start_date)}` : ""}</p>
            <p className="mt-1 text-sm">Escala {job.schedule_type}{job.schedule_type !== "12x36" ? ` (${job.work_days.map((x) => WEEKDAYS_SHORT[x]).join(", ")})` : ""}{job.start_time ? ` · ${job.start_time.slice(0, 5)}–${job.end_time?.slice(0, 5)}` : ""}</p>
            {rep && (
              <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
                <Stat label="Horas no mês" value={fmtMinutes(rep.worked)} hint={`previstas ${fmtMinutes(rep.expected)} (dias registrados)`} />
                <Stat label="Extras no mês" value={fmtMinutes(rep.overtime)} />
                <Stat label="Banco de horas" value={fmtMinutes(bank)} tone={bank < 0 ? "bad" : bank > 0 ? "good" : undefined} />
                <Stat label="Estimativa bruta" value={money(rep.estimates.total)} hint="antes de descontos" />
              </div>
            )}
            <Link href="/carreira/ponto" className="mt-3 inline-block text-sm text-muted underline">Registrar ponto e ver relatório</Link>
          </Card>
        )}
        <Card>
          <CardTitle action={<Button size="sm" variant="ghost" icon={<Plus className="size-4" />} onClick={() => setSal(null)}>Registrar</Button>}>Evolução salarial</CardTitle>
          {salaries.length >= 2 ? (
            <LineChart labels={salaries.map((s) => fmtMonthShort(s.date.slice(0, 7)))} series={[{ name: "Salário", values: salaries.map((s) => Number(s.amount)) }]} format={(v) => money(v, { compact: true })} zeroBased={false} />
          ) : <p className="text-sm text-muted">Registre reajustes e promoções para acompanhar sua evolução.</p>}
          {salaries.slice().reverse().map((s) => (
            <button key={s.id} onClick={() => setSal(s)} className="flex w-full justify-between py-1 text-sm"><span>{fmtDate(s.date)}{s.note ? ` · ${s.note}` : ""}</span><span className="tabular">{money(s.amount)}</span></button>
          ))}
        </Card>
        <Card>
          <CardTitle action={<Link href="/carreira/candidaturas" className="text-xs text-muted">Ver todas</Link>}>Candidaturas em andamento</CardTitle>
          {!activeApps.length ? <p className="text-sm text-muted">Nenhuma em andamento.</p> : activeApps.slice(0, 5).map((a) => (
            <p key={a.id} className="flex justify-between py-1 text-sm"><span className="truncate">{a.role} · {a.company}</span><Badge>{APP_STATUS[a.status]}</Badge></p>
          ))}
        </Card>
        {d.jobs.filter((j) => !j.is_current).length > 0 && (
          <Card>
            <CardTitle>Empregos anteriores</CardTitle>
            {d.jobs.filter((j) => !j.is_current).map((j) => <button key={j.id} onClick={() => setEdit(j)} className="block py-1 text-left text-sm">{j.role} · {j.company}</button>)}
          </Card>
        )}
        {job && <Button variant="outline" onClick={() => setEdit(null)}>Cadastrar outro trabalho</Button>}
        <Notice>Cálculos trabalhistas são estimativas (CLT: hora noturna reduzida de 52min30s). Convenções coletivas e contratos podem ter regras diferentes. Confira com o RH ou sindicato.</Notice>
      </div>
      <EntitySheet open={edit !== undefined} onClose={() => setEdit(undefined)} title={edit ? "Editar trabalho" : "Novo trabalho"} fields={JOB_FIELDS}
        initial={edit ?? { schedule_type: "5x2", ...SCHEDULE_PRESETS["5x2"], break_min: 60, overtime_pct: 50, holiday_pct: 100, night_pct: 20, night_start: "22:00", night_end: "05:00", is_current: true, benefits: [] }}
        onSubmit={(v) => {
          const preset = SCHEDULE_PRESETS[String(v.schedule_type)];
          const row = { ...v, work_days: v.schedule_type === "12x36" ? [0, 1, 2, 3, 4, 5, 6] : v.work_days ?? preset.work_days, daily_hours: v.daily_hours ?? preset.daily_hours, monthly_hours: v.monthly_hours ?? preset.monthly_hours, break_min: v.break_min ?? 0 };
          return jobCrud.save(edit, row);
        }}
        onDelete={edit ? () => jobCrud.remove(edit.id, "o trabalho", "Os registros de ponto dele também serão apagados.") : undefined} />
      <EntitySheet open={sal !== undefined} onClose={() => setSal(undefined)} title="Salário" fields={[
        { name: "date", label: "A partir de", type: "date", required: true, half: true },
        { name: "amount", label: "Salário bruto", type: "money", required: true, min: 0, half: true },
        { name: "note", label: "Motivo", type: "text", maxLength: 120, placeholder: "Promoção, reajuste, dissídio…" },
      ]} initial={sal ?? { date: todayISO(), amount: job?.salary ?? null, job_id: job?.id ?? null }}
        onSubmit={(v) => salCrud.save(sal, { ...v, job_id: sal?.job_id ?? job?.id ?? null })}
        onDelete={sal ? () => salCrud.remove(sal.id, "o registro") : undefined} />
    </div>
  );
}
