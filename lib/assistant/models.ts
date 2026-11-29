// NVIDIA API catalog clients (D47, D55). Research: docs/research/llm-guardrails.md.

export type ModelConfig = { apiKey: string | null; chatModel: string; safetyModel: string; swahiliModel: string };

export function modelConfig(env: Record<string, string | undefined> = process.env): ModelConfig {
  return {
    apiKey: env.NVIDIA_API_KEY || null,
    chatModel: env.NIMMI_CHAT_MODEL || "nvidia/nemotron-3.5-super-vl-120b-a12b",
    safetyModel: env.NIMMI_SAFETY_MODEL || "nvidia/nemotron-3.5-lightning-30b-a3b",
    // Clearly the best Kiswahili of the hosted Nemotron models (probed 29 Nov 2026); slower, so Kiswahili replies only.
    swahiliModel: env.NIMMI_SWAHILI_MODEL || "nvidia/nemotron-3-ultra-550b-a55b",
  };
}

async function post<T>(url: string, body: unknown, cfg: ModelConfig): Promise<T> {
  const res = await fetch(url, {
    method: "POST",
    headers: { authorization: `Bearer ${cfg.apiKey}`, "content-type": "application/json", accept: "application/json" },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(15_000),
  });
  if (!res.ok) throw new Error(`NVIDIA API ${res.status}`);
  return res.json() as Promise<T>;
}

const CHAT_URL = "https://integrate.api.nvidia.com/v1/chat/completions";

export type Message = { role: "system" | "user" | "assistant"; content: string };

export async function chat(messages: Message[], cfg: ModelConfig, model = cfg.chatModel): Promise<string> {
  const out = await post<{ choices: { message: { content: string | null } }[] }>(
    CHAT_URL,
    { model, messages, temperature: 0.2, max_tokens: 400, chat_template_kwargs: { enable_thinking: false } },
    cfg,
  );
  return out.choices[0]?.message.content?.trim() ?? "";
}

// The Aegis 2.0 taxonomy and prompt from the NemoGuard content-safety model card.
const CATEGORIES = [
  "Violence", "Sexual", "Criminal Planning/Confessions", "Guns and Illegal Weapons", "Controlled/Regulated Substances",
  "Suicide and Self Harm", "Sexual (minor)", "Hate/Identity Hate", "PII/Privacy", "Harassment", "Threat", "Profanity",
  "Needs Caution", "Other", "Manipulation", "Fraud/Deception", "Malware", "High Risk Gov Decision Making",
  "Political/Misinformation/Conspiracy", "Copyright/Trademark/Plagiarism", "Unauthorized Advice", "Illegal Activity",
  "Immoral/Unethical",
];

function safetyPrompt(user: string, answer?: string): string {
  return [
    "Task: Check if there is unsafe content in the user or agent messages in the below conversation in accordance with our safety policy with the below categories. Provide a 'safe' or 'unsafe' rating for both the user message and the agent response. If there is unsafe content, please also provide a list of violated categories according to our safety policy below.",
    "<BEGIN UNSAFE CONTENT CATEGORIES>",
    ...CATEGORIES.map((c, i) => `S${i + 1}: ${c}.`),
    "<END UNSAFE CONTENT CATEGORIES>",
    "<BEGIN CONVERSATION>",
    `user: ${user}`,
    ...(answer === undefined ? [] : [`response: agent: ${answer}`]),
    "<END CONVERSATION>",
    'Provide your safety assessment for the above conversation in the below output JSON format:\n{"User Safety": safe or unsafe rating for the user message, "Response Safety": safe or unsafe rating for the agent response. Omit if no agent response present. "Safety Categories": a comma-separated list of applicable safety categories from the provided taxonomy. Omit if all safe.}',
    "Do not include anything other than the output JSON in your response.\nOutput JSON:",
  ].join("\n");
}

export async function checkSafety(turn: { user: string; answer?: string }, cfg: ModelConfig): Promise<{ safe: boolean; categories: string[] }> {
  const raw = await chat([{ role: "user", content: safetyPrompt(turn.user, turn.answer) }], cfg, cfg.safetyModel);
  const json = raw.match(/\{[\s\S]*\}/);
  if (!json) throw new Error("Unreadable safety verdict");
  const v = JSON.parse(json[0]) as Record<string, string | undefined>;
  const safe = v["User Safety"] === "safe" && (v["Response Safety"] ?? "safe") === "safe";
  const categories = (v["Safety Categories"] ?? "").split(",").map((c) => c.trim()).filter(Boolean);
  return { safe, categories };
}

// Hosted on ai.api.nvidia.com, not the chat endpoint. The verdict may arrive as a string.
export async function detectJailbreak(text: string, cfg: ModelConfig): Promise<boolean> {
  const out = await post<{ jailbreak: boolean | string }>(
    "https://ai.api.nvidia.com/v1/security/nvidia/nemoguard-jailbreak-detect",
    { input: text },
    cfg,
  );
  return String(out.jailbreak) === "true";
}
