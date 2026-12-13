"use client";

import { ExternalLink, Plus, Scale } from "lucide-react";
import { useState } from "react";
import { EntitySheet, type FieldDef } from "@/components/entity-form";
import { useCrud } from "@/components/forms";
import { Badge, Button, Card, CardTitle, Empty, Fab, Loading, Notice, PageHeader, Segmented } from "@/components/ui";
import { cn } from "@/lib/cn";
import { useRows } from "@/lib/data";
import { fmtDate, money, todayISO } from "@/lib/format";
import { APP_STATUS, opts, WORK_MODEL } from "@/lib/labels";
import type { Application, Job } from "@/lib/types";
import { CareerNav } from "../nav";

const FIELDS: FieldDef[] = [
  { name: "role", label: "Cargo", type: "text", required: true, maxLength: 100 },
  { name: "company", label: "Empresa", type: "text", required: true, maxLength: 100, half: true },
  { name: "status", label: "Situação", type: "select", options: opts(APP_STATUS), required: true, half: true },
  { name: "applied_on", label: "Data da candidatura", type: "date", half: true },
  { name: "work_model", label: "Modelo", type: "select", options: opts(WORK_MODEL), allowEmpty: "—", half: true },
  { name: "link", label: "Link da vaga", type: "url", maxLength: 500 },
  { name: "salary_offer", label: "Salário oferecido", type: "money", min: 0, half: true },
  { name: "benefits_value", label: "Benefícios (R$/mês)", type: "money", min: 0, half: true, hint: "VA, VR, plano de saúde…" },
  { name: "weekly_hours", label: "Horas por semana", type: "number", min: 1, max: 80, half: true },
  { name: "commute_min", label: "Deslocamento (min/trajeto)", type: "number", integer: true, min: 0, max: 600, half: true },
  { name: "next_step", label: "Próximo passo", type: "text", maxLength: 200, half: true },
  { name: "next_step_date", label: "Data do próximo passo", type: "date", half: true },
  { name: "notes", label: "Anotações", type: "textarea", maxLength: 4000 },
];

const ACTIVE = ["saved", "applied", "interview", "test", "offer"];

/** Valor por hora considerando benefícios e tempo de deslocamento (estimativa: 5 dias/semana). */
function hourValue(salary: number, benefits: number, weeklyHours: number, commuteMin: number) {
  const days = Math.min(6, Math.max(1, Math.round(weeklyHours / 8)));
  const monthlyHours = weeklyHours * 4.33 + (commuteMin * 2 * days * 4.33) / 60;
  return monthlyHours > 0 ? (salary + benefits) / monthlyHours : 0;
}

