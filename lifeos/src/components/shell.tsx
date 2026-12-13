"use client";

import { ArrowDownCircle, ArrowUpCircle, CalendarPlus, CheckSquare, CloudOff, Dumbbell, LayoutGrid, NotebookPen, Plus, RefreshCw, Search, Utensils, Droplet, TriangleAlert } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState, useSyncExternalStore, type ReactNode } from "react";
import { applyUpdate, hasUpdate, subscribePwa } from "@/lib/pwa";
import { cn } from "@/lib/cn";
import { insertRow, syncOutbox, useRows, useSyncStatus } from "@/lib/data";
import { useOnline, useToday } from "@/lib/hooks";
import { moduleEnabled, NAV } from "@/lib/modules";
import type { AppNotification } from "@/lib/types";
import { EventSheet, NoteQuickSheet, TaskSheet, TransactionSheet } from "./forms";
import { useAction, useAuth } from "./providers";
import { Sheet } from "./ui";

export type QuickKind = "expense" | "income" | "task" | "event" | "note";

function isActive(pathname: string, href: string) {
  return href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(href + "/");
}

function ConnectionBadge() {
  const online = useOnline();
  const sync = useSyncStatus();
  if (online && !sync.pending && !sync.conflicts && !sync.failed) return null;
  return (
    <Link
      href="/ajustes/sincronizacao"
      className={cn(
        "no-print fixed left-1/2 top-[calc(env(safe-area-inset-top)+0.5rem)] z-40 flex -translate-x-1/2 items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium shadow",
        !online ? "border-warn/40 bg-surface text-warn" : sync.conflicts || sync.failed ? "border-bad/40 bg-surface text-bad" : "border-border bg-surface text-muted",
      )}
      data-testid="connection-badge"
    >
      {!online ? <CloudOff className="size-3.5" /> : sync.conflicts || sync.failed ? <TriangleAlert className="size-3.5" /> : <RefreshCw className={cn("size-3.5", sync.syncing && "animate-spin")} />}
      {!online ? `Offline${sync.pending ? ` · ${sync.pending} pendente(s)` : ""}` : sync.conflicts || sync.failed ? `${sync.conflicts + sync.failed} item(ns) para revisar` : `Sincronizando ${sync.pending}…`}
    </Link>
  );
}

function UpdateBanner() {
  const update = useSyncExternalStore(subscribePwa, hasUpdate, () => false);
  if (!update) return null;
  return (
    <div className="no-print fixed inset-x-4 bottom-[calc(env(safe-area-inset-bottom)+5.5rem)] z-40 mx-auto flex max-w-md items-center justify-between gap-3 rounded-2xl border border-border bg-surface px-4 py-3 text-sm shadow-lg lg:bottom-6">
      <span>Nova versão do LifeOS disponível.</span>
      <button className="h-8 rounded-lg bg-accent px-3 font-medium text-accent-fg" onClick={applyUpdate}>
        Atualizar
      </button>
    </div>
  );
}

export function QuickAddSheet({ open, onClose, onPick }: { open: boolean; onClose: () => void; onPick: (k: QuickKind) => void }) {
  const router = useRouter();
  const action = useAction();
  const today = useToday();
  const go = (href: string) => {
    onClose();
    router.push(href);
  };
  const items: { label: string; icon: ReactNode; onClick: () => void }[] = [
    { label: "Despesa", icon: <ArrowDownCircle className="text-bad" />, onClick: () => onPick("expense") },
    { label: "Receita", icon: <ArrowUpCircle className="text-good" />, onClick: () => onPick("income") },
    { label: "Tarefa", icon: <CheckSquare />, onClick: () => onPick("task") },
    { label: "Compromisso", icon: <CalendarPlus />, onClick: () => onPick("event") },
    { label: "Refeição", icon: <Utensils />, onClick: () => go("/saude/alimentacao?add=1") },
    { label: "Treino", icon: <Dumbbell />, onClick: () => go("/saude/treinos?start=1") },
    { label: "Anotação", icon: <NotebookPen />, onClick: () => onPick("note") },
    {
      label: "Água 250 ml",
      icon: <Droplet className="text-[var(--series-1)]" />,
      onClick: async () => {
        onClose();
        await action(() => insertRow("water_logs", { date: today, ml: 250 }), "250 ml de água registrados.");
      },
    },
  ];
  return (
    <Sheet open={open} onClose={onClose} title="Registro rápido">
      <div className="grid grid-cols-4 gap-2">
        {items.map((i) => (
          <button key={i.label} type="button" onClick={i.onClick} className="flex flex-col items-center gap-1.5 rounded-2xl p-2 text-xs transition hover:bg-subtle active:scale-95 [&_svg]:size-6">
            <span className="flex size-12 items-center justify-center rounded-2xl bg-subtle">{i.icon}</span>
            <span className="text-center leading-tight">{i.label}</span>
          </button>
        ))}
      </div>
    </Sheet>
  );
}

