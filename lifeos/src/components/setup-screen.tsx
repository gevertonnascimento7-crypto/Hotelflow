"use client";

import { DatabaseZap, Settings2 } from "lucide-react";
import { configProblem } from "@/lib/supabase";

const PROBLEMS: Record<string, string> = {
  missing_url: "A variável NEXT_PUBLIC_SUPABASE_URL não foi definida na Vercel.",
  invalid_url: "NEXT_PUBLIC_SUPABASE_URL não é um endereço válido. Use o Project URL (https://xxxx.supabase.co).",
  missing_key: "A variável NEXT_PUBLIC_SUPABASE_ANON_KEY não foi definida na Vercel.",
  invalid_key: "NEXT_PUBLIC_SUPABASE_ANON_KEY não parece uma chave anon/publishable válida.",
  service_key: "A chave SECRETA (service_role) foi colocada numa variável pública. Troque pela chave anon/publishable.",
};

export function SetupScreen({ kind }: { kind: "env" | "db" }) {
  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col justify-center gap-4 px-6 py-10">
      <div className="text-accent [&_svg]:size-10">{kind === "env" ? <Settings2 /> : <DatabaseZap />}</div>
      <h1 className="text-2xl font-semibold tracking-tight">{kind === "env" ? "Configuração necessária" : "Banco de dados não encontrado"}</h1>
      {kind === "env" ? (
        <>
          <p data-testid="setup-problem">{configProblem ? PROBLEMS[configProblem] : "Configure as variáveis do Supabase."}</p>
          <p className="text-sm text-muted">
            Na Vercel: Project → Settings → Environment Variables. Depois, em Deployments, toque em ⋯ → Redeploy (as variáveis só entram no app durante o build).
          </p>
        </>
      ) : (
        <p className="text-muted">
          O Supabase respondeu, mas as tabelas do LifeOS não existem. No Supabase, abra SQL Editor e execute, em ordem, as partes de lifeos/supabase/setup (parte-01, parte-02…).
        </p>
      )}
      <p className="text-sm text-muted">Diagnóstico sem expor chaves: abra /api/health neste mesmo endereço.</p>
    </main>
  );
}
