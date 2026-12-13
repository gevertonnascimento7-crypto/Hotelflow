"use client";

import { Bell, ChevronRight, Download, LayoutDashboard, LogOut, RefreshCw, Smartphone, Trash2, UserRound } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { useAction, useAuth, useConfirm, useTheme, useToast } from "@/components/providers";
import { Badge, Button, Card, CardTitle, Field, Input, Loading, PageHeader, Segmented, Select, Sheet, Toggle } from "@/components/ui";
import { cn } from "@/lib/cn";
import { rpc, useRpc } from "@/lib/data";
import { exportAllJSON, exportTransactionsCSV } from "@/lib/export";
import { MODULES } from "@/lib/modules";
import { clearAllOfflineData } from "@/lib/offline/idb";
import { canInstall, isStandalone, promptInstall, subscribePwa } from "@/lib/pwa";
import { listAllFiles, removeFiles, signedUrl, uploadFile } from "@/lib/storage";
import type { Accent, ModuleKey, ThemePref } from "@/lib/types";

const ACCENTS: { value: Accent; label: string; color: string }[] = [
  { value: "emerald", label: "Verde", color: "#059669" },
  { value: "blue", label: "Azul", color: "#2563eb" },
  { value: "violet", label: "Violeta", color: "#7c3aed" },
  { value: "amber", label: "Âmbar", color: "#b45309" },
  { value: "rose", label: "Rosa", color: "#e11d48" },
  { value: "cyan", label: "Ciano", color: "#0891b2" },
  { value: "slate", label: "Grafite", color: "#475569" },
];
const CURRENCIES = [["BRL", "Real (R$)"], ["USD", "Dólar (US$)"], ["EUR", "Euro (€)"]];
const TIMEZONES = ["America/Bahia", "America/Sao_Paulo", "America/Fortaleza", "America/Recife", "America/Belem", "America/Manaus", "America/Cuiaba", "America/Porto_Velho", "America/Rio_Branco", "America/Noronha", "Europe/Lisbon", "UTC"];

function usePwaState() {
  return useSyncExternalStore(
    subscribePwa,
    () => `${canInstall() ? 1 : 0}${isStandalone() ? 1 : 0}`,
    () => "00",
  );
}

