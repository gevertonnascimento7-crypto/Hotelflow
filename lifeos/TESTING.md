# Testes

Ferramenta: Playwright (`playwright.config.ts`) com três projetos.

| Projeto | Arquivos | Precisa de |
|---|---|---|
| `unit` | `tests/unit/*.spec.ts`: finanças, simuladores, SRS, hábitos, jornada/adicional noturno, saúde, relatórios/CSV, normalização das variáveis | nada |
| `security` | `tests/security/rls.spec.ts`: isolamento entre usuários (ler/alterar/apagar), gravação em nome de outro, ligação a projeto alheio, visitante sem login, Storage, funções de dono, cadastro fechado, exclusão de conta | Supabase local |
| `e2e` | `tests/e2e/flows.spec.ts` (Pixel 7, pt-BR, America/Bahia): boas-vindas, login errado, rota protegida, lançamento, tarefa, nota com Markdown seguro, fila offline, nenhum erro de página | Supabase local + app |

Os projetos `security` e `e2e` **se recusam a rodar** se `NEXT_PUBLIC_SUPABASE_URL` não for `localhost`,
para nunca criar dados no seu projeto real. Usuários de teste (`lo-test-*@example.com`) são apagados ao final.

## Rodando

```bash
npm run test:unit                       # só cálculos

# Supabase local em Docker
bash tests/local-supabase/start.sh      # mostra URL e chave anon
node tests/local-supabase/gateway.mjs & # gateway em :54321
DATABASE_URL=postgres://postgres:postgres@localhost:54322/postgres npm run db:migrate
# .env.local: NEXT_PUBLIC_SUPABASE_URL=http://localhost:54321, NEXT_PUBLIC_SUPABASE_ANON_KEY=<anon>,
#             SUPABASE_SERVICE_ROLE_KEY=$(node tests/local-supabase/keys.mjs service), CRON_SECRET=<qualquer>

npm run test:e2e                        # tudo; sobe o app em :3100 (ou reaproveita um já rodando)
bash tests/local-supabase/stop.sh
```

Variáveis úteis: `TEST_PORT` (porta do app), `SKIP_WEBSERVER=1` (não subir o app; para `unit`/`security`),
`TEST_DATABASE_URL`.

## Última execução (13/12/2026)

- `npm run typecheck` e `npm run lint`: sem erros.
- `npm run build:app`: concluído (62 rotas).
- `npm run test:e2e`: **31 de 31 aprovados** (16 unidade, 7 segurança, 8 ponta a ponta).
- Também verificado manualmente: rota de cron com/sem segredo (401/200) e com chaves VAPID, cabeçalhos de segurança,
  reaplicação de `schema.sql` e das 13 partes num banco já criado (idempotência).

Os testes encontraram e levaram à correção de um defeito real: excluir a conta falhava quando havia projetos (migração 000008).
