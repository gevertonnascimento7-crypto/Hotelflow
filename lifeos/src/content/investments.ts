/**
 * Conteúdo educativo sobre investimentos no Brasil. Descreve CARACTERÍSTICAS gerais e regras que
 * mudam pouco; não traz taxas atuais. Regras tributárias podem mudar: confira a fonte oficial
 * (Receita Federal, Tesouro Direto, B3, CVM) antes de decidir. Não é recomendação de investimento.
 */

export interface InvestmentTopic {
  key: string;
  title: string;
  risk: 1 | 2 | 3 | 4 | 5;
  riskLabel: string;
  liquidity: string;
  summary: string;
  pros: string[];
  cons: string[];
  taxes: string;
  losses: string;
  officialSource: string;
}

export const INVESTMENTS: InvestmentTopic[] = [
  {
    key: "tesouro",
    title: "Tesouro Direto",
    risk: 1,
    riskLabel: "Baixo (risco soberano)",
    liquidity: "Diária (D+1), pelo preço de mercado do dia",
    summary:
      "Títulos públicos federais comprados pela internet. Há títulos pós-fixados (Tesouro Selic), prefixados e atrelados à inflação (Tesouro IPCA+). O Tesouro Selic costuma ser usado para reserva de emergência por oscilar pouco.",
    pros: ["Considerado o investimento de menor risco de crédito do país", "Aplicação inicial baixa", "Várias opções de prazo e indexador"],
    cons: ["Prefixados e IPCA+ oscilam de preço: vender antes do vencimento pode dar prejuízo", "Taxa de custódia da B3 sobre o saldo (verifique as regras vigentes)"],
    taxes: "Imposto de Renda regressivo sobre o rendimento (alíquota menor quanto maior o prazo) e IOF nos primeiros 30 dias.",
    losses: "Possíveis na venda antecipada de prefixados e IPCA+ (marcação a mercado). Levados ao vencimento, pagam o contratado.",
    officialSource: "tesourodireto.com.br",
  },
  {
    key: "cdb",
    title: "CDB (Certificado de Depósito Bancário)",
    risk: 2,
    riskLabel: "Baixo a moderado (depende do banco)",
    liquidity: "Varia: diária ou só no vencimento",
    summary: "Você empresta dinheiro a um banco e recebe juros. Pode ser pós-fixado (% do CDI), prefixado ou híbrido.",
    pros: ["Coberto pelo FGC até o limite vigente por CPF e instituição", "Opções com liquidez diária para reserva"],
    cons: ["Bancos menores pagam mais porque têm mais risco", "Alguns só permitem resgate no vencimento"],
    taxes: "Imposto de Renda regressivo sobre o rendimento e IOF nos primeiros 30 dias.",
    losses: "Raras se dentro do limite do FGC; acima dele, há risco de crédito do banco.",
    officialSource: "fgc.org.br",
  },
  {
    key: "lci_lca",
    title: "LCI e LCA",
    risk: 2,
    riskLabel: "Baixo a moderado",
    liquidity: "Geralmente só após uma carência mínima ou no vencimento",
    summary: "Letras de crédito imobiliário (LCI) e do agronegócio (LCA): semelhantes ao CDB, mas o dinheiro financia esses setores.",
    pros: ["Isentas de Imposto de Renda para pessoa física (regra sujeita a mudanças)", "Cobertura do FGC dentro do limite"],
    cons: ["Carência e baixa liquidez", "Taxa costuma ser menor que a de um CDB equivalente por causa da isenção"],
    taxes: "Isentas de IR para pessoa física pelas regras atuais — confirme as condições vigentes.",
    losses: "Risco de crédito do emissor acima do limite do FGC.",
    officialSource: "fgc.org.br",
  },
  {
    key: "renda_fixa",
    title: "Renda fixa em geral",
    risk: 2,
    riskLabel: "Baixo a moderado",
    liquidity: "Depende do título",
    summary: "Investimentos com regra de remuneração definida na compra: pós-fixados (acompanham uma taxa como o CDI), prefixados (taxa fixa) ou híbridos (inflação + taxa). Inclui também debêntures, CRI e CRA.",
    pros: ["Previsibilidade", "Bom para objetivos com data definida"],
    cons: ["Debêntures, CRI e CRA não têm FGC", "Prefixados perdem para a inflação se ela subir muito"],
    taxes: "Em geral IR regressivo; algumas debêntures incentivadas, CRI e CRA são isentos para pessoa física.",
    losses: "Possíveis por risco de crédito ou venda antes do prazo.",
    officialSource: "b3.com.br",
  },
  {
    key: "fii",
    title: "Fundos imobiliários (FIIs)",
    risk: 3,
    riskLabel: "Moderado",
    liquidity: "Negociados na bolsa (D+2), sujeito a haver comprador",
    summary: "Cotas de fundos que investem em imóveis ou papéis do setor e distribuem rendimentos geralmente mensais.",
    pros: ["Acesso ao mercado imobiliário com pouco dinheiro", "Rendimentos periódicos"],
    cons: ["Preço da cota oscila diariamente", "Rendimentos não são garantidos (vacância, inadimplência)"],
    taxes: "Rendimentos distribuídos podem ser isentos para pessoa física sob certas condições; ganho na venda é tributado. Confira as regras vigentes.",
    losses: "Sim: a cota pode valer menos do que você pagou.",
    officialSource: "b3.com.br / cvm.gov.br",
  },
  {
    key: "etf",
    title: "ETFs (fundos de índice)",
    risk: 4,
    riskLabel: "Moderado a alto",
    liquidity: "Negociados na bolsa (D+2)",
    summary: "Fundos que replicam um índice (ex.: Ibovespa, S&P 500). Uma única cota dá diversificação em dezenas ou centenas de empresas.",
    pros: ["Diversificação imediata", "Custos geralmente baixos"],
    cons: ["Acompanham as quedas do índice", "ETFs internacionais têm risco cambial"],
    taxes: "Ganho de capital tributado na venda (regras próprias para ETFs; sem a isenção de vendas pequenas de ações).",
    losses: "Sim, especialmente no curto prazo.",
    officialSource: "b3.com.br",
  },
  {
    key: "acoes",
    title: "Ações",
    risk: 4,
    riskLabel: "Alto",
    liquidity: "Negociadas na bolsa (D+2)",
    summary: "Pequenas partes de empresas. O retorno vem da valorização e da distribuição de lucros (dividendos e JCP).",
    pros: ["Potencial de crescimento no longo prazo", "Participação nos lucros"],
    cons: ["Alta volatilidade", "Exige estudo e diversificação", "Uma empresa pode quebrar"],
    taxes: "Ganho de capital tributado; há isenção para vendas mensais abaixo de um limite (regras vigentes). Dividendos e JCP têm regras próprias.",
    losses: "Sim, inclusive perda total em casos extremos.",
    officialSource: "b3.com.br / gov.br/receitafederal",
  },
  {
    key: "cripto",
    title: "Criptomoedas",
    risk: 5,
    riskLabel: "Muito alto",
    liquidity: "Alta em grandes moedas, mas a corretora pode falhar",
    summary: "Ativos digitais sem lastro em governo. Preços muito voláteis e mercado sujeito a golpes.",
    pros: ["Mercado 24 horas", "Possível diversificação para uma pequena parte do patrimônio"],
    cons: ["Volatilidade extrema", "Golpes e falências de corretoras", "Sem FGC"],
    taxes: "Ganhos são tributáveis e há obrigações de declaração. Confira as regras vigentes da Receita Federal.",
    losses: "Sim, podem ser grandes e rápidas.",
    officialSource: "gov.br/receitafederal / bcb.gov.br",
  },
];

