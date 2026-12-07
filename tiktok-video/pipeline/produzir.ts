/**
 * Pipeline completo: roteiro JSON -> narração (Kokoro) -> trilha/efeitos -> mixagem (FFmpeg)
 * -> renderização (Remotion) -> MP4 final 1080x1920 @30fps.
 *
 * Uso:  npm run video -- roteiros/<arquivo>.json [--rapido]
 *   --rapido   renderiza só os primeiros 10 s (teste de visual)
 */
import { execFileSync, spawnSync } from "node:child_process";
import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { basename, join, resolve } from "node:path";
import type { CenaRender, Efeito, PaginaLegenda, PalavraLegenda, Roteiro, VideoProps } from "../src/tipos.ts";
import { validarRoteiro } from "./validar.ts";

const RAIZ = resolve(import.meta.dirname, "..");
const FPS = 30;
const TRANSICAO = 15; // frames
const PAUSA_ENTRE_CENAS = 0.25; // s
const CAUDA_FINAL = 1.4; // s depois da última fala
const DURACAO_MIN = 65;
const DURACAO_MAX = 90;
const ALVO = 80;

type Narracao = { cenas: { arquivo: string; duracao: number; palavras: { texto: string; inicio: number; fim: number }[] }[] };

const log = (...a: unknown[]) => console.log("▶", ...a);

function rodar(cmd: string, args: string[], opcoes: { silencioso?: boolean } = {}) {
  const r = spawnSync(cmd, args, { cwd: RAIZ, stdio: opcoes.silencioso ? "pipe" : "inherit", encoding: "utf-8" });
  if (r.status !== 0) {
    if (opcoes.silencioso) console.error(r.stdout, r.stderr);
    throw new Error(`Falhou: ${cmd} ${args.join(" ").slice(0, 200)}`);
  }
  return r.stdout ?? "";
}

function duracaoArquivo(arq: string) {
  return Number(execFileSync("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", arq], { encoding: "utf-8" }).trim());
}

function narrar(roteiro: Roteiro, pasta: string, velocidade: number): Narracao {
  const entrada = join(pasta, "tts.json");
  writeFileSync(entrada, JSON.stringify({ voz: roteiro.voz ?? "pm_alex", velocidade, cenas: roteiro.cenas.map((c) => c.narracao) }));
  rodar("python3", ["audio/narrar.py", entrada, join(pasta, "voz")]);
  return JSON.parse(readFileSync(join(pasta, "voz", "narracao.json"), "utf-8"));
}

/** Calcula quando cada cena começa e quando cada fala acontece (ver README: "Linha do tempo"). */
function linhaDoTempo(narr: Narracao) {
  const falas: number[] = []; // início de cada fala (s, absoluto)
  let n = 0.12;
  for (const c of narr.cenas) {
    falas.push(n);
    n += c.duracao + PAUSA_ENTRE_CENAS;
  }
  const ultima = narr.cenas.length - 1;
  const fim = falas[ultima] + narr.cenas[ultima].duracao + CAUDA_FINAL;
  const inicios = falas.map((f, i) => (i === 0 ? 0 : Math.round(f * FPS - 0.6 * TRANSICAO)));
  const totalFrames = Math.ceil(fim * FPS);
  const duracoes = inicios.map((s, i) => (i < ultima ? inicios[i + 1] + TRANSICAO - s : totalFrames - s));
  return { falas, inicios, duracoes, totalFrames, total: totalFrames / FPS };
}

const normalizar = (w: string) =>
  w
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^\w]/g, "");

function legendas(roteiro: Roteiro, narr: Narracao, falas: number[]): PaginaLegenda[] {
  const paginas: PaginaLegenda[] = [];
  narr.cenas.forEach((c, i) => {
    const destaques = new Set((roteiro.cenas[i].destaques ?? []).flatMap((d) => d.split(/\s+/)).map(normalizar));
    let atual: PalavraLegenda[] = [];
    const fechar = () => {
      if (atual.length) paginas.push({ inicio: atual[0].inicio, fim: atual[atual.length - 1].fim, palavras: atual });
      atual = [];
    };
    c.palavras.forEach((p) => {
      const texto = p.texto.replace(/[,.;:…]+$/g, "").replace(/^["“]|["”]$/g, "");
      atual.push({
        texto,
        inicio: Math.round((falas[i] + p.inicio) * FPS),
        fim: Math.round((falas[i] + p.fim) * FPS),
        destaque: destaques.has(normalizar(texto)),
      });
      const chars = atual.reduce((s, w) => s + w.texto.length + 1, 0);
      if (/[,.;:!?…]$/.test(p.texto) || atual.length >= 3 || chars >= 16) fechar();
    });
    fechar();
  });
  // cada página fica na tela até a próxima começar (se a pausa for curta)
  paginas.forEach((p, i) => {
    const prox = paginas[i + 1];
    p.fim = prox && prox.inicio - p.fim < 18 ? prox.inicio : p.fim + 8;
  });
  return paginas;
}

