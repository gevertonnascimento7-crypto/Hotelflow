"use client";

export default function ErrorPage({ error, reset }: { error: Error; reset: () => void }) {
  async function hardReload() {
    try {
      const regs = await navigator.serviceWorker?.getRegistrations();
      await Promise.all((regs ?? []).map((r) => r.unregister()));
      const keys = await caches.keys();
      await Promise.all(keys.map((k) => caches.delete(k)));
    } finally {
      location.reload();
    }
  }
  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col justify-center gap-4 px-6">
      <h1 className="text-xl font-semibold">Algo deu errado</h1>
      <p className="text-sm text-muted">{error.message || "Erro inesperado."}</p>
      <div className="flex gap-2">
        <button className="h-10 rounded-xl bg-accent px-4 text-sm font-medium text-accent-fg" onClick={reset}>Tentar de novo</button>
        <button className="h-10 rounded-xl border border-border px-4 text-sm" onClick={hardReload}>Limpar cache e recarregar</button>
      </div>
    </main>
  );
}
