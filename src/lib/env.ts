/**
 * Leitura tolerante das variáveis públicas do Supabase.
 * Valores colados pelo celular costumam vir com aspas, espaços, sem "https://",
 * com o nome da variável junto ou com o endereço do painel. Aqui tudo é
 * normalizado e, se ainda for inválido, o app mostra um diagnóstico em vez de travar.
 */

export type EnvProblem = "missing_url" | "invalid_url" | "missing_key" | "invalid_key" | "service_key";

function clean(raw: string | undefined): string {
  let v = (raw ?? "").trim();
  v = v.replace(/^[A-Z0-9_]+\s*=\s*/, ""); // "NOME=valor"
  v = v.replace(/^["'`]+|["'`]+$/g, "").trim(); // aspas
  return v;
}

export function normalizeSupabaseUrl(raw: string | undefined): string | null {
  let v = clean(raw).replace(/\s+/g, "");
  if (!v) return null;
  // Endereço do painel: https://supabase.com/dashboard/project/<ref>
  const dash = v.match(/supabase\.com\/dashboard\/project\/([a-z0-9]{10,40})/i);
  if (dash) return `https://${dash[1].toLowerCase()}.supabase.co`;
  if (!/^https?:\/\//i.test(v)) v = `https://${v}`;
  try {
    const u = new URL(v);
    if (!/^https?:$/.test(u.protocol) || (!u.hostname.includes(".") && u.hostname !== "localhost")) return null;
    return u.origin; // remove /rest/v1, barras finais etc.
  } catch {
    return null;
  }
}

/** Papel ("role") gravado numa chave JWT antiga do Supabase, se houver. */
function jwtRole(key: string): string | null {
  const part = key.split(".")[1];
  if (!part) return null;
  try {
    const json = typeof atob === "function" ? atob(part.replace(/-/g, "+").replace(/_/g, "/")) : Buffer.from(part, "base64").toString();
    return (JSON.parse(json) as { role?: string }).role ?? null;
  } catch {
    return null;
  }
}

export function normalizeSupabaseKey(raw: string | undefined): { key: string | null; problem: EnvProblem | null } {
  const key = clean(raw).replace(/\s+/g, "");
  if (!key) return { key: null, problem: "missing_key" };
  // Chave secreta nunca pode ir para o navegador
  if (key.startsWith("sb_secret_") || jwtRole(key) === "service_role") return { key: null, problem: "service_key" };
  const looksJwt = /^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(key);
  if (!looksJwt && !key.startsWith("sb_publishable_")) return { key: null, problem: "invalid_key" };
  return { key, problem: null };
}

export interface PublicSupabaseConfig {
  url: string | null;
  key: string | null;
  problem: EnvProblem | null;
}

export function resolvePublicConfig(rawUrl: string | undefined, rawKey: string | undefined): PublicSupabaseConfig {
  const url = normalizeSupabaseUrl(rawUrl);
  const { key, problem: keyProblem } = normalizeSupabaseKey(rawKey);
  const problem: EnvProblem | null = !clean(rawUrl) ? "missing_url" : !url ? "invalid_url" : keyProblem;
  return { url, key, problem };
}

/** Configuração usada pelo app (as variáveis NEXT_PUBLIC_ são embutidas no build). */
export const publicConfig = resolvePublicConfig(
  process.env.NEXT_PUBLIC_SUPABASE_URL,
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
);
