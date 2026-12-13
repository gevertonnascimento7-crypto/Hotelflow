"use client";

import { CalendarClock, CheckCircle2, Circle, Dumbbell, Plus, Receipt } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { EventSheet, TaskSheet } from "@/components/forms";
import { HabitCheck } from "@/components/habit-check";
import { DayPicker } from "@/components/pickers";
import { useAction } from "@/components/providers";
import { Badge, Button, Card, CardTitle, PageHeader, Progress } from "@/components/ui";
import { eventsOn, scheduleConflicts } from "@/lib/assistant/engine";
import { isDone, isScheduled, currentStreak } from "@/lib/calc/habits";
import { isWorkDay } from "@/lib/calc/work";
import { cn } from "@/lib/cn";
import { updateRow } from "@/lib/data";
import { fmtDuration, fmtTime, money, timeOf, weekday } from "@/lib/format";
import { useLifeData } from "@/lib/life-data";
import { PRIORITY } from "@/lib/labels";
import type { CalendarEvent, Task } from "@/lib/types";

export default function MyDayPage() {
  const d = useLifeData();
  const [date, setDate] = useState(d.today);
  const [taskSheet, setTaskSheet] = useState<{ task?: Task | null } | null>(null);
  const [eventSheet, setEventSheet] = useState<{ event?: CalendarEvent | null } | null>(null);
  const action = useAction();

  const events = eventsOn(d.events, date);
  const tasks = d.tasks.filter((t) => !t.parent_id && t.due_date && (t.due_date === date || (date === d.today && t.due_date < date && t.status !== "done")));
  const open = tasks.filter((t) => t.status !== "done").sort((a, b) => a.priority - b.priority || (a.due_time ?? "99").localeCompare(b.due_time ?? "99"));
  const done = tasks.filter((t) => t.status === "done");
  const habits = d.habits.filter((h) => isScheduled(h, date));
  const habitsDone = habits.filter((h) => isDone(h, d.habitLogs.find((l) => l.habit_id === h.id && l.date === date)?.count)).length;
  const bills = d.tx.filter((t) => t.kind === "expense" && t.status === "pending" && t.date === date);
  const workouts = d.plans.filter((p) => p.active && p.days.includes(weekday(date)));
  const job = d.jobs.find((j) => j.is_current && j.start_time);
  const working = job && isWorkDay(job, date) && !d.workLogs.some((w) => w.job_id === job.id && w.date === date && w.kind !== "work" && w.kind !== "holiday_work");
  const conflicts = scheduleConflicts(d, date, 1);
  const load = open.reduce((s, t) => s + (t.estimate_min ?? 0), 0);
  const top3 = open.slice(0, 3);

  const toggle = (t: Task) => action(() => updateRow("tasks", t.id, { status: t.status === "done" ? "todo" : "done" }));

  return (
    <div>
      <PageHeader title="Meu Dia" actions={<Button size="sm" icon={<Plus className="size-4" />} onClick={() => setTaskSheet({})}>Tarefa</Button>} />
      <DayPicker date={date} onChange={setDate} />
      <div className="mt-3 grid gap-3">
        {conflicts.length > 0 && (
          <Card className="border-warn/40 bg-warn/5 text-sm">Conflito de horário: {conflicts.map((c) => `${c.a} × ${c.b}`).join("; ")}</Card>
        )}
        {top3.length > 0 && (
          <Card>
            <CardTitle>Prioridades do dia</CardTitle>
            <ol className="space-y-1 text-sm">
              {top3.map((t, i) => (
                <li key={t.id} className="flex gap-2"><span className="tabular text-muted">{i + 1}.</span> {t.title}</li>
              ))}
            </ol>
            {load > 0 && <p className="mt-2 text-xs text-muted">Tempo estimado das tarefas abertas: {fmtDuration(load * 60)}</p>}
          </Card>
        )}
        <Card>
          <CardTitle icon={<CalendarClock className="size-4" />} action={<Button size="sm" variant="ghost" onClick={() => setEventSheet({})}><Plus className="size-4" /> Compromisso</Button>}>Agenda</CardTitle>
          <ul className="space-y-2 text-sm">
            {working && job && (
              <li className="flex gap-3"><span className="w-12 shrink-0 tabular text-muted">{fmtTime(job.start_time)}</span><span>Trabalho · {job.company} até {fmtTime(job.end_time)}</span></li>
            )}
            {events.map((e) => (
              <li key={e.id}>
                <button className="flex w-full gap-3 text-left" onClick={() => setEventSheet({ event: e })}>
                  <span className="w-12 shrink-0 tabular text-muted">{e.all_day ? "dia" : timeOf(e.start_at)}</span>
                  <span className="min-w-0"><span className="block truncate">{e.title}</span>{e.location && <span className="block truncate text-xs text-muted">{e.location}</span>}</span>
                </button>
              </li>
            ))}
            {workouts.map((w) => (
              <li key={w.id} className="flex gap-3"><Dumbbell className="size-4 text-muted" /><Link href="/saude/treinos" className="underline-offset-4 hover:underline">Treino: {w.name}</Link></li>
            ))}
            {bills.map((b) => (
              <li key={b.id} className="flex gap-3"><Receipt className="size-4 text-muted" /><Link href="/financas/contas">{b.description} · {money(b.amount)}</Link></li>
            ))}
            {!working && !events.length && !workouts.length && !bills.length && <li className="text-muted">Nada agendado.</li>}
          </ul>
        </Card>
        <Card>
          <CardTitle>Tarefas ({open.length} abertas)</CardTitle>
          <ul className="space-y-0.5">
            {[...open, ...done].map((t) => (
              <li key={t.id} className="flex items-center gap-2">
                <button aria-label={t.status === "done" ? "Reabrir" : "Concluir"} onClick={() => toggle(t)} className="p-1 text-muted">
                  {t.status === "done" ? <CheckCircle2 className="size-5 text-good" /> : <Circle className="size-5" />}
                </button>
                <button className="min-w-0 flex-1 py-1.5 text-left" onClick={() => setTaskSheet({ task: t })}>
                  <span className={cn("block truncate text-sm", t.status === "done" && "text-muted line-through")}>{t.title}</span>
                  <span className="flex gap-1.5 text-xs text-muted">
                    {t.due_time && <span>{fmtTime(t.due_time)}</span>}
                    {t.due_date! < date && t.status !== "done" && <Badge tone="bad">atrasada</Badge>}
                    {t.priority === 1 && <Badge tone="warn">{PRIORITY["1"]}</Badge>}
                  </span>
                </button>
              </li>
            ))}
            {!tasks.length && <li className="py-2 text-sm text-muted">Nenhuma tarefa para este dia.</li>}
          </ul>
        </Card>
        <Card>
          <CardTitle action={<span className="text-xs text-muted tabular">{habitsDone}/{habits.length}</span>}>Hábitos</CardTitle>
          {habits.length > 0 && <Progress value={(habitsDone / habits.length) * 100} className="mb-2" />}
          {habits.map((h) => (
            <HabitCheck key={h.id} habit={h} date={date} log={d.habitLogs.find((l) => l.habit_id === h.id && l.date === date)} streak={date === d.today ? currentStreak(h, d.habitLogs, d.today) : undefined} />
          ))}
          {!habits.length && <p className="text-sm text-muted">Nenhum hábito programado.</p>}
        </Card>
      </div>
      {taskSheet && <TaskSheet open onClose={() => setTaskSheet(null)} task={taskSheet.task} defaults={{ due_date: date }} />}
      {eventSheet && <EventSheet open onClose={() => setEventSheet(null)} event={eventSheet.event} date={date} />}
    </div>
  );
}