type Evento = { efeito: Efeito; t: number; volume: number };

function eventosSonoros(roteiro: Roteiro, inicios: number[], totalFrames: number): Evento[] {
  const ev: Evento[] = [{ efeito: "impacto", t: 0, volume: 0.9 }];
  roteiro.cenas.forEach((c, i) => {
    const s = inicios[i] / FPS;
    if (i > 0) {
      const tr = c.transicao ?? "fade";
      const meio = s + TRANSICAO / FPS / 2;
      if (tr === "flash") ev.push({ efeito: "impacto", t: s + 0.15, volume: 0.55 });
      else if (tr === "glitch") ev.push({ efeito: "tique", t: s, volume: 0.6 }, { efeito: "tique", t: s + 0.12, volume: 0.6 });
      else ev.push({ efeito: "whoosh", t: meio - 0.45, volume: 0.45 });
    }
    for (const e of c.efeitos ?? []) {
      if (e === "riser") ev.push({ efeito: "riser", t: Math.max(0, s - 1.7), volume: 0.4 });
      else ev.push({ efeito: e, t: s + 0.35, volume: e === "impacto" || e === "grave" ? 0.7 : 0.5 });
    }
  });
  ev.push({ efeito: "brilho", t: totalFrames / FPS - 2.2, volume: 0.35 });
  return ev;
}

function mixar(pasta: string, narr: Narracao, falas: number[], eventos: Evento[], total: number, roteiro: Roteiro) {
  const sfxDir = join(RAIZ, ".trabalho", "sfx");
  if (!existsSync(join(sfxDir, "whoosh.wav"))) rodar("python3", ["audio/sons.py", "efeitos", sfxDir]);
  const trilha = join(pasta, "trilha.wav");
  const semente = [...roteiro.id].reduce((s, c) => s + c.charCodeAt(0), 0);
  rodar("python3", ["audio/sons.py", "trilha", trilha, String(total + 0.5), roteiro.clima ?? "misterio", String(semente)]);

  const entradas: string[] = [];
  const filtros: string[] = [];
  const fmt = "aformat=sample_rates=48000:channel_layouts=stereo";
  narr.cenas.forEach((c, i) => {
    entradas.push("-i", c.arquivo);
    const ms = Math.round(falas[i] * 1000);
    filtros.push(`[${i}:a]${fmt},adelay=${ms}|${ms}[v${i}]`);
  });
  const nv = narr.cenas.length;
  eventos.forEach((e, k) => {
    entradas.push("-i", join(sfxDir, `${e.efeito}.wav`));
    const ms = Math.max(0, Math.round(e.t * 1000));
    filtros.push(`[${nv + k}:a]${fmt},volume=${e.volume},adelay=${ms}|${ms}[e${k}]`);
  });
  const im = nv + eventos.length;
  entradas.push("-i", trilha);
  filtros.push(`[${im}:a]${fmt},volume=0.30[mus]`);
  filtros.push(`${narr.cenas.map((_, i) => `[v${i}]`).join("")}amix=inputs=${nv}:normalize=0,asplit=2[voz][chave]`);
  filtros.push(`${eventos.map((_, k) => `[e${k}]`).join("")}amix=inputs=${eventos.length}:normalize=0[fx]`);
  filtros.push(`[mus][chave]sidechaincompress=threshold=0.04:ratio=6:attack=40:release=450[musd]`);
  filtros.push(`[voz][fx][musd]amix=inputs=3:normalize=0,atrim=0:${total.toFixed(3)},afade=t=out:st=${(total - 1).toFixed(3)}:d=1,loudnorm=I=-14:TP=-1.5:LRA=11,aresample=48000[saida]`);

  const mix = join(pasta, "mix.wav");
  writeFileSync(join(pasta, "filtro.txt"), filtros.join(";\n"));
  rodar("ffmpeg", ["-y", "-v", "error", ...entradas, "-filter_complex_script", join(pasta, "filtro.txt"), "-map", "[saida]", "-ar", "48000", mix]);
  return mix;
}

