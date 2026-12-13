"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Badge, Card, Empty, Input, PageHeader, Spinner } from "@/components/ui";
import { useRpc } from "@/lib/data";
import type { SearchResult } from "@/lib/types";

const KIND: Record<string, string> = {
  note: "Anotação", task: "Tarefa", transaction: "Lançamento", project: "Projeto", goal: "Meta", prompt: "Prompt",
  opportunity: "Oportunidade", wishlist: "Compra", study: "Estudo",
};

export default function SearchPage() {
  const [q, setQ] = useState("");
  const [debounced, setDebounced] = useState("");
  useEffect(() => {
    const t = setTimeout(() => setDebounced(q.trim()), 300);
    return () => clearTimeout(t);
  }, [q]);
  const { data, isFetching } = useRpc<SearchResult[]>("global_search", { p_query: debounced }, { enabled: debounced.length >= 2 });
  return (
    <div>
      <PageHeader title="Pesquisa global" back />
      <Input autoFocus placeholder="Busque em notas, tarefas, finanças, projetos, metas…" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Pesquisar" />
      <div className="mt-4">
        {isFetching && <Spinner />}
        {debounced.length < 2 && <p className="py-6 text-center text-sm text-muted">Busque em tarefas, lançamentos, metas, projetos, anotações, prompts, oportunidades, compras e planos de estudo. Digite ao menos 2 letras.</p>}
        {debounced.length >= 2 && data && !data.length && <Empty title="Nada encontrado" text="Tente outras palavras-chave." />}
        <div className="space-y-2">
          {data?.map((r) => (
            <Link key={`${r.kind}-${r.id}`} href={r.link}>
              <Card className="mb-2 p-3 transition hover:bg-subtle">
                <div className="flex items-center gap-2"><Badge>{KIND[r.kind] ?? r.kind}</Badge><span className="truncate font-medium">{r.title}</span></div>
                {r.snippet && <p className="mt-1 line-clamp-2 text-sm text-muted">{r.snippet}</p>}
              </Card>
            </Link>
          ))}
        </div>
      </div>
    </div>
  );
}
