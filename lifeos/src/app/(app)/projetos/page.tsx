"use client";

import { Plus, Sparkles } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { EntitySheet, type FieldDef } from "@/components/entity-form";
import { useAction } from "@/components/providers";
import { Badge, Card, Empty, Fab, Loading, PageHeader, Progress, Segmented } from "@/components/ui";
import { PROJECT_TEMPLATES } from "@/content/project-templates";
import { cn } from "@/lib/cn";
import { insertRow, insertRows, useRows } from "@/lib/data";
import { fmtDate, money, todayISO, uuid } from "@/lib/format";
import { useGoals } from "@/lib/hooks";
import { PROJECT_CATEGORY, PROJECT_STATUS } from "@/lib/labels";
import type { Project, ProjectStage, Task } from "@/lib/types";
import { PROJECT_FIELDS } from "./project-fields";


export default function ProjectsPage() {
  const router = useRouter();
  const action = useAction();
  const today = todayISO();
  const [filter, setFilter] = useState<"open" | "closed">("open");
  const [create, setCreate] = useState(false);
  const { data: goals = [] } = useGoals();
  const { data: projects = [], isLoading } = useRows<Project>("projects", { order: [["priority"], ["deadline"]] });
  const { data: stages = [] } = useRows<ProjectStage>("project_stages", { select: "id,project_id,done" });
  const { data: tasks = [] } = useRows<Task>("tasks", { filters: [["project_id", "not_is", null]], select: "id,project_id,status" });
  const list = projects.filter((p) => (filter === "open" ? ["planning", "active", "paused"].includes(p.status) : ["done", "cancelled"].includes(p.status)));
  const fields: FieldDef[] = [
    { name: "template", label: "Modelo (opcional)", type: "select", options: PROJECT_TEMPLATES.map((t) => ({ value: t.key, label: t.name })), allowEmpty: "Em branco" },
    ...PROJECT_FIELDS,
    { name: "goal_id", label: "Ligado à meta", type: "select", options: goals.filter((g) => g.status === "active").map((g) => ({ value: g.id, label: g.title })), allowEmpty: "Nenhuma" },
  ];
  return (
    <div>
      <PageHeader title="Projetos" actions={<Link href="/projetos/prompts" className="inline-flex items-center gap-1 text-sm text-muted"><Sparkles className="size-4" />Prompts</Link>} />
      <Segmented value={filter} onChange={setFilter} options={[{ value: "open", label: "Em andamento" }, { value: "closed", label: "Concluídos/cancelados" }]} />
      {isLoading ? <Loading /> : !list.length ? <Empty title="Nenhum projeto" text="Crie projetos para jogos, apps, sites, canais, negócios ou metas pessoais. Há modelos prontos com etapas." /> : (
        <div className="mt-3 space-y-2">
          {list.map((p) => {
            const st = stages.filter((s) => s.project_id === p.id);
            const tk = tasks.filter((t) => t.project_id === p.id);
            const total = st.length + tk.length;
            const done = st.filter((s) => s.done).length + tk.filter((t) => t.status === "done").length;
            const late = p.deadline && p.deadline < today && !["done", "cancelled"].includes(p.status);
            return (
              <Link key={p.id} href={`/projetos/${p.id}`} className="block">
                <Card>
                  <div className="flex items-start gap-3">
                    <span className="mt-1 size-3 shrink-0 rounded-full" style={{ background: p.color }} />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-start justify-between gap-2"><span className="font-medium">{p.name}</span><Badge tone={p.status === "active" ? "accent" : "neutral"}>{PROJECT_STATUS[p.status]}</Badge></div>
                      <p className={cn("text-xs text-muted", late && "text-bad")}>{PROJECT_CATEGORY[p.category]}{p.deadline ? ` · prazo ${fmtDate(p.deadline)}` : ""}{p.budget ? ` · orçamento ${money(p.budget, { compact: true })}` : ""}</p>
                      {total > 0 && <><Progress className="mt-2" value={(done / total) * 100} /><p className="mt-1 text-xs text-muted">{done}/{total} etapas e tarefas</p></>}
                    </div>
                  </div>
                </Card>
              </Link>
            );
          })}
        </div>
      )}
      <Fab label="Projeto" icon={<Plus className="size-5" />} onClick={() => setCreate(true)} />
      <EntitySheet open={create} onClose={() => setCreate(false)} title="Novo projeto" fields={fields}
        initial={{ category: "personal", status: "planning", start_date: today, priority: "2", color: "#10b981" }}
        onSubmit={async (v) => {
          const tpl = PROJECT_TEMPLATES.find((t) => t.key === v.template);
          const { template, ...rest } = v;
          void template;
          const id = uuid();
          const ok = await action(async () => {
            await insertRow("projects", { ...rest, id, priority: Number(v.priority), category: tpl && v.category === "personal" ? tpl.category : v.category, links: [] });
            if (tpl) {
              const st = tpl.stages.map((s, i) => ({ id: uuid(), project_id: id, name: s.name, position: i }));
              await insertRows("project_stages", st);
              await insertRows("tasks", tpl.stages.flatMap((s, i) => s.tasks.map((title, j) => ({ title, project_id: id, stage_id: st[i].id, area: "personal", priority: 2, status: "todo", position: j }))));
            }
          }, "Projeto criado.");
          if (ok !== false) router.push(`/projetos/${id}`);
          return ok;
        }} />
    </div>
  );
}