export default function SettingsPage() {
  const router = useRouter();
  const { user, profile, settings, updateProfile, updateSettings, signOut } = useAuth();
  const { theme, accent, setTheme, setAccent } = useTheme();
  const action = useAction();
  const confirm = useConfirm();
  const toast = useToast();
  const pwa = usePwaState();
  const [name, setName] = useState(profile?.display_name ?? "");
  const [avatar, setAvatar] = useState<string | null>(null);
  const [exporting, setExporting] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    let alive = true;
    if (profile?.avatar_path) signedUrl(profile.avatar_path, 3600).then((u) => alive && setAvatar(u)).catch(() => undefined);
    return () => {
      alive = false;
    };
  }, [profile?.avatar_path]);

  if (!profile || !user) return <Loading />;

  async function changeTheme(t: ThemePref) {
    setTheme(t);
    await action(() => updateProfile({ theme: t }));
  }
  async function changeAccent(a: Accent) {
    setAccent(a);
    await action(() => updateProfile({ accent: a }));
  }
  async function uploadAvatar(f: File) {
    if (!f.type.startsWith("image/")) return toast("Escolha uma imagem.", "bad");
    await action(async () => {
      const path = await uploadFile(user!.id, "perfil", f);
      const old = profile!.avatar_path;
      await updateProfile({ avatar_path: path });
      if (old) await removeFiles([old]).catch(() => undefined);
    }, "Foto atualizada.");
  }
  async function removeAvatar() {
    const old = profile!.avatar_path;
    await action(async () => {
      await updateProfile({ avatar_path: null });
      if (old) await removeFiles([old]).catch(() => undefined);
      setAvatar(null);
    }, "Foto removida.");
  }
  async function run(kind: string, fn: () => Promise<void>) {
    setExporting(kind);
    await action(fn, "Arquivo gerado no seu aparelho.");
    setExporting(null);
  }
  async function toggleOfflineCache(v: boolean) {
    await action(async () => {
      await updateSettings({ offline_cache: v });
      if (!v) await clearAllOfflineData();
    }, v ? "Cache offline ativado." : "Cache offline desativado e apagado deste aparelho.");
  }
  async function logout() {
    if (!(await confirm({ title: "Sair da conta?", text: "Os dados guardados neste aparelho para uso offline serão apagados. Alterações ainda não sincronizadas serão perdidas.", confirm: "Sair" }))) return;
    await signOut();
    router.replace("/entrar");
  }

  return (
    <div>
      <PageHeader title="Ajustes" />
      <div className="space-y-3">
        <Card>
          <CardTitle>Perfil</CardTitle>
          <div className="mb-3 flex items-center gap-3">
            <button onClick={() => fileRef.current?.click()} className="relative size-16 shrink-0 overflow-hidden rounded-full bg-subtle" aria-label="Trocar foto de perfil">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              {avatar ? <img src={avatar} alt="" className="size-full object-cover" /> : <UserRound className="m-auto size-8 text-muted" />}
            </button>
            <input ref={fileRef} type="file" accept="image/jpeg,image/png,image/webp" className="hidden" aria-label="Foto de perfil" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) void uploadAvatar(f); }} />
            <div className="min-w-0 text-sm">
              <p className="truncate text-muted">{user.email}</p>
              {profile.avatar_path && <button className="text-xs text-bad" onClick={removeAvatar}>Remover foto</button>}
            </div>
          </div>
          <Field label="Como quer ser chamado">
            <div className="flex gap-2">
              <Input value={name} maxLength={80} onChange={(e) => setName(e.target.value)} />
              <Button variant="secondary" disabled={name.trim() === (profile.display_name ?? "")} onClick={() => action(() => updateProfile({ display_name: name.trim() || null }), "Nome salvo.")}>Salvar</Button>
            </div>
          </Field>
        </Card>

        <Card>
          <CardTitle>Aparência</CardTitle>
          <Segmented value={theme} onChange={changeTheme} options={[{ value: "system", label: "Automático" }, { value: "light", label: "Claro" }, { value: "dark", label: "Escuro" }]} />
          <p className="mb-2 mt-4 text-sm">Cor de destaque</p>
          <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Cor de destaque">
            {ACCENTS.map((a) => (
              <button key={a.value} role="radio" aria-checked={accent === a.value} aria-label={a.label} title={a.label} onClick={() => changeAccent(a.value)} className={cn("size-9 rounded-full ring-offset-2 ring-offset-surface", accent === a.value && "ring-2 ring-fg")} style={{ background: a.color }} />
            ))}
          </div>
        </Card>

        <Card>
          <CardTitle>Módulos</CardTitle>
          <p className="mb-2 text-xs text-muted">Desligar um módulo apenas o esconde do menu e do painel; nenhum dado é apagado.</p>
          {MODULES.map((m) => (
            <Toggle key={m.key} checked={settings.modules?.[m.key] !== false} onChange={(v) => action(() => updateSettings({ modules: { ...settings.modules, [m.key as ModuleKey]: v } }))} label={m.label} description={m.description} />
          ))}
          <Toggle checked={settings.gamification !== false} onChange={(v) => action(() => updateSettings({ gamification: v }))} label="Gamificação" description="Nível, pontos e conquistas no painel e em Minha Evolução" />
        </Card>

        <Card>
          <CardTitle>Região e formato</CardTitle>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Moeda">
              <Select value={profile.currency} onChange={(e) => action(() => updateProfile({ currency: e.target.value }), "Moeda salva.")}>
                {CURRENCIES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
              </Select>
            </Field>
            <Field label="Fuso horário">
              <Select value={profile.timezone} onChange={(e) => action(() => updateProfile({ timezone: e.target.value }), "Fuso salvo.")}>
                {(TIMEZONES.includes(profile.timezone) ? TIMEZONES : [profile.timezone, ...TIMEZONES]).map((t) => <option key={t} value={t}>{t.replace("America/", "").replace("_", " ")}</option>)}
              </Select>
            </Field>
            <Field label="Semana começa">
              <Select value={String(settings.week_starts_on ?? 0)} onChange={(e) => action(() => updateSettings({ week_starts_on: Number(e.target.value) as 0 | 1 }))}>
                <option value="0">Domingo</option>
                <option value="1">Segunda-feira</option>
              </Select>
            </Field>
          </div>
          <p className="mt-2 text-xs text-muted">Datas em DD/MM/AAAA e horário de 24 horas.</p>
        </Card>

        <Card className="p-0">
          {[
            { href: "/ajustes/painel", icon: LayoutDashboard, label: "Organizar o painel inicial" },
            { href: "/ajustes/notificacoes", icon: Bell, label: "Notificações e lembretes" },
            { href: "/ajustes/sincronizacao", icon: RefreshCw, label: "Sincronização e conflitos" },
          ].map((l) => (
            <Link key={l.href} href={l.href} className="flex items-center gap-3 border-b border-border px-4 py-3 text-sm last:border-0">
              <l.icon className="size-4 text-muted" /><span className="flex-1">{l.label}</span><ChevronRight className="size-4 text-muted" />
            </Link>
          ))}
        </Card>

        <Card>
          <CardTitle>Instalar no celular</CardTitle>
          {pwa[1] === "1" ? (
            <p className="flex items-center gap-2 text-sm"><Badge tone="good">Instalado</Badge>Você está usando o app instalado.</p>
          ) : pwa[0] === "1" ? (
            <Button icon={<Smartphone className="size-4" />} onClick={async () => { if (await promptInstall()) toast("App instalado."); }}>Instalar LifeOS</Button>
          ) : (
            <p className="text-sm text-muted">No Chrome do Android: menu ⋮ → <strong>Instalar app</strong> (ou “Adicionar à tela inicial”). No iPhone (Safari): Compartilhar → <strong>Adicionar à Tela de Início</strong>.</p>
          )}
        </Card>

        <Card>
          <CardTitle>Privacidade e dados</CardTitle>
          <Toggle checked={settings.offline_cache !== false} onChange={toggleOfflineCache} label="Guardar dados neste aparelho para uso offline" description="Fica no armazenamento do navegador deste aparelho. Desligue em aparelhos compartilhados. Fotos e arquivos nunca são guardados." />
          <div className="mt-3 flex flex-wrap gap-2">
            <Button variant="secondary" size="sm" icon={<Download className="size-4" />} loading={exporting === "json"} onClick={() => run("json", () => exportAllJSON())}>Exportar tudo (JSON)</Button>
            <Button variant="secondary" size="sm" icon={<Download className="size-4" />} loading={exporting === "csv"} onClick={() => run("csv", exportTransactionsCSV)}>Lançamentos (CSV)</Button>
          </div>
          <p className="mt-2 text-xs text-muted">Os arquivos são gerados aqui no aparelho. <Link href="/privacidade" className="underline">Política de privacidade</Link></p>
        </Card>

        <OwnerCard />

        <Card>
          <CardTitle>Conta</CardTitle>
          <div className="flex flex-wrap gap-2">
            <Button variant="secondary" icon={<LogOut className="size-4" />} onClick={logout}>Sair</Button>
            <Button variant="danger" icon={<Trash2 className="size-4" />} onClick={() => setDeleting(true)}>Excluir conta</Button>
          </div>
        </Card>
      </div>
      <DeleteAccount open={deleting} onClose={() => setDeleting(false)} userId={user.id} onDone={async () => { await signOut(); router.replace("/entrar"); }} />
    </div>
  );
}

