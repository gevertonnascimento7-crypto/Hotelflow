"use client";

import Link from "next/link";
import { useState } from "react";
import { EntitySheet, type FieldDef } from "@/components/entity-form";
import { useAction, useAuth, useToast } from "@/components/providers";
import { Badge, Button, Card, CardTitle, Loading, Notice, PageHeader, Progress, Stat } from "@/components/ui";
import { emergencyFundValue, financePlan } from "@/lib/assistant/engine";
import { expensesByCategory, monthlyAverages, reducibleExpenses } from "@/lib/calc/finance";
import { cn } from "@/lib/cn";
import { updateRow } from "@/lib/data";
import { money, pct } from "@/lib/format";
import { useLifeData } from "@/lib/life-data";
import type { Category } from "@/lib/types";
import { FinanceNav } from "../nav";

export default function PlanningPage() {
  const d = useLifeData();
  const { settings, updateSettings } = useAuth();
  const action = useAction();
  const toast = useToast();
  const [editPlan, setEditPlan] = useState(false);
  const [budgetCat, setBudgetCat] = useState<Category | null>(null);
  if (d.loading) return <><PageHeader title="Planejamento" /><Loading /></>;
  const month = d.today.slice(0, 7);
  const fin = settings.finance ?? {};
  const plan = financePlan(d, settings);
  const cats = expensesByCategory(d.tx, d.categories, month);
  const reducible = reducibleExpenses(cats);
  const avg = monthlyAverages(d.tx, month);
  const ess = fin.essentials_pct ?? 50;
  const wants = fin.wants_pct ?? 30;
  const sav = fin.savings_pct ?? 20;
  const budgeted = d.categories.filter((c) => c.kind === "expense" && !c.archived);

  const planFields: FieldDef[] = [
    { name: "essentials_pct", label: "Essenciais (% da renda)", type: "number", min: 0, max: 100, required: true, half: true },
    { name: "wants_pct", label: "Livres (% da renda)", type: "number", min: 0, max: 100, required: true, half: true },
    { name: "savings_pct", label: "Poupar/investir (% da renda)", type: "number", min: 0, max: 100, required: true, half: true },
    { name: "emergency_months", label: "Reserva (meses de despesas)", type: "number", min: 1, max: 24, integer: true, required: true, half: true },
    { name: "expected_return_yearly", label: "Rendimento anual esperado (%)", type: "number", min: 0, max: 50, step: 0.1, half: true, hint: "Usado como padrão nos simuladores. Informe você mesmo; o app não busca taxas." },
    { name: "inflation_yearly", label: "Inflação anual estimada (%)", type: "number", min: 0, max: 50, step: 0.1, half: true },
  ];

  return (
    <div>
      <PageHeader title="Planejamento" />
      <FinanceNav />
      <div className="space-y-3">
        <Card>
          <CardTitle action={<Button size="sm" variant="ghost" onClick={() => setEditPlan(true)}>Ajustar</Button>}>
            Seu plano: {ess}/{wants}/{sav}
          </CardTitle>
          <p className="mb-3 text-sm text-muted">
            Base: {plan.basis === "month" ? "receitas deste mês" : avg ? `média de receitas dos últimos ${avg.months} meses` : "sem receitas registradas"} ({money(plan.income)}). Os percentuais são só uma referência ajustável.
          </p>
          <Bar label="Essenciais" spent={plan.essentialSpent} limit={(plan.income * ess) / 100} />
          <Bar label="Livres" spent={plan.nonEssentialSpent} limit={(plan.income * wants) / 100} />
          <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
            <Stat label="Meta de poupança" value={money(plan.savingsTarget)} />
            <Stat label="Livre para gastar" value={money(Math.max(0, plan.free))} hint={`${plan.daysLeft} dia(s) restantes`} tone={plan.free < 0 ? "bad" : undefined} />
            <Stat label="Por dia" value={money(plan.dailyAllowance)} />
            <Stat label="Capacidade de investir" value={money(plan.investmentCapacity)} />
          </div>
        </Card>
        {plan.messages.length > 0 && (
          <Card>
            <CardTitle>Recomendações</CardTitle>
            <ul className="space-y-2 text-sm">
              {plan.messages.map((m) => <li key={m.text} className={cn(m.level === "warn" && "text-warn", m.level === "good" && "text-good")}>• {m.text}</li>)}
            </ul>
            <p className="mt-3 text-xs text-muted">Sugestões educativas geradas por regras locais a partir dos seus registros. Não são recomendação de investimento.</p>
          </Card>
        )}
        <Card>
          <CardTitle>Reserva de emergência</CardTitle>
          <div className="flex items-end justify-between text-sm">
            <span>{money(emergencyFundValue(d))} <span className="text-muted">de {money(plan.emergencyTarget)}</span></span>
            <span className="tabular">{pct(plan.emergencyProgress, 0)}</span>
          </div>
          <Progress className="mt-2" value={plan.emergencyProgress} tone={plan.emergencyProgress >= 100 ? "good" : "accent"} />
          <p className="mt-2 text-xs text-muted">Soma de contas poupança e ativos de renda fixa/poupança cadastrados em Patrimônio. Meta = {fin.emergency_months ?? 6} × despesas essenciais mensais.</p>
        </Card>
        {reducible.length > 0 && (
          <Card>
            <CardTitle>Onde dá para reduzir</CardTitle>
            {reducible.map((c) => (
              <div key={c.name} className="flex justify-between py-1 text-sm"><span>{c.name}</span><span className="tabular">{money(c.total)} <span className="text-muted">({c.share.toFixed(0)}%)</span></span></div>
            ))}
            <p className="mt-2 text-xs text-muted">Categorias não essenciais com maior peso neste mês.</p>
          </Card>
        )}
        <Card>
          <CardTitle>Orçamento por categoria</CardTitle>
          <div className="space-y-3">
            {budgeted.map((c) => {
              const spent = cats.find((x) => x.category_id === c.id)?.total ?? 0;
              const b = c.monthly_budget != null ? Number(c.monthly_budget) : null;
              return (
                <button key={c.id} className="block w-full text-left" onClick={() => setBudgetCat(c)}>
                  <div className="flex justify-between text-sm">
                    <span>{c.name} {c.essential && <Badge>essencial</Badge>}</span>
                    <span className="tabular">{money(spent)}{b != null ? <span className="text-muted"> / {money(b)}</span> : <span className="text-xs text-muted"> · definir</span>}</span>
                  </div>
                  {b != null && <Progress className="mt-1" value={b > 0 ? (spent / b) * 100 : 100} tone={spent > b ? "bad" : spent > b * 0.85 ? "warn" : "accent"} />}
                </button>
              );
            })}
          </div>
          <Link href="/financas/categorias" className="mt-3 block text-xs text-muted underline">Gerenciar categorias</Link>
        </Card>
        <Notice>Este planejamento usa apenas os dados que você registrou. Valores futuros são estimativas, não garantias.</Notice>
      </div>
      <EntitySheet
        open={editPlan}
        onClose={() => setEditPlan(false)}
        title="Ajustar plano"
        fields={planFields}
        initial={{ essentials_pct: ess, wants_pct: wants, savings_pct: sav, emergency_months: fin.emergency_months ?? 6, expected_return_yearly: fin.expected_return_yearly ?? null, inflation_yearly: fin.inflation_yearly ?? null }}
        extra={<p className="text-xs text-muted">Dica: a soma dos três percentuais costuma ser 100%.</p>}
        onSubmit={async (v) => {
          const total = Number(v.essentials_pct) + Number(v.wants_pct) + Number(v.savings_pct);
          if (total > 100) {
            toast("A soma dos percentuais passa de 100%.", "bad");
            return false;
          }
          return action(() => updateSettings({ finance: { ...fin, ...(v as Record<string, number>) } }), "Plano atualizado.");
        }}
      />
      <EntitySheet
        open={!!budgetCat}
        onClose={() => setBudgetCat(null)}
        title={`Orçamento: ${budgetCat?.name ?? ""}`}
        fields={[{ name: "monthly_budget", label: "Limite mensal (vazio = sem limite)", type: "money", min: 0 }]}
        initial={{ monthly_budget: budgetCat?.monthly_budget ?? null }}
        onSubmit={(v) => action(() => updateRow("categories", budgetCat!.id, { monthly_budget: v.monthly_budget ?? null }), "Orçamento salvo.")}
      />
    </div>
  );
}

function Bar({ label, spent, limit }: { label: string; spent: number; limit: number }) {
  const p = limit > 0 ? (spent / limit) * 100 : 0;
  return (
    <div className="mb-2">
      <div className="flex justify-between text-sm"><span>{label}</span><span className="tabular">{money(spent)} <span className="text-muted">/ {money(limit)}</span></span></div>
      <Progress className="mt-1" value={p} tone={p > 100 ? "bad" : p > 85 ? "warn" : "accent"} />
    </div>
  );
}
