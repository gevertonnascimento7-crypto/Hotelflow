"use client";

import { useEffect, useState } from "react";
import { DEFAULT_LOCALE, LOCALE_STORAGE_KEY, normalizeLocale, type Locale } from "@/i18n/config";
import { translate } from "@/i18n/translate";

/** Remove service worker e caches antigos (ex.: arquivos de uma versão anterior). */
export async function clearAppCache() {
  try {
    const regs = (await navigator.serviceWorker?.getRegistrations()) ?? [];
    await Promise.all(regs.map((r) => r.unregister()));
    const keys = (await caches?.keys()) ?? [];
    await Promise.all(keys.map((k) => caches.delete(k)));
  } catch {
    /* segue para o recarregamento */
  }
  window.location.replace("/");
}

/** Tela de erro independente dos provedores (funciona mesmo se o app não iniciou). */
export function ErrorView({ error, onRetry }: { error: Error & { digest?: string }; onRetry?: () => void }) {
  const [locale, setLocale] = useState<Locale>(DEFAULT_LOCALE);
  useEffect(() => {
    try {
      setLocale(normalizeLocale(localStorage.getItem(LOCALE_STORAGE_KEY)));
    } catch {
      /* mantém pt-BR */
    }
    console.error(error);
  }, [error]);
  const t = (key: string) => translate(locale, key);

  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col justify-center gap-4 px-6 py-10">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/icons/icon-192.png" alt="" width={48} height={48} className="size-12 rounded-2xl" />
      <h1 className="text-2xl font-semibold tracking-tight">{t("errorPage.title")}</h1>
      <p className="text-muted">{t("errorPage.desc")}</p>
      <div className="flex flex-col gap-2 pt-2">
        <button
          type="button"
          onClick={() => (onRetry ? onRetry() : window.location.reload())}
          className="h-12 rounded-2xl bg-accent px-5 font-medium text-accent-fg"
        >
          {t("errorPage.reload")}
        </button>
        <button type="button" onClick={clearAppCache} className="h-12 rounded-2xl border border-border px-5 font-medium">
          {t("errorPage.reset")}
        </button>
      </div>
      <details className="pt-2 text-xs text-muted">
        <summary>{t("errorPage.details")}</summary>
        <p className="mt-2 break-words font-mono" data-testid="error-message">
          {error.message || "—"}
          {error.digest ? ` (${error.digest})` : ""}
        </p>
      </details>
    </main>
  );
}
