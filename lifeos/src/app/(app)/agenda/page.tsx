"use client";

import { Briefcase, ChevronLeft, ChevronRight, CircleDollarSign, Plus, Target } from "lucide-react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";
import { EventSheet, TaskSheet } from "@/components/forms";
import { useAuth } from "@/components/providers";
import { Badge, Card, CardTitle, Fab, IconButton, Loading, PageHeader, Segmented } from "@/components/ui";
import { eventsOn, scheduleConflicts } from "@/lib/assistant/engine";
import { isWorkDay } from "@/lib/calc/work";
import { cn } from "@/lib/cn";
import { addDays, addMonths, daysInRange, endOfMonth, fmtDate, fmtLongDate, fmtMonth, MONTHS_SHORT, money, startOfWeek, timeOf, WEEKDAYS_SHORT, weekday } from "@/lib/format";
import { useLifeData, type LifeData } from "@/lib/life-data";
import type { CalendarEvent, Task } from "@/lib/types";

type View = "day" | "week" | "month" | "year";

function dayItems(d: LifeData, date: string) {
  const events = eventsOn(d.events, date);
  const tasks = d.tasks.filter((t) => !t.parent_id && t.due_date === date);
  const bills = d.tx.filter((t) => t.status === "pending" && t.kind === "expense" && t.date === date);
  const job = d.jobs.find((j) => j.is_current);
  const log = job ? d.workLogs.find((w) => w.job_id === job.id && w.date === date) : undefined;
  const work = job && (log ? ["work", "holiday_work"].includes(log.kind) : isWorkDay(job, date)) ? job : null;
  const goals = d.goals.filter((g) => g.status === "active" && g.deadline === date);
  return { events, tasks, bills, work, goals, count: events.length + tasks.length + bills.length + goals.length + (work ? 1 : 0) };
}

