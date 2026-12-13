/**
 * Life Assistant — motor LOCAL baseado em regras e cálculos sobre os dados cadastrados.
 * Não usa inteligência artificial nem envia dados para fora. Cada resposta informa as fontes
 * e se os valores são registrados, estimados ou sugestões.
 */

import { expensesByCategory, monthSummary, planAdvice, reducibleExpenses } from "../calc/finance";
import { goalPercent, paceStatus, projectedDate } from "../calc/goals";
import { consistency, currentStreak, isDone, isScheduled } from "../calc/habits";
import { personalRecords, sessionVolume } from "../calc/health";
import { monthReport } from "../calc/work";
import { addDays, addMonths, diffDays, fmtDate, fmtDay, fmtDuration, isoDateOf, money, num, startOfWeek, timeOf, weekday } from "../format";
import type { LifeData } from "../life-data";
import { occursOn } from "../reminders";
import type { CalendarEvent, ModuleKey, ProfileSettings } from "../types";

export interface Answer {
  title: string;
  lines: string[];
  bullets?: string[];
  links?: { label: string; href: string }[];
  sources: string[];
  nature: "registrado" | "estimativa" | "sugestão" | "misto";
  needsConsent?: ModuleKey[];
}

export interface Suggestion {
  id: string;
  text: string;
  href: string;
  level: "warn" | "info" | "good";
}

const norm = (s: string) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");

export function emergencyFundValue(d: LifeData) {
  const liquid = d.assets.filter((a) => ["tesouro", "cdb", "lci_lca", "poupanca", "renda_fixa"].includes(a.type)).reduce((s, a) => s + Number(a.current_value), 0);
  const savings = d.balances.filter((b) => b.type === "savings").reduce((s, b) => s + Number(b.balance), 0);
  return liquid + savings;
}

export function financePlan(d: LifeData, settings: ProfileSettings) {
  return planAdvice({
    txs: d.tx,
    categories: d.categories,
    month: d.today.slice(0, 7),
    today: d.today,
    plan: settings.finance ?? {},
    emergencyFund: emergencyFundValue(d),
    highInterestDebts: d.debts.filter((x) => x.status !== "paid").map((x) => ({ name: x.name, monthly_rate: Number(x.monthly_rate), balance: Number(x.balance) })),
  });
}

/** Compromissos que acontecem numa data (expande recorrências). */
export function eventsOn(events: CalendarEvent[], date: string) {
  return events
    .filter((e) => occursOn(e, date, isoDateOf(e.start_at)))
    .sort((a, b) => (a.all_day ? -1 : b.all_day ? 1 : timeOf(a.start_at).localeCompare(timeOf(b.start_at))));
}

/** Conflitos de horário entre compromissos e com o expediente. */
export function scheduleConflicts(d: LifeData, from: string, days = 7) {
  const out: { date: string; a: string; b: string }[] = [];
  const job = d.jobs.find((j) => j.is_current && j.start_time && j.end_time);
  for (let i = 0; i < days; i++) {
    const date = addDays(from, i);
    const evs = eventsOn(d.events, date).filter((e) => !e.all_day);
    const spans = evs.map((e) => {
      const s = timeOf(e.start_at);
      const en = e.end_at ? timeOf(e.end_at) : addMinutes(s, 60);
      return { title: e.title, s, e: en };
    });
    if (job) {
      const works = job.schedule_type === "12x36" ? job.cycle_start != null && ((diffDays(date, job.cycle_start) % 2) + 2) % 2 === 0 : job.work_days.includes(weekday(date));
      const off = d.workLogs.some((w) => w.date === date && w.kind !== "work" && w.kind !== "holiday_work");
      if (works && !off) spans.push({ title: `Trabalho (${job.company})`, s: job.start_time!.slice(0, 5), e: job.end_time!.slice(0, 5) });
    }
    for (let x = 0; x < spans.length; x++)
      for (let y = x + 1; y < spans.length; y++) {
        const A = spans[x];
        const B = spans[y];
        const overlap = A.e > A.s && B.e > B.s ? A.s < B.e && B.s < A.e : false;
        if (overlap) out.push({ date, a: A.title, b: B.title });
      }
  }
  return out;
}
function addMinutes(t: string, m: number) {
  const [h, mi] = t.split(":").map(Number);
  const total = Math.min(23 * 60 + 59, h * 60 + mi + m);
  return `${String(Math.floor(total / 60)).padStart(2, "0")}:${String(total % 60).padStart(2, "0")}`;
}

