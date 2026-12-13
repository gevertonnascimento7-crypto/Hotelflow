"use client";

import Link from "next/link";
import { useState } from "react";
import { Button, Field, Input } from "@/components/ui";
import { errorMessage } from "@/lib/errors";
import { getSupabase } from "@/lib/supabase";

export default function LoginPage() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const { error } = await getSupabase().auth.signInWithPassword({ email: email.trim(), password });
    setBusy(false);
    if (error) setError(errorMessage(error));
  }
  return (
    <form onSubmit={submit} className="space-y-4">
      <h1 className="text-2xl font-semibold tracking-tight">Entrar</h1>
      <Field label="E-mail" htmlFor="email">
        <Input id="email" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
      </Field>
      <Field label="Senha" htmlFor="password">
        <Input id="password" type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} />
      </Field>
      {error ? <p role="alert" className="text-sm text-bad">{error}</p> : null}
      <Button type="submit" size="lg" className="w-full" loading={busy}>Entrar</Button>
      <div className="flex justify-between text-sm">
        <Link href="/recuperar" className="text-muted underline-offset-4 hover:underline">Esqueci a senha</Link>
        <Link href="/cadastro" className="font-medium text-accent">Criar conta</Link>
      </div>
      <p className="pt-4 text-center text-xs text-muted"><Link href="/privacidade" className="underline">Política de privacidade</Link></p>
    </form>
  );
}
