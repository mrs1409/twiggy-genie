// Speech in and out, using what the browser offers. Nothing in this file sends a
// message: heard text only goes to the function it is given.

export type VoiceLanguage = "en-IN" | "hi-IN";

// The parts of the browser's speech recognition that we use. Chrome, Edge and Safari
// have it, under an old name in some versions.
export type Recognition = {
  lang: string;
  interimResults: boolean;
  onresult: (event: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void;
  onerror: (event: { error: string }) => void;
  onend: () => void;
  start(): void;
  abort(): void;
};
type SpeechWindow = { SpeechRecognition?: new () => Recognition; webkitSpeechRecognition?: new () => Recognition };

export const findRecognition = () => {
  const browser = globalThis as SpeechWindow;
  return browser.SpeechRecognition ?? browser.webkitSpeechRecognition ?? null;
};
export const canReadAloud = () => "speechSynthesis" in globalThis;

const PROBLEMS: Record<string, string> = {
  "not-allowed": "The microphone is blocked. Allow it for this site in your browser, or type instead.",
  "service-not-allowed": "This browser does not allow speech recognition here. Please type instead.",
  "audio-capture": "No microphone was found. Please type instead.",
  "no-speech": "Nothing was heard. Press Speak and try again.",
  "language-not-supported": "This browser cannot recognise that language. Try the other one, or type instead.",
  network: "The browser's speech service could not be reached. Please type instead.",
};

type Listener = {
  onText: (text: string) => void; // everything heard so far
  onEnd: (problem: string | null) => void;
};

// Listens until the user pauses. Returns a function that stops at once: after it,
// nothing more is reported, so late words cannot land in the next message.
export function listen(Recogniser: new () => Recognition, language: VoiceLanguage, { onText, onEnd }: Listener): () => void {
  const recognition = new Recogniser();
  let done = false;
  let problem: string | null = null;
  const end = () => {
    if (done) return;
    done = true;
    onEnd(problem);
  };
  recognition.lang = language;
  recognition.interimResults = true;
  recognition.onresult = ({ results }) => {
    if (!done) onText(Array.from(results, (r) => r[0].transcript).join(""));
  };
  recognition.onerror = ({ error }) => {
    problem = PROBLEMS[error] ?? "Speech recognition stopped working. Please type instead.";
  };
  recognition.onend = end;
  recognition.start();
  return () => {
    end();
    recognition.abort();
  };
}

export const languageOf = (text: string): VoiceLanguage => (/[\u0900-\u097F]/.test(text) ? "hi-IN" : "en-IN");

// "₹1,272" is read out as "1272 rupees", and emojis are not read out at all.
export const forReading = (text: string) =>
  text.replace(/\p{Extended_Pictographic}/gu, "").trim().replace(/₹\s?([\d,]+)/g, (_, amount) => `${amount.replaceAll(",", "")} ${languageOf(text) === "hi-IN" ? "रुपये" : "rupees"}`);

// Reads a text aloud. Returns the reason if this device cannot.
export function readAloud(text: string): string | null {
  speechSynthesis.cancel();
  const language = languageOf(text);
  const voices = speechSynthesis.getVoices(); // empty until the browser has loaded them
  const voice =
    voices.find((v) => v.lang.replace("_", "-") === language) ?? voices.find((v) => v.lang.startsWith(language.slice(0, 2)));
  if (voices.length > 0 && !voice) {
    return `This device has no ${language === "hi-IN" ? "Hindi" : "English"} voice, so this reply was not read aloud.`;
  }
  const utterance = new SpeechSynthesisUtterance(forReading(text));
  utterance.lang = language;
  utterance.voice = voice ?? null;
  speechSynthesis.speak(utterance);
  return null;
}

export const stopReading = () => {
  if (canReadAloud()) speechSynthesis.cancel();
};
