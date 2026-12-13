"use client";

import { Copy, History, Plus, Search, Star } from "lucide-react";
import { useSearchParams } from "next/navigation";
import { Suspense, useMemo, useState } from "react";
import { EntitySheet, type FieldDef } from "@/components/entity-form";
import { useCrud } from "@/components/forms";
import { useAction, useToast } from "@/components/providers";
import { Badge, Button, Card, Empty, Fab, IconButton, Input, Loading, PageHeader, Select, Sheet } from "@/components/ui";
import { cn } from "@/lib/cn";
import { updateRow, useRows } from "@/lib/data";
import { fmtDateTime } from "@/lib/format";
import { useProjects } from "@/lib/hooks";
import type { Prompt, PromptVersion } from "@/lib/types";

const SUGGESTED = ["Código", "Escrita", "Estudo", "Carreira", "Imagem", "Negócios", "Análise"];

async function copyText(text: string) {
  await navigator.clipboard.writeText(text);
}

function Content() {
  const params = useSearchParams();
  const toast = useToast();
  const action = useAction();
  const crud = useCrud("prompts");
  const { data: projects = [] } = useProjects();
  const { data: prompts = [], isLoading } = useRows<Prompt>("prompts", { order: [["favorite", false], ["updated_at", false]] });
  const [q, setQ] = useState("");
  const [cat, setCat] = useState("");
  const [favOnly, setFavOnly] = useState(false);
  const [sheet, setSheet] = useState<Prompt | null | undefined>(() => (params.get("new") ? null : undefined));
  const [historyOf, setHistoryOf] = useState<Prompt | null>(null);
  const [openId, setOpenId] = useState<string | null>(params.get("id"));

  const categories = useMemo(() => Array.from(new Set([...SUGGESTED, ...prompts.map((p) => p.category).filter(Boolean) as string[]])).sort(), [prompts]);
  const term = q.trim().toLowerCase();
  const list = prompts.filter(
    (p) =>
      (!cat || p.category === cat) &&
      (!favOnly || p.favorite) &&
      (!term || p.title.toLowerCase().includes(term) || p.content.toLowerCase().includes(term) || p.tags.some((t) => t.toLowerCase().includes(term))),
  );

  const fields: FieldDef[] = [
    { name: "title", label: "Título", type: "text", required: true, maxLength: 160 },
    { name: "content", label: "Prompt", type: "textarea", required: true, maxLength: 50000, rows: 10, hint: "Use {variáveis} entre chaves para lembrar o que trocar ao usar." },
    { name: "category", label: "Categoria", type: "select", options: categories.map((c) => ({ value: c, label: c })), allowEmpty: "Sem categoria", half: true },
    { name: "project_id", label: "Projeto", type: "select", options: projects.map((p) => ({ value: p.id, label: p.name })), allowEmpty: "Nenhum", half: true },
    { name: "tags", label: "Etiquetas", type: "tags" },
    { name: "favorite", label: "Favorito", type: "toggle" },
  ];

  async function copy(p: Prompt) {
    try {
      await copyText(p.content);
      toast("Prompt copiado.", "good");
    } catch {
      toast("Não foi possível copiar. Selecione o texto e copie manualmente.", "bad");
    }
  }

  return (
    <div>
      <PageHeader title="Prompts" subtitle="Sua biblioteca de prompts, com histórico de versões" back="/projetos" />
      <div className="mb-3 flex gap-2">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted" />
          <Input aria-label="Buscar prompts" placeholder="Buscar por título, texto ou etiqueta" className="pl-9" value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
        <IconButton label={favOnly ? "Mostrar todos" : "Só favoritos"} onClick={() => setFavOnly(!favOnly)} className={cn(favOnly && "text-warn")}>
          <Star className={cn("size-4", favOnly && "fill-current")} />
        </IconButton>
      </div>
      <Select aria-label="Categoria" className="mb-3" value={cat} onChange={(e) => setCat(e.target.value)}>
        <option value="">Todas as categorias</option>
        {categories.map((c) => <option key={c} value={c}>{c}</option>)}
      </Select>

      {isLoading ? <Loading /> : !list.length ? (
        <Empty title={prompts.length ? "Nada encontrado" : "Nenhum prompt"} text={prompts.length ? "Ajuste a busca ou os filtros." : "Guarde prompts que funcionam bem. Ao editar o texto, a versão anterior fica no histórico."} />
      ) : (
        <div className="space-y-2">
          {list.map((p) => {
            const expanded = openId === p.id;
            return (
              <Card key={p.id}>
                <div className="flex items-start justify-between gap-2">
                  <button className="min-w-0 flex-1 text-left" onClick={() => setOpenId(expanded ? null : p.id)} aria-expanded={expanded}>
                    <span className="flex items-center gap-1 font-medium">{p.favorite && <Star className="size-3.5 shrink-0 fill-current text-warn" aria-label="Favorito" />}{p.title}</span>
                    <span className="block text-xs text-muted">
                      {p.category ?? "Sem categoria"} · v{p.version}
                      {p.project_id ? ` · ${projects.find((x) => x.id === p.project_id)?.name ?? "projeto"}` : ""}
                    </span>
                  </button>
                  <IconButton label={p.favorite ? "Remover dos favoritos" : "Favoritar"} onClick={() => action(() => updateRow("prompts", p.id, { favorite: !p.favorite }))}>
                    <Star className={cn("size-4", p.favorite && "fill-current text-warn")} />
                  </IconButton>
                  <IconButton label={`Copiar ${p.title}`} onClick={() => copy(p)}><Copy className="size-4" /></IconButton>
                </div>
                {p.tags.length > 0 && <div className="mt-1 flex flex-wrap gap-1">{p.tags.map((t) => <Badge key={t}>#{t}</Badge>)}</div>}
                <p className={cn("mt-2 whitespace-pre-wrap break-words text-sm text-muted", !expanded && "line-clamp-3")}>{p.content}</p>
                {expanded && (
                  <div className="mt-3 flex flex-wrap gap-2">
                    <Button size="sm" variant="secondary" onClick={() => setSheet(p)}>Editar</Button>
                    <Button size="sm" variant="ghost" icon={<History className="size-4" />} onClick={() => setHistoryOf(p)}>Versões</Button>
                  </div>
                )}
              </Card>
            );
          })}
        </div>
      )}

      <Fab label="Prompt" icon={<Plus className="size-5" />} onClick={() => setSheet(null)} />
      <EntitySheet
        open={sheet !== undefined}
        onClose={() => setSheet(undefined)}
        title={sheet ? "Editar prompt" : "Novo prompt"}
        fields={fields}
        initial={sheet ?? { favorite: false, tags: [] }}
        onSubmit={(v) => crud.save(sheet, v, sheet ? "Prompt salvo. A versão anterior foi para o histórico." : "Prompt criado.")}
        onDelete={sheet ? () => crud.remove(sheet.id, "este prompt", "O prompt e todo o seu histórico serão excluídos.") : undefined}
      />
      {historyOf && <Versions prompt={historyOf} onClose={() => setHistoryOf(null)} onCopy={copyText} />}
    </div>
  );
}

function Versions({ prompt, onClose, onCopy }: { prompt: Prompt; onClose: () => void; onCopy: (t: string) => Promise<void> }) {
  const toast = useToast();
  const action = useAction();
  const { data: versions = [], isLoading } = useRows<PromptVersion>("prompt_versions", { filters: [["prompt_id", "eq", prompt.id]], order: [["version", false]] });
  const [sel, setSel] = useState<string | null>(null);
  async function restore(v: PromptVersion) {
    const ok = await action(() => updateRow("prompts", prompt.id, { title: v.title, content: v.content }), `Versão ${v.version} restaurada como nova versão.`);
    if (ok !== false) onClose();
  }
  return (
    <Sheet open onClose={onClose} title={`Versões — ${prompt.title}`} wide>
      <p className="mb-3 text-xs text-muted">Versão atual: v{prompt.version}. Cada alteração no texto guarda a versão anterior. Restaurar cria uma nova versão; nada é apagado.</p>
      {isLoading ? <Loading /> : !versions.length ? <p className="text-sm text-muted">Ainda não há versões anteriores.</p> : (
        <ul className="space-y-2">
          {versions.map((v) => (
            <li key={v.id} className="rounded-lg border border-border p-2">
              <button className="w-full text-left" onClick={() => setSel(sel === v.id ? null : v.id)} aria-expanded={sel === v.id}>
                <span className="text-sm font-medium">v{v.version} · {v.title}</span>
                <span className="block text-xs text-muted">substituída em {fmtDateTime(v.created_at)}</span>
              </button>
              {sel === v.id && (
                <>
                  <p className="mt-2 max-h-64 overflow-auto whitespace-pre-wrap break-words rounded bg-subtle p-2 text-sm">{v.content}</p>
                  <div className="mt-2 flex gap-2">
                    <Button size="sm" variant="secondary" onClick={() => restore(v)}>Restaurar</Button>
                    <Button size="sm" variant="ghost" icon={<Copy className="size-4" />} onClick={() => onCopy(v.content).then(() => toast("Copiado.", "good"), () => toast("Não foi possível copiar.", "bad"))}>Copiar</Button>
                  </div>
                </>
              )}
            </li>
          ))}
        </ul>
      )}
    </Sheet>
  );
}

export default function PromptsPage() {
  return (
    <Suspense fallback={<Loading />}>
      <Content />
    </Suspense>
  );
}