function Content() {
  const params = useSearchParams();
  const d = useLifeData();
  const { settings } = useAuth();
  const [view, setView] = useState<View>((params.get("view") as View) || "day");
  const [date, setDate] = useState(d.today);
  const [ev, setEv] = useState<{ event?: CalendarEvent | null; date?: string } | null>(null);
  const [task, setTask] = useState<Task | null | undefined>();
  if (d.loading) return <><PageHeader title="Agenda" /><Loading /></>;
  const wso = settings.week_starts_on ?? 0;

  const shift = (n: number) => setDate(view === "day" ? addDays(date, n) : view === "week" ? addDays(date, 7 * n) : view === "month" ? addMonths(date, n) : addMonths(date, 12 * n));
  const title = view === "day" ? fmtLongDate(date) : view === "week" ? `Semana de ${fmtDate(startOfWeek(date, wso))}` : view === "month" ? fmtMonth(date.slice(0, 7)) : date.slice(0, 4);
  const conflicts = scheduleConflicts(d, view === "day" ? date : startOfWeek(date, wso), view === "day" ? 1 : 7);

  const DayList = ({ day }: { day: string }) => {
    const it = dayItems(d, day);
    if (!it.count) return <p className="text-sm text-muted">Dia livre.</p>;
    return (
      <div className="space-y-1.5">
        {it.work && <Line icon={<Briefcase className="size-4" />} text={`Trabalho · ${it.work.company}`} sub={it.work.start_time ? `${it.work.start_time.slice(0, 5)}–${it.work.end_time?.slice(0, 5) ?? ""}` : undefined} href="/carreira/ponto" />}
        {it.events.map((e) => <Line key={e.id} color="var(--accent)" text={e.title} sub={e.all_day ? "dia todo" : `${timeOf(e.start_at)}${e.end_at ? `–${timeOf(e.end_at)}` : ""}${e.location ? ` · ${e.location}` : ""}`} onClick={() => setEv({ event: e })} />)}
        {it.tasks.map((t) => <Line key={t.id} color="var(--muted)" text={t.title} sub={`tarefa${t.due_time ? ` · ${t.due_time.slice(0, 5)}` : ""}`} done={t.status === "done"} onClick={() => setTask(t)} />)}
        {it.bills.map((t) => <Line key={t.id} icon={<CircleDollarSign className="size-4" />} text={t.description} sub={`conta · ${money(t.amount)}`} href="/financas/contas" />)}
        {it.goals.map((g) => <Line key={g.id} icon={<Target className="size-4" />} text={`Prazo da meta: ${g.title}`} href={`/metas?goal=${g.id}`} />)}
      </div>
    );
  };

  return (
    <div>
      <PageHeader title="Agenda" />
      <Segmented value={view} onChange={setView} options={[{ value: "day", label: "Dia" }, { value: "week", label: "Semana" }, { value: "month", label: "Mês" }, { value: "year", label: "Ano" }]} />
      <div className="my-3 flex items-center justify-between rounded-xl bg-subtle px-1 py-1">
        <IconButton label="Anterior" onClick={() => shift(-1)}><ChevronLeft className="size-4" /></IconButton>
        <button className="text-sm font-medium first-letter:uppercase" onClick={() => setDate(d.today)}>{title}</button>
        <IconButton label="Próximo" onClick={() => shift(1)}><ChevronRight className="size-4" /></IconButton>
      </div>
      {conflicts.length > 0 && (view === "day" || view === "week") && (
        <Card className="mb-3 border-warn/40">
          <CardTitle>Conflitos de horário</CardTitle>
          {conflicts.map((c, i) => <p key={i} className="text-sm text-warn">{fmtDate(c.date)}: “{c.a}” e “{c.b}”</p>)}
        </Card>
      )}
      {view === "day" && <Card><DayList day={date} /></Card>}
      {view === "week" && (
        <div className="space-y-2">
          {Array.from({ length: 7 }, (_, i) => addDays(startOfWeek(date, wso), i)).map((day) => (
            <Card key={day} className={cn(day === d.today && "ring-1 ring-accent")}>
              <button className="mb-2 text-sm font-medium first-letter:uppercase" onClick={() => { setDate(day); setView("day"); }}>{fmtLongDate(day)}</button>
              <DayList day={day} />
            </Card>
          ))}
        </div>
      )}
      {view === "month" && (
        <Card>
          <div className="grid grid-cols-7 gap-1 text-center text-[11px] text-muted">
            {Array.from({ length: 7 }, (_, i) => <span key={i}>{WEEKDAYS_SHORT[(i + wso) % 7]}</span>)}
          </div>
          <div className="mt-1 grid grid-cols-7 gap-1">
            {Array.from({ length: (weekday(`${date.slice(0, 7)}-01`) - wso + 7) % 7 }, (_, i) => <span key={`b${i}`} />)}
            {daysInRange(`${date.slice(0, 7)}-01`, endOfMonth(`${date.slice(0, 7)}-01`)).map((day) => {
              const it = dayItems(d, day);
              return (
                <button key={day} onClick={() => { setDate(day); setView("day"); }} className={cn("flex aspect-square flex-col items-center justify-center rounded-lg bg-subtle text-xs", day === d.today && "ring-1 ring-accent", it.work && "bg-accent-soft")} aria-label={`${fmtDate(day)}: ${it.count} item(ns)`}>
                  <span>{Number(day.slice(8))}</span>
                  {it.count - (it.work ? 1 : 0) > 0 && <span className="mt-0.5 text-[10px] text-muted">{it.count - (it.work ? 1 : 0)}</span>}
                </button>
              );
            })}
          </div>
          <p className="mt-2 text-[11px] text-muted">Dias destacados: escala de trabalho. Número: compromissos, tarefas, contas e prazos.</p>
        </Card>
      )}
      {view === "year" && (
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
          {Array.from({ length: 12 }, (_, i) => {
            const m = `${date.slice(0, 4)}-${String(i + 1).padStart(2, "0")}`;
            const days = daysInRange(`${m}-01`, endOfMonth(`${m}-01`));
            const evs = days.reduce((s, day) => s + eventsOn(d.events, day).length, 0);
            const goals = d.goals.filter((g) => g.deadline?.startsWith(m));
            const projects = d.projects.filter((p) => p.deadline?.startsWith(m));
            return (
              <Card key={m} className="p-3">
                <button className="text-sm font-medium" onClick={() => { setDate(`${m}-01`); setView("month"); }}>{MONTHS_SHORT[i]}</button>
                <p className="text-xs text-muted">{evs} compromisso(s)</p>
                {goals.map((g) => <p key={g.id} className="truncate text-xs"><Target className="mr-1 inline size-3" />{g.title}</p>)}
                {projects.map((p) => <p key={p.id} className="truncate text-xs"><Badge>projeto</Badge> {p.name}</p>)}
              </Card>
            );
          })}
        </div>
      )}
      <div className="mt-3 flex gap-3 text-sm">
        <button className="text-muted underline" onClick={() => setTask(null)}>+ Tarefa neste dia</button>
        <Link className="text-muted underline" href="/meu-dia">Meu Dia</Link>
      </div>
      <Fab label="Compromisso" icon={<Plus className="size-5" />} onClick={() => setEv({ event: null, date })} />
      {ev && <EventSheet open key={ev.event?.id ?? "new"} event={ev.event} date={ev.date ?? date} onClose={() => setEv(null)} />}
      {task !== undefined && <TaskSheet open key={task?.id ?? "new"} task={task} defaults={{ due_date: date }} onClose={() => setTask(undefined)} />}
    </div>
  );
}

function Line({ text, sub, icon, color, href, onClick, done }: { text: string; sub?: string; icon?: React.ReactNode; color?: string; href?: string; onClick?: () => void; done?: boolean }) {
  const inner = (
    <>
      <span className="flex w-4 justify-center text-muted">{icon ?? <span className="size-2 rounded-full" style={{ background: color }} />}</span>
      <span className="min-w-0 flex-1">
        <span className={cn("block truncate text-sm", done && "text-muted line-through")}>{text}</span>
        {sub && <span className="text-xs text-muted">{sub}</span>}
      </span>
    </>
  );
  return href ? <Link href={href} className="flex items-center gap-2">{inner}</Link> : <button onClick={onClick} className="flex w-full items-center gap-2 text-left">{inner}</button>;
}

export default function AgendaPage() {
  return <Suspense fallback={<Loading />}><Content /></Suspense>;
}
