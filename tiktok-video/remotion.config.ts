import { Config } from "@remotion/cli/config";
import { existsSync, readdirSync } from "node:fs";

// No ambiente de nuvem do Claude Code o Chromium já vem instalado em /opt/pw-browsers.
// Usamos ele para não depender de download do navegador do Remotion.
const base = "/opt/pw-browsers";
if (existsSync(base)) {
  const pasta = readdirSync(base).find((p) => /^chromium_headless_shell-\d+$/.test(p));
  const exe = pasta && `${base}/${pasta}/chrome-headless-shell-linux64/chrome-headless-shell`;
  if (exe && existsSync(exe)) Config.setBrowserExecutable(exe);
}

Config.setVideoImageFormat("jpeg");
Config.setJpegQuality(92);
Config.setOverwriteOutput(true);
Config.setConcurrency(Number(process.env.CONCORRENCIA ?? 0) || null);
