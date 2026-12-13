# Banco de dados

Postgres do Supabase. Fonte: `supabase/migrations/*.sql` (idempotentes). `npm run db:bundle` gera
`supabase/schema.sql` (tudo num arquivo) e `supabase/setup/parte-NN.sql` (partes de até 9000 caracteres,
para colar no SQL Editor pelo celular).

## Regras gerais

- Toda tabela pessoal tem `user_id uuid not null default auth.uid() references auth.users on delete cascade`,
  RLS ligada e as políticas criadas por `lifeos_private.setup_owned_table(tabela)`: o usuário só lê,
  cria, altera e apaga linhas com `user_id = auth.uid()`. O papel `anon` não tem acesso.
- Ligações entre tabelas usam chave composta `(id, user_id)`, então ninguém consegue ligar um registro
  seu a um projeto, conta ou meta de outra pessoa.
- `updated_at` é atualizado por gatilho e usado na detecção de conflitos.
- Esquema `lifeos_private` (sem acesso pela API): funções internas, `instance` (dono e cadastro restrito)
  e `allowed_emails`.

## Tabelas por migração

| Migração | Tabelas |
|---|---|
| 000001 core | profiles, categories, accounts |
| 000002 metas e projetos | goals, goal_steps, goal_progress, projects, project_stages, activity_log, opportunities |
| 000003 finanças | recurrences, wishlist_items, price_records, transactions, debts, assets, net_worth_snapshots |
| 000004 produtividade | tasks, events, habits, habit_logs, study_plans, study_items, time_entries |
| 000005 carreira e saúde | jobs, salary_history, work_logs, experiences, skills, certificates, resume_profile, applications, interview_answers, health_profile, body_measurements, progress_photos, exercises, workout_plans, workout_plan_items, workout_sessions, workout_sets, foods, meals, water_logs |
| 000006 aprendizado e conhecimento | lesson_progress, flashcards, language_mistakes, folders, notes, note_versions, note_links, files, prompts, prompt_versions |
| 000007 avisos e storage | notifications, push_subscriptions; bucket `lifeos-files` |
| 000008 correção | histórico de projetos não bloqueia mais a exclusão da conta |

`resume_profile` e `health_profile` têm uma linha por usuário (chave primária = `user_id`).

## Gatilhos

- **Cadastro** (`auth.users`): antes de inserir, bloqueia (`LO:signup_closed`) se já existe dono, o cadastro está
  restrito e o e-mail não foi liberado. Depois de inserir: cria perfil, categorias e conta padrão; o primeiro
  usuário vira dono.
- **Histórico** (`activity_log`): criação/alteração/exclusão em projects, project_stages e tasks de projeto.
- **Versões**: `prompts` guarda a versão anterior quando o conteúdo muda; `notes` guarda no máximo uma versão
  a cada 5 minutos (até 50).
- **Busca**: `notes.search` (tsvector em português) mantido por gatilho.

## Funções (RPC)

| Função | Quem chama | O que faz |
|---|---|---|
| `instance_info()` | logado | Se você é o dono e, só para o dono, os e-mails liberados |
| `set_signup_restricted(bool)`, `allow_signup_email(email, bool)` | dono | Controla quem pode criar conta (`LO:not_owner` para os demais) |
| `generate_recurrences(até)` | logado | Cria os lançamentos das recorrências |
| `account_balances()`, `snapshot_net_worth()` | logado | Saldos por conta e foto do patrimônio |
| `refresh_notifications()` | logado | Gera os avisos do próprio usuário |
| `refresh_all_notifications()` | só `service_role` (cron) | Gera avisos de todos |
| `global_search(texto)` | logado | Busca em metas, notas, oportunidades, projetos, prompts, planos de estudo, tarefas, lançamentos e desejos (respeita RLS) |
| `delete_my_account('EXCLUIR')` | logado | Apaga a conta e todos os dados (`LO:confirm_required` sem a palavra) |

## Arquivos

Bucket privado `lifeos-files` (10 MB por arquivo; imagens, PDF, texto, Word e Excel). Caminho
`<user_id>/<pasta>/<uuid>-<nome>`; as políticas só permitem acesso à própria pasta. O app usa apenas
links assinados temporários. Na exclusão da conta, o app remove os arquivos antes de apagar o usuário.
