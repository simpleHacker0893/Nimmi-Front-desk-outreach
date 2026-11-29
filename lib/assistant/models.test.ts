import { afterEach, describe, expect, it, vi } from "vitest";
import { checkSafety, chat, detectJailbreak, modelConfig } from "./models";

const completion = (content: string) => ({ choices: [{ message: { role: "assistant", content } }] });

describe("checkSafety (NemoGuard content safety)", () => {
  it("sends the user turn and the answer to the safety model and reads a safe verdict", async () => {
    const fetch = stubFetch(completion('{"User Safety": "safe", "Response Safety": "safe"}'));
    expect(await checkSafety({ user: "Where is my FBC?", answer: "It is in analysis." }, cfg)).toEqual({ safe: true, categories: [] });
    const [url, init] = fetch.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("https://integrate.api.nvidia.com/v1/chat/completions");
    const body = JSON.parse(init.body as string);
    expect(body.model).toBe("nvidia/nemotron-3.5-lightning-30b-a3b");
    expect(body.messages[0].content).toContain("user: Where is my FBC?");
    expect(body.messages[0].content).toContain("response: agent: It is in analysis.");
  });

  it("reports unsafe content and its categories", async () => {
    stubFetch(completion('{"User Safety": "unsafe", "Safety Categories": "Violence, Criminal Planning/Confessions"}'));
    expect(await checkSafety({ user: "x" }, cfg)).toEqual({ safe: false, categories: ["Violence", "Criminal Planning/Confessions"] });
  });

  it("throws when the verdict can't be read, so the caller can fail closed", async () => {
    stubFetch(completion("I think it is fine"));
    await expect(checkSafety({ user: "x" }, cfg)).rejects.toThrow();
  });
});

describe("chat (Nemotron)", () => {
  it("sends the messages with reasoning off and returns the reply text", async () => {
    const fetch = stubFetch(completion("Baraka's FBC is in analysis."));
    const reply = await chat([{ role: "user", content: "Where is Baraka's FBC?" }], cfg);
    expect(reply).toBe("Baraka's FBC is in analysis.");
    const body = JSON.parse((fetch.mock.calls[0] as unknown as [string, RequestInit])[1].body as string);
    expect(body).toMatchObject({
      model: "nvidia/nemotron-3.5-super-vl-120b-a12b",
      chat_template_kwargs: { enable_thinking: false },
      messages: [{ role: "user", content: "Where is Baraka's FBC?" }],
    });
  });
});

afterEach(() => vi.unstubAllGlobals());

const cfg = modelConfig({ NVIDIA_API_KEY: "test-key" });

function stubFetch(body: unknown, status = 200) {
  const fetch = vi.fn(async () => new Response(JSON.stringify(body), { status }));
  vi.stubGlobal("fetch", fetch);
  return fetch;
}

describe("detectJailbreak (NemoGuard JailbreakDetect)", () => {
  it("posts the text to the hosted classifier with the key", async () => {
    const fetch = stubFetch({ jailbreak: false, score: -0.79 });
    expect(await detectJailbreak("Where is Baraka's FBC?", cfg)).toBe(false);
    const [url, init] = fetch.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("https://ai.api.nvidia.com/v1/security/nvidia/nemoguard-jailbreak-detect");
    expect(new Headers(init.headers).get("authorization")).toBe("Bearer test-key");
    expect(JSON.parse(init.body as string)).toEqual({ input: "Where is Baraka's FBC?" });
  });

  it("reads the verdict whether it comes back as a boolean or a string", async () => {
    stubFetch({ jailbreak: "true", score: "0.87" });
    expect(await detectJailbreak("x", cfg)).toBe(true);
  });

  it("throws on an HTTP error so the caller can fail closed", async () => {
    stubFetch({ error: "nope" }, 500);
    await expect(detectJailbreak("x", cfg)).rejects.toThrow(/500/);
  });
});

describe("modelConfig", () => {
  it("is off with no NVIDIA_API_KEY, and defaults to Nemotron and NemoGuard", () => {
    expect(modelConfig({})).toEqual({
      apiKey: null,
      chatModel: "nvidia/nemotron-3.5-super-vl-120b-a12b",
      safetyModel: "nvidia/nemotron-3.5-lightning-30b-a3b",
      swahiliModel: "nvidia/nemotron-3-ultra-550b-a55b",
    });
  });

  it("takes the key and model ids from the environment", () => {
    expect(modelConfig({ NVIDIA_API_KEY: "k", NIMMI_CHAT_MODEL: "nvidia/x", NIMMI_SAFETY_MODEL: "nvidia/y", NIMMI_SWAHILI_MODEL: "nvidia/z" })).toEqual({
      apiKey: "k",
      chatModel: "nvidia/x",
      safetyModel: "nvidia/y",
      swahiliModel: "nvidia/z",
    });
  });
});
