"use client";

import { Check, Plus, Timer, Trash2, Trophy, X } from "lucide-react";
import { useSearchParams } from "next/navigation";
import { Suspense, useEffect, useMemo, useState } from "react";
import { EntitySheet, type FieldDef } from "@/components/entity-form";
import { useCrud } from "@/components/forms";
import { useAction, useConfirm } from "@/components/providers";
import { Badge, Button, Card, CardTitle, Empty, Field, IconButton, Input, Loading, Notice, PageHeader, Segmented, Select, Sheet, Stat } from "@/components/ui";
import { COMMON_EXERCISES } from "@/content/health";
import { oneRepMax, personalRecords, sessionVolume } from "@/lib/calc/health";
import { cn } from "@/lib/cn";
import { deleteRow, insertRow, insertRows, updateRow, useRows } from "@/lib/data";
import { addDays, fmtDate, num, parseNumber, timeOf, todayISO, WEEKDAYS_SHORT, weekday } from "@/lib/format";
import { MUSCLE, opts } from "@/lib/labels";
import type { Exercise, WorkoutPlan, WorkoutPlanItem, WorkoutSession, WorkoutSet } from "@/lib/types";
import { HealthNav } from "../nav";

type Tab = "train" | "plans" | "history" | "records" | "exercises";

function Content() {
  const params = useSearchParams();
  const today = todayISO();
  const [tab, setTab] = useState<Tab>("train");
  const [choose, setChoose] = useState(params.get("start") === "1");
  const action = useAction();
  const since = addDays(today, -400);
  const { data: exercises = [], isLoading } = useRows<Exercise>("exercises", { order: [["name"]] });
  const { data: plans = [] } = useRows<WorkoutPlan>("workout_plans", { order: [["position"], ["created_at"]] });
  const { data: items = [] } = useRows<WorkoutPlanItem>("workout_plan_items", { order: [["position"], ["created_at"]] });
  const { data: sessions = [] } = useRows<WorkoutSession>("workout_sessions", { filters: [["date", "gte", since]], order: [["date", false], ["started_at", false]] });
  const { data: sets = [] } = useRows<WorkoutSet>("workout_sets", { filters: [["created_at", "gte", `${since}T00:00:00Z`]], order: [["created_at"]] });
  const active = sessions.find((s) => !s.ended_at && s.started_at);
  const exName = (id: string) => exercises.find((e) => e.id === id)?.name ?? "Exercício";

  async function start(plan: WorkoutPlan | null) {
    const ok = await action(() => insertRow("workout_sessions", { plan_id: plan?.id ?? null, name: plan?.name ?? "Treino livre", date: today, started_at: new Date().toISOString() }));
    if (ok) {
      setChoose(false);
      setTab("train");
    }
  }

  if (isLoading) return <><PageHeader title="Treinos" /><Loading /></>;
  const todayPlans = plans.filter((p) => p.active && p.days.includes(weekday(today)));

  return (
    <div>
      <PageHeader title="Treinos" />
      <HealthNav />
      <div className="no-scrollbar -mx-4 mb-3 overflow-x-auto px-4">
        <Segmented className="w-max" size="sm" value={tab} onChange={setTab} options={[{ value: "train", label: active ? "Treino em andamento" : "Treinar" }, { value: "plans", label: "Fichas" }, { value: "history", label: "Histórico" }, { value: "records", label: "Recordes" }, { value: "exercises", label: "Exercícios" }]} />
      </div>
      {tab === "train" && (active ? (
        <ActiveSession session={active} plan={plans.find((p) => p.id === active.plan_id)} items={items.filter((i) => i.plan_id === active.plan_id)} exercises={exercises} sets={sets} sessions={sessions} />
      ) : (
        <div className="space-y-3">
          {!exercises.length && <Notice>Comece cadastrando exercícios na aba “Exercícios” (há uma lista comum para importar) e monte suas fichas.</Notice>}
          <Card>
            <CardTitle>Hoje</CardTitle>
            {todayPlans.length ? todayPlans.map((p) => (
              <div key={p.id} className="flex items-center justify-between py-1.5"><span className="text-sm">{p.name}</span><Button size="sm" onClick={() => start(p)}>Iniciar</Button></div>
            )) : <p className="text-sm text-muted">Nenhuma ficha programada para hoje.</p>}
            <Button className="mt-3" variant="outline" onClick={() => setChoose(true)}>Escolher outra ficha ou treino livre</Button>
          </Card>
          <Card>
            <CardTitle>Últimos 7 dias</CardTitle>
            <div className="grid grid-cols-2 gap-3">
              <Stat label="Treinos" value={String(sessions.filter((s) => s.date > addDays(today, -7) && s.ended_at).length)} />
              <Stat label="Volume" value={`${num(sessions.filter((s) => s.date > addDays(today, -7)).reduce((a, s) => a + sessionVolume(sets.filter((x) => x.session_id === s.id)), 0), 0)} kg`} />
            </div>
          </Card>
        </div>
      ))}
      {tab === "plans" && <Plans plans={plans} items={items} exercises={exercises} />}
      {tab === "history" && <History sessions={sessions.filter((s) => s.ended_at)} sets={sets} exName={exName} />}
      {tab === "records" && <Records sets={sets} sessions={sessions} exName={exName} />}
      {tab === "exercises" && <Exercises exercises={exercises} />}
      {choose && (
        <Sheet open onClose={() => setChoose(false)} title="Iniciar treino">
          <div className="space-y-2">
            {plans.filter((p) => p.active).map((p) => <Button key={p.id} variant="outline" className="w-full justify-start" onClick={() => start(p)}>{p.name} <span className="ml-auto text-xs text-muted">{p.days.map((x) => WEEKDAYS_SHORT[x]).join(" ")}</span></Button>)}
            <Button className="w-full" onClick={() => start(null)}>Treino livre</Button>
          </div>
        </Sheet>
      )}
    </div>
  );
}

