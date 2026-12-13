/** Calculadora de viabilidade e avaliação de oportunidades (valores informados pelo usuário). */
import { round2 } from "../format";

export interface ViabilityInput {
  initial_investment: number;
  fixed_costs: number; // por mês
  variable_cost_unit: number;
  price_unit: number;
  units_month: number;
  tax_pct: number; // impostos/taxas sobre a receita
}

export function viability(i: ViabilityInput) {
  const revenue = i.price_unit * i.units_month;
  const taxes = (revenue * i.tax_pct) / 100;
  const variable = i.variable_cost_unit * i.units_month;
  const costs = i.fixed_costs + variable + taxes;
  const profit = revenue - costs;
  const unitMargin = i.price_unit * (1 - i.tax_pct / 100) - i.variable_cost_unit;
  const breakEvenUnits = unitMargin > 0 ? Math.ceil(i.fixed_costs / unitMargin) : null;
  const paybackMonths = profit > 0 ? Math.ceil(i.initial_investment / profit) : null;
  return {
    revenue: round2(revenue),
    costs: round2(costs),
    taxes: round2(taxes),
    profit: round2(profit),
    margin: revenue > 0 ? round2((profit / revenue) * 100) : 0,
    unitMargin: round2(unitMargin),
    breakEvenUnits,
    breakEvenRevenue: breakEvenUnits != null ? round2(breakEvenUnits * i.price_unit) : null,
    paybackMonths,
    roi12: i.initial_investment > 0 ? round2(((profit * 12 - i.initial_investment) / i.initial_investment) * 100) : null,
  };
}

/**
 * Pontuação transparente (0–100) a partir das notas que o próprio usuário deu.
 * Maior crescimento ajuda; risco, dificuldade e concorrência pesam contra.
 */
export function opportunityScore(o: { difficulty: number; risk: number; growth: number; competition: number; initial_investment: number; hours_per_week: number }) {
  const parts = {
    crescimento: (o.growth - 1) / 4,
    risco: (5 - o.risk) / 4,
    dificuldade: (5 - o.difficulty) / 4,
    concorrencia: (5 - o.competition) / 4,
  };
  const weights = { crescimento: 0.35, risco: 0.25, dificuldade: 0.2, concorrencia: 0.2 };
  const score = Object.entries(parts).reduce((a, [k, v]) => a + v * weights[k as keyof typeof weights], 0);
  return { score: Math.round(score * 100), parts, weights };
}
