"use client";

import { Plus } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { BarChart, HBarList } from "@/components/charts";
import { TransactionSheet } from "@/components/forms";
import { MonthPicker } from "@/components/pickers";
import { useAuth } from "@/components/providers";
import { Badge, Button, Card, CardTitle, Loading, PageHeader, Stat } from "@/components/ui";
import { financePlan } from "@/lib/assistant/engine";
import { expensesByCategory, forecast, monthSummary } from "@/lib/calc/finance";
import { cn } from "@/lib/cn";
import { addMonths, fmtMonthShort, money, pct } from "@/lib/format";
import { useLifeData } from "@/lib/life-data";
import { FinanceNav } from "./nav";

export default function FinancePage() {
  const d = useLifeData();
  const { settings } = useAuth();
  const [month, setMonth] = useState(d.today.slice(0, 7));
  const [sheet, setSheet] = useState<"expense" | "income" | null>(null);
  if (d.loading) return <><PageHeader title="Finanças" /><Loading /></>;
  const s = monthSummary(d.tx, month);
  const cats = expensesByCategory(d.tx, d.categories, month);
  const months = Array.from({ length: 6 }, (_, i) => addMonths(`${month}-01`, i - 5).slice(0, 7));
  const hist = months.map((m) => monthSummary(d.tx, m));
  const fc = forecast(d.tx, addMonths(`${d.today.slice(0, 7)}-01`, 1).slice(0, 7), 6);
  const balance = d.balances.filter((b) => d.accounts.find((a) => a.id === b.account_id)?.include_in_balance).reduce((a, b) => a + Number(b.balance), 0);
  const plan = financePlan(d, settings);
  return (
    <div>
      <PageHeader title="Finanças" actions={<>
        <Button size="sm" variant="outline" onClick={() => setSheet("income")}>Receita</Button>
        <Button size="sm" icon={<Plus className="size-4" />} onClick={() => setSheet("expense")}>Despesa</Button>
      </>} />
      <FinanceNav />
      <div className="grid gap-3">
        <Card>
          <p className="text-xs text-muted">Saldo atual (contas incluídas no saldo)</p>
          <p className={cn("text-3xl font-semibold tabular tracking-tight", balance < 0 && "text-bad")}>{money(balance)}</p>
          <div className="mt-2 flex flex-wrap gap-2 text-xs text-muted">
            {d.balances.map((b) => <span key={b.account_id}>{b.name}: <span className="tabular text-fg">{money(b.balance)}</span></span>)}
          </div>
        </Card>
        <MonthPicker month={month} onChange={setMonth} />
        <Card>
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
            <Stat label="Receitas" value={money(s.income)} hint={s.pendingIncome ? `${money(s.pendingIncome)} a receber` : undefined} />
            <Stat label="Despesas" value={money(s.expense)} hint={s.pendingExpense ? `${money(s.pendingExpense)} a pagar` : undefined} />
            <Stat label="Sobra do mês" value={money(s.result)} tone={s.result < 0 ? "bad" : s.result > 0 ? "good" : undefined} />
            <Stat label="Taxa de poupança" value={pct(s.savingsRate, 1)} hint={`fixas ${money(s.fixedExpense, { compact: true })} · variáveis ${money(s.variableExpense, { compact: true })}`} />
          </div>
        </Card>
        {month === d.today.slice(0, 7) && plan.income > 0 && (
          <Card>
            <CardTitle action={<Link href="/financas/planejamento" className="text-xs text-muted">Detalhes</Link>}>Planejamento do mês <Badge>estimativa</Badge></CardTitle>
            <div className="grid grid-cols-3 gap-3">
              <Stat label="Pode gastar (livre)" value={money(Math.max(0, plan.free))} hint={`≈ ${money(plan.dailyAllowance)}/dia`} />
              <Stat label="Pode economizar" value={money(plan.suggestedSavings)} />
              <Stat label="Capacidade de investir" value={money(plan.investmentCapacity)} />
            </div>
            {plan.messages.slice(0, 3).map((m) => <p key={m.text} className={cn("mt-2 text-sm", m.level === "warn" ? "text-warn" : "text-muted")}>{m.text}</p>)}
          </Card>
        )}
        <Card>
          <CardTitle>Receitas × despesas (6 meses)</CardTitle>
          <BarChart labels={months.map(fmtMonthShort)} series={[{ name: "Receitas", values: hist.map((h) => h.income) }, { name: "Despesas", values: hist.map((h) => h.expense) }]} format={(v) => money(v, { compact: true })} />
        </Card>
        <Card>
          <CardTitle>Despesas por categoria</CardTitle>
          <HBarList items={cats.map((c) => ({ label: c.name, value: c.total, sub: `${c.share.toFixed(0)}%`, over: c.budget != null && c.total > c.budget }))} format={(v) => money(v)} />
          <p className="mt-2 text-xs text-muted">Barras vermelhas: categoria acima do orçamento definido.</p>
        </Card>
        <Card>
          <CardTitle>Previsão dos próximos meses</CardTitle>
          <p className="mb-2 text-xs text-muted">Somente lançamentos já cadastrados (recorrências geradas e parcelas). Não é projeção de gastos variáveis.</p>
          <BarChart labels={fc.map((f) => fmtMonthShort(f.month))} series={[{ name: "Receitas previstas", values: fc.map((f) => f.income) }, { name: "Despesas previstas", values: fc.map((f) => f.expense) }]} format={(v) => money(v, { compact: true })} />
        </Card>
      </div>
      {sheet && <TransactionSheet open kind={sheet} onClose={() => setSheet(null)} />}
    </div>
  );
}
