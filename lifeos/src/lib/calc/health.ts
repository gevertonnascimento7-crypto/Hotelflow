/**
 * Cálculos de saúde. São ESTIMATIVAS de acompanhamento (equações populacionais),
 * não substituem avaliação de nutricionista, médico ou educador físico.
 */

import { round2 } from "../format";

export const ACTIVITY_FACTORS = {
  sedentary: 1.2,
  light: 1.375,
  moderate: 1.55,
  active: 1.725,
  very_active: 1.9,
} as const;

export function ageFrom(birth: string, today: string): number {
  const [by, bm, bd] = birth.split("-").map(Number);
  const [ty, tm, td] = today.split("-").map(Number);
  let a = ty - by;
  if (tm < bm || (tm === bm && td < bd)) a--;
  return a;
}

/** Taxa metabólica basal — Mifflin-St Jeor (kcal/dia). */
export function bmr(weightKg: number, heightCm: number, age: number, sex: "male" | "female"): number {
  return Math.round(10 * weightKg + 6.25 * heightCm - 5 * age + (sex === "male" ? 5 : -161));
}

/** Gasto energético total estimado. Trabalho fisicamente ativo sobe um nível de atividade. */
export function tdee(bmrValue: number, level: keyof typeof ACTIVITY_FACTORS, physicalJob = false): number {
  const levels = Object.keys(ACTIVITY_FACTORS) as (keyof typeof ACTIVITY_FACTORS)[];
  const idx = Math.min(levels.length - 1, levels.indexOf(level) + (physicalJob ? 1 : 0));
  return Math.round(bmrValue * ACTIVITY_FACTORS[levels[idx]]);
}

export interface MacroTargets {
  kcal: number;
  protein: number;
  carbs: number;
  fat: number;
  water_ml: number;
}

/** Metas sugeridas (editáveis pelo usuário). */
export function suggestTargets(tdeeValue: number, weightKg: number, goal: "lose_fat" | "gain_muscle" | "maintain" | "conditioning"): MacroTargets {
  const kcal = Math.round(goal === "lose_fat" ? tdeeValue * 0.8 : goal === "gain_muscle" ? tdeeValue * 1.1 : tdeeValue);
  const protein = Math.round(weightKg * (goal === "maintain" ? 1.6 : 2.0));
  const fat = Math.round(weightKg * 0.8);
  const carbs = Math.max(0, Math.round((kcal - protein * 4 - fat * 9) / 4));
  return { kcal, protein, carbs, fat, water_ml: Math.round(weightKg * 35) };
}

export function bmi(weightKg: number, heightCm: number): number {
  const h = heightCm / 100;
  return round2(weightKg / (h * h));
}
export function bmiLabel(v: number): string {
  if (v < 18.5) return "abaixo do peso";
  if (v < 25) return "faixa adequada";
  if (v < 30) return "sobrepeso";
  return "obesidade";
}

/** Macronutrientes de uma porção a partir de valores por porção de referência. */
export function scaleFood(food: { portion_g: number; kcal: number; protein: number; carbs: number; fat: number }, grams: number) {
  const f = grams / Number(food.portion_g);
  return {
    kcal: round2(Number(food.kcal) * f),
    protein: round2(Number(food.protein) * f),
    carbs: round2(Number(food.carbs) * f),
    fat: round2(Number(food.fat) * f),
  };
}

export function sumMacros(items: { kcal: number | string; protein: number | string; carbs: number | string; fat: number | string }[]) {
  return items.reduce<{ kcal: number; protein: number; carbs: number; fat: number }>(
    (a, m) => ({
      kcal: round2(a.kcal + Number(m.kcal)),
      protein: round2(a.protein + Number(m.protein)),
      carbs: round2(a.carbs + Number(m.carbs)),
      fat: round2(a.fat + Number(m.fat)),
    }),
    { kcal: 0, protein: 0, carbs: 0, fat: 0 },
  );
}

/** 1RM estimado (Epley). */
export function oneRepMax(load: number, reps: number): number {
  if (reps <= 0 || load <= 0) return 0;
  if (reps === 1) return load;
  return round2(load * (1 + reps / 30));
}

export interface SetLike {
  exercise_id: string;
  reps: number;
  load_kg: number | string;
  session_date?: string;
}
/** Recordes por exercício: maior carga e maior 1RM estimado. */
export function personalRecords(sets: SetLike[]) {
  const out = new Map<string, { maxLoad: number; best1RM: number; date?: string; volume: number }>();
  for (const s of sets) {
    const load = Number(s.load_kg);
    const cur = out.get(s.exercise_id) ?? { maxLoad: 0, best1RM: 0, volume: 0 };
    const orm = oneRepMax(load, s.reps);
    cur.volume += load * s.reps;
    if (load > cur.maxLoad) cur.maxLoad = load;
    if (orm > cur.best1RM) {
      cur.best1RM = orm;
      cur.date = s.session_date;
    }
    out.set(s.exercise_id, cur);
  }
  return out;
}

export function sessionVolume(sets: { reps: number; load_kg: number | string }[]): number {
  return round2(sets.reduce((a, s) => a + s.reps * Number(s.load_kg), 0));
}
