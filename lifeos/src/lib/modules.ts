import {
  BarChart3, Bell, Brain, Briefcase, CalendarDays, CheckSquare, Dumbbell, FolderKanban, GraduationCap, Home, Lightbulb,
  Repeat, Settings, ShoppingCart, Sparkles, Sun, Target, Timer, Wallet, type LucideIcon,
} from "lucide-react";
import type { ModuleKey, ProfileSettings } from "./types";

export interface NavItem {
  href: string;
  label: string;
  icon: LucideIcon;
  module?: ModuleKey;
  description?: string;
}

export const MODULES: { key: ModuleKey; label: string; description: string }[] = [
  { key: "finance", label: "Finanças", description: "Receitas, despesas, contas, planejamento e investimentos" },
  { key: "productivity", label: "Produtividade", description: "Tarefas, agenda, foco e planejamento" },
  { key: "habits", label: "Hábitos", description: "Checklist diário, sequências e consistência" },
  { key: "goals", label: "Metas de vida", description: "Metas de 30 dias a 10 anos e Minha Evolução" },
  { key: "career", label: "Carreira", description: "Trabalho, ponto, currículo, candidaturas e hotelaria" },
  { key: "health", label: "Saúde", description: "Treinos, alimentação e evolução corporal" },
  { key: "learning", label: "Aprender", description: "Inglês, espanhol, flashcards e planos de estudo" },
  { key: "opportunities", label: "Oportunidades", description: "Ideias de renda e viabilidade" },
  { key: "shopping", label: "Compras", description: "Lista de desejos, preços e impacto no orçamento" },
  { key: "projects", label: "Projetos", description: "Kanban, cronograma, custos e prompts de IA" },
  { key: "brain", label: "Segundo cérebro", description: "Notas, pastas, conexões e arquivos" },
  { key: "assistant", label: "Life Assistant", description: "Perguntas sobre seus dados" },
  { key: "reports", label: "Relatórios", description: "Semanal, mensal e anual com exportação" },
];

export const NAV: NavItem[] = [
  { href: "/", label: "Início", icon: Home },
  { href: "/meu-dia", label: "Meu Dia", icon: Sun, module: "productivity" },
  { href: "/financas", label: "Finanças", icon: Wallet, module: "finance" },
  { href: "/tarefas", label: "Tarefas", icon: CheckSquare, module: "productivity" },
  { href: "/agenda", label: "Agenda", icon: CalendarDays, module: "productivity" },
  { href: "/foco", label: "Foco", icon: Timer, module: "productivity" },
  { href: "/habitos", label: "Hábitos", icon: Repeat, module: "habits" },
  { href: "/metas", label: "Metas", icon: Target, module: "goals" },
  { href: "/carreira", label: "Carreira", icon: Briefcase, module: "career" },
  { href: "/saude", label: "Saúde", icon: Dumbbell, module: "health" },
  { href: "/aprender", label: "Aprender", icon: GraduationCap, module: "learning" },
  { href: "/oportunidades", label: "Oportunidades", icon: Lightbulb, module: "opportunities" },
  { href: "/compras", label: "Compras", icon: ShoppingCart, module: "shopping" },
  { href: "/projetos", label: "Projetos", icon: FolderKanban, module: "projects" },
  { href: "/cerebro", label: "Segundo cérebro", icon: Brain, module: "brain" },
  { href: "/assistente", label: "Life Assistant", icon: Sparkles, module: "assistant" },
  { href: "/relatorios", label: "Relatórios", icon: BarChart3, module: "reports" },
  { href: "/notificacoes", label: "Notificações", icon: Bell },
  { href: "/ajustes", label: "Ajustes", icon: Settings },
];

export function moduleEnabled(settings: ProfileSettings | undefined, key?: ModuleKey): boolean {
  if (!key) return true;
  return settings?.modules?.[key] !== false;
}

/** Blocos do painel inicial (ordem padrão). */
export const DASHBOARD_BLOCKS: { id: string; label: string; module?: ModuleKey }[] = [
  { id: "quick", label: "Registro rápido" },
  { id: "finance", label: "Saldo e mês", module: "finance" },
  { id: "bills", label: "Próximas contas", module: "finance" },
  { id: "today", label: "Hoje: compromissos e tarefas", module: "productivity" },
  { id: "habits", label: "Hábitos do dia", module: "habits" },
  { id: "goals", label: "Metas", module: "goals" },
  { id: "career", label: "Evolução profissional", module: "career" },
  { id: "study", label: "Estudos", module: "learning" },
  { id: "health", label: "Academia e alimentação", module: "health" },
  { id: "projects", label: "Projetos", module: "projects" },
  { id: "notifications", label: "Notificações", },
  { id: "suggestions", label: "Sugestões", },
  { id: "summary", label: "Resumo semanal e mensal" },
  { id: "level", label: "Nível e conquistas" },
];

export function dashboardOrder(settings: ProfileSettings | undefined) {
  const saved = settings?.dashboard ?? [];
  const known = new Set(saved.map((b) => b.id));
  const merged = [...saved.filter((b) => DASHBOARD_BLOCKS.some((d) => d.id === b.id)), ...DASHBOARD_BLOCKS.filter((d) => !known.has(d.id)).map((d) => ({ id: d.id, hidden: false }))];
  return merged.map((b) => ({ ...b, ...DASHBOARD_BLOCKS.find((d) => d.id === b.id)! }));
}
