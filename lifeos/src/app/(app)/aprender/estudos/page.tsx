"use client";

import { CheckCircle2, Circle, ExternalLink, Pencil, Plus, Timer, Trash2 } from "lucide-react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";
import { EntitySheet, type FieldDef } from "@/components/entity-form";
import { useCrud } from "@/components/forms";
import { useAction, useAuth } from "@/components/providers";
import { Badge, Button, Card, Empty, Fab, IconButton, Input, Loading, PageHeader, Progress, Segmented, Select, Sheet } from "@/components/ui";
import { cn } from "@/lib/cn";
import { deleteRow, insertRow, updateRow, useRows } from "@/lib/data";
import { fmtDate, fmtDuration, isoDateOf, startOfWeek, todayISO } from "@/lib/format";
import { useGoals } from "@/lib/hooks";
import { opts, STUDY_CATEGORY, STUDY_ITEM_KIND } from "@/lib/labels";
import type { StudyItem, StudyPlan, TimeEntry } from "@/lib/types";
import { LearnNav } from "../nav";

function Content() {
  const params = useSearchParams();
  const { settings } = useAuth();
  const [status, setStatus] = useState<"active" | "other">("active");
  const [openId, setOpenId] = useState<string | null>(params.get("id"));
  const [edit, setEdit] = useState<StudyPlan | null | undefined>();
  const crud = useCrud("study_plans");
  const { data: goals = [] } = useGoals();
  const { data: plans = [], isLoading } = useRows<StudyPlan>("study_plans", { order: [["created_at", false]] });
  const { data: items = [] } = useRows<StudyItem>("study_items", { order: [["position"], ["created_at"]] });
  const weekFrom = startOfWeek(todayISO(), settings.week_starts_on ?? 0);
  const { data: time = [] } = useRows<TimeEntry>("time_entries", { filters: [["study_plan_id", "not_is", null]], order: [["started_at", false]] });
  const list = plans.filter((p) => (status === "active" ? p.status === "active" : p.status !== "active"));
  const weekMin = (id: string) => Math.round(time.filter((t) => t.study_plan_id === id && isoDateOf(t.started_at) >= weekFrom).reduce((s, t) => s + t.duration_sec, 0) / 60);
  const opened = plans.find((p) => p.id === openId);
  const FIELDS: FieldDef[] = [
    { name: "subject", label: "Assunto", type: "text", required: true, maxLength: 120, placeholder: "Ex.: Inglês para hotelaria, Excel, Faculdade" },
    { name: "category", label: "Categoria", type: "select", options: opts(STUDY_CATEGORY), required: true, half: true },
    { name: "status", label: "Situação", type: "select", options: [{ value: "active", label: "Ativo" }, { value: "paused", label: "Pausado" }, { value: "done", label: "Concluído" }], required: true, half: true },
    { name: "goal", label: "Objetivo", type: "textarea", maxLength: 1000, rows: 2 },
    { name: "target_date", label: "Prazo", type: "date", half: true },
    { name: "weekly_minutes_target", label: "Meta semanal (min)", type: "number", integer: true, min: 0, max: 10080, half: true },
    { name: "goal_id", label: "Ligado à meta", type: "select", options: goals.filter((g) => g.status === "active").map((g) => ({ value: g.id, label: g.title })), allowEmpty: "Nenhuma" },
    { name: "notes", label: "Anotações", type: "textarea", maxLength: 4000 },
  ];
  return (
    <div>
      <PageHeader title="Planos de estudo" />
      <LearnNav />
      <Segmented value={status} onChange={setStatus} options={[{ value: "active", label: "Ativos" }, { value: "other", label: "Pausados/concluídos" }]} />
      {isLoading ? <Loading /> : !list.length ? <Empty title="Nenhum plano" text="Organize faculdade, cursos, certificações, programação ou leitura com tópicos, materiais e meta semanal." /> : (
        <div className="mt-3 space-y-2">
          {list.map((p) => {
            const its = items.filter((i) => i.plan_id === p.id);
            const done = its.filter((i) => i.done).length;
            const wm = weekMin(p.id);
            return (
              <Card key={p.id} className="p-0">
                <button className="block w-full p-4 text-left" onClick={() => setOpenId(p.id)}>
                  <div className="flex justify-between gap-2"><span className="font-medium">{p.subject}</span><Badge>{STUDY_CATEGORY[p.category] ?? p.category}</Badge></div>
                  <p className="text-xs text-muted">{its.length ? `${done}/${its.length} itens` : "sem itens"}{p.target_date ? ` · até ${fmtDate(p.target_date)}` : ""}</p>
                  {its.length > 0 && <Progress className="mt-2" value={(done / its.length) * 100} />}
                  {p.weekly_minutes_target ? <p className="mt-1 text-xs text-muted">Semana: {wm} de {p.weekly_minutes_target} min</p> : null}
                </button>
              </Card>
            );
          })}
        </div>
      )}
      <Fab label="Plano" icon={<Plus className="size-5" />} onClick={() => setEdit(null)} />
      <EntitySheet open={edit !== undefined} onClose={() => setEdit(undefined)} title={edit ? "Editar plano" : "Novo plano"} fields={FIELDS}
        initial={edit ?? { category: "other", status: "active" }}
        onSubmit={(v) => crud.save(edit, v)}
        onDelete={edit ? () => crud.remove(edit.id, "o plano", "Itens do plano também serão apagados; o tempo registrado no Foco fica sem vínculo.") : undefined} />
      {opened && edit === undefined && <PlanDetail plan={opened} items={items.filter((i) => i.plan_id === opened.id)} minutes={weekMin(opened.id)} total={Math.round(time.filter((t) => t.study_plan_id === opened.id).reduce((s, t) => s + t.duration_sec, 0))} onClose={() => setOpenId(null)} onEdit={() => setEdit(opened)} />}
    </div>
  );
}

