import React, { useMemo } from "react";
import { AbsoluteFill, useCurrentFrame } from "remotion";
import type { Fundo as TipoFundo } from "../tipos";
import { H, W, aleatorio } from "../util";

const GRADIENTES: Record<TipoFundo, string> = {
  espaco: "radial-gradient(ellipse at 30% 20%, #1b2a5e 0%, #0a0f2a 40%, #02030a 100%)",
  noite: "linear-gradient(180deg, #050816 0%, #0b1433 55%, #141b3a 100%)",
  oceano: "linear-gradient(180deg, #021526 0%, #03345a 50%, #04609a 100%)",
  alerta: "radial-gradient(ellipse at 50% 40%, #4a0b12 0%, #1d0408 55%, #070103 100%)",
  aurora: "linear-gradient(180deg, #020611 0%, #06243a 50%, #0b3b3a 100%)",
  laboratorio: "radial-gradient(ellipse at 50% 30%, #13263d 0%, #08111d 60%, #03060b 100%)",
  fogo: "radial-gradient(ellipse at 50% 80%, #6b1d05 0%, #2a0b03 50%, #080201 100%)",
};

const NEBULOSAS: Record<TipoFundo, [string, string]> = {
  espaco: ["#5b3cc466", "#1e90ff44"],
  noite: ["#3a4bd044", "#7b5cff22"],
  oceano: ["#00e5ff33", "#0077ff33"],
  alerta: ["#ff2a4466", "#ff7a0033"],
  aurora: ["#00ffa244", "#7b5cff44"],
  laboratorio: ["#00c8ff33", "#4dffb022"],
  fogo: ["#ff6a0055", "#ffcc0033"],
};

const COM_ESTRELAS: TipoFundo[] = ["espaco", "noite", "aurora", "alerta", "laboratorio"];

export const Fundo: React.FC<{ tipo: TipoFundo; semente: number }> = ({ tipo, semente }) => {
  const frame = useCurrentFrame();
  const estrelas = useMemo(() => {
    const r = aleatorio(semente);
    return Array.from({ length: 260 }, () => ({
      x: r() * W,
      y: r() * H,
      raio: r() < 0.92 ? 0.6 + r() * 1.6 : 2.2 + r() * 1.8,
      fase: r() * Math.PI * 2,
      vel: 0.04 + r() * 0.12,
      prof: 0.2 + r() * 0.8,
    }));
  }, [semente]);
  const poeira = useMemo(() => {
    const r = aleatorio(semente + 999);
    return Array.from({ length: 26 }, () => ({
      x: r() * W,
      y: r() * H,
      raio: 4 + r() * 14,
      vy: 0.3 + r() * 0.9,
      vx: (r() - 0.5) * 0.6,
      alfa: 0.08 + r() * 0.2,
    }));
  }, [semente]);

  const [n1, n2] = NEBULOSAS[tipo];
  const ang = frame * 0.15;

  return (
    <AbsoluteFill style={{ background: GRADIENTES[tipo] }}>
      {/* nebulosas que se movem lentamente */}
      <AbsoluteFill
        style={{
          background: `radial-gradient(circle at ${30 + 10 * Math.sin(ang / 20)}% ${35 + 8 * Math.cos(ang / 25)}%, ${n1} 0%, transparent 45%),
                       radial-gradient(circle at ${70 + 8 * Math.cos(ang / 18)}% ${70 + 6 * Math.sin(ang / 22)}%, ${n2} 0%, transparent 50%)`,
        }}
      />
      {tipo === "aurora" ? <Aurora frame={frame} /> : null}
      {COM_ESTRELAS.includes(tipo) ? (
        <svg width={W} height={H} style={{ position: "absolute" }}>
          {estrelas.map((e, i) => {
            const brilho = 0.45 + 0.55 * Math.abs(Math.sin(e.fase + frame * e.vel));
            const x = (e.x - frame * 0.35 * e.prof + W * 4) % W;
            return <circle key={i} cx={x} cy={e.y} r={e.raio} fill="white" opacity={brilho * (0.4 + 0.6 * e.prof)} />;
          })}
        </svg>
      ) : null}
      {/* partículas de poeira / bolhas em primeiro plano (profundidade) */}
      <svg width={W} height={H} style={{ position: "absolute" }}>
        {poeira.map((p, i) => {
          const sobe = tipo === "oceano" || tipo === "fogo";
          const y = sobe ? (p.y - frame * p.vy * 2 + H * 10) % H : (p.y + frame * p.vy * 0.4) % H;
          const x = (p.x + frame * p.vx + W * 10) % W;
          const cor = tipo === "fogo" ? "#ffb347" : tipo === "oceano" ? "#bdf3ff" : "#ffffff";
          return <circle key={i} cx={x} cy={y} r={p.raio} fill={cor} opacity={p.alfa} style={{ filter: "blur(3px)" }} />;
        })}
      </svg>
    </AbsoluteFill>
  );
};

const Aurora: React.FC<{ frame: number }> = ({ frame }) => (
  <svg width={W} height={H} style={{ position: "absolute", filter: "blur(30px)", opacity: 0.7 }}>
    {[0, 1, 2].map((k) => {
      const pts = Array.from({ length: 12 }, (_, i) => {
        const x = (i / 11) * W;
        const y = 380 + k * 160 + Math.sin(i * 0.8 + frame * 0.03 + k) * 90;
        return `${x},${y}`;
      }).join(" L ");
      return <path key={k} d={`M ${pts}`} stroke={["#00ffa2", "#5cf2ff", "#a26bff"][k]} strokeWidth={70 - k * 15} fill="none" opacity={0.5} />;
    })}
  </svg>
);
