"use client";

import { BarChart3, Flame, Pencil, Plus } from "lucide-react";
import { useState } from "react";
import { Heatmap } from "@/components/charts";
import { EntitySheet, type FieldDef } from "@/components/entity-form";
import { useCrud } from "@/components/forms";
import { HabitCheck } from "@/components/habit-check";
import { DayPicker } from "@/components/pickers";
import { useAuth } from "@/components/providers";
import { Badge, Button, Card, CardTitle, Empty, Fab, IconButton, Loading, PageHeader, Sheet, Stat } from "@/components/ui";
import { bestStreak, consistency, currentStreak, isDone, isScheduled, weeklyProgress } from "@/lib/calc/habits";
import { useRows } from "@/lib/data";
import { addDays, daysInRange, fmtDate, todayISO, WEEKDAYS_SHORT } from "@/lib/format";
import { useGoals } from "@/lib/hooks";
import type { Habit, HabitLog } from "@/lib/types";

export default function HabitsPage() {
  const today = todayISO();
  const { settings } = useAuth();
  const [date, setDate] = useState(today);
  const [edit, setEdit] = useState<Habit | null | undefined>();
  const [detail, setDetail] = useState<Habit | null>(null);
  const [showArchived, setShowArchived] = useState(false);
  const crud = useCrud("habits");
  const { data: goals = [] } = useGoals();
  const { data: habits = [], isLoading } = useRows<Habit>("habits", { order: [["position"], ["created_at"]] });
  const from = addDays(today, -370);
  const { data: logs = [] } = useRows<HabitLog>("habit_logs", { filters: [["date", "gte", from]] });
  const active = habits.filter((h) => !h.archived);
  const scheduled = active.filter((h) => isScheduled(h, date) || h.weekly_target);
  const others = active.filter((h) => !scheduled.includes(h));
  const doneCount = scheduled.filter((h) => isDone(h, logs.find((l) => l.habit_id === h.id && l.date === date)?.count)).length;
  const wso = settings.week_starts_on ?? 0;

  const fields: FieldDef[] = [
    { name: "name", label: "Hábito", type: "text", required: true, maxLength: 60, placeholder: "Ex.: Beber água, Ler 10 páginas" },
    { name: "days", label: "Dias", type: "days", required: true },
    { name: "target_count", label: "Vezes por dia", type: "number", integer: true, min: 1, max: 100, required: true, half: true },
    { name: "unit", label: "Unidade (opcional)", type: "text", maxLength: 20, half: true, placeholder: "copos, páginas…" },
    { name: "weekly_target", label: "Meta semanal (dias)", type: "number", integer: true, min: 1, max: 7, half: true, hint: "Ex.: academia 4x na semana, em qualquer dia." },
    { name: "reminder_time", label: "Lembrete", type: "time", half: true, hint: "Avisa se ainda não tiver feito." },
    { name: "goal_id", label: "Ligado à meta", type: "select", options: goals.filter((g) => g.status === "active").map((g) => ({ value: g.id, label: g.title })), allowEmpty: "Nenhuma" },
    { name: "color", label: "Cor", type: "color" },
    { name: "archived", label: "Arquivado", type: "toggle", description: "Some da lista; o histórico é mantido." },
  ];

  return (
    <div>
      <PageHeader title="Hábitos" />
      <DayPicker date={date} onChange={(d) => setDate(d > today ? today : d)} />
      {isLoading ? <Loading /> : !active.length ? (
        <Empty title="Nenhum hábito ainda" text="Comece pequeno: um ou dois hábitos que você consegue manter." action={<Button onClick={() => setEdit(null)}>Criar hábito</Button>} />
      ) : (
        <>
          <p className="my-3 text-sm text-muted">{doneCount} de {scheduled.length} feitos {date === today ? "hoje" : `em ${fmtDate(date)}`}</p>
          <Card className="divide-y divide-border p-0">
            {scheduled.map((h) => (
              <div key={h.id} className="flex items-center gap-1 pr-2">
                <div className="min-w-0 flex-1"><HabitCheck habit={h} date={date} log={logs.find((l) => l.habit_id === h.id && l.date === date)} streak={currentStreak(h, logs, today)} /></div>
                {h.weekly_target ? <Badge>{weeklyProgress(h, logs, date, wso).done}/{h.weekly_target} sem.</Badge> : null}
                <IconButton label={`Estatísticas de ${h.name}`} onClick={() => setDetail(h)}><BarChart3 className="size-4" /></IconButton>
              </div>
            ))}
          </Card>
          {others.length > 0 && (
            <>
              <h2 className="mb-1 mt-4 text-xs font-medium uppercase tracking-wide text-muted">Não programados para este dia</h2>
              <Card className="divide-y divide-border p-0">
                {others.map((h) => (
                  <button key={h.id} onClick={() => setDetail(h)} className="flex w-full items-center gap-3 px-4 py-3 text-left text-sm text-muted">
                    <span className="size-2.5 rounded-full" style={{ background: h.color }} />{h.name}
                    <span className="ml-auto text-xs">{h.days.map((d) => WEEKDAYS_SHORT[d]).join(" ")}</span>
                  </button>
                ))}
              </Card>
            </>
          )}
          <Card className="mt-3">
            <CardTitle>Últimos 30 dias</CardTitle>
            <div className="space-y-2">
              {active.map((h) => {
                const c = consistency(h, logs, addDays(today, -29), today);
                return (
                  <div key={h.id} className="flex items-center justify-between text-sm">
                    <span className="truncate">{h.name}</span>
                    <span className="flex items-center gap-3 text-xs text-muted tabular">
                      <span><Flame className="mr-0.5 inline size-3" />{currentStreak(h, logs, today)}</span>
                      <span className="w-10 text-right">{c.rate}%</span>
                    </span>
                  </div>
                );
              })}
            </div>
          </Card>
        </>
      )}
      {habits.some((h) => h.archived) && (
        <div className="mt-3">
          <button className="text-xs text-muted underline" onClick={() => setShowArchived(!showArchived)}>{showArchived ? "Ocultar" : "Ver"} arquivados</button>
          {showArchived && habits.filter((h) => h.archived).map((h) => <button key={h.id} onClick={() => setEdit(h)} className="block py-1 text-sm text-muted">{h.name}</button>)}
        </div>
      )}
      <Fab label="Hábito" icon={<Plus className="size-5" />} onClick={() => setEdit(null)} />
      <EntitySheet open={edit !== undefined} onClose={() => setEdit(undefined)} title={edit ? "Editar hábito" : "Novo hábito"} fields={fields}
        initial={edit ?? { days: [0, 1, 2, 3, 4, 5, 6], target_count: 1, color: "#10b981", archived: false, icon: "check", position: habits.length }}
        onSubmit={(v) => crud.save(edit, v)}
        onDelete={edit ? () => crud.remove(edit.id, "o hábito", "Todo o histórico dele também será apagado. Prefira arquivar.") : undefined} />
      {detail && (
        <Sheet open onClose={() => setDetail(null)} title={detail.name} footer={<Button variant="outline" icon={<Pencil className="size-4" />} onClick={() => { setEdit(detail); setDetail(null); }}>Editar</Button>}>
          <HabitStats habit={detail} logs={logs} today={today} wso={wso} />
        </Sheet>
      )}
    </div>
  );
}

