// Speech on Hugging Face Inference Endpoints (D45–D46). Research: docs/research/llm-guardrails.md#voice.
import "server-only";

export type VoiceConfig = { token: string | null; asrUrl: string | null; ttsUrl: string | null };

export function voiceConfig(env: Record<string, string | undefined> = process.env): VoiceConfig {
  return { token: env.HF_TOKEN || null, asrUrl: endpoint(env.HF_ASR_ENDPOINT), ttsUrl: endpoint(env.HF_TTS_ENDPOINT) };
}

// A URL copied from the shortened text in the Hugging Face console contains "…"; treat it as unset so the browser takes over.
function endpoint(url: string | undefined): string | null {
  return url && /^https:\/\/[a-z0-9.-]+(\/\S*)?$/i.test(url) ? url : null;
}

/** A voice failure whose message is safe to show the user. */
export class VoiceError extends Error {}

// Under Next's 1 MB Server Action body limit. The panel records 32 kbps opus and stops at 30 s (~120 KB).
export const MAX_AUDIO_BYTES = 900_000;

export async function transcribe(audio: Blob | ArrayBuffer, mime: string, cfg: VoiceConfig): Promise<string> {
  const size = audio instanceof Blob ? audio.size : audio.byteLength;
  if (size === 0) throw new VoiceError("No audio was recorded. Try again.");
  if (size > MAX_AUDIO_BYTES) throw new VoiceError("That recording is too long. Keep it under 30 seconds.");
  if (!mime.startsWith("audio/")) throw new VoiceError("That file is not audio.");
  if (!cfg.asrUrl) throw new VoiceError("Voice input is not set up on the server.");
  try {
    const res = await post(cfg.asrUrl, audio, mime, cfg);
    const out = (await res.json()) as { text?: string } | { text?: string }[];
    const text = (Array.isArray(out) ? out[0] : out)?.text;
    if (typeof text !== "string") throw new Error("No text in the reply");
    return text.trim();
  } catch (cause) {
    throw new VoiceError("Nimmi couldn't understand the recording. Try again, or type your question.", { cause });
  }
}

/** Returns a data URL the browser can play. */
export async function speak(text: string, cfg: VoiceConfig): Promise<string> {
  if (!text.trim() || text.length > 1000) throw new VoiceError("There is no short answer to read aloud.");
  if (!cfg.ttsUrl) throw new VoiceError("Voice output is not set up on the server.");
  try {
    const res = await post(cfg.ttsUrl, JSON.stringify({ inputs: text }), "application/json", cfg);
    const type = res.headers.get("content-type") ?? "";
    if (!type.startsWith("audio/")) throw new Error(`Not audio: ${type}`);
    return `data:${type};base64,${Buffer.from(await res.arrayBuffer()).toString("base64")}`;
  } catch (cause) {
    throw new VoiceError("Nimmi couldn't read the answer aloud. Try again.", { cause });
  }
}

async function post(url: string, body: BodyInit, type: string, cfg: VoiceConfig): Promise<Response> {
  const res = await fetch(url, {
    method: "POST",
    headers: { authorization: `Bearer ${cfg.token}`, "content-type": type },
    body,
    signal: AbortSignal.timeout(15_000),
  });
  if (!res.ok) throw new Error(`Hugging Face endpoint ${res.status}`);
  return res;
}
