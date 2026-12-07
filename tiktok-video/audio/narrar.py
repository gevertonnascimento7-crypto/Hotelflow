"""Narração pt-BR com Kokoro (TTS neural gratuito e offline).

Uso:  python3 audio/narrar.py <entrada.json> <pasta_saida>

entrada.json: {"voz": "pm_alex", "velocidade": 1.0, "cenas": ["texto 1", "texto 2", ...]}

Para cada cena gera <pasta_saida>/cena-NN.wav e escreve <pasta_saida>/narracao.json
com a duração de cada cena e o tempo (em segundos, relativo ao início da cena)
de cada palavra, que alimenta as legendas sincronizadas.

A cena é dividida em trechos (vírgulas, pontos etc.). Cada trecho é sintetizado
separadamente, então o começo e o fim de cada trecho são exatos; dentro do
trecho, o tempo de cada palavra é distribuído pelo peso silábico estimado.
"""

from __future__ import annotations

import json
import os
import re
import sys

import numpy as np
import soundfile as sf

RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
MODELOS = os.path.join(RAIZ, ".modelos")
SR = 24000

# pausa (s) inserida depois de cada tipo de pontuação
PAUSAS = {",": 0.16, ";": 0.22, ":": 0.22, ".": 0.34, "!": 0.36, "?": 0.38, "…": 0.4}

VOGAIS = re.compile(r"[aeiouáéíóúâêôãõàü]+", re.IGNORECASE)


def peso(palavra: str) -> float:
    """Estimativa de duração relativa de uma palavra (sílabas + consoantes)."""
    limpa = re.sub(r"[^\wáéíóúâêôãõàüç]", "", palavra.lower())
    if not limpa:
        return 0.5
    if limpa.isdigit():  # números são lidos por extenso: mais longos
        return 1.5 * len(limpa) + 1
    silabas = max(1, len(VOGAIS.findall(limpa)))
    return silabas + 0.08 * len(limpa) + 0.35


def dividir_trechos(texto: str) -> list[tuple[str, float]]:
    partes = re.findall(r"[^,;:.!?…]+[,;:.!?…]*", texto)
    trechos = []
    for p in partes:
        p = p.strip()
        if not p:
            continue
        pont = p[-1] if p[-1] in PAUSAS else ""
        trechos.append((p, PAUSAS.get(pont, 0.12)))
    return trechos


def aparar(audio: np.ndarray, limiar: float = 0.012) -> np.ndarray:
    """Remove silêncio no começo e no fim, deixando uma pequena margem."""
    idx = np.where(np.abs(audio) > limiar)[0]
    if len(idx) == 0:
        return audio
    margem = int(0.03 * SR)
    ini = max(0, idx[0] - margem)
    fim = min(len(audio), idx[-1] + margem)
    return audio[ini:fim]


def main() -> None:
    entrada, saida = sys.argv[1], sys.argv[2]
    os.makedirs(saida, exist_ok=True)
    with open(entrada, encoding="utf-8") as f:
        cfg = json.load(f)

    from kokoro_onnx import Kokoro

    kokoro = Kokoro(
        os.path.join(MODELOS, "kokoro-v1.0.onnx"),
        os.path.join(MODELOS, "voices-v1.0.bin"),
    )
    voz = cfg.get("voz", "pm_alex")
    vel = float(cfg.get("velocidade", 1.0))

    resultado = []
    for n, texto in enumerate(cfg["cenas"]):
        blocos: list[np.ndarray] = []
        palavras = []
        t = 0.0
        trechos = dividir_trechos(texto)
        for i, (trecho, pausa) in enumerate(trechos):
            amostras, sr = kokoro.create(trecho, voice=voz, speed=vel, lang="pt-br")
            assert sr == SR, sr
            audio = aparar(np.asarray(amostras, dtype=np.float32))
            dur = len(audio) / SR
            ws = trecho.split()
            pesos = [peso(w) for w in ws]
            total = sum(pesos) or 1.0
            acc = t
            for w, p in zip(ws, pesos):
                d = dur * p / total
                palavras.append({"texto": w, "inicio": round(acc, 3), "fim": round(acc + d, 3)})
                acc += d
            blocos.append(audio)
            t += dur
            if i < len(trechos) - 1:
                blocos.append(np.zeros(int(pausa * SR), dtype=np.float32))
                t += pausa
        audio_cena = np.concatenate(blocos) if blocos else np.zeros(SR, dtype=np.float32)
        pico = float(np.max(np.abs(audio_cena))) or 1.0
        audio_cena = audio_cena / pico * 0.89
        arq = os.path.join(saida, f"cena-{n:02d}.wav")
        sf.write(arq, audio_cena, SR)
        resultado.append({"arquivo": arq, "duracao": round(len(audio_cena) / SR, 3), "palavras": palavras})
        print(f"cena {n:02d}: {len(audio_cena) / SR:5.2f}s  {texto[:60]}", flush=True)

    with open(os.path.join(saida, "narracao.json"), "w", encoding="utf-8") as f:
        json.dump({"cenas": resultado}, f, ensure_ascii=False, indent=1)


if __name__ == "__main__":
    main()
