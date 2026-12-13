"use client";

import { Pause, Play, Square, Trash2 } from "lucide-react";
import { useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import { BarChart } from "@/components/charts";
import { useAction, useAuth } from "@/components/providers";
import { Button, Card, CardTitle, Empty, Field, IconButton, Input, Loading, PageHeader, Segmented, Select, Stat } from "@/components/ui";
import { cn } from "@/lib/cn";
import { deleteRow, insertRow, useRows } from "@/lib/data";
import { addDays, fmtDay, fmtDuration, isoDateOf, timeOf, todayISO } from "@/lib/format";
import { useProjects } from "@/lib/hooks";
import type { StudyPlan, Task, TimeEntry } from "@/lib/types";

interface Running {
  mode: "pomodoro" | "timer";
  phase: "focus" | "break";
  label: string;
  task_id: string | null;
  project_id: string | null;
  study_plan_id: string | null;
  startedAt: number; // ms
  pausedMs: number; // tempo acumulado em pausa
  pausedAt: number | null;
  targetSec: number | null;
  cycle: number;
}
const KEY = (uid: string) => `lifeos-focus-${uid}`;

function elapsed(r: Running, now: number) {
  return Math.max(0, Math.floor(((r.pausedAt ?? now) - r.startedAt - r.pausedMs) / 1000));
}
function mmss(s: number) {
  const m = Math.floor(s / 60);
  return `${String(m).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
}

function Content() {
  const params = useSearchParams();
  const { session } = useAuth();
  const uid = session?.user.id ?? "anon";
  const action = useAction();
  const [mode, setMode] = useState<"pomodoro" | "timer">("pomodoro");
  const [focusMin, setFocusMin] = useState(25);
  const [breakMin, setBreakMin] = useState(5);
  const [label, setLabel] = useState("");
  const [taskId, setTaskId] = useState(params.get("task") ?? "");
  const [projectId, setProjectId] = useState("");
  const [planId, setPlanId] = useState(params.get("plan") ?? "");
  const [run, setRun] = useState<Running | null>(() => {
    try {
      const raw = localStorage.getItem(KEY(uid));
      return raw ? (JSON.parse(raw) as Running) : null;
    } catch {
      return null;
    }
  });
  const [now, setNow] = useState(() => Date.now());
  const { data: tasks = [] } = useRows<Task>("tasks", { filters: [["status", "neq", "done"], ["parent_id", "is", null]], order: [["priority"]] });
  const { data: projects = [] } = useProjects();
  const { data: plans = [] } = useRows<StudyPlan>("study_plans", { filters: [["status", "eq", "active"]] });
  const since = addDays(todayISO(), -6);
  const { data: entries = [], isLoading } = useRows<TimeEntry>("time_entries", { filters: [["started_at", "gte", `${since}T00:00:00Z`]], order: [["started_at", false]] });

  useEffect(() => {
    if (run) localStorage.setItem(KEY(uid), JSON.stringify(run));
    else localStorage.removeItem(KEY(uid));
  }, [run, uid]);
  useEffect(() => {
    if (!run || run.pausedAt) return;
    const t = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(t);
  }, [run]);

  const sec = run ? elapsed(run, now) : 0;
  const remaining = run?.targetSec != null ? run.targetSec - sec : null;

  async function save(r: Running, seconds: number) {
    if (r.phase !== "focus" || seconds < 60) return;
    await action(() =>
      insertRow("time_entries", {
        label: r.label || (tasks.find((t) => t.id === r.task_id)?.title ?? "Foco"),
        kind: r.mode,
        started_at: new Date(r.startedAt).toISOString(),
        ended_at: new Date(r.startedAt + r.pausedMs + seconds * 1000).toISOString(),
        duration_sec: seconds,
        task_id: r.task_id,
        project_id: r.project_id,
        study_plan_id: r.study_plan_id,
      }),
    );
  }

  // fim automático das fases do pomodoro
  useEffect(() => {
    if (!run || remaining == null || remaining > 0 || run.pausedAt) return;
    const finished = run;
    void (async () => {
      await save(finished, finished.targetSec!);
      notify(finished.phase === "focus" ? "Foco concluído. Hora da pausa." : "Pausa encerrada. Bora focar?");
      const nextPhase = finished.phase === "focus" ? "break" : "focus";
      const cycle = finished.phase === "break" ? finished.cycle + 1 : finished.cycle;
      const longBreak = nextPhase === "break" && cycle % 4 === 0;
      setRun({ ...finished, phase: nextPhase, cycle, startedAt: Date.now(), pausedMs: 0, pausedAt: Date.now(), targetSec: (nextPhase === "focus" ? focusMin : longBreak ? breakMin * 3 : breakMin) * 60 });
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [remaining, run]);

  function start() {
    setRun({ mode, phase: "focus", label, task_id: taskId || null, project_id: projectId || null, study_plan_id: planId || null, startedAt: Date.now(), pausedMs: 0, pausedAt: null, targetSec: mode === "pomodoro" ? focusMin * 60 : null, cycle: 1 });
    setNow(Date.now());
  }
  function togglePause() {
    if (!run) return;
    const t = Date.now();
    setRun(run.pausedAt ? { ...run, pausedMs: run.pausedMs + (t - run.pausedAt), pausedAt: null } : { ...run, pausedAt: t });
    setNow(t);
  }
  async function stop() {
    if (!run) return;
    await save(run, elapsed(run, Date.now()));
    setRun(null);
  }

  const today = todayISO();
  const days = Array.from({ length: 7 }, (_, i) => addDays(since, i));
  const perDay = days.map((day) => entries.filter((e) => isoDateOf(e.started_at) === day).reduce((s, e) => s + e.duration_sec, 0) / 60);
  const todaySec = entries.filter((e) => isoDateOf(e.started_at) === today).reduce((s, e) => s + e.duration_sec, 0);

  return (
    <div>
      <PageHeader title="Foco" />
      <Card className="text-center">
        {run ? (
          <>
            <p className="text-xs uppercase tracking-wide text-muted">{run.mode === "pomodoro" ? (run.phase === "focus" ? `Foco · ciclo ${run.cycle}` : "Pausa") : "Cronômetro"}</p>
            <p className={cn("my-4 text-6xl font-semibold tabular tracking-tight", run.phase === "break" && "text-good")} aria-live="polite">{mmss(remaining != null ? Math.max(0, remaining) : sec)}</p>
            <p className="mb-4 truncate text-sm text-muted">{run.label || tasks.find((t) => t.id === run.task_id)?.title || "Sem descrição"}</p>
            <div className="flex justify-center gap-2">
              <Button variant="outline" icon={run.pausedAt ? <Play className="size-4" /> : <Pause className="size-4" />} onClick={togglePause}>{run.pausedAt ? (run.phase === "break" && sec === 0 ? "Iniciar pausa" : run.phase === "focus" && sec === 0 ? "Iniciar foco" : "Continuar") : "Pausar"}</Button>
              <Button icon={<Square className="size-4" />} onClick={stop}>Encerrar</Button>
            </div>
            <p className="mt-3 text-xs text-muted">O tempo continua contando se você sair desta tela. Sessões de foco com 1 min ou mais são salvas.</p>
          </>
        ) : (
          <div className="space-y-3 text-left">
            <Segmented value={mode} onChange={setMode} options={[{ value: "pomodoro", label: "Pomodoro" }, { value: "timer", label: "Cronômetro" }]} />
            {mode === "pomodoro" && (
              <div className="grid grid-cols-2 gap-3">
                <Field label="Foco (min)"><Input type="number" min={1} max={180} value={focusMin} onChange={(e) => setFocusMin(Math.max(1, Number(e.target.value) || 25))} /></Field>
                <Field label="Pausa (min)"><Input type="number" min={1} max={60} value={breakMin} onChange={(e) => setBreakMin(Math.max(1, Number(e.target.value) || 5))} /></Field>
              </div>
            )}
            <Field label="O que vai fazer?"><Input value={label} onChange={(e) => setLabel(e.target.value)} maxLength={120} placeholder="Opcional" /></Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Tarefa"><Select value={taskId} onChange={(e) => setTaskId(e.target.value)}><option value="">Nenhuma</option>{tasks.map((t) => <option key={t.id} value={t.id}>{t.title}</option>)}</Select></Field>
              <Field label="Projeto"><Select value={projectId} onChange={(e) => setProjectId(e.target.value)}><option value="">Nenhum</option>{projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</Select></Field>
            </div>
            <Field label="Plano de estudo"><Select value={planId} onChange={(e) => setPlanId(e.target.value)}><option value="">Nenhum</option>{plans.map((p) => <option key={p.id} value={p.id}>{p.subject}</option>)}</Select></Field>
            <Button className="w-full" size="lg" icon={<Play className="size-4" />} onClick={start}>Começar</Button>
          </div>
        )}
      </Card>
      <Card className="mt-3">
        <div className="mb-3 grid grid-cols-2 gap-3">
          <Stat label="Foco hoje" value={fmtDuration(todaySec)} />
          <Stat label="Últimos 7 dias" value={fmtDuration(entries.reduce((s, e) => s + e.duration_sec, 0))} />
        </div>
        <BarChart labels={days.map(fmtDay)} series={[{ name: "Minutos de foco", values: perDay.map((v) => Math.round(v)) }]} format={(v) => `${v} min`} />
      </Card>
      <Card className="mt-3 p-0">
        <div className="px-4 pt-4"><CardTitle>Sessões recentes</CardTitle></div>
        {isLoading ? <Loading /> : !entries.length ? <div className="px-4 pb-4"><Empty title="Nenhuma sessão ainda" /></div> : (
          <div className="divide-y divide-border">
            {entries.slice(0, 30).map((e) => (
              <div key={e.id} className="flex items-center gap-3 px-4 py-2.5">
                <span className="min-w-0 flex-1"><span className="block truncate text-sm">{e.label}</span><span className="text-xs text-muted">{fmtDay(isoDateOf(e.started_at))} {timeOf(e.started_at)} · {e.kind === "pomodoro" ? "pomodoro" : "cronômetro"}</span></span>
                <span className="text-sm tabular">{fmtDuration(e.duration_sec)}</span>
                <IconButton label="Excluir sessão" onClick={() => action(() => deleteRow("time_entries", e.id))}><Trash2 className="size-4" /></IconButton>
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}

function notify(text: string) {
  try {
    navigator.vibrate?.([200, 100, 200]);
    if ("Notification" in window && Notification.permission === "granted") {
      void navigator.serviceWorker?.ready.then((r) => r.showNotification("LifeOS · Foco", { body: text, tag: "focus" }));
    }
  } catch {
    /* sem suporte */
  }
}

export default function FocusPage() {
  return <Suspense fallback={<Loading />}><Content /></Suspense>;
}
