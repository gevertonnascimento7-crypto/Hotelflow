"use client";

import { CheckCircle2, Circle, Pencil, Plus, Trash2, TrendingUp } from "lucide-react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";
import { LineChart } from "@/components/charts";
import { EntitySheet, type FieldDef } from "@/components/entity-form";
import { useCrud } from "@/components/forms";
import { useAction } from "@/components/providers";
import { Badge, Button, Card, Empty, Fab, IconButton, Input, Loading, PageHeader, Progress, Segmented, Sheet, Stat } from "@/components/ui";
import { goalPercent, goalRemaining, HORIZON_DAYS, monthlyNeeded, paceStatus, projectedDate } from "@/lib/calc/goals";
import { cn } from "@/lib/cn";
import { deleteRow, insertRow, updateRow, useRows } from "@/lib/data";
import { addDays, fmtDate, fmtDay, num, todayISO } from "@/lib/format";
import { useGoals } from "@/lib/hooks";
import { GOAL_AREA, GOAL_STATUS, HORIZON, opts } from "@/lib/labels";
import type { Goal, GoalProgress, GoalStep, Habit, Task } from "@/lib/types";

const PACE = { ahead: ["Adiantada", "good"], on_track: ["No ritmo", "accent"], behind: ["Atrasada", "warn"], no_deadline: ["Sem prazo", "neutral"] } as const;
const fmtVal = (g: Goal, v: number | null) => (v == null ? "—" : g.unit === "R$" ? new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(v) : `${num(v)} ${g.unit}`.trim());

const FIELDS: FieldDef[] = [
  { name: "title", label: "Meta", type: "text", required: true, maxLength: 120, placeholder: "Ex.: Juntar a reserva de emergência" },
  { name: "area", label: "Área", type: "select", options: opts(GOAL_AREA), required: true, half: true },
  { name: "horizon", label: "Horizonte", type: "select", options: opts(HORIZON), required: true, half: true },
  { name: "objective", label: "Por que é importante?", type: "textarea", maxLength: 1000, rows: 2 },
  { name: "unit", label: "Unidade de medida", type: "text", maxLength: 20, half: true, placeholder: "R$, kg, livros, %" },
  { name: "target_value", label: "Valor-alvo", type: "number", step: 0.01, half: true, hint: "Vazio = meta sem número (use etapas)." },
  { name: "start_value", label: "Valor inicial", type: "number", step: 0.01, half: true },
  { name: "start_date", label: "Início", type: "date", required: true, half: true },
  { name: "deadline", label: "Prazo", type: "date", half: true, hint: "Se vazio, calculado pelo horizonte." },
  { name: "status", label: "Situação", type: "select", options: opts(GOAL_STATUS), required: true, half: true },
  { name: "actions", label: "Ações necessárias", type: "textarea", maxLength: 2000, rows: 3 },
  { name: "color", label: "Cor", type: "color" },
];

