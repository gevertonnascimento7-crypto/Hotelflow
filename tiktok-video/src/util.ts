import { Easing, interpolate } from "remotion";

export const W = 1080;
export const H = 1920;

/** Gerador pseudoaleatório determinístico (mesmo resultado em todos os frames). */
export const aleatorio = (semente: number) => {
  let s = (Math.abs(Math.floor(semente)) % 2147483646) + 1;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
};

export const clamp = { extrapolateLeft: "clamp", extrapolateRight: "clamp" } as const;

export const suave = (frame: number, ini: number, fim: number, de = 0, para = 1) =>
  interpolate(frame, [ini, fim], [de, para], { ...clamp, easing: Easing.bezier(0.22, 1, 0.36, 1) });

export const entradaSaida = (frame: number, dur: number, ent = 14, sai = 10) =>
  Math.min(suave(frame, 0, ent), interpolate(frame, [dur - sai, dur], [1, 0], clamp));

export const formatarNumero = (n: number, casas = 0) =>
  n.toLocaleString("pt-BR", { minimumFractionDigits: casas, maximumFractionDigits: casas });

export const FONTE_TITULO = "'Bebas Neue', 'Inter', sans-serif";
export const FONTE_TEXTO = "'Montserrat', 'Inter', sans-serif";
export const FONTE_EMOJI = "'Noto Color Emoji', 'Apple Color Emoji', sans-serif";
