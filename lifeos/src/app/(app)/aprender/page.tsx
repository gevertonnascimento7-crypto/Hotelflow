"use client";

import Link from "next/link";
import { Card, CardTitle, Loading, PageHeader, Progress, Stat } from "@/components/ui";
import { LANG_NAME, LESSONS } from "@/content/lessons";
import { useRows } from "@/lib/data";
import { addDays, fmtDuration, isoDateOf } from "@/lib/format";
import { useLifeData } from "@/lib/life-data";
import type { LanguageMistake } from "@/lib/types";
import { LearnNav } from "./nav";

export default function LearnPage() {
  const d = useLifeData();
  const { data: mistakes = [] } = useRows<LanguageMistake>("language_mistakes", { filters: [["reviewed", "eq", false]], select: "id,language" });
  if (d.loading) return <><PageHeader title="Aprender" /><Loading /></>;
  const due = d.cards.filter((c) => c.due_date <= d.today).length;
  const weekStudy = d.time.filter((t) => t.study_plan_id && isoDateOf(t.started_at) > addDays(d.today, -7)).reduce((s, t) => s + t.duration_sec, 0);
  return (
    <div>
      <PageHeader title="Aprender" />
      <LearnNav />
      <div className="space-y-3">
        <Card className="grid grid-cols-3 gap-3">
          <Stat label="Flashcards hoje" value={String(due)} />
          <Stat label="Erros a revisar" value={String(mistakes.length)} />
          <Stat label="Estudo em 7 dias" value={fmtDuration(weekStudy)} />
        </Card>
        {(["en", "es"] as const).map((l) => {
          const done = d.lessons.filter((x) => x.language === l);
          const total = LESSONS[l].length;
          const next = LESSONS[l].find((x) => !done.some((p) => p.lesson_key === x.key));
          return (
            <Card key={l}>
              <CardTitle action={<Link href={`/aprender/idiomas?l=${l}`} className="text-xs text-muted">Ver lições</Link>}>{LANG_NAME[l]}</CardTitle>
              <Progress value={(done.length / total) * 100} />
              <p className="mt-1 text-xs text-muted">{done.length} de {total} lições concluídas{done.length ? ` · média ${Math.round(done.reduce((s, x) => s + x.best_score, 0) / done.length)}%` : ""}</p>
              {next && <Link href={`/aprender/licao?l=${l}&k=${next.key}`} className="mt-3 block rounded-xl bg-accent-soft px-3 py-2 text-sm">Próxima: {next.title} <span className="text-xs text-muted">({next.level})</span></Link>}
            </Card>
          );
        })}
        <Card>
          <CardTitle>Planos de estudo ativos</CardTitle>
          {d.studies.filter((s) => s.status === "active").length ? d.studies.filter((s) => s.status === "active").map((s) => (
            <Link key={s.id} href={`/aprender/estudos?id=${s.id}`} className="block py-1 text-sm">{s.subject}</Link>
          )) : <p className="text-sm text-muted">Crie planos para faculdade, cursos, certificações ou programação em Estudos.</p>}
        </Card>
      </div>
    </div>
  );
}
