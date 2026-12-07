import { TransitionSeries, linearTiming } from "@remotion/transitions";
import React from "react";
import { AbsoluteFill, Audio, staticFile } from "remotion";
import { Cena } from "./Cena";
import { Legendas } from "./Legendas";
import { Acabamento } from "./efeitos/Acabamento";
import { BarraProgresso } from "./efeitos/BarraProgresso";
import { apresentacao } from "./transicoes";
import type { VideoProps } from "./tipos";

export const Video: React.FC<VideoProps> = ({ cenas, legendas, duracaoTransicao, audio, cor }) => (
  <AbsoluteFill style={{ backgroundColor: "#03040a" }}>
    <TransitionSeries>
      {cenas.map((cena, i) => (
        <React.Fragment key={i}>
          {i > 0 && (
            <TransitionSeries.Transition
              timing={linearTiming({ durationInFrames: duracaoTransicao })}
              presentation={apresentacao(cena.transicao)}
            />
          )}
          <TransitionSeries.Sequence durationInFrames={cena.duracao}>
            <Cena cena={cena} indice={i} cor={cor} />
          </TransitionSeries.Sequence>
        </React.Fragment>
      ))}
    </TransitionSeries>
    <Acabamento />
    <Legendas paginas={legendas} cor={cor} />
    <BarraProgresso cor={cor} />
    {audio ? <Audio src={staticFile(audio)} /> : null}
  </AbsoluteFill>
);
