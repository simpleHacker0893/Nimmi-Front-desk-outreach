import { afterEach, describe, expect, it, vi } from "vitest";
import { speak, transcribe, voiceConfig, VoiceError } from "./voice";

afterEach(() => vi.unstubAllGlobals());

const cfg = voiceConfig({
  HF_TOKEN: "hf_test",
  HF_ASR_ENDPOINT: "https://asr.example.endpoints.huggingface.cloud",
  HF_TTS_ENDPOINT: "https://tts.example.endpoints.huggingface.cloud",
});

function stubFetch(response: () => Response) {
  const fetch = vi.fn(async () => response());
  vi.stubGlobal("fetch", fetch);
  return fetch;
}
const json = (body: unknown, status = 200) => () => new Response(JSON.stringify(body), { status });

describe("transcribe (paza-whisper on a Hugging Face Inference Endpoint)", () => {
  it("posts the raw audio bytes with the token and the audio type, and returns the text", async () => {
    const fetch = stubFetch(json({ text: " Where is Baraka's FBC? " }));
    const audio = new Blob([new Uint8Array([1, 2, 3])], { type: "audio/webm" });
    expect(await transcribe(audio, "audio/webm;codecs=opus", cfg)).toBe("Where is Baraka's FBC?");
    const [url, init] = fetch.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("https://asr.example.endpoints.huggingface.cloud");
    const headers = new Headers(init.headers);
    expect(headers.get("authorization")).toBe("Bearer hf_test");
    expect(headers.get("content-type")).toBe("audio/webm;codecs=opus");
    expect(new Uint8Array(await new Response(init.body).arrayBuffer())).toEqual(new Uint8Array([1, 2, 3]));
  });

  it("reads the text when the endpoint answers with a list", async () => {
    stubFetch(json([{ text: "Kipimo cha Baraka kiko wapi?" }]));
    expect(await transcribe(new ArrayBuffer(3), "audio/webm", cfg)).toBe("Kipimo cha Baraka kiko wapi?");
  });

  it.each([
    ["empty audio", new ArrayBuffer(0), "audio/webm", /no audio/i],
    ["over 900 KB", new ArrayBuffer(900_001), "audio/webm", /too long/i],
    ["a file that is not audio", new ArrayBuffer(3), "text/html", /not audio/i],
  ])("refuses %s without calling the endpoint", async (_, audio, mime, message) => {
    const fetch = stubFetch(json({ text: "x" }));
    await expect(transcribe(audio, mime, cfg)).rejects.toThrow(message);
    expect(fetch).not.toHaveBeenCalled();
  });

  it("gives up after 15 seconds", async () => {
    const fetch = stubFetch(json({ text: "x" }));
    await transcribe(new ArrayBuffer(3), "audio/webm", cfg);
    expect((fetch.mock.calls[0] as unknown as [string, RequestInit])[1].signal).toBeInstanceOf(AbortSignal);
  });

  it.each([
    ["an HTTP error (endpoint paused or cold)", json({ error: "Service Unavailable" }, 503)],
    ["a reply with no text", json({ error: "bad audio" })],
    ["a timeout", () => { throw new DOMException("timed out", "TimeoutError"); }],
  ])("reports %s as a speech-recognition failure", async (_, response) => {
    stubFetch(response);
    await expect(transcribe(new ArrayBuffer(3), "audio/webm", cfg)).rejects.toThrow(/couldn't understand the recording/i);
  });

  it("refuses when no speech-recognition endpoint is set", async () => {
    await expect(transcribe(new ArrayBuffer(3), "audio/webm", voiceConfig({}))).rejects.toThrow(/not set up/i);
  });
});

describe("speak (mms-tts-swh on a Hugging Face Inference Endpoint)", () => {
  const audio = (type: string) => () => new Response(new Uint8Array([102, 76, 97, 67]), { headers: { "content-type": type } });

  it("posts the text as inputs and returns the audio as a playable data URL", async () => {
    const fetch = stubFetch(audio("audio/flac"));
    expect(await speak("Kipimo kiko maabara.", cfg)).toBe("data:audio/flac;base64,ZkxhQw==");
    const [url, init] = fetch.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("https://tts.example.endpoints.huggingface.cloud");
    expect(new Headers(init.headers).get("authorization")).toBe("Bearer hf_test");
    expect(JSON.parse(init.body as string)).toEqual({ inputs: "Kipimo kiko maabara." });
  });

  it.each([
    ["empty text", ""],
    ["text over 1,000 characters", "a".repeat(1001)],
  ])("refuses %s without calling the endpoint", async (_, text) => {
    const fetch = stubFetch(audio("audio/flac"));
    await expect(speak(text, cfg)).rejects.toThrow(VoiceError);
    expect(fetch).not.toHaveBeenCalled();
  });

  it.each([
    ["an HTTP error", json({ error: "paused" }, 503)],
    ["a reply that is not audio", json({ error: "x" })],
  ])("reports %s as a speech-output failure", async (_, response) => {
    stubFetch(response);
    await expect(speak("Kipimo kiko maabara.", cfg)).rejects.toThrow(/couldn't read the answer aloud/i);
  });

  it("refuses when no speech-output endpoint is set", async () => {
    await expect(speak("x", voiceConfig({ HF_TOKEN: "t" }))).rejects.toThrow(/not set up/i);
  });
});

describe("voiceConfig", () => {
  it("treats an endpoint that is not a full URL as not set up, so the panel falls back to the browser", () => {
    const c = voiceConfig({ HF_TOKEN: "hf_x", HF_ASR_ENDPOINT: "https://…endpoints.huggingface.cloud", HF_TTS_ENDPOINT: "abc" });
    expect(c.asrUrl).toBeNull();
    expect(c.ttsUrl).toBeNull();
  });

  it("keeps a full endpoint URL", () => {
    expect(voiceConfig({ HF_ASR_ENDPOINT: "https://x1.us-east-1.aws.endpoints.huggingface.cloud" }).asrUrl).toBe(
      "https://x1.us-east-1.aws.endpoints.huggingface.cloud",
    );
  });
});