export function todayAgenda(d: LifeData) {
  const tasks = d.tasks.filter((t) => t.status !== "done" && !t.parent_id && t.due_date && t.due_date <= d.today).sort((a, b) => a.priority - b.priority);
  const events = eventsOn(d.events, d.today);
  const habits = d.habits.filter((h) => isScheduled(h, d.today));
  const pendingHabits = habits.filter((h) => !isDone(h, d.habitLogs.find((l) => l.habit_id === h.id && l.date === d.today)?.count));
  const bills = d.tx.filter((t) => t.kind === "expense" && t.status === "pending" && t.date <= addDays(d.today, 3)).sort((a, b) => a.date.localeCompare(b.date));
  const workouts = d.plans.filter((p) => p.active && p.days.includes(weekday(d.today)));
  const trainedToday = d.sessions.some((s) => s.date === d.today);
  return { tasks, events, habits, pendingHabits, bills, workouts: trainedToday ? [] : workouts };
}

export function suggestions(d: LifeData, settings: ProfileSettings): Suggestion[] {
  const out: Suggestion[] = [];
  const overdueBills = d.tx.filter((t) => t.kind === "expense" && t.status === "pending" && t.date < d.today);
  if (overdueBills.length)
    out.push({ id: "bills-late", level: "warn", href: "/financas/contas", text: `${overdueBills.length} conta(s) atrasada(s) somando ${money(overdueBills.reduce((s, t) => s + Number(t.amount), 0))}.` });
  const lateTasks = d.tasks.filter((t) => t.status !== "done" && t.due_date && t.due_date < d.today);
  if (lateTasks.length) out.push({ id: "tasks-late", level: "warn", href: "/tarefas", text: `${lateTasks.length} tarefa(s) atrasada(s). Reagende ou divida em passos menores.` });
  if (d.tx.length) {
    const plan = financePlan(d, settings);
    for (const m of plan.messages.filter((x) => x.level !== "info").slice(0, 2)) out.push({ id: `fin-${m.text.slice(0, 20)}`, level: m.level, href: "/financas/planejamento", text: m.text });
    if (plan.emergencyTarget > 0 && plan.emergencyProgress < 100)
      out.push({ id: "emergency", level: "info", href: "/financas/planejamento", text: `Reserva de emergência: ${plan.emergencyProgress.toFixed(0)}% de ${money(plan.emergencyTarget)}.` });
  }
  for (const g of d.goals.filter((g) => g.status === "active" && paceStatus(g, d.today) === "behind").slice(0, 2))
    out.push({ id: `goal-${g.id}`, level: "info", href: `/metas?goal=${g.id}`, text: `Meta "${g.title}" abaixo do ritmo para o prazo.` });
  const lateProjects = d.projects.filter((p) => ["active", "planning"].includes(p.status) && p.deadline && p.deadline < d.today);
  if (lateProjects.length) out.push({ id: "projects-late", level: "warn", href: "/projetos", text: `Projeto(s) com prazo vencido: ${lateProjects.map((p) => p.name).join(", ")}.` });
  const due = d.cards.filter((c) => c.due_date <= d.today).length;
  if (due) out.push({ id: "cards", level: "info", href: "/aprender/flashcards", text: `${due} flashcard(s) para revisar hoje (cerca de ${Math.ceil(due / 4)} min).` });
  const weekFrom = startOfWeek(d.today);
  const planned = d.plans.filter((p) => p.active).reduce((s, p) => s + p.days.filter((x) => x <= weekday(d.today)).length, 0);
  const done = d.sessions.filter((s) => s.date >= weekFrom).length;
  if (planned > 0 && done < planned) out.push({ id: "workouts", level: "info", href: "/saude/treinos", text: `Treinos na semana: ${done} de ${planned} planejados até hoje.` });
  const conflicts = scheduleConflicts(d, d.today, 7);
  if (conflicts.length) out.push({ id: "conflicts", level: "warn", href: "/agenda", text: `Conflito de horário em ${fmtDay(conflicts[0].date)}: ${conflicts[0].a} × ${conflicts[0].b}.` });
  const nextStep = d.applications.find((a) => a.next_step_date && a.next_step_date >= d.today && a.next_step_date <= addDays(d.today, 3));
  if (nextStep) out.push({ id: "app", level: "info", href: "/carreira/candidaturas", text: `Processo seletivo: ${nextStep.next_step ?? "próxima etapa"} na ${nextStep.company} em ${fmtDate(nextStep.next_step_date)}.` });
  return out;
}

