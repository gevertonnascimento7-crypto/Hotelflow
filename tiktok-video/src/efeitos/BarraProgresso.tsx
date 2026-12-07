import React from "react";
import { useCurrentFrame, useVideoConfig } from "remotion";

/** Barra fina de progresso no topo: aumenta a retenção (o espectador vê quanto falta). */
export const BarraProgresso: React.FC<{ cor: string }> = ({ cor }) => {
  const frame = useCurrentFrame();
  const { durationInFrames } = useVideoConfig();
  return (
    <div style={{ position: "absolute", top: 0, left: 0, right: 0, height: 10, background: "rgba(255,255,255,0.12)" }}>
      <div style={{ width: `${(frame / (durationInFrames - 1)) * 100}%`, height: "100%", background: cor, boxShadow: `0 0 18px ${cor}` }} />
    </div>
  );
};
