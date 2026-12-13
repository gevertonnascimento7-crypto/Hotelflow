"use client";

import { Mic, Volume2 } from "lucide-react";
import { useState } from "react";
import { useAction } from "@/components/providers";
import { Button, Card, CardTitle, Input, Notice, PageHeader, Segmented } from "@/components/ui";
import { SCENARIOS, type Scenario } from "@/content/scenarios";
import { similarity } from "@/lib/calc/srs";
import { cn } from "@/lib/cn";
import { insertRow } from "@/lib/data";
import { canListen, canSpeak, listen, speak } from "@/lib/speech";
import { LearnNav } from "../nav";

export default function ScenariosPage() {
  const [lang, setLang] = useState<"en" | "es">("en");
  const [active, setActive] = useState<Scenario | null>(null);
  return (
    <div>
      <PageHeader title="Situações de hotel" />
      <LearnNav />
      {active ? <Player scenario={active} onExit={() => setActive(null)} /> : (
        <div className="space-y-3">
          <Segmented value={lang} onChange={setLang} options={[{ value: "en", label: "Inglês" }, { value: "es", label: "Espanhol" }]} />
          {SCENARIOS.filter((s) => s.language === lang).map((s) => (
            <Card key={s.key} className="flex items-center justify-between">
              <div><p className="font-medium">{s.title}</p><p className="text-xs text-muted">{s.turns.length} falas</p></div>
              <Button size="sm" onClick={() => setActive(s)}>Praticar</Button>
            </Card>
          ))}
          <Notice>Simulação de treino com hóspedes fictícios. Você responde falando (se o navegador permitir) ou digitando, e sua resposta é comparada com respostas-modelo.</Notice>
        </div>
      )}
    </div>
  );
}

function Player({ scenario, onExit }: { scenario: Scenario; onExit: () => void }) {
  const action = useAction();
  const [i, setI] = useState(0);
  const [text, setText] = useState("");
  const [result, setResult] = useState<{ score: number; best: string } | null>(null);
  const [scores, setScores] = useState<number[]>([]);
  const [err, setErr] = useState<string | null>(null);
  const turn = scenario.turns[i];
  const lang = scenario.language;

  function check(answer: string) {
    const ranked = turn.models.map((m) => ({ m, s: similarity(answer, m) })).sort((a, b) => b.s - a.s);
    setResult({ score: ranked[0].s, best: ranked[0].m });
    setScores([...scores, ranked[0].s]);
    if (ranked[0].s < 60) void action(() => insertRow("language_mistakes", { language: lang, context: `Situação: ${scenario.title}`.slice(0, 120), prompt: turn.guest, expected: turn.models[0], answer: answer.slice(0, 500), explanation: turn.hint }));
  }
  if (!turn) {
    const avg = Math.round(scores.reduce((a, b) => a + b, 0) / Math.max(1, scores.length));
    return (
      <Card className="space-y-3 text-center">
        <p className="text-4xl font-semibold tabular">{avg}%</p>
        <p className="text-sm text-muted">Semelhança média com as respostas-modelo. Respostas diferentes também podem estar corretas: o importante é ser claro e educado.</p>
        <div className="flex justify-center gap-2"><Button variant="outline" onClick={() => { setI(0); setScores([]); setResult(null); }}>Repetir</Button><Button onClick={onExit}>Outras situações</Button></div>
      </Card>
    );
  }
  return (
    <div className="space-y-3">
      <Card>
        <CardTitle action={<Button size="sm" variant="ghost" onClick={onExit}>Sair</Button>}>{scenario.title} · {i + 1}/{scenario.turns.length}</CardTitle>
        <div className="rounded-xl bg-subtle p-3">
          <p className="text-xs text-muted">Hóspede</p>
          <p className="text-lg" lang={lang}>{turn.guest}</p>
          <p className="text-xs text-muted">{turn.guestPt}</p>
          {canSpeak() && <Button className="mt-2" size="sm" variant="ghost" icon={<Volume2 className="size-4" />} onClick={() => speak(turn.guest, lang)}>Ouvir</Button>}
        </div>
        <p className="mt-3 text-sm text-muted">Dica: {turn.hint}</p>
      </Card>
      {!result ? (
        <Card className="space-y-3">
          {canListen() && (
            <Button icon={<Mic className="size-4" />} onClick={async () => {
              setErr(null);
              try {
                const said = await listen(lang);
                if (said) { setText(said); check(said); }
              } catch (e) { setErr((e as Error).message); }
            }}>Responder falando</Button>
          )}
          <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); if (text.trim()) check(text); }}>
            <Input value={text} onChange={(e) => setText(e.target.value)} lang={lang} placeholder="Ou digite sua resposta" aria-label="Sua resposta" />
            <Button type="submit" variant="outline">Enviar</Button>
          </form>
          {err && <p className="text-sm text-bad">{err}</p>}
        </Card>
      ) : (
        <Card className="space-y-2">
          <p className="text-sm">Você: “{text}”</p>
          <p className={cn("text-sm font-medium", result.score >= 75 ? "text-good" : result.score >= 50 ? "text-warn" : "text-bad")}>{result.score}% parecido com o modelo</p>
          <p className="text-sm"><span className="text-muted">Modelo:</span> <span lang={lang}>{result.best}</span></p>
          {canSpeak() && <Button size="sm" variant="ghost" icon={<Volume2 className="size-4" />} onClick={() => speak(result.best, lang)}>Ouvir modelo</Button>}
          <Button onClick={() => { setI(i + 1); setResult(null); setText(""); }}>Próxima fala</Button>
        </Card>
      )}
    </div>
  );
}
