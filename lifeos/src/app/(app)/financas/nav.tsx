"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/cn";

const TABS = [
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
  const path = usePathname();
  return (
    <nav className="no-print no-scrollbar -mx-4 mb-4 flex gap-1.5 overflow-x-auto px-4" aria-label="Seções de finanças">
      {TABS.map(([href, label]) => (
        <Link key={href} href={href} className={cn("shrink-0 rounded-full px-3 py-1.5 text-sm transition", path === href ? "bg-fg text-bg" : "bg-subtle text-muted hover:text-fg")}>
          {label}
        </Link>
      ))}
    </nav>
  );
}
