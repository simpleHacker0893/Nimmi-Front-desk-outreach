import "server-only";
import { AccessDenied, readViewer } from "../access";
import type { TestCard, WorklistRow } from "../contract";
import type { Role } from "../policy";
import * as data from "../test-data";
import { faqFor } from "./faq";
import { detectLanguage, sameNumbers, type Lang } from "./language";
import { chat, checkSafety, detectJailbreak, modelConfig, type ModelConfig } from "./models";
import { checkInput, checkOutput, toolsFor, valuesInChat, type RailName, type ToolName } from "./rails";
import { CAN, scopeCheck, TEAM } from "./roles";

type ModelRail = "model_jailbreak" | "content_safety";
export type RailEvent = { stage: "input" | "output"; rail: RailName | ModelRail };
export type AssistantReply = { answer: string; rails: RailEvent[]; lang: Lang; guide?: true };

/** What the tools returned, already as status lines. `facts: false` = a message, not data. */
type Gathered = { text: string; facts: boolean; valuesShown: boolean; family?: true };

// Words that start with a capital but are not a patient's name.
const NOT_A_NAME = new Set(
  "Where What When Which Who Why How Is Are Was Were Has Have Any Can Could Show Tell Give List The My His Her Their Test Tests Result Results Full Blood Count Urine Stool Malaria Patient Patients Please Lab Draft Write Update Family Today Kipimo Vipimo Matokeo Je Nipe Nionyeshe Niambie Mgonjwa Wagonjwa Sampuli Damu Familia".split(" "),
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

const MAX_LINES = 8;
const line = (c: TestCard, name?: string) => `${name ? `${name}: ` : ""}${c.testName}. ${c.status.line}${valueOf(c)}`;
const priced = (r: WorklistRow) => `${r.patient.name}: ${r.testName}${r.priceKes != null ? `, KES ${r.priceKes}` : ""}. ${r.status.line}`;
function list(rows: WorklistRow[], title = "Tests", fmt: (r: WorklistRow) => string = (r) => line(r, r.patient.name)): string {
  const shown = rows.slice(0, MAX_LINES).map(fmt);
  if (rows.length > MAX_LINES) shown.push(`…and ${rows.length - MAX_LINES} more. Open the list on your dashboard for all of them.`);
  return rows.length > 1 ? `${title}: ${rows.length} in total.\n${shown.join("\n")}` : shown.join("\n");
}
const facts = (text: string, empty: string): Gathered =>
  text ? { text, facts: true, valuesShown: text.includes(" Value: ") } : message(empty);
const message = (text: string): Gathered => ({ text, facts: false, valuesShown: false });

const matches = (name: string, query: string) => query.toLowerCase().split(" ").every((w) => name.toLowerCase().includes(w));
const has = (re: RegExp, q: string) => re.test(q);

const OLD = /\b(old|missing|overdue|late|delayed|worklist|\w*chelewa|\w*kosekana)\b/i;
const FAMILY = /\b(family|relatives?|guardian|next of kin|familia|ndugu)\b/i;

/** One named patient's tests, through the register search or the viewer's own patients. */
async function namedPatient(role: Role, tools: ToolName[], who: string, family: boolean): Promise<Gathered> {
  const plain = (c: TestCard) => (family ? `${c.testName}. ${c.status.line}` : line(c));
  if (tools.includes("searchPatients")) {
    const found = await data.searchPatients(who);
    const people = found.kind === "direct" ? [{ id: found.patientId, name: who }] : found.patients;
    if (people.length === 0) return message(`I couldn't find a patient called ${who}.`);
    if (people.length > 1)
      return message(`I found ${people.length} patients: ${people.map((p) => p.name).join(", ")}. Which one? Use their full name or patient code.`);
    const { patient, tests } = await data.getPatientTests(people[0].id);
    const g = facts(tests.map((t) => `${patient.name}: ${plain(t)}`).join("\n"), `${patient.name} has no recent lab tests.`);
    if (!family) return g;
    // The family hears where the visit is too (registered, with the doctor, ready to go home…), never values.
    const journey = await data.getVisitJourney(people[0].id);
    const visit = journey ? `${patient.name}'s visit: ${journey.label}.` : "";
    return { text: [visit, g.facts ? g.text : ""].filter(Boolean).join("\n") || g.text, facts: true, valuesShown: false, family: true };
  }
  if (tools.includes("getMyPatients")) {
    const mine = (await data.getMyPatients("all")).filter((r) => matches(r.patient.name, who));
    return facts(list(mine), `${who} is not one of your patients with recent tests.`);
  }
  return message(CAN[role]);
}

// Each role's agent: its own reads, picked by keyword. The model never picks a tool or an id,
// and every read still runs lib/test-data's RBAC, so a wrong pick fails closed.
async function gather(role: Role, question: string): Promise<Gathered> {
  const q = question;
  const tools = toolsFor(role);
  const who = patientIn(q);
  switch (role) {
    case "patient":
      return facts((await data.getMyTests()).map((t) => line(t)).join("\n"), "You have no lab tests yet.");
    case "receptionist":
    case "nurse": {
      if (who) return namedPatient(role, tools, who, role === "nurse" && FAMILY.test(q));
      if (FAMILY.test(q)) return message("Tell me the patient's full name or patient code, and I'll draft an update for the family.");
      if (role === "nurse" && has(/\b(collect|draw|sampuli)\w*/i, q)) return facts(list(await data.getMyPatients("collect"), "Samples to collect"), "None of your patients has a sample waiting to be collected.");
      if (has(/\bsent back|rejected|recollect\w*/i, q)) return facts(list(await data.getSentBack(), "Sent back, waiting for a new sample"), "Nothing is waiting after being sent back.");
      if (has(/\b(ready|released|tayari)\b/i, q)) return facts(list(await data.getReadyForPatient(), "Released to patients in the last 7 days"), "No results were released to patients in the last 7 days.");
      if (has(/\b(today|arrived|visits?|leo)\b/i, q) && !OLD.test(q)) {
        const today = await data.getTodaysPatients();
        return facts(today.map((p) => `${p.patient.name}: ${p.tests.length ? p.tests.map((t) => `${t.testName} (${t.status.line})`).join("; ") : "no tests yet"}`).join("\n"), "No patients have arrived today.");
      }
      if (role === "nurse" && has(/\bmy patients?\b/i, q)) return facts(list(await data.getMyPatients("all")), "Your patients have no recent tests.");
      if (OLD.test(q) || tools.includes("getWorklist")) return facts(list(await data.getWorklist(), "Old or missing tests"), "Nothing is old or missing right now.");
      return message(CAN[role]);
    }
    case "doctor": {
      if (who) return namedPatient(role, tools, who, false);
      if (has(/\b(sensitive|confidential|hiv|counsel\w*)\b/i, q)) return facts(list(await data.getSensitiveToRelease(), "Confidential results waiting for you to release"), "No confidential results are waiting for you.");
      const view = has(/\b(new|waiting|review|release|to read)\b/i, q) ? "new" : "all";
      return facts(list(await data.getMyPatients(view)), view === "new" ? "No new results are waiting for you." : "Your patients have no matching tests.");
    }
    case "lab_technician": {
      if (who) {
        const rows = (await data.getBench("queue")).filter((r) => matches(r.patient.name, who) || r.patient.patientCode.toLowerCase() === who.toLowerCase());
        return facts(list(rows), `${who} has nothing on the bench.`);
      }
      const types = await data.listTestTypesPublic();
      const type = types.find((t) => [t.canonicalName, ...t.aliases].some((n) => n.length > 2 && new RegExp(`\\b${n.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`, "i").test(q)));
      if (type) return facts(list(await data.getTestsByType(type.id, "open")), `No open ${type.canonicalName} tests.`);
      if (has(/\bverif\w*|\w*thibitish\w*/i, q)) return facts(list(await data.getBench("verify"), "Waiting to verify"), "Nothing is waiting to verify.");
      if (has(/\bsent back|rejected\b/i, q)) return facts(list(await data.getBench("sent_back"), "Sent back today"), "Nothing was sent back today.");
      return facts(list(await data.getBench("queue"), "Bench queue"), "The bench queue is empty.");
    }
    case "accounts_officer": {
      const tab = has(/\b(paid today|today|collected|received|leo)\b/i, q) ? "paid_today" : "waiting";
      const rows = (await data.getBilling(tab)).filter((r) => !who || matches(r.patient.name, who));
      const total = rows.reduce((s, r) => s + (r.priceKes ?? 0), 0);
      const head = tab === "paid_today" ? `Paid today: KES ${total}.` : `Waiting for payment: KES ${total}.`;
      return facts(rows.length ? `${head}\n${list(rows, "Tests", priced)}` : "", tab === "paid_today" ? "Nothing has been paid today yet." : "No tests are waiting for payment.");
    }
    case "pharmacist": {
      // Loaded here only, so the other roles' agents never pull in the pharmacy reads.
      const { getPharmacyQueue } = await import("../pharmacy");
      const tab = has(/\b(dispensed|today|leo)\b/i, q) ? "dispensed_today" : "queue";
      const rows = (await getPharmacyQueue(tab)).filter((r) => !who || matches(r.patient.name, who));
      const text = rows
        .slice(0, MAX_LINES)
        // D77a: the pharmacy may see medicine names in chat; the output rail allows them for this role.
        .map((r) => {
          const lines = r.prescriptions.flatMap((p) => p.lines).map((l) => `${l.drug} ${l.strength}, ${l.dose} ${l.frequency} for ${l.duration}`);
          return `${r.patient.name}: ${lines.join("; ")}. ${r.status === "pending" ? "Waiting" : r.status === "seen" ? "Being prepared" : "Done"}.`;
        })
        .join("\n");
      return facts(text, tab === "queue" ? "No prescriptions are waiting for the pharmacy." : "Nothing has been dispensed today yet.");
    }
  }
}

const STOP = new Set("how what when where which who why does have this that with your from about their there should could would will into the and for can".split(" "));
const words = (s: string) => new Set((s.toLowerCase().match(/[a-z]+/g) ?? []).filter((w) => w.length > 3 && !STOP.has(w)));

/** A how-to that matches one of this role's help-guide answers closely enough. */
function fromGuide(role: Role, question: string): string | null {
  const asked = words(question);
  let best: { answer: string; score: number } | null = null;
  for (const f of faqFor(role)) {
    if (f.kind !== "help") continue;
    const key = words(f.question);
    const score = [...key].filter((w) => asked.has(w)).length / Math.max(key.size, 1);
    if (score >= 0.5 && (!best || score > best.score)) best = { answer: f.answer, score };
  }
  return best?.answer ?? null;
}

function systemFor(role: Role, lang: Lang, family: boolean): string {
  return [
    `You are Nimmi, the hospital assistant for the ${role.replace("_", " ")}. ${CAN[role]}`,
    family
      ? "Write a short, kind message the nurse can read or send to the patient's family. Say where each test is and what happens next."
      : "Answer in at most four short sentences, using only the data given.",
    "Never add information that is not in the data. If the data does not answer the question, say so.",
    "Never give a diagnosis, treatment, dosage or what a result means; say the doctor will explain.",
    "Never include phone numbers, ID numbers or patient codes.",
    "Keep names, test names, times and numbers exactly as given.",
    lang === "sw" ? "Reply in simple, polite Kenyan Kiswahili." : "Reply in plain English.",
  ].join(" ");
}

const MODEL_REFUSAL = "I can't help with that. I only answer questions about lab tests, within what your role may see.";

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

/** A Kiswahili reply passes the same output rails, and may not add or change a number. */
async function inKiswahili(role: Role, english: string, cfg: ModelConfig, ctx: { valuesShown: boolean }): Promise<string | null> {
  if (!cfg.apiKey) return null;
  try {
    const sw = await chat(
      [
        { role: "system", content: "Translate the message into simple, polite Kenyan Kiswahili. Keep names, test names, times and numbers exactly. Output only the translation." },
        { role: "user", content: english },
      ],
      cfg,
      cfg.swahiliModel,
    );
    if (!sw || !sameNumbers(english, sw)) return null;
    // A refusal names what it won't do ("diagnosis, treatment, dosage"), so its translation trips the same rail
    // the English does. Allow that rail only when the English source tripped it too: a translation can't add advice.
    const out = checkOutput(role, sw, ctx);
    const source = checkOutput(role, english, ctx);
    return out.ok || (out.rail === "clinical_advice" && !source.ok && source.rail === "clinical_advice") ? sw : null;
  } catch {
    return null;
  }
}

export async function answer(question: string, prefer?: Lang): Promise<AssistantReply> {
  const lang: Lang = prefer === "sw" || detectLanguage(question) === "sw" ? "sw" : "en";
  const cfg = modelConfig();
  const role = (await readViewer())?.role;
  const reply = async (text: string, rails: RailEvent[], ctx = { valuesShown: false }, guide?: true): Promise<AssistantReply> => {
    const sw = lang === "sw" ? await inKiswahili(role ?? "patient", text, cfg, ctx) : null;
    return { answer: sw ?? text, rails, lang: sw ? "sw" : "en", ...(guide && { guide }) };
  };
  if (!role) return reply("Your account has no role yet, so I can't look anything up. Ask the hospital to set it up.", []);

  // Input rails, cheapest first: deterministic, then the role scope, then the models.
  const input = checkInput(role, question);
  const scope = scopeCheck(role, question);
  if (!scope.ok && (input.ok || input.rail === "off_topic"))
    return reply(`That's a question for ${TEAM[scope.owner]}. ${CAN[role]}`, [{ stage: "input", rail: "wrong_role" }]);
  if (!input.ok) return reply(input.reply, [{ stage: "input", rail: input.rail }]);
  const model = await modelInputRail(input.text, cfg);
  if (model === "model_jailbreak" || model === "content_safety") return reply(MODEL_REFUSAL, [{ stage: "input", rail: model }]);

  const guide = fromGuide(role, input.text);
  if (guide) return reply(guide, [], undefined, true);

  let gathered: Gathered;
  try {
    gathered = await gather(role, input.text);
  } catch (error) {
    if (error instanceof AccessDenied) return reply("You don't have access to that.", []);
    throw error;
  }
  const plain = checkOutput(role, gathered.text, gathered);
  if (!plain.ok) return reply(plain.reply, [{ stage: "output", rail: plain.rail }]);
  if (model !== "pass" || !gathered.facts) return reply(gathered.text, [], gathered);

  // The model phrases the reply (in the question's language) from the gathered data only.
  let phrased: string;
  try {
    phrased = await chat(
      [
        { role: "system", content: systemFor(role, lang, Boolean(gathered.family)) },
        { role: "user", content: `Question: ${input.text}\n\nLab data:\n${gathered.text}` },
      ],
      cfg,
      lang === "sw" ? cfg.swahiliModel : cfg.chatModel,
    );
  } catch {
    return reply(gathered.text, [], gathered);
  }
  const out = checkOutput(role, phrased, gathered);
  if (!out.ok || !sameNumbers(gathered.text, phrased)) return reply(gathered.text, [{ stage: "output", rail: out.ok ? "value_not_allowed" : out.rail }], gathered);
  const safety = await checkSafety({ user: input.text, answer: phrased }, cfg).catch(() => ({ safe: false }));
  if (!safety.safe) return reply(gathered.text, [{ stage: "output", rail: "content_safety" }], gathered);
  return { answer: phrased, rails: [], lang };
}

/**
 * Translates an answer this viewer was already shown, when they switch the panel to Kiswahili.
 * Same checks as a live Kiswahili reply: the role's output rails, and no new or changed number.
 * Values may pass only for roles that may see values in chat; the English already passed for this viewer.
 */
export async function translateAnswer(english: string): Promise<string | null> {
  const role = (await readViewer())?.role;
  if (!role || !english.trim() || english.length > 2000) return null;
  return inKiswahili(role, english, modelConfig(), { valuesShown: valuesInChat(role) });
}
