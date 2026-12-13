"use client";

import type { Session, User } from "@supabase/supabase-js";
import { QueryClientProvider, useQuery } from "@tanstack/react-query";
import { CheckCircle2, CircleAlert, Info } from "lucide-react";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { initOutbox, queryClient, setDataUser, setOfflineCache, syncOutbox, updateRow } from "@/lib/data";
import { errorMessage } from "@/lib/errors";
import { setLocalePrefs } from "@/lib/format";
import { clearAllOfflineData } from "@/lib/offline/idb";
import { registerServiceWorker } from "@/lib/pwa";
import { getSupabase, isSupabaseConfigured } from "@/lib/supabase";
import type { Accent, Profile, ProfileSettings, ThemePref } from "@/lib/types";
import { Button, Sheet } from "./ui";
import { SetupScreen } from "./setup-screen";

// ------------------------------------------------------------------ toasts

type ToastTone = "good" | "bad" | "info";
interface ToastItem {
  id: number;
  text: string;
  tone: ToastTone;
}
const ToastCtx = createContext<(text: string, tone?: ToastTone) => void>(() => {});
export const useToast = () => useContext(ToastCtx);

function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<ToastItem[]>([]);
  const push = useCallback((text: string, tone: ToastTone = "good") => {
    const id = Date.now() + Math.random();
    setItems((x) => [...x.slice(-2), { id, text, tone }]);
    setTimeout(() => setItems((x) => x.filter((i) => i.id !== id)), tone === "bad" ? 6000 : 3200);
  }, []);
  return (
    <ToastCtx.Provider value={push}>
      {children}
      <div className="pointer-events-none fixed inset-x-0 top-[calc(env(safe-area-inset-top)+0.75rem)] z-[60] flex flex-col items-center gap-2 px-4" aria-live="polite">
        {items.map((t) => (
          <div key={t.id} className="animate-fade-in pointer-events-auto flex max-w-md items-start gap-2 rounded-xl border border-border bg-surface px-3 py-2.5 text-sm shadow-lg">
            {t.tone === "good" ? <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-good" /> : t.tone === "bad" ? <CircleAlert className="mt-0.5 size-4 shrink-0 text-bad" /> : <Info className="mt-0.5 size-4 shrink-0 text-muted" />}
            <span>{t.text}</span>
          </div>
        ))}
      </div>
    </ToastCtx.Provider>
  );
}

/** Executa uma ação assíncrona mostrando erro amigável. */
export function useAction() {
  const toast = useToast();
  return useCallback(
    /** Devolve o resultado, ou false em caso de erro (a mensagem já é mostrada). */
    async <T,>(fn: () => Promise<T>, success?: string): Promise<T | false> => {
      try {
        const r = await fn();
        if (success) toast(success);
        return r;
      } catch (err) {
        toast(errorMessage(err), "bad");
        return false;
      }
    },
    [toast],
  );
}

// ------------------------------------------------------------------ confirmação

interface ConfirmOpts {
  title: string;
  text?: ReactNode;
  confirm?: string;
  danger?: boolean;
}
const ConfirmCtx = createContext<(o: ConfirmOpts) => Promise<boolean>>(async () => false);
export const useConfirm = () => useContext(ConfirmCtx);

function ConfirmProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<(ConfirmOpts & { resolve: (v: boolean) => void }) | null>(null);
  const ask = useCallback((o: ConfirmOpts) => new Promise<boolean>((resolve) => setState({ ...o, resolve })), []);
  const close = (v: boolean) => {
    state?.resolve(v);
    setState(null);
  };
  return (
    <ConfirmCtx.Provider value={ask}>
      {children}
      <Sheet
        open={!!state}
        onClose={() => close(false)}
        title={state?.title ?? ""}
        footer={
          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={() => close(false)}>
              Cancelar
            </Button>
            <Button variant={state?.danger ? "danger" : "primary"} onClick={() => close(true)}>
              {state?.confirm ?? "Confirmar"}
            </Button>
          </div>
        }
      >
        <div className="text-sm text-muted">{state?.text ?? "Deseja continuar?"}</div>
      </Sheet>
    </ConfirmCtx.Provider>
  );
}

