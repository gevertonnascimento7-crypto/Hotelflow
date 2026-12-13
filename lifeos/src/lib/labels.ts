/** Rótulos em português para os valores armazenados no banco. */

export const opts = (m: Record<string, string>) => Object.entries(m).map(([value, label]) => ({ value, label }));

export const AREA: Record<string, string> = {
  personal: "Pessoal",
  professional: "Profissional",
  financial: "Financeira",
  educational: "Educacional",
  health: "Saúde",
  other: "Outra",
};
export const PRIORITY: Record<string, string> = { "1": "Alta", "2": "Média", "3": "Baixa" };
export const TASK_STATUS: Record<string, string> = { todo: "A fazer", doing: "Fazendo", done: "Concluída" };
export const TASK_RECURRENCE: Record<string, string> = { daily: "Todo dia", weekdays: "Dias úteis", weekly: "Toda semana", monthly: "Todo mês" };
export const EVENT_RECURRENCE: Record<string, string> = { daily: "Todo dia", weekly: "Toda semana", monthly: "Todo mês", yearly: "Todo ano" };
export const ACCOUNT_TYPE: Record<string, string> = {
  checking: "Conta corrente",
  savings: "Poupança",
  cash: "Dinheiro",
  credit_card: "Cartão de crédito",
  investment: "Investimentos",
  other: "Outra",
};
export const FREQUENCY: Record<string, string> = { weekly: "Semanal", monthly: "Mensal", yearly: "Anual" };
export const ASSET_TYPE: Record<string, string> = {
  tesouro: "Tesouro Direto",
  cdb: "CDB",
  lci_lca: "LCI / LCA",
  renda_fixa: "Outra renda fixa",
  fundo_imobiliario: "Fundo imobiliário",
  etf: "ETF",
  acao: "Ações",
  cripto: "Criptomoedas",
  poupanca: "Poupança",
  previdencia: "Previdência",
  imovel: "Imóvel",
  veiculo: "Veículo",
  outro: "Outro",
};
export const GOAL_AREA: Record<string, string> = {
  financial: "Financeira",
  professional: "Profissional",
  academic: "Acadêmica",
  physical: "Física",
  personal: "Pessoal",
  entrepreneurial: "Empreendedora",
  patrimonial: "Patrimonial",
};
export const HORIZON: Record<string, string> = { "30d": "30 dias", "90d": "90 dias", "1y": "1 ano", "3y": "3 anos", "5y": "5 anos", "10y": "10 anos" };
export const GOAL_STATUS: Record<string, string> = { active: "Ativa", paused: "Pausada", done: "Concluída", dropped: "Abandonada" };
export const PROJECT_CATEGORY: Record<string, string> = {
  game: "Jogo",
  app: "Aplicativo",
  site: "Site",
  content: "Canal de conteúdo",
  digital_business: "Negócio digital",
  professional: "Profissional",
  personal: "Pessoal",
  other: "Outro",
};
export const PROJECT_STATUS: Record<string, string> = { planning: "Planejamento", active: "Em andamento", paused: "Pausado", done: "Concluído", cancelled: "Cancelado" };
export const OPP_CATEGORY: Record<string, string> = {
  freelance: "Trabalho freelancer",
  entrepreneurship: "Empreendedorismo",
  digital_business: "Negócio digital",
  content: "Criação de conteúdo",
  app_dev: "Desenvolvimento de aplicativos",
  game_dev: "Desenvolvimento de jogos",
  services: "Prestação de serviços",
  digital_marketing: "Marketing digital",
  job: "Oportunidade profissional",
  product_sales: "Venda de produtos",
  other: "Outra",
};
export const OPP_STATUS: Record<string, string> = {
  idea: "Ideia",
  researching: "Pesquisando",
  testing: "Testando",
  active: "Ativa",
  discarded: "Descartada",
  converted: "Virou projeto",
};
export const WISH_STATUS: Record<string, string> = { wanted: "Desejo", planned: "Planejada", bought: "Comprada", dropped: "Desisti" };
export const SCHEDULE: Record<string, string> = { "5x2": "5x2", "6x1": "6x1", "12x36": "12x36", custom: "Personalizada" };
export const WORK_KIND: Record<string, string> = {
  work: "Trabalho",
  day_off: "Folga",
  vacation: "Férias",
  holiday: "Feriado (folga)",
  holiday_work: "Feriado trabalhado",
  sick: "Atestado",
  absence: "Falta",
  comp_off: "Folga do banco de horas",
};
export const APP_STATUS: Record<string, string> = {
  saved: "Salva",
  applied: "Candidatura enviada",
  interview: "Entrevista",
  test: "Teste/dinâmica",
  offer: "Proposta",
  accepted: "Aceita",
  rejected: "Não aprovada",
  withdrawn: "Desisti",
};
export const WORK_MODEL: Record<string, string> = { onsite: "Presencial", hybrid: "Híbrido", remote: "Remoto" };
export const SKILL_CATEGORY: Record<string, string> = { technical: "Técnica", soft: "Comportamental", language: "Idioma", tool: "Ferramenta" };
export const SKILL_LEVEL = ["Iniciante", "Básico", "Intermediário", "Avançado", "Especialista"];
export const PHYS_GOAL: Record<string, string> = { lose_fat: "Perda de gordura", gain_muscle: "Ganho muscular", maintain: "Manutenção do peso", conditioning: "Condicionamento físico" };
export const ACTIVITY: Record<string, string> = {
  sedentary: "Sedentário",
  light: "Levemente ativo (1–3x/semana)",
  moderate: "Moderado (3–5x/semana)",
  active: "Ativo (6–7x/semana)",
  very_active: "Muito ativo (trabalho físico + treino)",
};
export const MUSCLE: Record<string, string> = {
  chest: "Peito",
  back: "Costas",
  shoulders: "Ombros",
  biceps: "Bíceps",
  triceps: "Tríceps",
  legs: "Pernas",
  glutes: "Glúteos",
  calves: "Panturrilhas",
  core: "Abdômen/core",
  full_body: "Corpo inteiro",
  cardio: "Cardio",
  other: "Outro",
};
export const MEAL_TYPE: Record<string, string> = {
  breakfast: "Café da manhã",
  morning_snack: "Lanche da manhã",
  lunch: "Almoço",
  afternoon_snack: "Lanche da tarde",
  dinner: "Jantar",
  supper: "Ceia",
  other: "Outro",
};
export const STUDY_CATEGORY: Record<string, string> = {
  finance: "Educação financeira",
  entrepreneurship: "Empreendedorismo",
  programming: "Programação",
  communication: "Comunicação",
  administration: "Administração",
  ai: "Inteligência artificial",
  marketing: "Marketing",
  personal_dev: "Desenvolvimento pessoal",
  language: "Idiomas",
  hospitality: "Hotelaria",
  other: "Outro",
};
export const STUDY_ITEM_KIND: Record<string, string> = { topic: "Tópico", material: "Material", exercise: "Exercício", link: "Link" };
export const NOTE_KIND: Record<string, string> = {
  note: "Anotação",
  idea: "Ideia",
  knowledge: "Conhecimento",
  link: "Link",
  book: "Livro",
  summary: "Resumo",
  learning: "Aprendizado",
  reference: "Referência",
  future_project: "Projeto futuro",
  procedure: "Procedimento",
};
