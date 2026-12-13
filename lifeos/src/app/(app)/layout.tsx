"use client";

import { usePathname, useRouter } from "next/navigation";
import { Suspense, useEffect, useRef, type ReactNode } from "react";
import { Splash, useAuth } from "@/components/providers";
import { SetupScreen } from "@/components/setup-screen";
import { AppShell } from "@/components/shell";
import { queryClient, rpc } from "@/lib/data";
import { startLocalReminders } from "@/lib/reminders";

export default function AppLayout({ children }: { children: ReactNode }) {
  const { ready, session, profile, profileLoading, schemaMissing } = useAuth();
  const router = useRouter();
  const pathname = usePathname();
  const booted = useRef(false);

  useEffect(() => {
    if (!ready) return;
    if (!session) router.replace("/entrar");
    else if (profile && !profile.onboarded_at && pathname !== "/boas-vindas") router.replace("/boas-vindas");
  }, [ready, session, profile, pathname, router]);

  // Rotinas de abertura: recorrências, notificações, foto patrimonial e lembretes locais
  useEffect(() => {
    if (!session || !profile || booted.current) return;
    booted.current = true;
    (async () => {
      try {
        await rpc("generate_recurrences", {});
        await rpc("refresh_notifications", {});
        await rpc("snapshot_net_worth", {});
        queryClient.invalidateQueries({ queryKey: ["notifications"] });
        queryClient.invalidateQueries({ queryKey: ["transactions"] });
      } catch {
        /* offline: tenta na próxima abertura */
      }
    })();
    return startLocalReminders(profile.settings?.notifications);
  }, [session, profile]);

  if (schemaMissing) return <SetupScreen kind="db" />;
  if (!ready || !session || (profileLoading && !profile)) return <Splash />;
  if (!profile) return <SetupScreen kind="db" />;

  return (
    <Suspense fallback={<Splash />}>
      <AppShell>{children}</AppShell>
    </Suspense>
  );
}
