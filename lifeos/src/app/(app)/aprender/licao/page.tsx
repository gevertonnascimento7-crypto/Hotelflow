"use client";

import { Check, Mic, Volume2, X } from "lucide-react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";
import { useAction } from "@/components/providers";
import { Button, Card, Empty, Input, Loading, Notice, PageHeader, Progress } from "@/components/ui";
import { LANG_NAME, LESSONS, type Exercise } from "@/content/lessons";
import { answerMatches, similarity } from "@/lib/calc/srs";
import { cn } from "@/lib/cn";
import { fetchRows, insertRow, insertRows, updateRow, useRows } from "@/lib/data";
import { todayISO } from "@/lib/format";
import { canListen, canSpeak, listen, speak } from "@/lib/speech";
import type { Flashcard, LessonProgress } from "@/lib/types";

interface Result {
  ok: boolean;
  answer: string;
  selfReported?: boolean;
}

function Content() {
  const params = useSearchParams();
  const lang = params.get("l") === "es" ? "es" : "en";
  const lesson = LESSONS[lang].find((l) => l.key === params.get("k"));
  const action = useAction();
  const [step, setStep] = useState(-1); // -1 = introdução
  const [results, setResults] = useState<Result[]>([]);
  const [saved, setSaved] = useState(false);
  const { data: progress = [] } = useRows<LessonProgress>("lesson_progress", { filters: [["language", "eq", lang]] });
  if (!lesson) return <><PageHeader title="Lição" back="/aprender/idiomas" /><Empty title="Lição não encontrada" text="Escolha uma lição na lista de idiomas." action={<Link href="/aprender/idiomas" className="text-accent">Ver lições de inglês e espanhol</Link>} /></>;
  const ex = lesson.exercises[step];
  const current = results[step];
  const finished = step >= lesson.exercises.length;
  const score = Math.round((results.filter((r) => r.ok).length / lesson.exercises.length) * 100);

  async function finish(all: Result[]) {
    const sc = Math.round((all.filter((r) => r.ok).length / lesson!.exercises.length) * 100);
    const prev = progress.find((p) => p.lesson_key === lesson!.key);
    await action(async () => {
      if (prev) await updateRow("lesson_progress", prev.id, { last_score: sc, best_score: Math.max(prev.best_score, sc), attempts: prev.attempts + 1, completed_at: new Date().toISOString() });
      else await insertRow("lesson_progress", { language: lang, lesson_key: lesson!.key, last_score: sc, best_score: sc, attempts: 1, completed_at: new Date().toISOString() });
      const wrong = lesson!.exercises.map((e, i) => [e, all[i]] as const).filter(([, r]) => !r.ok);
      if (wrong.length)
        await insertRows("language_mistakes", wrong.map(([e, r]) => ({ language: lang, context: lesson!.title.slice(0, 120), prompt: promptOf(e).slice(0, 500), expected: expectedOf(e).slice(0, 500), answer: r.answer.slice(0, 500) || null, explanation: "explanation" in e ? e.explanation ?? null : null })));
    });
    setSaved(true);
  }
  function answer(r: Result) {
    const next = [...results];
    next[step] = r;
    setResults(next);
  }
  function advance() {
    const n = step + 1;
    setStep(n);
    if (n >= lesson!.exercises.length && !saved) void finish(results);
  }
  async function addCards() {
    const deck = `${LANG_NAME[lang]} · ${lesson!.title}`.slice(0, 60);
    await action(async () => {
      const existing = await fetchRows<Flashcard>("flashcards", { filters: [["deck", "eq", deck]], select: "id,front" });
      const rows = lesson!.vocab.filter((v) => !existing.some((e) => e.front === v.term)).map((v) => ({ deck, language: lang, front: v.term, back: v.meaning, due_date: todayISO() }));
      if (rows.length) await insertRows("flashcards", rows);
      return rows.length;
    }, "Vocabulário adicionado aos flashcards.");
  }

  return (
    <div>
      <PageHeader title={lesson.title} subtitle={`${LANG_NAME[lang]} · ${lesson.level}`} back={`/aprender/idiomas?l=${lang}`} />
      {step >= 0 && !finished && <Progress className="mb-3" value={(step / lesson.exercises.length) * 100} />}
      {step === -1 && (
        <div className="space-y-3">
          <Card><p className="text-sm">{lesson.intro}</p></Card>
          <Card className="divide-y divide-border p-0">
            {lesson.vocab.map((v) => (
              <div key={v.term} className="flex items-center gap-3 px-4 py-2.5">
                <span className="flex-1"><span className="block text-sm font-medium" lang={lang}>{v.term}</span><span className="text-xs text-muted">{v.meaning}</span></span>
                {canSpeak() && <button aria-label="Ouvir" className="p-2 text-muted" onClick={() => speak(v.term, lang)}><Volume2 className="size-4" /></button>}
              </div>
            ))}
          </Card>
          <div className="flex gap-2"><Button onClick={() => setStep(0)}>Começar exercícios</Button><Button variant="outline" onClick={addCards}>Criar flashcards</Button></div>
        </div>
      )}
      {ex && !finished && (
        <Card>
          <ExerciseView key={step} ex={ex} lang={lang} result={current} onAnswer={answer} />
          {current && (
            <div className={cn("mt-4 rounded-xl p-3 text-sm", current.ok ? "bg-good/10" : "bg-bad/10")}>
              <p className="flex items-center gap-1 font-medium">{current.ok ? <><Check className="size-4 text-good" />{current.selfReported ? "Marcado como praticado" : "Correto!"}</> : <><X className="size-4 text-bad" />Resposta esperada:</>}</p>
              {!current.ok && <p lang={lang}>{expectedOf(ex)}</p>}
              {"explanation" in ex && ex.explanation && <p className="mt-1 text-muted">{ex.explanation}</p>}
              <Button className="mt-3" onClick={advance}>{step + 1 < lesson.exercises.length ? "Continuar" : "Ver resultado"}</Button>
            </div>
          )}
        </Card>
      )}
      {finished && (
        <Card className="space-y-3 text-center">
          <p className="text-4xl font-semibold tabular">{score}%</p>
          <p className="text-sm text-muted">{results.filter((r) => r.ok).length} de {lesson.exercises.length} corretas{results.some((r) => r.selfReported) ? " (inclui fala autoavaliada)" : ""}. {results.some((r) => !r.ok) ? "Os erros foram salvos em “Meus erros” para revisão." : ""}</p>
          <div className="flex justify-center gap-2">
            <Button variant="outline" onClick={() => { setResults([]); setSaved(false); setStep(0); }}>Refazer</Button>
            <Button variant="outline" onClick={addCards}>Criar flashcards</Button>
            <Link href={`/aprender/idiomas?l=${lang}`}><Button>Outras lições</Button></Link>
          </div>
        </Card>
      )}
    </div>
  );
}

