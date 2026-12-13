"use client";

import { Bot, Cpu, Send, Shield, Sparkles } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { useAuth, useToast } from "@/components/providers";
import { Badge, Button, Card, CardTitle, IconButton, Input, Loading, Notice, PageHeader, Sheet, Toggle } from "@/components/ui";
import { answer, contextSummary, EXAMPLE_QUESTIONS, suggestions, type Answer } from "@/lib/assistant/engine";
import { cn } from "@/lib/cn";
import { useOnline } from "@/lib/hooks";
import { useLifeData } from "@/lib/life-data";
import { MODULES } from "@/lib/modules";
import { getSupabase } from "@/lib/supabase";
import type { ModuleKey } from "@/lib/types";

const CONSENT_MODULES: ModuleKey[] = ["finance", "productivity", "habits", "goals", "career", "health", "learning", "opportunities", "projects"];

type Msg =
  | { id: number; role: "user"; text: string }
  | { id: number; role: "local"; answer: Answer }
  | { id: number; role: "ai"; text: string; model?: string }
  | { id: number; role: "error"; text: string };

const AI_ERRORS: Record<string, string> = {
  not_configured: "A IA externa não está configurada no servidor.",
  unauthorized: "Sua sessão expirou. Entre novamente.",
  rate_limited: "Limite de perguntas à IA atingido nesta hora. Use o assistente local ou tente mais tarde.",
  ai_rate_limited: "O serviço de IA está ocupado. Tente em alguns minutos.",
  ai_auth: "A chave da IA configurada no servidor é inválida.",
};

const NATURE: Record<Answer["nature"], string> = { registrado: "Dados registrados", estimativa: "Estimativa", "sugestão": "Sugestão", misto: "Dados + estimativas" };

