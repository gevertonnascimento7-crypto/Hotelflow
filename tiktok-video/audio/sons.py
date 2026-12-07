"""Efeitos sonoros e trilha cinematográfica gerados por síntese (100% originais, sem licença).

Uso:
  python3 audio/sons.py efeitos <pasta>                 -> whoosh, impacto, riser, pop, brilho, tique, grave
  python3 audio/sons.py trilha <arquivo.wav> <segundos> [clima] [semente]

Climas: misterio (padrão), epico, calmo.
"""

from __future__ import annotations

import os
import sys

import numpy as np
import soundfile as sf

SR = 44100
rng = np.random.default_rng(7)


def t_(dur: float) -> np.ndarray:
    return np.arange(int(dur * SR)) / SR


def lowpass_var(x: np.ndarray, cortes: np.ndarray) -> np.ndarray:
    """Passa-baixa de 1 polo com frequência de corte variável no tempo."""
    a = 1 - np.exp(-2 * np.pi * np.clip(cortes, 20, SR / 2.2) / SR)
    y = np.empty_like(x)
    s = 0.0
    for i in range(len(x)):
        s += a[i] * (x[i] - s)
        y[i] = s
    return y


def lowpass_fft(x: np.ndarray, corte: float, ordem: float = 2.0) -> np.ndarray:
    X = np.fft.rfft(x)
    f = np.fft.rfftfreq(len(x), 1 / SR)
    X *= 1 / np.sqrt(1 + (f / corte) ** (2 * ordem))
    return np.fft.irfft(X, n=len(x))


def highpass_fft(x: np.ndarray, corte: float) -> np.ndarray:
    X = np.fft.rfft(x)
    f = np.fft.rfftfreq(len(x), 1 / SR)
    X *= 1 - 1 / np.sqrt(1 + (f / corte) ** 4)
    return np.fft.irfft(X, n=len(x))


def norm(x: np.ndarray, pico: float = 0.9) -> np.ndarray:
    m = np.max(np.abs(x)) or 1
    return x / m * pico


def estereo(x: np.ndarray, largura: float = 0.0, atraso_ms: float = 11) -> np.ndarray:
    d = int(atraso_ms / 1000 * SR)
    r = np.concatenate([np.zeros(d), x[:-d]]) if d else x
    return np.stack([x, x * (1 - largura) + r * largura], axis=1)


def reverb(x: np.ndarray, tempo: float = 2.2, mix: float = 0.3) -> np.ndarray:
    n = int(tempo * SR)
    ir = rng.standard_normal(n) * np.exp(-np.linspace(0, 7, n))
    ir = lowpass_fft(ir, 5000)
    m = len(x) + n
    y = np.fft.irfft(np.fft.rfft(x, m) * np.fft.rfft(ir, m), n=m)
    seco = np.concatenate([x, np.zeros(n)])
    return seco * (1 - mix) + norm(y, np.max(np.abs(x))) * mix


# ---------------------------------------------------------------- efeitos

def whoosh(dur=0.9):
    t = t_(dur)
    ruido = rng.standard_normal(len(t))
    env = np.sin(np.pi * np.clip(t / dur, 0, 1)) ** 2.2
    cortes = 300 + 5200 * env
    y = lowpass_var(ruido, cortes)
    y = highpass_fft(y, 180) * env
    return estereo(norm(y, 0.8), 0.6)


def impacto(dur=2.4):
    t = t_(dur)
    f = 30 + 90 * np.exp(-t * 9)
    corpo = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t * 2.2)
    estalo = lowpass_fft(rng.standard_normal(len(t)), 2500) * np.exp(-t * 28)
    y = np.tanh(2.4 * (corpo + 0.7 * norm(estalo)))
    y = reverb(y, 2.4, 0.35)
    return estereo(norm(y, 0.95), 0.3)


def grave(dur=1.6):
    t = t_(dur)
    f = 70 * np.exp(-t * 1.6) + 28
    y = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.minimum(1, t * 40) * np.exp(-t * 1.8)
    return estereo(norm(np.tanh(2 * y), 0.95))


def riser(dur=2.0):
    t = t_(dur)
    p = t / dur
    ruido = lowpass_var(rng.standard_normal(len(t)), 400 + 7000 * p**2)
    tom = sum(np.sin(2 * np.pi * np.cumsum(110 * k * (1 + 1.5 * p**2)) / SR) for k in (1, 1.5, 2.01))
    y = (0.6 * norm(ruido) + 0.4 * norm(tom)) * p**2.2
    y[-int(0.02 * SR):] *= np.linspace(1, 0, int(0.02 * SR))
    return estereo(norm(y, 0.75), 0.5)


def pop(dur=0.25):
    t = t_(dur)
    f = 900 * np.exp(-t * 30) + 380
    y = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t * 26)
    return estereo(norm(y, 0.7))


def brilho(dur=1.8):
    t = t_(dur)
    y = np.zeros(len(t))
    for i, f in enumerate([1760, 2217, 2637, 3520, 2960]):
        ini = int(i * 0.07 * SR)
        tt = t[: len(t) - ini]
        y[ini:] += np.sin(2 * np.pi * f * tt) * np.exp(-tt * 3.2) * 0.4
    return estereo(norm(reverb(y, 1.5, 0.4)[: len(t)], 0.55), 0.7)


def tique(dur=0.08):
    t = t_(dur)
    y = highpass_fft(rng.standard_normal(len(t)), 3000) * np.exp(-t * 90)
    return estereo(norm(y, 0.5))


EFEITOS = {
    "whoosh": whoosh,
    "impacto": impacto,
    "grave": grave,
    "riser": riser,
    "pop": pop,
    "brilho": brilho,
    "tique": tique,
}

# ---------------------------------------------------------------- trilha

