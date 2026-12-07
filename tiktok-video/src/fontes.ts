import "@fontsource/montserrat/700.css";
import "@fontsource/montserrat/800.css";
import "@fontsource/montserrat/900.css";
import "@fontsource/bebas-neue/400.css";
import { continueRender, delayRender } from "remotion";

// Garante que as fontes estejam carregadas antes de qualquer frame ser capturado.
const espera = delayRender("Carregando fontes");
Promise.all([
  document.fonts.load("900 80px Montserrat"),
  document.fonts.load("800 80px Montserrat"),
  document.fonts.load("700 80px Montserrat"),
  document.fonts.load("400 80px 'Bebas Neue'"),
])
  .catch(() => undefined)
  .finally(() => continueRender(espera));
