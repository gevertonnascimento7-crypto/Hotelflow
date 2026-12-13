"use client";

/**
 * Lembretes locais com horário exato (tarefas com lembrete e compromissos).
 * Funcionam enquanto o LifeOS estiver aberto (ou em segundo plano recente).
 * Com o app fechado, quem avisa é o Web Push diário (rota de cron) — que não tem precisão de minutos.
 */

import { fetchRows } from "./data";
import { addDays, isoDateOf, localToISO, timeOf, todayISO, weekday } from "./format";
import type { CalendarEvent, NotificationPrefs, Task } from "./types";

const FIRED_KEY = "lifeos-reminders-fired";

function fired(): Record<string, number> {
  try {
    return JSON.parse(localStorage.getItem(FIRED_KEY) ?? "{}");
  } catch {
    return {};
  }
}
function markFired(key: string) {
  const f = fired();
  f[key] = Date.now();
  // limpa entradas com mais de 3 dias
  for (const k of Object.keys(f)) if (Date.now() - f[k] > 3 * 86400000) delete f[k];
  localStorage.setItem(FIRED_KEY, JSON.stringify(f));
}

async function show(title: string, body: string, url: string, tag: string) {
  if (typeof Notification === "undefined" || Notification.permission !== "granted") return;
  const reg = await navigator.serviceWorker?.getRegistration();
  if (reg) await reg.showNotification(title, { body, tag, icon: "/icons/icon-192.png", badge: "/icons/badge-72.png", data: { url } });
  else new Notification(title, { body, tag });
}

/** Ocorrência de hoje de um compromisso recorrente (ou do próprio dia). */
export function occursOn(e: Pick<CalendarEvent, "start_at" | "recurrence" | "recurrence_until">, date: string, startDate: string): boolean {
  if (date < startDate) return false;
  if (e.recurrence_until && date > e.recurrence_until) return false;
  if (date === startDate) return true;
  switch (e.recurrence) {
    case "daily":
      return true;
    case "weekly":
      return weekday(date) === weekday(startDate);
    case "monthly":
      return date.slice(8) === startDate.slice(8);
    case "yearly":
      return date.slice(5) === startDate.slice(5);
    default:
      return false;
  }
}

async function check(prefs?: NotificationPrefs) {
  if (prefs?.all_enabled === false) return;
  const now = Date.now();
  const f = fired();
  const today = todayISO();
  if (prefs?.tasks?.enabled !== false) {
    const tasks = await fetchRows<Task>("tasks", { filters: [["status", "neq", "done"], ["reminder_at", "not_is", null]] }).catch(() => [] as Task[]);
    for (const t of tasks) {
      const at = new Date(t.reminder_at!).getTime();
      const key = `task:${t.id}:${t.reminder_at}`;
      if (at <= now && now - at < 6 * 3600000 && !f[key]) {
        markFired(key);
        await show("Lembrete de tarefa", t.title, "/meu-dia", key);
      }
    }
  }
  if (prefs?.events?.enabled !== false) {
    const events = await fetchRows<CalendarEvent>("events", { filters: [["start_at", "lte", localToISO(addDays(today, 1), "23:59")]] }).catch(() => [] as CalendarEvent[]);
    for (const e of events) {
      if (e.all_day || e.reminder_min == null) continue;
      const startDate = isoDateOf(e.start_at);
      if (!occursOn(e, today, startDate)) continue;
      const hhmm = timeOf(e.start_at);
      const startToday = new Date(localToISO(today, hhmm)).getTime();
      const at = startToday - e.reminder_min * 60000;
      const key = `event:${e.id}:${today}`;
      if (at <= now && now < startToday + 15 * 60000 && !f[key]) {
        markFired(key);
        await show("Compromisso", `${e.title} às ${hhmm}`, "/agenda", key);
      }
    }
  }
}

export function startLocalReminders(prefs?: NotificationPrefs): () => void {
  const run = () => check(prefs).catch(() => undefined);
  const first = setTimeout(run, 5000);
  const t = setInterval(run, 60_000);
  return () => {
    clearTimeout(first);
    clearInterval(t);
  };
}
