"use client";

import { ChevronRight, Search } from "lucide-react";
import Link from "next/link";
import { useAuth } from "@/components/providers";
import { PageHeader } from "@/components/ui";
import { moduleEnabled, NAV } from "@/lib/modules";

export default function MorePage() {
  const { settings } = useAuth();
  const items = NAV.filter((n) => n.href !== "/" && moduleEnabled(settings, n.module));
  return (
    <div>
      <PageHeader title="Módulos" />
      <Link href="/busca" className="mb-4 flex h-11 items-center gap-2 rounded-xl border border-border bg-surface px-3 text-sm text-muted">
        <Search className="size-4" /> Pesquisar em tudo…
      </Link>
      <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
        {items.map((n) => (
          <Link key={n.href} href={n.href} className="flex flex-col items-center gap-2 rounded-2xl border border-border bg-surface p-3 text-center text-xs transition active:scale-95">
            <n.icon className="size-6 text-accent" />
            <span className="leading-tight">{n.label}</span>
          </Link>
        ))}
      </div>
      <Link href="/ajustes" className="mt-4 flex items-center justify-between rounded-2xl border border-border bg-surface px-4 py-3 text-sm">
        Ativar ou ocultar módulos <ChevronRight className="size-4 text-muted" />
      </Link>
    </div>
  );
}
