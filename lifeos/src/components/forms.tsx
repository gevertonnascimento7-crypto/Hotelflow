"use client";

import { insertRow, insertRows, deleteRow, updateRow, rpc } from "@/lib/data";
import { ConflictError } from "@/lib/errors";
import { addMonths, isoDateOf, localToISO, round2, timeOf, todayISO, uuid } from "@/lib/format";
import { splitInstallments } from "@/lib/calc/finance";
import { useAccounts, useCategories, useGoals, useProjects } from "@/lib/hooks";
import { AREA, EVENT_RECURRENCE, NOTE_KIND, PRIORITY, TASK_RECURRENCE, opts } from "@/lib/labels";
import type { CalendarEvent, Task, Transaction } from "@/lib/types";
import { EntitySheet, type FieldDef, type Values } from "./entity-form";
import { useAction, useConfirm, useToast } from "./providers";

/** Trata conflito de edição: pergunta se o usuário quer sobrescrever a versão do outro aparelho. */
export function useSaveWithConflict() {
  const confirm = useConfirm();
  const action = useAction();
  const toast = useToast();
  return async (table: string, id: string, patch: Values, expected?: string | null, success = "Salvo.") => {
    try {
      await updateRow(table, id, patch, expected);
      if (success) toast(success);
      return true;
    } catch (err) {
      if (err instanceof ConflictError) {
        const ok = await confirm({
          title: "Alteração em outro aparelho",
          text: err.server
            ? "Este registro foi modificado depois que você o abriu. Deseja substituir pela sua versão? (A outra versão será perdida.)"
            : "Este registro foi excluído em outro aparelho. Deseja recriá-lo com seus dados?",
          confirm: err.server ? "Substituir" : "Recriar",
          danger: true,
        });
        if (!ok) return false;
        return (
          (await action(async () => {
            if (err.server) await updateRow(table, id, patch);
            else await insertRow(table, { ...patch, id });
          }, success)) !== false
        );
      }
      await action(() => Promise.reject(err));
      return false;
    }
  };
}

// ------------------------------------------------------------------ lançamentos

