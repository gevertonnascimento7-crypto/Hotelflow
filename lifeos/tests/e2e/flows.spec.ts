import { expect, test, type Page } from "@playwright/test";
import { cleanupUsers, createUser, ensureOwner, PASSWORD, requireLocalStack, sql, type TestUser } from "../helpers";

requireLocalStack();
test.describe.configure({ mode: "serial" });
test.use({ locale: "pt-BR", timezoneId: "America/Bahia" });

let user: TestUser;
const errors: string[] = [];

test.beforeAll(async () => {
  await ensureOwner();
  user = await createUser("e2e");
});
test.afterAll(async () => {
  await cleanupUsers();
});

async function login(page: Page) {
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => {
    if (m.type() === "error" && !/Failed to fetch|ERR_INTERNET_DISCONNECTED|net::/.test(m.text())) errors.push(m.text());
  });
  await page.goto("/entrar");
  await page.fill("#email", user.email);
  await page.fill("#password", PASSWORD);
  await page.click("button[type=submit]");
  await page.waitForURL((u) => !u.pathname.startsWith("/entrar"));
}

test("primeiro acesso abre as boas-vindas, que podem ser puladas", async ({ page }) => {
  await login(page);
  await page.waitForURL(/\/boas-vindas/);
  await page.getByRole("button", { name: "Pular" }).click();
  await page.waitForURL((u) => u.pathname === "/");
  await expect
    .poll(async () => (await sql<{ onboarded_at: string | null }>("select onboarded_at from public.profiles where id = $1", [user.id]))[0]?.onboarded_at)
    .not.toBeNull();
});

test("login com senha errada mostra erro e não entra", async ({ page }) => {
  await page.goto("/entrar");
  await page.fill("#email", user.email);
  await page.fill("#password", "senha-incorreta-999");
  await page.click("button[type=submit]");
  await expect(page.getByRole("alert").first()).toBeVisible();
  await expect(page).toHaveURL(/\/entrar/);
});

test("rotas internas exigem login", async ({ page }) => {
  await page.goto("/financas");
  await page.waitForURL(/\/entrar/);
});

test("lançamento financeiro aparece no extrato e no banco", async ({ page }) => {
  await login(page);
  await page.goto("/financas/lancamentos");
  await page.getByRole("button", { name: "Lançamento", exact: true }).click();
  const dlg = page.getByRole("dialog");
  await dlg.getByLabel(/^Descrição/).fill("Mercado E2E");
  await dlg.getByLabel(/^Valor/).fill("123,45");
  await dlg.getByRole("button", { name: /^Salvar/ }).click();
  await expect(page.getByText("Mercado E2E")).toBeVisible();
  await expect
    .poll(async () => (await sql<{ amount: string }>("select amount from public.transactions where user_id = $1 and description = 'Mercado E2E'", [user.id]))[0]?.amount)
    .toBe("123.45");
});

test("tarefa criada e concluída", async ({ page }) => {
  await login(page);
  await page.goto("/tarefas");
  await page.getByRole("button", { name: "Tarefa", exact: true }).click();
  await page.getByPlaceholder("O que precisa ser feito?").fill("Tarefa E2E");
  await page.getByRole("dialog").getByRole("button", { name: /^Salvar/ }).click();
  const row = page.getByTestId("task-row").filter({ hasText: "Tarefa E2E" });
  await expect(row).toBeVisible();
  await row.getByRole("button", { name: "Concluir" }).click();
  await expect
    .poll(async () => (await sql<{ status: string }>("select status from public.tasks where user_id = $1 and title = 'Tarefa E2E'", [user.id]))[0]?.status)
    .toBe("done");
});

test("anotação com Markdown seguro", async ({ page }) => {
  await login(page);
  await page.goto("/cerebro");
  await page.getByRole("button", { name: "Anotação", exact: true }).click();
  await page.waitForURL(/editar=1/);
  await page.getByLabel("Título").fill("Nota E2E");
  await page.getByLabel("Conteúdo").fill("# Título\n**forte** <script>alert(1)</script> [x](javascript:alert(1))");
  await page.getByRole("button", { name: "Salvar" }).click();
  await expect(page.getByRole("heading", { name: "Título" })).toBeVisible();
  await expect(page.getByText("<script>alert(1)</script>", { exact: false })).toBeVisible();
  await expect(page.locator('a[href^="javascript"]')).toHaveCount(0);
});

test("sem internet a alteração fica na fila e sincroniza ao voltar", async ({ page, context }) => {
  await login(page);
  await page.goto("/tarefas");
  await expect(page.getByRole("button", { name: "Tarefa", exact: true })).toBeVisible();
  await page.waitForLoadState("networkidle");
  await context.setOffline(true);
  await page.evaluate(() => window.dispatchEvent(new Event("offline")));
  await page.getByRole("button", { name: "Tarefa", exact: true }).click();
  await page.getByPlaceholder("O que precisa ser feito?").fill("Tarefa offline E2E");
  await page.getByRole("dialog").getByRole("button", { name: /^Salvar/ }).click();
  await expect(page.getByTestId("task-row").filter({ hasText: "Tarefa offline E2E" })).toBeVisible();
  const count = async () => Number((await sql<{ n: string }>("select count(*) as n from public.tasks where user_id = $1 and title = 'Tarefa offline E2E'", [user.id]))[0].n);
  expect(await count()).toBe(0);
  await context.setOffline(false);
  await page.evaluate(() => window.dispatchEvent(new Event("online")));
  await expect.poll(count, { timeout: 20_000 }).toBe(1);
});

test("nenhum erro de página durante os fluxos", () => {
  expect(errors).toEqual([]);
});
