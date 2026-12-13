"use client";

/**
 * Visão integrada dos dados do usuário (painel, Meu Dia, assistente e relatórios).
 * Cada consulta é independente e respeita RLS; o React Query compartilha o cache entre telas.
 */

import { useRows, useRpc } from "./data";
import { addDays, todayISO } from "./format";
import type {
  Account, Application, Asset, CalendarEvent, Category, Debt, Flashcard, Goal, Habit, HabitLog, HealthProfile, Job, LessonProgress,
  Meal, NetWorthSnapshot, Project, StudyPlan, Task, TimeEntry, Transaction, WaterLog, WorkLog, WorkoutPlan, WorkoutSession, BodyMeasurement, Skill,
} from "./types";

export function windowStart(days: number) {
  return addDays(todayISO(), -days);
}

export function useLifeData() {
  const today = todayISO();
  const yearAgo = addDays(today, -400);
  const ahead = addDays(today, 400);
  const tx = useRows<Transaction>("transactions", { filters: [["date", "gte", yearAgo], ["date", "lte", ahead]], order: [["date", false]] });
  const categories = useRows<Category>("categories", { order: [["name"]] });
  const accounts = useRows<Account>("accounts", { order: [["name"]] });
  const balances = useRpc<{ account_id: string; name: string; type: string; balance: number }[]>("account_balances");
  const debts = useRows<Debt>("debts", { order: [["balance", false]] });
  const assets = useRows<Asset>("assets", { order: [["current_value", false]] });
  const netWorth = useRows<NetWorthSnapshot>("net_worth_snapshots", { order: [["month"]] });
  const tasks = useRows<Task>("tasks", { order: [["due_date"], ["priority"]] });
  const events = useRows<CalendarEvent>("events", { order: [["start_at"]] });
  const habits = useRows<Habit>("habits", { filters: [["archived", "eq", false]], order: [["position"], ["created_at"]] });
  const habitLogs = useRows<HabitLog>("habit_logs", { filters: [["date", "gte", yearAgo]] });
  const goals = useRows<Goal>("goals", { order: [["deadline"]] });
  const projects = useRows<Project>("projects", { order: [["deadline"]] });
  const sessions = useRows<WorkoutSession>("workout_sessions", { filters: [["date", "gte", yearAgo]], order: [["date", false]] });
  const plans = useRows<WorkoutPlan>("workout_plans", { order: [["position"]] });
  const meals = useRows<Meal>("meals", { filters: [["date", "gte", addDays(today, -60)]], order: [["date", false]] });
  const water = useRows<WaterLog>("water_logs", { filters: [["date", "gte", addDays(today, -60)]] });
  const health = useRows<HealthProfile>("health_profile", {});
  const body = useRows<BodyMeasurement>("body_measurements", { order: [["date"]] });
  const time = useRows<TimeEntry>("time_entries", { filters: [["started_at", "gte", `${yearAgo}T00:00:00Z`]], order: [["started_at", false]] });
  const cards = useRows<Flashcard>("flashcards", { select: "id,deck,due_date,repetitions,lapses,language" });
  const lessons = useRows<LessonProgress>("lesson_progress", {});
  const studies = useRows<StudyPlan>("study_plans", { order: [["created_at", false]] });
  const jobs = useRows<Job>("jobs", { order: [["is_current", false]] });
  const workLogs = useRows<WorkLog>("work_logs", { filters: [["date", "gte", addDays(today, -400)]] });
  const applications = useRows<Application>("applications", { order: [["updated_at", false]] });
  const skills = useRows<Skill>("skills", {});
  const notesCount = useRows<{ id: string }>("notes", { select: "id" });

  const all = [tx, categories, accounts, tasks, habits, goals];
  return {
    today,
    loading: all.some((q) => q.isLoading),
    tx: tx.data ?? [],
    categories: categories.data ?? [],
    accounts: accounts.data ?? [],
    balances: balances.data ?? [],
    debts: debts.data ?? [],
    assets: assets.data ?? [],
    netWorth: netWorth.data ?? [],
    tasks: tasks.data ?? [],
    events: events.data ?? [],
    habits: habits.data ?? [],
    habitLogs: habitLogs.data ?? [],
    goals: goals.data ?? [],
    projects: projects.data ?? [],
    sessions: sessions.data ?? [],
    plans: plans.data ?? [],
    meals: meals.data ?? [],
    water: water.data ?? [],
    health: health.data?.[0] ?? null,
    body: body.data ?? [],
    time: time.data ?? [],
    cards: cards.data ?? [],
    lessons: lessons.data ?? [],
    studies: studies.data ?? [],
    jobs: jobs.data ?? [],
    workLogs: workLogs.data ?? [],
    applications: applications.data ?? [],
    skills: skills.data ?? [],
    notesCount: notesCount.data?.length ?? 0,
  };
}

export type LifeData = ReturnType<typeof useLifeData>;
