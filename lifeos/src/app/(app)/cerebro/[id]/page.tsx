"use client";

import { Archive, ArchiveRestore, Download, Eye, History, Link2, Pencil, Pin, Plus, Save, Star, Trash2, X } from "lucide-react";
import Link from "next/link";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useMemo, useState } from "react";
import { useSaveWithConflict } from "@/components/forms";
import { Markdown, wikiTitles } from "@/components/markdown";
import { useAction, useConfirm, useToast } from "@/components/providers";
import { Badge, Button, Empty, ErrorBox, Field, IconButton, Input, Loading, PageHeader, Select, Sheet, Textarea } from "@/components/ui";
import { cn } from "@/lib/cn";
import { deleteRow, insertRow, insertRows, updateRow, useRow, useRows } from "@/lib/data";
import { fmtDateTime, fold } from "@/lib/format";
import { useOnline, useProjects } from "@/lib/hooks";
import { NOTE_KIND, opts } from "@/lib/labels";
import type { Folder, Note, NoteLink, NoteVersion } from "@/lib/types";

type Draft = { title: string; content: string; kind: Note["kind"]; folder_id: string; project_id: string; tags: string; url: string };
const toDraft = (n: Note): Draft => ({ title: n.title, content: n.content, kind: n.kind, folder_id: n.folder_id ?? "", project_id: n.project_id ?? "", tags: n.tags.join(", "), url: n.url ?? "" });
const LIGHT_COLS = "id,title,archived";

