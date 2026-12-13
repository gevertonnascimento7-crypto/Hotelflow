"use client";

/**
 * Camada de dados do LifeOS.
 * - Leitura com React Query; tabelas selecionadas ficam em cache no IndexedDB para consulta offline.
 * - Escrita online direto no Supabase (RLS garante que cada usuário só mexe nos próprios dados).
 * - Sem conexão, tabelas selecionadas entram numa fila (outbox) com IDs gerados no aparelho,
 *   o que torna o reenvio idempotente (sem duplicar registros).
 * - Atualizações podem levar `expected` (updated_at lido): se o servidor tiver outra versão,
 *   nada é sobrescrito em silêncio — vira um conflito para o usuário decidir.
 */

import { QueryClient, useQuery, useQueryClient } from "@tanstack/react-query";
import { useCallback, useSyncExternalStore } from "react";
import { ConflictError, OfflineError, isNetworkError } from "./errors";
import { uuid } from "./format";
import { idb } from "./offline/idb";
import { getSupabase } from "./supabase";

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: { staleTime: 30_000, gcTime: 10 * 60_000, retry: 1, refetchOnWindowFocus: true, networkMode: "always" },
    mutations: { networkMode: "always" },
  },
});

/** Tabelas que podem ser gravadas sem internet (sincronizadas depois). */
export const OFFLINE_WRITE_TABLES = new Set([
  "transactions",
  "tasks",
  "events",
  "habit_logs",
  "meals",
  "water_logs",
  "notes",
  "workout_sessions",
  "workout_sets",
  "body_measurements",
  "time_entries",
  "flashcards",
  "goal_progress",
  "work_logs",
]);

/** Tabelas cuja leitura fica disponível offline (se o usuário permitir nas configurações). */
export const OFFLINE_READ_TABLES = new Set([
  ...OFFLINE_WRITE_TABLES,
  "categories",
  "accounts",
  "goals",
  "habits",
  "exercises",
  "workout_plans",
  "workout_plan_items",
  "foods",
  "jobs",
  "projects",
  "folders",
]);

export type Op = "eq" | "neq" | "gte" | "lte" | "gt" | "lt" | "is" | "in" | "ilike" | "contains" | "not_is";
export type Filter = [string, Op, unknown];
export interface ListQuery {
  select?: string;
  filters?: Filter[];
  order?: [string, boolean?][];
  limit?: number;
}
type Row = Record<string, unknown> & { id?: string };

// ------------------------------------------------------------------ usuário e preferências

let currentUser: string | null = null;
let offlineCacheEnabled = true;
export function setDataUser(uid: string | null) {
  currentUser = uid;
}
export function setOfflineCache(enabled: boolean) {
  offlineCacheEnabled = enabled;
}

// ------------------------------------------------------------------ outbox (fila offline)

export interface OutboxEntry {
  seq?: number;
  uid: string;
  table: string;
  op: "insert" | "update" | "delete";
  id: string;
  payload?: Row;
  expected?: string | null;
  created_at: string;
}
export interface ConflictEntry {
  seq?: number;
  uid: string;
  table: string;
  id: string;
  local: Row;
  server: Row | null;
  created_at: string;
}
export interface FailedEntry {
  seq?: number;
  entry: OutboxEntry;
  message: string;
  created_at: string;
}

let outboxSnapshot: OutboxEntry[] = [];
let conflictCount = 0;
let failedCount = 0;
let syncing = false;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

async function reloadOutbox() {
  try {
    const [all, conflicts, failed] = await Promise.all([
      idb.all<OutboxEntry>("outbox"),
      idb.all<ConflictEntry>("conflicts"),
      idb.all<FailedEntry>("failed"),
    ]);
    outboxSnapshot = all.filter((e) => e.uid === currentUser);
    conflictCount = conflicts.filter((c) => c.uid === currentUser).length;
    failedCount = failed.filter((f) => f.entry.uid === currentUser).length;
  } catch {
    outboxSnapshot = [];
  }
  emit();
}

