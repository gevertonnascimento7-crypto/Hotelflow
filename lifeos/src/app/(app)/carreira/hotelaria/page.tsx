"use client";

import { Volume2 } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { Card, CardTitle, Notice, PageHeader, Segmented } from "@/components/ui";
import { HOSPITALITY } from "@/content/hospitality";
import { canSpeak, speak, type Lang } from "@/lib/speech";
import { CareerNav } from "../nav";

export default function HospitalityPage() {
  const [lang, setLang] = useState<"en" | "es">("en");
  const [group, setGroup] = useState(HOSPITALITY[0].key);
  const g = HOSPITALITY.find((x) => x.key === group)!;
  const voice = canSpeak();
  return (
    <div>
      <PageHeader title="Hotelaria" />
      <CareerNav />
      <div className="space-y-3">
        <Segmented value={lang} onChange={setLang} options={[{ value: "en", label: "Inglês" }, { value: "es", label: "Espanhol" }]} />
        <div className="no-scrollbar -mx-4 overflow-x-auto px-4">
          <Segmented className="w-max" size="sm" value={group} onChange={setGroup} options={HOSPITALITY.map((x) => ({ value: x.key, label: x.title }))} />
        </div>
        <Card className="divide-y divide-border p-0">
          {g.phrases.map((p) => (
            <div key={p.pt} className="flex items-start gap-3 px-4 py-3">
              <div className="min-w-0 flex-1">
                <p className="text-sm font-medium" lang={lang}>{p[lang]}</p>
                <p className="text-xs text-muted">{p.pt}</p>
              </div>
              {voice && (
                <button className="rounded-lg p-2 text-muted hover:bg-subtle" aria-label="Ouvir pronúncia" onClick={() => speak(p[lang], lang as Lang)}>
                  <Volume2 className="size-4" />
                </button>
              )}
            </div>
          ))}
        </Card>
        {!voice && <Notice>Seu navegador não oferece leitura em voz alta.</Notice>}
        <Card>
          <CardTitle>Pratique com situações</CardTitle>
          <p className="text-sm text-muted">Simulações de check-in, reclamações e telefone com reconhecimento de fala estão em <Link className="underline" href="/aprender/situacoes">Aprender → Situações</Link>.</p>
        </Card>
        <p className="text-xs text-muted">A pronúncia usa as vozes instaladas no seu aparelho. Frases genéricas de atendimento; adapte às políticas do seu hotel.</p>
      </div>
    </div>
  );
}