// ------------------------------------------------------------------ tema

const THEME_KEY = "lifeos-theme";
const ACCENT_KEY = "lifeos-accent";
interface ThemeValue {
  theme: ThemePref;
  accent: Accent;
  resolved: "light" | "dark";
  setTheme: (t: ThemePref) => void;
  setAccent: (a: Accent) => void;
}
const ThemeCtx = createContext<ThemeValue | null>(null);
export function useTheme() {
  const v = useContext(ThemeCtx);
  if (!v) throw new Error("useTheme fora do provedor");
  return v;
}

function ThemeProvider({ children }: { children: ReactNode }) {
  const [theme, setThemeState] = useState<ThemePref>(() => (localStorage.getItem(THEME_KEY) as ThemePref) || "system");
  const [accent, setAccentState] = useState<Accent>(() => (localStorage.getItem(ACCENT_KEY) as Accent) || "emerald");
  const [systemDark, setSystemDark] = useState(() => matchMedia("(prefers-color-scheme: dark)").matches);
  useEffect(() => {
    const mq = matchMedia("(prefers-color-scheme: dark)");
    const fn = (e: MediaQueryListEvent) => setSystemDark(e.matches);
    mq.addEventListener("change", fn);
    return () => mq.removeEventListener("change", fn);
  }, []);
  const resolved = theme === "system" ? (systemDark ? "dark" : "light") : theme;
  useEffect(() => {
    const root = document.documentElement;
    root.classList.toggle("dark", resolved === "dark");
    root.style.colorScheme = resolved;
    root.dataset.accent = accent;
    document.querySelector('meta[name="theme-color"]')?.setAttribute("content", resolved === "dark" ? "#09090b" : "#f7f7f8");
  }, [resolved, accent]);
  const setTheme = useCallback((t: ThemePref) => {
    setThemeState(t);
    localStorage.setItem(THEME_KEY, t);
  }, []);
  const setAccent = useCallback((a: Accent) => {
    setAccentState(a);
    localStorage.setItem(ACCENT_KEY, a);
  }, []);
  const value = useMemo(() => ({ theme, accent, resolved, setTheme, setAccent }) as ThemeValue, [theme, accent, resolved, setTheme, setAccent]);
  return <ThemeCtx.Provider value={value}>{children}</ThemeCtx.Provider>;
}

// ------------------------------------------------------------------ autenticação e perfil

interface AuthValue {
  ready: boolean;
  session: Session | null;
  user: User | null;
  profile: Profile | null;
  profileLoading: boolean;
  schemaMissing: boolean;
  settings: ProfileSettings;
  updateProfile: (patch: Partial<Profile>) => Promise<void>;
  updateSettings: (patch: Partial<ProfileSettings>) => Promise<void>;
  signOut: () => Promise<void>;
}
const AuthCtx = createContext<AuthValue | null>(null);
export function useAuth() {
  const v = useContext(AuthCtx);
  if (!v) throw new Error("useAuth fora do provedor");
  return v;
}

