import { noise3D } from "@remotion/noise";
import React, { useMemo } from "react";
import type { CorpoCeleste as Tipo } from "../tipos";
import { aleatorio } from "../util";

type Ponto = { lat: number; lon: number; v: number; nuvem: number };

const PALETA: Record<Tipo, { base: [string, string]; terreno: string[]; brilho: string }> = {
  terra: { base: ["#2f8cff", "#0a2a6b"], terreno: ["#3fa34d", "#6cbf4a", "#b8a165", "#e8e2c8"], brilho: "#5ab8ff" },
  lua: { base: ["#d9d9d6", "#6e6e6b"], terreno: ["#9d9d99", "#8a8a86", "#7a7a76", "#b5b5b1"], brilho: "#ffffff" },
  marte: { base: ["#e2733d", "#6e2410"], terreno: ["#b8502a", "#9c3f1f", "#f0b58a", "#ffffff"], brilho: "#ff9a62" },
  sol: { base: ["#fff3b0", "#ff8a00"], terreno: ["#ffd04d", "#ffb000", "#ff9a00", "#fff1a8"], brilho: "#ffb300" },
  jupiter: { base: ["#e8c9a0", "#8a5a36"], terreno: ["#c98d5b", "#f1dcc0", "#a8683e", "#fff2de"], brilho: "#ffd9a8" },
  "buraco-negro": { base: ["#000000", "#000000"], terreno: [], brilho: "#ff8a2a" },
};

/**
 * Corpo celeste desenhado em SVG com textura procedural projetada numa esfera
 * (gira de verdade), sombreamento pela direção da luz e brilho atmosférico.
 */
export const CorpoCeleste: React.FC<{
  tipo: Tipo;
  raio: number;
  cx: number;
  cy: number;
  frame: number;
  semente?: number;
  opacidade?: number;
  velocidade?: number;
}> = ({ tipo, raio, cx, cy, frame, semente = 3, opacidade = 1, velocidade = 1 }) => {
  const id = `${tipo}-${semente}`;
  const pal = PALETA[tipo];

  const pontos = useMemo<Ponto[]>(() => {
    const lista: Ponto[] = [];
    const nLat = 26;
    for (let i = 0; i < nLat; i++) {
      const lat = -Math.PI / 2 + ((i + 0.5) / nLat) * Math.PI;
      const nLon = Math.max(6, Math.round(56 * Math.cos(lat)));
      for (let j = 0; j < nLon; j++) {
        const lon = (j / nLon) * Math.PI * 2;
        const x = Math.cos(lat) * Math.cos(lon);
        const y = Math.cos(lat) * Math.sin(lon);
        const z = Math.sin(lat);
        const v =
          noise3D(`t${semente}`, x * 1.6, y * 1.6, z * 1.6) + 0.5 * noise3D(`d${semente}`, x * 4, y * 4, z * 4);
        const nuvem = noise3D(`n${semente}`, x * 2.5, y * 2.5, z * 3.5);
        lista.push({ lat, lon, v, nuvem });
      }
    }
    return lista;
  }, [semente]);

  const crateras = useMemo(() => {
    const r = aleatorio(semente * 7 + 1);
    return Array.from({ length: 34 }, () => ({
      lat: (r() - 0.5) * Math.PI * 0.9,
      lon: r() * Math.PI * 2,
      tam: 0.03 + r() ** 2 * 0.13,
    }));
  }, [semente]);

  if (tipo === "buraco-negro") return <BuracoNegro raio={raio} cx={cx} cy={cy} frame={frame} />;

  const rot = frame * 0.012 * velocidade;
  const passo = raio / 9;

  const projetar = (lat: number, lon: number) => {
    const l = lon + rot;
    const z = Math.cos(lat) * Math.cos(l); // profundidade (1 = de frente)
    return { x: cx + raio * Math.cos(lat) * Math.sin(l), y: cy - raio * Math.sin(lat), z };
  };

  const faixas = tipo === "jupiter";

  return (
    <g opacity={opacidade}>
      <defs>
        <radialGradient id={`base-${id}`} cx="40%" cy="35%" r="75%">
          <stop offset="0%" stopColor={pal.base[0]} />
          <stop offset="100%" stopColor={pal.base[1]} />
        </radialGradient>
        <radialGradient id={`sombra-${id}`} cx="30%" cy="28%" r="90%">
          <stop offset="0%" stopColor="#000" stopOpacity={0} />
          <stop offset="55%" stopColor="#000" stopOpacity={tipo === "sol" ? 0 : 0.15} />
          <stop offset="85%" stopColor="#000" stopOpacity={tipo === "sol" ? 0.1 : 0.78} />
          <stop offset="100%" stopColor="#000" stopOpacity={tipo === "sol" ? 0.2 : 0.92} />
        </radialGradient>
        <radialGradient id={`halo-${id}`} cx="50%" cy="50%" r="50%">
          <stop offset="60%" stopColor={pal.brilho} stopOpacity={tipo === "sol" ? 0.9 : 0.5} />
          <stop offset="100%" stopColor={pal.brilho} stopOpacity={0} />
        </radialGradient>
        <clipPath id={`clip-${id}`}>
          <circle cx={cx} cy={cy} r={raio} />
        </clipPath>
      </defs>
      {/* halo / atmosfera */}
      <circle cx={cx} cy={cy} r={raio * (tipo === "sol" ? 1.7 : tipo === "lua" ? 1.18 : 1.3)} fill={`url(#halo-${id})`} />
      {tipo === "sol" ? <Coroa raio={raio} cx={cx} cy={cy} frame={frame} /> : null}
      <circle cx={cx} cy={cy} r={raio} fill={`url(#base-${id})`} />
      <g clipPath={`url(#clip-${id})`}>
        {faixas
          ? Array.from({ length: 11 }, (_, k) => {
              const y = cy - raio + ((k + 0.5) / 11) * raio * 2;
              const onda = Math.sin(frame * 0.02 + k) * 6;
              return (
                <rect key={k} x={cx - raio} y={y - raio / 14 + onda} width={raio * 2} height={raio / 7} fill={pal.terreno[k % 4]} opacity={0.55} />
              );
            })
          : pontos.map((p, i) => {
              const { x, y, z } = projetar(p.lat, p.lon);
              if (z <= 0) return null;
              const limiar = tipo === "terra" ? 0.12 : tipo === "lua" ? 0.25 : tipo === "sol" ? -0.4 : 0.0;
              if (p.v < limiar) return null;
              const cor =
                tipo === "terra" && Math.abs(p.lat) > 1.2
                  ? "#f4f8ff"
                  : pal.terreno[Math.min(3, Math.floor((p.v - limiar) * 3.2))];
              const pulsa = tipo === "sol" ? 0.75 + 0.25 * Math.sin(frame * 0.2 + i) : 1;
              return <circle key={i} cx={x} cy={y} r={passo * (0.45 + 0.55 * z)} fill={cor} opacity={0.9 * pulsa} />;
            })}
        {tipo === "lua"
          ? crateras.map((c, i) => {
              const { x, y, z } = projetar(c.lat, c.lon);
              if (z <= 0.05) return null;
              const r = c.tam * raio;
              return (
                <ellipse
                  key={i}
                  cx={x}
                  cy={y}
                  rx={r * z}
                  ry={r}
                  fill="#5f5f5b"
                  opacity={0.55}
                  stroke="#e6e6e2"
                  strokeOpacity={0.35}
                  strokeWidth={r * 0.12}
                />
              );
            })
          : null}
        {tipo === "terra"
          ? pontos.map((p, i) => {
              if (p.nuvem < 0.32) return null;
              const { x, y, z } = projetar(p.lat, p.lon + frame * 0.004);
              if (z <= 0) return null;
              return <circle key={`n${i}`} cx={x} cy={y} r={passo * 0.9 * (0.4 + 0.6 * z)} fill="white" opacity={0.55} />;
            })
          : null}
        <circle cx={cx} cy={cy} r={raio} fill={`url(#sombra-${id})`} />
      </g>
      {tipo === "terra" ? (
        <circle cx={cx} cy={cy} r={raio} fill="none" stroke="#7fd0ff" strokeOpacity={0.55} strokeWidth={raio * 0.035} />
      ) : null}
    </g>
  );
};

