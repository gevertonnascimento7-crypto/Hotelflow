import Anthropic from "@anthropic-ai/sdk";
import { createClient } from "@supabase/supabase-js";
import { NextResponse, type NextRequest } from "next/server";
import { publicConfig } from "@/lib/env";

export const dynamic = "force-dynamic";

/**
 * Assistente com IA externa (OPCIONAL). Só funciona se ANTHROPIC_API_KEY estiver
 * configurada no servidor (Vercel). A chave nunca vai para o navegador.
 * - Exige sessão válida do Supabase (o token do usuário é verificado).
 * - Recebe apenas a pergunta e o resumo dos módulos que o usuário autorizou.
 * - Não grava nem registra em log o conteúdo das perguntas.
 */

const MODEL = (process.env.AI_MODEL || "claude-opus-5-5").trim();
const KEY = process.env.ANTHROPIC_API_KEY?.trim();
// Modelos com troca automática de modelo quando há recusa por política (recurso do servidor da Anthropic).
const SUPPORTS_FALLBACK = /^claude-(opus-5-5|opus-5|sonnet-5-5|fable-5)/.test(MODEL);

const LIMIT = 20; // perguntas por usuário por hora (melhor esforço por instância)
const hits = new Map<string, number[]>();
function allowed(uid: string) {
  const now = Date.now();
  const recent = (hits.get(uid) ?? []).filter((t) => now - t < 3_600_000);
  if (recent.length >= LIMIT) return false;
  recent.push(now);
  hits.set(uid, recent);
  return true;
}

const SYSTEM = `Você é o Life Assistant do LifeOS, um app pessoal de organização de vida. Responda sempre em português do Brasil, de forma curta, prática e gentil (no máximo ~200 palavras, com listas quando ajudar).

Regras obrigatórias:
- Use somente os dados do contexto fornecido. Se faltar informação, diga o que falta e onde cadastrar no app. Nunca invente números, vagas, rendimentos, preços ou pesquisas de mercado.
- Deixe claro o que é dado registrado, o que é estimativa e o que é sugestão.
- Investimentos: nunca apresente retorno como garantido; não recomende produtos específicos; lembre que taxas mudam e devem ser conferidas em fontes oficiais atuais.
- Saúde: dê orientações gerais e recomende profissional de saúde para decisões clínicas, dietas restritivas ou dor.
- Você não executa ações: não faz pagamentos, investimentos, exclusões nem envia mensagens. Sugira o passo e onde fazer no app.
- Nunca peça senhas, dados bancários ou de cartão.`;

export async function GET() {
  return NextResponse.json({ configured: !!KEY, model: KEY ? MODEL : null });
}

export async function POST(req: NextRequest) {
  if (!KEY) return NextResponse.json({ error: "not_configured" }, { status: 503 });
  const { url, key } = publicConfig;
  if (!url || !key) return NextResponse.json({ error: "server_misconfigured" }, { status: 500 });

  const token = req.headers.get("authorization")?.replace(/^Bearer\s+/i, "");
  if (!token) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const sb = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data: auth, error: authError } = await sb.auth.getUser(token);
  if (authError || !auth.user) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  if (!allowed(auth.user.id)) return NextResponse.json({ error: "rate_limited" }, { status: 429 });

  let body: { question?: unknown; context?: unknown; history?: unknown };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "bad_request" }, { status: 400 });
  }
  const question = typeof body.question === "string" ? body.question.trim().slice(0, 1000) : "";
  const context = typeof body.context === "string" ? body.context.slice(0, 12_000) : "";
  if (!question) return NextResponse.json({ error: "bad_request" }, { status: 400 });
  const history: Anthropic.Beta.BetaMessageParam[] = Array.isArray(body.history)
    ? (body.history as { role?: unknown; text?: unknown }[])
        .filter((m) => (m.role === "user" || m.role === "assistant") && typeof m.text === "string")
        .slice(-6)
        .map((m) => ({ role: m.role as "user" | "assistant", content: String(m.text).slice(0, 2000) }))
    : [];
  while (history.length && history[0].role !== "user") history.shift();

  const client = new Anthropic({ apiKey: KEY, timeout: 60_000, maxRetries: 1 });
  try {
    const response = await client.beta.messages.create({
      model: MODEL,
      max_tokens: 2000,
      output_config: { effort: "low" },
      ...(SUPPORTS_FALLBACK ? { betas: ["server-side-fallback-2026-07-01"], fallbacks: "default" as const } : {}),
      system: SYSTEM,
      messages: [
        ...history,
        { role: "user", content: `Dados do usuário (somente os módulos autorizados):\n${context || "(nenhum módulo autorizado)"}\n\nPergunta: ${question}` },
      ],
    });
    if (response.stop_reason === "refusal") return NextResponse.json({ text: "Não posso responder a essa pergunta. Tente reformular.", model: response.model });
    const text = response.content
      .filter((b): b is Anthropic.Beta.BetaTextBlock => b.type === "text")
      .map((b) => b.text)
      .join("\n")
      .trim();
    return NextResponse.json({ text: text || "Sem resposta.", truncated: response.stop_reason === "max_tokens", model: response.model });
  } catch (error) {
    // registra só o tipo de erro, nunca o conteúdo
    if (error instanceof Anthropic.AuthenticationError) {
      console.error("assistant: chave da IA inválida");
      return NextResponse.json({ error: "ai_auth" }, { status: 502 });
    }
    if (error instanceof Anthropic.RateLimitError) return NextResponse.json({ error: "ai_rate_limited" }, { status: 429 });
    if (error instanceof Anthropic.BadRequestError) {
      console.error("assistant: requisição recusada pela IA", error.status);
      return NextResponse.json({ error: "ai_bad_request" }, { status: 502 });
    }
    if (error instanceof Anthropic.APIError) {
      console.error("assistant: erro da IA", error.status);
      return NextResponse.json({ error: "ai_unavailable" }, { status: 502 });
    }
    console.error("assistant: falha de conexão com a IA");
    return NextResponse.json({ error: "ai_unavailable" }, { status: 502 });
  }
}
