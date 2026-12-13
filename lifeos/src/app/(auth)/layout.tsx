"use client";

import { useRouter } from "next/navigation";
import { useEffect, type ReactNode } from "react";
import { useAuth } from "@/components/providers";

export default function AuthLayout({ children }: { children: ReactNode }) {
  const { ready, session } = useAuth();
  const router = useRouter();
  useEffect(() => {
    if (ready && session) router.replace("/");
  }, [ready, session, router]);
  return (
    <main className="mx-auto flex min-h-dvh max-w-sm flex-col justify-center px-6 py-10">
      <div className="mb-8 flex items-center gap-3">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/icons/icon-192.png" alt="" className="size-11 rounded-2xl" />
        <div>
          <p className="text-xl font-semibold tracking-tight">LifeOS</p>
          <p className="text-sm text-muted">Sua vida organizada em um só lugar</p>
        </div>
      </div>
      {children}
    </main>
  );
}
