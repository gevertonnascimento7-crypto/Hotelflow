// Gera os ícones do PWA a partir de um SVG: anel (ciclo da vida) com um ponto de progresso.
import fs from "node:fs";
import path from "node:path";
import sharp from "sharp";

const out = path.resolve("public/icons");
fs.mkdirSync(out, { recursive: true });

function mark(scale = 1, color = "#ffffff", accent = "#34d399") {
  const s = 512;
  const c = s / 2;
  const r = 132 * scale;
  const w = 44 * scale;
  return `<g>
    <circle cx="${c}" cy="${c}" r="${r}" fill="none" stroke="${color}" stroke-opacity="0.22" stroke-width="${w}"/>
    <path d="M ${c} ${c - r} A ${r} ${r} 0 1 1 ${c - r * Math.sin(Math.PI / 3)} ${c - r * Math.cos(Math.PI / 3)}"
      fill="none" stroke="${color}" stroke-width="${w}" stroke-linecap="round"/>
    <circle cx="${c}" cy="${c}" r="${46 * scale}" fill="${accent}"/>
  </g>`;
}

function svg({ size, rounded = true, scale = 1 }) {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 512 512">
    <rect width="512" height="512" rx="${rounded ? 116 : 0}" fill="#0b0b0d"/>
    ${mark(scale)}
  </svg>`;
}

const jobs = [
  ["icon-192.png", 192, svg({ size: 192 })],
  ["icon-512.png", 512, svg({ size: 512 })],
  ["maskable-512.png", 512, svg({ size: 512, rounded: false, scale: 0.78 })],
  ["apple-touch-icon.png", 180, svg({ size: 180, rounded: false })],
  ["badge-72.png", 72, `<svg xmlns="http://www.w3.org/2000/svg" width="72" height="72" viewBox="0 0 512 512">${mark(1.3, "#ffffff", "#ffffff")}</svg>`],
];

for (const [name, size, markup] of jobs) {
  await sharp(Buffer.from(markup)).resize(size, size).png().toFile(path.join(out, name));
  console.log("ok", name);
}
fs.writeFileSync(path.resolve("src/app/icon.svg"), svg({ size: 512 }));
console.log("ok src/app/icon.svg");
