/**
 * Simuladores financeiros. Todas as saídas são PROJEÇÕES com as taxas informadas pelo usuário,
 * não garantias de rendimento.
 */

import { round2 } from "../format";

/** Converte taxa anual (%) em taxa mensal equivalente (decimal). */
export function monthlyRate(yearlyPct: number): number {
  return Math.pow(1 + yearlyPct / 100, 1 / 12) - 1;
}
/** Converte taxa mensal (%) em anual equivalente (%). */
export function yearlyFromMonthly(monthlyPct: number): number {
  return (Math.pow(1 + monthlyPct / 100, 12) - 1) * 100;
}

export interface CompoundPoint {
  month: number;
  invested: number;
  balance: number;
  interest: number;
}

/** Juros compostos com aporte mensal (aporte no fim de cada mês). */
export function compound(initial: number, monthly: number, yearlyPct: number, months: number): CompoundPoint[] {
  const r = monthlyRate(yearlyPct);
  let balance = initial;
  let invested = initial;
  const out: CompoundPoint[] = [{ month: 0, invested: round2(invested), balance: round2(balance), interest: 0 }];
  for (let m = 1; m <= months; m++) {
    balance = balance * (1 + r) + monthly;
    invested += monthly;
    out.push({ month: m, invested: round2(invested), balance: round2(balance), interest: round2(balance - invested) });
  }
  return out;
}

/** Valor real (descontada a inflação anual informada). */
export function realValue(nominal: number, months: number, inflationYearlyPct: number): number {
  return round2(nominal / Math.pow(1 + inflationYearlyPct / 100, months / 12));
}

/** Meses necessários para atingir um alvo com aportes mensais (null se inatingível em 100 anos). */
export function monthsToTarget(initial: number, monthly: number, yearlyPct: number, target: number): number | null {
  if (initial >= target) return 0;
  const r = monthlyRate(yearlyPct);
  let b = initial;
  for (let m = 1; m <= 1200; m++) {
    b = b * (1 + r) + monthly;
    if (b >= target) return m;
  }
  return null;
}

/** Aporte mensal necessário para chegar ao alvo em N meses. */
export function requiredMonthly(initial: number, target: number, yearlyPct: number, months: number): number {
  if (months <= 0) return Math.max(0, target - initial);
  const r = monthlyRate(yearlyPct);
  const fvInitial = initial * Math.pow(1 + r, months);
  if (r === 0) return round2(Math.max(0, (target - fvInitial) / months));
  const factor = (Math.pow(1 + r, months) - 1) / r;
  return round2(Math.max(0, (target - fvInitial) / factor));
}

export interface Scenario {
  key: "pessimistic" | "moderate" | "optimistic";
  label: string;
  yearlyPct: number;
}
export function scenarios(base: number, spread = 3): Scenario[] {
  return [
    { key: "pessimistic", label: "Pessimista", yearlyPct: Math.max(0, base - spread) },
    { key: "moderate", label: "Moderado", yearlyPct: base },
    { key: "optimistic", label: "Otimista", yearlyPct: base + spread },
  ];
}

/** Reserva de emergência: alvo e meses para completar. */
export function emergencyFund(monthlyEssentials: number, months: number, current: number, monthlySaving: number, yearlyPct: number) {
  const target = round2(monthlyEssentials * months);
  return { target, missing: round2(Math.max(0, target - current)), monthsNeeded: monthsToTarget(current, monthlySaving, yearlyPct, target) };
}

/**
 * Independência financeira: patrimônio necessário = despesa anual / taxa de retirada.
 * A taxa de retirada (ex.: 4% a.a.) é uma referência de estudos históricos, não uma garantia.
 */
export function financialIndependence(monthlyExpense: number, withdrawalPct: number, current: number, monthly: number, realYearlyPct: number) {
  const target = round2((monthlyExpense * 12) / (withdrawalPct / 100));
  return { target, months: monthsToTarget(current, monthly, realYearlyPct, target) };
}

