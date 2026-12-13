"use client";

import { Plus, Repeat, Search } from "lucide-react";
import { useSearchParams } from "next/navigation";
import { Suspense, useMemo, useState } from "react";
import { TransactionSheet } from "@/components/forms";
import { MonthPicker } from "@/components/pickers";
import { Badge, Card, Empty, Fab, Input, Loading, PageHeader, Segmented, Select } from "@/components/ui";
import { cn } from "@/lib/cn";
import { endOfMonth, fmtLongDate, money, todayISO } from "@/lib/format";
import { useAccounts, useCategories } from "@/lib/hooks";
import { useRows } from "@/lib/data";
import type { Transaction } from "@/lib/types";
import { FinanceNav } from "../nav";

function Content() {
  const params = useSearchParams();
  const [month, setMonth] = useState(todayISO().slice(0, 7));
  const [kind, setKind] = useState<"all" | "income" | "expense" | "transfer">("all");
  const [cat, setCat] = useState("");
  const [q, setQ] = useState("");
  const [edit, setEdit] = useState<{ tx?: Transaction | null } | null>(params.get("id") ? { tx: null } : null);
  const { data: categories = [] } = useCategories();
  const { data: accounts = [] } = useAccounts();
  const { data = [], isLoading } = useRows<Transaction>("transactions", { filters: [["date", "gte", `${month}-01`], ["date", "lte", endOfMonth(`${month}-01`)]], order: [["date", false], ["created_at", false]] });
  const linked = useRows<Transaction>("transactions", { filters: [["id", "eq", params.get("id")]] }, { enabled: !!params.get("id") });
  const tx = edit?.tx ?? (edit && linked.data?.[0]) ?? null;
  const list = useMemo(
    () => data.filter((t) => (kind === "all" || t.kind === kind) && (!cat || t.category_id === cat) && (!q || t.description.toLowerCase().includes(q.toLowerCase()))),
    [data, kind, cat, q],
  );
  const groups = useMemo(() => {
    const m = new Map<string, Transaction[]>();
    for (const t of list) m.set(t.date, [...(m.get(t.date) ?? []), t]);
    return [...m.entries()];
  }, [list]);
  const total = list.reduce((s, t) => s + (t.kind === "income" ? 1 : t.kind === "expense" ? -1 : 0) * Number(t.amount), 0);
  return (
    <div>
      <PageHeader title="Lançamentos" />
      <FinanceNav />
      <div className="space-y-2">
        <MonthPicker month={month} onChange={setMonth} />
        <Segmented value={kind} onChange={setKind} options={[{ value: "all", label: "Todos" }, { value: "expense", label: "Despesas" }, { value: "income", label: "Receitas" }, { value: "transfer", label: "Transf." }]} />
        <div className="grid grid-cols-2 gap-2">
          <div className="relative"><Search className="absolute left-3 top-3.5 size-4 text-muted" /><Input className="pl-9" placeholder="Buscar" value={q} onChange={(e) => setQ(e.target.value)} /></div>
          <Select value={cat} onChange={(e) => setCat(e.target.value)} aria-label="Categoria"><option value="">Todas as categorias</option>{categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</Select>
        </div>
        <p className="text-right text-sm text-muted">Saldo do filtro: <span className={cn("tabular font-medium", total < 0 ? "text-bad" : "text-fg")}>{money(total)}</span></p>
      </div>
      {isLoading ? <Loading /> : !list.length ? <Empty title="Nenhum lançamento" text="Toque em + para registrar receitas e despesas." /> : (
        <div className="mt-2 space-y-4">
          {groups.map(([date, items]) => (
            <section key={date}>
              <h2 className="mb-1 text-xs font-medium uppercase tracking-wide text-muted">{fmtLongDate(date)}</h2>
              <Card className="divide-y divide-border p-0">
                {items.map((t) => {
                  const c = categories.find((x) => x.id === t.category_id);
                  return (
                    <button key={t.id} onClick={() => setEdit({ tx: t })} className="flex w-full items-center gap-3 px-4 py-3 text-left" data-testid="tx-row">
                      <span className="size-2.5 shrink-0 rounded-full" style={{ background: t.kind === "transfer" ? "var(--muted)" : c?.color ?? "var(--muted)" }} />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm">{t.description}</span>
                        <span className="flex flex-wrap items-center gap-1 text-xs text-muted">
                          {t.kind === "transfer" ? `${accounts.find((a) => a.id === t.account_id)?.name ?? "?"} → ${accounts.find((a) => a.id === t.to_account_id)?.name ?? "?"}` : c?.name ?? "Sem categoria"}
                          {t.status === "pending" && <Badge tone="warn">{t.kind === "income" ? "a receber" : "a pagar"}</Badge>}
                          {t.recurrence_id && <Repeat className="size-3" />}
                          {(t as Transaction & { _pending?: boolean })._pending && <Badge>offline</Badge>}
                        </span>
                      </span>
                      <span className={cn("shrink-0 text-sm font-medium tabular", t.kind === "income" ? "text-good" : t.kind === "expense" ? "text-fg" : "text-muted")}>
                        {t.kind === "income" ? "+" : t.kind === "expense" ? "−" : ""}{money(t.amount)}
                      </span>
                    </button>
                  );
                })}
              </Card>
            </section>
          ))}
        </div>
      )}
      <Fab label="Lançamento" icon={<Plus className="size-5" />} onClick={() => setEdit({ tx: null })} />
      {edit && (edit.tx !== undefined) && <TransactionSheet key={tx?.id ?? "new"} open tx={tx} onClose={() => setEdit(null)} />}
    </div>
  );
}

export default function TransactionsPage() {
  return <Suspense fallback={<Loading />}><Content /></Suspense>;
}