/** Abre os formulários de registro rápido (também via ?add= na URL, usado pelos atalhos do ícone). */
export function useQuickAdd() {
  const [menu, setMenu] = useState(false);
  const [kind, setKind] = useState<QuickKind | null>(null);
  const params = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  useEffect(() => {
    const add = params.get("add") as QuickKind | null;
    if (add && ["expense", "income", "task", "event", "note"].includes(add) && pathname === "/") {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- abre o formulário pedido pelo atalho
      setKind(add);
      router.replace("/");
    }
  }, [params, router, pathname]);
  const ui = (
    <>
      <QuickAddSheet
        open={menu}
        onClose={() => setMenu(false)}
        onPick={(k) => {
          setMenu(false);
          setKind(k);
        }}
      />
      <TransactionSheet open={kind === "expense" || kind === "income"} kind={kind === "income" ? "income" : "expense"} onClose={() => setKind(null)} />
      <TaskSheet open={kind === "task"} onClose={() => setKind(null)} />
      <EventSheet open={kind === "event"} onClose={() => setKind(null)} />
      <NoteQuickSheet open={kind === "note"} onClose={() => setKind(null)} />
    </>
  );
  return { openMenu: () => setMenu(true), open: setKind, ui };
}

function UnreadDot() {
  const { data } = useRows<AppNotification>("notifications", { select: "id", filters: [["read_at", "is", null]], limit: 50 });
  const n = data?.length ?? 0;
  if (!n) return null;
  return <span className="absolute -right-1 -top-1 min-w-4 rounded-full bg-bad px-1 text-center text-[10px] font-semibold leading-4 text-white">{n > 9 ? "9+" : n}</span>;
}

export function AppShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const { settings } = useAuth();
  const quick = useQuickAdd();
  const nav = NAV.filter((n) => moduleEnabled(settings, n.module));
  const bottom = [
    nav.find((n) => n.href === "/")!,
    nav.find((n) => n.href === "/meu-dia"),
    null,
    nav.find((n) => n.href === "/financas"),
  ].filter((x) => x !== undefined);

  useEffect(() => {
    syncOutbox().catch(() => undefined);
  }, [pathname]);

  return (
    <div className="lg:flex">
      <ConnectionBadge />
      <UpdateBanner />
      <aside className="no-print sticky top-0 hidden h-dvh w-64 shrink-0 flex-col border-r border-border bg-surface px-3 py-4 lg:flex">
        <Link href="/" className="mb-4 flex items-center gap-2 px-2">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/icons/icon-192.png" alt="" className="size-8 rounded-xl" />
          <span className="text-lg font-semibold tracking-tight">LifeOS</span>
        </Link>
        <button onClick={quick.openMenu} className="mb-2 flex h-10 items-center gap-2 rounded-xl bg-accent px-3 text-sm font-medium text-accent-fg">
          <Plus className="size-4" /> Registro rápido
        </button>
        <Link href="/busca" className="mb-2 flex h-9 items-center gap-2 rounded-xl px-3 text-sm text-muted hover:bg-subtle">
          <Search className="size-4" /> Pesquisar
        </Link>
        <nav className="flex-1 space-y-0.5 overflow-y-auto">
          {nav.map((n) => (
            <Link
              key={n.href}
              href={n.href}
              className={cn("relative flex h-9 items-center gap-2.5 rounded-xl px-3 text-sm transition", isActive(pathname, n.href) ? "bg-subtle font-medium text-fg" : "text-muted hover:bg-subtle hover:text-fg")}
            >
              <span className="relative">
                <n.icon className="size-4" />
                {n.href === "/notificacoes" ? <UnreadDot /> : null}
              </span>
              {n.label}
            </Link>
          ))}
        </nav>
      </aside>
      <main className="mx-auto min-h-dvh w-full max-w-3xl px-4 pb-[calc(env(safe-area-inset-bottom)+7rem)] lg:pb-12">{children}</main>
      <nav className="no-print fixed inset-x-0 bottom-0 z-30 border-t border-border bg-surface/90 pb-[env(safe-area-inset-bottom)] backdrop-blur lg:hidden" aria-label="Navegação principal">
        <div className="mx-auto grid max-w-lg grid-cols-5">
          {bottom.map((n, i) =>
            n === null ? (
              <div key="add" className="flex items-center justify-center">
                <button
                  type="button"
                  aria-label="Registro rápido"
                  onClick={quick.openMenu}
                  className="-mt-5 flex size-14 items-center justify-center rounded-2xl bg-accent text-accent-fg shadow-lg shadow-black/25 transition active:scale-95"
                  data-testid="quick-add"
                >
                  <Plus className="size-7" />
                </button>
              </div>
            ) : (
              <Link key={n.href + i} href={n.href} className={cn("flex h-16 flex-col items-center justify-center gap-1 text-[11px]", isActive(pathname, n.href) ? "text-accent" : "text-muted")}>
                <n.icon className="size-5" />
                {n.label}
              </Link>
            ),
          )}
          <Link href="/mais" className={cn("relative flex h-16 flex-col items-center justify-center gap-1 text-[11px]", isActive(pathname, "/mais") ? "text-accent" : "text-muted")}>
            <span className="relative">
              <LayoutGrid className="size-5" />
              <UnreadDot />
            </span>
            Mais
          </Link>
        </div>
      </nav>
      {quick.ui}
    </div>
  );
}