function ActiveSession({ session, plan, items, exercises, sets, sessions }: { session: WorkoutSession; plan?: WorkoutPlan; items: WorkoutPlanItem[]; exercises: Exercise[]; sets: WorkoutSet[]; sessions: WorkoutSession[] }) {
  const action = useAction();
  const confirm = useConfirm();
  const [extra, setExtra] = useState<string[]>([]);
  const [rest, setRest] = useState<{ until: number; total: number } | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const [finish, setFinish] = useState(false);
  const mine = sets.filter((s) => s.session_id === session.id);
  const exIds = [...new Set([...items.map((i) => i.exercise_id), ...mine.map((s) => s.exercise_id), ...extra])];
  useEffect(() => {
    if (!rest) return;
    const t = setInterval(() => {
      const n = Date.now();
      setNow(n);
      if (n >= rest.until) {
        navigator.vibrate?.([300, 100, 300]);
        setRest(null);
      }
    }, 250);
    return () => clearInterval(t);
  }, [rest]);
  const prevSession = (exId: string) => {
    const prev = sessions.find((s) => s.id !== session.id && sets.some((x) => x.session_id === s.id && x.exercise_id === exId));
    return prev ? sets.filter((x) => x.session_id === prev.id && x.exercise_id === exId) : [];
  };
  const elapsedMin = Math.round((now - new Date(session.started_at!).getTime()) / 60000);
  return (
    <div className="space-y-3">
      <Card className="flex items-center justify-between">
        <div><p className="font-medium">{session.name}</p><p className="text-xs text-muted">início {timeOf(session.started_at!)} · {mine.length} série(s)</p></div>
        <Button onClick={() => setFinish(true)} icon={<Check className="size-4" />}>Finalizar</Button>
      </Card>
      {rest && (
        <Card className="sticky top-16 z-10 flex items-center justify-between border-accent">
          <span className="flex items-center gap-2 text-sm"><Timer className="size-4" />Descanso</span>
          <span className="text-2xl font-semibold tabular">{Math.max(0, Math.ceil((rest.until - now) / 1000))}s</span>
          <IconButton label="Pular descanso" onClick={() => setRest(null)}><X className="size-4" /></IconButton>
        </Card>
      )}
      {exIds.map((exId) => {
        const item = items.find((i) => i.exercise_id === exId);
        const done = mine.filter((s) => s.exercise_id === exId);
        const prev = prevSession(exId);
        return (
          <ExerciseLogger key={exId} name={exercises.find((e) => e.id === exId)?.name ?? "Exercício"} item={item} done={done} prev={prev}
            onLog={async (reps, load) => {
              const ok = await action(() => insertRow("workout_sets", { session_id: session.id, exercise_id: exId, set_number: done.length + 1, reps, load_kg: load }));
              if (ok !== false) {
                const sec = item?.rest_sec ?? 90;
                setNow(Date.now());
                setRest({ until: Date.now() + sec * 1000, total: sec });
              }
            }}
            onDelete={(id) => action(() => deleteRow("workout_sets", id))} />
        );
      })}
      <Card>
        <Field label="Adicionar exercício">
          <Select value="" onChange={(e) => e.target.value && setExtra([...extra, e.target.value])}>
            <option value="">Escolher…</option>
            {exercises.filter((e) => !exIds.includes(e.id)).map((e) => <option key={e.id} value={e.id}>{e.name}</option>)}
          </Select>
        </Field>
      </Card>
      <Button variant="ghost" className="text-bad" onClick={async () => { if (await confirm({ title: "Descartar treino?", text: "As séries registradas serão apagadas.", confirm: "Descartar", danger: true })) await action(() => deleteRow("workout_sessions", session.id)); }}>Descartar treino</Button>
      <EntitySheet open={finish} onClose={() => setFinish(false)} title={`Finalizar · ${elapsedMin} min`} submitLabel="Finalizar treino"
        fields={[{ name: "rpe", label: "Esforço percebido (1–10)", type: "number", integer: true, min: 1, max: 10 }, { name: "notes", label: "Como foi?", type: "textarea", maxLength: 1000 }]}
        initial={{}}
        onSubmit={(v) => action(() => updateRow("workout_sessions", session.id, { ...v, ended_at: new Date().toISOString() }), `Treino salvo${plan ? `: ${plan.name}` : ""}. Volume ${num(sessionVolume(mine), 0)} kg.`)} />
    </div>
  );
}

