import React from "react";
import { AbsoluteFill, interpolate, spring } from "remotion";
import { FONTE_EMOJI, FONTE_TEXTO, FONTE_TITULO, W, clamp, formatarNumero, suave } from "../util";
import type { CorpoCeleste as TipoCorpo } from "../tipos";
import { CorpoCeleste } from "./CorpoCeleste";
import { type PropsVisual, Rotulo, progressoFala } from "./comum";

/** Tipografia cinética: palavras entram uma a uma com escala, desfoque e tremor (gancho). */
export const Titulo: React.FC<PropsVisual & { texto: string; subtitulo?: string; emoji?: string; corpo?: TipoCorpo }> = (p) => {
  const { frame, fps, texto, subtitulo, emoji, cor, corpo } = p;
  const palavras = texto.split(" ");
  const tremor = frame < 18 ? Math.sin(frame * 3.1) * (18 - frame) * 0.9 : 0;
  const e = spring({ frame, fps, config: { damping: 9, mass: 0.7 } });
  return (
    <AbsoluteFill style={{ alignItems: "center", justifyContent: "center", transform: `translateX(${tremor}px)` }}>
      {corpo ? (
        <svg width={W} height={1920} style={{ position: "absolute", transform: `scale(${0.85 + 0.15 * e + frame * 0.0015})` }}>
          <CorpoCeleste tipo={corpo} raio={300} cx={540} cy={620} frame={frame} velocidade={0.6} />
        </svg>
      ) : null}
      <div style={{ position: "absolute", top: corpo ? 760 : 330, display: "flex", flexDirection: "column", alignItems: "center", width: W - 120 }}>
        {emoji ? (
          <div
            style={{
              fontFamily: FONTE_EMOJI,
              fontSize: 230,
              transform: `scale(${e}) rotate(${(1 - e) * -25}deg)`,
              filter: `drop-shadow(0 0 50px ${cor}aa)`,
              marginBottom: 20,
            }}
          >
            {emoji}
          </div>
        ) : null}
        <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "center", gap: "0 28px" }}>
          {palavras.map((w, i) => {
            const s = spring({ frame: frame - 2 - i * 4, fps, config: { damping: 11, mass: 0.6, stiffness: 160 } });
            const blur = interpolate(s, [0, 1], [16, 0], clamp);
            return (
              <span
                key={i}
                style={{
                  fontFamily: FONTE_TITULO,
                  fontSize: 190,
                  lineHeight: 0.92,
                  color: i === palavras.length - 1 ? cor : "white",
                  textShadow: `0 0 60px ${cor}66, 0 10px 0 rgba(0,0,0,0.55)`,
                  transform: `scale(${interpolate(s, [0, 1], [2.2, 1])})`,
                  opacity: s,
                  filter: `blur(${blur}px)`,
                  display: "inline-block",
                }}
              >
                {w}
              </span>
            );
          })}
        </div>
        {subtitulo ? (
          <div
            style={{
              marginTop: 30,
              fontFamily: FONTE_TEXTO,
              fontWeight: 800,
              fontSize: 46,
              color: "rgba(255,255,255,0.85)",
              textAlign: "center",
              opacity: suave(frame, 18, 34),
              transform: `translateY(${suave(frame, 18, 34, 30, 0)}px)`,
            }}
          >
            {subtitulo}
          </div>
        ) : null}
      </div>
    </AbsoluteFill>
  );
};

/** Contador animado com anel de progresso. */
export const Numero: React.FC<
  PropsVisual & { valor: number; casas?: number; prefixo?: string; sufixo?: string; rotulo?: string }