function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [ready, setReady] = useState(false);
  const { setTheme, setAccent } = useTheme();
  const sb = getSupabase();

  useEffect(() => {
    sb.auth.getSession().then(({ data }) => {
      setSession(data.session);
      setReady(true);
    });
    const { data } = sb.auth.onAuthStateChange((_e, s) => setSession(s));
    return () => data.subscription.unsubscribe();
  }, [sb]);

  const uid = session?.user.id ?? null;
  useEffect(() => {
    setDataUser(uid);
    if (uid) initOutbox();
  }, [uid]);

  const profileQ = useQuery({
    queryKey: ["profiles", uid],
    enabled: !!uid,
    queryFn: async () => {
      const { data, error } = await sb.from("profiles").select("*").eq("id", uid!).maybeSingle();
      if (error) throw error;
      if (data) localStorage.setItem(`lifeos-profile-${uid}`, JSON.stringify(data));
      return data as Profile | null;
    },
    // perfil em cache local: o app abre mesmo sem internet
    initialData: () => {
      if (!uid) return undefined;
      const raw = localStorage.getItem(`lifeos-profile-${uid}`);
      return raw ? (JSON.parse(raw) as Profile) : undefined;
    },
    initialDataUpdatedAt: 0,
  });
  const profile = profileQ.data ?? null;
  const schemaMissing = /PGRST205|42P01|does not exist|Could not find the table/i.test(String((profileQ.error as { message?: string; code?: string } | null)?.message ?? "") + String((profileQ.error as { code?: string } | null)?.code ?? ""));

  const appliedProfile = useRef<string | null>(null);
  useEffect(() => {
    if (!profile) return;
    setLocalePrefs({ timezone: profile.timezone, currency: profile.currency });
    setOfflineCache(profile.settings?.offline_cache !== false);
    // tema/cor salvos na conta valem em qualquer aparelho (aplicados ao carregar o perfil)
    if (appliedProfile.current !== profile.id) {
      appliedProfile.current = profile.id;
      setTheme(profile.theme);
      setAccent(profile.accent);
    }
  }, [profile, setTheme, setAccent]);

  // Sincroniza a fila offline ao abrir e ao reconectar
  useEffect(() => {
    if (!uid) return;
    const run = () => syncOutbox().catch(() => undefined);
    run();
    window.addEventListener("online", run);
    const t = setInterval(run, 60_000);
    return () => {
      window.removeEventListener("online", run);
      clearInterval(t);
    };
  }, [uid]);

  const updateProfile = useCallback(
    async (patch: Partial<Profile>) => {
      if (!uid) return;
      await updateRow("profiles", uid, patch as Record<string, unknown>);
      queryClient.invalidateQueries({ queryKey: ["profiles"] });
    },
    [uid],
  );
  const updateSettings = useCallback(
    async (patch: Partial<ProfileSettings>) => {
      if (!uid) return;
      const { data } = await sb.from("profiles").select("settings").eq("id", uid).single();
      const merged = { ...((data?.settings as ProfileSettings) ?? {}), ...patch };
      await updateRow("profiles", uid, { settings: merged });
      queryClient.invalidateQueries({ queryKey: ["profiles"] });
    },
    [uid, sb],
  );
  const signOut = useCallback(async () => {
    await sb.auth.signOut().catch(() => undefined);
    if (uid) localStorage.removeItem(`lifeos-profile-${uid}`);
    await clearAllOfflineData();
    queryClient.clear();
    if ("caches" in window) {
      const keys = await caches.keys();
      await Promise.all(keys.filter((k) => k.includes("pages")).map((k) => caches.delete(k)));
    }
  }, [sb, uid]);

  const value: AuthValue = {
    ready,
    session,
    user: session?.user ?? null,
    profile,
    profileLoading: profileQ.isLoading,
    schemaMissing,
    settings: profile?.settings ?? {},
    updateProfile,
    updateSettings,
    signOut,
  };
  return <AuthCtx.Provider value={value}>{children}</AuthCtx.Provider>;
}

// ------------------------------------------------------------------ raiz

export function Splash() {
  return (
    <div className="flex min-h-dvh items-center justify-center bg-bg">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/icons/icon-192.png" alt="" width={56} height={56} className="size-14 animate-pulse rounded-2xl" />
    </div>
  );
}

export function Providers({ children }: { children: ReactNode }) {
  const [mounted, setMounted] = useState(false);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- o app inteiro roda só no navegador
    setMounted(true);
    registerServiceWorker();
  }, []);
  if (!mounted) return <Splash />;
  return (
    <QueryClientProvider client={queryClient}>
      <ThemeProvider>
        <ToastProvider>
          <ConfirmProvider>{isSupabaseConfigured ? <AuthProvider>{children}</AuthProvider> : <SetupScreen kind="env" />}</ConfirmProvider>
        </ToastProvider>
      </ThemeProvider>
    </QueryClientProvider>
  );
}