const syncState = { pending: 0, conflicts: 0, failed: 0, syncing: false };
let syncStateSnap = { ...syncState };
function getSyncSnapshot() {
  const next = { pending: outboxSnapshot.length, conflicts: conflictCount, failed: failedCount, syncing };
  if (
    next.pending !== syncStateSnap.pending ||
    next.conflicts !== syncStateSnap.conflicts ||
    next.failed !== syncStateSnap.failed ||
    next.syncing !== syncStateSnap.syncing
  )
    syncStateSnap = next;
  return syncStateSnap;
}
const serverSnap = { pending: 0, conflicts: 0, failed: 0, syncing: false };
export function useSyncStatus() {
  return useSyncExternalStore(
    (cb) => {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    getSyncSnapshot,
    () => serverSnap,
  );
}
export function useOutbox(): OutboxEntry[] {
  return useSyncExternalStore(
    (cb) => {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    () => outboxSnapshot,
    () => outboxSnapshot,
  );
}

async function enqueue(entry: Omit<OutboxEntry, "uid" | "created_at">) {
  if (!currentUser) throw new OfflineError();
  await idb.add("outbox", { ...entry, uid: currentUser, created_at: new Date().toISOString() });
  await reloadOutbox();
}

/** Envia a fila ao servidor. Para no primeiro erro de rede; erros de validação vão para "falhas". */
export async function syncOutbox(): Promise<{ sent: number; conflicts: number }> {
  if (syncing || !currentUser) return { sent: 0, conflicts: 0 };
  if (typeof navigator !== "undefined" && navigator.onLine === false) return { sent: 0, conflicts: 0 };
  syncing = true;
  emit();
  const sb = getSupabase();
  let sent = 0;
  let conflicts = 0;
  try {
    const entries = (await idb.all<OutboxEntry>("outbox")).filter((e) => e.uid === currentUser).sort((a, b) => a.seq! - b.seq!);
    for (const e of entries) {
      try {
        if (e.op === "insert") {
          const { error } = await sb.from(e.table).upsert({ ...e.payload, id: e.id }, { onConflict: "id", ignoreDuplicates: true });
          if (error) throw error;
        } else if (e.op === "delete") {
          const { error } = await sb.from(e.table).delete().eq("id", e.id);
          if (error) throw error;
        } else {
          let q = sb.from(e.table).update(e.payload!).eq("id", e.id);
          if (e.expected) q = q.eq("updated_at", e.expected);
          const { data, error } = await q.select("id");
          if (error) throw error;
          if (!data || data.length === 0) {
            const { data: server } = await sb.from(e.table).select("*").eq("id", e.id).maybeSingle();
            await idb.add<ConflictEntry>("conflicts", {
              uid: e.uid,
              table: e.table,
              id: e.id,
              local: e.payload ?? {},
              server: (server as Row) ?? null,
              created_at: new Date().toISOString(),
            });
            conflicts++;
          }
        }
        await idb.del("outbox", e.seq!);
        sent++;
      } catch (err) {
        if (isNetworkError(err)) break;
        await idb.add<FailedEntry>("failed", {
          entry: e,
          message: String((err as { message?: string }).message ?? err),
          created_at: new Date().toISOString(),
        });
        await idb.del("outbox", e.seq!);
      }
    }
  } finally {
    syncing = false;
    await reloadOutbox();
  }
  if (sent > 0) queryClient.invalidateQueries();
  return { sent, conflicts };
}

export async function listConflicts(): Promise<ConflictEntry[]> {
  return (await idb.all<ConflictEntry>("conflicts")).filter((c) => c.uid === currentUser);
}
export async function listFailed(): Promise<FailedEntry[]> {
  return (await idb.all<FailedEntry>("failed")).filter((f) => f.entry.uid === currentUser);
}
/** keep = "mine" aplica a versão local sobre a do servidor; "server" descarta a local. */
export async function resolveConflict(c: ConflictEntry, keep: "mine" | "server") {
  if (keep === "mine") {
    const sb = getSupabase();
    if (c.server) {
      const { error } = await sb.from(c.table).update(c.local).eq("id", c.id);
      if (error) throw error;
    } else {
      const { error } = await sb.from(c.table).insert({ ...c.local, id: c.id });
      if (error) throw error;
    }
  }
  await idb.del("conflicts", c.seq!);
  await reloadOutbox();
  queryClient.invalidateQueries({ queryKey: [c.table] });
}
export async function discardFailed(f: FailedEntry) {
  await idb.del("failed", f.seq!);
  await reloadOutbox();
}

/** Recoloca um item que falhou na fila e tenta enviar de novo. */
export async function retryFailed(f: FailedEntry) {
  const { seq, ...entry } = f.entry;
  void seq;
  await idb.add("outbox", entry);
  await idb.del("failed", f.seq!);
  await reloadOutbox();
  return syncOutbox();
}

export function initOutbox() {
  reloadOutbox();
}

// ------------------------------------------------------------------ leitura

function applyFilters<T extends Row>(rows: T[], filters: Filter[] = []): T[] {
  return rows.filter((r) =>
    filters.every(([col, op, val]) => {
      const v = r[col] as unknown;
      switch (op) {
        case "eq":
          return v === val;
        case "neq":
          return v !== val;
        case "gte":
          return v != null && String(v) >= String(val);
        case "lte":
          return v != null && String(v) <= String(val);
        case "gt":
          return v != null && String(v) > String(val);
        case "lt":
          return v != null && String(v) < String(val);
        case "is":
          return val === null ? v == null : v === val;
        case "not_is":
          return val === null ? v != null : v !== val;
        case "in":
          return (val as unknown[]).includes(v);
        case "ilike":
          return String(v ?? "").toLowerCase().includes(String(val).replace(/%/g, "").toLowerCase());
        default:
          return true;
      }
    }),
  );
}

function cacheKey(table: string, q: ListQuery) {
  return `${currentUser}|${table}|${JSON.stringify(q)}`;
}

export async function fetchRows<T>(table: string, q: ListQuery = {}): Promise<T[]> {
  const sb = getSupabase();
  let query = sb.from(table).select(q.select ?? "*");
  for (const [col, op, val] of q.filters ?? []) {
    if (op === "not_is") query = query.not(col, "is", val as null);
    else if (op === "in") query = query.in(col, val as unknown[]);
    else if (op === "contains") query = query.contains(col, val as unknown[]);
    else query = query.filter(col, op, val as string);
  }
  for (const [col, asc] of q.order ?? []) query = query.order(col, { ascending: asc ?? true, nullsFirst: false });
  if (q.limit) query = query.limit(q.limit);
  const cacheable = OFFLINE_READ_TABLES.has(table) && offlineCacheEnabled && currentUser;
  try {
    const { data, error } = await query;
    if (error) throw error;
    if (cacheable) idb.put("cache", { key: cacheKey(table, q), data, at: Date.now() }).catch(() => undefined);
    return (data ?? []) as T[];
  } catch (err) {
    if (cacheable && isNetworkError(err)) {
      const hit = await idb.get<{ data: T[] }>("cache", cacheKey(table, q)).catch(() => undefined);
      if (hit) return hit.data;
    }
    throw err;
  }
}

function mergePending<T extends Row>(table: string, rows: T[], q: ListQuery, outbox: OutboxEntry[]): T[] {
  const mine = outbox.filter((e) => e.table === table);
  if (!mine.length) return rows;
  let out = [...rows];
  for (const e of mine) {
    if (e.op === "insert") {
      if (!out.some((r) => r.id === e.id)) {
        const candidate = { ...e.payload, id: e.id, created_at: e.created_at, _pending: true } as unknown as T;
        if (applyFilters([candidate], q.filters).length) out.push(candidate);
      }
    } else if (e.op === "update") {
      out = out.map((r) => (r.id === e.id ? ({ ...r, ...e.payload, _pending: true } as T) : r));
    } else {
      out = out.filter((r) => r.id !== e.id);
    }
  }
  for (const [col, asc] of [...(q.order ?? [])].reverse()) {
    out.sort((a, b) => {
      const x = a[col] as string | number | null;
      const y = b[col] as string | number | null;
      if (x == null && y == null) return 0;
      if (x == null) return 1;
      if (y == null) return -1;
      return (x < y ? -1 : x > y ? 1 : 0) * (asc === false ? -1 : 1);
    });
  }
  return out;
}

/** Lista registros de uma tabela (com cache offline e alterações pendentes aplicadas). */
export function useRows<T>(table: string, q: ListQuery = {}, opts: { enabled?: boolean } = {}) {
  const outbox = useOutbox();
  const result = useQuery({
    queryKey: [table, q],
    queryFn: () => fetchRows<T>(table, q),
    enabled: opts.enabled ?? true,
  });
  const data = result.data ? mergePending(table, result.data as Row[], q, outbox) : undefined;
  return { ...result, data: data as T[] | undefined };
}

/** Um único registro por id. */
export function useRow<T>(table: string, id: string | null | undefined) {
  const r = useRows<T>(table, { filters: [["id", "eq", id]] }, { enabled: !!id });
  return { ...r, data: r.data?.[0] };
}

export function useRpc<T>(name: string, args: Record<string, unknown> = {}, opts: { enabled?: boolean; key?: string[] } = {}) {
  return useQuery({
    queryKey: ["rpc", name, args, ...(opts.key ?? [])],
    queryFn: async () => {
      const { data, error } = await getSupabase().rpc(name, args);
      if (error) throw error;
      return data as T;
    },
    enabled: opts.enabled ?? true,
  });
}

export async function rpc<T>(name: string, args: Record<string, unknown> = {}): Promise<T> {
  const { data, error } = await getSupabase().rpc(name, args);
  if (error) throw error;
  return data as T;
}

// ------------------------------------------------------------------ escrita

/** Tabelas alteradas por gatilhos do banco quando outra muda. */
const DEPENDENTS: Record<string, string[]> = {
  goal_progress: ["goals"],
  tasks: ["activity_log"],
  projects: ["activity_log", "tasks", "project_stages", "transactions", "notes", "files", "prompts", "opportunities"],
  project_stages: ["activity_log", "tasks"],
  notes: ["note_versions"],
  prompts: ["prompt_versions"],
  transactions: ["recurrences"],
};

function invalidate(table: string) {
  queryClient.invalidateQueries({ queryKey: [table] });
  for (const t of DEPENDENTS[table] ?? []) queryClient.invalidateQueries({ queryKey: [t] });
  queryClient.invalidateQueries({ queryKey: ["rpc"] });
}

function canQueue(table: string) {
  return OFFLINE_WRITE_TABLES.has(table) && !!currentUser;
}

export async function insertRows<T>(table: string, input: Row | Row[]): Promise<T[]> {
  const rows = (Array.isArray(input) ? input : [input]).map((r) => ({ ...r, id: r.id ?? uuid() }));
  const offline = typeof navigator !== "undefined" && navigator.onLine === false;
  if (!offline) {
    try {
      const { data, error } = await getSupabase().from(table).insert(rows).select();
      if (error) {
        // reenvio de um insert que já chegou ao servidor: não duplica
        if (error.code === "23505" && /_pkey/.test(error.message)) {
          invalidate(table);
          return rows as unknown as T[];
        }
        throw error;
      }
      invalidate(table);
      return (data ?? []) as T[];
    } catch (err) {
      if (!isNetworkError(err) || !canQueue(table)) throw err;
    }
  }
  if (!canQueue(table)) throw new OfflineError();
  for (const r of rows) await enqueue({ table, op: "insert", id: r.id as string, payload: r });
  return rows as unknown as T[];
}

export async function insertRow<T>(table: string, row: Row): Promise<T> {
  return (await insertRows<T>(table, row))[0];
}

/** Atualiza; com `expected` (updated_at lido antes) detecta edição concorrente. */
export async function updateRow<T>(table: string, id: string, patch: Row, expected?: string | null): Promise<T | null> {
  const offline = typeof navigator !== "undefined" && navigator.onLine === false;
  const clean = { ...patch };
  delete clean.id;
  delete clean.user_id;
  delete clean.created_at;
  delete clean.updated_at;
  delete clean._pending;
  if (!offline) {
    try {
      let q = getSupabase().from(table).update(clean).eq("id", id);
      if (expected) q = q.eq("updated_at", expected);
      const { data, error } = await q.select();
      if (error) throw error;
      if (expected && (!data || data.length === 0)) {
        const { data: server } = await getSupabase().from(table).select("*").eq("id", id).maybeSingle();
        throw new ConflictError((server as Row) ?? null);
      }
      invalidate(table);
      return ((data ?? [])[0] ?? null) as T | null;
    } catch (err) {
      if (err instanceof ConflictError || !isNetworkError(err) || !canQueue(table)) throw err;
    }
  }
  if (!canQueue(table)) throw new OfflineError();
  // Se o registro ainda está na fila como inserção, só ajusta o conteúdo do insert
  const pendingInsert = outboxSnapshot.find((e) => e.table === table && e.id === id && e.op === "insert");
  if (pendingInsert) {
    await idb.put("outbox", { ...pendingInsert, payload: { ...pendingInsert.payload, ...clean } });
    await reloadOutbox();
  } else {
    await enqueue({ table, op: "update", id, payload: clean, expected: expected ?? null });
  }
  return null;
}

export async function deleteRow(table: string, id: string): Promise<void> {
  const offline = typeof navigator !== "undefined" && navigator.onLine === false;
  if (!offline) {
    try {
      const { error } = await getSupabase().from(table).delete().eq("id", id);
      if (error) throw error;
      invalidate(table);
      return;
    } catch (err) {
      if (!isNetworkError(err) || !canQueue(table)) throw err;
    }
  }
  if (!canQueue(table)) throw new OfflineError();
  const pendingInsert = outboxSnapshot.find((e) => e.table === table && e.id === id && e.op === "insert");
  if (pendingInsert) {
    // nunca chegou ao servidor: basta remover da fila
    for (const e of outboxSnapshot.filter((x) => x.table === table && x.id === id)) await idb.del("outbox", e.seq!);
    await reloadOutbox();
  } else {
    await enqueue({ table, op: "delete", id });
  }
}

/** Hook de conveniência: invalida consultas relacionadas após mutações compostas. */
export function useInvalidate() {
  const qc = useQueryClient();
  return useCallback((...tables: string[]) => tables.forEach((t) => qc.invalidateQueries({ queryKey: [t] })), [qc]);
}

/** Insere ou atualiza tabelas de linha única por usuário (chave = user_id). Requer conexão. */
export async function upsertSingle<T>(table: string, row: Row): Promise<T> {
  const clean = { ...row };
  delete clean.created_at;
  delete clean.updated_at;
  const { data, error } = await getSupabase().from(table).upsert(clean, { onConflict: "user_id" }).select().single();
  if (error) throw error;
  invalidate(table);
  return data as T;
}
