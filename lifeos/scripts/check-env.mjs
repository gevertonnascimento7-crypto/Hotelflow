// Verificação antes do build (Vercel). Nunca imprime valores de chaves.
// - Bloqueia o build se a chave SECRETA estiver numa variável pública (NEXT_PUBLIC_),
//   pois ela seria embutida no código enviado aos navegadores.
// - Apenas avisa sobre valores ausentes ou mal formatados (o app mostra o diagnóstico).
import { existsSync } from "node:fs";
// Em máquinas locais as variáveis vêm de arquivos .env (na Vercel, do painel).
for (const f of [".env.local", ".env"]) if (existsSync(f)) process.loadEnvFile(f);

const pub = [process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY, process.env.NEXT_PUBLIC_SUPABASE_URL];

function role(v) {
  const part = String(v ?? "").replace(/["'`\s]/g, "").split(".")[1];
  if (!part) return null;
  try {
    return JSON.parse(Buffer.from(part, "base64url").toString()).role ?? null;
  } catch {
    return null;
  }
}

if (pub.some((v) => /sb_secret_/.test(String(v ?? "")) || role(v) === "service_role")) {
  console.error("\n[lifeos] ERRO: uma variável NEXT_PUBLIC_ contém a chave SECRETA (service_role) do Supabase.");
  console.error("[lifeos] Ela ficaria visível para qualquer pessoa. Build interrompido por segurança.");
  console.error("[lifeos] Use a chave anon/publishable em NEXT_PUBLIC_SUPABASE_ANON_KEY e a secreta só em SUPABASE_SERVICE_ROLE_KEY.\n");
  process.exit(1);
}

const url = String(process.env.NEXT_PUBLIC_SUPABASE_URL ?? "").trim();
if (!url) console.warn("[lifeos] Aviso: NEXT_PUBLIC_SUPABASE_URL não definida.");
else if (!/^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(url) && !/^["'`]?(NEXT_PUBLIC_SUPABASE_URL=)?["'`]?https:\/\/[a-z0-9-]+\.supabase\.(co|in)\/?["'`]?$/i.test(url))
  console.warn("[lifeos] Aviso: NEXT_PUBLIC_SUPABASE_URL fora do formato https://SEU-PROJETO.supabase.co — o app tentará corrigir.");
if (!process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY && !process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY)
  console.warn("[lifeos] Aviso: NEXT_PUBLIC_SUPABASE_ANON_KEY não definida.");
