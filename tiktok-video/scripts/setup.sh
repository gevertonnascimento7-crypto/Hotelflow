#!/usr/bin/env bash
# Prepara tudo o que o gerador precisa. Idempotente: pode rodar quantas vezes quiser.
# Tudo gratuito: Remotion (npm), Kokoro TTS (modelo aberto, GitHub), FFmpeg e Chromium do ambiente.
set -euo pipefail
cd "$(dirname "$0")/.."

echo "▶ Dependências Node"
[ -d node_modules/remotion ] || npm ci --no-audit --no-fund

echo "▶ Dependências Python (Kokoro TTS)"
python3 -c "import kokoro_onnx, soundfile, numpy" 2>/dev/null || pip install -q kokoro-onnx soundfile numpy

echo "▶ Modelo de voz (Kokoro v1.0, ~350 MB, baixado uma vez por sessão)"
mkdir -p .modelos
base=https://github.com/thewh1teagle/kokoro-onnx/releases/download/model-files-v1.0
for f in kokoro-v1.0.onnx voices-v1.0.bin; do
  if [ ! -s ".modelos/$f" ]; then
    curl -fL --retry 4 --retry-delay 3 -o ".modelos/$f.tmp" "$base/$f" && mv ".modelos/$f.tmp" ".modelos/$f"
  fi
done

echo "▶ FFmpeg"
command -v ffmpeg >/dev/null || { sudo apt-get install -y ffmpeg 2>/dev/null || apt-get install -y ffmpeg; }

echo "▶ Efeitos sonoros"
[ -s .trabalho/sfx/whoosh.wav ] || python3 audio/sons.py efeitos .trabalho/sfx

echo "✔ Pronto. Gere um vídeo com: npm run video -- roteiros/<arquivo>.json"
