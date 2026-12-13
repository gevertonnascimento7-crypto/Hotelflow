/** Arquivos privados no Supabase Storage (bucket privado; acesso só por URL assinada temporária). */
import { uuid } from "./format";
import { getSupabase } from "./supabase";

export const BUCKET = "lifeos-files";
export const MAX_BYTES = 10 * 1024 * 1024;

function safeName(name: string) {
  return name.normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^\w.-]+/g, "_").slice(-80) || "arquivo";
}

/** Envia um arquivo para `<user_id>/<pasta>/<uuid>-<nome>` e devolve o caminho. */
export async function uploadFile(userId: string, folder: string, file: File): Promise<string> {
  if (file.size > MAX_BYTES) throw new Error("Arquivo maior que 10 MB.");
  const path = `${userId}/${folder}/${uuid()}-${safeName(file.name)}`;
  const { error } = await getSupabase().storage.from(BUCKET).upload(path, file, { contentType: file.type || "application/octet-stream", upsert: false });
  if (error) throw error;
  return path;
}

/** URL temporária (padrão 10 min) para visualizar um arquivo privado. */
export async function signedUrl(path: string, seconds = 600): Promise<string> {
  const { data, error } = await getSupabase().storage.from(BUCKET).createSignedUrl(path, seconds);
  if (error) throw error;
  return data.signedUrl;
}

export async function removeFiles(paths: string[]) {
  if (!paths.length) return;
  const { error } = await getSupabase().storage.from(BUCKET).remove(paths);
  if (error) throw error;
}

/** Lista recursivamente todos os arquivos do usuário (para exclusão de conta). */
export async function listAllFiles(userId: string): Promise<string[]> {
  const out: string[] = [];
  const walk = async (prefix: string) => {
    const { data, error } = await getSupabase().storage.from(BUCKET).list(prefix, { limit: 1000 });
    if (error) throw error;
    for (const item of data ?? []) {
      const p = `${prefix}/${item.name}`;
      if (item.id === null) await walk(p);
      else out.push(p);
    }
  };
  await walk(userId);
  return out;
}
