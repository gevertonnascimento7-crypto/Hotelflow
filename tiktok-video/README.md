# Gerador de vídeos para TikTok

Produz vídeos verticais **1080 × 1920, 30 FPS, 65–90 s, MP4 (H.264 + AAC)** com narração em português do Brasil, legendas sincronizadas, animações, transições, efeitos sonoros e trilha. Você informa o tema e o sistema faz o resto.

Tudo é gratuito e roda no ambiente de nuvem do Claude Code:

| Etapa | Ferramenta | Custo |
|---|---|---|
| Roteiro e pesquisa científica | o próprio Claude Code (com fontes citadas) | incluso |
| Narração pt-BR | [Kokoro TTS](https://github.com/thewh1teagle/kokoro-onnx), voz neural aberta, roda offline | grátis |
| Efeitos sonoros e trilha | síntese própria em Python/NumPy (`audio/sons.py`), sem direitos autorais | grátis |
| Animação e renderização | [Remotion](https://remotion.dev) + Chromium do ambiente | grátis (veja a licença abaixo) |
| Mixagem e MP4 final | FFmpeg | grátis |

## Uso pelo celular (o jeito fácil)

No app do Claude, abra uma sessão de Claude Code neste repositório e escreva:

```
/video-tiktok O que aconteceria se a Lua desaparecesse?
```

O Claude pesquisa o tema, escreve o roteiro com fontes, gera o vídeo, confere os quadros e te entrega o MP4 para baixar.

## Uso manual

```bash
cd tiktok-video
npm run setup                                   # uma vez por sessão (instala e baixa a voz)
npm run video -- roteiros/lua-desaparecesse.json
npm run video -- roteiros/lua-desaparecesse.json --rapido   # só os 10 s iniciais, para testar o visual
```

Saídas em `saida/`:

- `<id>.mp4`: o vídeo final.
- `<id>-post.txt`: a legenda do post, as hashtags e as fontes científicas.

## Como funciona

```
roteiros/<id>.json
  └─ pipeline/produzir.ts
       1. audio/narrar.py   Kokoro gera a voz de cada cena e o tempo de cada palavra
       2. ajusta a velocidade da voz até o vídeo ficar entre 65 e 90 s
       3. audio/sons.py     trilha original + efeitos (whoosh, impacto, riser…)
       4. FFmpeg            mixa voz + efeitos + trilha com ducking e normaliza em -14 LUFS (padrão de redes sociais)
       5. Remotion          renderiza cenas, transições, legendas e acabamento cinematográfico
       6. FFmpeg            junta vídeo e áudio em MP4 com faststart (abre rápido no celular)
```

**Linha do tempo.** As falas são contínuas, com 0,25 s de pausa entre cenas. Cada transição dura 15 frames (0,5 s) e acontece entre uma fala e a próxima. As legendas usam o tempo real de cada trecho sintetizado. Dentro do trecho, cada palavra recebe um tempo proporcional às suas sílabas.

## Escrevendo um roteiro

Veja o exemplo completo em `roteiros/lua-desaparecesse.json`. Estrutura:

```jsonc
{
  "id": "slug-do-video",          // nome do arquivo de saída
  "tema": "Pergunta ou tema",
  "titulo": "Título curto",
  "voz": "pm_alex",               // pm_alex | pm_santa (masculinas) | pf_dora (feminina)
  "velocidade": 1.1,              // ponto de partida; o pipeline ajusta para caber em 65–90 s
  "clima": "misterio",            // trilha: misterio | epico | calmo
  "cor": "#FFD400",               // cor de destaque
  "cenas": [ /* 8 a 13 cenas */ ],
  "fontes": ["Autor (ano). Título. Revista."],
  "post": { "legenda": "…", "hashtags": ["ciencia"] }
}
```

Cada cena:

```jsonc
{
  "narracao": "Texto falado. Escreva números por extenso.",
  "visual": { "tipo": "…" },
  "capitulo": "1 • Oceanos",      // opcional: selo no topo
  "fundo": "espaco",              // espaco | oceano | noite | alerta | aurora | laboratorio | fogo
  "transicao": "zoom",            // fade | slide | wipe | flip | zoom | flash | glitch | relogio
  "efeitos": ["pop"],             // whoosh | impacto | grave | riser | pop | brilho | tique
  "destaques": ["palavra"]        // palavras com fundo colorido na legenda
}
```

**Regras de ouro:** a cena 0 é o gancho (no máximo 14 palavras, abre com pergunta ou afirmação chocante). Mantenha de 200 a 240 palavras no total. Cada afirmação precisa ter base em pelo menos uma das `fontes`.

### Catálogo de visuais

| `tipo` | Campos | Uso |
|---|---|---|
| `titulo` | `texto`, `subtitulo?`, `emoji?`, `corpo?` | gancho, tipografia cinética |
| `numero` | `valor`, `casas?`, `prefixo?`, `sufixo?`, `rotulo?` | contador animado com anel |
| `corpo` | `corpo` (terra, lua, sol, marte, jupiter, buraco-negro), `efeito?` (girar, sumir, aproximar, pulsar, rachar), `rotulo?` | planeta 3D procedural |
| `orbita` | `centro?`, `satelite?`, `sumir?`, `rotulo?` | sistema em órbita |
| `barras` | `itens[{rotulo, valor, emoji?, cor?}]`, `titulo?`, `sufixo?` | comparação numérica |
| `lista` | `itens[{emoji, texto}]`, `titulo?` | tópicos que surgem com a fala |
| `ondas` | `nivel?` (alto, baixo, caindo, subindo), `rotulo?` | mar e marés |
| `eixo` | `angulo`, `oscilar?`, `rotulo?` | inclinação de planeta |
| `noite` | `modo?` (claro, escuro, apagando), `rotulo?` | paisagem noturna |
| `eclipse` | `sumir?`, `rotulo?` | eclipse solar |
| `relogio` | `de`, `para`, `casas?`, `unidade?`, `rotulo?` | tempo e duração |
| `linha-do-tempo` | `itens[{rotulo, texto}]` | história e evolução |
| `emoji` | `emoji`, `rotulo?` | coringa para qualquer tema |

Para um tema que não combina com nenhum visual, crie um componente em `src/visuais/`, registre em `src/visuais/index.tsx`, `src/tipos.ts` e `pipeline/validar.ts`.

## Pré-visualização

`npm run studio` abre o Remotion Studio, útil num computador. No celular, use `--rapido` e peça ao Claude os quadros do vídeo.

## Licenças

- **Remotion**: gratuito para pessoas físicas e empresas com até 3 funcionários. Empresas maiores precisam da licença paga. Veja [remotion.dev/license](https://remotion.dev/license).
- **Kokoro-82M**: Apache 2.0.
- **Fontes** Montserrat e Bebas Neue: SIL Open Font License.
- **Sons e trilha**: gerados por código neste projeto, sem restrições.
