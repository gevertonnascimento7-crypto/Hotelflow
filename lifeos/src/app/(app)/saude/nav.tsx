"use client";

import { SubNav } from "@/components/subnav";

const TABS: [string, string][] = [
  ["/saude", "Perfil e metas"],
  ["/saude/treinos", "Treinos"],
  ["/saude/alimentacao", "Alimentação"],
  ["/saude/corpo", "Corpo"],
];

export function HealthNav() {
  return <SubNav tabs={TABS} label="Seções de saúde" />;
}
