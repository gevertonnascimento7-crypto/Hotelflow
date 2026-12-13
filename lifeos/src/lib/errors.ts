/** Mensagens de erro em português, sem expor detalhes técnicos sensíveis. */

const LO_CODES: Record<string, string> = {
  signup_closed: "O cadastro está fechado. Peça ao dono do LifeOS para liberar seu e-mail.",
  not_owner: "Somente o dono desta instalação pode fazer isso.",
  invalid_email: "E-mail inválido.",
  not_authenticated: "Sua sessão expirou. Entre novamente.",
  confirm_required: "Digite EXCLUIR para confirmar.",
};

export class ConflictError extends Error {
  constructor(public server: Record<string, unknown> | null) {
    super(server ? "Este registro foi alterado em outro aparelho." : "Este registro foi excluído em outro aparelho.");
    this.name = "ConflictError";
  }
}

export class OfflineError extends Error {
  constructor() {
    super("Sem conexão. Esta ação precisa de internet.");
    this.name = "OfflineError";
  }
}

export function isNetworkError(err: unknown): boolean {
  if (typeof navigator !== "undefined" && navigator.onLine === false) return true;
  const msg = String((err as { message?: string })?.message ?? err ?? "");
  return /failed to fetch|networkerror|network request failed|load failed|fetch failed|ERR_INTERNET|ECONNREFUSED|timeout/i.test(msg);
}

export function errorMessage(err: unknown): string {
  if (!err) return "Erro desconhecido.";
  if (err instanceof ConflictError || err instanceof OfflineError) return err.message;
  const e = err as { message?: string; code?: string; details?: string };
  const msg = String(e.message ?? err);
  const lo = msg.match(/LO:([a-z_]+)/);
  if (lo) return LO_CODES[lo[1]] ?? "Operação não permitida.";
  if (isNetworkError(err)) return "Sem conexão com o servidor. Tente novamente quando estiver online.";
  if (/Database error saving new user/i.test(msg)) return LO_CODES.signup_closed;
  if (/Invalid login credentials/i.test(msg)) return "E-mail ou senha incorretos.";
  if (/Email not confirmed/i.test(msg)) return "Confirme seu e-mail antes de entrar (veja sua caixa de entrada).";
  if (/User already registered/i.test(msg)) return "Já existe uma conta com este e-mail.";
  if (/Password should be at least/i.test(msg)) return "A senha precisa ter pelo menos 8 caracteres.";
  if (/rate limit|too many/i.test(msg)) return "Muitas tentativas. Aguarde alguns minutos.";
  if (/JWT expired|invalid JWT/i.test(msg)) return LO_CODES.not_authenticated;
  switch (e.code) {
    case "23505":
      return "Já existe um registro com esses dados.";
    case "23514":
      return "Algum valor está fora do permitido. Revise os campos.";
    case "23503":
      return "Um item relacionado não foi encontrado (pode ter sido excluído).";
    case "23502":
      return "Preencha os campos obrigatórios.";
    case "22P02":
    case "22007":
    case "22008":
      return "Formato de valor inválido.";
    case "42501":
      return "Sem permissão para esta ação.";
    case "PGRST301":
      return LO_CODES.not_authenticated;
    case "42P01":
    case "PGRST205":
      return "Banco de dados incompleto. Execute as partes do banco (veja DEPLOYMENT.md).";
  }
  return msg.length < 160 ? msg : "Não foi possível concluir a operação.";
}
