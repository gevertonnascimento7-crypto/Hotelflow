import type { TransitionPresentation, TransitionPresentationComponentProps } from "@remotion/transitions";
import { clockWipe } from "@remotion/transitions/clock-wipe";
import { fade } from "@remotion/transitions/fade";
import { flip } from "@remotion/transitions/flip";
import { slide } from "@remotion/transitions/slide";
import { wipe } from "@remotion/transitions/wipe";
import React from "react";
import { AbsoluteFill, Easing, interpolate } from "remotion";
import type { Transicao } from "./tipos";
import { H, W } from "./util";

type Vazio = Record<string, never>;

const ease = Easing.bezier(0.65, 0, 0.35, 1);

/** Zoom de impacto: a cena que sai acelera para dentro, a que entra chega com desfoque. */
const ZoomPunch: React.FC<TransitionPresentationComponentProps<Vazio>> = ({
  children,
  presentationDirection,
  presentationProgress,
}) => {
  const p = ease(presentationProgress);
  const entrando = presentationDirection === "entering";
  const escala = entrando ? interpolate(p, [0, 1], [0.6, 1]) : interpolate(p, [0, 1], [1, 2.6]);
  const opacidade = entrando ? interpolate(p, [0, 0.45, 1], [0, 1, 1]) : interpolate(p, [0, 0.55, 1], [1, 0, 0]);
  const blur = entrando ? interpolate(p, [0, 1], [18, 0]) : interpolate(p, [0, 1], [0, 18]);
  return (
    <AbsoluteFill style={{ transform: `scale(${escala})`, opacity: opacidade, filter: `blur(${blur}px)` }}>
      {children}
    </AbsoluteFill>
  );
};

/** Corte com clarão branco (bom para revelações). */
const Flash: React.FC<TransitionPresentationComponentProps<Vazio>> = ({
  children,
  presentationDirection,
  presentationProgress,
}) => {
  const entrando = presentationDirection === "entering";
  const visivel = entrando ? presentationProgress >= 0.5 : presentationProgress < 0.5;
  const clarao = interpolate(presentationProgress, [0, 0.5, 1], [0, 1, 0]);
  const escala = entrando ? interpolate(presentationProgress, [0.5, 1], [1.15, 1], { extrapolateLeft: "clamp" }) : 1;
  return (
    <AbsoluteFill>
      <AbsoluteFill style={{ opacity: visivel ? 1 : 0, transform: `scale(${escala})` }}>{children}</AbsoluteFill>
      {entrando && <AbsoluteFill style={{ backgroundColor: "white", opacity: clarao, mixBlendMode: "screen" }} />}
    </AbsoluteFill>
  );
};

/** Glitch digital: deslocamento RGB e fatias horizontais. */
const Glitch: React.FC<TransitionPresentationComponentProps<Vazio>> = ({
  children,
  presentationDirection,
  presentationProgress,
}) => {
  const entrando = presentationDirection === "entering";
  const visivel = entrando ? presentationProgress >= 0.5 : presentationProgress < 0.5;
  const forca = Math.sin(Math.PI * presentationProgress);
  const passo = Math.floor(presentationProgress * 12);
  const dx = (((passo * 7919) % 13) - 6) * 6 * forca;
  return (
    <AbsoluteFill style={{ opacity: visivel ? 1 : 0 }}>
      <AbsoluteFill style={{ transform: `translateX(${dx}px)` }}>{children}</AbsoluteFill>
      {forca > 0.2 && (
        <>
          <AbsoluteFill
            style={{ transform: `translateX(${-dx * 2}px)`, opacity: 0.5 * forca, mixBlendMode: "screen", filter: "hue-rotate(120deg) saturate(3)" }}
          >
            {children}
          </AbsoluteFill>
          {[0, 1, 2].map((k) => {
            const y = ((passo * 37 + k * 23) % 90) / 100;
            return (
              <div
                key={k}
                style={{
                  position: "absolute",
                  left: 0,
                  width: W,
                  top: y * H,
                  height: 40 + k * 30,
                  background: k === 1 ? "rgba(0,255,240,0.35)" : "rgba(255,0,90,0.35)",
                  transform: `translateX(${dx * (k + 2)}px)`,
                  mixBlendMode: "screen",
                }}
              />
            );
          })}
        </>
      )}
    </AbsoluteFill>
  );
};

const custom = (c: React.FC<TransitionPresentationComponentProps<Vazio>>): TransitionPresentation<Vazio> => ({
  component: c,
  props: {},
});

type Qualquer = TransitionPresentation<Record<string, unknown>>;
const q = (x: unknown) => x as Qualquer;

export const apresentacao = (t: Transicao): Qualquer => {
  switch (t) {
    case "slide":
      return q(slide({ direction: "from-right" }));
    case "wipe":
      return q(wipe({ direction: "from-bottom-left" }));
    case "flip":
      return q(flip({ direction: "from-right", perspective: 2000 }));
    case "relogio":
      return q(clockWipe({ width: W, height: H }));
    case "zoom":
      return q(custom(ZoomPunch));
    case "flash":
      return q(custom(Flash));
    case "glitch":
      return q(custom(Glitch));
    default:
      return q(fade());
  }
};
