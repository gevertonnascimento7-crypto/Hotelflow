/** Exportação dos dados do usuário (LGPD — portabilidade). Tudo é gerado no aparelho. */

import { getSupabase } from "./supabase";
import { todayISO } from "./format";
import { toCSV } from "./report";
import type { Category, Transaction } from "./types";

/** Tabelas exportadas (as inscrições de push ficam de fora: são dados do aparelho). */
export const EXPORT_TABLES = [
  "profiles", "categories", "accounts", "transactions", "recurrences", "debts", "assets", "net_worth_snapshots",
  "goals", "goal_steps", "goal_progress", "projects", "project_stages", "activity_log", "opportunities",
  "wishlist_items", "price_records", "tasks", "events", "habits", "habit_logs", "study_plans", "study_items", "time_entries",
  "jobs", "salary_history", "work_logs", "experiences", "skills", "certificates", "resume_profile", "applications", "interview_answers",
  "health_profile", "body_measurements", "progress_photos", "exercises", "workout_plans", "workout_plan_items", "workout_sessions", "workout_sets",
  "foods", "meals", "water_logs", "lesson_progress", "flashcards", "language_mistakes",
  "folders", "notes", "note_versions", "note_links", "files", "prompts", "prompt_versions", "notifications",
] as const;

export function downloadText(name: string, body: string, type: string) {
  const url = URL.createObjectURL(new Blob([body], { type }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

/** Lê todas as linhas em páginas de 1000 (limite padrão do Supabase), sem passar pelo cache offline. */
/** Tabelas de uma linha por usuário (chave = user_id, sem coluna id). */
const SINGLE_ROW = new Set(["resume_profile", "health_profile"]);

async function fetchAll<T>(table: string, order = "created_at"): Promise<T[]> {
  if (SINGLE_ROW.has(table)) {
    const { data, error } = await getSupabase().from(table).select("*");
    if (error) throw error;
    return (data ?? []) as T[];
  }
  const out: T[] = [];
  for (let from = 0; ; from += 1000) {
    let q = getSupabase().from(table).select("*").range(from, from + 999);
    if (order) q = q.order(order, { ascending: true });
    q = q.order("id", { ascending: true }); // desempate estável entre páginas
    const { data, error } = await q;
    if (error) {
      // tabelas sem created_at (raras): tenta sem ordenação
      if (order && from === 0 && /created_at/.test(error.message)) return fetchAll<T>(table, "");
      throw error;
    }
    out.push(...((data ?? []) as T[]));
    if (!data || data.length < 1000) return out;
  }
}

/** Baixa tudo em um único JSON. Arquivos (fotos, PDFs) não entram: apenas seus nomes e caminhos. */
export async function exportAllJSON(onProgress?: (done: number, total: number) => void) {
  const out: Record<string, unknown[]> = {};
  let i = 0;
  for (const t of EXPORT_TABLES) {
    const rows = await fetchAll<Record<string, unknown>>(t);
    out[t] = rows.map(({ search, ...r }) => { void search; return r; });
    onProgress?.(++i, EXPORT_TABLES.length);
  }
  const body = JSON.stringify({ app: "LifeOS", exportado_em: new Date().toISOString(), observacao: "Arquivos enviados (fotos, PDFs) não estão incluídos; baixe-os pelo app.", dados: out }, null, 2);
  downloadText(`lifeos-dados-${todayISO()}.json`, body, "application/json");
}

/** Lançamentos financeiros em CSV (abre no Excel / Planilhas). */
export async function exportTransactionsCSV() {
  const [tx, cats] = await Promise.all([fetchAll<Transaction>("transactions", "date"), fetchAll<Category>("categories")]);
  const kind = { income: "Receita", expense: "Despesa", transfer: "Transferência" } as const;
  const rows: (string | number)[][] = [["Data", "Tipo", "Descrição", "Categoria", "Valor", "Situação", "Parcela", "Observações"]];
  for (const t of tx)
    rows.push([
      t.date.split("-").reverse().join("/"),
      kind[t.kind],
      t.description,
      cats.find((c) => c.id === t.category_id)?.name ?? "",
      Number(t.amount),
      t.status === "paid" ? "Pago" : "Pendente",
      t.installment_total ? `${t.installment_number}/${t.installment_total}` : "",
      t.notes ?? "",
    ]);
  downloadText(`lifeos-lancamentos-${todayISO()}.csv`, toCSV(rows), "text/csv;charset=utf-8");
}
