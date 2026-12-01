"use client";

import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { publicConfig } from "./env";

/** Falso quando as variáveis estão ausentes ou inválidas (o app mostra o diagnóstico). */
export const isSupabaseConfigured = publicConfig.problem === null;
export const configProblem = publicConfig.problem;

let client: SupabaseClient | null = null;

/** Cliente único do navegador. A segurança vem das políticas RLS do banco. */
export function getSupabase(): SupabaseClient {
  if (!client) {
    if (!publicConfig.url || !publicConfig.key) throw new Error("Supabase não configurado");
    client = createClient(publicConfig.url, publicConfig.key, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
        flowType: "implicit",
        storageKey: "hotelflow-auth",
      },
      realtime: { params: { eventsPerSecond: 5 } },
    });
  }
  return client;
}
