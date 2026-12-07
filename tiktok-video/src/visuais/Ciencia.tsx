import React, { useMemo } from "react";
import { AbsoluteFill, interpolate, spring } from "remotion";
import type { CorpoCeleste as TipoCorpo } from "../tipos";
import { FONTE_TEXTO, FONTE_TITULO, H, W, aleatorio, clamp, formatarNumero } from "../util";
import { CorpoCeleste } from "./CorpoCeleste";
import { type PropsVisual, Rotulo, progressoFala } from "./comum";

const CY = 790;

/** Explosão de partículas a partir de um ponto (usada quando algo "some" ou "racha"). */
const Particulas: React.FC<{ cx: number; cy: number; t: number; cor: string; semente: number; qtd?: number; raio: number }> = ({
  cx,
  cy,
  t,
  cor,
  semente,
  qtd = 90,
  raio,
}) => {
  const ps = useMemo(() => {
    const r = aleatorio(semente);
    return Array.from({ length: qtd }, () => ({ a: r() * Math.PI * 2, v: 0.4 + r() * 1.2, tam: 3 + r() * 12, d: r() * raio }));
  }, [semente, qtd, raio]);
  if (t <= 0) return null;
  return (
    <g>
      {ps.map((p, i) => {
        const dist = p.d + t * p.v * 520;
        return (
          <circle
            key={i}
            cx={cx + Math.cos(p.a) * dist}
            cy={cy + Math.sin(p.a) * dist}
            r={p.tam * (1 - t * 0.7)}
            fill={i % 3 ? cor : "#ffffff"}
            opacity={Math.max(0, 1 - t)}
          />
        );
      })}
    </g>
  );
};

export const Corpo: React.FC<
  PropsVisual & { corpo: TipoCorpo; efeito?: "girar" | "sumir" | "aproximar" | "pulsar" | "rachar"; rotulo?: string }
> = (p) => {
  const { frame, fps, corpo, efeito = "girar", rotulo, cor } = p;
  const entrada = spring({ frame, fps, config: { damping: 20, mass: 1.4 } });
  let raio = 330 * (0.75 + 0.25 * entrada);
  let opacidade = 1;
  let tremor = 0;
  let explosao = 0;
  if (efeito === "aproximar") raio *= interpolate(frame, [0, p.dur], [0.75, 1.35], clamp);
  if (efeito === "pulsar") raio *= 1 + 0.04 * Math.sin(frame / 5);
  if (efeito === "sumir" || efeito === "rachar") {
    const t = progressoFala(p, 0.35, 0.6);
    tremor = t > 0 && t < 1 ? Math.sin(frame * 2.3) * 14 * t : 0;
    opacidade = 1 - t;
    raio *= 1 - 0.35 * t;
    explosao = progressoFala(p, 0.55, 1);
  }
  const corParticula = corpo === "lua" ? "#d8d8d4" : corpo === "sol" ? "#ffc94d" : cor;
  return (
    <AbsoluteFill>
      <Rotulo texto={rotulo} frame={frame} fps={fps} cor={cor} />
      <svg width={W} height={H} style={{ position: "absolute" }}>
        <g transform={`translate(${tremor} 0)`}>
          <CorpoCeleste tipo={corpo} raio={raio} cx={540} cy={CY} frame={frame} opacidade={opacidade} />
          {efeito === "rachar" && opacidade < 1 && opacidade > 0
            ? Array.from({ length: 7 }, (_, k) => {
                const a = (k / 7) * Math.PI * 2 + 0.3;
                return (
                  <line
                    key={k}
                    x1={540}
                    y1={CY}
                    x2={540 + Math.cos(a) * raio}
                    y2={CY + Math.sin(a) * raio}
                    stroke="#ffdd88"
                    strokeWidth={6}
                    opacity={1 - opacidade}
                  />
                );
              })
            : null}
        </g>
        {efeito === "sumir" || efeito === "rachar" ? (
          <Particulas cx={540} cy={CY} t={explosao} cor={corParticula} semente={11} raio={raio} />
        ) : null}
      </svg>
    </AbsoluteFill>
  );
};

export const Orbita: React.FC<
  PropsVisual & { centro?: TipoCorpo; satelite?: TipoCorpo; rotulo?: string; sumir?: boolean }