function consentOk(settings: ProfileSettings, mods: ModuleKey[]): ModuleKey[] {
  const c = settings.assistant?.consent ?? {};
  return mods.filter((m) => c[m] !== true);
}

const HELP: string[] = [
  "Quanto posso gastar este mês?",
  "Quais contas estão próximas do vencimento?",
  "Como posso melhorar minha situação financeira?",
  "O que preciso fazer hoje?",
  "Como está minha evolução na academia?",
  "Estou cumprindo minhas metas?",
  "Quais projetos estão atrasados?",
  "Como posso melhorar meu espanhol?",
  "Quais competências profissionais devo desenvolver?",
  "Como organizar melhor minha semana?",
  "Quais oportunidades de renda devo pesquisar?",
  "Compare este mês com o anterior",
  "Tenho conflitos de horário?",
  "Gere um relatório da semana",
];
export const EXAMPLE_QUESTIONS = HELP;

type Intent = { key: string; mods: ModuleKey[]; test: RegExp };
const INTENTS: Intent[] = [
  { key: "spend", mods: ["finance"], test: /(quanto|posso).*(gastar|gasto)|sobra|orcamento do mes/ },
  { key: "bills", mods: ["finance"], test: /conta|venc|boleto|pagar/ },
  { key: "finance", mods: ["finance"], test: /financ|economiz|dinheiro|investir|investimento|divida|reserva/ },
  { key: "conflicts", mods: ["productivity", "career"], test: /conflit|choque|sobrepos/ },
  { key: "today", mods: ["productivity", "habits", "finance", "health"], test: /hoje|meu dia|fazer agora|prioridad/ },
  { key: "gym", mods: ["health"], test: /academia|treino|forca|musculac|carga|recorde/ },
  { key: "health", mods: ["health"], test: /aliment|caloria|dieta|peso|agua|proteina/ },
  { key: "goals", mods: ["goals"], test: /meta|objetivo/ },
  { key: "projects", mods: ["projects", "productivity"], test: /projeto/ },
  { key: "language", mods: ["learning"], test: /espanhol|ingles|idioma|flashcard|vocabul|pronunc/ },
  { key: "skills", mods: ["career"], test: /competenc|habilidade|carreira|profissional|curriculo|salario|emprego/ },
  { key: "report", mods: ["finance", "productivity", "habits", "health", "learning", "goals"], test: /relatorio|resumo|balanco/ },
  { key: "compare", mods: ["finance", "productivity", "habits"], test: /compar|mes passado|anterior/ },
  { key: "week", mods: ["productivity", "habits", "career"], test: /semana|organizar|planej|rotina/ },
  { key: "income", mods: ["opportunities"], test: /renda|oportunidade|ganhar mais|negocio|freela/ },
  { key: "habits", mods: ["habits"], test: /habito|sequencia|consistenc/ },
];

export function detectIntent(q: string): Intent | null {
  const n = norm(q);
  return INTENTS.find((i) => i.test.test(n)) ?? null;
}

