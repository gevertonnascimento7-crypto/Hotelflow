/** Cálculos financeiros pessoais (puros, sem acesso ao banco). Valores em reais. */

import { addMonths, diffDays, round2 } from "../format";

export interface TxLike {
  kind: "income" | "expense" | "transfer";
  amount: number | string;
  date: string;
  status: "paid" | "pending";
  category_id: string | null;
  is_fixed?: boolean;
  description?: string;
  installment_total?: number | null;
  recurrence_id?: string | null;
}
export interface CategoryLike {
  id: string;
  name: string;
  essential: boolean;
  monthly_budget?: number | string | null;
  kind: "income" | "expense";
}

const amt = (t: { amount: number | string }) => Number(t.amount) || 0;

export function inMonth(t: { date: string }, month: string) {
  return t.date.slice(0, 7) === month;
}

export interface MonthSummary {
  income: number;
  incomePaid: number;
  expense: number;
  expensePaid: number;
  pendingExpense: number;
  pendingIncome: number;
  result: number;
  savingsRate: number;
  fixedExpense: number;
  variableExpense: number;
}

/** Resumo do mês (competência = data do lançamento). Transferências não contam. */
export function monthSummary(txs: TxLike[], month: string): MonthSummary {
  let income = 0, incomePaid = 0, expense = 0, expensePaid = 0, fixedExpense = 0;
  for (const t of txs) {
    if (!inMonth(t, month) || t.kind === "transfer") continue;
    const v = amt(t);
    if (t.kind === "income") {
      income += v;
      if (t.status === "paid") incomePaid += v;
    } else {
      expense += v;
      if (t.status === "paid") expensePaid += v;
      if (t.is_fixed || t.recurrence_id || (t.installment_total ?? 0) > 1) fixedExpense += v;
    }
  }
  const result = income - expense;
  return {
    income: round2(income),
    incomePaid: round2(incomePaid),
    expense: round2(expense),
    expensePaid: round2(expensePaid),
    pendingExpense: round2(expense - expensePaid),
    pendingIncome: round2(income - incomePaid),
    result: round2(result),
    savingsRate: income > 0 ? round2((result / income) * 100) : 0,
    fixedExpense: round2(fixedExpense),
    variableExpense: round2(expense - fixedExpense),
  };
}

export interface CategoryTotal {
  category_id: string | null;
  name: string;
  total: number;
  share: number;
  essential: boolean;
  budget: number | null;
}

export function expensesByCategory(txs: TxLike[], categories: CategoryLike[], month: string): CategoryTotal[] {
  const map = new Map<string | null, number>();
  let sum = 0;
  for (const t of txs) {
    if (t.kind !== "expense" || !inMonth(t, month)) continue;
    map.set(t.category_id, (map.get(t.category_id) ?? 0) + amt(t));
    sum += amt(t);
  }
  return [...map.entries()]
    .map(([id, total]) => {
      const c = categories.find((x) => x.id === id);
      return {
        category_id: id,
        name: c?.name ?? "Sem categoria",
        total: round2(total),
        share: sum > 0 ? round2((total / sum) * 100) : 0,
        essential: c?.essential ?? false,
        budget: c?.monthly_budget != null ? Number(c.monthly_budget) : null,
      };
    })
    .sort((a, b) => b.total - a.total);
}

/** Médias dos últimos N meses fechados (ignora meses sem nenhum lançamento). */
export function monthlyAverages(txs: TxLike[], currentMonth: string, months = 3) {
  const keys: string[] = [];
  for (let i = 1; i <= months; i++) keys.push(addMonths(`${currentMonth}-01`, -i).slice(0, 7));
  const sums = keys.map((m) => monthSummary(txs, m)).filter((s) => s.income > 0 || s.expense > 0);
  if (!sums.length) return null;
  const avg = (f: (s: MonthSummary) => number) => round2(sums.reduce((a, s) => a + f(s), 0) / sums.length);
  return { months: sums.length, income: avg((s) => s.income), expense: avg((s) => s.expense), fixed: avg((s) => s.fixedExpense) };
}

export interface PlanSettings {
  essentials_pct?: number;
  wants_pct?: number;
  savings_pct?: number;
  emergency_months?: number;
}

export interface PlanAdvice {
  income: number;
  essentialSpent: number;
  nonEssentialSpent: number;
  committed: number;
  free: number;
  dailyAllowance: number;
  daysLeft: number;
  savingsTarget: number;
  suggestedSavings: number;
  investmentCapacity: number;
  emergencyTarget: number;
  emergencyProgress: number;
  messages: { level: "info" | "warn" | "good"; text: string }[];
  basis: "month" | "average";
}

/**
 * Planejamento adaptativo: parte da renda real do mês (ou média recente) e das despesas já
 * registradas/previstas. Percentuais são configuráveis — nada é imposto.
 */