export default function ApplicationsPage() {
  const [filter, setFilter] = useState<"active" | "closed">("active");
  const [edit, setEdit] = useState<Application | null | undefined>();
  const [compare, setCompare] = useState<string[]>([]);
  const crud = useCrud("applications");
  const { data = [], isLoading } = useRows<Application>("applications", { order: [["updated_at", false]] });
  const { data: jobs = [] } = useRows<Job>("jobs", { filters: [["is_current", "eq", true]] });
  const job = jobs[0];
  const list = data.filter((a) => (filter === "active" ? ACTIVE.includes(a.status) : !ACTIVE.includes(a.status)));
  const selected = data.filter((a) => compare.includes(a.id));
  const toggleCompare = (id: string) => setCompare((c) => (c.includes(id) ? c.filter((x) => x !== id) : [...c, id].slice(-3)));

  const rows = [
    ...(job ? [{ id: "current", name: `Atual: ${job.company}`, salary: Number(job.salary ?? 0), benefits: (job.benefits ?? []).reduce((s, b) => s + Number(b.value), 0), hours: Number(job.daily_hours) * job.work_days.length || 44, commute: 0, model: "—" }] : []),
    ...selected.map((a) => ({ id: a.id, name: a.company, salary: Number(a.salary_offer ?? 0), benefits: Number(a.benefits_value ?? 0), hours: Number(a.weekly_hours ?? 44), commute: Number(a.commute_min ?? 0), model: a.work_model ? WORK_MODEL[a.work_model] : "—" })),
  ].map((r) => ({ ...r, total: r.salary + r.benefits, perHour: hourValue(r.salary, r.benefits, r.hours, r.commute) }));
  const best = rows.length ? Math.max(...rows.map((r) => r.perHour)) : 0;

  return (
    <div>
      <PageHeader title="Candidaturas" />
      <CareerNav />
      <Notice>Registre aqui vagas que você encontrou. O LifeOS não busca nem sugere vagas automaticamente.</Notice>
      <div className="mt-3"><Segmented value={filter} onChange={setFilter} options={[{ value: "active", label: "Em andamento" }, { value: "closed", label: "Encerradas" }]} /></div>
      {isLoading ? <Loading /> : !list.length ? <Empty title="Nenhuma candidatura" text="Toque em + para registrar uma vaga e acompanhar etapas." /> : (
        <div className="mt-3 space-y-2">
          {list.map((a) => (
            <Card key={a.id} className="p-0">
              <div className="flex items-start gap-2 p-4">
                <button className="min-w-0 flex-1 text-left" onClick={() => setEdit(a)}>
                  <p className="font-medium">{a.role}</p>
                  <p className="text-sm text-muted">{a.company}{a.salary_offer ? ` · ${money(a.salary_offer)}` : ""}{a.work_model ? ` · ${WORK_MODEL[a.work_model]}` : ""}</p>
                  <p className="mt-1 flex flex-wrap items-center gap-1.5 text-xs text-muted">
                    <Badge tone={a.status === "offer" || a.status === "accepted" ? "good" : a.status === "rejected" ? "bad" : "neutral"}>{APP_STATUS[a.status]}</Badge>
                    {a.applied_on && <span>enviada {fmtDate(a.applied_on)}</span>}
                    {a.next_step && <span className={cn(a.next_step_date && a.next_step_date < todayISO() && "text-warn")}>· {a.next_step}{a.next_step_date ? ` em ${fmtDate(a.next_step_date)}` : ""}</span>}
                  </p>
                </button>
                <div className="flex flex-col items-end gap-1">
                  {a.link && <a href={a.link} target="_blank" rel="noreferrer noopener" aria-label="Abrir vaga" className="p-1 text-muted"><ExternalLink className="size-4" /></a>}
                  <button onClick={() => toggleCompare(a.id)} aria-pressed={compare.includes(a.id)} className={cn("rounded-lg px-2 py-1 text-xs", compare.includes(a.id) ? "bg-accent text-accent-fg" : "bg-subtle text-muted")}>Comparar</button>
                </div>
              </div>
            </Card>
          ))}
        </div>
      )}
      {selected.length > 0 && (
        <Card className="mt-3">
          <CardTitle icon={<Scale className="size-4" />}>Comparação de propostas</CardTitle>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[420px] text-sm">
              <thead><tr className="text-xs text-muted"><th className="text-left font-normal" />{rows.map((r) => <th key={r.id} className="px-2 text-right font-normal">{r.name}</th>)}</tr></thead>
              <tbody>
                <Tr k="Salário" vals={rows.map((r) => money(r.salary))} />
                <Tr k="Benefícios" vals={rows.map((r) => money(r.benefits))} />
                <Tr k="Total mensal" vals={rows.map((r) => money(r.total))} />
                <Tr k="Horas/semana" vals={rows.map((r) => String(r.hours))} />
                <Tr k="Deslocamento" vals={rows.map((r) => (r.commute ? `${r.commute} min` : "—"))} />
                <Tr k="Modelo" vals={rows.map((r) => r.model)} />
                <tr className="border-t border-border font-medium"><td className="py-1.5">R$ por hora*</td>{rows.map((r) => <td key={r.id} className={cn("px-2 text-right tabular", r.perHour === best && "text-good")}>{money(r.perHour)}</td>)}</tr>
              </tbody>
            </table>
          </div>
          <p className="mt-2 text-xs text-muted">*Total mensal ÷ (horas de trabalho + ida e volta), estimando dias pela carga semanal. Considere também crescimento, estabilidade e qualidade de vida.</p>
          <Button className="mt-2" size="sm" variant="ghost" onClick={() => setCompare([])}>Limpar comparação</Button>
        </Card>
      )}
      <Fab label="Candidatura" icon={<Plus className="size-5" />} onClick={() => setEdit(null)} />
      <EntitySheet open={edit !== undefined} onClose={() => setEdit(undefined)} title={edit ? "Editar candidatura" : "Nova candidatura"} fields={FIELDS}
        initial={edit ?? { status: "applied", applied_on: todayISO() }}
        onSubmit={(v) => crud.save(edit, v)}
        onDelete={edit ? () => crud.remove(edit.id, "a candidatura") : undefined} />
    </div>
  );
}

function Tr({ k, vals }: { k: string; vals: string[] }) {
  return <tr className="border-t border-border"><td className="py-1.5 text-muted">{k}</td>{vals.map((v, i) => <td key={i} className="px-2 text-right tabular">{v}</td>)}</tr>;
}