function ExerciseLogger({ name, item, done, prev, onLog, onDelete }: { name: string; item?: WorkoutPlanItem; done: WorkoutSet[]; prev: WorkoutSet[]; onLog: (reps: number, load: number) => Promise<void>; onDelete: (id: string) => void }) {
  const last = done[done.length - 1] ?? prev[done.length] ?? prev[prev.length - 1];
  const [reps, setReps] = useState(String(last?.reps ?? (parseInt(item?.reps ?? "10") || 10)));
  const [load, setLoad] = useState(String(last?.load_kg ?? item?.load_kg ?? 0).replace(".", ","));
  const target = item ? `${item.sets} × ${item.reps}${item.load_kg ? ` · ${num(Number(item.load_kg))} kg` : ""}` : "livre";
  return (
    <Card>
      <div className="flex items-start justify-between">
        <div><p className="font-medium">{name}</p><p className="text-xs text-muted">Meta: {target}{prev.length ? ` · último: ${prev.map((s) => `${s.reps}×${num(Number(s.load_kg))}`).join(", ")}` : ""}</p></div>
        {item && done.length >= item.sets && <Badge tone="good">concluído</Badge>}
      </div>
      {done.length > 0 && (
        <div className="mt-2 flex flex-wrap gap-1.5">
          {done.map((s) => (
            <button key={s.id} onClick={() => onDelete(s.id)} className="rounded-lg bg-subtle px-2 py-1 text-xs tabular" aria-label={`Excluir série ${s.set_number}`}>
              {s.set_number}: {s.reps} × {num(Number(s.load_kg))} kg <X className="ml-0.5 inline size-3" />
            </button>
          ))}
        </div>
      )}
      <form className="mt-3 flex items-end gap-2" onSubmit={async (e) => { e.preventDefault(); const r = parseInt(reps); const l = parseNumber(load) ?? 0; if (r > 0 && l >= 0) await onLog(r, l); }}>
        <Field label="Reps" className="w-20"><Input inputMode="numeric" value={reps} onChange={(e) => setReps(e.target.value)} /></Field>
        <Field label="Carga (kg)" className="w-28"><Input inputMode="decimal" value={load} onChange={(e) => setLoad(e.target.value)} /></Field>
        <Button type="submit" icon={<Plus className="size-4" />}>Série</Button>
      </form>
    </Card>
  );
}