/** Renda passiva mensal estimada a partir de um patrimônio e de uma taxa anual de rendimento. */
export function passiveIncome(capital: number, yearlyPct: number): number {
  return round2(capital * monthlyRate(yearlyPct));
}

export interface DebtInput {
  name: string;
  balance: number;
  monthly_rate: number;
  min_payment: number;
}
export interface DebtPlanResult {
  months: number | null;
  totalInterest: number;
  order: string[];
  timeline: { month: number; total: number }[];
}

/**
 * Quitação de dívidas. "avalanche" paga primeiro a de maior juros (menos juros no total);
 * "snowball" paga primeiro a de menor saldo (vitórias rápidas).
 */
export function debtPayoff(debts: DebtInput[], monthlyBudget: number, strategy: "avalanche" | "snowball"): DebtPlanResult {
  const list = debts.filter((d) => d.balance > 0).map((d) => ({ ...d }));
  const sorted = () =>
    list
      .filter((d) => d.balance > 0.005)
      .sort((a, b) => (strategy === "avalanche" ? b.monthly_rate - a.monthly_rate : a.balance - b.balance));
  const order: string[] = [];
  const timeline: { month: number; total: number }[] = [{ month: 0, total: round2(list.reduce((a, d) => a + d.balance, 0)) }];
  let totalInterest = 0;
  for (let m = 1; m <= 600; m++) {
    const active = sorted();
    if (!active.length) return { months: m - 1, totalInterest: round2(totalInterest), order, timeline };
    for (const d of active) {
      const i = d.balance * (d.monthly_rate / 100);
      d.balance += i;
      totalInterest += i;
    }
    let budget = monthlyBudget;
    for (const d of active) {
      const pay = Math.min(d.balance, d.min_payment);
      d.balance -= pay;
      budget -= pay;
    }
    if (budget < 0) return { months: null, totalInterest: round2(totalInterest), order, timeline };
    for (const d of sorted()) {
      if (budget <= 0) break;
      const pay = Math.min(d.balance, budget);
      d.balance -= pay;
      budget -= pay;
    }
    for (const d of list) if (d.balance <= 0.005 && !order.includes(d.name)) order.push(d.name);
    timeline.push({ month: m, total: round2(list.reduce((a, d) => a + Math.max(0, d.balance), 0)) });
  }
  return { months: null, totalInterest: round2(totalInterest), order, timeline };
}

/**
 * À vista x parcelado: traz as parcelas a valor presente usando a taxa que o dinheiro renderia
 * (custo de oportunidade informado pelo usuário).
 */
export function cashVsInstallments(cashPrice: number, installments: number, installmentValue: number, yearlyPct: number) {
  const r = monthlyRate(yearlyPct);
  let pv = 0;
  for (let k = 1; k <= installments; k++) pv += installmentValue / Math.pow(1 + r, k);
  const total = round2(installments * installmentValue);
  const pvR = round2(pv);
  return {
    totalInstallments: total,
    presentValue: pvR,
    cashPrice: round2(cashPrice),
    best: pvR < cashPrice ? ("installments" as const) : ("cash" as const),
    difference: round2(Math.abs(pvR - cashPrice)),
    implicitMonthlyRate: implicitRate(cashPrice, installments, installmentValue),
  };
}

/** Taxa de juros mensal implícita no parcelamento (%), por bisseção. */
export function implicitRate(cashPrice: number, n: number, pmt: number): number {
  if (n * pmt <= cashPrice) return 0;
  let lo = 0;
  let hi = 1;
  for (let i = 0; i < 100; i++) {
    const mid = (lo + hi) / 2;
    let pv = 0;
    for (let k = 1; k <= n; k++) pv += pmt / Math.pow(1 + mid, k);
    if (pv > cashPrice) lo = mid;
    else hi = mid;
  }
  return round2(((lo + hi) / 2) * 100);
}
