import React from "react";
import { spring } from "remotion";
import { FONTE_TITULO } from "../util";

export type PropsVisual = {
  frame: number;
  fps: number;
  /** duração da cena em frames */
  dur: number;
  falaInicio: number;
  falaFim: number;
  cor: string;
};

/** Título grande da cena, abaixo do selo de capítulo. */
export const Rotulo: React.FC<{ texto?: string; frame: number; fps: number; cor: string; top?: number }> = ({
  texto,
  frame,
  fps,
  cor,
  top = 300,
}) => {
  if (!texto) return null;
  const s = spring({ frame: frame - 8, fps, config: { damping: 15 } });
  return (
    <div
      style={{
        position: "absolute",
        top,
        left: 60,
        right: 60,
        textAlign: "center",
        fontFamily: FONTE_TITULO,
        fontSize: 112,
        lineHeight: 0.95,
        color: "white",
        letterSpacing: 2,
        textShadow: `0 0 40px ${cor}55, 0 8px 0 rgba(0,0,0,0.5)`,
        transform: `translateY(${(1 - s) * 40}px) scale(${0.9 + 0.1 * s})`,
        opacity: s,
      }}
    >
      {texto}
    </div>
  );
};

/** Progresso (0–1) ao longo da fala da cena: bom para sincronizar animações com a narração. */
export const progressoFala = (p: PropsVisual, ini = 0, fim = 1) => {
  const a = p.falaInicio + (p.falaFim - p.falaInicio) * ini;
  const b = p.falaInicio + (p.falaFim - p.falaInicio) * fim;
  return Math.max(0, Math.min(1, (p.frame - a) / Math.max(1, b - a)));
};