function Plans({ plans, items, exercises }: { plans: WorkoutPlan[]; items: WorkoutPlanItem[]; exercises: Exercise[] }) {
  const crud = useCrud("workout_plans");
  const itemCrud = useCrud("workout_plan_items");
  const [edit, setEdit] = useState<WorkoutPlan | null | undefined>();
  const [item, setItem] = useState<{ plan: WorkoutPlan; item?: WorkoutPlanItem } | null>(null);
  return (
    <div className="space-y-3">
      {!plans.length && <Empty title="Nenhuma ficha" text="Crie fichas (ex.: Treino A — peito e tríceps) com os exercícios, séries e descanso." />}
      {plans.map((p) => (
        <Card key={p.id}>
          <CardTitle action={<Button size="sm" variant="ghost" onClick={() => setEdit(p)}>Editar</Button>}>{p.name} {!p.active && <Badge>inativa</Badge>}</CardTitle>
          <p className="mb-2 text-xs text-muted">{p.days.length ? p.days.map((x) => WEEKDAYS_SHORT[x]).join(", ") : "sem dias fixos"}{p.description ? ` · ${p.description}` : ""}</p>
          {items.filter((i) => i.plan_id === p.id).map((i) => (
            <button key={i.id} onClick={() => setItem({ plan: p, item: i })} className="flex w-full justify-between py-1 text-left text-sm">
              <span>{exercises.find((e) => e.id === i.exercise_id)?.name}</span>
              <span className="text-muted tabular">{i.sets}×{i.reps}{i.load_kg ? ` · ${num(Number(i.load_kg))} kg` : ""} · {i.rest_sec}s</span>
            </button>
          ))}
          <Button className="mt-2" size="sm" variant="outline" icon={<Plus className="size-4" />} onClick={() => setItem({ plan: p })} disabled={!exercises.length}>Exercício</Button>
        </Card>
      ))}
      <Button icon={<Plus className="size-4" />} onClick={() => setEdit(null)}>Nova ficha</Button>
      <EntitySheet open={edit !== undefined} onClose={() => setEdit(undefined)} title={edit ? "Editar ficha" : "Nova ficha"}
        fields={[{ name: "name", label: "Nome", type: "text", required: true, maxLength: 60, placeholder: "Treino A" }, { name: "days", label: "Dias", type: "days" }, { name: "description", label: "Descrição", type: "text", maxLength: 200 }, { name: "active", label: "Ativa", type: "toggle" }]}
        initial={edit ?? { days: [], active: true, position: plans.length }}
        onSubmit={(v) => crud.save(edit, { ...v, days: v.days ?? [] })}
        onDelete={edit ? () => crud.remove(edit.id, "a ficha", "O histórico de treinos é mantido.") : undefined} />
      <EntitySheet open={!!item} onClose={() => setItem(null)} title={item?.item ? "Editar exercício da ficha" : "Adicionar à ficha"}
        fields={[
          { name: "exercise_id", label: "Exercício", type: "select", options: exercises.map((e) => ({ value: e.id, label: e.name })), required: true },
          { name: "sets", label: "Séries", type: "number", integer: true, min: 1, max: 20, required: true, half: true },
          { name: "reps", label: "Repetições", type: "text", maxLength: 20, required: true, half: true, placeholder: "10 ou 8-12" },
          { name: "load_kg", label: "Carga (kg)", type: "number", min: 0, max: 1000, step: 0.5, half: true },
          { name: "rest_sec", label: "Descanso (s)", type: "number", integer: true, min: 0, max: 900, half: true },
          { name: "notes", label: "Observações", type: "text", maxLength: 200 },
        ] as FieldDef[]}
        initial={item?.item ?? { sets: 3, reps: "10", rest_sec: 90, position: items.filter((i) => i.plan_id === item?.plan.id).length }}
        onSubmit={(v) => itemCrud.save(item?.item, { ...v, plan_id: item!.plan.id })}
        onDelete={item?.item ? () => itemCrud.remove(item.item!.id, "o exercício da ficha") : undefined} />
    </div>
  );
}

function History({ sessions, sets, exName }: { sessions: WorkoutSession[]; sets: WorkoutSet[]; exName: (id: string) => string }) {
  const action = useAction();
  const confirm = useConfirm();
  const [open, setOpen] = useState<string | null>(null);
  if (!sessions.length) return <Empty title="Nenhum treino concluído" />;
  return (
    <Card className="divide-y divide-border p-0">
      {sessions.map((s) => {
        const ss = sets.filter((x) => x.session_id === s.id);
        const min = s.started_at && s.ended_at ? Math.round((new Date(s.ended_at).getTime() - new Date(s.started_at).getTime()) / 60000) : null;
        return (
          <div key={s.id}>
            <button className="flex w-full items-center gap-3 px-4 py-3 text-left" onClick={() => setOpen(open === s.id ? null : s.id)}>
              <span className="flex-1"><span className="block text-sm">{s.name}</span><span className="text-xs text-muted">{fmtDate(s.date)}{min ? ` · ${min} min` : ""}{s.rpe ? ` · esforço ${s.rpe}/10` : ""}</span></span>
              <span className="text-sm tabular">{num(sessionVolume(ss), 0)} kg</span>
            </button>
            {open === s.id && (
              <div className="px-4 pb-3 text-sm">
                {[...new Set(ss.map((x) => x.exercise_id))].map((ex) => <p key={ex}><span className="text-muted">{exName(ex)}:</span> {ss.filter((x) => x.exercise_id === ex).map((x) => `${x.reps}×${num(Number(x.load_kg))}`).join(", ")}</p>)}
                {s.notes && <p className="mt-1 text-muted">{s.notes}</p>}
                <Button className="mt-2 text-bad" size="sm" variant="ghost" icon={<Trash2 className="size-4" />} onClick={async () => { if (await confirm({ title: "Excluir treino?", confirm: "Excluir", danger: true })) await action(() => deleteRow("workout_sessions", s.id), "Treino excluído."); }}>Excluir</Button>
              </div>
            )}
          </div>
        );
      })}
    </Card>
  );
}

