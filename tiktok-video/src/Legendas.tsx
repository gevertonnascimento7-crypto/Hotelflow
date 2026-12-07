import React from "react";
import { AbsoluteFill, spring, useCurrentFrame, useVideoConfig } from "remotion";
import type { PaginaLegenda } from "./tipos";
import { FONTE_TEXTO } from "./util";

/** Legendas dinâmicas no estilo TikTok: 1–3 palavras por vez, palavra falada em destaque. */
export const Legendas: React.FC<{ paginas: PaginaLegenda[]; cor: string }> = ({ paginas, cor }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const pagina = paginas.find((p) => frame >= p.inicio && frame < p.fim);
  if (!pagina) return null;

  const entrada = spring({ frame: frame - pagina.inicio, fps, config: { damping: 12, mass: 0.5, stiffness: 180 } });

  return (
    <AbsoluteFill style={{ pointerEvents: "none" }}>
      <div
        style={{
          position: "absolute",
          top: 1190,
          left: 70,
          right: 150, // margem extra à direita: botões do TikTok
          display: "flex",
          flexWrap: "wrap",
          justifyContent: "center",
          alignItems: "center",
          gap: "10px 0px",
          transform: `translateX(40px) scale(${0.82 + 0.18 * entrada})`,
          opacity: Math.min(1, entrada * 1.6),
        }}
      >
        {pagina.palavras.map((p, i) => {
          const ativa = frame >= p.inicio && frame < p.fim;
          const dita = frame >= p.inicio;
          const pulo = ativa ? spring({ frame: frame - p.inicio, fps, config: { damping: 10, mass: 0.4 } }) : 0;
          const realce = p.destaque && dita;
          return (
            <span
              key={i}
              style={{
                fontFamily: FONTE_TEXTO,
                fontWeight: 900,
                fontSize: 84,
                lineHeight: 1.08,
                textTransform: "uppercase",
                color: realce ? "#0b0d14" : ativa ? cor : "white",
                background: realce ? cor : "transparent",
                padding: realce ? "0 14px" : 0,
                borderRadius: 14,
                WebkitTextStroke: realce ? "0px" : "3px #000",
                paintOrder: "stroke fill",
                textShadow: realce ? "none" : "0 6px 0 rgba(0,0,0,0.85), 0 0 30px rgba(0,0,0,0.6)",
                transform: `scale(${1 + 0.1 * pulo}) translateY(${-6 * pulo}px)`,
                margin: "0 16px",
                display: "inline-block",
                opacity: dita || i === 0 ? 1 : 0.92,
              }}
            >
              {p.texto}
            </span>
          );
        })}
      </div>
    </AbsoluteFill>
  );
};