> = (p) => {
  const { frame, fps, valor, casas = 0, prefixo = "", sufixo = "", rotulo, cor } = p;
  const prog = progressoFala(p, 0, 0.55);
  const ease = 1 - Math.pow(1 - prog, 3);
  const atual = valor * ease;
  const raio = 330;
  const circ = 2 * Math.PI * raio;
  const fim = prog >= 1 ? spring({ frame: frame - (p.falaInicio + (p.falaFim - p.falaInicio) * 0.55), fps, config: { damping: 8 } }) : 0;
  const texto = `${prefixo}${formatarNumero(atual, casas)}`;
  return (
    <AbsoluteFill>
      <Rotulo texto={rotulo} frame={frame} fps={fps} cor={cor} />
      <svg width={W} height={1920} style={{ position: "absolute" }}>
        <circle cx={540} cy={760} r={raio} fill="none" stroke="rgba(255,255,255,0.1)" strokeWidth={26} />
        <circle
          cx={540}
          cy={760}
          r={raio}
          fill="none"
          stroke={cor}
          strokeWidth={26}
          strokeLinecap="round"
          strokeDasharray={`${circ * ease} ${circ}`}
          transform="rotate(-90 540 760)"
          style={{ filter: `drop-shadow(0 0 22px ${cor})` }}
        />
        {Array.from({ length: 60 }, (_, k) => {
          const a = (k / 60) * Math.PI * 2;
          return (
            <line
              key={k}
              x1={540 + Math.cos(a) * (raio + 40)}
              y1={760 + Math.sin(a) * (raio + 40)}
              x2={540 + Math.cos(a) * (raio + (k % 5 === 0 ? 66 : 52))}
              y2={760 + Math.sin(a) * (raio + (k % 5 === 0 ? 66 : 52))}
              stroke="white"
              strokeOpacity={k / 60 <= ease ? 0.8 : 0.2}
              strokeWidth={4}
            />
          );
        })}
      </svg>
      <div
        style={{
          position: "absolute",
          top: 760 - 110,
          left: 0,
          right: 0,
          textAlign: "center",
          fontFamily: FONTE_TITULO,
          fontSize: texto.length > 9 ? 120 : texto.length > 6 ? 150 : 210,
          color: "white",
          lineHeight: 1,
          transform: `scale(${1 + 0.12 * fim})`,
          textShadow: `0 0 50px ${cor}88`,
        }}
      >
        {texto}
        <div style={{ fontSize: 80, color: cor, marginTop: -6 }}>{sufixo}</div>
      </div>
    </AbsoluteFill>
  );
};

export const Emoji: React.FC<PropsVisual & { emoji: string; rotulo?: string }> = (p) => {
  const { frame, fps, emoji, rotulo, cor } = p;
  const s = spring({ frame: frame - 3, fps, config: { damping: 8, mass: 0.8 } });
  const flutua = Math.sin(frame / 14) * 16;
  return (
    <AbsoluteFill>
      <Rotulo texto={rotulo} frame={frame} fps={fps} cor={cor} />
      <svg width={W} height={1920} style={{ position: "absolute" }}>
        {[0, 1, 2].map((k) => {
          const t = ((frame + k * 25) % 75) / 75;
          return <circle key={k} cx={540} cy={760} r={200 + t * 330} fill="none" stroke={cor} strokeWidth={6} opacity={(1 - t) * 0.6} />;
        })}
      </svg>
      <div
        style={{
          position: "absolute",
          top: 760 - 180 + flutua,
          left: 0,
          right: 0,
          textAlign: "center",
          fontFamily: FONTE_EMOJI,
          fontSize: 330,
          lineHeight: 1.1,
          transform: `scale(${s})`,
          filter: `drop-shadow(0 20px 40px rgba(0,0,0,0.6))`,
        }}
      >
        {emoji}
      </div>
    </AbsoluteFill>
  );
};

/** Lista com ícones que surgem ao longo da fala. */
export const Lista: React.FC<PropsVisual & { titulo?: string; itens: { emoji: string; texto: string }[] }> = (p) => {
  const { frame, fps, itens, titulo, cor } = p;
  const n = itens.length;
  const topo = 480;
  const alt = Math.min(190, 640 / n);
  return (
    <AbsoluteFill>
      <Rotulo texto={titulo} frame={frame} fps={fps} cor={cor} />
      {itens.map((it, i) => {
        const quando = p.falaInicio + ((p.falaFim - p.falaInicio) * i) / (n + 0.3);
        const s = spring({ frame: frame - quando, fps, config: { damping: 13, mass: 0.6 } });
        return (
          <div
            key={i}
            style={{
              position: "absolute",
              top: topo + i * alt,
              left: 110,
              right: 110,
              height: alt - 26,
              display: "flex",
              alignItems: "center",
              gap: 34,
              padding: "0 36px",
              borderRadius: 34,
              background: "rgba(10,14,30,0.55)",
              border: `3px solid ${cor}66`,
              boxShadow: `0 0 40px ${cor}22`,
              transform: `translateX(${(1 - s) * (i % 2 ? 700 : -700)}px) rotate(${(1 - s) * 6}deg)`,
              opacity: s,
            }}
          >
            <div style={{ fontFamily: FONTE_EMOJI, fontSize: Math.min(110, alt * 0.62) }}>{it.emoji}</div>
            <div style={{ fontFamily: FONTE_TEXTO, fontWeight: 800, fontSize: Math.min(54, alt * 0.32), color: "white", lineHeight: 1.1 }}>
              {it.texto}
            </div>
          </div>
        );
      })}
    </AbsoluteFill>
  );
};

