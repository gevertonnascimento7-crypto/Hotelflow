@AGENTS.md

# LifeOS — notas para o agente

- App independente em `lifeos/` (o HotelFlow está na raiz). Next.js 16 (App Router, Turbopack), React 19, Tailwind 4, Supabase.
- Todas as telas são componentes cliente; a segurança está nas políticas RLS em `supabase/migrations/`.
- Texto de interface em pt-BR direto nos componentes (sem dicionários). Tokens de cor: `bg surface subtle border fg muted accent accent-soft accent-fg good bad warn` (não existe `line`).
- Dados: use os hooks de `src/lib/data.ts` (React Query + cache IndexedDB + fila offline + verificação de conflito por `updated_at`). Ao criar tabela nova, inclua-a em `DEPENDENTS`/`EXPORT_TABLES` quando fizer sentido.
- Arquivos de página (`page.tsx`) só exportam o componente padrão.
- Erros de RPC usam o prefixo `LO:<codigo>`.
- Banco: nova migração idempotente em `supabase/migrations/` (use `lifeos_private.setup_owned_table`) e depois `npm run db:bundle`.
- Antes de concluir: `npm run typecheck`, `npm run lint`, `npm run build:app` e `npm run test:e2e` (Supabase local: ver TESTING.md).
- Nunca use dados fictícios na conta real; testes usam usuários `lo-test-*@example.com` no Supabase local e os apagam.