function promptOf(e: Exercise) {
  return e.type === "choice" || e.type === "translate" ? e.prompt : e.type === "listen" ? "(ditado) " + e.text : "(fala) " + e.text;
}
function expectedOf(e: Exercise) {
  return e.type === "choice" ? e.options[e.answer] : e.type === "translate" ? e.accepted[0] : e.text;
}

function ExerciseView({ ex, lang, result, onAnswer }: { ex: Exercise; lang: "en" | "es"; result?: Result; onAnswer: (r: Result) => void }) {
  const [text, setText] = useState("");
  const [heard, setHeard] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const locked = !!result;
  if (ex.type === "choice")
    return (
      <div className="space-y-2">
        <p className="font-medium">{ex.prompt}</p>
        {ex.options.map((o, i) => (
          <button key={o} disabled={locked} onClick={() => onAnswer({ ok: i === ex.answer, answer: o })} className={cn("block w-full rounded-xl border border-border px-4 py-3 text-left text-sm", locked && i === ex.answer && "border-good bg-good/10", locked && result?.answer === o && i !== ex.answer && "border-bad bg-bad/10")}>{o}</button>
        ))}
      </div>
    );
  if (ex.type === "translate" || ex.type === "listen") {
    const accepted = ex.type === "translate" ? ex.accepted : [ex.text, ...(ex.accepted ?? [])];
    return (
      <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); if (!locked && text.trim()) onAnswer({ ok: answerMatches(text, accepted), answer: text }); }}>
        {ex.type === "translate" ? <p className="font-medium">Traduza: {ex.prompt}</p> : (
          <>
            <p className="font-medium">Escute e escreva o que ouviu</p>
            {canSpeak() ? <Button type="button" variant="outline" icon={<Volume2 className="size-4" />} onClick={() => speak(ex.text, lang, 0.85)}>Ouvir</Button> : <Notice>Leitura em voz alta indisponível: escreva a frase “{ex.text}”.</Notice>}
          </>
        )}
        <Input value={text} onChange={(e) => setText(e.target.value)} disabled={locked} lang={lang} autoCapitalize="sentences" placeholder="Sua resposta" aria-label="Sua resposta" />
        {!locked && <Button type="submit">Verificar</Button>}
      </form>
    );
  }
  return (
    <div className="space-y-3">
      <p className="font-medium">Fale em voz alta:</p>
      <p className="text-lg" lang={lang}>{ex.text}</p>
      <p className="text-xs text-muted">{ex.meaning}</p>
      <div className="flex flex-wrap gap-2">
        {canSpeak() && <Button variant="outline" icon={<Volume2 className="size-4" />} onClick={() => speak(ex.text, lang, 0.85)}>Ouvir modelo</Button>}
        {canListen() && !locked && (
          <Button icon={<Mic className="size-4" />} onClick={async () => {
            setErr(null);
            try {
              const said = await listen(lang);
              setHeard(said);
              if (said) onAnswer({ ok: similarity(said, ex.text) >= 75, answer: said });
            } catch (e) {
              setErr((e as Error).message);
            }
          }}>Falar</Button>
        )}
        {!locked && <Button variant="ghost" onClick={() => onAnswer({ ok: true, answer: "", selfReported: true })}>Pratiquei em voz alta</Button>}
      </div>
      {heard !== null && <p className="text-sm">Ouvi: “{heard || "…"}” {heard && <span className="text-muted">({similarity(heard, ex.text)}% parecido)</span>}</p>}
      {err && <p className="text-sm text-bad">{err}</p>}
      {canListen() && <p className="text-xs text-muted">O reconhecimento de voz usa o serviço do próprio navegador (no Android, do Google). Só é ativado quando você toca em “Falar”.</p>}
    </div>
  );
}

export default function LessonPage() {
  return <Suspense fallback={<Loading />}><Content /></Suspense>;
}