export function answer(question: string, d: LifeData, settings: ProfileSettings): Answer {
  const intent = detectIntent(question);
  if (!intent)
    return {
      title: "Ainda não sei responder isso",
      lines: ["O assistente local entende perguntas sobre finanças, agenda, hábitos, metas, saúde, estudos, carreira e projetos. Experimente:"],
      bullets: HELP.slice(0, 8),
      sources: [],
      nature: "sugestão",
    };
  const missing = consentOk(settings, intent.mods);
  if (missing.length === intent.mods.length)
    return { title: "Autorização necessária", lines: ["Para responder, autorize o assistente a consultar os módulos abaixo (Life Assistant → Permissões)."], sources: [], nature: "sugestão", needsConsent: missing };

  const month = d.today.slice(0, 7);
  const prevMonth = addMonths(`${month}-01`, -1).slice(0, 7);
  switch (intent.key) {
    case "spend": {
      const p = financePlan(d, settings);
      if (p.income <= 0)
        return {
          title: "Quanto você pode gastar",
          lines: ["Ainda não há receitas registradas, então não dá para calcular uma margem de gastos.", p.committed > 0 ? `Despesas do mês já lançadas: ${money(p.committed)}.` : "Também não há despesas lançadas neste mês."],
          bullets: ["Registre seu salário e outras receitas em Finanças → Lançamentos (ou como receita recorrente em Contas)."],
          links: [{ label: "Lançar receita", href: "/financas/lancamentos" }],
          sources: ["Lançamentos"],
          nature: "registrado",
        };
      return {
        title: "Quanto você pode gastar",
        lines: [
          `Renda considerada: ${money(p.income)} ${p.basis === "month" ? "(registrada neste mês)" : "(média dos últimos meses)"}.`,
          `Despesas do mês (pagas e a pagar): ${money(p.committed)}.`,
          `Reserva para poupar (${settings.finance?.savings_pct ?? 20}% configurado): ${money(p.savingsTarget)}.`,
          p.free > 0
            ? `Disponível para gastos livres: ${money(p.free)} — cerca de ${money(p.dailyAllowance)} por dia nos ${p.daysLeft} dias restantes.`
            : `Não há margem para gastos livres: faltam ${money(-p.free)} para fechar o mês com a reserva planejada.`,
        ],
        bullets: p.messages.map((m) => m.text),
        links: [{ label: "Planejamento financeiro", href: "/financas/planejamento" }],
        sources: ["Lançamentos", "Configuração de percentuais"],
        nature: "estimativa",
      };
    }
    case "bills": {
      const pending = d.tx.filter((t) => t.kind === "expense" && t.status === "pending" && t.date <= addDays(d.today, 15)).sort((a, b) => a.date.localeCompare(b.date));
      if (!pending.length) return { title: "Contas", lines: ["Nenhuma conta pendente nos próximos 15 dias."], sources: ["Lançamentos"], nature: "registrado" };
      const late = pending.filter((t) => t.date < d.today);
      return {
        title: "Contas a vencer",
        lines: [`${pending.length} conta(s) pendente(s) até ${fmtDate(addDays(d.today, 15))}, somando ${money(pending.reduce((s, t) => s + Number(t.amount), 0))}.`, late.length ? `${late.length} já estão atrasadas.` : "Nenhuma atrasada."],
        bullets: pending.slice(0, 12).map((t) => `${fmtDay(t.date)} · ${t.description} · ${money(t.amount)}${t.date < d.today ? " (atrasada)" : ""}`),
        links: [{ label: "Ver contas", href: "/financas/contas" }],
        sources: ["Lançamentos pendentes"],
        nature: "registrado",
      };
    }
    case "finance": {
      const p = financePlan(d, settings);
      const cats = expensesByCategory(d.tx, d.categories, month);
      const reduce = reducibleExpenses(cats);
      const costly = d.debts.filter((x) => x.status !== "paid" && Number(x.monthly_rate) >= 2);
      const bullets: string[] = [];
      if (costly.length) bullets.push(`1º Quitar dívidas caras: ${costly.map((c) => `${c.name} (${num(c.monthly_rate, 1)}% a.m.)`).join(", ")}. Use o simulador de quitação.`);
      if (p.emergencyProgress < 100) bullets.push(`${costly.length ? "2º" : "1º"} Completar a reserva de emergência: faltam ${money(Math.max(0, p.emergencyTarget - emergencyFundValue(d)))}.`);
      if (reduce.length) bullets.push(`Despesas não essenciais com maior peso: ${reduce.map((c) => `${c.name} (${money(c.total)})`).join(", ")}.`);
      if (p.income > 0) bullets.push(`Taxa de poupança do mês: ${num(monthSummary(d.tx, month).savingsRate, 1)}% da renda.`);
      bullets.push("Depois disso, direcione a sobra para metas de longo prazo (veja a área educativa e os simuladores).");
      return { title: "Como melhorar suas finanças", lines: ["Ordem sugerida, baseada nos seus registros:"], bullets, links: [{ label: "Simuladores", href: "/financas/simuladores" }, { label: "Aprender sobre investimentos", href: "/financas/aprender" }], sources: ["Lançamentos", "Dívidas", "Investimentos"], nature: "sugestão" };
    }
    case "today": {
      const a = todayAgenda(d);
      const bullets = [
        ...a.events.map((e) => `${e.all_day ? "Dia todo" : timeOf(e.start_at)} · ${e.title}`),
        ...a.tasks.slice(0, 8).map((t) => `${t.priority === 1 ? "[alta] " : ""}${t.title}${t.due_date! < d.today ? " (atrasada)" : ""}`),
        ...a.bills.map((t) => `Conta: ${t.description} · ${money(t.amount)} · ${fmtDay(t.date)}`),
        ...a.workouts.map((w) => `Treino: ${w.name}`),
        ...(a.pendingHabits.length ? [`Hábitos pendentes: ${a.pendingHabits.map((h) => h.name).join(", ")}`] : []),
      ];
      return {
        title: "Seu dia",
        lines: bullets.length ? ["Prioridades em ordem: compromissos com horário, tarefas de alta prioridade e atrasadas, contas e hábitos."] : ["Nada agendado para hoje. Bom momento para planejar a semana ou avançar num projeto."],
        bullets,
        links: [{ label: "Abrir Meu Dia", href: "/meu-dia" }],
        sources: ["Agenda", "Tarefas", "Hábitos", "Contas", "Treinos"],
        nature: "registrado",
      };
    }
    case "gym": {
      const since = addDays(d.today, -30);
      const recent = d.sessions.filter((s) => s.date >= since);
      const prev = d.sessions.filter((s) => s.date < since && s.date >= addDays(d.today, -60));
      const weeks = recent.length / 4.3;
      return {
        title: "Evolução na academia",
        lines: [
          `${recent.length} treino(s) nos últimos 30 dias (${num(weeks, 1)} por semana), contra ${prev.length} nos 30 dias anteriores.`,
          d.body.length ? `Peso mais recente: ${num(d.body[d.body.length - 1].weight_kg ?? 0, 1)} kg em ${fmtDate(d.body[d.body.length - 1].date)}.` : "Sem medidas corporais registradas.",
        ],
        links: [{ label: "Treinos e recordes", href: "/saude/treinos" }, { label: "Evolução corporal", href: "/saude/corpo" }],
        sources: ["Sessões de treino", "Medidas"],
        nature: "registrado",
      };
    }
    case "health": {
      const todayMeals = d.meals.filter((m) => m.date === d.today);
      const kcal = todayMeals.reduce((s, m) => s + Number(m.kcal), 0);
      const prot = todayMeals.reduce((s, m) => s + Number(m.protein), 0);
      const water = d.water.filter((w) => w.date === d.today).reduce((s, w) => s + w.ml, 0);
      const h = d.health;
      return {
        title: "Alimentação de hoje",
        lines: [
          `Calorias: ${num(kcal)}${h?.kcal_target ? ` de ${num(h.kcal_target)} kcal` : " kcal (sem meta definida)"}.`,
          `Proteínas: ${num(prot)}${h?.protein_target ? ` de ${h.protein_target} g` : " g"}.`,
          `Água: ${num(water)}${h?.water_target_ml ? ` de ${num(h.water_target_ml)} ml` : " ml"}.`,
          "Valores de alimentos de referência são aproximados; este acompanhamento não substitui um nutricionista.",
        ],
        links: [{ label: "Diário alimentar", href: "/saude/alimentacao" }],
        sources: ["Refeições", "Água", "Perfil de saúde"],
        nature: "misto",
      };
    }
    case "goals": {
      const active = d.goals.filter((g) => g.status === "active");
      if (!active.length) return { title: "Metas", lines: ["Você ainda não tem metas ativas."], links: [{ label: "Criar meta", href: "/metas" }], sources: ["Metas"], nature: "registrado" };
      const labels = { ahead: "adiantada", on_track: "no ritmo", behind: "atrasada", no_deadline: "sem prazo" };
      return {
        title: "Suas metas",
        lines: [`${active.length} meta(s) ativa(s); ${d.goals.filter((g) => g.status === "done").length} concluída(s). Situação = % atingido comparado com % do prazo decorrido.`],
        bullets: active.map((g) => {
          const proj = projectedDate(g, d.today);
          return `${g.title}: ${num(goalPercent(g))}% · ${labels[paceStatus(g, d.today)]}${proj ? ` · no ritmo atual termina em ${fmtDate(proj)}` : ""}`;
        }),
        links: [{ label: "Minha Evolução", href: "/metas/evolucao" }],
        sources: ["Metas", "Histórico de progresso"],
        nature: "misto",
      };
    }
    case "projects": {
      const act = d.projects.filter((p) => ["active", "planning"].includes(p.status));
      const late = act.filter((p) => p.deadline && p.deadline < d.today);
      const bullets = act.map((p) => {
        const ts = d.tasks.filter((t) => t.project_id === p.id);
        const pct = ts.length ? Math.round((ts.filter((t) => t.status === "done").length / ts.length) * 100) : 0;
        const lateTasks = ts.filter((t) => t.status !== "done" && t.due_date && t.due_date < d.today).length;
        return `${p.name}: ${pct}% concluído${p.deadline ? ` · prazo ${fmtDate(p.deadline)}` : ""}${p.deadline && p.deadline < d.today ? " · ATRASADO" : ""}${lateTasks ? ` · ${lateTasks} tarefa(s) atrasada(s)` : ""}`;
      });
      return { title: "Projetos", lines: [late.length ? `${late.length} projeto(s) com prazo vencido.` : "Nenhum projeto com prazo vencido."], bullets, links: [{ label: "Projetos", href: "/projetos" }], sources: ["Projetos", "Tarefas"], nature: "registrado" };
    }
    case "language": {
      const lang = /espanhol/.test(norm(question)) ? "es" : /ingles/.test(norm(question)) ? "en" : null;
      const ls = d.lessons.filter((l) => !lang || l.language === lang);
      const due = d.cards.filter((c) => c.due_date <= d.today && (!lang || c.language === lang)).length;
      const weak = ls.filter((l) => l.best_score < 80);
      const name = lang === "es" ? "espanhol" : lang === "en" ? "inglês" : "idiomas";
      return {
        title: `Como melhorar seu ${name}`,
        lines: [`${ls.length} lição(ões) concluída(s); ${due} flashcard(s) para revisar hoje.`],
        bullets: [
          due ? `Revise os ${due} flashcards pendentes (revisão espaçada consolida a memória).` : "Adicione o vocabulário das lições aos flashcards.",
          weak.length ? `Refaça as lições com nota abaixo de 80%: ${weak.map((w) => w.lesson_key).slice(0, 4).join(", ")}.` : "Avance para a próxima lição do seu nível.",
          "Pratique as situações de hotelaria em voz alta (reconhecimento de voz no Chrome do Android).",
          "Revise o histórico de erros: os mesmos padrões costumam se repetir.",
        ],
        links: [{ label: "Aprender idiomas", href: "/aprender" }],
        sources: ["Lições", "Flashcards", "Histórico de erros"],
        nature: "sugestão",
      };
    }
    case "skills": {
      const gaps = d.skills.filter((s) => s.target_level && s.target_level > s.level).sort((a, b) => b.target_level! - b.level - (a.target_level! - a.level));
      const job = d.jobs.find((j) => j.is_current);
      return {
        title: "Competências para desenvolver",
        lines: [job ? `Cargo atual: ${job.role} na ${job.company}.` : "Cadastre seu trabalho atual em Carreira."],
        bullets: gaps.length
          ? gaps.map((s) => `${s.name}: nível ${s.level} → meta ${s.target_level}`)
          : ["Defina níveis-alvo nas suas competências para ver as maiores lacunas.", "Para hotelaria: idiomas (inglês/espanhol), atendimento, resolução de conflitos e sistemas de reservas costumam ser valorizados."],
        links: [{ label: "Competências", href: "/carreira/competencias" }],
        sources: ["Competências", "Trabalho atual"],
        nature: "sugestão",
      };
    }
    case "compare": {
      const a = monthSummary(d.tx, month);
      const b = monthSummary(d.tx, prevMonth);
      const doneA = d.tasks.filter((t) => t.done_at && t.done_at.slice(0, 7) === month).length;
      const doneB = d.tasks.filter((t) => t.done_at && t.done_at.slice(0, 7) === prevMonth).length;
      const wA = d.sessions.filter((s) => s.date.slice(0, 7) === month).length;
      const wB = d.sessions.filter((s) => s.date.slice(0, 7) === prevMonth).length;
      return {
        title: "Este mês × mês anterior",
        lines: ["O mês atual ainda está em andamento."],
        bullets: [
          `Receitas: ${money(a.income)} × ${money(b.income)}`,
          `Despesas: ${money(a.expense)} × ${money(b.expense)}`,
          `Resultado: ${money(a.result)} × ${money(b.result)}`,
          `Tarefas concluídas: ${doneA} × ${doneB}`,
          `Treinos: ${wA} × ${wB}`,
        ],
        links: [{ label: "Relatórios", href: "/relatorios" }],
        sources: ["Lançamentos", "Tarefas", "Treinos"],
        nature: "registrado",
      };
    }
    case "conflicts": {
      const c = scheduleConflicts(d, d.today, 14);
      return {
        title: "Conflitos de horário (14 dias)",
        lines: [c.length ? `${c.length} conflito(s) encontrado(s).` : "Nenhum conflito entre compromissos e expediente."],
        bullets: c.map((x) => `${fmtDate(x.date)}: ${x.a} × ${x.b}`),
        links: [{ label: "Agenda", href: "/agenda" }],
        sources: ["Agenda", "Escala de trabalho"],
        nature: "registrado",
      };
    }
    case "week": {
      const from = d.today;
      const to = addDays(d.today, 6);
      const tasks = d.tasks.filter((t) => t.status !== "done" && !t.parent_id && (!t.due_date || t.due_date <= to));
      const load = tasks.reduce((s, t) => s + (t.estimate_min ?? 30), 0);
      const conflicts = scheduleConflicts(d, from, 7);
      const job = d.jobs.find((j) => j.is_current);
      return {
        title: "Organizar a semana",
        lines: [
          `${tasks.length} tarefa(s) em aberto para os próximos 7 dias (≈ ${fmtDuration(load * 60)} estimados; tarefas sem estimativa contam 30 min).`,
          job ? `Escala ${job.schedule_type}: reserve blocos de foco fora do expediente.` : "Cadastre sua escala de trabalho para planejar os horários livres.",
        ],
        bullets: [
          "Distribua as tarefas de alta prioridade nos primeiros dias.",
          "Defina no máximo 3 prioridades por dia em Meu Dia.",
          ...(conflicts.length ? [`Resolva ${conflicts.length} conflito(s) de horário na agenda.`] : []),
          "Use o Pomodoro (Foco) para tarefas longas e registre o tempo.",
        ],
        links: [{ label: "Planejamento semanal", href: "/agenda?view=week" }],
        sources: ["Tarefas", "Agenda", "Trabalho"],
        nature: "sugestão",
      };
    }
    case "income":
      return {
        title: "Oportunidades de renda",
        lines: ["O LifeOS não inventa vagas nem rendimentos: cadastre oportunidades que você encontrar e avalie-as com critérios objetivos."],
        bullets: [
          "Comece pelas que aproveitam o que você já sabe (ex.: idiomas, atendimento, desenvolvimento de apps).",
          "Compare investimento inicial, horas por semana e risco na área Oportunidades.",
          "Use a calculadora de viabilidade antes de investir dinheiro.",
        ],
        links: [{ label: "Oportunidades", href: "/oportunidades" }],
        sources: ["Oportunidades cadastradas"],
        nature: "sugestão",
      };
    case "habits": {
      const from = addDays(d.today, -29);
      return {
        title: "Hábitos (30 dias)",
        lines: ["Consistência = dias programados cumpridos. Perder um dia não zera seu progresso."],
        bullets: d.habits.map((h) => `${h.name}: ${consistency(h, d.habitLogs, from, d.today).rate}% · sequência ${currentStreak(h, d.habitLogs, d.today)} dia(s)`),
        links: [{ label: "Hábitos", href: "/habitos" }],
        sources: ["Hábitos"],
        nature: "registrado",
      };
    }
    case "report":
    default: {
      const from = startOfWeek(d.today);
      const tx = d.tx.filter((t) => t.date >= from && t.date <= d.today && t.kind !== "transfer");
      const inc = tx.filter((t) => t.kind === "income").reduce((s, t) => s + Number(t.amount), 0);
      const exp = tx.filter((t) => t.kind === "expense").reduce((s, t) => s + Number(t.amount), 0);
      const done = d.tasks.filter((t) => t.done_at && isoDateOf(t.done_at) >= from).length;
      const vol = d.sessions.filter((s) => s.date >= from).length;
      const study = d.time.filter((t) => t.study_plan_id && isoDateOf(t.started_at) >= from).reduce((s, t) => s + t.duration_sec, 0);
      return {
        title: "Resumo da semana",
        lines: [`De ${fmtDate(from)} até hoje.`],
        bullets: [`Receitas ${money(inc)} · despesas ${money(exp)}`, `${done} tarefa(s) concluída(s)`, `${vol} treino(s)`, `Estudo registrado: ${fmtDuration(study)}`],
        links: [{ label: "Relatório completo", href: "/relatorios" }],
        sources: ["Vários módulos"],
        nature: "registrado",
      };
    }
  }
}

