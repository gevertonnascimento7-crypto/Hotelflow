/** Perguntas frequentes de entrevista (gerais e de hotelaria) com orientação para responder. */

export interface InterviewQuestion {
  key: string;
  group: "geral" | "comportamental" | "hotelaria" | "idiomas";
  question: string;
  tip: string;
}

export const INTERVIEW_QUESTIONS: InterviewQuestion[] = [
  { key: "about_you", group: "geral", question: "Fale um pouco sobre você.", tip: "2 minutos: formação/experiência relevante → principais resultados → por que esta vaga. Evite vida pessoal em excesso." },
  { key: "why_company", group: "geral", question: "Por que você quer trabalhar aqui?", tip: "Mostre que pesquisou a empresa e ligue os valores dela aos seus objetivos." },
  { key: "strengths", group: "geral", question: "Quais são seus pontos fortes?", tip: "Escolha 2 ou 3 ligados à vaga e dê um exemplo concreto de cada." },
  { key: "weakness", group: "geral", question: "Qual é um ponto que você está desenvolvendo?", tip: "Seja honesto, escolha algo real e não essencial para a vaga, e diga o que está fazendo para melhorar." },
  { key: "five_years", group: "geral", question: "Onde você se vê daqui a cinco anos?", tip: "Mostre ambição compatível com a carreira na empresa (ex.: crescer para supervisão)." },
  { key: "salary", group: "geral", question: "Qual é sua pretensão salarial?", tip: "Pesquise a faixa do cargo na sua região e responda com uma faixa, considerando benefícios." },
  { key: "why_leave", group: "geral", question: "Por que você quer sair do emprego atual?", tip: "Foque no que busca (crescimento, aprendizado), sem falar mal do empregador atual." },
  { key: "conflict", group: "comportamental", question: "Conte sobre um conflito com um colega e como resolveu.", tip: "Use o método STAR: Situação, Tarefa, Ação, Resultado. Mostre escuta e foco na solução." },
  { key: "pressure", group: "comportamental", question: "Como você lida com pressão e muitas demandas ao mesmo tempo?", tip: "Dê um exemplo real de priorização e de como manteve a calma e a qualidade." },
  { key: "mistake", group: "comportamental", question: "Fale de um erro que você cometeu e o que aprendeu.", tip: "Assuma a responsabilidade, explique a correção e o que mudou depois." },
  { key: "teamwork", group: "comportamental", question: "Dê um exemplo de trabalho em equipe que deu certo.", tip: "Destaque sua contribuição específica e o resultado do grupo." },
  { key: "angry_guest", group: "hotelaria", question: "Como você atenderia um hóspede muito irritado?", tip: "Ouvir sem interromper, demonstrar empatia, pedir desculpas pelo transtorno, oferecer solução concreta e acompanhar até o fim." },
  { key: "overbooking", group: "hotelaria", question: "O que fazer se o hotel estiver lotado e o hóspede tiver reserva?", tip: "Seguir o procedimento do hotel (realocação/walk), explicar com transparência, oferecer alternativas e registrar tudo." },
  { key: "service_excellence", group: "hotelaria", question: "O que é um atendimento excelente para você?", tip: "Antecipar necessidades, personalizar, resolver rápido e fazer o hóspede se sentir bem-vindo." },
  { key: "night_shift", group: "hotelaria", question: "Você tem disponibilidade para turnos noturnos, fins de semana e feriados?", tip: "Seja claro sobre sua disponibilidade real; hotelaria funciona 24 horas." },
  { key: "privacy", group: "hotelaria", question: "Alguém liga perguntando se um hóspede está hospedado. O que você faz?", tip: "Não confirmar nem fornecer dados de hóspedes; seguir a política de privacidade do hotel (oferecer deixar recado, se permitido)." },
  { key: "upsell", group: "hotelaria", question: "Como você ofereceria um upgrade ou serviço adicional?", tip: "Identificar a ocasião (aniversário, viagem a trabalho), apresentar benefícios e respeitar a resposta." },
  { key: "pms", group: "hotelaria", question: "Quais sistemas e rotinas de recepção você conhece?", tip: "Cite check-in/out, fechamento de caixa, auditoria noturna e sistemas que já usou, sem exagerar." },
  { key: "english_intro", group: "idiomas", question: "Could you introduce yourself in English?", tip: "Prepare 4–5 frases: nome, experiência, função atual, um ponto forte e por que quer a vaga." },
  { key: "spanish_intro", group: "idiomas", question: "¿Puedes presentarte en español?", tip: "Mesma estrutura: nombre, experiencia, puesto actual, fortaleza y motivo." },
];
