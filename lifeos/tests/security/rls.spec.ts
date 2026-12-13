import { expect, test } from "@playwright/test";
import { anonClient, cleanupUsers, createUser, ensureOwner, requireLocalStack, sql, type TestUser } from "../helpers";

requireLocalStack();
test.describe.configure({ mode: "serial" });

let a: TestUser;
let b: TestUser;
let taskId: string;
let projectId: string;

test.beforeAll(async () => {
  await ensureOwner();
  a = await createUser("a");
  b = await createUser("b");
  const p = await a.client.from("projects").insert({ name: "Projeto do A" }).select("id").single();
  expect(p.error).toBeNull();
  projectId = p.data!.id;
  const t = await a.client.from("tasks").insert({ title: "Tarefa privada do A", project_id: projectId }).select("id").single();
  expect(t.error).toBeNull();
  taskId = t.data!.id;
});

test.afterAll(async () => {
  await cleanupUsers();
});

test("cada usuário vê apenas os próprios dados", async () => {
  const mine = await a.client.from("tasks").select("id").eq("id", taskId);
  expect(mine.data).toHaveLength(1);
  for (const table of ["tasks", "projects", "categories", "accounts", "profiles"]) {
    const { data, error } = await b.client.from(table).select("*");
    expect(error, table).toBeNull();
    const rows = (data ?? []) as { user_id?: string; id?: string }[];
    expect(rows.every((r) => (r.user_id ?? r.id) === b.id), table).toBe(true);
  }
});

test("outro usuário não altera nem apaga dados alheios", async () => {
  const upd = await b.client.from("tasks").update({ title: "invadido" }).eq("id", taskId).select("id");
  expect(upd.data ?? []).toHaveLength(0);
  const del = await b.client.from("tasks").delete().eq("id", taskId).select("id");
  expect(del.data ?? []).toHaveLength(0);
  const [row] = await sql<{ title: string }>("select title from public.tasks where id = $1", [taskId]);
  expect(row.title).toBe("Tarefa privada do A");
});

test("não é possível gravar em nome de outro usuário nem ligar a projeto alheio", async () => {
  const spoof = await b.client.from("tasks").insert({ title: "spoof", user_id: a.id });
  expect(spoof.error).not.toBeNull();
  const foreign = await b.client.from("tasks").insert({ title: "ligação", project_id: projectId });
  expect(foreign.error).not.toBeNull();
});

test("visitante sem login não lê nada", async () => {
  const anon = anonClient();
  for (const table of ["tasks", "transactions", "notes", "profiles"]) {
    const { data } = await anon.from(table).select("*").limit(5);
    expect(data ?? [], table).toHaveLength(0);
  }
  const rpc = await anon.rpc("instance_info");
  expect(rpc.error).not.toBeNull();
});

test("arquivos são isolados por usuário", async () => {
  const path = `${a.id}/testes/doc.txt`;
  const up = await a.client.storage.from("lifeos-files").upload(path, new Blob(["segredo"], { type: "text/plain" }));
  expect(up.error).toBeNull();
  const steal = await b.client.storage.from("lifeos-files").download(path);
  expect(steal.error).not.toBeNull();
  const signed = await b.client.storage.from("lifeos-files").createSignedUrl(path, 60);
  expect(signed.error).not.toBeNull();
  const intoA = await b.client.storage.from("lifeos-files").upload(`${a.id}/testes/x.txt`, new Blob(["x"], { type: "text/plain" }));
  expect(intoA.error).not.toBeNull();
  const own = await a.client.storage.from("lifeos-files").download(path);
  expect(await own.data?.text()).toBe("segredo");
  const pub = await fetch(`${process.env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public/lifeos-files/${path}`);
  expect(pub.ok).toBe(false);
});

test("funções de dono e cadastro restrito", async () => {
  const info = await b.client.rpc("instance_info");
  expect(info.error).toBeNull();
  expect(info.data.is_owner).toBe(false);
  expect(info.data.allowed_emails).toEqual([]);
  const open = await b.client.rpc("set_signup_restricted", { p_restricted: false });
  expect(open.error?.message).toContain("LO:not_owner");
  const allow = await b.client.rpc("allow_signup_email", { p_email: "x@example.com" });
  expect(allow.error?.message).toContain("LO:not_owner");
  const cron = await b.client.rpc("refresh_all_notifications");
  expect(cron.error).not.toBeNull();
  const signup = await anonClient().auth.signUp({ email: `lo-test-intruso-${Date.now()}@example.com`, password: "senha-de-teste-123" });
  expect(signup.error).not.toBeNull();
});

test("excluir a conta exige confirmação e apaga os dados", async () => {
  const wrong = await b.client.rpc("delete_my_account", { p_confirm: "sim" });
  expect(wrong.error?.message).toContain("LO:confirm_required");
  // com projeto, etapa e tarefa ligada (o histórico do projeto não pode travar a exclusão)
  const proj = await b.client.from("projects").insert({ name: "Projeto do B" }).select("id").single();
  expect(proj.error).toBeNull();
  expect((await b.client.from("project_stages").insert({ project_id: proj.data!.id, name: "Etapa 1" })).error).toBeNull();
  expect((await b.client.from("tasks").insert({ title: "vai sumir", project_id: proj.data!.id })).error).toBeNull();
  const ok = await b.client.rpc("delete_my_account", { p_confirm: "EXCLUIR" });
  expect(ok.error).toBeNull();
  const [cnt] = await sql<{ n: string }>("select count(*) as n from public.tasks where user_id = $1", [b.id]);
  expect(Number(cnt.n)).toBe(0);
  const [log] = await sql<{ n: string }>("select count(*) as n from public.activity_log where user_id = $1", [b.id]);
  expect(Number(log.n)).toBe(0);
  const [u] = await sql<{ n: string }>("select count(*) as n from auth.users where id = $1", [b.id]);
  expect(Number(u.n)).toBe(0);
});
