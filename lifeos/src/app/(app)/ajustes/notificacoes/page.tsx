"use client";

import { useEffect, useState } from "react";
import { useAction, useAuth, useToast } from "@/components/providers";
import { Badge, Button, Card, CardTitle, Field, Input, Notice, PageHeader, Select, Toggle } from "@/components/ui";
import { rpc } from "@/lib/data";
import { disablePush, enableLocalNotifications, enablePush, pushSupported } from "@/lib/pwa";
import type { NotificationPrefs } from "@/lib/types";

type Key = "bills" | "tasks" | "events" | "habits" | "workouts" | "work" | "goals" | "projects" | "study";
const KINDS: { key: Key; label: string; description: string }[] = [
  { key: "bills", label: "Contas a vencer", description: "Contas pendentes perto do vencimento e atrasadas" },
  { key: "tasks", label: "Tarefas", description: "Tarefas com prazo hoje ou atrasadas e lembretes de tarefas" },
  { key: "events", label: "Compromissos", description: "Compromissos do dia" },
  { key: "habits", label: "Hábitos", description: "Hábitos do dia ainda não marcados" },
  { key: "workouts", label: "Treinos", description: "Dias de treino previstos no seu plano" },
  { key: "work", label: "Ponto e escala", description: "Lembrete de registrar o ponto em dia de trabalho" },
  { key: "goals", label: "Metas", description: "Prazos de metas se aproximando" },
  { key: "projects", label: "Projetos", description: "Prazos de projetos se aproximando" },
  { key: "study", label: "Estudos", description: "Revisões de flashcards pendentes" },
];

type PermState = NotificationPermission | "unsupported";

