# Progresso

Situação em 13/12/2026: **todas as 14 etapas concluídas**, com build de produção e 31 testes automatizados aprovados
(ver [TESTING.md](TESTING.md)).

## Verificações feitas além dos testes automatizados
Cada módulo foi exercitado no navegador emulando um Pixel 7 contra o Supabase local: criação, edição e exclusão;
navegação pelas 49 rotas estáticas sem erro de console nem estouro horizontal; conflito offline resolvido pela tela de
sincronização; exportação JSON com todas as tabelas; CSV de relatório; upload e download de arquivos privados.

## Limitações conhecidas
- Push com o app fechado: **um resumo por dia** (limite do cron gratuito da Vercel). Lembretes em horário exato só com o app aberto.
- Reconhecimento e síntese de voz dependem do navegador (funcionam no Chrome do Android; qualidade varia).
- Os testes de segurança e ponta a ponta rodam contra um Supabase local em Docker, não contra o projeto real.
- Sem integração bancária (intencional): lançamentos são manuais.
- A IA externa é paga por uso (Anthropic) e só funciona com a chave configurada; sem ela, o assistente local responde.
- Conteúdo educativo (finanças, saúde, idiomas) é geral e não substitui profissionais.
