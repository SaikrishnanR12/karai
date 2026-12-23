/** Speaking and listening, with what the browser already has. */
const CODE = { en: "en-IN", ta: "ta-IN" };
export const canListen = () => "webkitSpeechRecognition" in window || "SpeechRecognition" in window;

/** Listen for one question. Resolves to the words, or null. The browser's maker may process the sound. */
export function listen(language, onChange) {
  return new Promise((resolve) => {
    const ear = new (window.SpeechRecognition || window.webkitSpeechRecognition)();
    let heard = null;
    ear.lang = CODE[language]; ear.interimResults = true; ear.maxAlternatives = 1;
    ear.onresult = (e) => { heard = [...e.results].map((r) => r[0].transcript).join(" "); onChange(heard); };
    ear.onerror = ear.onend = () => resolve(heard);
    ear.start();
  });
}

async function voiceFor(language) {
  const find = () => { const all = speechSynthesis.getVoices(); return all.find((v) => v.lang.replace("_", "-") === CODE[language]) || all.find((v) => v.lang.toLowerCase().startsWith(language)); };
  if (!speechSynthesis.getVoices().length) await new Promise((r) => { speechSynthesis.addEventListener("voiceschanged", r, { once: true }); setTimeout(r, 1200); });
  return find();
}

/** Read text aloud. Resolves to false when the device has no voice for the language. */
export async function speak(text, language) {
  if (!("speechSynthesis" in window)) return false;
  const voice = await voiceFor(language);
  if (!voice) return false;
  speechSynthesis.cancel();
  return new Promise((resolve) => {
    const words = new SpeechSynthesisUtterance(text);
    words.voice = voice; words.lang = voice.lang; words.rate = 0.95;
    words.onend = words.onerror = () => resolve(true);
    speechSynthesis.speak(words);
  });
}
export const hush = () => window.speechSynthesis?.cancel();
