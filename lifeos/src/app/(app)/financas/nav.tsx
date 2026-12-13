"use client";

import { SubNav } from "@/components/subnav";

const TABS: [string, string][] = [
  ["/financas", "Visão geral"],
  ["/financas/lancamentos", "Lançamentos"],
  ["/financas/contas", "Contas"],
  ["/financas/planejamento", "Planejamento"],
  ["/financas/patrimonio", "Patrimônio"],
  ["/financas/simuladores", "Simuladores"],
  ["/financas/aprender", "Aprender"],
  ["/financas/categorias", "Categorias"],
];

export function FinanceNav() {
  return <SubNav tabs={TABS} label="Seções de finanças" />;
}
