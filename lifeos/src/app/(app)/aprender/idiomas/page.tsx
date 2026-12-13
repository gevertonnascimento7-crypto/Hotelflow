"use client";

import { CheckCircle2 } from "lucide-react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";
import { Badge, Card, Loading, PageHeader, Segmented } from "@/components/ui";
import { LESSONS } from "@/content/lessons";
import { useRows } from "@/lib/data";
import type { LessonProgress } from "@/lib/types";
import { LearnNav } from "../nav";

function Content() {
  const params = useSearchParams();
  const [lang, setLang] = useState<"en" | "es">(params.get("l") === "es" ? "es" : "en");
  const { data: progress = [], isLoading } = useRows<LessonProgress>("lesson_progress", { filters: [["language", "eq", lang]] });
  return (
    <div>
      <PageHeader title="Lições" />
      <LearnNav />
      <Segmented value={lang} onChange={setLang} options={[{ value: "en", label: "Inglês" }, { value: "es", label: "Espanhol" }]} />
      {isLoading ? <Loading /> : (
        <div className="mt-3 space-y-2">
          {LESSONS[lang].map((l, i) => {
            const p = progress.find((x) => x.lesson_key === l.key);
            return (
              <Link key={l.key} href={`/aprender/licao?l=${lang}&k=${l.key}`}>
                <Card className="mb-2 flex items-center gap-3">
                  <span className="flex size-8 items-center justify-center rounded-full bg-subtle text-sm tabular">{p ? <CheckCircle2 className="size-5 text-good" /> : i + 1}</span>
                  <span className="flex-1"><span className="block text-sm font-medium">{l.title}</span><span className="text-xs text-muted">{l.vocab.length} palavras · {l.exercises.length} exercícios</span></span>
                  <Badge>{l.level}</Badge>
                  {p && <span className="text-xs tabular text-muted">{p.best_score}%</span>}
                </Card>
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
}

export default function LessonsPage() {
  return <Suspense fallback={<Loading />}><Content /></Suspense>;
}
