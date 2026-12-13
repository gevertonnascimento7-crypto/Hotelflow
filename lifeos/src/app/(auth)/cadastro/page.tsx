"use client";

import Link from "next/link";
import { useState } from "react";
import { Button, Field, Input } from "@/components/ui";
import { errorMessage } from "@/lib/errors";
import { getSupabase } from "@/lib/supabase";

export default function SignupPage() {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [accept, setAccept] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (password.length < 8) return setError("A senha precisa ter pelo menos 8 caracteres.");
    if (!accept) return setError("Aceite a política de privacidade para continuar.");
    setBusy(true);
    const { data, error } = await getSupabase().auth.signUp({
      email: email.trim(),
      password,
      options: { data: { display_name: name.trim().slice(0, 80) }, emailRedirectTo: `${location.origin}/` },
    });
    setBusy(false);
    if (error) return setError(errorMessage(error));
    if (!data.session) setInfo("Conta criada. Confirme o e-mail enviado para sua caixa de entrada e depois entre.");
  }
  return (
    <form onSubmit={submit} className="space-y-4">
      <h1 className="text-2xl font-semibold tracking-tight">Criar conta</h1>
      <p className="text-sm text-muted">A primeira conta criada vira a dona desta instalação. Depois dela, o cadastro fica fechado até você liberar outros e-mails em Ajustes.</p>
      <Field label="Como quer ser chamado(a)?" htmlFor="name">
        <Input id="name" autoComplete="given-name" maxLength={80} value={name} onChange={(e) => setName(e.target.value)} />
      </Field>
      <Field label="E-mail" htmlFor="email">
        <Input id="email" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
      </Field>
      <Field label="Senha" htmlFor="password" hint="Mínimo de 8 caracteres. Use uma senha única.">
        <Input id="password" type="password" autoComplete="new-password" required minLength={8} value={password} onChange={(e) => setPassword(e.target.value)} />
      </Field>
      <label className="flex items-start gap-2 text-sm">
        <input type="checkbox" className="mt-1 accent-[var(--accent)]" checked={accept} onChange={(e) => setAccept(e.target.checked)} />
        <span>Li e aceito a <Link href="/privacidade" className="underline">política de privacidade</Link>.</span>
      </label>
      {error ? <p role="alert" className="text-sm text-bad">{error}</p> : null}
      {info ? <p className="text-sm text-good">{info}</p> : null}
      <Button type="submit" size="lg" className="w-full" loading={busy}>Criar conta</Button>
      <p className="text-center text-sm text-muted">Já tem conta? <Link href="/entrar" className="font-medium text-accent">Entrar</Link></p>
    </form>
  );
}
