"use client";

import { Check, Pause, Play, Plus, Trash2 } from "lucide-react";
import { useMemo, useState } from "react";
import { EntitySheet, type FieldDef } from "@/components/entity-form";
import { TransactionSheet, useCrud } from "@/components/forms";
import { MonthPicker } from "@/components/pickers";
import { useAction } from "@/components/providers";
import { Badge, Button, Card, CardTitle, Empty, Fab, IconButton, Loading, PageHeader, Segmented, Stat } from "@/components/ui";
import { billStatus } from "@/lib/calc/finance";
import { cn } from "@/lib/cn";
import { rpc, updateRow, useRows } from "@/lib/data";
import { addMonths, daysInRange, endOfMonth, fmtDate, money, todayISO, weekday } from "@/lib/format";
import { useAccounts, useCategories } from "@/lib/hooks";
import { FREQUENCY, opts } from "@/lib/labels";
import type { Recurrence, Transaction } from "@/lib/types";
import { FinanceNav } from "../nav";

const STATUS_LABEL = { overdue: "Vencida", due_today: "Vence hoje", upcoming: "A vencer", paid: "Paga" } as const;
const STATUS_TONE = { overdue: "bad", due_today: "warn", upcoming: "neutral", paid: "good" } as const;

export default function BillsPage() {
  const today = todayISO();
  const [tab, setTab] = useState<"bills" | "calendar" | "recurring">("bills");
  const [month, setMonth] = useState(today.slice(0, 7));
  const [edit, setEdit] = useState<Transaction | null | undefined>(undefined);
  const [rec, setRec] = useState<Recurrence | null | undefined>(undefined);
  const action = useAction();
  const recCrud = useCrud("recurrences");
  const { data: categories = [] } = useCategories();
  const { data: accounts = [] } = useAccounts();
  const from = `${month}-01`;
  const to = endOfMonth(from);
  const { data: monthTx = [], isLoading } = useRows<Transaction>("transactions", { filters: [["date", "gte", from], ["date", "lte", to], ["kind", "neq", "transfer"]], order: [["date"]] });
  const { data: overdue = [] } = useRows<Transaction>("transactions", { filters: [["status", "eq", "pending"], ["date", "lt", from], ["kind", "neq", "transfer"]], order: [["date"]] });
  const { data: recs = [] } = useRows<Recurrence>("recurrences", { order: [["description"]] });

  const bills = useMemo(() => [...overdue, ...monthTx.filter((t) => t.status === "pending" || t.recurrence_id || t.is_fixed || t.installment_total)], [overdue, monthTx]);
  const pendingOut = bills.filter((t) => t.status === "pending" && t.kind === "expense").reduce((s, t) => s + Number(t.amount), 0);
  const pendingIn = bills.filter((t) => t.status === "pending" && t.kind === "income").reduce((s, t) => s + Number(t.amount), 0);
  const lateCount = bills.filter((t) => billStatus(t, today) === "overdue").length;

  async function markPaid(t: Transaction) {
    await action(() => updateRow("transactions", t.id, { status: "paid", paid_at: new Date().toISOString() }), t.kind === "income" ? "Marcado como recebido." : "Conta paga.");
  }

  const recFields: FieldDef[] = [
    { name: "kind", label: "Tipo", type: "select", options: [{ value: "expense", label: "Despesa" }, { value: "income", label: "Receita" }], required: true, half: true },
    { name: "frequency", label: "Frequência", type: "select", options: opts(FREQUENCY), required: true, half: true },
    { name: "description", label: "Descrição", type: "text", required: true, maxLength: 120 },
    { name: "amount", label: "Valor", type: "money", required: true, min: 0.01, half: true },
    { name: "interval_count", label: "A cada", type: "number", integer: true, min: 1, max: 24, half: true, hint: "Ex.: 1 = todo mês; 2 = a cada 2 meses" },
    { name: "category_id", label: "Categoria", type: "select", options: categories.filter((c) => !c.archived).map((c) => ({ value: c.id, label: c.name })), allowEmpty: "Sem categoria", half: true },
    { name: "account_id", label: "Conta", type: "select", options: accounts.filter((a) => !a.archived).map((a) => ({ value: a.id, label: a.name })), allowEmpty: "Sem conta", half: true },
    { name: "start_date", label: "Primeiro vencimento", type: "date", required: true, half: true },
    { name: "end_date", label: "Termina em (opcional)", type: "date", half: true },
    { name: "is_fixed", label: "Despesa/receita fixa", type: "toggle" },
  ];

  return (
    <div>
      <PageHeader title="Contas e recorrências" />
      <FinanceNav />
      <Segmented value={tab} onChange={setTab} options={[{ value: "bills", label: "Contas" }, { value: "calendar", label: "Calendário" }, { value: "recurring", label: "Recorrentes" }]} />
      <div className="mt-3 space-y-3">
        {tab !== "recurring" && <MonthPicker month={month} onChange={setMonth} />}
        {tab === "bills" && (
          <>
            <Card className="grid grid-cols-3 gap-3">
              <Stat label="A pagar" value={money(pendingOut)} />
              <Stat label="A receber" value={money(pendingIn)} />
              <Stat label="Vencidas" value={String(lateCount)} tone={lateCount ? "bad" : undefined} />
            </Card>
            {isLoading ? <Loading /> : !bills.length ? (
              <Empty title="Nenhuma conta neste mês" text="Cadastre despesas pendentes ou recorrentes (aluguel, internet, assinaturas) para acompanhar vencimentos." />
            ) : (
              <Card className="divide-y divide-border p-0">
                {bills.map((t) => {
                  const st = billStatus(t, today);
                  return (
                    <div key={t.id} className="flex items-center gap-3 px-4 py-3" data-testid="bill-row">
                      <button className="min-w-0 flex-1 text-left" onClick={() => setEdit(t)}>
                        <span className="block truncate text-sm">{t.description}</span>
                        <span className="flex flex-wrap items-center gap-1.5 text-xs text-muted">
                          {fmtDate(t.date)} · {categories.find((c) => c.id === t.category_id)?.name ?? (t.kind === "income" ? "Receita" : "Despesa")}
                          <Badge tone={STATUS_TONE[st]}>{t.kind === "income" && st === "paid" ? "Recebida" : STATUS_LABEL[st]}</Badge>
                          {t.installment_total ? <span>{t.installment_number}/{t.installment_total}</span> : null}
                        </span>
                      </button>
                      <span className={cn("text-sm tabular", t.kind === "income" && "text-good")}>{money(t.amount)}</span>
                      {t.status === "pending" && (
                        <IconButton label={t.kind === "income" ? "Marcar como recebida" : "Marcar como paga"} onClick={() => markPaid(t)}>
                          <Check className="size-4" />
                        </IconButton>
                      )}
                    </div>
                  );
                })}
              </Card>
            )}
          </>
        )}
        {tab === "calendar" && <BillCalendar month={month} txs={monthTx} today={today} onPick={setEdit} />}
        {tab === "recurring" && (
          <>
            <p className="text-sm text-muted">Recorrências geram lançamentos pendentes automaticamente para os próximos meses (ao abrir o app). Pausar não apaga lançamentos já gerados.</p>
            {!recs.length ? <Empty title="Nenhuma recorrência" text="Salário, aluguel, assinaturas e contas fixas ficam aqui." /> : (
              <Card className="divide-y divide-border p-0">
                {recs.map((r) => (
                  <div key={r.id} className="flex items-center gap-3 px-4 py-3">
                    <button className="min-w-0 flex-1 text-left" onClick={() => setRec(r)}>
                      <span className={cn("block truncate text-sm", !r.active && "text-muted line-through")}>{r.description}</span>
                      <span className="text-xs text-muted">{FREQUENCY[r.frequency]}{r.interval_count > 1 ? ` (a cada ${r.interval_count})` : ""} · desde {fmtDate(r.start_date)}{r.end_date ? ` até ${fmtDate(r.end_date)}` : ""}</span>
                    </button>
                    <span className={cn("text-sm tabular", r.kind === "income" && "text-good")}>{money(r.amount)}</span>
                    <IconButton label={r.active ? "Pausar" : "Retomar"} onClick={() => action(() => updateRow("recurrences", r.id, { active: !r.active }))}>
                      {r.active ? <Pause className="size-4" /> : <Play className="size-4" />}
                    </IconButton>
                  </div>
                ))}
              </Card>
            )}
            <Button variant="outline" icon={<Plus className="size-4" />} onClick={() => setRec(null)}>Nova recorrência</Button>
          </>
        )}
      </div>
      {tab !== "recurring" && <Fab label="Conta" icon={<Plus className="size-5" />} onClick={() => setEdit(null)} />}
      {edit !== undefined && <TransactionSheet open key={edit?.id ?? "new"} tx={edit} defaults={edit ? undefined : { status: "pending", is_fixed: true }} onClose={() => setEdit(undefined)} />}
      <EntitySheet
        open={rec !== undefined}
        onClose={() => setRec(undefined)}
        title={rec ? "Editar recorrência" : "Nova recorrência"}
        fields={recFields}
        initial={rec ?? { kind: "expense", frequency: "monthly", interval_count: 1, start_date: today, is_fixed: true }}
        onSubmit={async (v) => {
          const ok = await recCrud.save(rec, { ...v, generated_until: rec && rec.start_date === v.start_date ? rec.generated_until : null });
          if (ok) await action(() => rpc("generate_recurrences", { p_until: addMonths(today, 3) }));
          return ok;
        }}
        onDelete={rec ? () => recCrud.remove(rec.id, "a recorrência", "Lançamentos já gerados continuam no histórico.") : undefined}
        extra={rec ? <p className="text-xs text-muted"><Trash2 className="mr-1 inline size-3" />Alterar valor afeta só os próximos lançamentos gerados.</p> : null}
      />
    </div>
  );
}