export function TransactionSheet({
  open,
  onClose,
  tx,
  kind = "expense",
  defaults,
}: {
  open: boolean;
  onClose: () => void;
  tx?: Transaction | null;
  kind?: "income" | "expense" | "transfer";
  defaults?: Partial<Transaction>;
}) {
  const { data: categories = [] } = useCategories();
  const { data: accounts = [] } = useAccounts();
  const { data: projects = [] } = useProjects();
  const { data: goals = [] } = useGoals();
  const action = useAction();
  const toast = useToast();
  const confirm = useConfirm();
  const save = useSaveWithConflict();
  const k = tx?.kind ?? defaults?.kind ?? kind;
  const editing = !!tx;
  const catOpts = (kk: string) => categories.filter((c) => c.kind === kk && !c.archived).map((c) => ({ value: c.id, label: c.name }));
  const accOpts = accounts.filter((a) => !a.archived).map((a) => ({ value: a.id, label: a.name }));

  const fields: FieldDef[] = [
    { name: "kind", label: "Tipo", type: "select", required: true, options: opts({ expense: "Despesa", income: "Receita", transfer: "Transferência entre contas" }) },
    { name: "description", label: "Descrição", type: "text", required: true, maxLength: 200, placeholder: "Ex.: Mercado, Salário, Aluguel" },
    { name: "amount", label: "Valor (R$)", type: "money", required: true, min: 0.01, half: true },
    { name: "date", label: "Data / vencimento", type: "date", required: true, half: true },
    { name: "category_id", label: "Categoria", type: "select", options: catOpts("expense"), allowEmpty: "Sem categoria", show: (v) => v.kind === "expense" },
    { name: "category_id", label: "Categoria", type: "select", options: catOpts("income"), allowEmpty: "Sem categoria", show: (v) => v.kind === "income" },
    { name: "account_id", label: "Conta", type: "select", options: accOpts, allowEmpty: "Sem conta", half: true },
    { name: "to_account_id", label: "Conta de destino", type: "select", options: accOpts, allowEmpty: "—", half: true, show: (v) => v.kind === "transfer", required: true },
    { name: "paid", label: "Já foi pago/recebido", type: "toggle", description: "Desligue para contas a pagar ou a receber." },
    { name: "is_fixed", label: "Despesa fixa", type: "toggle", show: (v) => v.kind === "expense", description: "Aluguel, internet, mensalidades…" },
    ...(editing
      ? []
      : ([
          { name: "installments", label: "Parcelas", type: "number", integer: true, min: 1, max: 480, half: true, show: (v: Values) => v.kind === "expense" && !v.repeat, hint: "1 = à vista" },
          { name: "repeat", label: "Repetir automaticamente (recorrente)", type: "toggle", show: (v: Values) => v.kind !== "transfer" },
          { name: "frequency", label: "Frequência", type: "select", options: opts({ monthly: "Mensal", weekly: "Semanal", yearly: "Anual" }), show: (v: Values) => !!v.repeat, half: true },
        ] as FieldDef[])),
    { name: "project_id", label: "Projeto", type: "select", options: projects.map((p) => ({ value: p.id, label: p.name })), allowEmpty: "Nenhum", half: true },
    { name: "goal_id", label: "Meta", type: "select", options: goals.filter((g) => g.status === "active").map((g) => ({ value: g.id, label: g.title })), allowEmpty: "Nenhuma", half: true },
    { name: "notes", label: "Observações", type: "textarea", maxLength: 2000, rows: 2 },
  ];

  const initial: Values = tx
    ? { ...tx, paid: tx.status === "paid" }
    : {
        kind: k,
        date: todayISO(),
        paid: true,
        installments: 1,
        frequency: "monthly",
        account_id: accounts[0]?.id ?? null,
        ...defaults,
      };

  async function submit(v: Values) {
    const base = {
      kind: v.kind,
      description: v.description,
      amount: round2(Number(v.amount)),
      date: v.date,
      status: v.paid ? "paid" : "pending",
      category_id: v.kind === "transfer" ? null : v.category_id,
      account_id: v.account_id,
      to_account_id: v.kind === "transfer" ? v.to_account_id : null,
      is_fixed: v.kind === "expense" ? !!v.is_fixed : false,
      project_id: v.project_id,
      goal_id: v.goal_id,
      wishlist_id: tx?.wishlist_id ?? defaults?.wishlist_id ?? null,
      notes: v.notes || null,
    };
    if (v.kind === "transfer" && (!v.account_id || v.account_id === v.to_account_id)) {
      toast("Escolha contas de origem e destino diferentes.", "bad");
      return false;
    }
    if (tx) return save("transactions", tx.id, base, tx.updated_at, "Lançamento atualizado.");
    if (v.repeat) {
      return action(async () => {
        const rec = await insertRow<{ id: string }>("recurrences", {
          kind: v.kind,
          description: v.description,
          amount: base.amount,
          category_id: base.category_id,
          account_id: base.account_id,
          frequency: v.frequency ?? "monthly",
          start_date: v.date,
          is_fixed: v.kind === "expense",
        });
        await rpc("generate_recurrences", {});
        // primeira ocorrência herda o status informado
        if (v.paid) {
          const { getSupabase } = await import("@/lib/supabase");
          await getSupabase().from("transactions").update({ status: "paid" }).eq("recurrence_id", rec.id).eq("date", v.date as string);
        }
      }, "Recorrência criada.");
    }
    const n = Number(v.installments ?? 1);
    if (v.kind === "expense" && n > 1) {
      const group = uuid();
      const parts = splitInstallments(base.amount, n);
      const rows = parts.map((amount, i) => ({
        ...base,
        amount,
        description: `${v.description} (${i + 1}/${n})`,
        date: addMonths(v.date as string, i),
        status: i === 0 ? base.status : "pending",
        installment_group: group,
        installment_number: i + 1,
        installment_total: n,
        is_fixed: true,
      }));
      return action(() => insertRows("transactions", rows), `${n} parcelas criadas.`);
    }
    return action(() => insertRow("transactions", base), v.kind === "income" ? "Receita registrada." : v.kind === "transfer" ? "Transferência registrada." : "Despesa registrada.");
  }

  async function remove() {
    if (!tx) return false;
    if (tx.installment_group) {
      const all = await confirm({ title: "Excluir parcelas", text: "Excluir também as demais parcelas pendentes desta compra?", confirm: "Excluir todas pendentes" });
      return action(async () => {
        if (all) {
          const { getSupabase } = await import("@/lib/supabase");
          await getSupabase().from("transactions").delete().eq("installment_group", tx.installment_group!).eq("status", "pending");
        }
        await deleteRow("transactions", tx.id);
      }, "Excluído.");
    }
    const ok = await confirm({ title: "Excluir lançamento?", text: tx.description, confirm: "Excluir", danger: true });
    if (!ok) return false;
    return action(() => deleteRow("transactions", tx.id), "Excluído.");
  }

  return (
    <EntitySheet
      open={open}
      onClose={onClose}
      title={tx ? "Editar lançamento" : k === "income" ? "Nova receita" : k === "transfer" ? "Nova transferência" : "Nova despesa"}
      fields={fields}
      initial={initial}
      onSubmit={submit}
      onDelete={tx ? remove : undefined}
    />
  );
}