/** Resumo compacto (texto) dos módulos autorizados — usado SOMENTE se a IA externa estiver ativada. */
export function contextSummary(d: LifeData, settings: ProfileSettings): string {
  const c = settings.assistant?.consent ?? {};
  const parts: string[] = [`Data de hoje: ${d.today}.`];
  const month = d.today.slice(0, 7);
  if (c.finance) {
    const s = monthSummary(d.tx, month);
    const cats = expensesByCategory(d.tx, d.categories, month).slice(0, 6);
    parts.push(`Finanças do mês: receitas ${s.income}, despesas ${s.expense}, pendentes ${s.pendingExpense}. Maiores categorias: ${cats.map((x) => `${x.name} ${x.total}`).join("; ")}. Dívidas: ${d.debts.map((x) => `${x.name} saldo ${x.balance} juros ${x.monthly_rate}%a.m.`).join("; ") || "nenhuma"}.`);
  }
  if (c.productivity) {
    const a = todayAgenda(d);
    parts.push(`Hoje: ${a.events.length} compromissos, ${a.tasks.length} tarefas pendentes até hoje (${a.tasks.slice(0, 8).map((t) => t.title).join("; ")}).`);
  }
  if (c.habits) parts.push(`Hábitos: ${d.habits.map((h) => `${h.name} ${consistency(h, d.habitLogs, addDays(d.today, -29), d.today).rate}%`).join("; ")}.`);
  if (c.goals) parts.push(`Metas ativas: ${d.goals.filter((g) => g.status === "active").map((g) => `${g.title} ${goalPercent(g)}%`).join("; ")}.`);
  if (c.health) parts.push(`Treinos 30 dias: ${d.sessions.filter((s) => s.date >= addDays(d.today, -30)).length}.`);
  if (c.learning) parts.push(`Lições concluídas: ${d.lessons.length}; flashcards para hoje: ${d.cards.filter((x) => x.due_date <= d.today).length}.`);
  if (c.career) parts.push(`Trabalho atual: ${d.jobs.filter((j) => j.is_current).map((j) => `${j.role} ${j.schedule_type}`).join("; ") || "não cadastrado"}. Competências: ${d.skills.map((s) => `${s.name} ${s.level}/5`).join("; ")}.`);
  if (c.projects) parts.push(`Projetos ativos: ${d.projects.filter((p) => p.status === "active").map((p) => p.name).join("; ")}.`);
  return parts.join("\n");
}

/** Estatísticas para gamificação. */
export function activityCounts(d: LifeData) {
  return {
    tasksDone: d.tasks.filter((t) => t.status === "done").length,
    habitChecks: d.habitLogs.filter((l) => {
      const h = d.habits.find((x) => x.id === l.habit_id);
      return h ? isDone(h, l.count) : false;
    }).length,
    workouts: d.sessions.length,
    lessons: d.lessons.length,
    cardsReviewed: d.cards.reduce((s, c) => s + c.repetitions + c.lapses, 0),
    studyMinutes: Math.round(d.time.filter((t) => t.study_plan_id).reduce((s, t) => s + t.duration_sec, 0) / 60),
    goalsDone: d.goals.filter((g) => g.status === "done").length,
    notes: d.notesCount,
    maxStreak: Math.max(0, ...d.habits.map((h) => currentStreak(h, d.habitLogs, d.today))),
    transactions: d.tx.length,
  };
}

export { monthReport, personalRecords, sessionVolume };