function BillCalendar({ month, txs, today, onPick }: { month: string; txs: Transaction[]; today: string; onPick: (t: Transaction) => void }) {
  const from = `${month}-01`;
  const days = daysInRange(from, endOfMonth(from));
  const lead = weekday(from);
  const [sel, setSel] = useState<string | null>(null);
  const byDay = (d: string) => txs.filter((t) => t.date === d);
  return (
    <Card>
      <div className="grid grid-cols-7 gap-1 text-center text-[11px] text-muted">
        {["D", "S", "T", "Q", "Q", "S", "S"].map((d, i) => <span key={i}>{d}</span>)}
      </div>
      <div className="mt-1 grid grid-cols-7 gap-1">
        {Array.from({ length: lead }, (_, i) => <span key={`e${i}`} />)}
        {days.map((d) => {
          const items = byDay(d);
          const out = items.filter((t) => t.kind === "expense");
          const late = items.some((t) => billStatus(t, today) === "overdue");
          return (
            <button key={d} onClick={() => setSel(d)} className={cn("flex aspect-square flex-col items-center justify-center rounded-lg text-xs", d === today && "ring-1 ring-accent", sel === d ? "bg-fg text-bg" : "bg-subtle")} aria-label={`${fmtDate(d)}: ${items.length} lançamento(s)`}>
              <span>{Number(d.slice(8))}</span>
              {items.length > 0 && <span className={cn("mt-0.5 size-1.5 rounded-full", late ? "bg-bad" : out.length ? "bg-warn" : "bg-good")} />}
            </button>
          );
        })}
      </div>
      <p className="mt-2 flex gap-3 text-[11px] text-muted">
        <span><span className="mr-1 inline-block size-1.5 rounded-full bg-bad" />vencida</span>
        <span><span className="mr-1 inline-block size-1.5 rounded-full bg-warn" />despesa</span>
        <span><span className="mr-1 inline-block size-1.5 rounded-full bg-good" />só receita</span>
      </p>
      {sel && (
        <div className="mt-3 border-t border-border pt-3">
          <CardTitle>{fmtDate(sel)}</CardTitle>
          {!byDay(sel).length ? <p className="text-sm text-muted">Nada neste dia.</p> : byDay(sel).map((t) => (
            <button key={t.id} onClick={() => onPick(t)} className="flex w-full justify-between py-1.5 text-sm">
              <span className="truncate">{t.description} {t.status === "pending" && <Badge tone="warn">pendente</Badge>}</span>
              <span className={cn("tabular", t.kind === "income" && "text-good")}>{money(t.amount)}</span>
            </button>
          ))}
        </div>
      )}
    </Card>
  );
}
