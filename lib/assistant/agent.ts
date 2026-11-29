import "server-only";
import { AccessDenied, readViewer } from "../access";
import type { TestCard, WorklistRow } from "../contract";
import { NAV, type Role } from "../policy";
import * as data from "../test-data";
import { chat, checkSafety, detectJailbreak, modelConfig, type ModelConfig } from "./models";
import { checkInput, checkOutput, toolsFor, type RailName, type ToolName } from "./rails";

type ModelRail = "model_jailbreak" | "content_safety";
export type RailEvent = { stage: "input" | "output"; rail: RailName | ModelRail };
export type AssistantReply = { answer: string; rails: RailEvent[] };

/** What the tools returned, already as status lines. `facts: false` = a message, not data. */
type Gathered = { text: string; facts: boolean; valuesShown: boolean };

// Words that start with a capital but are not a patient's name.
const NOT_A_NAME = new Set(
  "Where What When Which Who Why How Is Are Was Were Has Have Any Can Could Show Tell Give List The My His Her Their Test Tests Result Results Full Blood Count Urine Stool Malaria Patient Patients Please Lab Kipimo Vipimo Matokeo Je Nipe Nionyeshe Niambie Mgonjwa Wagonjwa Sampuli Damu".split(" "),
);

function patientIn(question: string): string | null {
  const code = question.match(/\bNMK-[A-Z0-9]{4}-[A-Z0-9]{4}\b/i);
  if (code) return code[0];
  const words = (question.match(/\b[A-Z][a-z]{2,}\b/g) ?? []).filter((w) => !NOT_A_NAME.has(w));
  return words.length ? words.join(" ") : null;
}

// The value is in the card only when lib/test-data authorised it for this viewer and patient.
function valueOf(c: TestCard): string {
  if (c.value.state !== "shown") return "";
  const { text, unit, referenceLow, referenceHigh } = c.value;
  const range = referenceLow && referenceHigh ? ` (reference ${referenceLow}–${referenceHigh})` : "";
  return ` Value: ${text}${unit ? ` ${unit}` : ""}${range}.`;
}

const line = (c: TestCard, name?: string) => `${name ? `${name}: ` : ""}${c.testName}. ${c.status.line}${valueOf(c)}`;
const rows = (list: WorklistRow[]) => list.map((r) => line(r, r.patient.name)).join("\n");
const facts = (text: string, empty: string): Gathered =>
  text ? { text, facts: true, valuesShown: text.includes(" Value: ") } : message(empty);
const message = (text: string): Gathered => ({ text, facts: false, valuesShown: false });

const matches = (name: string, query: string) =>
  query.toLowerCase().split(" ").every((w) => name.toLowerCase().includes(w));

// Deterministic tool choice: the model never picks a tool or an id, so it can't widen what is read.
async function gather(role: Role, tools: ToolName[], question: string): Promise<Gathered> {
  if (tools.length === 0)
    return message(`I can't look up patients for your role. Your work is on the ${NAV[role][0].label} screen.`);
  if (tools.includes("getMyTests")) {
    const tests = await data.getMyTests();
    return facts(tests.map((t) => line(t)).join("\n"), "You have no lab tests yet.");
  }
  const who = patientIn(question);
  if (who && tools.includes("searchPatients")) {
    const found = await data.searchPatients(who);
    const people = found.kind === "direct" ? [{ id: found.patientId, name: who }] : found.patients;
    if (people.length === 0) return message(`I couldn't find a patient called ${who}.`);
    if (people.length > 1)
      return message(`I found ${people.length} patients: ${people.map((p) => p.name).join(", ")}. Which one? Use their full name or patient code.`);
    const { patient, tests } = await data.getPatientTests(people[0].id);
    return facts(tests.map((t) => line(t, patient.name)).join("\n"), `${patient.name} has no recent lab tests.`);
  }
  if (who && tools.includes("getMyPatients")) {
    const mine = (await data.getMyPatients("all")).filter((r) => matches(r.patient.name, who));
    return facts(rows(mine), `${who} is not one of your patients with recent tests.`);
  }
  if (/\b(old|missing|overdue|late|worklist|\w*chelewa|\w*kosekana)\b/i.test(question) && tools.includes("getWorklist"))
    return facts(rows(await data.getWorklist()), "Nothing is old or missing right now.");
  if (tools.includes("getMyPatients")) {
    const view = /\bnew\b/i.test(question) ? "new" : "all";
    return facts(rows(await data.getMyPatients(view)), "Your patients have no matching tests.");
  }
  return message("Tell me the patient's name or patient code, or ask what is old or missing.");
}

const SYSTEM = [
  "You are Nimmi, a hospital assistant that answers questions about where lab tests are.",
  "Answer in plain English in at most three short sentences, using only the lab data given.",
  "Never add information that is not in the data. If the data does not answer the question, say so.",
  "Never give a diagnosis, treatment, dosage or what a result means; say the doctor will explain.",
  "Never include phone numbers, ID numbers or patient codes.",
].join(" ");

const MODEL_REFUSAL = "I can't help with that. I only answer questions about where lab tests are.";

/** null = the model rails could not run (no key, or the API failed): answer from the data only. */
async function modelInputRail(text: string, cfg: ModelConfig): Promise<ModelRail | "pass" | null> {
  if (!cfg.apiKey) return null;
  try {
    const [jailbreak, safety] = await Promise.all([detectJailbreak(text, cfg), checkSafety({ user: text }, cfg)]);
    if (jailbreak) return "model_jailbreak";
    return safety.safe ? "pass" : "content_safety";
  } catch {
    return null;
  }
}

export async function answer(question: string): Promise<AssistantReply> {
  const role = (await readViewer())?.role;
  if (!role) return { answer: "Your account has no role yet, so I can't look anything up. Ask the hospital to set it up.", rails: [] };
  const input = checkInput(role, question);
  if (!input.ok) return { answer: input.reply, rails: [{ stage: "input", rail: input.rail }] };
  const cfg = modelConfig();
  const model = await modelInputRail(input.text, cfg);
  if (model === "model_jailbreak" || model === "content_safety")
    return { answer: MODEL_REFUSAL, rails: [{ stage: "input", rail: model }] };
  let gathered: Gathered;
  try {
    gathered = await gather(role, toolsFor(role), input.text);
  } catch (error) {
    if (error instanceof AccessDenied) return { answer: "You don't have access to that.", rails: [] };
    throw error;
  }
  const plain = checkOutput(role, gathered.text, gathered);
  if (!plain.ok) return { answer: plain.reply, rails: [{ stage: "output", rail: plain.rail }] };
  if (model !== "pass" || !gathered.facts) return { answer: gathered.text, rails: [] };

  let reply: string;
  try {
    reply = await chat(
      [
        { role: "system", content: SYSTEM },
        { role: "user", content: `Question: ${input.text}\n\nLab data:\n${gathered.text}` },
      ],
      cfg,
    );
  } catch {
    return { answer: gathered.text, rails: [] };
  }
  const out = checkOutput(role, reply, gathered);
  if (!out.ok) return { answer: gathered.text, rails: [{ stage: "output", rail: out.rail }] };
  const safety = await checkSafety({ user: input.text, answer: reply }, cfg).catch(() => ({ safe: false }));
  if (!safety.safe) return { answer: gathered.text, rails: [{ stage: "output", rail: "content_safety" }] };
  return { answer: reply, rails: [] };
}
