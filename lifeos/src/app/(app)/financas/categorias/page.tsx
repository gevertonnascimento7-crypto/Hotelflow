"use client";

import { Plus } from "lucide-react";
import { useState } from "react";
import { EntitySheet, type FieldDef } from "@/components/entity-form";
import { useCrud } from "@/components/forms";
import { Badge, Card, Empty, Fab, Loading, PageHeader, Segmented } from "@/components/ui";
import { money } from "@/lib/format";
import { useCategories } from "@/lib/hooks";
import type { Category } from "@/lib/types";
import { FinanceNav } from "../nav";

const FIELDS: FieldDef[] = [
  { name: "name", label: "Nome", type: "text", required: true, maxLength: 40 },
  { name: "kind", label: "Tipo", type: "select", options: [{ value: "expense", label: "Despesa" }, { value: "income", label: "Receita" }], required: true, half: true },
  { name: "monthly_budget", label: "Orçamento mensal", type: "money", min: 0, half: true, show: (v) => v.kind === "expense" },
  { name: "essential", label: "Essencial", type: "toggle", description: "Moradia, contas básicas, saúde, transporte para o trabalho…", show: (v) => v.kind === "expense" },
  { name: "color", label: "Cor", type: "color" },
  { name: "archived", label: "Arquivada", type: "toggle", description: "Some dos formulários, mas o histórico continua." },
];

export default function CategoriesPage() {
  const [kind, setKind] = useState<"expense" | "income">("expense");
  const [edit, setEdit] = useState<Category | null | undefined>();
  const crud = useCrud("categories");
  const { data = [], isLoading } = useCategories();
  const list = data.filter((c) => c.kind === kind);
  return (
    <div>
      <PageHeader title="Categorias" />
      <FinanceNav />
      <Segmented value={kind} onChange={setKind} options={[{ value: "expense", label: "Despesas" }, { value: "income", label: "Receitas" }]} />
      {isLoading ? <Loading /> : !list.length ? <Empty title="Nenhuma categoria" /> : (
        <Card className="mt-3 divide-y divide-border p-0">
          {list.map((c) => (
            <button key={c.id} onClick={() => setEdit(c)} className="flex w-full items-center gap-3 px-4 py-3 text-left">
              <span className="size-3 rounded-full" style={{ background: c.color }} />
              <span className={c.archived ? "flex-1 text-muted line-through" : "flex-1"}>{c.name}</span>
              {c.essential && <Badge>essencial</Badge>}
              {c.monthly_budget != null && <span className="text-xs tabular text-muted">{money(c.monthly_budget)}/mês</span>}
            </button>
          ))}
        </Card>
      )}
      <Fab label="Categoria" icon={<Plus className="size-5" />} onClick={() => setEdit(null)} />
      <EntitySheet open={edit !== undefined} onClose={() => setEdit(undefined)} title={edit ? "Editar categoria" : "Nova categoria"} fields={FIELDS}
        initial={edit ?? { kind, essential: false, color: "#64748b", archived: false, icon: "tag" }}
        onSubmit={(v) => crud.save(edit, v)}
        onDelete={edit ? () => crud.remove(edit.id, "a categoria", "Os lançamentos dela ficam sem categoria. Prefira arquivar.") : undefined} />
    </div>
  );
}
