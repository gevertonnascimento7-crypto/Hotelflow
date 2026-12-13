/**
 * Revisão espaçada (algoritmo SM-2 simplificado).
 * Notas: 0 = errei, 3 = difícil, 4 = bom, 5 = fácil.
 */
import { addDays } from "../format";

export interface CardState {
  ease: number;
  interval_days: number;
  repetitions: number;
  lapses: number;
}

export function review(card: CardState, grade: 0 | 3 | 4 | 5, today: string) {
  let { ease, interval_days, repetitions, lapses } = { ...card, ease: Number(card.ease) };
  if (grade < 3) {
    repetitions = 0;
    interval_days = 1;
    lapses += 1;
  } else {
    repetitions += 1;
    if (repetitions === 1) interval_days = 1;
    else if (repetitions === 2) interval_days = grade === 5 ? 4 : 3;
    else interval_days = Math.round(interval_days * ease * (grade === 3 ? 0.85 : grade === 5 ? 1.3 : 1));
  }
  ease = Math.max(1.3, Math.min(5, ease + (0.1 - (5 - grade) * (0.08 + (5 - grade) * 0.02))));
  interval_days = Math.max(1, Math.min(36500, interval_days));
  return {
    ease: Math.round(ease * 100) / 100,
    interval_days,
    repetitions,
    lapses,
    due_date: addDays(today, interval_days),
  };
}

/** Similaridade entre duas frases (0–100), ignorando acentos, maiúsculas e pontuação. */
export function similarity(a: string, b: string): number {
  const norm = (s: string) =>
    s
      .toLowerCase()
      .normalize("NFD")
      .replace(/[̀-ͯ]/g, "")
      .replace(/[^a-z0-9ñ\s]/g, " ")
      .replace(/\s+/g, " ")
      .trim();
  const x = norm(a);
  const y = norm(b);
  if (!x && !y) return 100;
  const m = x.length;
  const n = y.length;
  const dp = Array.from({ length: n + 1 }, (_, j) => j);
  for (let i = 1; i <= m; i++) {
    let prev = dp[0];
    dp[0] = i;
    for (let j = 1; j <= n; j++) {
      const tmp = dp[j];
      dp[j] = Math.min(dp[j] + 1, dp[j - 1] + 1, prev + (x[i - 1] === y[j - 1] ? 0 : 1));
      prev = tmp;
    }
  }
  return Math.round((1 - dp[n] / Math.max(m, n)) * 100);
}

/** Respostas de tradução aceitam pequenas variações (acentos, pontuação, 1 erro de digitação a cada 8 letras). */
export function answerMatches(answer: string, accepted: string[]): boolean {
  return accepted.some((acc) => similarity(answer, acc) >= 88);
}