export default function NotificationSettingsPage() {
  const { settings, updateSettings } = useAuth();
  const action = useAction();
  const toast = useToast();
  const prefs: NotificationPrefs = settings.notifications ?? {};
  const [perm, setPerm] = useState<PermState>("default");
  const [hasSub, setHasSub] = useState(false);
  const [pushServer, setPushServer] = useState<boolean | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let alive = true;
    const p: PermState = typeof Notification === "undefined" ? "unsupported" : Notification.permission;
    queueMicrotask(() => alive && setPerm(p));
    if (pushSupported())
      navigator.serviceWorker.ready.then((r) => r.pushManager.getSubscription()).then((s) => alive && setHasSub(!!s)).catch(() => undefined);
    fetch("/api/push/key", { cache: "no-store" }).then((r) => r.json()).then((j) => alive && setPushServer(!!j.key)).catch(() => alive && setPushServer(false));
    return () => {
      alive = false;
    };
  }, []);

  const save = (patch: NotificationPrefs, msg?: string) => action(() => updateSettings({ notifications: { ...prefs, ...patch } }), msg);
  const sub = (k: Key) => (prefs[k] ?? {}) as { enabled?: boolean; days_before?: number; time?: string };

  async function turnOnPush() {
    setBusy(true);
    try {
      const r = await enablePush();
      if (r === "ok") {
        setHasSub(true);
        setPerm("granted");
        await save({ push: true }, "Notificações push ativadas neste aparelho.");
      } else if (r === "denied") {
        setPerm(typeof Notification === "undefined" ? "unsupported" : Notification.permission);
        toast("Permissão negada. Libere as notificações do site nas configurações do navegador.", "bad");
      } else if (r === "server") toast("O servidor ainda não tem as chaves de push (VAPID). Veja DEPLOYMENT.md.", "bad");
      else toast("Este navegador não suporta push. No iPhone, instale o app na Tela de Início primeiro.", "bad");
    } catch (e) {
      toast(e instanceof Error ? e.message : "Falha ao ativar push.", "bad");
    }
    setBusy(false);
  }
  async function turnOffPush() {
    setBusy(true);
    await action(async () => {
      await disablePush();
      setHasSub(false);
      await updateSettings({ notifications: { ...prefs, push: false } });
    }, "Push desativado neste aparelho.");
    setBusy(false);
  }

  return (
    <div>
      <PageHeader title="Notificações" back="/ajustes" />
      <div className="space-y-3">
        <Card>
          <Toggle checked={prefs.all_enabled !== false} onChange={(v) => save({ all_enabled: v })} label="Ativar lembretes" description="Desligado: nenhum aviso é criado (central, local ou push)." />
        </Card>

        <Card>
          <CardTitle>Como você é avisado</CardTitle>
          <ul className="space-y-3 text-sm">
            <li>
              <p className="font-medium">Central de notificações</p>
              <p className="text-xs text-muted">Sempre ativa: os avisos aparecem no sino do app.</p>
            </li>
            <li>
              <p className="flex items-center gap-2 font-medium">Avisos do sistema com o app aberto {perm === "granted" ? <Badge tone="good">permitido</Badge> : perm === "denied" ? <Badge tone="bad">bloqueado</Badge> : null}</p>
              <p className="text-xs text-muted">Lembretes de tarefas e compromissos verificados a cada minuto enquanto o LifeOS estiver aberto.</p>
              {perm === "default" && <Button className="mt-1" size="sm" variant="secondary" onClick={async () => setPerm((await enableLocalNotifications()) ? "granted" : Notification.permission)}>Permitir avisos</Button>}
              {perm === "denied" && <p className="mt-1 text-xs text-bad">Bloqueado no navegador: libere em Configurações do site → Notificações.</p>}
            </li>
            <li>
              <p className="flex items-center gap-2 font-medium">Push com o app fechado {hasSub ? <Badge tone="good">ativo neste aparelho</Badge> : null}</p>
              <p className="text-xs text-muted">
                Um resumo diário por volta das 7h (horário de Brasília/Bahia) com contas, tarefas, hábitos e prazos do dia. No plano gratuito da Vercel a verificação automática roda <strong>uma vez por dia</strong>; lembretes no minuto exato só funcionam com o app aberto.
              </p>
              {pushServer === false ? (
                <Notice tone="warn">Push não configurado no servidor (faltam as chaves VAPID e a chave de serviço). Veja DEPLOYMENT.md.</Notice>
              ) : !pushSupported() ? (
                <p className="mt-1 text-xs text-muted">Este navegador não suporta push. No iPhone, instale o app na Tela de Início (iOS 16.4+).</p>
              ) : hasSub ? (
                <Button className="mt-1" size="sm" variant="secondary" loading={busy} onClick={turnOffPush}>Desativar neste aparelho</Button>
              ) : (
                <Button className="mt-1" size="sm" loading={busy} disabled={pushServer === null} onClick={turnOnPush}>Ativar push neste aparelho</Button>
              )}
            </li>
          </ul>
        </Card>

        <Card>
          <CardTitle>O que avisar</CardTitle>
          {KINDS.map((k) => (
            <div key={k.key}>
              <Toggle checked={sub(k.key).enabled !== false} disabled={prefs.all_enabled === false} onChange={(v) => save({ [k.key]: { ...sub(k.key), enabled: v } })} label={k.label} description={k.description} />
              {sub(k.key).enabled !== false && prefs.all_enabled !== false && (k.key === "bills" || k.key === "goals" || k.key === "projects") && (
                <Field label="Avisar com antecedência de" className="mb-2 ml-1">
                  <Select value={String(sub(k.key).days_before ?? (k.key === "goals" ? 7 : 3))} onChange={(e) => save({ [k.key]: { ...sub(k.key), days_before: Number(e.target.value) } })}>
                    {[0, 1, 2, 3, 5, 7, 14, 30].map((n) => <option key={n} value={n}>{n === 0 ? "no dia" : `${n} dia${n > 1 ? "s" : ""}`}</option>)}
                  </Select>
                </Field>
              )}
              {sub(k.key).enabled !== false && prefs.all_enabled !== false && k.key === "habits" && (
                <Field label="Lembrar hábitos pendentes a partir de" className="mb-2 ml-1">
                  <Input type="time" value={sub("habits").time ?? "20:00"} onChange={(e) => e.target.value && save({ habits: { ...sub("habits"), time: e.target.value } })} />
                </Field>
              )}
            </div>
          ))}
          <Button className="mt-2" size="sm" variant="ghost" onClick={() => action(() => rpc("refresh_notifications"), "Avisos atualizados agora.")}>Gerar avisos agora</Button>
        </Card>
      </div>
    </div>
  );
}
