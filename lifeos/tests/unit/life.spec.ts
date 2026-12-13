import { expect, test } from "@playwright/test";
import { answerMatches, review, similarity } from "../../src/lib/calc/srs";
import { consistency, currentStreak, bestStreak } from "../../src/lib/calc/habits";
import { nightMinutes, workedMinutes } from "../../src/lib/calc/work";
import { bmi, bmr, oneRepMax } from "../../src/lib/calc/health";
import { periodRange, shiftAnchor, toCSV } from "../../src/lib/report";
import { normalizeSupabaseKey, normalizeSupabaseUrl } from "../../src/lib/env";
import { addDays } from "../../src/lib/format";

test("SM-2: acerto aumenta o intervalo e erro reinicia", () => {
  const c0 = { ease: 2.5, interval_days: 0, repetitions: 0, lapses: 0 };
  const r1 = review(c0, 4, "2026-12-13");
  expect(r1.interval_days).toBe(1);
  expect(r1.due_date).toBe("2026-12-14");
  const r2 = review(r1, 4, "2026-12-14");
  expect(r2.interval_days).toBe(3);
  const r3 = review(r2, 4, "2026-12-17");
  expect(r3.interval_days).toBeGreaterThan(6);
  const fail = review(r3, 0, "2026-12-20");
  expect(fail.repetitions).toBe(0);
  expect(fail.interval_days).toBe(1);
  expect(fail.lapses).toBe(1);
  let c = { ...c0 };
  for (let i = 0; i < 10; i++) c = { ...review(c, 0, "2026-12-13") };
  expect(c.ease).toBe(1.3);
});

test("comparação de respostas ignora acentos e aceita erro pequeno", () => {
  expect(similarity("Olá, mundo!", "ola mundo")).toBe(100);
  expect(answerMatches("Good mornin", ["Good morning"])).toBe(true);
  expect(answerMatches("Good night", ["Good morning"])).toBe(false);
  expect(answerMatches("¿Dónde está el baño?", ["donde esta el bano"])).toBe(true);
});

test("hábitos: hoje em aberto não quebra a sequência", () => {
  const h = { id: "h", days: [0, 1, 2, 3, 4, 5, 6], target_count: 1, weekly_target: null, created_at: "2026-12-01T00:00:00Z" };
  const today = "2026-12-13";
  const logs = [1, 2, 3].map((n) => ({ habit_id: "h", date: addDays(today, -n), count: 1 }));
  expect(currentStreak(h, logs, today)).toBe(3);
  expect(currentStreak(h, [...logs, { habit_id: "h", date: today, count: 1 }], today)).toBe(4);
  expect(bestStreak(h, logs, today)).toBe(3);
  const c = consistency(h, logs, "2026-12-07", "2026-12-13");
  expect(c).toEqual({ done: 3, scheduled: 7, rate: 43 });
});

test("hábitos: dias não programados não contam", () => {
  // 2026-12-13 é domingo (0); hábito só em dias úteis
  const h = { id: "h", days: [1, 2, 3, 4, 5], target_count: 1, weekly_target: null, created_at: "2026-12-01T00:00:00Z" };
  const logs = ["2026-12-10", "2026-12-11"].map((date) => ({ habit_id: "h", date, count: 1 }));
  expect(currentStreak(h, logs, "2026-12-13")).toBe(2);
  expect(consistency(h, [], "2026-11-01", "2026-12-06").scheduled).toBe(4); // ter a sex, só após a criação
});

test("jornada: virada da meia-noite e adicional noturno", () => {
  expect(workedMinutes("08:00", "17:00", 60)).toBe(480);
  expect(workedMinutes("22:00", "06:00", 0)).toBe(480);
  expect(nightMinutes("22:00", "06:00")).toBe(420); // 22h–5h
  expect(nightMinutes("19:00", "07:00")).toBe(420);
  expect(nightMinutes("08:00", "17:00")).toBe(0);
  expect(nightMinutes("03:00", "09:00")).toBe(120);
});

test("saúde: fórmulas conhecidas", () => {
  expect(bmr(70, 175, 30, "male")).toBe(1649);
  expect(bmr(60, 165, 30, "female")).toBe(1320);
  expect(bmi(70, 175)).toBe(22.86);
  expect(oneRepMax(100, 1)).toBe(100);
  expect(oneRepMax(100, 10)).toBe(133.33);
  expect(oneRepMax(0, 5)).toBe(0);
});

test("relatórios: períodos e CSV para Excel pt-BR", () => {
  expect(periodRange("week", "2026-12-13", 0)).toMatchObject({ from: "2026-12-13", to: "2026-12-19" });
  expect(periodRange("week", "2026-12-13", 1)).toMatchObject({ from: "2026-12-07", to: "2026-12-13" });
  expect(periodRange("month", "2026-02-15")).toMatchObject({ from: "2026-02-01", to: "2026-02-28" });
  expect(periodRange("year", "2026-06-01")).toMatchObject({ from: "2026-01-01", to: "2026-12-31", label: "Ano de 2026" });
  expect(shiftAnchor("month", "2026-01-31", -1)).toBe("2025-12-01");
  const csv = toCSV([["Item", "Valor"], ["Mercado; feira", 12.5], ['Diz "oi"', 3]]);
  expect(csv.charCodeAt(0)).toBe(0xfeff);
  expect(csv.slice(1).split("\r\n")).toEqual(["Item;Valor", '"Mercado; feira";12,5', '"Diz ""oi""";3']);
});

test("variáveis do Supabase coladas pelo celular são normalizadas", () => {
  expect(normalizeSupabaseUrl(' "abcdefghijklmnop.supabase.co/rest/v1/" ')).toBe("https://abcdefghijklmnop.supabase.co");
  expect(normalizeSupabaseUrl("https://supabase.com/dashboard/project/abcdefghijklmnop")).toBe("https://abcdefghijklmnop.supabase.co");
  expect(normalizeSupabaseUrl("nada")).toBeNull();
  expect(normalizeSupabaseKey("sb_secret_xyz").problem).toBe("service_key");
  expect(normalizeSupabaseKey("NEXT_PUBLIC_SUPABASE_ANON_KEY=sb_publishable_abc").key).toBe("sb_publishable_abc");
  const svc = ["e30", Buffer.from(JSON.stringify({ role: "service_role" })).toString("base64url"), "sig"].join(".");
  expect(normalizeSupabaseKey(svc).problem).toBe("service_key");
});