// ------------------------------------------------------------------ tarefas

export function TaskSheet({ open, onClose, task, defaults }: { open: boolean; onClose: () => void; task?: Task | null; defaults?: Partial<Task> }) {
  const { data: projects = [] } = useProjects();
  const { data: goals = [] } = useGoals();
  const action = useAction();
  const confirm = useConfirm();
  const save = useSaveWithConflict();
  const fields: FieldDef[] = [
    { name: "title", label: "Tarefa", type: "text", required: true, maxLength: 200, placeholder: "O que precisa ser feito?" },
    { name: "due_date", label: "Prazo", type: "date", half: true },
    { name: "due_time", label: "Horário", type: "time", half: true },
    { name: "priority", label: "Prioridade", type: "select", required: true, options: opts(PRIORITY), half: true },
    { name: "area", label: "Categoria", type: "select", required: true, options: opts(AREA), half: true },
    { name: "recurrence", label: "Repetir", type: "select", options: opts(TASK_RECURRENCE), allowEmpty: "Não repetir", half: true },
    { name: "estimate_min", label: "Duração estimada (min)", type: "number", integer: true, min: 1, max: 1440, half: true },
    { name: "reminder_at", label: "Lembrete", type: "datetime", hint: "Avisa com o app aberto; com push ativo, também com o app fechado (resumo diário)." },
    { name: "project_id", label: "Projeto", type: "select", options: projects.map((p) => ({ value: p.id, label: p.name })), allowEmpty: "Nenhum", half: true },
    { name: "goal_id", label: "Meta", type: "select", options: goals.filter((g) => g.status === "active").map((g) => ({ value: g.id, label: g.title })), allowEmpty: "Nenhuma", half: true },
    { name: "notes", label: "Notas", type: "textarea", maxLength: 4000, rows: 3 },
  ];
  const initial: Values = task ? { ...task, priority: String(task.priority) } : { priority: "2", area: "personal", ...defaults, ...(defaults?.priority ? { priority: String(defaults.priority) } : {}) };
  async function submit(v: Values) {
    const row = { ...v, priority: Number(v.priority) };
    if (task) return save("tasks", task.id, row, task.updated_at, "Tarefa atualizada.");
    return action(() => insertRow("tasks", { ...row, parent_id: defaults?.parent_id ?? null, stage_id: defaults?.stage_id ?? null, status: defaults?.status ?? "todo" }), "Tarefa criada.");
  }
  return (
    <EntitySheet
      open={open}
      onClose={onClose}
      title={task ? "Editar tarefa" : defaults?.parent_id ? "Nova subtarefa" : "Nova tarefa"}
      fields={fields}
      initial={initial}
      onSubmit={submit}
      onDelete={
        task
          ? async () => {
              if (!(await confirm({ title: "Excluir tarefa?", text: `${task.title} (e suas subtarefas)`, confirm: "Excluir", danger: true }))) return false;
              return action(() => deleteRow("tasks", task.id), "Tarefa excluída.");
            }
          : undefined
      }
    />
  );
}

// ------------------------------------------------------------------ compromissos

