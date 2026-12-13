import { expect, test } from "@playwright/test";
import { monthSummary, splitInstallments, type TxLike } from "../../src/lib/calc/finance";
import { cashVsInstallments, compound, debtPayoff, implicitRate, monthsToTarget, requiredMonthly } from "../../src/lib/calc/simulators";

const tx = (p: Partial<TxLike>): TxLike => ({ kind: "expense", amount: 0, date: "2026-12-05", status: "paid", category_id: null, ...p });

test("resumo do mês ignora transferências e outros meses", () => {
  const s = monthSummary(
    [
      tx({ kind: "income", amount: "3000", status: "paid" }),
      tx({ kind: "income", amount: 500, status: "pending" }),
      tx({ amount: 1000, is_fixed: true }),
      tx({ amount: "250.5", status: "pending" }),
      tx({ kind: "transfer", amount: 9999 }),
      tx({ amount: 777, date: "2026-11-30" }),
    ],
    "2026-12",
  );
  expect(s.income).toBe(3500);
  expect(s.incomePaid).toBe(3000);
  expect(s.expense).toBe(1250.5);
  expect(s.pendingExpense).toBe(250.5);
  expect(s.fixedExpense).toBe(1000);
  expect(s.variableExpense).toBe(250.5);
  expect(s.result).toBe(2249.5);
  expect(s.savingsRate).toBe(64.27);
});

test("sem receita a taxa de poupança é zero", () => {
  expect(monthSummary([tx({ amount: 10 })], "2026-12").savingsRate).toBe(0);
});

test("parcelas somam o total exato", () => {
  const p = splitInstallments(100, 3);
  expect(p).toHaveLength(3);
  expect(Math.round(p.reduce((a, b) => a + b, 0) * 100)).toBe(10000);
});

test("juros compostos: sem juros é só a soma dos aportes", () => {
  const r = compound(1000, 100, 0, 12);
  expect(r).toHaveLength(13);
  expect(r[12].balance).toBe(2200);
  expect(r[12].interest).toBe(0);
});

test("juros compostos com taxa positiva rendem acima do investido", () => {
  const r = compound(1000, 0, 12.68, 12); // ~1% ao mês
  expect(r[12].balance).toBeGreaterThan(1125);
  expect(r[12].balance).toBeLessThan(1128);
});

test("aporte necessário atinge o alvo", () => {
  const m = requiredMonthly(0, 12000, 0, 12);
  expect(m).toBe(1000);
  const withRate = requiredMonthly(1000, 50000, 10, 36);
  const last = compound(1000, withRate, 10, 36)[36].balance;
  expect(Math.abs(last - 50000)).toBeLessThan(5);
  expect(monthsToTarget(0, 1000, 0, 12000)).toBe(12);
  expect(monthsToTarget(0, 0, 0, 100)).toBeNull();
});

test("avalanche paga primeiro os juros maiores e nunca gasta mais que na bola de neve", () => {
  const debts = [
    { name: "Cartão", balance: 2000, monthly_rate: 12, min_payment: 100 },
    { name: "Empréstimo", balance: 500, monthly_rate: 2, min_payment: 50 },
  ];
  const a = debtPayoff(debts, 600, "avalanche");
  const s = debtPayoff(debts, 600, "snowball");
  expect(a.order[0]).toBe("Cartão");
  expect(s.order[0]).toBe("Empréstimo");
  expect(a.months).not.toBeNull();
  expect(a.totalInterest).toBeLessThanOrEqual(s.totalInterest);
});

test("à vista x parcelado e taxa implícita", () => {
  expect(implicitRate(1000, 10, 100)).toBe(0);
  const rate = implicitRate(1000, 10, 110);
  expect(rate).toBeGreaterThan(1.5);
  expect(rate).toBeLessThan(2);
  const r = cashVsInstallments(1000, 10, 100, 10);
  expect(r.totalInstallments).toBe(1000);
  expect(r.best).toBe("installments"); // sem juros, parcelar e render o dinheiro compensa
  expect(cashVsInstallments(900, 10, 100, 0).best).toBe("cash");
});