export const CONCEPTS: { key: string; title: string; text: string }[] = [
  {
    key: "juros",
    title: "Juros compostos",
    text: "Os juros de cada mês passam a render juros nos meses seguintes. Por isso o tempo pesa tanto quanto o valor aportado: começar cedo, mesmo com pouco, faz diferença. Use o simulador para ver o efeito.",
  },
  {
    key: "inflacao",
    title: "Inflação",
    text: "É a perda do poder de compra do dinheiro. Um rendimento só é ganho real se superar a inflação do período. Nos simuladores, informe a inflação esperada para ver valores corrigidos.",
  },
  {
    key: "liquidez",
    title: "Liquidez",
    text: "É a facilidade de transformar o investimento em dinheiro sem perder valor. Reserva de emergência pede liquidez diária e baixo risco; objetivos longos podem aceitar menos liquidez.",
  },
  {
    key: "diversificacao",
    title: "Diversificação",
    text: "Distribuir o dinheiro entre tipos de investimento, emissores e prazos diferentes para que um problema isolado não comprometa tudo. Diversificar reduz risco, mas não o elimina.",
  },
  {
    key: "ordem",
    title: "Ordem de prioridades",
    text: "Uma sequência prudente: 1) organizar o orçamento; 2) quitar dívidas com juros altos (cartão, cheque especial); 3) formar a reserva de emergência; 4) investir para objetivos de médio e longo prazo de acordo com seu perfil.",
  },
  {
    key: "risco",
    title: "Risco e retorno",
    text: "Promessas de retorno alto e garantido são sinal de golpe. Todo investimento com potencial maior de ganho tem também maior possibilidade de perda.",
  },
];

export const DISCLAIMER =
  "Conteúdo educativo e geral, sem indicação de produtos ou taxas atuais. Não é recomendação de investimento. Regras de tributação e garantias mudam: confirme nas fontes oficiais antes de decidir.";