export function EventSheet({ open, onClose, event, date }: { open: boolean; onClose: () => void; event?: CalendarEvent | null; date?: string }) {
  const action = useAction();
  const confirm = useConfirm();
  const save = useSaveWithConflict();
  const fields: FieldDef[] = [
    { name: "title", label: "Compromisso", type: "text", required: true, maxLength: 200 },
    { name: "date", label: "Data", type: "date", required: true, half: true },
    { name: "all_day", label: "Dia inteiro", type: "toggle" },
    { name: "start", label: "Início", type: "time", half: true, required: true, show: (v) => !v.all_day },
    { name: "end", label: "Fim", type: "time", half: true, show: (v) => !v.all_day },
    { name: "location", label: "Local", type: "text", maxLength: 200 },
    { name: "area", label: "Categoria", type: "select", required: true, options: opts(AREA), half: true },
    { name: "reminder_min", label: "Lembrar antes (min)", type: "number", integer: true, min: 0, max: 20160, half: true },
    { name: "recurrence", label: "Repetir", type: "select", options: opts(EVENT_RECURRENCE), allowEmpty: "Não repetir", half: true },
    { name: "recurrence_until", label: "Repetir até", type: "date", half: true, show: (v) => !!v.recurrence },
    { name: "notes", label: "Notas", type: "textarea", maxLength: 4000, rows: 2 },
  ];
  const initial: Values = event
    ? { ...event, date: isoDateOf(event.start_at), start: timeOf(event.start_at), end: event.end_at ? timeOf(event.end_at) : "" }
    : { date: date ?? todayISO(), area: "personal", start: "09:00", reminder_min: 30 };
  async function submit(v: Values) {
    const start = localToISO(v.date as string, v.all_day ? "00:00" : (v.start as string));
    let end: string | null = v.all_day ? null : v.end ? localToISO(v.date as string, v.end as string) : null;
    if (end && end < start) end = new Date(new Date(end).getTime() + 86400000).toISOString();
    const row = {
      title: v.title,
      start_at: start,
      end_at: end,
      all_day: !!v.all_day,
      location: v.location,
      area: v.area,
      reminder_min: v.reminder_min,
      recurrence: v.recurrence || null,
      recurrence_until: v.recurrence ? v.recurrence_until : null,
      notes: v.notes,
    };
    if (event) return save("events", event.id, row, event.updated_at, "Compromisso atualizado.");
    return action(() => insertRow("events", row), "Compromisso criado.");
  }
  return (
    <EntitySheet
      open={open}
      onClose={onClose}
      title={event ? "Editar compromisso" : "Novo compromisso"}
      fields={fields}
      initial={initial}
      onSubmit={submit}
      onDelete={
        event
          ? async () => {
              if (!(await confirm({ title: "Excluir compromisso?", text: event.title, confirm: "Excluir", danger: true }))) return false;
              return action(() => deleteRow("events", event.id), "Excluído.");
            }
          : undefined
      }
    />
  );
}

// ------------------------------------------------------------------ anotação rápida

export function NoteQuickSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const action = useAction();
  const fields: FieldDef[] = [
    { name: "title", label: "Título", type: "text", maxLength: 200 },
    { name: "content", label: "Anotação", type: "textarea", required: true, rows: 6, maxLength: 200000 },
    { name: "kind", label: "Tipo", type: "select", required: true, options: opts(NOTE_KIND), half: true },
    { name: "tags", label: "Etiquetas", type: "tags", half: true },
  ];
  return (
    <EntitySheet
      open={open}
      onClose={onClose}
      title="Nova anotação"
      fields={fields}
      initial={{ kind: "note" }}
      onSubmit={(v) => action(() => insertRow("notes", { ...v, title: v.title ?? "" }), "Anotação salva.")}
    />
  );
}

// ------------------------------------------------------------------ CRUD genérico

/** Salvar (insert/update com detecção de conflito) e excluir com confirmação. */
export function useCrud(table: string) {
  const saveConflict = useSaveWithConflict();
  const action = useAction();
  const confirm = useConfirm();
  return {
    async save(row: { id: string; updated_at?: string | null } | null | undefined, values: Values, success = "Salvo.") {
      if (row?.id) return saveConflict(table, row.id, values, row.updated_at ?? null, success);
      return (await action(() => insertRow(table, values), success)) !== false;
    },
    async remove(id: string, what = "este item", text?: string) {
      const ok = await confirm({ title: `Excluir ${what}?`, text: text ?? "Esta ação não pode ser desfeita.", confirm: "Excluir", danger: true });
      if (!ok) return false;
      return (await action(() => deleteRow(table, id), "Excluído.")) !== false;
    },
  };
}
