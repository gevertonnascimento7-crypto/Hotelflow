"use client";

import { useEffect, useState } from "react";
import { useRows } from "./data";
import { todayISO } from "./format";
import type { Account, Category, Goal, Project } from "./types";

export const useCategories = () => useRows<Category>("categories", { order: [["name"]] });
export const useAccounts = () => useRows<Account>("accounts", { order: [["name"]] });
export const useProjects = () => useRows<Project>("projects", { order: [["name"]] });
export const useGoals = () => useRows<Goal>("goals", { order: [["deadline"]] });

/** Data de hoje no fuso do usuário, atualizada na virada do dia. */
export function useToday(): string {
  const [today, setToday] = useState(() => todayISO());
  useEffect(() => {
    const t = setInterval(() => setToday(todayISO()), 60_000);
    return () => clearInterval(t);
  }, []);
  return today;
}

export function useOnline(): boolean {
  const [online, setOnline] = useState(() => (typeof navigator === "undefined" ? true : navigator.onLine));
  useEffect(() => {
    const on = () => setOnline(true);
    const off = () => setOnline(false);
    window.addEventListener("online", on);
    window.addEventListener("offline", off);
    return () => {
      window.removeEventListener("online", on);
      window.removeEventListener("offline", off);
    };
  }, []);
  return online;
}