const Coroa: React.FC<{ raio: number; cx: number; cy: number; frame: number }> = ({ raio, cx, cy, frame }) => (
  <g opacity={0.6}>
    {Array.from({ length: 24 }, (_, k) => {
      const a = (k / 24) * Math.PI * 2 + frame * 0.004;
      const comp = raio * (1.25 + 0.25 * Math.sin(frame * 0.07 + k * 1.7));
      return (
        <line
          key={k}
          x1={cx + Math.cos(a) * raio}
          y1={cy + Math.sin(a) * raio}
          x2={cx + Math.cos(a) * comp}
          y2={cy + Math.sin(a) * comp}
          stroke="#ffcf5a"
          strokeWidth={raio * 0.05}
          strokeLinecap="round"
          opacity={0.5}
        />
      );
    })}
  </g>
);

const BuracoNegro: React.FC<{ raio: number; cx: number; cy: number; frame: number }> = ({ raio, cx, cy, frame }) => (
  <g>
    <defs>
      <radialGradient id="disco" cx="50%" cy="50%" r="50%">
        <stop offset="35%" stopColor="#fff2c4" />
        <stop offset="60%" stopColor="#ff8a2a" />
        <stop offset="100%" stopColor="#ff3d00" stopOpacity={0} />
      </radialGradient>
    </defs>
    <ellipse cx={cx} cy={cy} rx={raio * 2.6} ry={raio * 0.6} fill="url(#disco)" transform={`rotate(${-12 + Math.sin(frame * 0.02) * 2} ${cx} ${cy})`} />
    <circle cx={cx} cy={cy} r={raio * 1.25} fill="none" stroke="#ffb35a" strokeWidth={raio * 0.12} opacity={0.8} />
    <circle cx={cx} cy={cy} r={raio} fill="#000" />
  </g>
);
