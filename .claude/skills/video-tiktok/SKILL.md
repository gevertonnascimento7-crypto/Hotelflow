---
name: video-tiktok
description: Produz um vídeo vertical para TikTok (1080x1920, 30 FPS, 65–90 s, MP4) a partir só de um tema, usando o gerador em tiktok-video/ (Remotion + Kokoro TTS + FFmpeg). Use quando o usuário pedir um vídeo, TikTok, Reels ou Shorts sobre um tema.
argument-hint: <tema do vídeo>
---

# Produzir vídeo para TikTok a partir de um tema

O usuário opera pelo celular. Faça tudo sem pedir confirmação intermediária e entregue o MP4 no fim.
Use só ferramentas gratuitas. Não contrate nem chame serviços pagos sem autorização explícita.

## 1. Preparar o ambiente

```bash
cd tiktok-video && npm run setup
```

## 2. Pesquisar o tema

- Levante de 5 a 8 fatos verificáveis. Prefira NASA, NOAA, ESA, OMS, artigos revisados por pares e livros-texto.
- Use a busca na web para confirmar números e datas. Não invente referências.
- Diferencie fato de especulação. Para cenários hipotéticos ("e se…"), use condicional e linguagem cautelosa.

## 3. Escrever `tiktok-video/roteiros/<id>.json`

Siga o formato e o catálogo de visuais de `tiktok-video/README.md`. Copie a estrutura de `roteiros/lua-desaparecesse.json`.

- **Cena 0 = gancho**: até 14 palavras, pergunta ou afirmação impactante. Visual `titulo`, com `corpo` ou `emoji`.
- Cena 1: promessa ou contexto. Depois, 3 ou 4 "capítulos" (`capitulo: "1 • …"`), cada um com 2 cenas.
- Última cena: conclusão marcante e chamada ("Siga para mais…").
- De 200 a 240 palavras no total, entre 10 e 13 cenas. Frases curtas e faladas. Números por extenso na narração.
- Varie `visual.tipo`, `fundo` e `transicao` entre cenas seguidas. Use `flash` ou `zoom` nas revelações.
- 1 ou 2 `destaques` por cena (palavras que aparecem na narração).
- `fontes`: referências completas (autor, ano, título, veículo). `post`: legenda e hashtags.
- Conteúdo 100% original: não copie roteiros, frases ou visuais de criadores existentes.

## 4. Gerar

```bash
npm run video -- roteiros/<id>.json --rapido   # opcional: confere os 10 s iniciais
npm run video -- roteiros/<id>.json            # roda em segundo plano, leva de 6 a 10 min
```

Se acusar duração fora de 65–90 s, ajuste o texto e rode de novo.

## 5. Conferir

Extraia de 6 a 9 quadros com `ffmpeg -ss <t> -i saida/<id>.mp4 -frames:v 1 -vf scale=540:-1 <scratchpad>/f<t>.png`, monte um mosaico e olhe. Confira:

- textos cortados ou sobrepostos;
- legenda legível e sincronizada;
- visual coerente com a fala.

Confira com `ffprobe`: 1080x1920, 30 fps, duração entre 65 e 90 s, faixa de áudio AAC.

## 6. Entregar

- Envie `tiktok-video/saida/<id>.mp4` com SendUserFile (o usuário baixa pelo app) e cole o conteúdo de `saida/<id>-post.txt` na resposta.
- Faça commit do roteiro e do MP4 (`git add -f tiktok-video/saida/<id>.mp4`; o arquivo fica abaixo de 100 MB) e dê push no branch da sessão. Assim o vídeo também pode ser baixado pelo GitHub no celular.
