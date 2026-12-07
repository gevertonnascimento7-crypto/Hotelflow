import type { Roteiro } from "../src/tipos.ts";

const VISUAIS = ["titulo", "numero", "corpo", "orbita", "barras", "lista", "ondas", "eixo", "noite", "eclipse", "relogio", "linha-do-tempo", "emoji"];
const FUNDOS = ["espaco", "oceano", "noite", "alerta", "aurora", "laboratorio", "fogo"];
const TRANSICOES = ["fade", "slide", "wipe", "flip", "zoom", "flash", "glitch", "relogio"];
const EFEITOS = ["whoosh", "impacto", "grave", "riser", "pop", "brilho", "tique"];
const VOZES = ["pm_alex", "pf_dora", "pm_santa"];

/** Confere o roteiro e devolve mensagens claras em português quando algo está errado. */
export function validarRoteiro(r: unknown, nome: string): Roteiro {
  const erros: string[] = [];
  const o = r as Roteiro;
  if (!o || typeof o !== "object") throw new Error(`${nome}: o roteiro precisa ser um objeto JSON`);
  if (!/^[a-z0-9-]+$/.test(o.id ?? "")) erros.push('"id" deve ter só letras minúsculas, números e hífens');
  if (!o.titulo) erros.push('falta "titulo"');
  if (!o.tema) erros.push('falta "tema"');
  if (o.voz && !VOZES.includes(o.voz)) erros.push(`"voz" deve ser uma de: ${VOZES.join(", ")}`);
  if (!Array.isArray(o.fontes) || o.fontes.length < 2) erros.push('inclua ao menos 2 "fontes" científicas');
  if (!Array.isArray(o.cenas) || o.cenas.length < 4) erros.push('"cenas" precisa de ao menos 4 cenas');
  (o.cenas ?? []).forEach((c, i) => {
    const p = `cena ${i}`;
    if (!c.narracao?.trim()) erros.push(`${p}: falta "narracao"`);
    if (!c.visual || !VISUAIS.includes(c.visual.tipo)) erros.push(`${p}: "visual.tipo" deve ser um de: ${VISUAIS.join(", ")}`);
    if (c.fundo && !FUNDOS.includes(c.fundo)) erros.push(`${p}: "fundo" deve ser um de: ${FUNDOS.join(", ")}`);
    if (c.transicao && !TRANSICOES.includes(c.transicao)) erros.push(`${p}: "transicao" deve ser uma de: ${TRANSICOES.join(", ")}`);
    for (const e of c.efeitos ?? []) if (!EFEITOS.includes(e)) erros.push(`${p}: efeito "${e}" não existe (${EFEITOS.join(", ")})`);
    if (c.visual?.tipo === "lista" || c.visual?.tipo === "barras" || c.visual?.tipo === "linha-do-tempo") {
      const itens = (c.visual as { itens?: unknown[] }).itens;
      if (!Array.isArray(itens) || itens.length === 0) erros.push(`${p}: "${c.visual.tipo}" precisa de "itens"`);
    }
  });
  if (o.cenas?.[0] && o.cenas[0].narracao.split(/\s+/).length > 14) {
    erros.push("cena 0 (gancho): use no máximo 14 palavras para caber nos 3 primeiros segundos");
  }
  if (erros.length) throw new Error(`Roteiro inválido (${nome}):\n  - ${erros.join("\n  - ")}`);
  return o;
}
