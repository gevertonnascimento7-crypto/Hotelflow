import React from "react";
import { AbsoluteFill, useCurrentFrame } from "remotion";

/** Camadas de acabamento cinematográfico: vazamento de luz, granulação de filme e vinheta. */
export const Acabamento: React.FC = () => {
  const frame = useCurrentFrame();
  const t = frame / 30;
  const lx = 50 + 40 * Math.sin(t * 0.21);
  const ly = 30 + 25 * Math.cos(t * 0.17);
  return (
    <AbsoluteFill style={{ pointerEvents: "none" }}>
      {/* vazamento de luz quente */}
      <AbsoluteFill
        style={{
          background: `radial-gradient(circle at ${lx}% ${ly}%, rgba(255,170,90,0.16) 0%, transparent 38%)`,
          mixBlendMode: "screen",
        }}
      />
      {/* granulação de filme (semente muda a cada frame) */}
      <svg width={540} height={960} style={{ position: "absolute", transform: "scale(2)", transformOrigin: "0 0", opacity: 0.07, mixBlendMode: "overlay" }}>
        <filter id="grao">
          <feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves={2} seed={frame % 97} />
          <feColorMatrix type="saturate" values="0" />
        </filter>
        <rect width="100%" height="100%" filter="url(#grao)" />
      </svg>
      {/* vinheta */}
      <AbsoluteFill style={{ background: "radial-gradient(ellipse at center, transparent 55%, rgba(0,0,0,0.65) 100%)" }} />
      {/* faixas sutis em cima e embaixo para dar profundidade */}
      <AbsoluteFill style={{ background: "linear-gradient(180deg, rgba(0,0,0,0.45) 0%, transparent 14%, transparent 80%, rgba(0,0,0,0.55) 100%)" }} />
    </AbsoluteFill>
  );
};
