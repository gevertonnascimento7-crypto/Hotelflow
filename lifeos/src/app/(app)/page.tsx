"use client";

import { ArrowDownCircle, ArrowUpCircle, Bell, CalendarClock, CheckSquare, ChevronRight, Dumbbell, NotebookPen, Settings2, Sparkles, Trophy, Utensils } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { HabitCheck } from "@/components/habit-check";
import { useAuth } from "@/components/providers";
import { Badge, Card, CardTitle, Empty, Progress, Stat } from "@/components/ui";
import { activityCounts, financePlan, suggestions, todayAgenda } from "@/lib/assistant/engine";
import { monthSummary } from "@/lib/calc/finance";
import { ACHIEVEMENTS, levelFrom, xpFrom } from "@/lib/calc/gamification";
import { goalPercent } from "@/lib/calc/goals";
import { consistency } from "@/lib/calc/habits";
import { monthReport } from "@/lib/calc/work";
import { cn } from "@/lib/cn";
import { useRows } from "@/lib/data";
import { addDays, fmtDay, fmtDuration, fmtHours, fmtLongDate, isoDateOf, money, nowTime, num, relativeDay, startOfWeek, timeOf } from "@/lib/format";
import { useLifeData, type LifeData } from "@/lib/life-data";
import { dashboardOrder, moduleEnabled } from "@/lib/modules";
import type { AppNotification, ProfileSettings } from "@/lib/types";

function greeting() {
  const h = Number(nowTime().slice(0, 2));
  return h < 12 ? "Bom dia" : h < 18 ? "Boa tarde" : "Boa noite";
}

function More({ href, label = "Ver tudo" }: { href: string; label?: string }) {
  return (
    <Link href={href} className="inline-flex items-center gap-0.5 text-xs font-medium text-muted hover:text-fg">
      {label} <ChevronRight className="size-3.5" />
    </Link>
  );
}

function QuickBlock() {
  const router = useRouter();
  const items = [
    { label: "Despesa", icon: ArrowDownCircle, href: "/?add=expense", cls: "text-bad" },
    { label: "Receita", icon: ArrowUpCircle, href: "/?add=income", cls: "text-good" },
    { label: "Tarefa", icon: CheckSquare, href: "/?add=task" },
    { label: "Refeição", icon: Utensils, href: "/saude/alimentacao?add=1" },
    { label: "Treino", icon: Dumbbell, href: "/saude/treinos?start=1" },
    { label: "Anotação", icon: NotebookPen, href: "/?add=note" },
  ];
  return (
    <div className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4">
      {items.map((i) => (
        <button key={i.label} type="button" onClick={() => router.push(i.href)} className="flex shrink-0 items-center gap-2 rounded-xl border border-border bg-surface px-3 py-2 text-sm transition active:scale-95">
          <i.icon className={cn("size-4", i.cls ?? "text-muted")} /> {i.label}
        </button>
      ))}
    </div>
  );
}

function FinanceBlock({ d, settings }: { d: LifeData; settings: ProfileSettings }) {
  const month = d.today.slice(0, 7);
  const s = monthSummary(d.tx, month);
  const balance = d.balances.filter((b) => d.accounts.find((a) => a.id === b.account_id)?.include_in_balance).reduce((a, b) => a + Number(b.balance), 0);
  const plan = financePlan(d, settings);
  return (
    <Card>
      <CardTitle action={<More href="/financas" />}>Finanças</CardTitle>
      <p className="text-xs text-muted">Saldo atual</p>
      <p className={cn("text-3xl font-semibold tracking-tight tabular", balance < 0 && "text-bad")} data-testid="dash-balance">{money(balance)}</p>
      <div className="mt-3 grid grid-cols-3 gap-3">
        <Stat label="Receitas do mês" value={money(s.income, { compact: true })} />
        <Stat label="Despesas do mês" value={money(s.expense, { compact: true })} />
        <Stat label="Resultado" value={money(s.result, { compact: true })} tone={s.result < 0 ? "bad" : s.result > 0 ? "good" : undefined} />
      </div>
      {plan.income > 0 && (
        <p className="mt-3 rounded-xl bg-subtle px-3 py-2 text-sm">
          {plan.free > 0 ? (
            <>Disponível para gastos livres: <strong className="tabular">{money(plan.free)}</strong> (≈ {money(plan.dailyAllowance)}/dia)</>
          ) : (
            <>Sem margem livre este mês considerando a reserva planejada.</>
          )}{" "}
          <span className="text-xs text-muted">estimativa</span>
        </p>
      )}
    </Card>
  );
}

