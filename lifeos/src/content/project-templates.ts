/** Modelos de projeto: etapas e tarefas iniciais sugeridas (editáveis depois). */
export interface ProjectTemplate {
  key: string;
  name: string;
  category: string;
  stages: { name: string; tasks: string[] }[];
}

export const PROJECT_TEMPLATES: ProjectTemplate[] = [
  {
    key: "app",
    name: "Aplicativo",
    category: "app",
    stages: [
      { name: "Ideia e requisitos", tasks: ["Definir problema e público", "Listar funcionalidades essenciais (MVP)", "Pesquisar apps parecidos"] },
      { name: "Protótipo", tasks: ["Desenhar telas principais", "Validar fluxo com 3 pessoas"] },
      { name: "Desenvolvimento", tasks: ["Configurar repositório e ambiente", "Implementar MVP", "Configurar banco de dados"] },
      { name: "Testes", tasks: ["Testar no celular", "Corrigir erros encontrados"] },
      { name: "Publicação", tasks: ["Publicar versão inicial", "Coletar feedback dos primeiros usuários"] },
    ],
  },
  {
    key: "game",
    name: "Jogo",
    category: "game",
    stages: [
      { name: "Conceito", tasks: ["Escrever ideia central e mecânica principal", "Definir estilo visual", "Escolher engine"] },
      { name: "Protótipo jogável", tasks: ["Implementar mecânica principal", "Testar se é divertido"] },
      { name: "Produção", tasks: ["Criar fases/níveis", "Arte e sons", "Interface e menus"] },
      { name: "Polimento e testes", tasks: ["Teste com jogadores", "Ajustar dificuldade", "Corrigir bugs"] },
      { name: "Lançamento", tasks: ["Página do jogo", "Publicar", "Divulgar"] },
    ],
  },
  {
    key: "content",
    name: "Canal de conteúdo",
    category: "content",
    stages: [
      { name: "Posicionamento", tasks: ["Definir nicho e público", "Escolher plataformas", "Criar identidade visual"] },
      { name: "Produção inicial", tasks: ["Lista de 20 ideias de conteúdo", "Gravar/escrever os 5 primeiros", "Definir frequência de postagem"] },
      { name: "Publicação contínua", tasks: ["Calendário editorial do mês", "Analisar métricas semanais"] },
      { name: "Monetização", tasks: ["Estudar formas de monetização", "Montar mídia kit"] },
    ],
  },
  {
    key: "site",
    name: "Site",
    category: "site",
    stages: [
      { name: "Planejamento", tasks: ["Objetivo do site", "Mapa de páginas", "Textos principais"] },
      { name: "Design", tasks: ["Referências visuais", "Layout da página inicial"] },
      { name: "Construção", tasks: ["Desenvolver páginas", "Formulário de contato", "SEO básico"] },
      { name: "Publicação", tasks: ["Domínio e hospedagem", "Publicar", "Testar no celular"] },
    ],
  },
  {
    key: "business",
    name: "Negócio digital",
    category: "digital_business",
    stages: [
      { name: "Validação", tasks: ["Entrevistar 5 possíveis clientes", "Definir proposta de valor", "Calcular viabilidade"] },
      { name: "Oferta", tasks: ["Definir produto/serviço e preço", "Criar página de vendas"] },
      { name: "Primeiras vendas", tasks: ["Divulgar para a rede de contatos", "Registrar resultados"] },
      { name: "Formalização", tasks: ["Pesquisar MEI/CNPJ adequado", "Organizar controle financeiro do negócio"] },
    ],
  },
  {
    key: "course",
    name: "Curso ou certificação",
    category: "professional",
    stages: [
      { name: "Preparação", tasks: ["Escolher curso/certificação", "Verificar custos e datas"] },
      { name: "Estudo", tasks: ["Montar plano de estudo semanal", "Fazer exercícios e simulados"] },
      { name: "Conclusão", tasks: ["Fazer a prova/entrega final", "Adicionar certificado ao currículo"] },
    ],
  },
];
