# Changelog

## 0.1.0 — 13/12/2026
Primeira versão completa.

- Estrutura inicial, banco com RLS, camada de dados offline e base da interface
- Painel, Meu Dia, busca, notificações, assistente local e visão financeira
- Módulo financeiro completo (contas, planejamento, patrimônio, simuladores, educação, categorias)
- Tarefas (lista/kanban/subtarefas), agenda, foco, hábitos, metas e evolução
- Carreira (trabalho, ponto e horas, currículo em PDF, candidaturas, entrevistas, competências, hotelaria)
- Saúde (perfil e metas, treinos com descanso e recordes, alimentação, corpo e fotos privadas)
- Aprendizado (lições de inglês/espanhol, flashcards SRS, situações de hotel com voz, erros, planos de estudo)
- Oportunidades, compras, projetos e biblioteca de prompts
- Segundo cérebro (pastas, etiquetas, busca, conexões, versões, exportação)
- Life Assistant (motor local, permissões por módulo e IA opcional no servidor)
- Relatórios semanais, mensais e anuais com comparação, CSV e PDF
- Ajustes, painel personalizável, notificações e push, sincronização e conflitos
- Testes automatizados (unidade, segurança, ponta a ponta) e documentação

### Correções
- Exclusão da conta falhava quando havia projetos (migração 000008).
- Build de produção: importação do `web-push` e raiz do Turbopack.
