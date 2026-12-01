import { NextResponse } from "next/server";
import { publicConfig } from "@/lib/env";
import { isPushConfigured } from "@/lib/server/admin";

export const dynamic = "force-dynamic";

/**
 * Diagnóstico da publicação. Mostra apenas se cada item está OK — nunca as chaves.
 * O endereço do Supabase já é público (vai no código do navegador).
 */
export async function GET() {
  const { url, key, problem } = publicConfig;
  const result: Record<string, unknown> = {
    ok: false,
    config: {
      supabaseUrl: url ? new URL(url).host : null,
      problem,
      pushServerKey: isPushConfigured,
    },
    supabase: null as unknown,
    database: null as unknown,
  };

  if (url && key) {
    const headers = { apikey: key, Authorization: `Bearer ${key}` };
    try {
      const auth = await fetch(`${url}/auth/v1/health`, { headers, signal: AbortSignal.timeout(6000), cache: "no-store" });
      result.supabase = { reachable: true, auth: auth.ok ? "ok" : `status ${auth.status}` };
    } catch {
      result.supabase = { reachable: false };
    }
    try {
      // Visitante anônimo não tem acesso: 401/403 = tabela existe; 404 = banco não criado
      const res = await fetch(`${url}/rest/v1/profiles?select=id&limit=1`, { headers, signal: AbortSignal.timeout(6000), cache: "no-store" });
      const body = (await res.json().catch(() => ({}))) as { code?: string };
      const missing = res.status === 404 || body.code === "PGRST205" || body.code === "42P01";
      const badKey = res.status === 401 && /JWT|api key|apikey/i.test(JSON.stringify(body));
      result.database = { schema: missing ? "missing" : "ok", apiKey: badKey ? "rejected" : "ok" };
      result.ok = !missing && !badKey && (result.supabase as { auth?: string }).auth === "ok";
    } catch {
      result.database = { schema: "unknown" };
    }
  }

  return NextResponse.json(result, { status: result.ok ? 200 : 503, headers: { "cache-control": "no-store" } });
}