function HabitStats({ habit, logs, today, wso }: { habit: Habit; logs: HabitLog[]; today: string; wso: number }) {
  const days = daysInRange(addDays(today, -7 * 26 + 1), today);
  const map = new Map(logs.filter((l) => l.habit_id === habit.id).map((l) => [l.date, l.count]));
  const c30 = consistency(habit, logs, addDays(today, -29), today);
  const c365 = consistency(habit, logs, addDays(today, -364), today);
  const wk = weeklyProgress(habit, logs, today, wso);
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3">
        <Stat label="Sequência atual" value={`${currentStreak(habit, logs, today)} dia(s)`} />
        <Stat label="Melhor sequência" value={`${bestStreak(habit, logs, today)} dia(s)`} />
        <Stat label="Consistência 30 dias" value={`${c30.rate}%`} hint={`${c30.done}/${c30.scheduled} dias`} />
        <Stat label="Consistência 1 ano" value={`${c365.rate}%`} />
        <Stat label="Esta semana" value={`${wk.done}/${wk.target}`} />
      </div>
      <div>
        <p className="mb-2 text-sm font-medium">Calendário (6 meses)</p>
        <Heatmap days={days} weeks={26} value={(d) => (d < habit.created_at.slice(0, 10) || !isScheduled(habit, d) ? null : Math.min(1, (map.get(d) ?? 0) / habit.target_count))} title={(d) => `${fmtDate(d)}: ${map.get(d) ?? 0}/${habit.target_count}`} />
      </div>
      <p className="text-xs text-muted">Dias: {habit.days.map((d) => WEEKDAYS_SHORT[d]).join(", ")}{habit.reminder_time ? ` · lembrete às ${habit.reminder_time.slice(0, 5)}` : ""}</p>
    </div>
  );
}
