// Tipos compartilhados entre o roteiro (JSON), o pipeline e a composição Remotion.

export type Fundo = "espaco" | "oceano" | "noite" | "alerta" | "aurora" | "laboratorio" | "fogo";

export type Transicao = "fade" | "slide" | "wipe" | "flip" | "zoom" | "flash" | "glitch" | "relogio";

export type Efeito = "whoosh" | "impacto" | "grave" | "riser" | "pop" | "brilho" | "tique";

export type CorpoCeleste = "terra" | "lua" | "sol" | "marte" | "jupiter" | "buraco-negro";

export type Visual =
  | { tipo: "titulo"; texto: string; subtitulo?: string; emoji?: string; corpo?: CorpoCeleste }
  | { tipo: "numero"; valor: number; casas?: number; prefixo?: string; sufixo?: string; rotulo?: string }
  | {
      tipo: "corpo";
      corpo: CorpoCeleste;
      efeito?: "girar" | "sumir" | "aproximar" | "pulsar" | "rachar";
      rotulo?: string;
    }
  | { tipo: "orbita"; centro?: CorpoCeleste; satelite?: CorpoCeleste; rotulo?: string; sumir?: boolean }
  | {
      tipo: "barras";
      titulo?: string;
      sufixo?: string;
      itens: { rotulo: string; valor: number; emoji?: string; cor?: string }[];
    }
  | { tipo: "lista"; titulo?: string; itens: { emoji: string; texto: string }[] }
  | { tipo: "ondas"; nivel?: "alto" | "baixo" | "caindo" | "subindo"; rotulo?: string }
  | { tipo: "eixo"; angulo: number; oscilar?: number; rotulo?: string }
  | { tipo: "noite"; modo?: "claro" | "escuro" | "apagando"; rotulo?: string }
  | { tipo: "eclipse"; sumir?: boolean; rotulo?: string }
  | { tipo: "relogio"; de: number; para: number; casas?: number; unidade?: string; rotulo?: string }
  | { tipo: "linha-do-tempo"; itens: { rotulo: string; texto: string }[] }
  | { tipo: "emoji"; emoji: string; rotulo?: string };

/** Cena como escrita no roteiro. */
export type CenaRoteiro = {
  narracao: string;
  visual: Visual;
  capitulo?: string;
  fundo?: Fundo;
  transicao?: Transicao;
  efeitos?: Efeito[];
  /** Palavras que ganham cor de destaque na legenda. */
  destaques?: string[];
};

export type Roteiro = {
  id: string;
  tema: string;
  titulo: string;
  voz?: string;
  velocidade?: number;
  clima?: "misterio" | "epico" | "calmo";
  cor?: string;
  cenas: CenaRoteiro[];
  fontes: string[];
  post?: { legenda: string; hashtags: string[] };
};

/** Cena pronta para renderizar (tempos em frames). */
export type CenaRender = {
  inicio: number;
  duracao: number;
  /** frame (relativo à cena) em que a fala começa e termina */
  falaInicio: number;
  falaFim: number;
  visual: Visual;
  capitulo?: string;
  fundo: Fundo;
  transicao: Transicao;
};

export type PalavraLegenda = { texto: string; inicio: number; fim: number; destaque: boolean };

export type PaginaLegenda = { inicio: number; fim: number; palavras: PalavraLegenda[] };

export type VideoProps = {
  titulo: string;
  cor: string;
  cenas: CenaRender[];
  legendas: PaginaLegenda[];
  duracaoTransicao: number;
  duracaoTotal: number;
  audio: string | null;
};
