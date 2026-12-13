"use client";

import { SubNav } from "@/components/subnav";

const TABS: [string, string][] = [
  ["/aprender", "Visão geral"],
  ["/aprender/idiomas", "Lições"],
  ["/aprender/flashcards", "Flashcards"],
  ["/aprender/situacoes", "Situações"],
  ["/aprender/erros", "Meus erros"],
  ["/aprender/estudos", "Estudos"],
];

export function LearnNav() {
  return <SubNav tabs={TABS} label="Seções de aprendizado" />;
}
