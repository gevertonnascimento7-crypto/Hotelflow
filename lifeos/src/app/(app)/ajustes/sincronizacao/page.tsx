"use client";

import { RefreshCw } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { useAction, useConfirm, useToast } from "@/components/providers";
import { Badge, Button, Card, CardTitle, Notice, PageHeader } from "@/components/ui";
import { discardFailed, listConflicts, listFailed, resolveConflict, retryFailed, syncOutbox, useOutbox, useSyncStatus, type ConflictEntry, type FailedEntry } from "@/lib/data";
import { errorMessage } from "@/lib/errors";
import { fmtDateTime } from "@/lib/format";
import { useOnline } from "@/lib/hooks";

const TABLE: Record<string, string> = {
  transactions: "Lançamento", tasks: "Tarefa", events: "Compromisso", habits: "Hábito", habit_logs: "Registro de hábito", notes: "Anotação",
  goals: "Meta", goal_progress: "Progresso de meta", projects: "Projeto", project_stages: "Etapa", meals: "Refeição", water_logs: "Água",
  workout_sessions: "Treino", workout_sets: "Série", work_logs: "Ponto", time_entries: "Tempo de foco", flashcards: "Flashcard", wishlist_items: "Compra",
};
const FIELD: Record<string, string> = {
  title: "Título", name: "Nome", description: "Descrição", amount: "Valor", date: "Data", status: "Situação", notes: "Observações", content: "Conteúdo",
  due_date: "Prazo", due_time: "Horário", priority: "Prioridade", category_id: "Categoria", account_id: "Conta", tags: "Etiquetas", done: "Concluída",
  start_at: "Início", end_at: "Fim", location: "Local", kind: "Tipo", target_value: "Valor-alvo", current_value: "Valor atual", deadline: "Prazo",
};
const OP = { insert: "criar", update: "alterar", delete: "excluir" } as const;
const IGNORE = new Set(["id", "user_id", "created_at", "updated_at", "search"]);

function title(r: Record<string, unknown> | null | undefined) {
  if (!r) return "";
  return String(r.title ?? r.name ?? r.description ?? r.label ?? "").slice(0, 80);
}
function fmt(v: unknown): string {
  if (v === null || v === undefined || v === "") return "—";
  if (typeof v === "boolean") return v ? "sim" : "não";
  if (typeof v === "object") return JSON.stringify(v).slice(0, 120);
  return String(v).slice(0, 160);
}