function download(name: string, body: string, type: string) {
  const url = URL.createObjectURL(new Blob([body], { type }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
const fileName = (t: string) => (fold(t || "anotacao").replace(/[^\w-]+/g, "-").replace(/^-|-$/g, "").slice(0, 60) || "anotacao");

function Content() {
  const { id } = useParams<{ id: string }>();
  const params = useSearchParams();
  const router = useRouter();
  const action = useAction();
  const confirm = useConfirm();
  const toast = useToast();
  const saveConflict = useSaveWithConflict();
  const { data: note, isLoading, error, refetch } = useRow<Note>("notes", id);
  const { data: all = [] } = useRows<Pick<Note, "id" | "title" | "archived">>("notes", { select: LIGHT_COLS, order: [["title"]] });
  const { data: folders = [] } = useRows<Folder>("folders", { order: [["position"], ["name"]] });
  const { data: projects = [] } = useProjects();
  const online = useOnline();
  const { data: links = [] } = useRows<NoteLink>("note_links", {});
  const [draft, setDraft] = useState<Draft | null>(null);
  const [baseAt, setBaseAt] = useState<string | null | undefined>(undefined);
  const [saving, setSaving] = useState(false);
  const [linkSheet, setLinkSheet] = useState(false);
  const [versions, setVersions] = useState(false);
  const editing = draft !== null;
  const dirty = editing && note ? JSON.stringify(draft) !== JSON.stringify(toDraft(note)) : false;

  // abre direto em edição (?editar=1) — usado ao criar uma anotação nova
  const wantsEdit = params.get("editar") === "1";
  if (wantsEdit && note && draft === null && baseAt === undefined) {
    setDraft(toDraft(note));
    setBaseAt(note.updated_at ?? null);
  }

  useEffect(() => {
    if (!dirty) return;
    const h = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", h);
    return () => window.removeEventListener("beforeunload", h);
  }, [dirty]);

  const byTitle = useMemo(() => {
    const m = new Map<string, string>();
    for (const n of all) if (n.title) m.set(fold(n.title.trim()), n.id);
    return m;
  }, [all]);
  const resolve = (t: string) => byTitle.get(fold(t)) ?? null;
  const title = (nid: string) => all.find((n) => n.id === nid)?.title || "Sem título";

  if (isLoading) return <Loading />;
  if (error) return <ErrorBox error={error} onRetry={() => refetch()} />;
  if (!note) return <Empty title="Anotação não encontrada" text="Ela pode ter sido excluída." action={<Link href="/cerebro" className="text-accent">Voltar</Link>} />;

  const outgoing = links.filter((l) => l.from_note_id === note.id);
  const incoming = links.filter((l) => l.to_note_id === note.id);

  function startEdit() {
    setDraft(toDraft(note!));
    setBaseAt(note!.updated_at ?? null);
  }
  function set<K extends keyof Draft>(k: K, v: Draft[K]) {
    setDraft((d) => (d ? { ...d, [k]: v } : d));
  }

  async function save(exit: boolean) {
    if (!draft || !note) return;
    const url = draft.url.trim();
    if (url && !/^https?:\/\//i.test(url)) return toast("O link precisa começar com http:// ou https://", "bad");
    setSaving(true);
    const patch = {
      title: draft.title.trim().slice(0, 200),
      content: draft.content,
      kind: draft.kind,
      folder_id: draft.folder_id || null,
      project_id: draft.project_id || null,
      url: url || null,
      tags: Array.from(new Set(draft.tags.split(",").map((t) => t.trim().toLowerCase()).filter(Boolean))).slice(0, 30),
    };
    const ok = await saveConflict("notes", note.id, patch, baseAt ?? note.updated_at, "Anotação salva.");
    if (ok) {
      // cria conexões para [[títulos]] citados que ainda não estão ligados
      const targets = wikiTitles(draft.content).map(resolve).filter((x): x is string => !!x && x !== note.id && !outgoing.some((l) => l.to_note_id === x));
      if (targets.length && online) await insertRows("note_links", targets.map((t) => ({ from_note_id: note.id, to_note_id: t }))).catch(() => undefined);
      setBaseAt(null);
      if (exit) setDraft(null);
    }
    setSaving(false);
  }

  async function discard() {
    if (dirty && !(await confirm({ title: "Descartar alterações?", text: "O que você escreveu desde o último salvamento será perdido.", confirm: "Descartar", danger: true }))) return;
    setDraft(null);
  }

  function toggleTask(line: number) {
    if (!note) return;
    const lines = note.content.split("\n");
    lines[line] = lines[line].replace(/\[( |x|X)\]/, (m) => (m === "[ ]" ? "[x]" : "[ ]"));
    void action(() => updateRow("notes", note.id, { content: lines.join("\n") }, note.updated_at));
  }

  const flag = (patch: Partial<Note>, msg?: string) => action(() => updateRow("notes", note.id, patch), msg);

  async function remove() {
    if (!(await confirm({ title: "Excluir anotação?", text: `${note!.title || "Sem título"} e seu histórico de versões. Prefira arquivar se quiser guardar.`, confirm: "Excluir", danger: true }))) return;
    const ok = await action(() => deleteRow("notes", note!.id), "Anotação excluída.");
    if (ok !== false) router.replace("/cerebro");
  }

  function exportMd() {
    const meta = [`tipo: ${NOTE_KIND[note!.kind]}`, note!.tags.length ? `etiquetas: ${note!.tags.join(", ")}` : "", note!.url ? `link: ${note!.url}` : "", `atualizada: ${fmtDateTime(note!.updated_at)}`].filter(Boolean);
    download(`${fileName(note!.title)}.md`, `---\n${meta.join("\n")}\n---\n\n# ${note!.title || "Sem título"}\n\n${note!.content}\n`, "text/markdown");
  }

  return (
    <div>
      <PageHeader
        back="/cerebro"
        title={editing ? (dirty ? "Editando •" : "Editando") : note.title || "Sem título"}
        actions={
          editing ? (
            <>
              <IconButton label="Sair da edição" onClick={discard}><X className="size-5" /></IconButton>
              <Button size="sm" loading={saving} icon={<Save className="size-4" />} onClick={() => save(true)} disabled={!dirty && !saving}>Salvar</Button>
            </>
          ) : (
            <>
              <IconButton label={note.favorite ? "Remover dos favoritos" : "Favoritar"} onClick={() => flag({ favorite: !note.favorite })}><Star className={cn("size-5", note.favorite && "fill-current text-warn")} /></IconButton>
              <IconButton label={note.pinned ? "Desafixar" : "Fixar no topo"} onClick={() => flag({ pinned: !note.pinned })}><Pin className={cn("size-5", note.pinned && "text-accent")} /></IconButton>
              <IconButton label="Editar" onClick={startEdit}><Pencil className="size-5" /></IconButton>
            </>
          )
        }
      />

      {editing && draft ? (
        <div className="space-y-3">
          <Input aria-label="Título" placeholder="Título" className="text-base font-medium" value={draft.title} maxLength={200} onChange={(e) => set("title", e.target.value)} autoFocus={!draft.title} />
          <Textarea
            aria-label="Conteúdo"
            rows={14}
            className="min-h-[45vh] font-mono text-sm"
            placeholder={"Escreva aqui. Markdown simples:\n# Título  **negrito**  *itálico*  `código`\n- lista   - [ ] tarefa   > citação\n[[Outra anotação]] para ligar anotações"}
            value={draft.content}
            maxLength={200000}
            onChange={(e) => set("content", e.target.value)}
            onKeyDown={(e) => { if ((e.ctrlKey || e.metaKey) && e.key === "s") { e.preventDefault(); void save(false); } }}
          />
          <div className="grid grid-cols-2 gap-2">
            <Field label="Tipo"><Select value={draft.kind} onChange={(e) => set("kind", e.target.value as Note["kind"])}>{opts(NOTE_KIND).map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}</Select></Field>
            <Field label="Pasta"><Select value={draft.folder_id} onChange={(e) => set("folder_id", e.target.value)}><option value="">Sem pasta</option>{folders.map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}</Select></Field>
            <Field label="Projeto"><Select value={draft.project_id} onChange={(e) => set("project_id", e.target.value)}><option value="">Nenhum</option>{projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</Select></Field>
            <Field label="Etiquetas" hint="Separe por vírgulas"><Input value={draft.tags} onChange={(e) => set("tags", e.target.value)} placeholder="inglês, hotel" /></Field>
          </div>
          <Field label="Link de origem (opcional)"><Input type="url" inputMode="url" value={draft.url} onChange={(e) => set("url", e.target.value)} placeholder="https://" /></Field>
          <p className="text-xs text-muted">Atalho: Ctrl+S salva sem sair. Versões anteriores ficam no histórico (uma a cada 5 minutos de edição).</p>
        </div>
      ) : (
        <>
          <div className="mb-3 flex flex-wrap items-center gap-1 text-xs text-muted">
            <Badge tone="accent">{NOTE_KIND[note.kind]}</Badge>
            {note.archived && <Badge tone="warn">Arquivada</Badge>}
            {note.folder_id && <Link href={`/cerebro?pasta=${note.folder_id}`} className="underline">{folders.find((f) => f.id === note.folder_id)?.name}</Link>}
            {note.project_id && <Link href={`/projetos/${note.project_id}`} className="underline">{projects.find((p) => p.id === note.project_id)?.name ?? "projeto"}</Link>}
            {note.tags.map((t) => <Link key={t} href={`/cerebro?tag=${encodeURIComponent(t)}`}>#{t}</Link>)}
            <span>· atualizada {fmtDateTime(note.updated_at)}</span>
          </div>
          {note.url && /^https?:\/\//i.test(note.url) && <a href={note.url} target="_blank" rel="noopener noreferrer" className="mb-3 block break-all text-sm text-accent underline">{note.url}</a>}
          {note.content.trim() ? <Markdown text={note.content} resolve={resolve} onToggleTask={toggleTask} /> : <Empty icon={<Eye className="size-6" />} title="Anotação vazia" action={<Button onClick={startEdit}>Escrever</Button>} />}

          <section className="mt-6 border-t border-border pt-4">
            <div className="mb-2 flex items-center justify-between">
              <h2 className="text-sm font-semibold">Conexões</h2>
              <Button size="sm" variant="ghost" icon={<Link2 className="size-4" />} onClick={() => setLinkSheet(true)} disabled={!online}>Conectar</Button>
            </div>
            {!outgoing.length && !incoming.length ? <p className="text-xs text-muted">Sem conexões. Cite [[título]] no texto ou use “Conectar”.</p> : (
              <ul className="space-y-1 text-sm">
                {outgoing.map((l) => (
                  <li key={l.id} className="flex items-center justify-between gap-2">
                    <Link href={`/cerebro/${l.to_note_id}`} className="truncate text-accent">→ {title(l.to_note_id)}</Link>
                    <IconButton label={`Remover conexão com ${title(l.to_note_id)}`} onClick={() => action(() => deleteRow("note_links", l.id))}><X className="size-4" /></IconButton>
                  </li>
                ))}
                {incoming.map((l) => (
                  <li key={l.id}><Link href={`/cerebro/${l.from_note_id}`} className="truncate text-accent">← {title(l.from_note_id)}</Link> <span className="text-xs text-muted">(aponta para esta)</span></li>
                ))}
              </ul>
            )}
          </section>

          <div className="mt-6 flex flex-wrap gap-2 border-t border-border pt-4">
            <Button size="sm" variant="secondary" icon={<History className="size-4" />} onClick={() => setVersions(true)}>Versões</Button>
            <Button size="sm" variant="secondary" icon={<Download className="size-4" />} onClick={exportMd}>Exportar .md</Button>
            <Button size="sm" variant="secondary" icon={<Download className="size-4" />} onClick={() => download(`${fileName(note.title)}.json`, JSON.stringify(note, null, 2), "application/json")}>Exportar .json</Button>
            <Button size="sm" variant="secondary" icon={note.archived ? <ArchiveRestore className="size-4" /> : <Archive className="size-4" />} onClick={() => flag({ archived: !note.archived }, note.archived ? "Anotação restaurada." : "Anotação arquivada.")}>{note.archived ? "Desarquivar" : "Arquivar"}</Button>
            <Button size="sm" variant="danger" icon={<Trash2 className="size-4" />} onClick={remove}>Excluir</Button>
          </div>
        </>
      )}

      <LinkPicker open={linkSheet} onClose={() => setLinkSheet(false)} note={note} all={all} linked={outgoing.map((l) => l.to_note_id)} />
      {versions && <Versions note={note} onClose={() => setVersions(false)} />}
    </div>
  );
}

function LinkPicker({ open, onClose, note, all, linked }: { open: boolean; onClose: () => void; note: Note; all: Pick<Note, "id" | "title" | "archived">[]; linked: string[] }) {
  const action = useAction();
  const [q, setQ] = useState("");
  const t = fold(q.trim());
  const list = all.filter((n) => n.id !== note.id && !linked.includes(n.id) && !n.archived && (!t || fold(n.title).includes(t))).slice(0, 40);
  return (
    <Sheet open={open} onClose={onClose} title="Conectar a outra anotação">
      <Input aria-label="Buscar anotação" placeholder="Buscar pelo título" value={q} onChange={(e) => setQ(e.target.value)} className="mb-2" />
      {!list.length ? <p className="text-sm text-muted">Nenhuma anotação disponível.</p> : (
        <ul className="divide-y divide-border">
          {list.map((n) => (
            <li key={n.id}>
              <button className="flex w-full items-center gap-2 py-2 text-left text-sm" onClick={async () => { const ok = await action(() => insertRow("note_links", { from_note_id: note.id, to_note_id: n.id }), "Conectadas."); if (ok !== false) onClose(); }}>
                <Plus className="size-4 text-muted" />{n.title || "Sem título"}
              </button>
            </li>
          ))}
        </ul>
      )}
    </Sheet>
  );
}

function Versions({ note, onClose }: { note: Note; onClose: () => void }) {
  const action = useAction();
  const confirm = useConfirm();
  const { data: versions = [], isLoading } = useRows<NoteVersion>("note_versions", { filters: [["note_id", "eq", note.id]], order: [["created_at", false]] });
  const [sel, setSel] = useState<string | null>(null);
  async function restore(v: NoteVersion) {
    if (!(await confirm({ title: "Restaurar esta versão?", text: "O texto atual vai para o histórico antes de ser substituído.", confirm: "Restaurar" }))) return;
    const ok = await action(() => updateRow("notes", note.id, { title: v.title, content: v.content }, note.updated_at), "Versão restaurada.");
    if (ok !== false) onClose();
  }
  return (
    <Sheet open onClose={onClose} title="Histórico de versões" wide>
      <p className="mb-3 text-xs text-muted">Guardamos até 50 versões anteriores (no máximo uma a cada 5 minutos de edição).</p>
      {isLoading ? <Loading /> : !versions.length ? <p className="text-sm text-muted">Ainda não há versões anteriores.</p> : (
        <ul className="space-y-2">
          {versions.map((v) => (
            <li key={v.id} className="rounded-lg border border-border p-2">
              <button className="w-full text-left" aria-expanded={sel === v.id} onClick={() => setSel(sel === v.id ? null : v.id)}>
                <span className="text-sm font-medium">{fmtDateTime(v.created_at)}</span>
                <span className="block truncate text-xs text-muted">{v.title || "Sem título"} · {v.content.length} caracteres</span>
              </button>
              {sel === v.id && (
                <>
                  <pre className="mt-2 max-h-72 overflow-auto whitespace-pre-wrap break-words rounded bg-subtle p-2 text-xs">{v.content}</pre>
                  <Button className="mt-2" size="sm" variant="secondary" onClick={() => restore(v)}>Restaurar esta versão</Button>
                </>
              )}
            </li>
          ))}
        </ul>
      )}
    </Sheet>
  );
}

export default function NotePage() {
  return (
    <Suspense fallback={<Loading />}>
      <Content />
    </Suspense>
  );
}