function Content() {
  const params = useSearchParams();
  const today = todayISO();
  const [status, setStatus] = useState<"active" | "done" | "other">("active");
  const [openId, setOpenId] = useState<string | null>(params.get("goal"));
  const [edit, setEdit] = useState<Goal | null | undefined>();
  const crud = useCrud("goals");
  const { data: goals = [], isLoading } = useGoals();
  const list = goals.filter((g) => (status === "active" ? g.status === "active" : status === "done" ? g.status === "done" : ["paused", "dropped"].includes(g.status)));
  const byHorizon = Object.keys(HORIZON).map((h) => [h, list.filter((g) => g.horizon === h)] as const).filter(([, l]) => l.length);
  const opened = goals.find((g) => g.id === openId) ?? null;
  return (
    <div>
      <PageHeader title="Metas" actions={<Link href="/metas/evolucao" className="inline-flex items-center gap-1 text-sm text-muted"><TrendingUp className="size-4" />Minha evolução</Link>} />
      <Segmented value={status} onChange={setStatus} options={[{ value: "active", label: "Ativas" }, { value: "done", label: "Concluídas" }, { value: "other", label: "Pausadas" }]} />
      {isLoading ? <Loading /> : !list.length ? (
        <Empty title="Nenhuma meta aqui" text="Defina metas de 30 dias a 10 anos, com valor-alvo, prazo e etapas." action={status === "active" ? <Button onClick={() => setEdit(null)}>Criar meta</Button> : undefined} />
      ) : (
        <div className="mt-3 space-y-4">
          {byHorizon.map(([h, l]) => (
            <section key={h}>
              <h2 className="mb-1 text-xs font-medium uppercase tracking-wide text-muted">{HORIZON[h]}</h2>
              <div className="space-y-2">
                {l.map((g) => {
                  const pace = paceStatus(g, today);
                  return (
                    <Card key={g.id} className="p-0">
                      <button className="block w-full p-4 text-left" onClick={() => setOpenId(g.id)} data-testid="goal-card">
                        <div className="flex items-start justify-between gap-2">
                          <span className="font-medium">{g.title}</span>
                          {g.status === "active" && <Badge tone={PACE[pace][1]}>{PACE[pace][0]}</Badge>}
                        </div>
                        <p className="text-xs text-muted">{GOAL_AREA[g.area]}{g.deadline ? ` · até ${fmtDate(g.deadline)}` : ""}</p>
                        {g.target_value != null && (
                          <>
                            <Progress className="mt-2" value={goalPercent(g)} tone={g.status === "done" ? "good" : "accent"} />
                            <p className="mt-1 flex justify-between text-xs text-muted"><span>{fmtVal(g, Number(g.current_value))} de {fmtVal(g, Number(g.target_value))}</span><span>{goalPercent(g).toFixed(0)}%</span></p>
                          </>
                        )}
                      </button>
                    </Card>
                  );
                })}
              </div>
            </section>
          ))}
        </div>
      )}
      <Fab label="Meta" icon={<Plus className="size-5" />} onClick={() => setEdit(null)} />
      <EntitySheet open={edit !== undefined} onClose={() => setEdit(undefined)} title={edit ? "Editar meta" : "Nova meta"} fields={FIELDS}
        initial={edit ?? { area: "personal", horizon: "1y", start_date: today, start_value: 0, status: "active", unit: "", color: "#10b981" }}
        onSubmit={(v) => {
          const deadline = v.deadline ?? addDays(String(v.start_date), HORIZON_DAYS[String(v.horizon)] ?? 365);
          return crud.save(edit, { ...v, deadline, start_value: v.start_value ?? 0, current_value: edit ? undefined : v.start_value ?? 0, unit: v.unit ?? "" });
        }}
        onDelete={edit ? () => crud.remove(edit.id, "a meta", "Etapas e histórico de progresso também serão apagados.") : undefined} />
      {opened && edit === undefined && <GoalDetail goal={opened} onClose={() => setOpenId(null)} onEdit={() => setEdit(opened)} />}
    </div>
  );
}

