"use client";

import { ChevronDown, ExternalLink } from "lucide-react";
import { useState } from "react";
import { Badge, Card, CardTitle, Notice, PageHeader } from "@/components/ui";
import { cn } from "@/lib/cn";
import { CONCEPTS, DISCLAIMER, INVESTMENTS } from "@/content/investments";
import { FinanceNav } from "../nav";

export default function LearnInvestPage() {
  const [open, setOpen] = useState<string | null>(null);
  return (
    <div>
      <PageHeader title="Educação financeira" />
      <FinanceNav />
      <div className="space-y-3">
        <Notice tone="warn">{DISCLAIMER}</Notice>
        <Card>
          <CardTitle>Conceitos básicos</CardTitle>
          <dl className="space-y-3">
            {CONCEPTS.map((c) => (
              <div key={c.key}><dt className="text-sm font-medium">{c.title}</dt><dd className="text-sm text-muted">{c.text}</dd></div>
            ))}
          </dl>
        </Card>
        <h2 className="pt-2 text-sm font-medium text-muted">Tipos de investimento</h2>
        {INVESTMENTS.map((inv) => {
          const isOpen = open === inv.key;
          return (
            <Card key={inv.key} className="p-0">
              <button className="flex w-full items-center gap-3 p-4 text-left" onClick={() => setOpen(isOpen ? null : inv.key)} aria-expanded={isOpen}>
                <span className="flex-1">
                  <span className="block font-medium">{inv.title}</span>
                  <span className="mt-1 flex items-center gap-2 text-xs text-muted">
                    Risco <RiskDots n={inv.risk} /> {inv.riskLabel}
                  </span>
                </span>
                <ChevronDown className={cn("size-4 text-muted transition", isOpen && "rotate-180")} />
              </button>
              {isOpen && (
                <div className="space-y-3 border-t border-border p-4 text-sm">
                  <p>{inv.summary}</p>
                  <p><span className="text-muted">Liquidez: </span>{inv.liquidity}</p>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div><p className="mb-1 font-medium">Vantagens</p><ul className="list-disc space-y-1 pl-4 text-muted">{inv.pros.map((p) => <li key={p}>{p}</li>)}</ul></div>
                    <div><p className="mb-1 font-medium">Desvantagens</p><ul className="list-disc space-y-1 pl-4 text-muted">{inv.cons.map((p) => <li key={p}>{p}</li>)}</ul></div>
                  </div>
                  <p><Badge>Impostos</Badge> <span className="text-muted">{inv.taxes}</span></p>
                  <p><Badge tone="warn">Possíveis perdas</Badge> <span className="text-muted">{inv.losses}</span></p>
                  <a href={inv.officialSource} target="_blank" rel="noreferrer noopener" className="inline-flex items-center gap-1 text-xs text-muted underline">
                    Fonte oficial para conferir regras e valores atuais <ExternalLink className="size-3" />
                  </a>
                </div>
              )}
            </Card>
          );
        })}
      </div>
    </div>
  );
}

function RiskDots({ n }: { n: number }) {
  return (
    <span className="inline-flex gap-0.5" aria-label={`risco ${n} de 5`}>
      {[1, 2, 3, 4, 5].map((i) => <span key={i} className={cn("size-1.5 rounded-full", i <= n ? "bg-fg" : "bg-border")} />)}
    </span>
  );
}