export default function AssistantPage() {
  const { settings, updateSettings } = useAuth();
  const toast = useToast();
  const online = useOnline();
  const d = useLifeData();
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [q, setQ] = useState("");
  const [useAi, setUseAi] = useState(false);
  const [busy, setBusy] = useState(false);
  const [perms, setPerms] = useState(false);
  const [ai, setAi] = useState<{ configured: boolean; model: string | null } | null>(null);
  const endRef = useRef<HTMLDivElement>(null);
  const consent = settings.assistant?.consent ?? {};
  const aiEnabled = !!settings.assistant?.ai_enabled && !!ai?.configured;
  const anyConsent = CONSENT_MODULES.some((m) => consent[m]);

  useEffect(() => {
    let alive = true;
    fetch("/api/assistant", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : { configured: false, model: null }))
      .then((j) => alive && setAi(j))
      .catch(() => alive && setAi({ configured: false, model: null }));
    return () => {
      alive = false;
    };
  }, []);
  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [msgs]);

  const nextId = () => Date.now() + Math.random();

  async function ask(text: string) {
    const question = text.trim();
    if (!question || busy) return;
    setQ("");
    const userMsg: Msg = { id: nextId(), role: "user", text: question };
    setMsgs((m) => [...m, userMsg]);
    if (!(useAi && aiEnabled)) {
      setMsgs((m) => [...m, { id: nextId(), role: "local", answer: answer(question, d, settings) }]);
      return;
    }
    if (!online) {
      setMsgs((m) => [...m, { id: nextId(), role: "error", text: "Sem conexão: respondendo com o assistente local." }, { id: nextId(), role: "local", answer: answer(question, d, settings) }]);
      return;
    }
    setBusy(true);
    try {
      const { data } = await getSupabase().auth.getSession();
      const history = msgs
        .filter((m): m is Extract<Msg, { role: "user" | "ai" }> => m.role === "user" || m.role === "ai")
        .slice(-6)
        .map((m) => ({ role: m.role === "ai" ? "assistant" : "user", text: m.text }));
      const res = await fetch("/api/assistant", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${data.session?.access_token ?? ""}` },
        body: JSON.stringify({ question, context: contextSummary(d, settings), history }),
      });
      const j = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(AI_ERRORS[j.error] ?? "A IA não respondeu agora. Use o assistente local ou tente novamente.");
      setMsgs((m) => [...m, { id: nextId(), role: "ai", text: j.text + (j.truncated ? "\n\n(resposta cortada por tamanho)" : ""), model: j.model }]);
    } catch (e) {
      setMsgs((m) => [...m, { id: nextId(), role: "error", text: e instanceof Error ? e.message : "Erro ao consultar a IA." }]);
    } finally {
      setBusy(false);
    }
  }

  async function setConsent(mod: ModuleKey, v: boolean) {
    await updateSettings({ assistant: { ...settings.assistant, consent: { ...consent, [mod]: v } } });
  }

  if (d.loading) return <Loading />;
  const tips = suggestions(d, settings).slice(0, 4);

  return (
    <div className="flex min-h-[calc(100dvh-10rem)] flex-col">
      <PageHeader
        title="Life Assistant"
        subtitle={useAi && aiEnabled ? `IA externa ativa${ai?.model ? ` · ${ai.model}` : ""}` : "Assistente local · seus dados não saem do app"}
        actions={<IconButton label="Permissões" onClick={() => setPerms(true)}><Shield className="size-5" /></IconButton>}
      />

      {!anyConsent && (
        <Notice tone="warn">
          O assistente só consulta módulos que você autorizar. <button className="underline" onClick={() => setPerms(true)}>Escolher módulos</button>
        </Notice>
      )}

      {aiEnabled && (
        <div className="mb-3 flex items-center justify-between rounded-xl border border-border px-3 py-2">
          <span className="flex items-center gap-2 text-sm">{useAi ? <Sparkles className="size-4 text-accent" /> : <Cpu className="size-4 text-muted" />}{useAi ? "Usando IA externa (Anthropic)" : "Usando assistente local"}</span>
          <Toggle checked={useAi} onChange={setUseAi} label={<span className="sr-only">Usar IA externa</span>} />
        </div>
      )}

      {!msgs.length ? (
        <div className="space-y-3">
          {tips.length > 0 && (
            <Card>
              <CardTitle>Observações de hoje</CardTitle>
              <ul className="space-y-1.5">
                {tips.map((s) => (
                  <li key={s.id}><Link href={s.href} className={cn("text-sm", s.level === "warn" ? "text-warn" : s.level === "good" ? "text-good" : "")}>{s.text}</Link></li>
                ))}
              </ul>
            </Card>
          )}
          <Card>
            <CardTitle>Pergunte, por exemplo</CardTitle>
            <div className="flex flex-wrap gap-2">
              {EXAMPLE_QUESTIONS.slice(0, 10).map((x) => (
                <button key={x} onClick={() => ask(x)} className="rounded-full border border-border px-3 py-1.5 text-left text-xs hover:bg-subtle">{x}</button>
              ))}
            </div>
          </Card>
          <p className="px-1 text-xs text-muted">
            O assistente local usa regras e cálculos sobre o que você cadastrou — não é inteligência artificial. {ai?.configured ? "A IA externa é opcional e só é usada se você ativar nas permissões." : "A IA externa não está configurada; o app funciona normalmente sem ela."}
          </p>
        </div>
      ) : (
        <div className="flex-1 space-y-3" aria-live="polite">
          {msgs.map((m) => <Bubble key={m.id} m={m} onConsent={() => setPerms(true)} />)}
          {busy && <div className="flex items-center gap-2 text-sm text-muted"><Sparkles className="size-4 animate-pulse" />Consultando a IA…</div>}
          <div ref={endRef} />
        </div>
      )}

      <form
        className="sticky bottom-20 mt-4 flex gap-2 rounded-2xl bg-bg/90 py-2 backdrop-blur md:bottom-2"
        onSubmit={(e) => {
          e.preventDefault();
          void ask(q);
        }}
      >
        <Input aria-label="Sua pergunta" placeholder="Pergunte sobre sua vida no LifeOS…" value={q} onChange={(e) => setQ(e.target.value)} maxLength={1000} />
        <Button type="submit" aria-label="Enviar" icon={<Send className="size-4" />} loading={busy} disabled={!q.trim()} />
      </form>

      <Sheet open={perms} onClose={() => setPerms(false)} title="Permissões do assistente">
        <p className="mb-3 text-sm text-muted">Escolha o que o assistente pode consultar. Desligado = o módulo é ignorado nas respostas.</p>
        <div className="space-y-1">
          {CONSENT_MODULES.map((k) => {
            const mod = MODULES.find((x) => x.key === k)!;
            return <Toggle key={k} checked={!!consent[k]} onChange={(v) => setConsent(k, v)} label={mod.label} description={mod.description} />;
          })}
        </div>
        <div className="mt-4 border-t border-border pt-4">
          <p className="mb-1 flex items-center gap-2 text-sm font-medium"><Bot className="size-4" />IA externa (opcional)</p>
          {ai?.configured ? (
            <>
              <p className="mb-2 text-xs text-muted">
                Ao ativar e usar a IA, sua pergunta e um <strong>resumo</strong> dos módulos autorizados acima (totais, títulos de tarefas e metas, nomes de hábitos e competências) são enviados ao serviço da Anthropic pelo servidor do app. Anotações, arquivos, fotos e documentos nunca são enviados. A IA não executa ações.
              </p>
              <Toggle
                checked={!!settings.assistant?.ai_enabled}
                onChange={async (v) => {
                  await updateSettings({ assistant: { ...settings.assistant, ai_enabled: v } });
                  if (!v) setUseAi(false);
                  toast(v ? "IA externa autorizada. Ative no seletor do chat quando quiser usar." : "IA externa desativada.");
                }}
                label="Autorizo o envio descrito acima"
              />
            </>
          ) : (
            <p className="text-xs text-muted">Não configurada. Para ativar, cadastre ANTHROPIC_API_KEY nas variáveis do servidor (veja DEPLOYMENT.md). É um serviço pago por uso; o app funciona sem ele.</p>
          )}
        </div>
      </Sheet>
    </div>
  );
}

function Bubble({ m, onConsent }: { m: Msg; onConsent: () => void }) {
  if (m.role === "user") return <div className="ml-auto max-w-[85%] rounded-2xl rounded-br-sm bg-accent px-3 py-2 text-sm text-accent-fg">{m.text}</div>;
  if (m.role === "error") return <Notice tone="warn">{m.text}</Notice>;
  if (m.role === "ai")
    return (
      <Card className="max-w-[95%] py-3">
        <p className="mb-1 flex items-center gap-1 text-xs text-muted"><Sparkles className="size-3.5" />Resposta da IA externa — confira os números no app</p>
        <p className="whitespace-pre-wrap break-words text-sm">{m.text}</p>
      </Card>
    );
  const a = m.answer;
  return (
    <Card className="max-w-[95%] py-3">
      <div className="mb-1 flex flex-wrap items-center gap-1"><span className="font-medium">{a.title}</span><Badge tone={a.nature === "registrado" ? "good" : a.nature === "estimativa" ? "warn" : "neutral"}>{NATURE[a.nature]}</Badge></div>
      {a.lines.map((l, i) => <p key={i} className="text-sm">{l}</p>)}
      {a.bullets?.length ? <ul className="mt-1 list-disc space-y-0.5 pl-5 text-sm">{a.bullets.map((b, i) => <li key={i}>{b}</li>)}</ul> : null}
      {a.needsConsent?.length ? <Button className="mt-2" size="sm" variant="secondary" onClick={onConsent}>Autorizar módulos</Button> : null}
      {a.links?.length ? <div className="mt-2 flex flex-wrap gap-2">{a.links.map((l) => <Link key={l.href + l.label} href={l.href} className="text-sm text-accent underline">{l.label}</Link>)}</div> : null}
      {a.sources.length ? <p className="mt-2 text-xs text-muted">Fontes: {a.sources.join(", ")} · assistente local</p> : null}
    </Card>
  );
}
