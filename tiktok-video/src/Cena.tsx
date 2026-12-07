import React from "react";
import { AbsoluteFill, interpolate, spring, useCurrentFrame, useVideoConfig } from "remotion";
import { Fundo } from "./efeitos/Fundo";
import type { CenaRender } from "./tipos";
import { FONTE_TEXTO, clamp } from "./util";
import { VisualCena } from "./visuais";

/** Uma cena: fundo animado + "câmera" cinematográfica + visual + selo de capítulo. */
export const Cena: React.FC<{ cena: CenaRender; indice: number; cor: string }> = ({ cena, indice, cor }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const dur = cena.duracao;

  // câmera: aproximação lenta e leve deriva, alternando direção a cada cena
  const lado = indice % 2 === 0 ? 1 : -1;
  const zoom = interpolate(frame, [0, dur], [1.0, 1.09], clamp);
  const derivaX = interpolate(frame, [0, dur], [-14 * lado, 14 * lado], clamp);
  const derivaY = interpolate(frame, [0, dur], [10, -10], clamp);
  const giro = interpolate(frame, [0, dur], [-0.6 * lado, 0.6 * lado], clamp);
  // o primeiro plano tem paralaxe maior que o fundo
  const zoomFundo = interpolate(frame, [0, dur], [1.12, 1.02], clamp);

  const selo = spring({ frame: frame - 4, fps, config: { damping: 14, mass: 0.6 } });

  return (
    <AbsoluteFill style={{ overflow: "hidden" }}>
      <AbsoluteFill style={{ transform: `scale(${zoomFundo}) translateX(${-derivaX * 0.5}px)` }}>
        <Fundo tipo={cena.fundo} semente={indice * 31 + 7} />
      </AbsoluteFill>
      <AbsoluteFill
        style={{ transform: `translate(${derivaX}px, ${derivaY}px) scale(${zoom}) rotate(${giro}deg)` }}
      >
        <VisualCena cena={cena} cor={cor} />
      </AbsoluteFill>
      {cena.capitulo ? (
        <div
          style={{
            position: "absolute",
            top: 118,
            left: 0,
            right: 0,
            display: "flex",
            justifyContent: "center",
            transform: `translateY(${(1 - selo) * -60}px)`,
            opacity: selo,
          }}
        >
          <div
            style={{
              fontFamily: FONTE_TEXTO,
              fontWeight: 800,
              fontSize: 34,
              letterSpacing: 6,
              textTransform: "uppercase",
              color: "#0b0d14",
              background: cor,
              padding: "12px 30px",
              borderRadius: 999,
              boxShadow: `0 0 40px ${cor}88`,
            }}
          >
            {cena.capitulo}
          </div>
        </div>
      ) : null}
    </AbsoluteFill>
  );
};