/** Gráfico de barras horizontais. */
export const Barras: React.FC<
  PropsVisual & { titulo?: string; sufixo?: string; itens: { rotulo: string; valor: number; emoji?: string; cor?: string }[] }
> = (p) => {
  const { frame, fps, itens, titulo, sufixo = "", cor } = p;
  const max = Math.max(...itens.map((i) => i.valor));
  const largura = 640;
  return (
    <AbsoluteFill>
      <Rotulo texto={titulo} frame={frame} fps={fps} cor={cor} />
      {itens.map((it, i) => {
        const quando = p.falaInicio + ((p.falaFim - p.falaInicio) * i) / (itens.length + 0.5);
        const s = spring({ frame: frame - quando, fps, config: { damping: 18, mass: 1.2 } });
        const w = (it.valor / max) * largura * s;
        const corBarra = it.cor ?? (i === 0 ? cor : "#4de8ff");
        return (
          <div key={i} style={{ position: "absolute", top: 520 + i * 230, left: 110, right: 110, opacity: Math.min(1, s * 2) }}>
            <div style={{ fontFamily: FONTE_TEXTO, fontWeight: 800, fontSize: 50, color: "white", marginBottom: 14, display: "flex", gap: 18 }}>
              {it.emoji ? <span style={{ fontFamily: FONTE_EMOJI }}>{it.emoji}</span> : null}
              {it.rotulo}
            </div>
            <div style={{ display: "flex", alignItems: "center", gap: 24 }}>
              <div
                style={{
                  width: Math.max(8, w),
                  height: 92,
                  borderRadius: 20,
                  background: `linear-gradient(90deg, ${corBarra}99, ${corBarra})`,
                  boxShadow: `0 0 36px ${corBarra}88`,
                }}
              />
              <div style={{ fontFamily: FONTE_TITULO, fontSize: 96, color: corBarra }}>
                {formatarNumero(it.valor * s)}
                {sufixo}
              </div>
            </div>
          </div>
        );
      })}
    </AbsoluteFill>
  );
};

export const LinhaDoTempo: React.FC<PropsVisual & { itens: { rotulo: string; texto: string }[] }> = (p) => {
  const { frame, fps, itens, cor } = p;
  const n = itens.length;
  const topo = 420;
  const passo = Math.min(230, 680 / Math.max(1, n - 1));
  const prog = progressoFala(p, 0, 0.9);
  return (
    <AbsoluteFill>
      <div
        style={{
          position: "absolute",
          left: 200,
          top: topo,
          width: 8,
          height: passo * (n - 1) * prog,
          background: cor,
          boxShadow: `0 0 24px ${cor}`,
          borderRadius: 4,
        }}
      />
      {itens.map((it, i) => {
        const quando = p.falaInicio + ((p.falaFim - p.falaInicio) * 0.9 * i) / Math.max(1, n - 1);
        const s = spring({ frame: frame - quando, fps, config: { damping: 12 } });
        return (
          <div key={i} style={{ position: "absolute", top: topo + i * passo - 40, left: 160, right: 90, display: "flex", alignItems: "center", gap: 40, opacity: s }}>
            <div style={{ width: 88, height: 88, borderRadius: 99, background: cor, transform: `scale(${s})`, boxShadow: `0 0 30px ${cor}` }} />
            <div style={{ transform: `translateX(${(1 - s) * 80}px)` }}>
              <div style={{ fontFamily: FONTE_TITULO, fontSize: 84, color: cor, lineHeight: 1 }}>{it.rotulo}</div>
              <div style={{ fontFamily: FONTE_TEXTO, fontWeight: 700, fontSize: 42, color: "white" }}>{it.texto}</div>
            </div>
          </div>
        );
      })}
    </AbsoluteFill>
  );
};
