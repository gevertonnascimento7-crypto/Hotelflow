/** Gamificação opcional: XP calculado a partir dos registros reais (nada é armazenado à parte). */

export interface ActivityCounts {
  tasksDone: number;
  habitChecks: number;
  workouts: number;
  lessons: number;
  cardsReviewed: number;
  studyMinutes: number;
  goalsDone: number;
  notes: number;
  maxStreak: number;
  transactions: number;
}

export function xpFrom(c: ActivityCounts): number {
  return (
    c.tasksDone * 10 +
    c.habitChecks * 5 +
    c.workouts * 20 +
    c.lessons * 15 +
    c.cardsReviewed * 1 +
    Math.floor(c.studyMinutes / 10) * 2 +
    c.goalsDone * 100 +
    c.notes * 3 +
    c.transactions * 1
  );
}

/** Nível cresce com raiz quadrada: cada nível exige um pouco mais que o anterior. */
export function levelFrom(xp: number) {
  const level = Math.floor(Math.sqrt(xp / 100)) + 1;
  const curBase = Math.pow(level - 1, 2) * 100;
  const nextBase = Math.pow(level, 2) * 100;
  return { level, xp, into: xp - curBase, needed: nextBase - curBase, pct: Math.round(((xp - curBase) / (nextBase - curBase)) * 100) };
}

export const ACHIEVEMENTS: { key: string; title: string; description: string; test: (c: ActivityCounts) => boolean }[] = [
  { key: "first_task", title: "Primeiro passo", description: "Concluiu a primeira tarefa.", test: (c) => c.tasksDone >= 1 },
  { key: "tasks_100", title: "Executor", description: "100 tarefas concluídas.", test: (c) => c.tasksDone >= 100 },
  { key: "streak_7", title: "Uma semana firme", description: "Sequência de 7 dias em um hábito.", test: (c) => c.maxStreak >= 7 },
  { key: "streak_30", title: "Hábito formado", description: "Sequência de 30 dias em um hábito.", test: (c) => c.maxStreak >= 30 },
  { key: "workout_1", title: "Primeiro treino", description: "Registrou o primeiro treino.", test: (c) => c.workouts >= 1 },
  { key: "workout_50", title: "Constância na academia", description: "50 treinos registrados.", test: (c) => c.workouts >= 50 },
  { key: "lesson_10", title: "Estudante dedicado", description: "10 lições de idiomas concluídas.", test: (c) => c.lessons >= 10 },
  { key: "cards_500", title: "Memória afiada", description: "500 revisões de flashcards.", test: (c) => c.cardsReviewed >= 500 },
  { key: "goal_1", title: "Meta cumprida", description: "Concluiu a primeira meta.", test: (c) => c.goalsDone >= 1 },
  { key: "finance_50", title: "Controle financeiro", description: "50 lançamentos registrados.", test: (c) => c.transactions >= 50 },
  { key: "brain_20", title: "Segundo cérebro", description: "20 anotações criadas.", test: (c) => c.notes >= 20 },
];
