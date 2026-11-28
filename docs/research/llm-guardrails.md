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
| Chat (phrasing the answer) | `nvidia/nemotron-3-super-120b-a12b` (default; override with `NIMMI_CHAT_MODEL`) | `POST https://integrate.api.nvidia.com/v1/chat/completions` (OpenAI-compatible) | Chat messages. Reasoning is on by default; we turn it off with `chat_template_kwargs: { enable_thinking: false }` | NVIDIA Nemotron Open Model License; hosted trial under the NVIDIA API Trial Terms |
| Content safety (prompt and answer) | `nvidia/llama-3.1-nemoguard-8b-content-safety` (override with `NIMMI_SAFETY_MODEL`) | same chat completions endpoint | Aegis 2.0 taxonomy prompt (S1–S23). Returns JSON `{"User Safety": "safe"\|"unsafe", "Response Safety": …, "Safety Categories": "…"}` | NVIDIA Open Model License + Llama 3.1 Community License |
| Jailbreak detect | `nvidia/nemoguard-jailbreak-detect` | `POST https://ai.api.nvidia.com/v1/security/nvidia/nemoguard-jailbreak-detect` (note: `ai.`, not `integrate.`) | `{"input": "<text>"}` returns `{"jailbreak": bool, "score": number}`. Examples also show these as strings, so we parse both | NVIDIA Open Model License (hosted) |
| Topic control (not wired yet) | `nvidia/llama-3.1-nemoguard-8b-topic-control` | same chat completions endpoint (OpenAI chat format) | The system prompt holds the topic rules and must end with NVIDIA's `TOPIC_SAFETY_OUTPUT_RESTRICTION` text. The model returns `on-topic` or `off-topic` | NVIDIA Community Model License + Llama 3.1 Community License |

Newer, but not used: `nvidia/llama-3.1-nemotron-safety-guard-8b-v3` is a multilingual content-safety model. It is a candidate for the Kiswahili voice phase (D45).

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

## Sources

- NemoGuard content safety: https://huggingface.co/nvidia/llama-3.1-nemoguard-8b-content-safety, https://build.nvidia.com/nvidia/llama-3_1-nemoguard-8b-content-safety/modelcard
- NemoGuard jailbreak detect API: https://docs.api.nvidia.com/nim/reference/nvidia-nemoguard-jailbreak-detect-infer, https://docs.nvidia.com/nemo/guardrails/latest/get-started/tutorials/nemoguard-jailbreakdetect-deployment
- NemoGuard topic control: https://docs.nvidia.com/nim/llama-3-1-nemoguard-8b-topiccontrol/prompt-template.md, https://docs.api.nvidia.com/nim/reference/nvidia-llama-3_1-nemoguard-8b-topic-control
- Nemotron 3 Super: https://docs.api.nvidia.com/nim/reference/nvidia-nemotron-3-super-120b-a12b-infer, https://build.nvidia.com/nvidia/nemotron-3-super-120b-a12b.md
- Hugging Face Inference Providers: https://huggingface.co/docs/inference-providers. Hub API: `https://huggingface.co/api/models/<id>?expand[]=inferenceProviderMapping`
- GitHub guardrails topic: https://github.com/topics/guardrails
