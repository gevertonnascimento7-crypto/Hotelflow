# LifeOS — sistema operacional de vida pessoal

Aplicativo pessoal (PWA instalável no Android) para organizar finanças, rotina, hábitos, carreira,
saúde, aprendizado, projetos, conhecimento e metas num só lugar. Em português do Brasil, moeda BRL,
datas DD/MM/AAAA, relógio 24h e fuso America/Bahia por padrão.

> Está na pasta `lifeos/` do repositório (o app HotelFlow continua na raiz, intocado).
> Na Vercel, o **Root Directory** do projeto deve ser `lifeos`.

## O que tem

| Área | Recursos |
|---|---|
| Painel e Meu Dia | Blocos reordenáveis e ocultáveis, resumo do dia, próximos compromissos |
| Finanças | Lançamentos (fixos, parcelados, recorrentes), contas, categorias com orçamento, contas a pagar, planejamento, patrimônio, dívidas, simuladores (juros compostos, aporte necessário, quitação avalanche/bola de neve, à vista x parcelado, reserva, independência), educação financeira |
| Produtividade | Tarefas com subtarefas (lista e kanban), agenda, Pomodoro/foco, hábitos com sequência e consistência |
| Carreira | Escalas 5x2, 6x1 e 12x36, ponto com horas extras, banco de horas e adicional noturno, currículo em PDF, candidaturas, entrevistas, comparação de propostas, frases de hotelaria pt/en/es |
| Saúde | Perfil e metas (TMB/TDEE), treinos com descanso e recordes, alimentação, água, medidas e fotos privadas |
| Aprendizado | Lições de inglês/espanhol, flashcards com revisão espaçada (SM-2), situações de hotel com voz (do navegador), caderno de erros, planos de estudo |
| Renda e compras | Oportunidades cadastradas por você (nada inventado) com pontuação, lista de desejos com histórico de preços |
| Projetos | Kanban, etapas (linha do tempo), finanças do projeto, notas, arquivos, histórico, modelos e biblioteca de prompts com versões |
| Segundo cérebro | Notas em Markdown seguro, pastas, etiquetas, `[[conexões]]`, versões, exportação .md/.json |
| Metas e evolução | Metas com etapas, ritmo e projeção; conquistas opcionais |
| Life Assistant | Motor local de regras (padrão, sem custo) e IA externa opcional (Anthropic, paga por uso) com permissão por módulo |
| Avisos | Notificações internas; lembretes locais com o app aberto; resumo diário por Web Push com o app fechado |
| Relatórios | Semanal, mensal e anual com comparação, gráficos, CSV e impressão/PDF |
| Offline | Leitura em cache (desativável), fila de alterações sem internet e tela de conflitos |
| Privacidade | Exportação completa (JSON/CSV), exclusão definitiva da conta, cadastro restrito ao dono |

## Começar (computador)

```bash
cd lifeos
npm install
cp .env.example .env.local   # preencha com os dados do seu projeto Supabase
npm run dev                  # http://localhost:3000
```

Banco: cole as partes de `supabase/setup/` no SQL Editor do Supabase (ver [DEPLOYMENT.md](DEPLOYMENT.md)).
O primeiro usuário cadastrado vira o **dono** e o cadastro fica fechado para outras pessoas.

## Scripts

| Comando | O que faz |
|---|---|
| `npm run dev` | Servidor de desenvolvimento |
| `npm run build:app` | Build de produção (sem migrar o banco) |
| `npm run build` | Build usado na Vercel: verifica variáveis, aplica migrações se houver URL do banco, compila |
| `npm run typecheck` / `npm run lint` | TypeScript e ESLint |
| `npm run test:unit` | Testes dos cálculos (não precisa de banco) |
| `npm run test:e2e` | Todos os testes (unidade, segurança e ponta a ponta) contra o Supabase local |
| `npm run db:bundle` | Gera `supabase/schema.sql` e `supabase/setup/parte-NN.sql` a partir das migrações |
| `npm run db:migrate` | Aplica as migrações num Postgres (`DATABASE_URL`) |

## Documentos

- [DEPLOYMENT.md](DEPLOYMENT.md): publicar e instalar no Android, passo a passo pelo celular
- [ARCHITECTURE.md](ARCHITECTURE.md): como o app é organizado
- [DATABASE.md](DATABASE.md): tabelas, funções e regras de acesso
- [SECURITY.md](SECURITY.md): segurança e LGPD
- [TESTING.md](TESTING.md): como rodar os testes
- [DEVELOPMENT_PLAN.md](DEVELOPMENT_PLAN.md), [PROGRESS.md](PROGRESS.md), [CHANGELOG.md](CHANGELOG.md)

## Custos

Tudo funciona nos planos gratuitos da Vercel (Hobby) e do Supabase (Free). O único serviço pago é
**opcional**: a IA externa do assistente, cobrada pela Anthropic por uso, e só ativa se você
cadastrar a chave `ANTHROPIC_API_KEY`.