async function main() {
  const args = process.argv.slice(2);
  const rapido = args.includes("--rapido");
  const arqRoteiro = args.find((a) => !a.startsWith("--"));
  if (!arqRoteiro) throw new Error("Informe o roteiro: npm run video -- roteiros/<arquivo>.json");
  const roteiro = validarRoteiro(JSON.parse(readFileSync(resolve(arqRoteiro), "utf-8")), basename(arqRoteiro));

  const pasta = join(RAIZ, ".trabalho", roteiro.id);
  mkdirSync(pasta, { recursive: true });

  // 1) narração, ajustando a velocidade até caber em 65–90 s
  let velocidade = roteiro.velocidade ?? 1.0;
  let narr: Narracao | null = null;
  let tl: ReturnType<typeof linhaDoTempo> | null = null;
  for (let tentativa = 0; tentativa < 3; tentativa++) {
    log(`Narração (voz ${roteiro.voz ?? "pm_alex"}, velocidade ${velocidade.toFixed(2)})`);
    narr = narrar(roteiro, pasta, velocidade);
    tl = linhaDoTempo(narr);
    log(`Duração estimada: ${tl.total.toFixed(1)} s`);
    if (tl.total >= DURACAO_MIN && tl.total <= DURACAO_MAX) break;
    const nova = Math.min(1.25, Math.max(0.85, (velocidade * tl.total) / ALVO));
    if (Math.abs(nova - velocidade) < 0.01) break;
    velocidade = nova;
  }
  if (!narr || !tl) throw new Error("Falha na narração");
  if (tl.total < DURACAO_MIN || tl.total > DURACAO_MAX) {
    throw new Error(
      `O vídeo ficou com ${tl.total.toFixed(1)} s (precisa de ${DURACAO_MIN}–${DURACAO_MAX} s). ` +
        (tl.total < DURACAO_MIN ? "Aumente" : "Encurte") + " a narração do roteiro.",
    );
  }

  // 2) trilha + efeitos + mixagem
  log("Mixando narração, trilha e efeitos sonoros (FFmpeg)");
  const eventos = eventosSonoros(roteiro, tl.inicios, tl.totalFrames);
  const mix = mixar(pasta, narr, tl.falas, eventos, tl.total, roteiro);

  // 3) props para o Remotion
  const cenas: CenaRender[] = roteiro.cenas.map((c, i) => {
    const falaInicio = Math.round(tl.falas[i] * FPS) - tl.inicios[i];
    return {
      inicio: tl.inicios[i],
      duracao: tl.duracoes[i],
      falaInicio,
      falaFim: falaInicio + Math.round(narr.cenas[i].duracao * FPS),
      visual: c.visual,
      capitulo: c.capitulo,
      fundo: c.fundo ?? "espaco",
      transicao: c.transicao ?? "fade",
    };
  });
  const publico = join(RAIZ, "public", "producao", roteiro.id);
  mkdirSync(publico, { recursive: true });
  copyFileSync(mix, join(publico, "audio.wav"));
  const props: VideoProps = {
    titulo: roteiro.titulo,
    cor: roteiro.cor ?? "#FFD400",
    cenas,
    legendas: legendas(roteiro, narr, tl.falas),
    duracaoTransicao: TRANSICAO,
    duracaoTotal: tl.totalFrames,
    audio: `producao/${roteiro.id}/audio.wav`,
  };
  const arqProps = join(pasta, "props.json");
  writeFileSync(arqProps, JSON.stringify(props, null, 1));
  writeFileSync(join(publico, "props.json"), JSON.stringify(props));

  // 4) renderização do vídeo (sem áudio; o áudio mixado entra no passo 5)
  const semAudio = join(pasta, "video.mp4");
  log(`Renderizando ${tl.totalFrames} frames 1080x1920 @${FPS}fps (Remotion)`);
  rodar("npx", [
    "remotion",
    "render",
    "src/index.ts",
    "TikTok",
    semAudio,
    `--props=${arqProps}`,
    "--muted",
    "--codec=h264",
    "--crf=20",
    "--log=warn",
    ...(rapido ? ["--frames=0-299"] : []),
  ]);

  // 5) junta vídeo + áudio, otimizado para celular/TikTok
  mkdirSync(join(RAIZ, "saida"), { recursive: true });
  const final = join(RAIZ, "saida", `${roteiro.id}${rapido ? "-teste" : ""}.mp4`);
  log("Montando MP4 final (FFmpeg)");
  rodar("ffmpeg", [
    "-y", "-v", "error", "-i", semAudio, "-i", mix,
    "-map", "0:v:0", "-map", "1:a:0", "-c:v", "copy", "-c:a", "aac", "-b:a", "192k",
    "-af", "apad", "-t", (tl.totalFrames / FPS).toFixed(3), "-movflags", "+faststart", final,
  ]);

  // 6) texto do post (legenda, hashtags e fontes científicas)
  const post = [
    roteiro.post?.legenda ?? roteiro.titulo,
    "",
    (roteiro.post?.hashtags ?? []).map((h) => (h.startsWith("#") ? h : `#${h}`)).join(" "),
    "",
    "Fontes:",
    ...roteiro.fontes.map((f) => `• ${f}`),
  ].join("\n");
  writeFileSync(join(RAIZ, "saida", `${roteiro.id}-post.txt`), post);

  // 7) conferência técnica
  const info = execFileSync("ffprobe", ["-v", "error", "-select_streams", "v:0", "-show_entries", "stream=width,height,r_frame_rate,codec_name", "-of", "csv=p=0", final], { encoding: "utf-8" }).trim();
  const dur = duracaoArquivo(final);
  log(`Pronto: ${final}`);
  log(`Vídeo: ${info} | duração ${dur.toFixed(1)} s`);
}

main().catch((e) => {
  console.error("✖", e instanceof Error ? e.message : e);
  process.exit(1);
});
