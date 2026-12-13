"use client";

import { ArrowLeft, ArrowRight, Check, ExternalLink, FileText, Paperclip, Pencil, Plus, Trash2 } from "lucide-react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { EntitySheet, type FieldDef } from "@/components/entity-form";
import { TaskSheet, TransactionSheet, useCrud, useSaveWithConflict } from "@/components/forms";
import { useAction, useAuth, useConfirm } from "@/components/providers";
import { Badge, Button, Card, CardTitle, Empty, ErrorBox, IconButton, Loading, PageHeader, Progress, Segmented, Select, Stat } from "@/components/ui";
import { cn } from "@/lib/cn";
import { deleteRow, insertRow, updateRow, useRow, useRows } from "@/lib/data";
import { fmtDate, fmtDateTime, money, todayISO } from "@/lib/format";
import { useGoals } from "@/lib/hooks";
import { PRIORITY, PROJECT_CATEGORY, PROJECT_STATUS, TASK_STATUS } from "@/lib/labels";
import { MAX_BYTES, removeFiles, signedUrl, uploadFile } from "@/lib/storage";
import type { ActivityLog, Note, Project, ProjectStage, StoredFile, Task, Transaction } from "@/lib/types";
import { PROJECT_FIELDS } from "../project-fields";

type Tab = "overview" | "kanban" | "stages" | "money" | "notes" | "files" | "log";
const TABS: { value: Tab; label: string }[] = [
  { value: "overview", label: "Visão" },
  { value: "kanban", label: "Tarefas" },
  { value: "stages", label: "Etapas" },
  { value: "money", label: "Finanças" },
  { value: "notes", label: "Notas" },
  { value: "files", label: "Arquivos" },
  { value: "log", label: "Histórico" },
];
const COLUMNS: Task["status"][] = ["todo", "doing", "done"];

