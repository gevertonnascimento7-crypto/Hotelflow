// Gera, a partir de supabase/migrations/:
//  - supabase/schema.sql: banco completo em um único arquivo;
//  - supabase/setup/parte-NN.sql: o mesmo conteúdo em partes pequenas
//    (cabem na área de transferência do celular), sempre cortadas entre
//    comandos SQL completos. Execute as partes em ordem no SQL Editor.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const MAX_CHARS = 9000;
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const dir = path.join(root, "supabase", "migrations");
const setupDir = path.join(root, "supabase", "setup");
const files = fs.readdirSync(dir).filter((f) => f.endsWith(".sql")).sort();

// ---------- arquivo único ----------
const header = `-- =====================================================================
-- HotelFlow — banco de dados completo (gerado por scripts/bundle-schema.mjs)
-- Como usar: Supabase → SQL Editor → New query → cole TODO este arquivo → Run.
-- No celular, prefira as partes menores em supabase/setup/ (parte-01, 02, ...).
-- É seguro executar novamente: o script é idempotente.
-- =====================================================================\n\n`;
const body = files.map((f) => `-- >>> ${f}\n` + fs.readFileSync(path.join(dir, f), "utf8")).join("\n\n");
fs.writeFileSync(path.join(root, "supabase", "schema.sql"), header + body);

// ---------- divide em comandos completos ----------
function statements(sql) {
  const out = [];
  let buf = [];
  let inDollar = false;
  for (const line of sql.split("\n")) {
    buf.push(line);
    const dollars = (line.match(/\$\$/g) ?? []).length;
    if (dollars % 2 === 1) inDollar = !inDollar;
    const code = line.replace(/--.*$/, "").trim();
    if (!inDollar && code.endsWith(";")) {
      out.push(buf.join("\n"));
      buf = [];
    }
  }
  const rest = buf.join("\n").trim();
  if (rest) out.push(rest);
  return out;
}

const all = files.flatMap((f) => statements(fs.readFileSync(path.join(dir, f), "utf8")));
const parts = [];
let current = "";
for (const stmt of all) {
  if (stmt.length > MAX_CHARS) throw new Error(`Comando maior que ${MAX_CHARS} caracteres:\n${stmt.slice(0, 200)}`);
  if (current && current.length + stmt.length + 1 > MAX_CHARS) {
    parts.push(current);
    current = "";
  }
  current += (current ? "\n" : "") + stmt;
}
if (current.trim()) parts.push(current);

fs.mkdirSync(setupDir, { recursive: true });
for (const f of fs.readdirSync(setupDir)) if (f.endsWith(".sql")) fs.rmSync(path.join(setupDir, f));
const total = parts.length;
parts.forEach((content, i) => {
  const n = String(i + 1).padStart(2, "0");
  const head = `-- HotelFlow — parte ${i + 1} de ${total}. Execute as partes em ordem (01, 02, ...).\n` +
    `-- Supabase → SQL Editor → New query → cole TODO o conteúdo → Run → deve aparecer "Success".\n\n`;
  fs.writeFileSync(path.join(setupDir, `parte-${n}.sql`), head + content.trim() + "\n");
});
const index = [
  "# Banco de dados do HotelFlow em partes",
  "",
  "Execute **em ordem** no Supabase → SQL Editor → New query → cole → Run (cada parte deve mostrar *Success*).",
  "Repetir uma parte não causa problema: os comandos são idempotentes.",
  "",
  ...parts.map((_, i) => `${i + 1}. [parte-${String(i + 1).padStart(2, "0")}.sql](parte-${String(i + 1).padStart(2, "0")}.sql)`),
  "",
  "Gerado por `npm run db:bundle` a partir de `supabase/migrations/` — não edite à mão.",
  "",
].join("\n");
fs.writeFileSync(path.join(setupDir, "LEIA-ME.md"), index);
console.log(`supabase/schema.sql + ${total} partes em supabase/setup/ (máx. ${MAX_CHARS} caracteres cada).`);
