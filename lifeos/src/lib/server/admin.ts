import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { publicConfig } from "../env";

/** Cliente com a chave service_role — SOMENTE no servidor (rotas de cron/push). */
export function adminClient(): SupabaseClient | null {
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  if (!publicConfig.url || !key) return null;
  return createClient(publicConfig.url, key, { auth: { persistSession: false, autoRefreshToken: false } });
}

export const isPushConfigured = !!(process.env.VAPID_PUBLIC_KEY && process.env.VAPID_PRIVATE_KEY && process.env.SUPABASE_SERVICE_ROLE_KEY);

/** Valida o token do usuário no Supabase e devolve o id (para rotas autenticadas). */
export async function userFromRequest(req: Request): Promise<{ id: string; token: string } | null> {
  const auth = req.headers.get("authorization") ?? "";
  const token = auth.startsWith("Bearer ") ? auth.slice(7) : "";
  if (!token || !publicConfig.url || !publicConfig.key) return null;
  const sb = createClient(publicConfig.url, publicConfig.key, { auth: { persistSession: false } });
  const { data, error } = await sb.auth.getUser(token);
  if (error || !data.user) return null;
  return { id: data.user.id, token };
}
