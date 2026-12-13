"use client";

import { Check, RotateCcw, Trash2 } from "lucide-react";
import { useState } from "react";
import { useAction } from "@/components/providers";
import { Card, Empty, IconButton, Loading, PageHeader, Segmented } from "@/components/ui";
import { cn } from "@/lib/cn";
import { deleteRow, updateRow, useRows } from "@/lib/data";
import { fmtDate, isoDateOf } from "@/lib/format";
import type { LanguageMistake } from "@/lib/types";
import { LearnNav } from "../nav";

export default function MistakesPage() {
  const action = useAction();
  const [show, setShow] = useState<"open" | "reviewed">("open");
  const [lang, setLang] = useState<"all" | "en" | "es">("all");
  const { data = [], isLoading } = useRows<LanguageMistake>("language_mistakes", { order: [["created_at", false]] });
  const list = data.filter((m) => (show === "open" ? !m.reviewed : m.reviewed) && (lang === "all" || m.language === lang));
  return (
    <div>
      <PageHeader title="Meus erros" />
      <LearnNav />
      <div className="space-y-2">
        <Segmented value={show} onChange={setShow} options={[{ value: "open", label: `A revisar (${data.filter((m) => !m.reviewed).length})` }, { value: "reviewed", label: "Revisados" }]} />
        <Segmented size="sm" value={lang} onChange={setLang} options={[{ value: "all", label: "Todos" }, { value: "en", label: "Inglês" }, { value: "es", label: "Espanhol" }]} />
      </div>
      {isLoading ? <Loading /> : !list.length ? <Empty title={show === "open" ? "Nenhum erro pendente" : "Nada revisado ainda"} text="Erros das lições e situações aparecem aqui automaticamente." /> : (
        <div className="mt-3 space-y-2">
          {list.map((m) => (
            <Card key={m.id} className={cn(m.reviewed && "opacity-70")}>
              <p className="text-xs text-muted">{m.context ?? (m.language === "en" ? "Inglês" : "Espanhol")} · {fmtDate(isoDateOf(m.created_at))}</p>
              <p className="mt-1 text-sm">{m.prompt}</p>
              {m.answer && <p className="text-sm text-bad">Você: {m.answer}</p>}
              <p className="text-sm text-good">Certo: <span lang={m.language}>{m.expected}</span></p>
              {m.explanation && <p className="mt-1 text-xs text-muted">{m.explanation}</p>}
              <div className="mt-2 flex justify-end gap-1">
                <IconButton label={m.reviewed ? "Marcar para revisar" : "Marcar como revisado"} onClick={() => action(() => updateRow("language_mistakes", m.id, { reviewed: !m.reviewed }))}>{m.reviewed ? <RotateCcw className="size-4" /> : <Check className="size-4" />}</IconButton>
                <IconButton label="Excluir" onClick={() => action(() => deleteRow("language_mistakes", m.id))}><Trash2 className="size-4" /></IconButton>
              </div>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