function BillsBlock({ d }: { d: LifeData }) {
  const bills = d.tx.filter((t) => t.kind === "expense" && t.status === "pending" && t.date <= addDays(d.today, 15)).sort((a, b) => a.date.localeCompare(b.date)).slice(0, 5);
  return (
    <Card>
      <CardTitle action={<More href="/financas/contas" />}>Próximas contas</CardTitle>
      {bills.length ? (
        <ul className="divide-y divide-border">
          {bills.map((t) => (
            <li key={t.id} className="flex items-center justify-between gap-2 py-2 text-sm">
              <span className="min-w-0 truncate">{t.description}</span>
              <span className="flex shrink-0 items-center gap-2">
                <Badge tone={t.date < d.today ? "bad" : t.date === d.today ? "warn" : "neutral"}>{t.date < d.today ? "atrasada" : relativeDay(t.date, d.today)}</Badge>
                <span className="tabular">{money(t.amount)}</span>
              </span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-sm text-muted">Nenhuma conta pendente nos próximos 15 dias.</p>
      )}
    </Card>
  );
}

function TodayBlock({ d }: { d: LifeData }) {
  const a = todayAgenda(d);
  return (
    <Card>
      <CardTitle action={<More href="/meu-dia" label="Meu Dia" />}>Hoje · {fmtLongDate(d.today)}</CardTitle>
      {a.events.length === 0 && a.tasks.length === 0 && a.workouts.length === 0 ? (
        <p className="text-sm text-muted">Sem compromissos ou tarefas para hoje.</p>
      ) : (
        <ul className="space-y-1.5 text-sm">
          {a.events.map((e) => (
            <li key={e.id} className="flex gap-2">
              <CalendarClock className="mt-0.5 size-4 shrink-0 text-muted" />
              <span className="w-11 shrink-0 tabular text-muted">{e.all_day ? "dia" : timeOf(e.start_at)}</span>
              <span className="truncate">{e.title}</span>
            </li>
          ))}
          {a.workouts.map((w) => (
            <li key={w.id} className="flex gap-2">
              <Dumbbell className="mt-0.5 size-4 shrink-0 text-muted" /> <span className="truncate">Treino: {w.name}</span>
            </li>
          ))}
          {a.tasks.slice(0, 6).map((t) => (
            <li key={t.id} className="flex gap-2">
              <CheckSquare className="mt-0.5 size-4 shrink-0 text-muted" />
              <span className="truncate">{t.title}</span>
              {t.due_date! < d.today && <Badge tone="bad">atrasada</Badge>}
              {t.priority === 1 && <Badge tone="warn">alta</Badge>}
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

function HabitsBlock({ d }: { d: LifeData }) {
  const a = todayAgenda(d);
  return (
    <Card>
      <CardTitle action={<More href="/habitos" />}>Hábitos de hoje</CardTitle>
      {a.habits.length ? (
        <div className="space-y-1">
          {a.habits.map((h) => (
            <HabitCheck key={h.id} habit={h} date={d.today} log={d.habitLogs.find((l) => l.habit_id === h.id && l.date === d.today)} />
          ))}
        </div>
      ) : (
        <p className="text-sm text-muted">Nenhum hábito programado para hoje.</p>
      )}
    </Card>
  );
}

function GoalsBlock({ d }: { d: LifeData }) {
  const goals = d.goals.filter((g) => g.status === "active").slice(0, 4);
  return (
    <Card>
      <CardTitle action={<More href="/metas" />}>Metas</CardTitle>
      {goals.length ? (
        <ul className="space-y-3">
          {goals.map((g) => (
            <li key={g.id}>
              <div className="mb-1 flex justify-between gap-2 text-sm">
                <span className="truncate">{g.title}</span>
                <span className="tabular text-muted">{num(goalPercent(g))}%</span>
              </div>
              <Progress value={goalPercent(g)} />
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-sm text-muted">Nenhuma meta ativa.</p>
      )}
    </Card>
  );
}

function CareerBlock({ d }: { d: LifeData }) {
  const job = d.jobs.find((j) => j.is_current);
  const open = d.applications.filter((a) => ["applied", "interview", "test", "offer"].includes(a.status)).length;
  const rep = job ? monthReport(job, d.workLogs.filter((w) => w.job_id === job.id), d.today.slice(0, 7)) : null;
  return (
    <Card>
      <CardTitle action={<More href="/carreira" />}>Evolução profissional</CardTitle>
      {job ? (
        <div className="grid grid-cols-3 gap-3">
          <Stat label="Cargo" value={<span className="text-sm">{job.role}</span>} hint={job.company} />
          <Stat label="Saldo de horas (mês)" value={fmtHours((rep?.balance ?? 0) / 60)} tone={(rep?.balance ?? 0) < 0 ? "bad" : undefined} />
          <Stat label="Processos ativos" value={open} />
        </div>
      ) : (
        <p className="text-sm text-muted">Cadastre seu trabalho para acompanhar jornada, horas extras e salário.</p>
      )}
    </Card>
  );
}

function StudyBlock({ d }: { d: LifeData }) {
  const due = d.cards.filter((c) => c.due_date <= d.today).length;
  const from = startOfWeek(d.today);
  const mins = d.time.filter((t) => t.study_plan_id && isoDateOf(t.started_at) >= from).reduce((s, t) => s + t.duration_sec, 0);
  return (
    <Card>
      <CardTitle action={<More href="/aprender" />}>Estudos</CardTitle>
      <div className="grid grid-cols-3 gap-3">
        <Stat label="Lições concluídas" value={d.lessons.length} />
        <Stat label="Flashcards hoje" value={due} tone={due ? "warn" : undefined} />
        <Stat label="Estudo na semana" value={fmtDuration(mins)} />
      </div>
    </Card>
  );
}

function HealthBlock({ d }: { d: LifeData }) {
  const from = startOfWeek(d.today);
  const workouts = d.sessions.filter((s) => s.date >= from).length;
  const kcal = d.meals.filter((m) => m.date === d.today).reduce((s, m) => s + Number(m.kcal), 0);
  const lastW = [...d.body].reverse().find((b) => b.weight_kg != null);
  return (
    <Card>
      <CardTitle action={<More href="/saude" />}>Academia e alimentação</CardTitle>
      <div className="grid grid-cols-3 gap-3">
        <Stat label="Treinos na semana" value={workouts} />
        <Stat label="Calorias hoje" value={num(kcal)} hint={d.health?.kcal_target ? `meta ${num(d.health.kcal_target)}` : undefined} />
        <Stat label="Peso" value={lastW ? `${num(lastW.weight_kg!, 1)} kg` : "—"} hint={lastW ? fmtDay(lastW.date) : undefined} />
      </div>
    </Card>
  );
}

function ProjectsBlock({ d }: { d: LifeData }) {
  const act = d.projects.filter((p) => p.status === "active").slice(0, 4);
  return (
    <Card>
      <CardTitle action={<More href="/projetos" />}>Projetos em desenvolvimento</CardTitle>
      {act.length ? (
        <ul className="space-y-3">
          {act.map((p) => {
            const ts = d.tasks.filter((t) => t.project_id === p.id);
            const pct = ts.length ? (ts.filter((t) => t.status === "done").length / ts.length) * 100 : 0;
            return (
              <li key={p.id}>
                <Link href={`/projetos/${p.id}`} className="mb-1 flex justify-between text-sm">
                  <span className="truncate">{p.name}</span>
                  <span className="tabular text-muted">{Math.round(pct)}%</span>
                </Link>
                <Progress value={pct} />
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="text-sm text-muted">Nenhum projeto ativo.</p>
      )}
    </Card>
  );
}

function NotificationsBlock() {
  const { data = [] } = useRows<AppNotification>("notifications", { filters: [["read_at", "is", null]], order: [["created_at", false]], limit: 4 });
  return (
    <Card>
      <CardTitle icon={<Bell className="size-4" />} action={<More href="/notificacoes" />}>Notificações importantes</CardTitle>
      {data.length ? (
        <ul className="space-y-2 text-sm">
          {data.map((n) => (
            <li key={n.id}>
              <Link href={n.link ?? "/notificacoes"} className="block">
                <span className="font-medium">{n.title}</span> <span className="text-muted">· {n.body}</span>
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-sm text-muted">Tudo em dia.</p>
      )}
    </Card>
  );
}

function SuggestionsBlock({ d, settings }: { d: LifeData; settings: ProfileSettings }) {
  const list = suggestions(d, settings).slice(0, 5);
  return (
    <Card>
      <CardTitle icon={<Sparkles className="size-4" />} action={<More href="/assistente" label="Assistente" />}>Sugestões personalizadas</CardTitle>
      {list.length ? (
        <ul className="space-y-2">
          {list.map((s) => (
            <li key={s.id}>
              <Link href={s.href} className="flex items-start gap-2 text-sm">
                <span className={cn("mt-1.5 size-1.5 shrink-0 rounded-full", s.level === "warn" ? "bg-warn" : s.level === "good" ? "bg-good" : "bg-accent")} />
                {s.text}
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-sm text-muted">Sem pendências: continue registrando para receber sugestões baseadas nos seus dados.</p>
      )}
      <p className="mt-2 text-[11px] text-muted">Sugestões calculadas no aparelho a partir dos seus registros.</p>
    </Card>
  );
}

function SummaryBlock({ d }: { d: LifeData }) {
  const week = startOfWeek(d.today);
  const month = d.today.slice(0, 7);
  const row = (from: string, inMonth: boolean) => {
    const inRange = (date: string) => (inMonth ? date.slice(0, 7) === month : date >= from && date <= d.today);
    const tx = d.tx.filter((t) => inRange(t.date) && t.kind !== "transfer");
    return {
      income: tx.filter((t) => t.kind === "income").reduce((s, t) => s + Number(t.amount), 0),
      expense: tx.filter((t) => t.kind === "expense").reduce((s, t) => s + Number(t.amount), 0),
      tasks: d.tasks.filter((t) => t.done_at && inRange(isoDateOf(t.done_at))).length,
      workouts: d.sessions.filter((s) => inRange(s.date)).length,
      habits: d.habits.length ? Math.round(d.habits.reduce((s, h) => s + consistency(h, d.habitLogs, inMonth ? `${month}-01` : from, d.today).rate, 0) / d.habits.length) : null,
    };
  };
  const w = row(week, false);
  const m = row(`${month}-01`, true);
  const rows: [string, string, string][] = [
    ["Receitas", money(w.income, { compact: true }), money(m.income, { compact: true })],
    ["Despesas", money(w.expense, { compact: true }), money(m.expense, { compact: true })],
    ["Tarefas concluídas", String(w.tasks), String(m.tasks)],
    ["Treinos", String(w.workouts), String(m.workouts)],
    ["Consistência dos hábitos", w.habits == null ? "—" : `${w.habits}%`, m.habits == null ? "—" : `${m.habits}%`],
  ];
  return (
    <Card>
      <CardTitle action={<More href="/relatorios" label="Relatórios" />}>Resumo semanal e mensal</CardTitle>
      <table className="w-full text-sm tabular">
        <thead>
          <tr className="text-xs text-muted">
            <th className="pb-1 text-left font-normal" />
            <th className="pb-1 text-right font-normal">Semana</th>
            <th className="pb-1 text-right font-normal">Mês</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r[0]} className="border-t border-border">
              <td className="py-1.5">{r[0]}</td>
              <td className="py-1.5 text-right">{r[1]}</td>
              <td className="py-1.5 text-right">{r[2]}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </Card>
  );
}

function LevelBlock({ d }: { d: LifeData }) {
  const c = activityCounts(d);
  const lv = levelFrom(xpFrom(c));
  const got = ACHIEVEMENTS.filter((a) => a.test(c));
  return (
    <Card>
      <CardTitle icon={<Trophy className="size-4" />}>Nível {lv.level}</CardTitle>
      <Progress value={lv.pct} />
      <p className="mt-1 text-xs text-muted tabular">
        {lv.into} / {lv.needed} XP para o nível {lv.level + 1} · {got.length} de {ACHIEVEMENTS.length} conquistas
      </p>
      {got.length > 0 && (
        <div className="mt-2 flex flex-wrap gap-1">
          {got.slice(-4).map((a) => (
            <Badge key={a.key} tone="accent">{a.title}</Badge>
          ))}
        </div>
      )}
    </Card>
  );
}

export default function DashboardPage() {
  const { profile, settings } = useAuth();
  const d = useLifeData();
  const blocks = dashboardOrder(settings).filter((b) => !b.hidden && moduleEnabled(settings, b.module));
  const render = (id: string) => {
    switch (id) {
      case "quick": return <QuickBlock />;
      case "finance": return <FinanceBlock d={d} settings={settings} />;
      case "bills": return <BillsBlock d={d} />;
      case "today": return <TodayBlock d={d} />;
      case "habits": return <HabitsBlock d={d} />;
      case "goals": return <GoalsBlock d={d} />;
      case "career": return <CareerBlock d={d} />;
      case "study": return <StudyBlock d={d} />;
      case "health": return <HealthBlock d={d} />;
      case "projects": return <ProjectsBlock d={d} />;
      case "notifications": return <NotificationsBlock />;
      case "suggestions": return <SuggestionsBlock d={d} settings={settings} />;
      case "summary": return <SummaryBlock d={d} />;
      case "level": return settings.gamification === false ? null : <LevelBlock d={d} />;
    }
    return null;
  };
  return (
    <div className="pt-[calc(env(safe-area-inset-top)+1rem)]">
      <div className="mb-4 flex items-start justify-between gap-2">
        <div>
          <p className="text-sm text-muted first-letter:uppercase">{fmtLongDate(d.today)}</p>
          <h1 className="text-2xl font-semibold tracking-tight">
            {greeting()}
            {profile?.display_name ? `, ${profile.display_name.split(" ")[0]}` : ""}
          </h1>
        </div>
        <Link href="/ajustes/painel" aria-label="Organizar painel" className="inline-flex size-9 items-center justify-center rounded-xl text-muted hover:bg-subtle">
          <Settings2 className="size-5" />
        </Link>
      </div>
      {d.loading ? (
        <div className="space-y-3">{[0, 1, 2].map((i) => <div key={i} className="h-28 animate-pulse rounded-2xl bg-subtle" />)}</div>
      ) : blocks.length ? (
        <div className="grid gap-3 md:grid-cols-2">
          {blocks.map((b) => {
            const el = render(b.id);
            return el ? (
              <section key={b.id} className={cn("animate-fade-in min-w-0", (b.id === "quick" || b.id === "finance" || b.id === "suggestions") && "md:col-span-2")}>
                {el}
              </section>
            ) : null;
          })}
        </div>
      ) : (
        <Empty title="Painel vazio" text="Todos os blocos estão ocultos." action={<Link href="/ajustes/painel" className="text-accent">Organizar painel</Link>} />
      )}
    </div>
  );
}
