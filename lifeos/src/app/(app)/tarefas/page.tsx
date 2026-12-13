"use client";

import { ArrowLeft, ArrowRight, CheckCircle2, Circle, Pencil, Plus, Repeat, Search } from "lucide-react";
import { useSearchParams } from "next/navigation";
import { Suspense, useMemo, useState } from "react";
import { TaskSheet } from "@/components/forms";
import { useAction } from "@/components/providers";
import { Badge, Button, Card, Empty, Fab, IconButton, Input, Loading, PageHeader, Segmented, Sheet } from "@/components/ui";
import { cn } from "@/lib/cn";
import { insertRow, updateRow, useRows } from "@/lib/data";
import { addDays, fmtDate, relativeDay, todayISO } from "@/lib/format";
import { useProjects } from "@/lib/hooks";
import { AREA, PRIORITY, TASK_RECURRENCE, TASK_STATUS } from "@/lib/labels";
import type { Task } from "@/lib/types";

type Filter = "today" | "upcoming" | "all" | "late" | "done";
const STATUSES: Task["status"][] = ["todo", "doing", "done"];

function Content() {
  const params = useSearchParams();
  const today = todayISO();
  const [filter, setFilter] = useState<Filter>("today");
  const [view, setView] = useState<"list" | "kanban">("list");
  const [q, setQ] = useState("");
  const [area, setArea] = useState("");
  const [openId, setOpenId] = useState<string | null>(params.get("task"));
  const [edit, setEdit] = useState<{ task?: Task | null; defaults?: Partial<Task> } | null>(null);
  const action = useAction();
  const { data: all = [], isLoading } = useRows<Task>("tasks", { order: [["priority"], ["due_date"], ["position"]] });
  const { data: projects = [] } = useProjects();
  const top = all.filter((t) => !t.parent_id);
  const subsOf = (id: string) => all.filter((t) => t.parent_id === id);

  const list = useMemo(() => {
    const base = top.filter((t) => (!q || t.title.toLowerCase().includes(q.toLowerCase())) && (!area || t.area === area));
    if (view === "kanban") return base.filter((t) => t.status !== "done" || (t.done_at ?? "") >= addDays(today, -7));
    switch (filter) {
      case "today": return base.filter((t) => t.status !== "done" && t.due_date && t.due_date <= today);
      case "upcoming": return base.filter((t) => t.status !== "done" && t.due_date && t.due_date > today).sort((a, b) => a.due_date!.localeCompare(b.due_date!));
      case "late": return base.filter((t) => t.status !== "done" && t.due_date && t.due_date < today);
      case "done": return base.filter((t) => t.status === "done").sort((a, b) => (b.done_at ?? "").localeCompare(a.done_at ?? ""));
      default: return base.filter((t) => t.status !== "done");
    }
  }, [top, q, area, filter, view, today]);

  const setStatus = (t: Task, status: Task["status"]) => action(() => updateRow("tasks", t.id, { status }));
  const toggle = (t: Task) => setStatus(t, t.status === "done" ? "todo" : "done");
  const opened = all.find((t) => t.id === openId) ?? null;

  const row = (t: Task) => {
    const subs = subsOf(t.id);
    const late = t.status !== "done" && t.due_date && t.due_date < today;
    return (
      <div key={t.id} className="flex items-start gap-2 px-3 py-3" data-testid="task-row">
        <button aria-label={t.status === "done" ? "Reabrir" : "Concluir"} onClick={() => toggle(t)} className="p-1 text-muted">
          {t.status === "done" ? <CheckCircle2 className="size-5 text-good" /> : <Circle className={cn("size-5", t.priority === 1 && "text-bad")} />}
        </button>
        <button className="min-w-0 flex-1 text-left" onClick={() => setOpenId(t.id)}>
          <span className={cn("block text-sm", t.status === "done" && "text-muted line-through")}>{t.title}</span>
          <span className="flex flex-wrap items-center gap-1.5 text-xs text-muted">
            {t.due_date && <span className={cn(late && "text-bad")}>{relativeDay(t.due_date)}{t.due_time ? ` ${t.due_time.slice(0, 5)}` : ""}</span>}
            {t.status === "doing" && <Badge tone="accent">fazendo</Badge>}
            {t.recurrence && <Repeat className="size-3" aria-label={TASK_RECURRENCE[t.recurrence]} />}
            {subs.length > 0 && <span>{subs.filter((s) => s.status === "done").length}/{subs.length} subtarefas</span>}
            {t.project_id && <span>· {projects.find((p) => p.id === t.project_id)?.name}</span>}
            <span>· {AREA[t.area]}</span>
          </span>
        </button>
      </div>
    );
  };

  return (
    <div>
      <PageHeader title="Tarefas" actions={<Segmented size="sm" value={view} onChange={setView} options={[{ value: "list", label: "Lista" }, { value: "kanban", label: "Kanban" }]} />} />
      <div className="space-y-2">
        {view === "list" && (
          <div className="no-scrollbar -mx-4 overflow-x-auto px-4">
            <Segmented className="w-max" size="sm" value={filter} onChange={setFilter} options={[{ value: "today", label: "Hoje" }, { value: "upcoming", label: "Próximas" }, { value: "late", label: "Atrasadas" }, { value: "all", label: "Abertas" }, { value: "done", label: "Concluídas" }]} />
          </div>
        )}
        <div className="grid grid-cols-2 gap-2">
          <div className="relative"><Search className="absolute left-3 top-3.5 size-4 text-muted" /><Input className="pl-9" placeholder="Buscar" value={q} onChange={(e) => setQ(e.target.value)} /></div>
          <select className="h-11 rounded-xl border border-border bg-surface px-3 text-sm" value={area} onChange={(e) => setArea(e.target.value)} aria-label="Categoria">
            <option value="">Todas as categorias</option>
            {Object.entries(AREA).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select>
        </div>
      </div>
      {isLoading ? <Loading /> : view === "list" ? (
        !list.length ? <Empty title={filter === "today" ? "Nada para hoje" : "Nenhuma tarefa"} text="Toque em + para criar. Tarefas sem prazo aparecem em “Abertas”." /> : (
          <Card className="mt-3 divide-y divide-border p-0">{list.map(row)}</Card>
        )
      ) : (
        <div className="no-scrollbar -mx-4 mt-3 flex snap-x gap-3 overflow-x-auto px-4 pb-2">
          {STATUSES.map((s, i) => {
            const col = list.filter((t) => t.status === s);
            return (
              <div key={s} className="w-[80%] shrink-0 snap-start sm:w-[32%]">
                <h2 className="mb-2 text-xs font-medium uppercase tracking-wide text-muted">{TASK_STATUS[s]} · {col.length}</h2>
                <div className="space-y-2">
                  {col.map((t) => (
                    <Card key={t.id} className="p-3">
                      <button className="block w-full text-left text-sm" onClick={() => setOpenId(t.id)}>{t.title}</button>
                      <div className="mt-2 flex items-center justify-between text-xs text-muted">
                        <span>{t.due_date ? fmtDate(t.due_date) : "sem prazo"} · {PRIORITY[String(t.priority)]}</span>
                        <span className="flex gap-1">
                          {i > 0 && <IconButton label={`Mover para ${TASK_STATUS[STATUSES[i - 1]]}`} onClick={() => setStatus(t, STATUSES[i - 1])}><ArrowLeft className="size-4" /></IconButton>}
                          {i < 2 && <IconButton label={`Mover para ${TASK_STATUS[STATUSES[i + 1]]}`} onClick={() => setStatus(t, STATUSES[i + 1])}><ArrowRight className="size-4" /></IconButton>}
                        </span>
                      </div>
                    </Card>
                  ))}
                  {s === "todo" && <Button variant="ghost" size="sm" icon={<Plus className="size-4" />} onClick={() => setEdit({ task: null })}>Adicionar</Button>}
                </div>
              </div>
            );
          })}
        </div>
      )}
      <Fab label="Tarefa" icon={<Plus className="size-5" />} onClick={() => setEdit({ task: null, defaults: filter === "today" ? { due_date: today } : undefined })} />
      {opened && !edit && (
        <TaskDetail task={opened} subs={subsOf(opened.id)} onClose={() => setOpenId(null)} onEdit={(t) => setEdit({ task: t })} onToggle={toggle} onStatus={setStatus}
          onAddSub={(title) => action(() => insertRow("tasks", { title, parent_id: opened.id, area: opened.area, priority: opened.priority, project_id: opened.project_id, status: "todo", position: subsOf(opened.id).length }))} />
      )}
      {edit && <TaskSheet open key={edit.task?.id ?? "new"} task={edit.task} defaults={edit.defaults} onClose={() => setEdit(null)} />}
    </div>
  );
}

function TaskDetail({ task, subs, onClose, onEdit, onToggle, onStatus, onAddSub }: {
  task: Task; subs: Task[]; onClose: () => void; onEdit: (t: Task) => void; onToggle: (t: Task) => void; onStatus: (t: Task, s: Task["status"]) => void; onAddSub: (title: string) => Promise<unknown>;
}) {
  const [title, setTitle] = useState("");
  return (
    <Sheet open onClose={onClose} title={task.title} footer={<Button variant="outline" icon={<Pencil className="size-4" />} onClick={() => onEdit(task)}>Editar</Button>}>
      <div className="space-y-4">
        <Segmented value={task.status} onChange={(s) => onStatus(task, s)} options={STATUSES.map((s) => ({ value: s, label: TASK_STATUS[s] }))} />
        <dl className="grid grid-cols-2 gap-2 text-sm">
          <dt className="text-muted">Prazo</dt><dd>{task.due_date ? `${fmtDate(task.due_date)}${task.due_time ? ` ${task.due_time.slice(0, 5)}` : ""}` : "—"}</dd>
          <dt className="text-muted">Prioridade</dt><dd>{PRIORITY[String(task.priority)]}</dd>
          <dt className="text-muted">Categoria</dt><dd>{AREA[task.area]}</dd>
          {task.recurrence && <><dt className="text-muted">Repete</dt><dd>{TASK_RECURRENCE[task.recurrence]}</dd></>}
          {task.estimate_min && <><dt className="text-muted">Estimativa</dt><dd>{task.estimate_min} min</dd></>}
        </dl>
        {task.notes && <p className="whitespace-pre-wrap rounded-xl bg-subtle p-3 text-sm">{task.notes}</p>}
        <div>
          <h3 className="mb-1 text-sm font-medium">Subtarefas</h3>
          {subs.map((s) => (
            <button key={s.id} className="flex w-full items-center gap-2 py-1.5 text-left text-sm" onClick={() => onToggle(s)}>
              {s.status === "done" ? <CheckCircle2 className="size-4 text-good" /> : <Circle className="size-4 text-muted" />}
              <span className={cn(s.status === "done" && "text-muted line-through")}>{s.title}</span>
            </button>
          ))}
          <form className="mt-2 flex gap-2" onSubmit={async (e) => { e.preventDefault(); if (!title.trim()) return; if ((await onAddSub(title.trim())) !== false) setTitle(""); }}>
            <Input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Nova subtarefa" maxLength={200} />
            <Button type="submit" variant="outline">Adicionar</Button>
          </form>
        </div>
        <a href={`/foco?task=${task.id}`} className="block text-sm text-muted underline">Iniciar foco nesta tarefa</a>
      </div>
    </Sheet>
  );
}

export default function TasksPage() {
  return <Suspense fallback={<Loading />}><Content /></Suspense>;
}