function parseLinks(text: unknown): { title: string; url: string }[] {
  return String(text ?? "")
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean)
    .map((l) => {
      const [a, b] = l.split(";").map((s) => s.trim());
      return b ? { title: a.slice(0, 120), url: b } : { title: a.replace(/^https?:\/\//, "").slice(0, 120), url: a };
    })
    .filter((l) => /^https?:\/\//i.test(l.url))
    .slice(0, 30);
}

export default function ProjectDetailPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const action = useAction();
  const confirm = useConfirm();
  const save = useSaveWithConflict();
  const { data: goals = [] } = useGoals();
  const { data: project, isLoading, error, refetch } = useRow<Project>("projects", id);
  const [tab, setTab] = useState<Tab>("overview");
  const [edit, setEdit] = useState(false);
  const { data: stages = [] } = useRows<ProjectStage>("project_stages", { filters: [["project_id", "eq", id]], order: [["position"]] });
  const { data: tasks = [] } = useRows<Task>("tasks", { filters: [["project_id", "eq", id]], order: [["position"], ["created_at"]] });
  const { data: txs = [] } = useRows<Transaction>("transactions", { filters: [["project_id", "eq", id]], order: [["date", false]] });

  if (isLoading) return <Loading />;
  if (error) return <ErrorBox error={error} onRetry={() => refetch()} />;
  if (!project) return <Empty title="Projeto não encontrado" text="Ele pode ter sido excluído." action={<Link href="/projetos" className="text-accent">Voltar aos projetos</Link>} />;

  const fields: FieldDef[] = [
    ...PROJECT_FIELDS,
    { name: "goal_id", label: "Ligado à meta", type: "select", options: goals.map((g) => ({ value: g.id, label: g.title })), allowEmpty: "Nenhuma" },
    { name: "links_text", label: "Links", type: "textarea", rows: 3, hint: "Um por linha: título ; https://endereço", maxLength: 4000 },
  ];

  return (
    <div>
      <PageHeader
        back="/projetos"
        title={<span className="flex items-center gap-2"><span className="size-3 rounded-full" style={{ background: project.color }} />{project.name}</span>}
        subtitle={`${PROJECT_CATEGORY[project.category]} · ${PROJECT_STATUS[project.status]}`}
        actions={<IconButton label="Editar projeto" onClick={() => setEdit(true)}><Pencil className="size-4" /></IconButton>}
      />
      <Segmented size="sm" value={tab} onChange={setTab} options={TABS} className="mb-3" />
      {tab === "overview" && <Overview project={project} stages={stages} tasks={tasks} txs={txs} goalTitle={goals.find((g) => g.id === project.goal_id)?.title} />}
      {tab === "kanban" && <Kanban project={project} stages={stages} tasks={tasks} />}
      {tab === "stages" && <Stages project={project} stages={stages} tasks={tasks} />}
      {tab === "money" && <Money project={project} txs={txs} />}
      {tab === "notes" && <Notes project={project} />}
      {tab === "files" && <Files project={project} />}
      {tab === "log" && <Log project={project} />}

      <EntitySheet
        open={edit}
        onClose={() => setEdit(false)}
        title="Editar projeto"
        fields={fields}
        initial={{ ...project, priority: String(project.priority), links_text: (project.links ?? []).map((l) => `${l.title} ; ${l.url}`).join("\n") }}
        onSubmit={async (v) => {
          const { links_text, ...rest } = v;
          return save("projects", project.id, { ...rest, priority: Number(v.priority), links: parseLinks(links_text) }, project.updated_at, "Projeto atualizado.");
        }}
        onDelete={async () => {
          if (!(await confirm({ title: "Excluir projeto?", text: `${project.name}: etapas e tarefas do projeto serão excluídas; lançamentos, notas e arquivos ficam, sem vínculo.`, confirm: "Excluir", danger: true }))) return false;
          const ok = await action(() => deleteRow("projects", project.id), "Projeto excluído.");
          if (ok !== false) router.replace("/projetos");
          return ok;
        }}
      />
    </div>
  );
}

// ---------------------------------------------------------------- visão geral

function Overview({ project, stages, tasks, txs, goalTitle }: { project: Project; stages: ProjectStage[]; tasks: Task[]; txs: Transaction[]; goalTitle?: string }) {
  const today = todayISO();
  const total = stages.length + tasks.length;
  const done = stages.filter((s) => s.done).length + tasks.filter((t) => t.status === "done").length;
  const spent = txs.filter((t) => t.kind === "expense").reduce((s, t) => s + Number(t.amount), 0);
  const earned = txs.filter((t) => t.kind === "income").reduce((s, t) => s + Number(t.amount), 0);
  const late = tasks.filter((t) => t.status !== "done" && t.due_date && t.due_date < today).length;
  const nextStage = stages.find((s) => !s.done);
  return (
    <div className="space-y-3">
      <Card>
        <CardTitle>Progresso</CardTitle>
        {total ? <><Progress value={(done / total) * 100} /><p className="mt-1 text-xs text-muted">{done} de {total} etapas e tarefas concluídas</p></> : <p className="text-sm text-muted">Adicione etapas e tarefas para acompanhar o progresso.</p>}
        <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
          <Stat label="Início" value={fmtDate(project.start_date)} />
          <Stat label="Prazo" value={project.deadline ? fmtDate(project.deadline) : "—"} tone={project.deadline && project.deadline < today && !["done", "cancelled"].includes(project.status) ? "bad" : undefined} />
          <Stat label="Prioridade" value={PRIORITY[String(project.priority)]} />
          <Stat label="Tarefas atrasadas" value={late} tone={late ? "warn" : undefined} />
        </div>
      </Card>
      {(project.objective || project.description) && (
        <Card>
          {project.objective && <><CardTitle>Objetivo</CardTitle><p className="whitespace-pre-wrap text-sm">{project.objective}</p></>}
          {project.description && <><p className={cn("text-sm font-medium", project.objective && "mt-3")}>Descrição</p><p className="whitespace-pre-wrap text-sm text-muted">{project.description}</p></>}
        </Card>
      )}
      <Card>
        <CardTitle>Dinheiro</CardTitle>
        <div className="grid grid-cols-3 gap-3">
          <Stat label="Orçamento" value={project.budget ? money(project.budget) : "—"} />
          <Stat label="Gasto" value={money(spent)} tone={project.budget && spent > project.budget ? "bad" : undefined} />
          <Stat label="Receita" value={money(earned)} tone={earned ? "good" : undefined} />
        </div>
        {project.budget ? <Progress className="mt-3" value={Math.min(100, (spent / project.budget) * 100)} tone={spent > project.budget ? "bad" : spent > project.budget * 0.8 ? "warn" : "accent"} /> : null}
      </Card>
      {nextStage && <Card><CardTitle>Próxima etapa</CardTitle><p className="text-sm">{nextStage.name}{nextStage.due_date ? <span className="text-muted"> · até {fmtDate(nextStage.due_date)}</span> : null}</p></Card>}
      {goalTitle && <Card><CardTitle>Meta ligada</CardTitle><Link href={`/metas?goal=${project.goal_id}`} className="text-sm text-accent">{goalTitle}</Link></Card>}
      {project.links?.length > 0 && (
        <Card>
          <CardTitle>Links</CardTitle>
          <ul className="space-y-1">
            {project.links.map((l, i) => <li key={i}><a href={l.url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-sm text-accent">{l.title}<ExternalLink className="size-3" /></a></li>)}
          </ul>
        </Card>
      )}
    </div>
  );
}

// ---------------------------------------------------------------- kanban

function Kanban({ project, stages, tasks }: { project: Project; stages: ProjectStage[]; tasks: Task[] }) {
  const action = useAction();
  const [stage, setStage] = useState("");
  const [sheet, setSheet] = useState<{ task?: Task | null; status?: Task["status"] } | null>(null);
  const top = tasks.filter((t) => !t.parent_id && (!stage || (stage === "none" ? !t.stage_id : t.stage_id === stage)));
  const subCount = (id: string) => tasks.filter((t) => t.parent_id === id);
  function move(t: Task, dir: 1 | -1) {
    const next = COLUMNS[COLUMNS.indexOf(t.status) + dir];
    if (!next) return;
    void action(() => updateRow("tasks", t.id, { status: next, done_at: next === "done" ? new Date().toISOString() : null }, t.updated_at));
  }
  return (
    <div>
      {stages.length > 0 && (
        <Select aria-label="Filtrar por etapa" className="mb-3" value={stage} onChange={(e) => setStage(e.target.value)}>
          <option value="">Todas as etapas</option>
          <option value="none">Sem etapa</option>
          {stages.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
        </Select>
      )}
      <div className="grid gap-3 md:grid-cols-3">
        {COLUMNS.map((col) => {
          const list = top.filter((t) => t.status === col);
          return (
            <Card key={col} className="min-w-0">
              <CardTitle action={<IconButton label={`Nova tarefa em ${TASK_STATUS[col]}`} onClick={() => setSheet({ task: null, status: col })}><Plus className="size-4" /></IconButton>}>{TASK_STATUS[col]} <span className="text-muted">({list.length})</span></CardTitle>
              {!list.length ? <p className="text-xs text-muted">Nada aqui.</p> : (
                <ul className="space-y-2">
                  {list.map((t) => {
                    const subs = subCount(t.id);
                    return (
                      <li key={t.id} className="rounded-lg border border-border p-2">
                        <button className="block w-full text-left" onClick={() => setSheet({ task: t })}>
                          <span className={cn("text-sm", t.status === "done" && "text-muted line-through")}>{t.title}</span>
                          <span className="block text-xs text-muted">
                            {stages.find((s) => s.id === t.stage_id)?.name ?? "Sem etapa"}
                            {t.due_date ? ` · ${fmtDate(t.due_date)}` : ""}
                            {subs.length ? ` · ${subs.filter((s) => s.status === "done").length}/${subs.length} subtarefas` : ""}
                          </span>
                        </button>
                        <div className="mt-1 flex justify-between">
                          <IconButton label="Mover para a coluna anterior" disabled={col === "todo"} onClick={() => move(t, -1)}><ArrowLeft className="size-4" /></IconButton>
                          <Link href={`/tarefas?task=${t.id}`} className="self-center text-xs text-muted">detalhes</Link>
                          <IconButton label="Mover para a próxima coluna" disabled={col === "done"} onClick={() => move(t, 1)}><ArrowRight className="size-4" /></IconButton>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </Card>
          );
        })}
      </div>
      <TaskSheet
        open={!!sheet}
        onClose={() => setSheet(null)}
        task={sheet?.task}
        defaults={{ project_id: project.id, stage_id: stage && stage !== "none" ? stage : null, status: sheet?.status ?? "todo" }}
      />
    </div>
  );
}

// ---------------------------------------------------------------- etapas / linha do tempo

function Stages({ project, stages, tasks }: { project: Project; stages: ProjectStage[]; tasks: Task[] }) {
  const action = useAction();
  const crud = useCrud("project_stages");
  const [sheet, setSheet] = useState<ProjectStage | null | undefined>();
  const today = todayISO();
  const fields: FieldDef[] = [
    { name: "name", label: "Etapa", type: "text", required: true, maxLength: 120 },
    { name: "due_date", label: "Data prevista", type: "date" },
  ];
  async function swap(i: number, j: number) {
    const a = stages[i], b = stages[j];
    if (!a || !b) return;
    await action(async () => {
      await updateRow("project_stages", a.id, { position: b.position === a.position ? j : b.position });
      await updateRow("project_stages", b.id, { position: b.position === a.position ? i : a.position });
    });
  }
  return (
    <div>
      <Card>
        <CardTitle action={<Button size="sm" variant="ghost" icon={<Plus className="size-4" />} onClick={() => setSheet(null)}>Etapa</Button>}>Linha do tempo</CardTitle>
        {!stages.length ? <p className="text-sm text-muted">Divida o projeto em etapas com datas previstas. Tarefas podem ser ligadas a cada etapa.</p> : (
          <ol className="relative ml-2 border-l border-border">
            {stages.map((s, i) => {
              const tk = tasks.filter((t) => t.stage_id === s.id);
              const late = !s.done && s.due_date && s.due_date < today;
              return (
                <li key={s.id} className="mb-4 ml-4">
                  <button
                    aria-label={s.done ? `Reabrir etapa ${s.name}` : `Concluir etapa ${s.name}`}
                    onClick={() => action(() => updateRow("project_stages", s.id, { done: !s.done }, s.updated_at))}
                    className={cn("absolute -left-[11px] grid size-5 place-items-center rounded-full border", s.done ? "border-good bg-good text-white" : "border-border bg-surface")}
                  >
                    {s.done && <Check className="size-3" />}
                  </button>
                  <div className="flex items-start justify-between gap-2">
                    <button className="min-w-0 text-left" onClick={() => setSheet(s)}>
                      <span className={cn("text-sm font-medium", s.done && "text-muted line-through")}>{s.name}</span>
                      <span className={cn("block text-xs text-muted", late && "text-bad")}>
                        {s.due_date ? `até ${fmtDate(s.due_date)}${late ? " (atrasada)" : ""}` : "sem data"}
                        {tk.length ? ` · ${tk.filter((t) => t.status === "done").length}/${tk.length} tarefas` : ""}
                      </span>
                    </button>
                    <div className="flex shrink-0">
                      <IconButton label="Subir etapa" disabled={i === 0} onClick={() => swap(i, i - 1)}><ArrowLeft className="size-4 rotate-90" /></IconButton>
                      <IconButton label="Descer etapa" disabled={i === stages.length - 1} onClick={() => swap(i, i + 1)}><ArrowRight className="size-4 rotate-90" /></IconButton>
                    </div>
                  </div>
                </li>
              );
            })}
          </ol>
        )}
      </Card>
      <EntitySheet
        open={sheet !== undefined}
        onClose={() => setSheet(undefined)}
        title={sheet ? "Editar etapa" : "Nova etapa"}
        fields={fields}
        initial={sheet ?? {}}
        onSubmit={(v) => crud.save(sheet, sheet ? v : { ...v, project_id: project.id, position: (stages.at(-1)?.position ?? -1) + 1 })}
        onDelete={sheet ? () => crud.remove(sheet.id, "esta etapa", "As tarefas da etapa ficam no projeto, sem etapa.") : undefined}
      />
    </div>
  );
}

// ---------------------------------------------------------------- finanças

function Money({ project, txs }: { project: Project; txs: Transaction[] }) {
  const [sheet, setSheet] = useState<{ tx?: Transaction | null; kind: "income" | "expense" } | null>(null);
  const spent = txs.filter((t) => t.kind === "expense").reduce((s, t) => s + Number(t.amount), 0);
  const earned = txs.filter((t) => t.kind === "income").reduce((s, t) => s + Number(t.amount), 0);
  return (
    <div className="space-y-3">
      <Card>
        <div className="grid grid-cols-3 gap-3">
          <Stat label="Gastos" value={money(spent)} />
          <Stat label="Receitas" value={money(earned)} />
          <Stat label="Resultado" value={money(earned - spent, { sign: true })} tone={earned - spent >= 0 ? "good" : "bad"} />
        </div>
        {project.budget ? <p className="mt-2 text-xs text-muted">Orçamento restante: {money(project.budget - spent)}</p> : null}
        <div className="mt-3 flex gap-2">
          <Button size="sm" variant="secondary" icon={<Plus className="size-4" />} onClick={() => setSheet({ kind: "expense" })}>Gasto</Button>
          <Button size="sm" variant="secondary" icon={<Plus className="size-4" />} onClick={() => setSheet({ kind: "income" })}>Receita</Button>
        </div>
      </Card>
      <Card>
        <CardTitle>Lançamentos do projeto</CardTitle>
        {!txs.length ? <p className="text-sm text-muted">Registre gastos e receitas ligados a este projeto. Eles também entram nas suas finanças.</p> : (
          <ul className="divide-y divide-border">
            {txs.map((t) => (
              <li key={t.id}>
                <button className="flex w-full items-center justify-between gap-2 py-2 text-left" onClick={() => setSheet({ tx: t, kind: t.kind === "income" ? "income" : "expense" })}>
                  <span className="min-w-0"><span className="block truncate text-sm">{t.description}</span><span className="text-xs text-muted">{fmtDate(t.date)}{t.status === "pending" ? " · pendente" : ""}</span></span>
                  <span className={cn("shrink-0 text-sm tabular-nums", t.kind === "income" ? "text-good" : "")}>{t.kind === "income" ? "+" : "−"}{money(t.amount)}</span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </Card>
      <TransactionSheet open={!!sheet} onClose={() => setSheet(null)} tx={sheet?.tx} kind={sheet?.kind} defaults={{ project_id: project.id, kind: sheet?.kind }} />
    </div>
  );
}

// ---------------------------------------------------------------- notas

function Notes({ project }: { project: Project }) {
  const router = useRouter();
  const action = useAction();
  const { data: notes = [], isLoading } = useRows<Note>("notes", { filters: [["project_id", "eq", project.id]], order: [["updated_at", false]], select: "id,title,kind,updated_at,project_id,content" });
  async function create() {
    const n = await action(() => insertRow<Note>("notes", { title: `Nota — ${project.name}`.slice(0, 200), content: "", kind: "note", project_id: project.id, tags: [] }));
    if (n) router.push(`/cerebro/${n.id}`);
  }
  return (
    <Card>
      <CardTitle action={<Button size="sm" variant="ghost" icon={<Plus className="size-4" />} onClick={create}>Nota</Button>}>Notas do projeto</CardTitle>
      {isLoading ? <Loading /> : !notes.length ? <p className="text-sm text-muted">Ideias, decisões e referências do projeto ficam no Segundo Cérebro, ligadas a ele.</p> : (
        <ul className="divide-y divide-border">
          {notes.map((n) => (
            <li key={n.id}>
              <Link href={`/cerebro/${n.id}`} className="flex items-start gap-2 py-2">
                <FileText className="mt-0.5 size-4 shrink-0 text-muted" />
                <span className="min-w-0"><span className="block truncate text-sm">{n.title || "Sem título"}</span><span className="line-clamp-1 text-xs text-muted">{n.content.slice(0, 140) || "Vazia"} · {fmtDateTime(n.updated_at)}</span></span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

// ---------------------------------------------------------------- arquivos

function Files({ project }: { project: Project }) {
  const { session } = useAuth();
  const action = useAction();
  const confirm = useConfirm();
  const input = useRef<HTMLInputElement>(null);
  const { data: files = [], isLoading } = useRows<StoredFile>("files", { filters: [["project_id", "eq", project.id]], order: [["created_at", false]] });
  async function upload(file: File) {
    if (file.size > MAX_BYTES) return void action(async () => { throw new Error("Arquivo maior que 10 MB."); });
    await action(async () => {
      const path = await uploadFile(session!.user.id, "projetos", file);
      try {
        await insertRow("files", { name: file.name.slice(0, 200), path, mime: (file.type || "application/octet-stream").slice(0, 120), size_bytes: file.size, project_id: project.id });
      } catch (e) {
        await removeFiles([path]).catch(() => undefined);
        throw e;
      }
    }, "Arquivo enviado.");
  }
  async function open(f: StoredFile) {
    const url = await action(() => signedUrl(f.path));
    if (url) window.open(url, "_blank", "noopener");
  }
  async function remove(f: StoredFile) {
    if (!(await confirm({ title: "Excluir arquivo?", text: f.name, confirm: "Excluir", danger: true }))) return;
    await action(async () => {
      await removeFiles([f.path]);
      await deleteRow("files", f.id);
    }, "Arquivo excluído.");
  }
  return (
    <Card>
      <CardTitle action={<Button size="sm" variant="ghost" icon={<Paperclip className="size-4" />} onClick={() => input.current?.click()}>Enviar</Button>}>Arquivos</CardTitle>
      <input ref={input} type="file" className="hidden" aria-label="Escolher arquivo" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) void upload(f); }} />
      <p className="mb-2 text-xs text-muted">Privados: guardados no seu armazenamento, abertos só por links temporários. Máximo de 10 MB por arquivo. Enviar exige conexão.</p>
      {isLoading ? <Loading /> : !files.length ? <p className="text-sm text-muted">Nenhum arquivo.</p> : (
        <ul className="divide-y divide-border">
          {files.map((f) => (
            <li key={f.id} className="flex items-center justify-between gap-2 py-2">
              <button className="min-w-0 text-left" onClick={() => open(f)}>
                <span className="block truncate text-sm text-accent">{f.name}</span>
                <span className="text-xs text-muted">{(f.size_bytes / 1024 / 1024).toFixed(2).replace(".", ",")} MB · {fmtDate(f.created_at.slice(0, 10))}</span>
              </button>
              <IconButton label={`Excluir ${f.name}`} onClick={() => remove(f)}><Trash2 className="size-4" /></IconButton>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

// ---------------------------------------------------------------- histórico

function Log({ project }: { project: Project }) {
  const { data: log = [], isLoading } = useRows<ActivityLog>("activity_log", { filters: [["project_id", "eq", project.id]], order: [["created_at", false]], limit: 100 });
  const ACTION: Record<string, { label: string; tone: "good" | "accent" | "bad" }> = { insert: { label: "criação", tone: "good" }, update: { label: "alteração", tone: "accent" }, delete: { label: "exclusão", tone: "bad" } };
  const ENTITY: Record<string, string> = { projects: "Projeto", project_stages: "Etapa", tasks: "Tarefa" };
  return (
    <Card>
      <CardTitle>Histórico</CardTitle>
      {isLoading ? <Loading /> : !log.length ? <p className="text-sm text-muted">As alterações em projeto, etapas e tarefas aparecem aqui automaticamente.</p> : (
        <ul className="space-y-2">
          {log.map((l) => (
            <li key={l.id} className="text-sm">
              <div className="flex flex-wrap items-center gap-1"><Badge tone={ACTION[l.action].tone}>{ENTITY[l.entity] ?? l.entity} · {ACTION[l.action].label}</Badge><span className="min-w-0 break-words">{l.summary}</span></div>
              <p className="text-xs text-muted">{fmtDateTime(l.created_at)}{Object.keys(l.changes ?? {}).length ? ` · campos: ${Object.keys(l.changes).join(", ")}` : ""}</p>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}
