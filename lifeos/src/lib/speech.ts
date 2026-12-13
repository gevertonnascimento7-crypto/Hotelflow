/** Síntese e reconhecimento de voz do próprio navegador (sem serviços externos pagos). */

export type Lang = "pt" | "en" | "es";
export const LOCALES: Record<Lang, string> = { pt: "pt-BR", en: "en-US", es: "es-ES" };

export function canSpeak() {
  return typeof window !== "undefined" && "speechSynthesis" in window;
}

export function speak(text: string, lang: Lang, rate = 0.95) {
  if (!canSpeak()) return false;
  window.speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(text);
  u.lang = LOCALES[lang];
  u.rate = rate;
  const voice = window.speechSynthesis.getVoices().find((v) => v.lang.replace("_", "-").startsWith(LOCALES[lang].slice(0, 2)));
  if (voice) u.voice = voice;
  window.speechSynthesis.speak(u);
  return true;
}

type Recognition = {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
};

/**
 * Reconhecimento de fala (Web Speech API). Atenção: no Chrome/Android o áudio é processado pelo
 * serviço de voz do próprio navegador (Google). Por isso só é iniciado por ação explícita do usuário.
 */
export function canListen() {
  if (typeof window === "undefined") return false;
  const w = window as unknown as { SpeechRecognition?: unknown; webkitSpeechRecognition?: unknown };
  return !!(w.SpeechRecognition || w.webkitSpeechRecognition);
}

export function listen(lang: Lang): Promise<string> {
  return new Promise((resolve, reject) => {
    const w = window as unknown as { SpeechRecognition?: new () => Recognition; webkitSpeechRecognition?: new () => Recognition };
    const Ctor = w.SpeechRecognition ?? w.webkitSpeechRecognition;
    if (!Ctor) return reject(new Error("Reconhecimento de voz indisponível neste navegador."));
    const r = new Ctor();
    r.lang = LOCALES[lang];
    r.interimResults = false;
    r.maxAlternatives = 1;
    let done = false;
    r.onresult = (e) => {
      done = true;
      resolve(e.results[0]?.[0]?.transcript ?? "");
    };
    r.onerror = (e) => {
      done = true;
      reject(new Error(e.error === "not-allowed" ? "Permissão de microfone negada." : e.error === "no-speech" ? "Não ouvi nada. Tente de novo." : "Não foi possível reconhecer a fala."));
    };
    r.onend = () => {
      if (!done) resolve("");
    };
    r.start();
  });
}
