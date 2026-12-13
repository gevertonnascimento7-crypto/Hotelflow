"use client";

import { Shuffle, Volume2 } from "lucide-react";
import { useState } from "react";
import { useAction } from "@/components/providers";
import { Badge, Button, Card, Loading, Notice, PageHeader, Segmented, Textarea } from "@/components/ui";
import { cn } from "@/lib/cn";
import { INTERVIEW_QUESTIONS, type InterviewQuestion } from "@/content/interview";
import { insertRow, updateRow, useRows } from "@/lib/data";
import { canSpeak, speak } from "@/lib/speech";
import type { InterviewAnswer } from "@/lib/types";
import { CareerNav } from "../nav";

const GROUPS = { all: "Todas", geral: "Gerais", comportamental: "Comportamentais", hotelaria: "Hotelaria", idiomas: "Idiomas" } as const;

export default function InterviewPage() {
  const [group, setGroup] = useState<keyof typeof GROUPS>("all");
  const [practice, setPractice] = useState<InterviewQuestion | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const { data: answers = [], isLoading } = useRows<InterviewAnswer>("interview_answers", {});
  const list = INTERVIEW_QUESTIONS.filter((q) => group === "all" || q.group === group);
  const answered = answers.filter((a) => a.answer.trim()).length;
  return (
    <div>
      <PageHeader title="Entrevistas" />
      <CareerNav />
      <div className="space-y-3">
        <Card className="flex items-center justify-between">
          <p className="text-sm">{answered} de {INTERVIEW_QUESTIONS.length} respostas preparadas</p>
          <Button size="sm" icon={<Shuffle className="size-4" />} onClick={() => { const q = list[Math.floor(Math.random() * list.length)]; setPractice(q); setOpen(q.key); }}>Treinar</Button>
        </Card>
        <div className="no-scrollbar -mx-4 overflow-x-auto px-4"><Segmented className="w-max" size="sm" value={group} onChange={setGroup} options={Object.entries(GROUPS).map(([value, label]) => ({ value: value as keyof typeof GROUPS, label }))} /></div>
        {practice && <Notice>Modo treino: leia a pergunta em voz alta, responda falando por até 2 minutos e depois compare com sua resposta escrita.</Notice>}
        {isLoading ? <Loading /> : list.map((q) => (
          <QuestionCard key={q.key} q={q} answer={answers.find((a) => a.question_key === q.key)} open={open === q.key} onToggle={() => setOpen(open === q.key ? null : q.key)} highlight={practice?.key === q.key} />
        ))}
      </div>
    </div>
  );
}

function QuestionCard({ q, answer, open, onToggle, highlight }: { q: InterviewQuestion; answer?: InterviewAnswer; open: boolean; onToggle: () => void; highlight: boolean }) {
  const action = useAction();
  const [text, setText] = useState(answer?.answer ?? "");
  const [rating, setRating] = useState<number | null>(answer?.self_rating ?? null);
  const lang = q.group === "idiomas" ? (q.key.startsWith("spanish") ? "es" : "en") : "pt";
  async function save() {
    const row = { question_key: q.key, question: q.question, answer: text, self_rating: rating };
    await action(() => (answer ? updateRow("interview_answers", answer.id, row) : insertRow("interview_answers", row)), "Resposta salva.");
  }
  return (
    <Card className={cn("p-0", highlight && "ring-2 ring-accent")}>
      <button className="flex w-full items-start gap-2 p-4 text-left" onClick={onToggle} aria-expanded={open}>
        <span className="flex-1 text-sm font-medium">{q.question}</span>
        {answer?.answer.trim() ? <Badge tone="good">preparada</Badge> : null}
      </button>
      {open && (
        <div className="space-y-3 border-t border-border p-4">
          <p className="text-sm text-muted">💡 {q.tip}</p>
          {canSpeak() && <Button size="sm" variant="ghost" icon={<Volume2 className="size-4" />} onClick={() => speak(q.question, lang)}>Ouvir pergunta</Button>}
          <Textarea rows={5} value={text} onChange={(e) => setText(e.target.value)} placeholder="Escreva sua resposta (use exemplos reais)" maxLength={4000} aria-label="Sua resposta" />
          <div className="flex items-center gap-2 text-sm">
            <span className="text-muted">Segurança:</span>
            {[1, 2, 3, 4, 5].map((n) => <button key={n} onClick={() => setRating(n)} aria-label={`${n} de 5`} className={cn("size-7 rounded-full text-xs", rating && n <= rating ? "bg-accent text-accent-fg" : "bg-subtle")}>{n}</button>)}
          </div>
          <Button size="sm" onClick={save}>Salvar resposta</Button>
        </div>
      )}
    </Card>
  );
}
