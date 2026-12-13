"use client";

import { SubNav } from "@/components/subnav";

const TABS: [string, string][] = [
  ["/carreira", "Trabalho"],
  ["/carreira/ponto", "Ponto e horas"],
  ["/carreira/curriculo", "Currículo"],
  ["/carreira/candidaturas", "Candidaturas"],
  ["/carreira/entrevistas", "Entrevistas"],
  ["/carreira/competencias", "Competências"],
  ["/carreira/hotelaria", "Hotelaria"],
];

export function CareerNav() {
  return <SubNav tabs={TABS} label="Seções de carreira" />;
}
