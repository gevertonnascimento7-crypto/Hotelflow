"use client";

import { useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";
import { LineChart } from "@/components/charts";
import { useAuth } from "@/components/providers";
import { Badge, Card, CardTitle, Field, Input, Loading, Notice, PageHeader, Segmented, Stat } from "@/components/ui";
import { cashVsInstallments, compound, debtPayoff, emergencyFund, financialIndependence, passiveIncome, realValue, requiredMonthly, scenarios } from "@/lib/calc/simulators";
import { money, parseNumber, pct } from "@/lib/format";
import { useLifeData } from "@/lib/life-data";
import { FinanceNav } from "../nav";

type Tab = "compound" | "goal" | "emergency" | "fi" | "passive" | "debts" | "installments";
const TABS: { value: Tab; label: string }[] = [
  { value: "compound", label: "Juros compostos" },
  { value: "goal", label: "Objetivo" },
  { value: "emergency", label: "Reserva" },
  { value: "fi", label: "Independência" },
  { value: "passive", label: "Renda passiva" },
  { value: "debts", label: "Dívidas" },
  { value: "installments", label: "À vista × parcelado" },
];

/** Campo numérico em formato brasileiro. */
function useNum(initial: number | null) {
  const [raw, setRaw] = useState(initial == null ? "" : String(initial).replace(".", ","));
  return { raw, setRaw, value: parseNumber(raw) ?? 0 };
}
function Num({ label, n, suffix, hint }: { label: string; n: ReturnType<typeof useNum>; suffix?: string; hint?: string }) {
  return (
    <Field label={label} hint={hint}>
      <div className="relative">
        <Input inputMode="decimal" value={n.raw} onChange={(e) => n.setRaw(e.target.value)} className={suffix ? "pr-14" : undefined} />
        {suffix && <span className="pointer-events-none absolute right-3 top-3 text-sm text-muted">{suffix}</span>}
      </div>
    </Field>
  );
}
function ym(m: number) {
  const y = Math.floor(m / 12);
  const r = m % 12;
  return [y ? `${y} ano${y > 1 ? "s" : ""}` : "", r ? `${r} ${r > 1 ? "meses" : "mês"}` : ""].filter(Boolean).join(" e ");
}
const span = (m: number | null) => (m == null ? "mais de 100 anos" : m === 0 ? "já atingido" : ym(m));

function Disclaimer() {
  return <Notice>Projeção matemática com taxas que você define — não é promessa nem garantia de rendimento. Rentabilidade passada não garante rentabilidade futura; impostos e taxas não estão incluídos.</Notice>;
}

function Content() {
  const params = useSearchParams();
  const [tab, setTab] = useState<Tab>((params.get("tab") as Tab) || "compound");
  const { settings } = useAuth();
  const d = useLifeData();
  const fin = settings.finance ?? {};
  const rateDefault = fin.expected_return_yearly ?? null;
  return (
    <div>
      <PageHeader title="Simuladores" />
      <FinanceNav />
      <div className="no-scrollbar -mx-4 mb-3 overflow-x-auto px-4">
        <Segmented className="w-max" size="sm" value={tab} onChange={setTab} options={TABS} />
      </div>
      {rateDefault == null && tab !== "installments" && tab !== "debts" && (
        <div className="mb-3"><Notice>Informe uma taxa anual hipotética. O LifeOS não busca taxas de mercado; consulte valores atuais em fontes oficiais (ex.: Banco Central, Tesouro Direto). Você pode salvar um padrão em Planejamento → Ajustar.</Notice></div>
      )}
      {tab === "compound" && <CompoundSim rate={rateDefault} inflation={fin.inflation_yearly ?? null} />}
      {tab === "goal" && <GoalSim rate={rateDefault} />}
      {tab === "emergency" && <EmergencySim rate={rateDefault} months={fin.emergency_months ?? 6} />}
      {tab === "fi" && <FiSim />}
      {tab === "passive" && <PassiveSim rate={rateDefault} />}
      {tab === "debts" && (d.loading ? <Loading /> : <DebtSim debts={d.debts.filter((x) => x.status !== "paid").map((x) => ({ name: x.name, balance: Number(x.balance), monthly_rate: Number(x.monthly_rate), min_payment: Number(x.min_payment ?? 0) }))} />)}
      {tab === "installments" && <InstallmentSim rate={rateDefault} />}
    </div>
  );
}

function ScenarioTable({ rows }: { rows: { label: string; rate: number; value: string; extra?: string }[] }) {
  return (
    <div className="grid grid-cols-3 gap-2">
      {rows.map((r) => (
        <div key={r.label} className="rounded-xl bg-subtle p-3">
          <p className="text-xs text-muted">{r.label} · {pct(r.rate, 1)} a.a.</p>
          <p className="text-base font-semibold tabular">{r.value}</p>
          {r.extra && <p className="text-xs text-muted">{r.extra}</p>}
        </div>
      ))}
    </div>
  );
}

function CompoundSim({ rate, inflation }: { rate: number | null; inflation: number | null }) {
  const initial = useNum(1000);
  const monthly = useNum(200);
  const r = useNum(rate);
  const years = useNum(10);
  const inf = useNum(inflation);
  const n = Math.min(1200, Math.round(years.value * 12));
  const sc = scenarios(r.value);
  const runs = sc.map((s) => ({ s, pts: compound(initial.value, monthly.value, s.yearlyPct, n) }));
  const mod = runs[1].pts[runs[1].pts.length - 1];
  const step = Math.max(1, Math.ceil(n / 24));
  const idx = runs[1].pts.map((_, i) => i).filter((i) => i % step === 0 || i === n);
  return (
    <div className="space-y-3">
      <Card className="grid grid-cols-2 gap-3">
        <Num label="Valor inicial" n={initial} suffix="R$" />
        <Num label="Aporte mensal" n={monthly} suffix="R$" />
        <Num label="Taxa anual (hipótese)" n={r} suffix="% a.a." />
        <Num label="Prazo" n={years} suffix="anos" />
        <Num label="Inflação anual (opcional)" n={inf} suffix="% a.a." hint="Para ver o valor em poder de compra de hoje." />
      </Card>
      <Card>
        <CardTitle>Resultado (cenário moderado)</CardTitle>
        <div className="grid grid-cols-3 gap-3">
          <Stat label="Total investido" value={money(mod.invested)} />
          <Stat label="Juros" value={money(mod.interest)} />
          <Stat label="Saldo final" value={money(mod.balance)} />
        </div>
        {inf.value > 0 && <p className="mt-2 text-sm text-muted">Em valores de hoje (descontando {pct(inf.value, 1)} a.a. de inflação): <span className="text-fg tabular">{money(realValue(mod.balance, n, inf.value))}</span></p>}
      </Card>
      <Card>
        <CardTitle>Cenários (taxa ±3 p.p.)</CardTitle>
        <ScenarioTable rows={runs.map(({ s, pts }) => ({ label: s.label, rate: s.yearlyPct, value: money(pts[pts.length - 1].balance, { compact: true }) }))} />
        <div className="mt-3">
          <LineChart
            labels={idx.map((i) => (i % 12 === 0 ? `${i / 12}a` : `${i}m`))}
            series={[{ name: "Investido", values: idx.map((i) => runs[1].pts[i].invested) }, ...runs.map(({ s, pts }) => ({ name: s.label, values: idx.map((i) => pts[i].balance) }))]}
            format={(v) => money(v, { compact: true })}
          />
        </div>
      </Card>
      <Disclaimer />
    </div>
  );
}

function GoalSim({ rate }: { rate: number | null }) {
  const target = useNum(50000);
  const initial = useNum(0);
  const r = useNum(rate);
  const years = useNum(5);
  const n = Math.round(years.value * 12);
  return (
    <div className="space-y-3">
      <Card className="grid grid-cols-2 gap-3">
        <Num label="Quanto quer juntar" n={target} suffix="R$" />
        <Num label="Já tem" n={initial} suffix="R$" />
        <Num label="Taxa anual (hipótese)" n={r} suffix="% a.a." />
        <Num label="Em quanto tempo" n={years} suffix="anos" />
      </Card>
      <Card>
        <CardTitle>Aporte mensal necessário</CardTitle>
        <ScenarioTable rows={scenarios(r.value).map((s) => ({ label: s.label, rate: s.yearlyPct, value: money(requiredMonthly(initial.value, target.value, s.yearlyPct, n)), extra: "por mês" }))} />
        <p className="mt-2 text-xs text-muted">Sem rendimento algum seriam {money(requiredMonthly(initial.value, target.value, 0, n))}/mês.</p>
      </Card>
      <Disclaimer />
    </div>
  );
}

function EmergencySim({ rate, months: m }: { rate: number | null; months: number }) {
  const essentials = useNum(2500);
  const months = useNum(m);
  const current = useNum(0);
  const saving = useNum(300);
  const r = useNum(rate);
  const res = emergencyFund(essentials.value, months.value, current.value, saving.value, r.value);
  return (
    <div className="space-y-3">
      <Card className="grid grid-cols-2 gap-3">
        <Num label="Despesas essenciais/mês" n={essentials} suffix="R$" />
        <Num label="Meses de cobertura" n={months} suffix="meses" hint="Comum: 3 a 12, conforme estabilidade da renda." />
        <Num label="Já guardado" n={current} suffix="R$" />
        <Num label="Quanto guarda por mês" n={saving} suffix="R$" />
        <Num label="Taxa anual (hipótese)" n={r} suffix="% a.a." />
      </Card>
      <Card className="grid grid-cols-3 gap-3">
        <Stat label="Meta da reserva" value={money(res.target)} />
        <Stat label="Falta" value={money(res.missing)} />
        <Stat label="Tempo estimado" value={span(res.monthsNeeded)} />
      </Card>
      <Notice>A reserva costuma ficar em aplicações de baixo risco e liquidez diária. Veja a aba Aprender.</Notice>
    </div>
  );
}

function FiSim() {
  const expense = useNum(4000);
  const withdraw = useNum(4);
  const current = useNum(10000);
  const monthly = useNum(1000);
  const realRate = useNum(4);
  const sc = scenarios(realRate.value, 2);
  const base = financialIndependence(expense.value, withdraw.value || 4, current.value, monthly.value, realRate.value);
  return (
    <div className="space-y-3">
      <Card className="grid grid-cols-2 gap-3">
        <Num label="Custo de vida mensal desejado" n={expense} suffix="R$" />
        <Num label="Taxa de retirada anual" n={withdraw} suffix="%" hint="Referência de estudos históricos, não garantia." />
        <Num label="Patrimônio atual" n={current} suffix="R$" />
        <Num label="Aporte mensal" n={monthly} suffix="R$" />
        <Num label="Rendimento real anual (acima da inflação)" n={realRate} suffix="% a.a." />
      </Card>
      <Card>
        <Stat label="Patrimônio necessário (em valores de hoje)" value={money(base.target)} />
        <div className="mt-3"><ScenarioTable rows={sc.map((s) => ({ label: s.label, rate: s.yearlyPct, value: span(financialIndependence(expense.value, withdraw.value || 4, current.value, monthly.value, s.yearlyPct).months) }))} /></div>
      </Card>
      <Disclaimer />
    </div>
  );
}

function PassiveSim({ rate }: { rate: number | null }) {
  const capital = useNum(100000);
  const r = useNum(rate);
  const desired = useNum(3000);
  return (
    <div className="space-y-3">
      <Card className="grid grid-cols-2 gap-3">
        <Num label="Patrimônio" n={capital} suffix="R$" />
        <Num label="Taxa anual (hipótese)" n={r} suffix="% a.a." />
        <Num label="Renda mensal desejada" n={desired} suffix="R$" />
      </Card>
      <Card>
        <CardTitle>Renda mensal estimada</CardTitle>
        <ScenarioTable rows={scenarios(r.value).map((s) => ({ label: s.label, rate: s.yearlyPct, value: money(passiveIncome(capital.value, s.yearlyPct)), extra: s.yearlyPct > 0 ? `p/ ${money(desired.value, { compact: true })}: ${money(desired.value / (Math.pow(1 + s.yearlyPct / 100, 1 / 12) - 1), { compact: true })}` : undefined }))} />
        <p className="mt-2 text-xs text-muted">Renda nominal antes de impostos. Retirar todo o rendimento não protege o patrimônio da inflação.</p>
      </Card>
      <Disclaimer />
    </div>
  );
}

function DebtSim({ debts }: { debts: { name: string; balance: number; monthly_rate: number; min_payment: number }[] }) {
  const minSum = debts.reduce((s, x) => s + x.min_payment, 0);
  const budget = useNum(Math.ceil(minSum * 1.2) || 500);
  if (!debts.length) return <Notice>Cadastre suas dívidas em Patrimônio (saldo, juros ao mês e parcela mínima) para simular a quitação.</Notice>;
  const res = (["avalanche", "snowball"] as const).map((s) => ({ s, r: debtPayoff(debts, budget.value, s) }));
  return (
    <div className="space-y-3">
      <Card>
        <Num label="Quanto pode pagar por mês no total" n={budget} suffix="R$" hint={`Soma das parcelas mínimas: ${money(minSum)}`} />
      </Card>
      <div className="grid gap-3 sm:grid-cols-2">
        {res.map(({ s, r }) => (
          <Card key={s}>
            <CardTitle>{s === "avalanche" ? "Avalanche" : "Bola de neve"} {s === "avalanche" && <Badge tone="good">menos juros</Badge>}</CardTitle>
            <p className="mb-2 text-xs text-muted">{s === "avalanche" ? "Paga primeiro a dívida de maior juros." : "Paga primeiro a de menor saldo (motivação)."}</p>
            {r.months == null ? <p className="text-sm text-bad">Com esse valor a dívida não é quitada: aumente o pagamento mensal.</p> : (
              <div className="grid grid-cols-2 gap-3">
                <Stat label="Tempo" value={ym(r.months)} />
                <Stat label="Juros pagos" value={money(r.totalInterest)} />
              </div>
            )}
            {r.order.length > 0 && <p className="mt-2 text-xs text-muted">Ordem: {r.order.join(" → ")}</p>}
          </Card>
        ))}
      </div>
      {res[0].r.months != null && (
        <Card>
          <CardTitle>Saldo devedor ao longo do tempo</CardTitle>
          <LineChart labels={res[0].r.timeline.map((t) => `${t.month}m`)} series={res.map(({ s, r }) => ({ name: s === "avalanche" ? "Avalanche" : "Bola de neve", values: res[0].r.timeline.map((_, i) => r.timeline[i]?.total ?? 0) }))} format={(v) => money(v, { compact: true })} />
        </Card>
      )}
      <Notice>Antes de renegociar, confira o Custo Efetivo Total (CET) com o credor. Simulação baseada nos dados informados.</Notice>
    </div>
  );
}

function InstallmentSim({ rate }: { rate: number | null }) {
  const cash = useNum(1000);
  const n = useNum(10);
  const pmt = useNum(110);
  const r = useNum(rate);
  const res = cashVsInstallments(cash.value, Math.max(1, Math.round(n.value)), pmt.value, r.value);
  return (
    <div className="space-y-3">
      <Card className="grid grid-cols-2 gap-3">
        <Num label="Preço à vista" n={cash} suffix="R$" />
        <Num label="Nº de parcelas" n={n} suffix="x" />
        <Num label="Valor da parcela" n={pmt} suffix="R$" />
        <Num label="Quanto seu dinheiro renderia" n={r} suffix="% a.a." hint="Custo de oportunidade (hipótese)." />
      </Card>
      <Card>
        <div className="grid grid-cols-2 gap-3">
          <Stat label="Total parcelado" value={money(res.totalInstallments)} />
          <Stat label="Juros embutidos" value={`${pct(res.implicitMonthlyRate, 2)} a.m.`} />
          <Stat label="Parcelas a valor presente" value={money(res.presentValue)} />
          <Stat label="Melhor opção" value={res.best === "cash" ? "À vista" : "Parcelado"} tone="good" />
        </div>
        <p className="mt-2 text-sm text-muted">Diferença estimada: {money(res.difference)}. Considere também o impacto das parcelas no orçamento dos próximos meses.</p>
      </Card>
      <Disclaimer />
    </div>
  );
}

export default function SimulatorsPage() {
  return <Suspense fallback={<Loading />}><Content /></Suspense>;
}
