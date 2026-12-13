"use client";

import { Check, Minus, Plus } from "lucide-react";
import { deleteRow, insertRow, updateRow } from "@/lib/data";
import { cn } from "@/lib/cn";
import type { Habit, HabitLog } from "@/lib/types";
import { useAction } from "./providers";

/** Marca um hábito no dia (toque simples) ou soma quantidades (hábitos com meta numérica). */
export function HabitCheck({ habit, date, log, streak }: { habit: Habit; date: string; log?: HabitLog; streak?: number }) {
  const action = useAction();
  const count = log?.count ?? 0;
  const done = count >= habit.target_count;
  async function setCount(n: number) {
    const v = Math.max(0, n);
    await action(async () => {
      if (log && v === 0) await deleteRow("habit_logs", log.id);
      else if (log) await updateRow("habit_logs", log.id, { count: v });
      else if (v > 0) await insertRow("habit_logs", { habit_id: habit.id, date, count: v });
    });
  }
  const numeric = habit.target_count > 1;
  return (
    <div className="flex items-center gap-3 rounded-xl px-1 py-1.5">
      <button
        type="button"
        aria-pressed={done}
        aria-label={done ? `Desmarcar ${habit.name}` : `Marcar ${habit.name}`}
        onClick={() => setCount(done ? 0 : numeric ? count + 1 : 1)}
        className={cn("flex size-9 shrink-0 items-center justify-center rounded-xl border-2 transition active:scale-90", done ? "border-transparent text-white" : "border-border")}
        style={done ? { background: habit.color } : undefined}
        data-testid={`habit-${habit.name}`}
      >
        {done ? <Check className="size-5" /> : numeric ? <span className="text-[10px] font-semibold tabular">{count}</span> : null}
      </button>
      <div className="min-w-0 flex-1">
        <p className={cn("truncate text-sm", done && "text-muted line-through decoration-1")}>{habit.name}</p>
        <p className="text-xs text-muted tabular">
          {numeric ? `${count}/${habit.target_count}${habit.unit ? ` ${habit.unit}` : ""}` : done ? "feito" : "pendente"}
          {streak ? ` · ${streak} dia(s) seguidos` : ""}
        </p>
      </div>
      {numeric && (
        <div className="flex gap-1">
          <button type="button" aria-label="Diminuir" onClick={() => setCount(count - 1)} className="flex size-8 items-center justify-center rounded-lg bg-subtle"><Minus className="size-4" /></button>
          <button type="button" aria-label="Aumentar" onClick={() => setCount(count + 1)} className="flex size-8 items-center justify-center rounded-lg bg-subtle"><Plus className="size-4" /></button>
        </div>
      )}
    </div>
  );
}
