"use client";

import { ArrowDown, ArrowUp, Eye, EyeOff, RotateCcw } from "lucide-react";
import { useState } from "react";
import { useAction, useAuth } from "@/components/providers";
import { Button, Card, IconButton, PageHeader } from "@/components/ui";
import { cn } from "@/lib/cn";
import { dashboardOrder, moduleEnabled } from "@/lib/modules";

export default function DashboardSettingsPage() {
  const { settings, updateSettings } = useAuth();
  const action = useAction();
  const [blocks, setBlocks] = useState(() => dashboardOrder(settings));
  const saved = JSON.stringify(dashboardOrder(settings).map((b) => [b.id, !!b.hidden]));
  const dirty = JSON.stringify(blocks.map((b) => [b.id, !!b.hidden])) !== saved;

  function move(i: number, dir: -1 | 1) {
    const j = i + dir;
    if (j < 0 || j >= blocks.length) return;
    const next = [...blocks];
    [next[i], next[j]] = [next[j], next[i]];
    setBlocks(next);
  }

  return (
    <div>
      <PageHeader title="Painel inicial" subtitle="Ordem e blocos visíveis" back="/ajustes" />
      <Card className="p-2">
        <ol>
          {blocks.map((b, i) => {
            const off = !moduleEnabled(settings, b.module);
            return (
              <li key={b.id} className={cn("flex items-center gap-1 rounded-xl px-2 py-1.5", b.hidden && "opacity-50")}>
                <span className="w-6 text-xs tabular-nums text-muted">{i + 1}</span>
                <span className="min-w-0 flex-1 text-sm">
                  {b.label}
                  {off && <span className="block text-xs text-muted">módulo desativado em Ajustes</span>}
                </span>
                <IconButton label={b.hidden ? `Mostrar ${b.label}` : `Ocultar ${b.label}`} onClick={() => setBlocks(blocks.map((x) => (x.id === b.id ? { ...x, hidden: !x.hidden } : x)))}>
                  {b.hidden ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                </IconButton>
                <IconButton label={`Subir ${b.label}`} disabled={i === 0} onClick={() => move(i, -1)}><ArrowUp className="size-4" /></IconButton>
                <IconButton label={`Descer ${b.label}`} disabled={i === blocks.length - 1} onClick={() => move(i, 1)}><ArrowDown className="size-4" /></IconButton>
              </li>
            );
          })}
        </ol>
      </Card>
      <div className="mt-3 flex gap-2">
        <Button className="flex-1" disabled={!dirty} onClick={() => action(() => updateSettings({ dashboard: blocks.map((b) => ({ id: b.id, hidden: !!b.hidden })) }), "Painel salvo.")}>Salvar</Button>
        <Button variant="secondary" icon={<RotateCcw className="size-4" />} onClick={() => setBlocks(dashboardOrder({}))}>Padrão</Button>
      </div>
    </div>
  );
}