export default function SyncPage() {
  const status = useSyncStatus();
  const outbox = useOutbox();
  const online = useOnline();
  const action = useAction();
  const confirm = useConfirm();
  const toast = useToast();
  const [conflicts, setConflicts] = useState<ConflictEntry[]>([]);
  const [failed, setFailed] = useState<FailedEntry[]>([]);

  const reload = useCallback(async () => {
    const [c, f] = await Promise.all([listConflicts(), listFailed()]);
    setConflicts(c);
    setFailed(f);
  }, []);
  useEffect(() => {
    let alive = true;
    Promise.all([listConflicts(), listFailed()]).then(([c, f]) => {
      if (!alive) return;
      setConflicts(c);
      setFailed(f);
    });
    return () => {
      alive = false;
    };
  }, [status.conflicts, status.failed]);

  async function syncNow() {
    const r = await action(() => syncOutbox());
    if (r) toast(r.sent ? `${r.sent} alteração(ões) enviada(s).` : "Nada para enviar.");
    await reload();
  }

  return (
    <div>
      <PageHeader title="Sincronização" back="/ajustes" />
      <div className="space-y-3">
        <Card>
          <div className="flex items-center justify-between gap-2">
            <div>
              <p className="text-sm font-medium">{online ? "Conectado" : "Sem conexão"}</p>
              <p className="text-xs text-muted">{status.pending} pendente(s) · {status.conflicts} conflito(s) · {status.failed} falha(s)</p>
            </div>
            <Button size="sm" variant="secondary" icon={<RefreshCw className={status.syncing ? "size-4 animate-spin" : "size-4"} />} disabled={!online || status.syncing} onClick={syncNow}>Sincronizar</Button>
          </div>
          <p className="mt-2 text-xs text-muted">Sem internet, o que você registra fica guardado neste aparelho e é enviado automaticamente ao reconectar. Se o mesmo item foi alterado em outro aparelho, você escolhe qual versão manter.</p>
        </Card>

        {outbox.length > 0 && (
          <Card>
            <CardTitle>Aguardando envio</CardTitle>
            <ul className="divide-y divide-border text-sm">
              {outbox.map((e) => (
                <li key={e.seq} className="py-2">
                  <span className="font-medium">{TABLE[e.table] ?? e.table}</span> · {OP[e.op]} {title(e.payload) && <span className="text-muted">“{title(e.payload)}”</span>}
                  <span className="block text-xs text-muted">{fmtDateTime(e.created_at)}</span>
                </li>
              ))}
            </ul>
          </Card>
        )}

        {conflicts.length > 0 && (
          <Card>
            <CardTitle>Conflitos</CardTitle>
            <div className="space-y-4">
              {conflicts.map((c) => {
                const keys = Object.keys(c.local).filter((k) => !IGNORE.has(k) && (!c.server || fmt(c.local[k]) !== fmt(c.server[k])));
                return (
                  <div key={c.seq} className="rounded-xl border border-border p-3">
                    <p className="text-sm font-medium">{TABLE[c.table] ?? c.table} {title(c.server ?? c.local) && `“${title(c.server ?? c.local)}”`}</p>
                    <p className="mb-2 text-xs text-muted">{c.server ? "Alterado em outro aparelho enquanto você estava offline." : "Excluído em outro aparelho."}</p>
                    {c.server && keys.length > 0 && (
                      <table className="mb-2 w-full table-fixed text-xs">
                        <thead><tr className="text-left text-muted"><th className="w-1/4 font-normal">Campo</th><th className="font-normal">Sua versão</th><th className="font-normal">No servidor</th></tr></thead>
                        <tbody>
                          {keys.map((k) => <tr key={k} className="align-top"><td className="text-muted">{FIELD[k] ?? k}</td><td className="break-words pr-2">{fmt(c.local[k])}</td><td className="break-words">{fmt(c.server![k])}</td></tr>)}
                        </tbody>
                      </table>
                    )}
                    <div className="flex flex-wrap gap-2">
                      <Button size="sm" disabled={!online} onClick={async () => { await action(() => resolveConflict(c, "mine"), "Sua versão foi aplicada."); await reload(); }}>{c.server ? "Manter a minha" : "Recriar com a minha"}</Button>
                      <Button size="sm" variant="secondary" onClick={async () => { await action(() => resolveConflict(c, "server"), "Mantida a versão do servidor."); await reload(); }}>{c.server ? "Manter a do servidor" : "Aceitar exclusão"}</Button>
                    </div>
                  </div>
                );
              })}
            </div>
          </Card>
        )}

        {failed.length > 0 && (
          <Card>
            <CardTitle>Não foi possível enviar</CardTitle>
            <div className="space-y-3">
              {failed.map((f) => (
                <div key={f.seq} className="rounded-xl border border-border p-3 text-sm">
                  <p><span className="font-medium">{TABLE[f.entry.table] ?? f.entry.table}</span> · {OP[f.entry.op]} {title(f.entry.payload) && <span className="text-muted">“{title(f.entry.payload)}”</span>}</p>
                  <p className="mt-1 text-xs text-bad">{errorMessage({ message: f.message })}</p>
                  <div className="mt-2 flex gap-2">
                    <Button size="sm" variant="secondary" disabled={!online} onClick={async () => { await action(() => retryFailed(f)); await reload(); }}>Tentar de novo</Button>
                    <Button size="sm" variant="ghost" onClick={async () => { if (await confirm({ title: "Descartar esta alteração?", text: "Ela não será enviada e será perdida.", confirm: "Descartar", danger: true })) { await discardFailed(f); await reload(); } }}>Descartar</Button>
                  </div>
                </div>
              ))}
            </div>
          </Card>
        )}

        {!outbox.length && !conflicts.length && !failed.length && <Notice tone="good">Tudo sincronizado. <Badge tone="good">OK</Badge></Notice>}
      </div>
    </div>
  );
}