function OwnerCard() {
  const action = useAction();
  const { data: info, refetch } = useRpc<{ is_owner: boolean; restrict_signup: boolean; allowed_emails: string[] }>("instance_info");
  const [email, setEmail] = useState("");
  if (!info?.is_owner) return null;
  return (
    <Card>
      <CardTitle>Quem pode criar conta</CardTitle>
      <p className="mb-2 text-xs text-muted">Você é o dono desta instalação. Com o cadastro restrito, só os e-mails liberados abaixo conseguem criar conta.</p>
      <Toggle checked={info.restrict_signup} onChange={(v) => action(async () => { await rpc("set_signup_restricted", { p_restricted: v }); await refetch(); }, v ? "Cadastro restrito." : "Cadastro aberto para qualquer pessoa com o link.")} label="Restringir novos cadastros" />
      {info.restrict_signup && (
        <>
          <form className="mt-2 flex gap-2" onSubmit={async (e) => { e.preventDefault(); const ok = await action(async () => { await rpc("allow_signup_email", { p_email: email, p_allow: true }); await refetch(); }, "E-mail liberado."); if (ok !== false) setEmail(""); }}>
            <Input type="email" aria-label="E-mail a liberar" placeholder="email@exemplo.com" value={email} onChange={(e) => setEmail(e.target.value)} />
            <Button type="submit" variant="secondary" disabled={!email.includes("@")}>Liberar</Button>
          </form>
          <ul className="mt-2 space-y-1">
            {info.allowed_emails.map((m) => (
              <li key={m} className="flex items-center justify-between text-sm">
                <span className="truncate">{m}</span>
                <button className="text-xs text-bad" onClick={() => action(async () => { await rpc("allow_signup_email", { p_email: m, p_allow: false }); await refetch(); }, "Liberação removida.")}>remover</button>
              </li>
            ))}
          </ul>
        </>
      )}
    </Card>
  );
}

function DeleteAccount({ open, onClose, userId, onDone }: { open: boolean; onClose: () => void; userId: string; onDone: () => Promise<void> }) {
  const toast = useToast();
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  async function run() {
    setBusy(true);
    try {
      // 1) arquivos privados (fotos, certificados, anexos)  2) conta e todos os registros (cascata no banco)
      const paths = await listAllFiles(userId);
      for (let i = 0; i < paths.length; i += 100) await removeFiles(paths.slice(i, i + 100));
      await rpc("delete_my_account", { p_confirm: "EXCLUIR" });
      await clearAllOfflineData();
      toast("Conta e dados excluídos.");
      await onDone();
    } catch (e) {
      toast(e instanceof Error ? `Não foi possível excluir: ${e.message}` : "Não foi possível excluir a conta.", "bad");
      setBusy(false);
    }
  }
  return (
    <Sheet open={open} onClose={onClose} title="Excluir conta definitivamente">
      <p className="text-sm">Isso apaga <strong>todos</strong> os seus registros, arquivos e fotos do LifeOS. Não há como desfazer.</p>
      <p className="mt-2 text-sm text-muted">Recomendado: exporte seus dados antes (Ajustes → Exportar tudo).</p>
      <Field label='Digite EXCLUIR para confirmar' className="mt-3">
        <Input value={text} onChange={(e) => setText(e.target.value)} autoCapitalize="characters" autoComplete="off" />
      </Field>
      <Button className="mt-3 w-full" variant="danger" loading={busy} disabled={text.trim() !== "EXCLUIR"} onClick={run}>Excluir minha conta</Button>
    </Sheet>
  );
}
