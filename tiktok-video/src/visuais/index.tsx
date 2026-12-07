import React from "react";
import { useCurrentFrame, useVideoConfig } from "remotion";
import type { CenaRender } from "../tipos";
import { Barras, Emoji, LinhaDoTempo, Lista, Numero, Titulo } from "./Basicos";
import { Corpo, Eclipse, Eixo, Noite, Ondas, Orbita, Relogio } from "./Ciencia";
import type { PropsVisual } from "./comum";

/** Escolhe o componente visual de acordo com `visual.tipo` do roteiro. */
export const VisualCena: React.FC<{ cena: CenaRender; cor: string }> = ({ cena, cor }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const base: PropsVisual = { frame, fps, dur: cena.duracao, falaInicio: cena.falaInicio, falaFim: cena.falaFim, cor };
  const v = cena.visual;
  switch (v.tipo) {
    case "titulo":
      return <Titulo {...base} {...v} />;
    case "numero":
      return <Numero {...base} {...v} />;
    case "corpo":
      return <Corpo {...base} {...v} />;
    case "orbita":
      return <Orbita {...base} {...v} />;
    case "barras":
      return <Barras {...base} {...v} />;
    case "lista":
      return <Lista {...base} {...v} />;
    case "ondas":
      return <Ondas {...base} {...v} />;
    case "eixo":
      return <Eixo {...base} {...v} />;
    case "noite":
      return <Noite {...base} {...v} />;
    case "eclipse":
      return <Eclipse {...base} {...v} />;
    case "relogio":
      return <Relogio {...base} {...v} />;
    case "linha-do-tempo":
      return <LinhaDoTempo {...base} {...v} />;
    case "emoji":
      return <Emoji {...base} {...v} />;
    default:
      return null;
  }
};
