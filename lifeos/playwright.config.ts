import { defineConfig, devices } from "@playwright/test";
import { existsSync } from "node:fs";

// Variáveis locais (Supabase de teste). Nunca aponte os testes para o projeto real.
if (existsSync(".env.local")) process.loadEnvFile(".env.local");

const PORT = Number(process.env.TEST_PORT ?? 3100);
const baseURL = `http://localhost:${PORT}`;
const executablePath = existsSync("/opt/pw-browsers/chromium") ? "/opt/pw-browsers/chromium" : undefined;

export default defineConfig({
  testDir: "tests",
  testIgnore: ["local-supabase/**"],
  fullyParallel: false,
  workers: 1,
  timeout: 60_000,
  reporter: [["list"]],
  use: { baseURL, trace: "off" },
  projects: [
    { name: "unit", testMatch: "unit/**/*.spec.ts" },
    { name: "security", testMatch: "security/**/*.spec.ts" },
    {
      name: "e2e",
      testMatch: "e2e/**/*.spec.ts",
      use: { ...devices["Pixel 7"], launchOptions: executablePath ? { executablePath } : {} },
    },
  ],
  webServer: process.env.SKIP_WEBSERVER
    ? undefined
    : {
        command: `npx next dev -p ${PORT}`,
        url: `${baseURL}/api/health`,
        reuseExistingServer: true,
        timeout: 180_000,
      },
});
