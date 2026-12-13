"use client";

import { Archive, Download, Folder as FolderIcon, FolderPlus, Pin, Plus, Search, Star } from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useMemo, useState } from "react";
import { EntitySheet, type FieldDef } from "@/components/entity-form";
import { useCrud } from "@/components/forms";
import { useAction } from "@/components/providers";
import { Badge, Button, Card, Empty, Fab, IconButton, Input, Loading, PageHeader, Select, Sheet } from "@/components/ui";
import { cn } from "@/lib/cn";
import { fetchRows, insertRow, useRows } from "@/lib/data";
import { fmtDateTime, fold, todayISO } from "@/lib/format";
import { NOTE_KIND, opts } from "@/lib/labels";
import type { Folder, Note, NoteLink } from "@/lib/types";


const NOTE_COLS = "id,user_id,title,content,kind,folder_id,tags,favorite,pinned,archived,url,project_id,created_at,updated_at";

function download(name: string, body: string, type: string) {
  const url = URL.createObjectURL(new Blob([body], { type }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function Content() {
  const router = useRouter();
  const params = useSearchParams();
  const action = useAction();
  const { data: notes = [], isLoading } = useRows<Note>("notes", { select: NOTE_COLS, order: [["pinned", false], ["updated_at", false]] });
  const { data: folders = [] } = useRows<Folder>("folders", { order: [["position"], ["name"]] });
  const [q, setQ] = useState(params.get("q") ?? "");
  const [folder, setFolder] = useState(params.get("pasta") ?? "");
  const [kind, setKind] = useState("");
  const [tag, setTag] = useState(params.get("tag") ?? "");
  const [view, setView] = useState<"all" | "fav" | "archived">("all");
  const [folderSheet, setFolderSheet] = useState(false);

  const tags = useMemo(() => {
    const count = new Map<string, number>();
    for (const n of notes) if (!n.archived) for (const t of n.tags) count.set(t, (count.get(t) ?? 0) + 1);
    return Array.from(count.entries()).sort((a, b) => b[1] - a[1]);
  }, [notes]);

  const terms = fold(q).split(/\s+/).filter(Boolean);
  const list = notes.filter((n) => {
    if (view === "archived" ? !n.archived : n.archived) return false;
    if (view === "fav" && !n.favorite) return false;
    if (folder && (folder === "none" ? n.folder_id : n.folder_id !== folder)) return false;
    if (kind && n.kind !== kind) return false;
    if (tag && !n.tags.includes(tag)) return false;
    if (terms.length) {
      const hay = fold(`${n.title} ${n.content} ${n.tags.join(" ")}`);
      return terms.every((t) => hay.includes(t));
    }
    return true;
  });

  async function create() {
    const n = await action(() => insertRow<Note>("notes", { title: "", content: "", kind: kind || "note", folder_id: folder && folder !== "none" ? folder : null, tags: tag ? [tag] : [] }));
    if (n) router.push(`/cerebro/${n.id}?editar=1`);
  }

  async function exportAll() {
    await action(async () => {
      const links = await fetchRows<NoteLink>("note_links");
      const data = { exportado_em: new Date().toISOString(), pastas: folders, anotacoes: notes, conexoes: links.map((l) => ({ de: l.from_note_id, para: l.to_note_id })) };
      download(`segundo-cerebro-${todayISO()}.json`, JSON.stringify(data, null, 2), "application/json");
    }, "Exportação gerada no seu aparelho.");
  }

  const folderName = (id: string | null) => folders.find((f) => f.id === id)?.name;

  return (
    <div>
      <PageHeader
        title="Segundo cérebro"
        subtitle={`${notes.filter((n) => !n.archived).length} anotações`}
        actions={
          <>
            <IconButton label="Pastas" onClick={() => setFolderSheet(true)}><FolderPlus className="size-5" /></IconButton>
            <IconButton label="Exportar tudo (JSON)" onClick={exportAll}><Download className="size-5" /></IconButton>
          </>
        }
      />
      <div className="relative mb-2">
        <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted" />
        <Input aria-label="Buscar anotações" type="search" placeholder="Buscar no título, texto e etiquetas" className="pl-9" value={q} onChange={(e) => setQ(e.target.value)} />
      </div>
      <div className="mb-2 grid grid-cols-2 gap-2">
        <Select aria-label="Pasta" value={folder} onChange={(e) => setFolder(e.target.value)}>
          <option value="">Todas as pastas</option>
          <option value="none">Sem pasta</option>
          {folders.map((f) => <option key={f.id} value={f.id}>{f.parent_id ? `${folderName(f.parent_id)} / ` : ""}{f.name}</option>)}
        </Select>
        <Select aria-label="Tipo" value={kind} onChange={(e) => setKind(e.target.value)}>
          <option value="">Todos os tipos</option>
          {opts(NOTE_KIND).map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
        </Select>
      </div>
      <div className="no-scrollbar -mx-4 mb-3 flex gap-1 overflow-x-auto px-4">
        {(["all", "fav", "archived"] as const).map((v) => (
          <button key={v} onClick={() => setView(v)} className={cn("shrink-0 rounded-full border px-3 py-1 text-xs", view === v ? "border-accent bg-accent-soft text-accent" : "border-border text-muted")} aria-pressed={view === v}>
            {v === "all" ? "Ativas" : v === "fav" ? "Favoritas" : "Arquivadas"}
          </button>
        ))}
        {tags.slice(0, 30).map(([t, c]) => (
          <button key={t} onClick={() => setTag(tag === t ? "" : t)} className={cn("shrink-0 rounded-full border px-3 py-1 text-xs", tag === t ? "border-accent bg-accent-soft text-accent" : "border-border text-muted")} aria-pressed={tag === t}>
            #{t} <span className="opacity-60">{c}</span>
          </button>
        ))}
      </div>

      {isLoading ? <Loading /> : !list.length ? (
        <Empty
          title={notes.length ? "Nada encontrado" : "Seu segundo cérebro está vazio"}
          text={notes.length ? "Ajuste a busca ou os filtros." : "Guarde ideias, aprendizados, resumos, links e procedimentos. Use [[título]] para ligar anotações."}
          action={!notes.length ? <Button onClick={create} icon={<Plus className="size-4" />}>Primeira anotação</Button> : undefined}
        />
      ) : (
        <div className="space-y-2">
          {list.map((n) => (
            <Link key={n.id} href={`/cerebro/${n.id}`} className="block">
              <Card className="py-3">
                <div className="flex items-start gap-2">
                  <div className="min-w-0 flex-1">
                    <p className="flex items-center gap-1 font-medium">
                      {n.pinned && <Pin className="size-3.5 shrink-0 text-accent" aria-label="Fixada" />}
                      {n.favorite && <Star className="size-3.5 shrink-0 fill-current text-warn" aria-label="Favorita" />}
                      {n.archived && <Archive className="size-3.5 shrink-0 text-muted" aria-label="Arquivada" />}
                      <span className="truncate">{n.title || "Sem título"}</span>
                    </p>
                    <p className="line-clamp-2 text-sm text-muted">{n.content.replace(/[#>*`[\]]/g, "").slice(0, 220) || "Vazia"}</p>
                    <div className="mt-1 flex flex-wrap items-center gap-1 text-xs text-muted">
                      <Badge>{NOTE_KIND[n.kind]}</Badge>
                      {n.folder_id && <span className="inline-flex items-center gap-0.5"><FolderIcon className="size-3" />{folderName(n.folder_id)}</span>}
                      {n.tags.slice(0, 4).map((t) => <span key={t}>#{t}</span>)}
                      <span>· {fmtDateTime(n.updated_at)}</span>
                    </div>
                  </div>
                </div>
              </Card>
            </Link>
          ))}
        </div>
      )}
      <Fab label="Anotação" icon={<Plus className="size-5" />} onClick={create} />
      <FoldersSheet open={folderSheet} onClose={() => setFolderSheet(false)} folders={folders} notes={notes} />
    </div>
  );
}

function FoldersSheet({ open, onClose, folders, notes }: { open: boolean; onClose: () => void; folders: Folder[]; notes: Note[] }) {
  const crud = useCrud("folders");
  const [edit, setEdit] = useState<Folder | null | undefined>();
  const fields: FieldDef[] = [
    { name: "name", label: "Nome da pasta", type: "text", required: true, maxLength: 80 },
    { name: "parent_id", label: "Dentro de", type: "select", options: folders.filter((f) => f.id !== edit?.id && !f.parent_id).map((f) => ({ value: f.id, label: f.name })), allowEmpty: "Nenhuma (principal)" },
    { name: "color", label: "Cor", type: "color" },
  ];
  return (
    <>
      <Sheet open={open && edit === undefined} onClose={onClose} title="Pastas">
        {!folders.length ? <p className="text-sm text-muted">Nenhuma pasta. Pastas ajudam a separar assuntos (trabalho, estudos, ideias…).</p> : (
          <ul className="divide-y divide-border">
            {folders.map((f) => (
              <li key={f.id}>
                <button className={cn("flex w-full items-center gap-2 py-2 text-left", f.parent_id && "pl-5")} onClick={() => setEdit(f)}>
                  <FolderIcon className="size-4" style={{ color: f.color }} />
                  <span className="flex-1 text-sm">{f.name}</span>
                  <span className="text-xs text-muted">{notes.filter((n) => n.folder_id === f.id).length}</span>
                </button>
              </li>
            ))}
          </ul>
        )}
        <Button className="mt-3" variant="secondary" icon={<Plus className="size-4" />} onClick={() => setEdit(null)}>Nova pasta</Button>
      </Sheet>
      <EntitySheet
        open={edit !== undefined}
        onClose={() => setEdit(undefined)}
        title={edit ? "Editar pasta" : "Nova pasta"}
        fields={fields}
        initial={edit ?? { color: "#64748b", position: folders.length }}
        onSubmit={(v) => crud.save(edit, v)}
        onDelete={edit ? () => crud.remove(edit.id, "esta pasta", "As anotações ficam, sem pasta. Subpastas também são excluídas.") : undefined}
      />
    </>
  );
}

export default function BrainPage() {
  return (
    <Suspense fallback={<Loading />}>
      <Content />
    </Suspense>
  );
}