function Records({ sets, sessions, exName }: { sets: WorkoutSet[]; sessions: WorkoutSession[]; exName: (id: string) => string }) {
  const prs = useMemo(() => personalRecords(sets.map((s) => ({ ...s, session_date: sessions.find((x) => x.id === s.session_id)?.date }))), [sets, sessions]);
  const list = [...prs.entries()].sort((a, b) => b[1].best1RM - a[1].best1RM);
  if (!list.length) return <Empty title="Sem recordes ainda" text="Registre séries com carga para ver recordes e 1RM estimado." />;
  return (
    <Card className="divide-y divide-border p-0">
      {list.map(([id, r]) => (
        <div key={id} className="flex items-center gap-3 px-4 py-3">
          <Trophy className="size-4 text-accent" />
          <span className="flex-1"><span className="block text-sm">{exName(id)}</span><span className="text-xs text-muted">{r.date ? fmtDate(r.date) : ""}</span></span>
          <span className="text-right text-sm tabular"><span className="block">{num(r.maxLoad)} kg</span><span className="text-xs text-muted">1RM ≈ {num(r.best1RM, 0)} kg</span></span>
        </div>
      ))}
      <p className="px-4 py-2 text-xs text-muted">1RM estimado pela fórmula de Epley ({`carga × (1 + reps/30)`}). Ex.: 60 kg × 10 ≈ {num(oneRepMax(60, 10), 0)} kg.</p>
    </Card>
  );
}

function Exercises({ exercises }: { exercises: Exercise[] }) {
  const crud = useCrud("exercises");
  const action = useAction();
  const [edit, setEdit] = useState<Exercise | null | undefined>();
  const missing = COMMON_EXERCISES.filter((c) => !exercises.some((e) => e.name.toLowerCase() === c.name.toLowerCase()));
  return (
    <div className="space-y-3">
      {missing.length > 0 && (
        <Card className="flex items-center justify-between gap-3">
          <p className="text-sm text-muted">Importar {missing.length} exercícios comuns (supino, agachamento, puxada…)?</p>
          <Button size="sm" onClick={() => action(() => insertRows("exercises", missing.map((m) => ({ name: m.name, muscle_group: m.muscle_group, equipment: m.equipment ?? null }))), "Exercícios adicionados.")}>Importar</Button>
        </Card>
      )}
      {Object.entries(MUSCLE).map(([k, label]) => {
        const list = exercises.filter((e) => e.muscle_group === k);
        if (!list.length) return null;
        return (
          <section key={k}>
            <h2 className="mb-1 text-xs font-medium uppercase tracking-wide text-muted">{label}</h2>
            <Card className="divide-y divide-border p-0">{list.map((e) => <button key={e.id} onClick={() => setEdit(e)} className={cn("block w-full px-4 py-2.5 text-left text-sm")}>{e.name}{e.equipment ? <span className="text-xs text-muted"> · {e.equipment}</span> : null}</button>)}</Card>
          </section>
        );
      })}
      <Button icon={<Plus className="size-4" />} onClick={() => setEdit(null)}>Novo exercício</Button>
      <EntitySheet open={edit !== undefined} onClose={() => setEdit(undefined)} title={edit ? "Editar exercício" : "Novo exercício"}
        fields={[{ name: "name", label: "Nome", type: "text", required: true, maxLength: 80 }, { name: "muscle_group", label: "Grupo", type: "select", options: opts(MUSCLE), required: true, half: true }, { name: "equipment", label: "Equipamento", type: "text", maxLength: 40, half: true }, { name: "notes", label: "Dicas de execução", type: "textarea", maxLength: 1000 }]}
        initial={edit ?? { muscle_group: "chest" }}
        onSubmit={(v) => crud.save(edit, v)}
        onDelete={edit ? () => crud.remove(edit.id, "o exercício", "Séries registradas com ele também serão apagadas.") : undefined} />
    </div>
  );
}

export default function WorkoutsPage() {
  return <Suspense fallback={<Loading />}><Content /></Suspense>;
}