function GoalDetail({ goal: g, onClose, onEdit }: { goal: Goal; onClose: () => void; onEdit: () => void }) {
  const today = todayISO();
  const action = useAction();
  const [stepTitle, setStepTitle] = useState("");
  const [value, setValue] = useState("");
  const { data: steps = [] } = useRows<GoalStep>("goal_steps", { filters: [["goal_id", "eq", g.id]], order: [["position"], ["created_at"]] });
  const { data: progress = [] } = useRows<GoalProgress>("goal_progress", { filters: [["goal_id", "eq", g.id]], order: [["date"], ["created_at"]] });
  const { data: tasks = [] } = useRows<Task>("tasks", { filters: [["goal_id", "eq", g.id]] });
  const { data: habits = [] } = useRows<Habit>("habits", { filters: [["goal_id", "eq", g.id]] });
  const proj = projectedDate(g, today);
  const need = monthlyNeeded(g, today);
  const points = [{ date: g.start_date, value: Number(g.start_value) }, ...progress.map((p) => ({ date: p.date, value: Number(p.value) }))];
  async function addProgress(e: React.FormEvent) {
    e.preventDefault();
    const v = Number(value.replace(",", "."));
    if (!Number.isFinite(v) || value === "") return;
    if ((await action(() => insertRow("goal_progress", { goal_id: g.id, date: today, value: v }), "Progresso registrado.")) !== false) setValue("");
  }
  return (
    <Sheet open onClose={onClose} title={g.title} footer={<Button variant="outline" icon={<Pencil className="size-4" />} onClick={onEdit}>Editar meta</Button>}>
      <div className="space-y-4">
        {g.objective && <p className="text-sm text-muted">{g.objective}</p>}
        {g.target_value != null && (
          <>
            <Progress value={goalPercent(g)} tone={g.status === "done" ? "good" : "accent"} />
            <div className="grid grid-cols-2 gap-3">
              <Stat label="Atual" value={fmtVal(g, Number(g.current_value))} hint={`${goalPercent(g).toFixed(0)}% de ${fmtVal(g, Number(g.target_value))}`} />
              <Stat label="Falta" value={fmtVal(g, goalRemaining(g))} />
              <Stat label="Por mês até o prazo" value={need == null ? "—" : fmtVal(g, need)} />
              <Stat label="Previsão no ritmo atual" value={proj ? fmtDate(proj) : "—"} tone={proj && g.deadline && proj > g.deadline ? "warn" : undefined} />
            </div>
            {g.status === "active" && (
              <form onSubmit={addProgress} className="flex gap-2">
                <Input inputMode="decimal" value={value} onChange={(e) => setValue(e.target.value)} placeholder={`Valor atual (${g.unit || "número"})`} aria-label="Novo valor atual" />
                <Button type="submit">Atualizar</Button>
              </form>
            )}
            {points.length >= 2 && <LineChart labels={points.map((p) => fmtDay(p.date))} series={[{ name: "Progresso", values: points.map((p) => p.value) }]} format={(v) => fmtVal(g, v)} zeroBased={false} />}
          </>
        )}
        <div>
          <h3 className="mb-1 text-sm font-medium">Etapas</h3>
          {steps.map((s) => (
            <div key={s.id} className="flex items-center gap-2 py-1">
              <button className="flex flex-1 items-center gap-2 text-left text-sm" onClick={() => action(() => updateRow("goal_steps", s.id, { done: !s.done }))}>
                {s.done ? <CheckCircle2 className="size-4 text-good" /> : <Circle className="size-4 text-muted" />}
                <span className={cn(s.done && "text-muted line-through")}>{s.title}</span>
              </button>
              <IconButton label="Excluir etapa" onClick={() => action(() => deleteRow("goal_steps", s.id))}><Trash2 className="size-3.5" /></IconButton>
            </div>
          ))}
          <form className="mt-2 flex gap-2" onSubmit={async (e) => { e.preventDefault(); if (!stepTitle.trim()) return; if ((await action(() => insertRow("goal_steps", { goal_id: g.id, title: stepTitle.trim(), position: steps.length }))) !== false) setStepTitle(""); }}>
            <Input value={stepTitle} onChange={(e) => setStepTitle(e.target.value)} placeholder="Nova etapa" maxLength={200} />
            <Button type="submit" variant="outline">Adicionar</Button>
          </form>
        </div>
        {g.actions && <div><h3 className="mb-1 text-sm font-medium">Ações necessárias</h3><p className="whitespace-pre-wrap text-sm text-muted">{g.actions}</p></div>}
        {(tasks.length > 0 || habits.length > 0) && (
          <div className="text-sm">
            <h3 className="mb-1 font-medium">Ligado a esta meta</h3>
            {tasks.length > 0 && <Link className="block text-muted underline" href="/tarefas">{tasks.filter((t) => t.status === "done").length}/{tasks.length} tarefas concluídas</Link>}
            {habits.map((h) => <Link key={h.id} className="block text-muted underline" href="/habitos">Hábito: {h.name}</Link>)}
          </div>
        )}
        {g.status === "active" && g.target_value == null && (
          <Button variant="outline" onClick={() => action(() => updateRow("goals", g.id, { status: "done", completed_at: new Date().toISOString() }), "Meta concluída!")}>Marcar como concluída</Button>
        )}
      </div>
    </Sheet>
  );
}

export default function GoalsPage() {
  return <Suspense fallback={<Loading />}><Content /></Suspense>;
}
