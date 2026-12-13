"use client";

import Link from "next/link";
import { useState } from "react";
import { Button, Field, Input } from "@/components/ui";
import { errorMessage } from "@/lib/errors";
import { getSupabase } from "@/lib/supabase";

export default function ForgotPage() {
  const [email, setEmail] = useState("");
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    const { error } = await getSupabase().auth.resetPasswordForEmail(email.trim(), { redirectTo: `${location.origin}/nova-senha` });
    setBusy(false);
    // mensagem neutra: não revela se o e-mail existe
    setMsg(error ? { ok: false, text: errorMessage(error) } : { ok: true, text: "Se existir uma conta com este e-mail, você receberá um link para criar uma nova senha." });
  }
  return (
    <form onSubmit={submit} className="space-y-4">
      <h1 className="text-2xl font-semibold tracking-tight">Recuperar senha</h1>
      <Field label="E-mail" htmlFor="email">
        <Input id="email" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
      </Field>
      {msg ? <p className={msg.ok ? "text-sm text-good" : "text-sm text-bad"}>{msg.text}</p> : null}
      <Button type="submit" size="lg" className="w-full" loading={busy}>Enviar link</Button>
      <p className="text-center text-sm"><Link href="/entrar" className="text-muted underline">Voltar</Link></p>
    </form>
  );
}
