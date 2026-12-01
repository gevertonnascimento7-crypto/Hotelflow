"use client";

import { DatabaseZap, Settings2 } from "lucide-react";
import { configProblem } from "@/lib/supabase";
import { useI18n } from "./providers/i18n-provider";
import { LanguageSwitcher } from "./language-switcher";

export function SetupScreen({ kind }: { kind: "env" | "db" }) {
  const { t } = useI18n();
  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col justify-center gap-4 px-6 py-10">
      <div className="text-accent [&_svg]:size-10">{kind === "env" ? <Settings2 /> : <DatabaseZap />}</div>
      <h1 className="text-2xl font-semibold tracking-tight">{kind === "env" ? t("setup.title") : t("setup.dbTitle")}</h1>
      {kind === "env" ? (
        <>
          <p data-testid="setup-problem">{configProblem ? t(`setup.problems.${configProblem}`) : t("setup.envDesc")}</p>
          <p className="text-sm text-muted">{t("setup.fixSteps")}</p>
        </>
      ) : (
        <p className="text-muted">{t("setup.dbDesc")}</p>
      )}
      <p className="text-sm text-muted">{t("setup.healthHint")}</p>
      <LanguageSwitcher className="mt-4" />
    </main>
  );
}