NOTAS = {"A": 0, "A#": 1, "B": 2, "C": 3, "C#": 4, "D": 5, "D#": 6, "E": 7, "F": 8, "F#": 9, "G": 10, "G#": 11}


def hz(nota: str, oitava: int) -> float:
    return 55.0 * 2 ** (oitava - 1 + NOTAS[nota] / 12)


CLIMAS = {
    # (acordes, bpm, brilho do pad, intensidade do pulso)
    "misterio": ([("A", "C", "E"), ("F", "A", "C"), ("C", "E", "G"), ("G", "B", "D")], 84, 900, 0.9),
    "epico": ([("D", "F", "A"), ("A#", "D", "F"), ("F", "A", "C"), ("C", "E", "G")], 96, 1500, 1.0),
    "calmo": ([("C", "E", "G"), ("A", "C", "E"), ("F", "A", "C"), ("G", "B", "D")], 72, 1200, 0.5),
}


def serra(freq: float, t: np.ndarray) -> np.ndarray:
    fase = (freq * t) % 1.0
    return 2 * fase - 1


def trilha(segundos: float, clima: str = "misterio", semente: int = 1) -> np.ndarray:
    global rng
    rng = np.random.default_rng(semente)
    acordes, bpm, brilho_pad, pulso = CLIMAS.get(clima, CLIMAS["misterio"])
    total = segundos + 3
    t = t_(total)
    batida = 60 / bpm
    compasso = batida * 4
    dur_acorde = compasso * 2
    L = np.zeros(len(t))
    R = np.zeros(len(t))

    # pad: serras desafinadas filtradas, com crossfade entre acordes
    n_ac = int(np.ceil(total / dur_acorde)) + 1
    for i in range(n_ac):
        ac = acordes[i % len(acordes)]
        ini = i * dur_acorde
        a, b = int(max(0, ini - 1.0) * SR), int(min(total, ini + dur_acorde + 1.0) * SR)
        if a >= b:
            continue
        tt = t[a:b] - t[a]
        seg = tt[-1] if len(tt) else 1
        env = np.minimum(1, tt / 1.0) * np.minimum(1, (seg - tt) / 1.0)
        for j, nota in enumerate(ac):
            f = hz(nota, 3 if j else 2)
            for k, det in enumerate((-0.11, 0.0, 0.12)):
                v = serra(f * 2 ** (det / 12), tt + rng.random())
                (L if k % 2 == 0 else R)[a:b] += v * env * 0.12
                (R if k % 2 == 0 else L)[a:b] += v * env * 0.05
    lfo = 0.75 + 0.25 * np.sin(2 * np.pi * t / (compasso * 2))
    L = lowpass_fft(L, brilho_pad) * lfo
    R = lowpass_fft(R, brilho_pad) * lfo

    # sub-grave pulsante (batida de coração cinematográfica)
    sub = np.zeros(len(t))
    for i in range(int(total / batida)):
        if i % 4 not in (0, 2) and clima != "epico":
            continue
        ini = int(i * batida * SR)
        ac = acordes[int(i * batida / dur_acorde) % len(acordes)]
        tt = t[: min(len(t) - ini, int(0.9 * SR))]
        sub[ini : ini + len(tt)] += np.sin(2 * np.pi * hz(ac[0], 1) * tt) * np.exp(-tt * 5) * np.minimum(1, tt * 200)
    sub *= 0.55 * pulso

    # arpejo delicado (notas de sino) para dar movimento
    arp = np.zeros(len(t))
    passo = batida / 2
    for i in range(int(total / passo)):
        if rng.random() < 0.35:
            continue
        ac = acordes[int(i * passo / dur_acorde) % len(acordes)]
        nota = ac[(i * 2 + (i // 4)) % 3]
        f = hz(nota, 5 if i % 8 < 6 else 6)
        ini = int(i * passo * SR)
        tt = t[: min(len(t) - ini, int(1.6 * SR))]
        arp[ini : ini + len(tt)] += (np.sin(2 * np.pi * f * tt) + 0.3 * np.sin(4 * np.pi * f * tt)) * np.exp(-tt * 3.5) * np.minimum(1, tt * 300)
    arp = reverb(arp, 2.8, 0.5)[: len(t)] * 0.10
    arp_s = estereo(arp, 0.8, 23)

    # "ar" de fundo: ruído suave filtrado
    ar = lowpass_fft(rng.standard_normal(len(t)), 600) * 0.05

    mix = np.stack([L + sub + ar, R + sub + ar], axis=1) + arp_s
    mix = np.tanh(mix * 1.2)
    # fade-in curto e fade-out final
    n = len(mix)
    fi, fo = int(0.5 * SR), int(3.0 * SR)
    mix[:fi] *= np.linspace(0, 1, fi)[:, None]
    mix[n - fo :] *= np.linspace(1, 0, fo)[:, None]
    return norm(mix[: int(segundos * SR)], 0.8)


def main() -> None:
    modo = sys.argv[1]
    if modo == "efeitos":
        pasta = sys.argv[2]
        os.makedirs(pasta, exist_ok=True)
        for nome, fn in EFEITOS.items():
            sf.write(os.path.join(pasta, f"{nome}.wav"), fn(), SR)
        print("efeitos:", ", ".join(EFEITOS))
    elif modo == "trilha":
        arq, seg = sys.argv[2], float(sys.argv[3])
        clima = sys.argv[4] if len(sys.argv) > 4 else "misterio"
        semente = int(sys.argv[5]) if len(sys.argv) > 5 else 1
        sf.write(arq, trilha(seg, clima, semente), SR)
        print(f"trilha {clima}: {seg:.1f}s")
    else:
        raise SystemExit(__doc__)


if __name__ == "__main__":
    main()
