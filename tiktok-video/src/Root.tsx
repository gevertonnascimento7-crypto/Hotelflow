import "./fontes";
import { Composition } from "remotion";
import { Video } from "./Video";
import type { VideoProps } from "./tipos";

const exemplo: VideoProps = {
  titulo: "Exemplo",
  cor: "#FFD400",
  duracaoTransicao: 15,
  duracaoTotal: 150,
  audio: null,
  cenas: [
    {
      inicio: 0,
      duracao: 150,
      falaInicio: 0,
      falaFim: 120,
      fundo: "espaco",
      transicao: "fade",
      visual: { tipo: "titulo", texto: "Informe um tema", subtitulo: "npm run video", emoji: "🎬" },
    },
  ],
  legendas: [],
};

export const Raiz: React.FC = () => (
  <Composition
    id="TikTok"
    component={Video}
    width={1080}
    height={1920}
    fps={30}
    durationInFrames={exemplo.duracaoTotal}
    defaultProps={exemplo}
    calculateMetadata={({ props }) => ({ durationInFrames: props.duracaoTotal })}
  />
);
