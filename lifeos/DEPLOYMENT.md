# Publicação e instalação no Android (tudo pelo celular)

Tempo estimado: 30 a 45 minutos. Custo: zero (planos gratuitos). Use o Chrome do Android.
Dica: em sites de painel, ative **Menu ⋮ → Site para computador** quando algum botão não aparecer.

## 1. Banco de dados (Supabase, grátis)

1. Acesse **supabase.com** → *Start your project* → entre com o GitHub.
2. *New project*: dê um nome (ex.: `lifeos`), crie uma senha forte para o banco (guarde-a), região
   **South America (São Paulo)** → *Create new project*. Aguarde ~2 minutos.
3. Menu **SQL Editor** → *New query*. No GitHub, abra `lifeos/supabase/setup/parte-01.sql` →
   botão **Raw** → selecione tudo → copie → cole no SQL Editor → **Run**. Deve aparecer *Success*.
4. Repita para `parte-02.sql` até `parte-13.sql`, **em ordem**. Rodar uma parte de novo não causa problema.
5. **Authentication → Sign In / Providers → Email**: deixe *Enable Email provider* ligado.
   *Confirm email* pode ficar ligado (recomendado) — você confirmará pelo seu e-mail.
6. **Project Settings → API** (ou o botão **Connect**): copie
   - *Project URL* → será `NEXT_PUBLIC_SUPABASE_URL`
   - chave **anon / publishable** → será `NEXT_PUBLIC_SUPABASE_ANON_KEY`
   - chave **service_role / secret** → será `SUPABASE_SERVICE_ROLE_KEY` (**nunca** coloque em variável `NEXT_PUBLIC_`; o build é interrompido se isso acontecer)

## 2. Site (Vercel, grátis)

1. Acesse **vercel.com** → entre com o GitHub → *Add New… → Project* → importe o repositório `hotelflow`.
2. **Root Directory**: clique em *Edit* e escolha **`lifeos`** (essencial).
3. *Environment Variables* — cadastre:

| Nome | Valor | Obrigatória |
|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | Project URL do passo 1.6 | sim |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | chave anon/publishable | sim |
| `SUPABASE_SERVICE_ROLE_KEY` | chave service_role/secret | para o resumo diário por push |
| `CRON_SECRET` | texto aleatório longo (40+ caracteres) | para o resumo diário por push |
| `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY` | ver passo 4 | para push |
| `VAPID_SUBJECT` | `mailto:` + seu e-mail | para push |
| `ANTHROPIC_API_KEY` | chave da Anthropic | **opcional e paga por uso** |
| `AI_MODEL` | `claude-haiku-5-5` (mais barato) ou deixe vazio (`claude-opus-5-5`) | opcional |

4. **Deploy**. Ao terminar, abra o endereço (`https://….vercel.app`) e confira
   `https://….vercel.app/api/health`: deve mostrar `"ok":true`.

## 3. Endereços de login (Supabase)

**Authentication → URL Configuration**:
- *Site URL*: `https://SEU-APP.vercel.app`
- *Redirect URLs*: adicione `https://SEU-APP.vercel.app/**`

Sem isso, os links de confirmação e de "esqueci a senha" apontariam para `localhost`.

## 4. Push com o app fechado (opcional)

1. Gere as chaves VAPID: em qualquer computador com Node, `npx web-push generate-vapid-keys`;
   ou, pelo celular, abra o próprio repositório no **GitHub Codespaces** (grátis dentro da cota) e rode o mesmo comando.
2. Cadastre `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT`, `SUPABASE_SERVICE_ROLE_KEY` e `CRON_SECRET` na Vercel → *Redeploy*.
3. No app: **Ajustes → Notificações → Ativar push neste aparelho**.

O que esperar: o plano gratuito da Vercel executa o cron **1 vez por dia** (`vercel.json`: 10:00 UTC = 07:00 em Salvador).
Com o app fechado você recebe **um resumo diário**. Lembretes no horário exato (ex.: 14:30) só funcionam com o app aberto.

## 5. Instalar no Android

1. Abra o endereço da Vercel no **Chrome**.
2. Crie sua conta em **Criar conta** (o primeiro cadastro vira o dono; depois o cadastro fica fechado).
3. Confirme o e-mail, entre e siga (ou pule) as boas-vindas.
4. **Menu ⋮ → Instalar app** (ou *Adicionar à tela inicial*). Também há o botão **Ajustes → Instalar no celular**.

## 6. Atualizações

Cada commit no ramo configurado na Vercel gera um novo deploy. Quando houver migração nova em
`supabase/migrations/`, rode no SQL Editor as partes atualizadas de `supabase/setup/` (são idempotentes),
ou cadastre `DATABASE_URL` (string *Direct connection* do Supabase) na Vercel para que o build aplique sozinho.
O app avisa "Nova versão disponível" e você escolhe quando atualizar.

## Problemas comuns

| Sintoma | Solução |
|---|---|
| Tela "Configuração necessária" | Variáveis `NEXT_PUBLIC_…` ausentes ou erradas; corrija na Vercel e faça *Redeploy* |
| `/api/health` com `"schema": "missing"` | Falta rodar alguma parte do SQL |
| "O cadastro está fechado" | Só o dono libera e-mails em **Ajustes → Quem pode criar conta** |
| Tela "Banco de dados não encontrado" | Rode as partes do SQL (passo 1) |
| Push não chega | Confira as 5 variáveis do passo 4, o *Redeploy* e se o Android permite notificações do Chrome |