> = (p) => {
  const { frame, fps, centro = "terra", satelite = "lua", rotulo, sumir, cor } = p;
  const rx = 400;
  const ry = 150;
  const ang = frame * 0.035 + 0.6;
  const sx = 540 + Math.cos(ang) * rx;
  const sy = CY + Math.sin(ang) * ry;
  const atras = Math.sin(ang) < 0;
  const t = sumir ? progressoFala(p, 0.45, 0.7) : 0;
  const traco = spring({ frame, fps, config: { damping: 30 } });
  const sat = (
    <CorpoCeleste tipo={satelite} raio={70 * (1 - 0.5 * t)} cx={sx} cy={sy} frame={frame} semente={5} opacidade={1 - t} velocidade={0.5} />
  );
  return (
    <AbsoluteFill>
      <Rotulo texto={rotulo} frame={frame} fps={fps} cor={cor} />
      <svg width={W} height={H} style={{ position: "absolute" }}>
        <ellipse
          cx={540}
          cy={CY}
          rx={rx}
          ry={ry}
          fill="none"
          stroke={cor}
          strokeOpacity={0.55 * traco * (1 - t * 0.6)}
          strokeWidth={4}
          strokeDasharray="14 18"
          strokeDashoffset={-frame * 2}
          transform={`rotate(-8 540 ${CY})`}
        />
        <g transform={`rotate(-8 540 ${CY})`}>{atras ? sat : null}</g>
        <CorpoCeleste tipo={centro} raio={210} cx={540} cy={CY} frame={frame} />
        <g transform={`rotate(-8 540 ${CY})`}>
          {!atras ? sat : null}
          {sumir ? <Particulas cx={sx} cy={sy} t={progressoFala(p, 0.65, 1)} cor="#dcdcd8" semente={4} raio={40} qtd={60} /> : null}
        </g>
      </svg>
    </AbsoluteFill>
  );
};

/** Mar com ondas em camadas; o nível pode subir ou descer (marés). */
export const Ondas: React.FC<PropsVisual & { nivel?: "alto" | "baixo" | "caindo" | "subindo"; rotulo?: string }> = (p) => {
  const { frame, fps, nivel = "caindo", rotulo, cor } = p;
  const prog = progressoFala(p, 0.1, 0.8);
  const alto = 760;
  const baixo = 1060;
  const base =
    nivel === "alto" ? alto + Math.sin(frame / 25) * 30 : nivel === "baixo" ? baixo + Math.sin(frame / 25) * 20 : nivel === "caindo" ? alto + (baixo - alto) * prog : baixo + (alto - baixo) * prog;
  const camadas = [
    { amp: 34, comp: 420, vel: 0.06, cor: "#0a6fb8", alfa: 0.9, dy: 0 },
    { amp: 26, comp: 300, vel: -0.09, cor: "#1597e5", alfa: 0.75, dy: 30 },
    { amp: 20, comp: 220, vel: 0.12, cor: "#56c7ff", alfa: 0.55, dy: 60 },
  ];
  return (
    <AbsoluteFill>
      <Rotulo texto={rotulo} frame={frame} fps={fps} cor={cor} />
      <svg width={W} height={H} style={{ position: "absolute" }}>
        {/* praia */}
        <path d={`M 0 ${1180} Q 540 ${1080} ${W} ${1180} L ${W} ${H} L 0 ${H} Z`} fill="#c9a66b" />
        {/* marca da maré alta */}
        <line x1={60} x2={W - 60} y1={alto} y2={alto} stroke="white" strokeOpacity={0.5} strokeWidth={4} strokeDasharray="18 14" />
        <text x={70} y={alto - 22} fill="white" opacity={0.8} fontFamily="Montserrat" fontWeight={800} fontSize={38}>
          MARÉ ALTA HOJE
        </text>
        {camadas.map((c, k) => {
          const pts: string[] = [];
          for (let x = 0; x <= W; x += 20) {
            const y = base + c.dy + Math.sin((x / c.comp) * Math.PI * 2 + frame * c.vel) * c.amp + Math.sin(x / 90 + frame * 0.05) * 6;
            pts.push(`${x},${y}`);
          }
          return <path key={k} d={`M 0 ${H} L ${pts.join(" L ")} L ${W} ${H} Z`} fill={c.cor} opacity={c.alfa} />;
        })}
        {/* espuma */}
        {Array.from({ length: 14 }, (_, k) => {
          const x = ((k * 83 + frame * 3) % (W + 100)) - 50;
          const y = base + Math.sin((x / 420) * Math.PI * 2 + frame * 0.06) * 34;
          return <circle key={k} cx={x} cy={y} r={8 + (k % 3) * 4} fill="white" opacity={0.6} />;
        })}
      </svg>
    </AbsoluteFill>
  );
};

