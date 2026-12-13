"use client";

import { Bell, CheckCheck, Settings2 } from "lucide-react";
import Link from "next/link";
import { useAction } from "@/components/providers";
import { Button, Card, Empty, IconButton, Loading, PageHeader } from "@/components/ui";
import { cn } from "@/lib/cn";
import { deleteRow, queryClient, rpc, updateRow, useRows } from "@/lib/data";
import { fmtDateTime } from "@/lib/format";
import { getSupabase } from "@/lib/supabase";
import type { AppNotification } from "@/lib/types";

export default function NotificationsPage() {
  const { data = [], isLoading } = useRows<AppNotification>("notifications", { order: [["created_at", false]], limit: 200 });
  const action = useAction();
  const unread = data.filter((n) => !n.read_at);
  async function readAll() {
    await action(async () => {
      const { error } = await getSupabase().from("notifications").update({ read_at: new Date().toISOString() }).is("read_at", null);
      if (error) throw error;
      queryClient.invalidateQueries({ queryKey: ["notifications"] });
    });
  }
  return (
    <div>
      <PageHeader
        title="Notificações"
        actions={
          <>
            <IconButton label="Marcar todas como lidas" onClick={readAll}><CheckCheck className="size-5" /></IconButton>
            <Link href="/ajustes/notificacoes" aria-label="Configurar" className="inline-flex size-9 items-center justify-center rounded-xl text-muted hover:bg-subtle"><Settings2 className="size-5" /></Link>
          </>
        }
      />
      <Button variant="outline" size="sm" className="mb-3" onClick={() => action(async () => { await rpc("refresh_notifications"); queryClient.invalidateQueries({ queryKey: ["notifications"] }); }, "Notificações atualizadas.")}>
        Verificar agora
      </Button>
      {isLoading ? <Loading /> : !data.length ? (
        <Empty icon={<Bell />} title="Nenhuma notificação" text="Contas, tarefas, compromissos, hábitos, treinos, metas e prazos aparecem aqui." />
      ) : (
        <div className="space-y-2">
          {unread.length > 0 && <p className="text-xs text-muted">{unread.length} não lida(s)</p>}
          {data.map((n) => (
            <Card key={n.id} className={cn("flex items-start gap-3 p-3", !n.read_at && "border-accent/40")}>
              <span className={cn("mt-1.5 size-2 shrink-0 rounded-full", n.read_at ? "bg-transparent" : "bg-accent")} />
              <Link href={n.link ?? "#"} className="min-w-0 flex-1" onClick={() => !n.read_at && updateRow("notifications", n.id, { read_at: new Date().toISOString() })}>
                <p className="text-sm font-medium">{n.title}</p>
                <p className="text-sm text-muted">{n.body}</p>
                <p className="mt-0.5 text-[11px] text-muted">{fmtDateTime(n.created_at)}</p>
              </Link>
              <button className="text-xs text-muted hover:text-bad" onClick={() => action(() => deleteRow("notifications", n.id))}>Remover</button>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
