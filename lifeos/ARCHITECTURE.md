# Arquitetura

```
Navegador / PWA (Android)                     Vercel (Hobby)                  Supabase (Free)
┌──────────────────────────────┐   HTTPS   ┌──────────────────────┐       ┌───────────────────────┐
│ Next.js 16 (componentes      │──────────▶│ Rotas /api:          │──────▶│ Postgres + RLS        │
│ cliente) + React Query       │           │  health, push/key,   │       │ Auth (e-mail/senha)   │
│ IndexedDB: cache + fila      │──supabase-js (chave anon + JWT)──────────▶│ Storage privado       │
│ Service worker: app + push   │           │  cron/daily (1x/dia) │       │ Funções SQL (RPC)     │
└──────────────────────────────┘           │  assistant (opcional)│──────▶ Anthropic (opcional)
                                           └──────────────────────┘
```

## Princípios

- **Segurança no banco**: o navegador fala direto com o Supabase usando a chave pública; quem garante
  que cada pessoa só vê os próprios dados são as políticas RLS (`user_id = auth.uid()`), não o front.
- **Cálculos puros** em `src/lib/calc/*` (finanças, simuladores, hábitos, jornada, saúde, SRS, metas,
  oportunidades, gamificação) e `src/lib/report.ts`: sem rede, testados em `tests/unit`.
- **Servidor mínimo**: só o que precisa de segredo roda em rotas `/api` (chave service_role, VAPID, IA).

## Pastas

| Caminho | Conteúdo |
|---|---|
| `src/app/(auth)` | Entrar, criar conta, recuperar e nova senha |
| `src/app/(app)` | Telas autenticadas (layout com navegação, redireciona para boas-vindas no primeiro acesso) |
| `src/app/api` | `health` (diagnóstico), `push/key`, `cron/daily`, `assistant` |
| `src/components` | `ui.tsx` (design system), `entity-form.tsx` (formulários declarativos), `forms.tsx` (folhas de cadastro reutilizáveis), `charts.tsx`, `markdown.tsx` (Markdown sem HTML), `shell.tsx` |
| `src/lib/data.ts` | Camada de dados (ver abaixo) |
| `src/lib/assistant/engine.ts` | Motor local do Life Assistant (regras sobre os seus dados) |
| `src/lib/reminders.ts`, `public/sw.js` | Lembretes locais e service worker |
| `supabase/migrations` | Fonte do banco; `npm run db:bundle` gera `schema.sql` e `setup/` |
| `tests/` | Playwright: `unit`, `security`, `e2e`; `local-supabase/` sobe um Supabase de teste em Docker |

## Camada de dados (`src/lib/data.ts`)

- **Leitura**: React Query; cada consulta é guardada no IndexedDB (desligável em Ajustes) e usada como
  ponto de partida ao abrir o app sem internet. Respostas do Supabase vêm em páginas de até 1000 linhas.
- **Escrita**: atualização otimista. Sem internet, a operação vai para a **fila** (outbox) no IndexedDB e é
  reenviada ao abrir o app, quando a conexão volta e a cada 60 segundos.
- **Conflitos**: edições enviam o `updated_at` que o usuário viu; se o servidor tiver versão mais nova,
  a alteração vira um conflito em **Ajustes → Sincronização**, com comparação campo a campo
  ("manter a minha" ou "manter a do servidor"). Falhas podem ser reenviadas ou descartadas.
- **Invalidação**: o mapa `DEPENDENTS` atualiza telas relacionadas (ex.: excluir projeto atualiza tarefas e histórico).

## Notificações

| Tipo | Quando funciona |
|---|---|
| Central de avisos | Sempre; gerada por `refresh_notifications()` ao abrir o app e pelo cron diário |
| Lembrete local (horário exato) | Só com o app aberto (aba ou PWA em uso) |
| Web Push | Com o app fechado, **1 resumo por dia** (limite do cron no plano Hobby) |

## Life Assistant

1. Padrão: motor local de regras, sem enviar nada para fora.
2. Opcional: IA externa via `/api/assistant` (Anthropic). Exige `ANTHROPIC_API_KEY` no servidor,
   login válido, permissão por módulo e aviso claro do que será enviado. Limite de 20 perguntas/hora
   por usuário, contexto resumido e truncado, nenhuma ação automática. Respostas marcadas como "IA externa".
