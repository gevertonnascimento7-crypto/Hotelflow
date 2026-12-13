# Segurança e privacidade (LGPD)

## Acesso aos dados
- Isolamento por RLS em todas as tabelas pessoais e no Storage (testado em `tests/security`).
- Cadastro restrito: o primeiro usuário é o dono; outros só entram com e-mail liberado por ele.
- A chave `service_role` fica **somente** no servidor (rota de cron). O build é interrompido se ela for
  colocada numa variável `NEXT_PUBLIC_`, e o app recusa usá-la no navegador.
- Rotas do servidor: `cron/daily` exige `CRON_SECRET`; `assistant` exige o token de login válido.
- Cabeçalhos: `X-Frame-Options: DENY`, `nosniff`, HSTS, `Referrer-Policy`, `Permissions-Policy`.

## O que o app nunca faz
- Não pede senha de banco, credenciais bancárias nem dados de cartão.
- Não executa pagamentos, investimentos ou ações externas; o assistente só sugere.
- Não inventa vagas, rendimentos ou oportunidades; simulações são marcadas como estimativas, sem garantia.
- Não envia dados a terceiros sem autorização: a IA externa é desligada por padrão, exige permissão por
  módulo e mostra o que será enviado. Os logs do servidor registram só o tipo de erro, nunca o conteúdo.
- Markdown das notas é renderizado sem HTML; links só `http(s)`/`mailto`.

## No aparelho
- O service worker guarda só o "esqueleto" do app (páginas e ícones), sem dados pessoais.
- O cache de leitura no IndexedDB pode ser desligado em **Ajustes** (apaga o que estava guardado).
  A fila offline guarda apenas alterações ainda não enviadas. Sair da conta limpa o cache.

## Direitos do titular
- **Exportar**: Ajustes → exportar tudo (JSON) ou lançamentos (CSV).
- **Excluir**: Ajustes → Excluir conta definitivamente (digitar EXCLUIR). Remove arquivos, todos os dados e o login.
- Política de privacidade em `/privacidade`.

## Boas práticas para você
- Use senha forte e única; não compartilhe as chaves do Supabase.
- Mantenha os projetos Supabase e Vercel privados; nunca torne o bucket público.
- Reporte problemas de segurança abrindo uma issue privada no repositório.
