import { afterEach, describe, expect, it, vi } from "vitest";
import { findRecognition, forReading, languageOf, listen, readAloud, type Recognition } from "@/components/voice";

// Stands in for the browser's recogniser; the test decides what it hears.
let mic: FakeRecognition;
class FakeRecognition implements Recognition {
  lang = "";
  interimResults = false;
  onresult: Recognition["onresult"] = () => {};
  onerror: Recognition["onerror"] = () => {};
  onend = () => {};
  start = vi.fn();
  abort = vi.fn(() => this.onend());
  constructor() {
    mic = this;
  }
  hear(...texts: string[]) {
    this.onresult({ results: texts.map((transcript) => [{ transcript }]) });
  }
}

function startListening() {
  const onText = vi.fn();
  const onEnd = vi.fn();
  return { onText, onEnd, stop: listen(FakeRecognition, "hi-IN", { onText, onEnd }) };
}

afterEach(() => vi.unstubAllGlobals());

describe("listening", () => {
  it("reports what it hears, in the chosen language, and the end", () => {
    const { onText, onEnd } = startListening();
    expect(mic.lang).toBe("hi-IN");
    mic.hear("do biryani");
    mic.hear("do biryani", " bhej do");
    expect(onText.mock.calls).toEqual([["do biryani"], ["do biryani bhej do"]]);
    mic.onend();
    expect(onEnd.mock.calls).toEqual([[null]]);
  });

  it("reports nothing after it was stopped, so late words cannot land in the next message", () => {
    const { onText, onEnd, stop } = startListening();
    stop();
    mic.hear("haan");
    expect(mic.abort).toHaveBeenCalled();
    expect(onText).not.toHaveBeenCalled();
    expect(onEnd.mock.calls).toEqual([[null]]);
  });

  it.each([
    ["not-allowed", /microphone is blocked/],
    ["no-speech", /Nothing was heard/],
    ["network", /could not be reached/],
    ["something-new", /stopped working/],
  ])("says plainly what went wrong: %s", (error, message) => {
    const { onEnd } = startListening();
    mic.onerror({ error });
    mic.onend();
    expect(onEnd).toHaveBeenCalledExactlyOnceWith(expect.stringMatching(message));
  });

  it("knows when the browser has no speech recognition", () => {
    expect(findRecognition()).toBeNull();
    vi.stubGlobal("webkitSpeechRecognition", FakeRecognition);
    expect(findRecognition()).toBe(FakeRecognition);
  });
});

describe("reading aloud", () => {
  const stubVoices = (...langs: string[]) => {
    const speak = vi.fn();
    vi.stubGlobal("speechSynthesis", { cancel: vi.fn(), speak, getVoices: () => langs.map((lang) => ({ lang })) });
    vi.stubGlobal("SpeechSynthesisUtterance", class { constructor(readonly text: string) {} });
    return speak;
  };

  it("picks the voice from the letters of the reply, and says prices in words", () => {
    expect([languageOf("Order kar doon?"), languageOf("ऑर्डर कर दूँ?")]).toEqual(["en-IN", "hi-IN"]);
    expect(forReading("Total ₹1,272. Shall I?")).toBe("Total 1272 rupees. Shall I?");
    expect(forReading("You're welcome! 😊")).toBe("You're welcome!");
    expect(forReading("कुल ₹544")).toBe("कुल 544 रुपये");

    const speak = stubVoices("en-US", "en_IN", "hi-IN");
    expect(readAloud("कुल ₹544")).toBeNull();
    expect(readAloud("₹272")).toBeNull();
    expect(speak.mock.calls.map(([u]) => [u.text, u.voice.lang])).toEqual([["कुल 544 रुपये", "hi-IN"], ["272 rupees", "en_IN"]]);
  });

  it("says so when the device has no voice for the language", () => {
    const speak = stubVoices("en-US");
    expect(readAloud("ठीक है")).toMatch(/no Hindi voice/);
    expect(speak).not.toHaveBeenCalled();
  });
});