export function planAdvice(input: {
  txs: TxLike[];
  categories: CategoryLike[];
  month: string;
  today: string;
  plan: PlanSettings;
  emergencyFund: number;
  highInterestDebts: { name: string; monthly_rate: number; balance: number }[];
}): PlanAdvice {
  const { txs, categories, month, today, plan } = input;
  const s = monthSummary(txs, month);
  const avg = monthlyAverages(txs, month);
  const basis: "month" | "average" = s.income > 0 ? "month" : "average";
  const income = s.income > 0 ? s.income : (avg?.income ?? 0);
  const cats = expensesByCategory(txs, categories, month);
  const essentialSpent = round2(cats.filter((c) => c.essential).reduce((a, c) => a + c.total, 0));
  const nonEssentialSpent = round2(s.expense - essentialSpent);
  const savingsPct = plan.savings_pct ?? 20;
  const savingsTarget = round2((income * savingsPct) / 100);
  const committed = s.expense;
  const free = round2(income - committed - savingsTarget);
  const end = addMonths(`${month}-01`, 1);
  const daysLeft = Math.max(1, diffDays(end, today));
  const dailyAllowance = free > 0 ? round2(free / daysLeft) : 0;
  const leftover = round2(income - committed);
  const suggestedSavings = round2(Math.max(0, Math.min(leftover, Math.max(savingsTarget, leftover * 0.5))));
  const monthlyEssentials = avg ? Math.max(avg.fixed, essentialSpent) : essentialSpent || s.expense;
  const emergencyTarget = round2(monthlyEssentials * (plan.emergency_months ?? 6));
  const emergencyProgress = emergencyTarget > 0 ? Math.min(100, round2((input.emergencyFund / emergencyTarget) * 100)) : 0;
  const costlyDebt = input.highInterestDebts.filter((d) => d.monthly_rate >= 2 && d.balance > 0);
  const investmentCapacity = round2(Math.max(0, leftover - (costlyDebt.length ? leftover : 0)));

  const messages: PlanAdvice["messages"] = [];
  if (income === 0) messages.push({ level: "info", text: "Registre suas receitas do mês para receber um planejamento mais preciso." });
  if (leftover < 0) messages.push({ level: "warn", text: "As despesas do mês superam a renda. Revise despesas não essenciais primeiro." });
  if (costlyDebt.length)
    messages.push({
      level: "warn",
      text: `Priorize quitar dívidas com juros altos (${costlyDebt.map((d) => d.name).join(", ")}) antes de investir: os juros costumam superar qualquer rendimento.`,
    });
  if (emergencyTarget > 0 && emergencyProgress < 100)
    messages.push({
      level: "info",
      text: `Reserva de emergência em ${emergencyProgress.toFixed(0)}% da meta (${plan.emergency_months ?? 6} meses de despesas essenciais).`,
    });
  if (income > 0 && essentialSpent / income > (plan.essentials_pct ?? 50) / 100)
    messages.push({ level: "warn", text: `Despesas essenciais acima de ${plan.essentials_pct ?? 50}% da renda.` });
  for (const c of cats) {
    if (c.budget != null && c.total > c.budget) messages.push({ level: "warn", text: `${c.name} passou do orçamento definido.` });
  }
  if (leftover > 0 && !costlyDebt.length && emergencyProgress >= 100)
    messages.push({ level: "good", text: "Reserva completa e sem dívidas caras: a sobra pode ir para objetivos de longo prazo." });
  return {
    income: round2(income),
    essentialSpent,
    nonEssentialSpent,
    committed,
    free,
    dailyAllowance,
    daysLeft,
    savingsTarget,
    suggestedSavings,
    investmentCapacity,
    emergencyTarget,
    emergencyProgress,
    messages,
    basis,
  };
}

/** Despesas que podem ser reduzidas: não essenciais com maior peso + assinaturas. */
export function reducibleExpenses(cats: CategoryTotal[]): CategoryTotal[] {
  return cats.filter((c) => !c.essential && c.total > 0 && c.name !== "Investimentos").slice(0, 5);
}

export interface BillStatus {
  status: "paid" | "overdue" | "due_today" | "upcoming";
}
export function billStatus(t: { status: string; date: string }, today: string): BillStatus["status"] {
  if (t.status === "paid") return "paid";
  if (t.date < today) return "overdue";
  if (t.date === today) return "due_today";
  return "upcoming";
}

/** Divide um valor em N parcelas (a última absorve os centavos). */
export function splitInstallments(total: number, n: number): number[] {
  const base = Math.floor((total / n) * 100) / 100;
  const out = Array.from({ length: n }, () => base);
  out[n - 1] = round2(total - base * (n - 1));
  return out;
}

/** Previsão dos próximos meses: recorrências e parcelas já lançadas (pendentes) por mês. */
export function forecast(txs: TxLike[], fromMonth: string, months = 6) {
  const out: { month: string; income: number; expense: number }[] = [];
  for (let i = 0; i < months; i++) {
    const m = addMonths(`${fromMonth}-01`, i).slice(0, 7);
    const s = monthSummary(txs, m);
    out.push({ month: m, income: s.income, expense: s.expense });
  }
  return out;
}
