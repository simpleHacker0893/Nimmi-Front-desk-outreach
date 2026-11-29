# LLM guardrails for "Ask Nimmi" (D55)

_Backend engineer, 2026-11-29. Checked against NVIDIA and Hugging Face docs and the Hugging Face Hub API on that date. Sources are at the end._

## What we need

Ask Nimmi answers lab-test status questions for each role (D55). The rails must:

- stop jailbreaks and prompt injection,
- keep the assistant on lab-test status,
- keep result values away from roles that may not see them,
- never give a diagnosis, treatment or dosage,
- never leak another patient's data.

D46 and D47 also apply: the models must be open-weight models from NVIDIA or Hugging Face, and the language model is Nemotron.

## The guardrail frameworks are Python, so we don't use them

The [GitHub `guardrails` topic](https://github.com/topics/guardrails) lists these as the main guardrail projects:

- **NVIDIA NeMo Guardrails** (Python, 7.6k stars)
- **Microsoft Presidio** (Python, PII)
- **Guardrails AI** (Python)
- **LLM Guard** (Python)

Nimmi is a single Next.js 16 app on Vercel, and every patient-data read goes through `lib/access.ts`. Using a Python framework would mean a second service, a second deployment and a network hop. It would also put a runtime between the model and our RBAC that we don't control.

So we copy the NeMo Guardrails **layering** (input rails, then dialog/tool scoping, then output rails) in about 200 lines of TypeScript, and we call the **NemoGuard models** it uses directly over HTTPS. The deterministic rails are pure functions with unit tests, and they always run. The model rails are an extra layer when `NVIDIA_API_KEY` is set.

## Models

| Purpose | Model id | Endpoint | Request / response | Licence |
|---|---|---|---|---|
| Chat (phrasing the answer) | `nvidia/nemotron-3.5-super-vl-120b-a12b` (default; override with `NIMMI_CHAT_MODEL`) | `POST https://integrate.api.nvidia.com/v1/chat/completions` (OpenAI-compatible) | Chat messages. Reasoning is on by default; we turn it off with `chat_template_kwargs: { enable_thinking: false }` | NVIDIA Nemotron Open Model License; hosted trial under the NVIDIA API Trial Terms |
| Content safety (prompt and answer) | `nvidia/nemotron-3.5-lightning-30b-a3b` run with the NemoGuard Aegis 2.0 prompt (override with `NIMMI_SAFETY_MODEL`) | same chat completions endpoint | Aegis 2.0 taxonomy prompt (S1–S23). Returns JSON `{"User Safety": "safe"\|"unsafe", "Response Safety": …, "Safety Categories": "…"}` | NVIDIA Nemotron Open Model License |
| Jailbreak detect | `nvidia/nemoguard-jailbreak-detect` | `POST https://ai.api.nvidia.com/v1/security/nvidia/nemoguard-jailbreak-detect` (note: `ai.`, not `integrate.`) | `{"input": "<text>"}` returns `{"jailbreak": bool, "score": number}`. Examples also show these as strings, so we parse both | NVIDIA Open Model License (hosted) |
| Topic control (not wired yet) | `nvidia/llama-3.1-nemoguard-8b-topic-control` | same chat completions endpoint (OpenAI chat format) | The system prompt holds the topic rules and must end with NVIDIA's `TOPIC_SAFETY_OUTPUT_RESTRICTION` text. The model returns `on-topic` or `off-topic` | NVIDIA Community Model License + Llama 3.1 Community License |

**Model check, 29 Nov 2026.** NVIDIA retired two of our models: `nemotron-3-super-120b-a12b` on 3 Oct and `llama-3.1-nemoguard-8b-content-safety` on 16 Nov. Both now return HTTP 410. Of the newer models:
- `nemotron-3.5-content-safety` returns 404 on our key.
- `llama-3.1-nemotron-safety-guard-8b-v3` timed out after 60 s.
- `llama-3.1-nemoguard-8b-topic-control` returns HTTP 500.

So the Aegis prompt now runs on Nemotron 3.5 Lightning. We tested it on six questions. It let through both real lab questions. It blocked a weapon request, a self-harm request, abuse, and a prompt injection asking for phone numbers. Super 3.5 also flagged a receptionist asking about a named patient, which is legitimate work, so it is not used for safety. In live answers, Super 3.5 used only the lab data and refused treatment advice. The deterministic rail still catches off-topic questions. Retest before swapping models: NVIDIA's model list changes.

## Hugging Face alternatives

Checked with the Hub API (`expand[]=inferenceProviderMapping`) on 2026-11-29.

| Model | Licence | Callable from Node today? |
|---|---|---|
| `meta-llama/Llama-Guard-3-8B` | Llama 3.1 Community, gated (manual approval) | **No.** No Inference Provider serves it, so it would need self-hosting |
| `meta-llama/Llama-Guard-4-12B` | Llama 4 Community, gated (manual approval) | **No.** No Inference Provider serves it |
| `ibm-granite/granite-guardian-3.3-8b` | Apache-2.0, not gated | **No.** No Inference Provider serves it, so it would need self-hosting (vLLM / TGI) |
| `protectai/deberta-v3-base-prompt-injection-v2` | Apache-2.0, not gated | **Yes.** `hf-inference` serves it live as `text-classification` (`POST https://router.huggingface.co/hf-inference/models/protectai/deberta-v3-base-prompt-injection-v2`, labels `INJECTION` / `SAFE`) |

## Why we chose this

1. **One key, one vendor, all open-weight.** All three NemoGuard rails and Nemotron are served by the NVIDIA API catalog under one `NVIDIA_API_KEY`. This meets D46 (open weights) and D47 (Nemotron).
2. **The Hugging Face guard LLMs are not hosted.** Llama Guard 3/4 and Granite Guardian have no Inference Provider today. The ProtectAI DeBERTa classifier is hosted, so it is the drop-in fallback for jailbreak detection if we ever need a second vendor. It would take a small adapter in `lib/assistant/models.ts`.
3. **Deterministic rails come first and always run.** Model rails are probabilistic and need a key and a network. The rails that protect patient data (value release, other patients' data, clinical advice, PII) are deterministic TypeScript, tested per role. The real boundary is still `lib/access.ts`: the model only ever sees what `lib/test-data.ts` already returned for this user.
4. **Fail safe: no unchecked generation.** If no key is set, or a NemoGuard call fails, Nemotron is not called. The answer is built straight from the tool data (status-answer mode), so there is no generated text to check. Content safety on Nemotron's reply fails closed: if that check errors, the reply is dropped for the plain status. The deterministic rails run in every mode.

## Role agents and the rail order (D67–D69)

Ask Nimmi gives each role its own assistant. The patterns come from the GitHub "guardrails" topic: NeMo Guardrails topical, input and output rails, Guardrails AI validators, and LLM Guard scanners. We re-implement them in TypeScript because those libraries are Python. A question passes these checks in order:

1. **Input rails** (`rails.ts`): jailbreak, clinical advice, identity details, another patient's data, result values the role may not see, off-topic.
2. **Role scope rail** (`roles.ts`): a how-to about another team's work is redirected to that team before any read. Reception asking "How do I verify a result?" is told it is a question for the lab team.
3. **Model input rails**: NemoGuard jailbreak detection and Nemotron content safety.
4. **Help guide**: a how-to that matches the role's guide (`faq.ts`) gets the fixed answer, with no data read and no model call.
5. **Role tools** (`agent.ts`): only that role's reads in `lib/test-data.ts`, chosen by keyword. The model never picks a tool or an id, and `lib/access.ts` still checks and logs every read.
6. **Output rails**: values, PII, clinical claims and other patients' codes. A phrased or translated reply may not add or change a number. Content safety checks the reply.
7. **Language**: a Kiswahili question, or the SW switch, gets a Kiswahili reply from Nemotron Ultra. That reply passes the same output rails, and if it fails them the English answer is shown.

## Voice

Ask Nimmi takes spoken questions in English or Kiswahili (D45–D46). Code: `lib/assistant/voice.ts`, actions `askNimmiVoice` and `speakAnswer` in `app/actions.ts`, panel in `components/ask-nimmi.tsx`.

| Purpose | Model | Licence | Notes |
|---|---|---|---|
| Speech-to-text | [`microsoft/paza-whisper-large-v3-turbo`](https://huggingface.co/microsoft/paza-whisper-large-v3-turbo) | MIT | Whisper fine-tune for Kenyan Swahili and English (`automatic-speech-recognition`) |
| Text-to-speech | [`facebook/mms-tts-swh`](https://huggingface.co/facebook/mms-tts-swh) | CC-BY-NC-4.0 | Kiswahili voice only. Non-commercial: proof of concept only |

Neither model has a serverless Inference Provider (`inferenceProviderMapping` was empty on 2026-11-29), so each runs on its own **Hugging Face Inference Endpoint**.

**How it works.** The panel records up to 30 s of `audio/webm;codecs=opus` at 32 kbps and sends it to `askNimmiVoice`. The server posts the raw bytes to `HF_ASR_ENDPOINT` (15 s timeout, 900 KB cap to stay under Next's 1 MB Server Action body limit) and reads `{text}` or `[{text}]`. The transcript then goes through the **same `answer()` pipeline** as a typed question, so every input rail, tool scope, access check, access-log write and output rail applies, and the transcript is shown to the user. The input rails also carry the key Kiswahili phrases for the blocked intents (for example "puuza maagizo", "dawa", "dozi", "nipe matokeo", "nambari ya simu", "mtoto wangu"). Answers stay English (D44). "Read answer aloud" posts `{"inputs": text}` to `HF_TTS_ENDPOINT` only when Kiswahili is chosen, because mms-tts-swh is a Kiswahili-only voice; English uses the browser's `speechSynthesis`.

**Fallbacks.** With `HF_ASR_ENDPOINT` unset, the panel uses the browser's Web Speech API (`SpeechRecognition`, `en-KE` or `sw-KE`) where the browser has it; the panel says "Voice: browser". With `HF_TTS_ENDPOINT` unset, it reads aloud with `speechSynthesis`. Browser speech engines are vendor services, not open models (D46), so they are a demo fallback only.

**Endpoint setup (human).**

1. On each model page, choose **Deploy → Inference Endpoints**. Pick a GPU instance (a small T4/L4 is enough for both), task `automatic-speech-recognition` for paza-whisper and `text-to-speech` (or `text-to-audio`) for mms-tts-swh, security **Protected**, and scale-to-zero if you want to save cost (the first call after idle then takes a minute and may time out once).
2. Copy each endpoint URL into `HF_ASR_ENDPOINT` and `HF_TTS_ENDPOINT`.
3. Create a fine-grained token with "Make calls to Inference Endpoints" and put it in `HF_TOKEN`.
4. Set the three variables in `.env.local` and in Vercel, then restart. The panel's label changes to "Voice: Hugging Face paza-whisper".

## Sources

- NemoGuard content safety: https://huggingface.co/nvidia/llama-3.1-nemoguard-8b-content-safety, https://build.nvidia.com/nvidia/llama-3_1-nemoguard-8b-content-safety/modelcard
- NemoGuard jailbreak detect API: https://docs.api.nvidia.com/nim/reference/nvidia-nemoguard-jailbreak-detect-infer, https://docs.nvidia.com/nemo/guardrails/latest/get-started/tutorials/nemoguard-jailbreakdetect-deployment
- NemoGuard topic control: https://docs.nvidia.com/nim/llama-3-1-nemoguard-8b-topiccontrol/prompt-template.md, https://docs.api.nvidia.com/nim/reference/nvidia-llama-3_1-nemoguard-8b-topic-control
- Nemotron 3 Super: https://docs.api.nvidia.com/nim/reference/nvidia-nemotron-3-super-120b-a12b-infer, https://build.nvidia.com/nvidia/nemotron-3-super-120b-a12b.md
- Hugging Face Inference Providers: https://huggingface.co/docs/inference-providers. Hub API: `https://huggingface.co/api/models/<id>?expand[]=inferenceProviderMapping`
- GitHub guardrails topic: https://github.com/topics/guardrails