/** Terra com eixo inclinado; pode oscilar (perda de estabilidade). */
export const Eixo: React.FC<PropsVisual & { angulo: number; oscilar?: number; rotulo?: string }> = (p) => {
  const { frame, fps, angulo, oscilar = 0, rotulo, cor } = p;
  const forca = oscilar ? progressoFala(p, 0.15, 0.7) : 0;
  const atual = angulo + Math.sin(frame / 9) * oscilar * forca + Math.sin(frame / 4.3) * oscilar * 0.35 * forca;
  const r = 260;
  const rad = (atual * Math.PI) / 180;
  const ex = Math.sin(rad) * (r + 110);
  const ey = Math.cos(rad) * (r + 110);
  const s = spring({ frame: frame - 6, fps, config: { damping: 14 } });
  const arco = 200;
  return (
    <AbsoluteFill>
      <Rotulo texto={rotulo} frame={frame} fps={fps} cor={cor} />
      <svg width={W} height={H} style={{ position: "absolute" }}>
        <line x1={540} y1={CY - r - 200} x2={540} y2={CY + r + 200} stroke="white" strokeOpacity={0.35} strokeWidth={4} strokeDasharray="12 14" />
        <g transform={`rotate(${atual} 540 ${CY})`}>
          <CorpoCeleste tipo="terra" raio={r} cx={540} cy={CY} frame={frame} velocidade={2.5} />
        </g>
        <line
          x1={540 - ex * s}
          y1={CY + ey * s}
          x2={540 + ex * s}
          y2={CY - ey * s}
          stroke={cor}
          strokeWidth={10}
          strokeLinecap="round"
          style={{ filter: `drop-shadow(0 0 14px ${cor})` }}
        />
        <path
          d={`M 540 ${CY - arco} A ${arco} ${arco} 0 0 ${atual >= 0 ? 1 : 0} ${540 + Math.sin(rad) * arco} ${CY - Math.cos(rad) * arco}`}
          fill="none"
          stroke="white"
          strokeWidth={6}
          opacity={s}
        />
      </svg>
      <div
        style={{
          position: "absolute",
          top: CY - 70,
          left: 30,
          width: 240,
          textAlign: "center",
          fontFamily: FONTE_TITULO,
          fontSize: 110,
          color: oscilar && forca > 0.2 ? "#ff5a5a" : cor,
          opacity: s,
          textShadow: "0 6px 0 rgba(0,0,0,0.5)",
        }}
      >
        {formatarNumero(Math.abs(atual), 1)}°
      </div>
    </AbsoluteFill>
  );
};

/** Paisagem noturna com a Lua; no modo "apagando" a Lua some e a noite escurece. */
export const Noite: React.FC<PropsVisual & { modo?: "claro" | "escuro" | "apagando"; rotulo?: string }> = (p) => {
  const { frame, fps, modo = "apagando", rotulo, cor } = p;
  const t = modo === "escuro" ? 1 : modo === "claro" ? 0 : progressoFala(p, 0.2, 0.75);
  const luar = 1 - t;
  const montanhas = (y: number, amp: number, seed: number) => {
    const r = aleatorio(seed);
    const pts: string[] = [];
    for (let x = 0; x <= W; x += 60) pts.push(`${x},${y - r() * amp}`);
    return `M 0 ${H} L ${pts.join(" L ")} L ${W} ${H} Z`;
  };
  return (
    <AbsoluteFill>
      <AbsoluteFill style={{ background: `radial-gradient(circle at 70% 28%, rgba(190,210,255,${0.45 * luar}) 0%, transparent 55%)` }} />
      <Rotulo texto={rotulo} frame={frame} fps={fps} cor={cor} />
      <svg width={W} height={H} style={{ position: "absolute" }}>
        <CorpoCeleste tipo="lua" raio={120} cx={760} cy={560} frame={frame} opacidade={luar} velocidade={0.2} />
        <path d={montanhas(1150, 260, 3)} fill={`rgb(${20 + 40 * luar},${28 + 50 * luar},${60 + 60 * luar})`} />
        <path d={montanhas(1300, 200, 9)} fill={`rgb(${10 + 25 * luar},${14 + 30 * luar},${30 + 40 * luar})`} />
        {/* árvores */}
        {Array.from({ length: 16 }, (_, k) => {
          const x = 30 + k * 68;
          const h = 90 + ((k * 37) % 70);
          return <path key={k} d={`M ${x} 1400 L ${x + 28} ${1400 - h} L ${x + 56} 1400 Z`} fill={`rgb(${5 + 15 * luar},${10 + 25 * luar},${15 + 25 * luar})`} />;
        })}
        <rect x={0} y={1395} width={W} height={H - 1395} fill="#04060c" />
      </svg>
      <AbsoluteFill style={{ background: `rgba(0,0,5,${0.45 * t})` }} />
    </AbsoluteFill>
  );
};