function PlanDetail({ plan, items, minutes, total, onClose, onEdit }: { plan: StudyPlan; items: StudyItem[]; minutes: number; total: number; onClose: () => void; onEdit: () => void }) {
  const action = useAction();
  const [title, setTitle] = useState("");
  const [kind, setKind] = useState<StudyItem["kind"]>("topic");
  const [url, setUrl] = useState("");
  async function add(e: React.FormEvent) {
    e.preventDefault();
    if (!title.trim()) return;
    const link = url.trim() && /^https?:\/\//.test(url.trim()) ? url.trim() : null;
    if ((await action(() => insertRow("study_items", { plan_id: plan.id, title: title.trim(), kind, url: link, position: items.length }))) !== false) { setTitle(""); setUrl(""); }
  }
  return (
    <Sheet open onClose={onClose} title={plan.subject} footer={<div className="flex gap-2"><Button variant="outline" icon={<Pencil className="size-4" />} onClick={onEdit}>Editar</Button><Link href={`/foco?plan=${plan.id}`}><Button icon={<Timer className="size-4" />}>Estudar agora</Button></Link></div>}>
      <div className="space-y-4">
        {plan.goal && <p className="text-sm text-muted">{plan.goal}</p>}
        <p className="text-sm">Esta semana: <span className="tabular">{minutes}{plan.weekly_minutes_target ? ` / ${plan.weekly_minutes_target}` : ""} min</span> · total {fmtDuration(total)}</p>
        {plan.weekly_minutes_target ? <Progress value={(minutes / plan.weekly_minutes_target) * 100} /> : null}
        <div>
          {items.map((i) => (
            <div key={i.id} className="flex items-center gap-2 py-1">
              <button className="flex flex-1 items-center gap-2 text-left text-sm" onClick={() => action(() => updateRow("study_items", i.id, { done: !i.done }))}>
                {i.done ? <CheckCircle2 className="size-4 text-good" /> : <Circle className="size-4 text-muted" />}
                <span className={cn(i.done && "text-muted line-through")}>{i.title}</span>
                <span className="text-xs text-muted">{STUDY_ITEM_KIND[i.kind]}</span>
              </button>
              {i.url && <a href={i.url} target="_blank" rel="noreferrer noopener" className="p-1 text-muted" aria-label="Abrir link"><ExternalLink className="size-3.5" /></a>}
              <IconButton label="Excluir item" onClick={() => action(() => deleteRow("study_items", i.id))}><Trash2 className="size-3.5" /></IconButton>
            </div>
          ))}
          <form onSubmit={add} className="mt-2 space-y-2">
            <div className="flex gap-2">
              <Input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Novo tópico, material ou exercício" maxLength={200} aria-label="Novo item" />
              <Select className="w-32" value={kind} onChange={(e) => setKind(e.target.value as StudyItem["kind"])} aria-label="Tipo">{Object.entries(STUDY_ITEM_KIND).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</Select>
            </div>
            {(kind === "link" || kind === "material") && <Input value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://… (opcional)" inputMode="url" aria-label="Link" />}
            <Button type="submit" variant="outline" size="sm">Adicionar</Button>
          </form>
        </div>
        {plan.notes && <p className="whitespace-pre-wrap text-sm text-muted">{plan.notes}</p>}
      </div>
    </Sheet>
  );
}

export default function StudyPage() {
  return <Suspense fallback={<Loading />}><Content /></Suspense>;
}
