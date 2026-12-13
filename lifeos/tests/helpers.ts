/**
 * Utilidades dos testes de segurança e ponta a ponta.
 * Só funcionam contra o Supabase LOCAL (tests/local-supabase). Os usuários de teste
 * usam o domínio example.com com o prefixo lo-test- e são apagados ao final.
 */
import { test } from "@playwright/test";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { randomUUID } from "node:crypto";
import pg from "pg";

export const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
const ANON = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "";
const SERVICE = process.env.SUPABASE_SERVICE_ROLE_KEY ?? "";
const DB_URL = process.env.TEST_DATABASE_URL ?? "postgres://postgres:postgres@localhost:54322/postgres";
export const PASSWORD = "senha-de-teste-123";

export const isLocal = /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(SUPABASE_URL) && !!ANON && !!SERVICE;

/** Pula a suíte inteira se o Supabase configurado não for o local. */
export function requireLocalStack() {
  test.skip(!isLocal, "Requer o Supabase local (tests/local-supabase/start.sh) e .env.local apontando para localhost.");
}

const opts = { auth: { persistSession: false, autoRefreshToken: false } };
export const anonClient = () => createClient(SUPABASE_URL, ANON, opts);
const admin = () => createClient(SUPABASE_URL, SERVICE, opts);

export async function sql<T = Record<string, unknown>>(query: string, params: unknown[] = []): Promise<T[]> {
  const c = new pg.Client({ connectionString: DB_URL });
  await c.connect();
  try {
    return (await c.query(query, params)).rows as T[];
  } finally {
    await c.end();
  }
}

export interface TestUser {
  id: string;
  email: string;
  client: SupabaseClient;
}

const created: string[] = [];

/** Cria (com e-mail liberado) e autentica um usuário de teste. */
export async function createUser(label: string): Promise<TestUser> {
  const email = `lo-test-${label}-${randomUUID().slice(0, 8)}@example.com`;
  await sql("insert into lifeos_private.allowed_emails (email) values ($1) on conflict do nothing", [email]);
  const { data, error } = await admin().auth.admin.createUser({ email, password: PASSWORD, email_confirm: true });
  if (error || !data.user) throw new Error(`createUser: ${error?.message}`);
  created.push(data.user.id);
  const client = anonClient();
  const s = await client.auth.signInWithPassword({ email, password: PASSWORD });
  if (s.error) throw new Error(`signIn: ${s.error.message}`);
  return { id: data.user.id, email, client };
}

/** Garante que a instância tenha um dono (senão o primeiro usuário de teste viraria dono). */
export async function ensureOwner(): Promise<TestUser | null> {
  const [row] = await sql<{ owner_id: string | null }>("select owner_id from lifeos_private.instance where id");
  return row?.owner_id ? null : createUser("owner");
}

/** Apaga arquivos e usuários de teste criados nesta execução. */
export async function cleanupUsers() {
  const a = admin();
  for (const id of created.splice(0)) {
    const { data } = await a.storage.from("lifeos-files").list(`${id}/testes`);
    if (data?.length) await a.storage.from("lifeos-files").remove(data.map((f) => `${id}/testes/${f.name}`));
    await a.auth.admin.deleteUser(id);
  }
  await sql("delete from lifeos_private.allowed_emails where email like 'lo-test-%@example.com'");
}