/** Eclipse solar: a Lua cobre o Sol; com "sumir", não há mais nada para cobrir. */
export const Eclipse: React.FC<PropsVisual & { sumir?: boolean; rotulo?: string }> = (p) => {
  const { frame, fps, sumir, rotulo, cor } = p;
  const passagem = progressoFala(p, 0.0, 0.55);
  const mx = interpolate(passagem, [0, 1], [-200, 540]);
  const cobertura = 1 - Math.min(1, Math.abs(mx - 540) / 440);
  const some = sumir ? progressoFala(p, 0.6, 0.85) : 0;
  return (
    <AbsoluteFill>
      <AbsoluteFill style={{ background: `rgba(0,0,0,${0.55 * cobertura * (1 - some)})` }} />
      <Rotulo texto={rotulo} frame={frame} fps={fps} cor={cor} />
      <svg width={W} height={H} style={{ position: "absolute" }}>
        <CorpoCeleste tipo="sol" raio={250} cx={540} cy={CY} frame={frame} />
        <circle cx={mx} cy={CY} r={262} fill="#05060a" opacity={1 - some} />
        {cobertura > 0.9 && some < 1 ? (
          <circle cx={540} cy={CY} r={268} fill="none" stroke="white" strokeWidth={6} opacity={(cobertura - 0.9) * 10 * (1 - some)} style={{ filter: "blur(4px)" }} />
        ) : null}
        <Particulas cx={mx} cy={CY} t={sumir ? progressoFala(p, 0.7, 1) : 0} cor="#9aa0b5" semente={21} raio={200} qtd={120} />
      </svg>
    </AbsoluteFill>
  );
};

/** Relógio que mostra a duração do dia mudando. */
export const Relogio: React.FC<PropsVisual & { de: number; para: number; casas?: number; unidade?: string; rotulo?: string }> = (p) => {
  const { frame, fps, de, para, casas = 0, unidade = "h", rotulo, cor } = p;
  const prog = progressoFala(p, 0.1, 0.75);
  const ease = prog < 0.5 ? 4 * prog ** 3 : 1 - Math.pow(-2 * prog + 2, 3) / 2;
  const valor = de + (para - de) * ease;
  const r = 300;
  const giro = frame * 14;
  const s = spring({ frame, fps, config: { damping: 14 } });
  return (
    <AbsoluteFill>
      <Rotulo texto={rotulo} frame={frame} fps={fps} cor={cor} />
      <svg width={W} height={H} style={{ position: "absolute" }}>
        <g transform={`translate(540 ${CY}) scale(${s})`}>
          <circle r={r} fill="rgba(8,12,26,0.8)" stroke="white" strokeWidth={10} />
          <circle r={r} fill="none" stroke={cor} strokeWidth={14} strokeDasharray={`${(valor / 24) * 2 * Math.PI * r} 9999`} transform="rotate(-90)" opacity={0.85} />
          {Array.from({ length: 12 }, (_, k) => {
            const a = (k / 12) * Math.PI * 2;
            return <line key={k} x1={Math.sin(a) * (r - 20)} y1={-Math.cos(a) * (r - 20)} x2={Math.sin(a) * (r - 55)} y2={-Math.cos(a) * (r - 55)} stroke="white" strokeWidth={8} strokeLinecap="round" />;
          })}
          <line x1={0} y1={0} x2={0} y2={-r + 80} stroke="white" strokeWidth={12} strokeLinecap="round" transform={`rotate(${giro})`} />
          <line x1={0} y1={0} x2={0} y2={-r + 140} stroke={cor} strokeWidth={16} strokeLinecap="round" transform={`rotate(${giro / 12})`} />
          <circle r={18} fill={cor} />
        </g>
      </svg>
      <div
        style={{
          position: "absolute",
          top: CY - 70,
          left: 0,
          right: 0,
          textAlign: "center",
          fontFamily: FONTE_TEXTO,
          fontWeight: 900,
          fontSize: 120,
          color: "white",
          textShadow: "0 6px 20px rgba(0,0,0,0.9)",
          opacity: s,
        }}
      >
        {formatarNumero(valor, casas)}
        {unidade}
      </div>
    </AbsoluteFill>
  );
};
