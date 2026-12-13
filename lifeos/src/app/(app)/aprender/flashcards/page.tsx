"use client";

import { Plus, Volume2 } from "lucide-react";
import { useMemo, useState } from "react";
import { EntitySheet, type FieldDef } from "@/components/entity-form";
import { useCrud } from "@/components/forms";
import { useAction } from "@/components/providers";
import { Badge, Button, Card, Empty, Fab, Loading, PageHeader } from "@/components/ui";
import { review } from "@/lib/calc/srs";
import { updateRow, useRows } from "@/lib/data";
import { fmtDate, todayISO } from "@/lib/format";
import { canSpeak, speak } from "@/lib/speech";
import type { Flashcard } from "@/lib/types";
import { LearnNav } from "../nav";

const FIELDS: FieldDef[] = [
  { name: "deck", label: "Baralho", type: "text", required: true, maxLength: 60 },
  { name: "language", label: "Idioma da frente", type: "select", options: [{ value: "en", label: "Inglês" }, { value: "es", label: "Espanhol" }, { value: "pt", label: "Português" }], allowEmpty: "Outro", half: true },
  { name: "front", label: "Frente", type: "textarea", required: true, maxLength: 500, rows: 2 },
  { name: "back", label: "Verso", type: "textarea", required: true, maxLength: 1000, rows: 2 },
  { name: "example", label: "Exemplo", type: "textarea", maxLength: 1000, rows: 2 },
];

export default function FlashcardsPage() {
  const today = todayISO();
  const action = useAction();
  const crud = useCrud("flashcards");
  const [deck, setDeck] = useState<string | null>(null);
  const [session, setSession] = useState<string[] | null>(null);
  const [flip, setFlip] = useState(false);
  const [edit, setEdit] = useState<Flashcard | null | undefined>();
  const { data: cards = [], isLoading } = useRows<Flashcard>("flashcards", { order: [["due_date"], ["created_at"]] });
  const decks = useMemo(() => [...new Set(cards.map((c) => c.deck))].sort(), [cards]);
  const due = cards.filter((c) => c.due_date <= today && (!deck || c.deck === deck));
  const current = session ? cards.find((c) => c.id === session[0]) : null;

  async function grade(g: 0 | 3 | 4 | 5) {
    if (!current || !session) return;
    const next = review(current, g, today);
    await action(() => updateRow("flashcards", current.id, { ...next, last_reviewed_at: new Date().toISOString() }));
    const rest = session.slice(1);
    setSession(g === 0 ? [...rest, current.id] : rest); // errou: volta para o fim da sessão
    setFlip(false);
  }

  if (isLoading) return <><PageHeader title="Flashcards" /><Loading /></>;
  if (session) {
    if (!current) return (
      <div><PageHeader title="Revisão concluída" /><Card className="text-center"><p className="mb-3 text-sm text-muted">Nada mais para hoje nesta seleção. 🎉</p><Button onClick={() => setSession(null)}>Voltar</Button></Card></div>
    );
    const lang = current.language && current.language !== "pt" ? current.language : current.language === "pt" ? "pt" : null;
    return (
      <div>
        <PageHeader title="Revisão" subtitle={`${session.length} restante(s)`} actions={<Button size="sm" variant="ghost" onClick={() => setSession(null)}>Sair</Button>} />
        <Card className="min-h-56 text-center">
          <p className="text-xs text-muted">{current.deck}</p>
          <p className="mt-6 text-2xl font-medium" lang={lang ?? undefined}>{current.front}</p>
          {lang && canSpeak() && <button aria-label="Ouvir" className="mt-2 p-2 text-muted" onClick={() => speak(current.front, lang)}><Volume2 className="mx-auto size-5" /></button>}
          {flip ? (
            <div className="mt-6 border-t border-border pt-6">
              <p className="text-lg">{current.back}</p>
              {current.example && <p className="mt-2 text-sm text-muted">{current.example}</p>}
            </div>
          ) : <Button className="mt-8" onClick={() => setFlip(true)}>Mostrar resposta</Button>}
        </Card>
        {flip && (
          <div className="mt-3 grid grid-cols-4 gap-2">
            <Button variant="outline" className="text-bad" onClick={() => grade(0)}>Errei</Button>
            <Button variant="outline" onClick={() => grade(3)}>Difícil</Button>
            <Button variant="outline" onClick={() => grade(4)}>Bom</Button>
            <Button variant="outline" className="text-good" onClick={() => grade(5)}>Fácil</Button>
          </div>
        )}
        <p className="mt-3 text-center text-xs text-muted">Repetição espaçada: quanto mais fácil, mais tempo até a próxima revisão.</p>
      </div>
    );
  }
  return (
    <div>
      <PageHeader title="Flashcards" />
      <LearnNav />
      <Card className="flex items-center justify-between">
        <div><p className="text-2xl font-semibold tabular">{due.length}</p><p className="text-xs text-muted">para revisar hoje{deck ? ` em “${deck}”` : ""} · ~{Math.ceil(due.length / 4)} min</p></div>
        <Button disabled={!due.length} onClick={() => { setSession(due.slice(0, 50).map((c) => c.id)); setFlip(false); }}>Revisar</Button>
      </Card>
      {!cards.length ? <Empty title="Nenhum flashcard" text="Crie cartões manualmente ou a partir do vocabulário das lições." /> : (
        <>
          <div className="no-scrollbar -mx-4 my-3 flex gap-1.5 overflow-x-auto px-4">
            <button onClick={() => setDeck(null)} className={`shrink-0 rounded-full px-3 py-1.5 text-sm ${!deck ? "bg-fg text-bg" : "bg-subtle text-muted"}`}>Todos</button>
            {decks.map((d) => <button key={d} onClick={() => setDeck(d)} className={`shrink-0 rounded-full px-3 py-1.5 text-sm ${deck === d ? "bg-fg text-bg" : "bg-subtle text-muted"}`}>{d} <span className="text-xs opacity-70">{cards.filter((c) => c.deck === d).length}</span></button>)}
          </div>
          <Card className="divide-y divide-border p-0">
            {cards.filter((c) => !deck || c.deck === deck).map((c) => (
              <button key={c.id} onClick={() => setEdit(c)} className="flex w-full items-center gap-3 px-4 py-2.5 text-left">
                <span className="min-w-0 flex-1"><span className="block truncate text-sm">{c.front}</span><span className="block truncate text-xs text-muted">{c.back}</span></span>
                {c.due_date <= today ? <Badge tone="accent">hoje</Badge> : <span className="text-xs text-muted">{fmtDate(c.due_date)}</span>}
              </button>
            ))}
          </Card>
        </>
      )}
      <Fab label="Cartão" icon={<Plus className="size-5" />} onClick={() => setEdit(null)} />
      <EntitySheet open={edit !== undefined} onClose={() => setEdit(undefined)} title={edit ? "Editar cartão" : "Novo cartão"} fields={FIELDS}
        initial={edit ?? { deck: deck ?? "Geral", language: "en" }}
        onSubmit={(v) => crud.save(edit, edit ? v : { ...v, due_date: today })}
        onDelete={edit ? () => crud.remove(edit.id, "o cartão") : undefined} />
    </div>
  );
}
