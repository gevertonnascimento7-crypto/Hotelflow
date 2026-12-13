"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { useAction, useAuth } from "@/components/providers";
import { Button, Card, Field, Input, Textarea, Toggle } from "@/components/ui";
import { cn } from "@/lib/cn";
import { MODULES } from "@/lib/modules";
import type { ModuleKey, ProfileSettings } from "@/lib/types";

const STEPS = ["Você", "Objetivos", "Rotina", "Módulos"];

export default function OnboardingPage() {
  const { profile, updateProfile } = useAuth();
  const router = useRouter();
  const action = useAction();
  const [step, setStep] = useState(0);
  const [name, setName] = useState(profile?.display_name ?? "");
  const [ob, setOb] = useState<NonNullable<ProfileSettings["onboarding"]>>(profile?.settings?.onboarding ?? {});
  const [modules, setModules] = useState<Partial<Record<ModuleKey, boolean>>>(profile?.settings?.modules ?? {});
  const [busy, setBusy] = useState(false);
  const set = (k: keyof typeof ob, v: unknown) => setOb((x) => ({ ...x, [k]: v }));
  const langs = ob.languages ?? [];

  async function finish(skip = false) {
    setBusy(true);
    const ok = await action(() =>
      updateProfile({
        display_name: name.trim().slice(0, 80) || profile?.display_name || null,
        onboarded_at: new Date().toISOString(),
        settings: { ...(profile?.settings ?? {}), ...(skip ? {} : { onboarding: ob, modules }) },
      }),
    );
    setBusy(false);
    if (ok !== false) router.replace("/");
  }

  return (
    <div className="mx-auto max-w-lg py-8">
      <p className="text-sm text-muted">Configuração inicial · opcional</p>
      <h1 className="mt-1 text-2xl font-semibold tracking-tight">Bem-vindo(a) ao LifeOS</h1>
      <div className="my-5 flex gap-1.5">
        {STEPS.map((s, i) => (
          <div key={s} className={cn("h-1 flex-1 rounded-full", i <= step ? "bg-accent" : "bg-subtle")} />
        ))}
      </div>
      <Card className="space-y-4">
        {step === 0 && (
          <>
            <Field label="Como quer ser chamado(a)?" htmlFor="name">
              <Input id="name" value={name} maxLength={80} onChange={(e) => setName(e.target.value)} />
            </Field>
            <Field label="Idiomas que deseja aprender">
              <div className="flex gap-2">
                {[["en", "Inglês"], ["es", "Espanhol"]].map(([k, l]) => (
                  <button key={k} type="button" aria-pressed={langs.includes(k)} onClick={() => set("languages", langs.includes(k) ? langs.filter((x) => x !== k) : [...langs, k])}
                    className={cn("h-10 flex-1 rounded-xl text-sm font-medium", langs.includes(k) ? "bg-accent text-accent-fg" : "bg-subtle")}>{l}</button>
                ))}
              </div>
            </Field>
            <p className="text-xs text-muted">Nenhuma informação aqui é obrigatória. Você pode mudar tudo depois em Ajustes.</p>
          </>
        )}
        {step === 1 && (
          <>
            <Field label="Objetivos pessoais"><Textarea rows={2} value={ob.personal_goals ?? ""} onChange={(e) => set("personal_goals", e.target.value)} placeholder="Ex.: ter uma rotina organizada" /></Field>
            <Field label="Objetivos financeiros"><Textarea rows={2} value={ob.financial_goals ?? ""} onChange={(e) => set("financial_goals", e.target.value)} placeholder="Ex.: reserva de emergência, comprar uma moto" /></Field>
            <Field label="Objetivos profissionais"><Textarea rows={2} value={ob.professional_goals ?? ""} onChange={(e) => set("professional_goals", e.target.value)} placeholder="Ex.: promoção, falar inglês no trabalho" /></Field>
            <Field label="Objetivos físicos"><Textarea rows={2} value={ob.physical_goals ?? ""} onChange={(e) => set("physical_goals", e.target.value)} placeholder="Ex.: treinar 4x por semana" /></Field>
            <p className="text-xs text-muted">Depois, transforme-os em metas com prazo e indicadores na área Metas.</p>
          </>
        )}
        {step === 2 && (
          <Field label="Rotina de trabalho" hint="Os horários detalhados (escala, entrada e saída) são configurados em Carreira.">
            <Textarea rows={4} value={ob.work_routine ?? ""} onChange={(e) => set("work_routine", e.target.value)} placeholder="Ex.: recepção de hotel, escala 6x1, das 7h às 15h20" />
          </Field>
        )}
        {step === 3 && (
          <div>
            <p className="mb-2 text-sm text-muted">Quais módulos você quer usar? O painel inicial se adapta à sua escolha.</p>
            <div className="divide-y divide-border">
              {MODULES.map((m) => (
                <Toggle key={m.key} label={m.label} description={m.description} checked={modules[m.key] !== false} onChange={(v) => setModules((x) => ({ ...x, [m.key]: v }))} />
              ))}
            </div>
          </div>
        )}
      </Card>
      <div className="mt-4 flex items-center gap-2">
        <Button variant="ghost" onClick={() => finish(true)} disabled={busy}>Pular</Button>
        <div className="flex-1" />
        {step > 0 && <Button variant="outline" onClick={() => setStep(step - 1)}>Voltar</Button>}
        {step < STEPS.length - 1 ? <Button onClick={() => setStep(step + 1)}>Continuar</Button> : <Button loading={busy} onClick={() => finish(false)}>Começar</Button>}
      </div>
    </div>
  );
}
