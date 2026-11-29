// Voice fill (D74): turn what a clinician said into a form's fields for them to check. It never saves.
import { FORMULARY, parseLines, parseNursingNote, parseRegistration, parseReport, parseTriage } from "../care";
import { sameNumbers } from "./language";
import { chat, type Message, type ModelConfig } from "./models";

export type FillKind = "triage" | "nursing_note" | "doctor_report" | "prescription" | "registration";
export const FILL_KINDS: readonly FillKind[] = ["triage", "nursing_note", "doctor_report", "prescription", "registration"];

export type FillLine = { drug: string; dose: string; frequency: string; duration: string; instructions: string };
export type Fill = { fields: Record<string, string>; lines: FillLine[]; missed: string[]; fallback: boolean };

type Parse = (input: Record<string, unknown>) => { ok: boolean };
type Form = { parse: Parse; base: Record<string, unknown>; fields: Record<string, string>; freeText?: string; hint: string };

const VITALS = {
  temperatureC: "Temperature",
  systolic: "Blood pressure (systolic)",
  diastolic: "Blood pressure (diastolic)",
  pulse: "Pulse",
  spo2: "Oxygen saturation",
};
const VITALS_HINT = 'temperatureC (°C), systolic and diastolic (mmHg; "130 over 85" is 130 and 85), pulse, spo2 (oxygen %) as plain numbers';

// Each field is checked by the form's own parser: a valid base record with that one field swapped in.
const FORMS: Record<Exclude<FillKind, "prescription">, Form> = {
  triage: {
    parse: parseTriage,
    base: { complaint: "x", category: "queue" },
    fields: { complaint: "Main complaint", ...VITALS, weightKg: "Weight" },
    freeText: "complaint",
    hint: `complaint (the main complaint, short), ${VITALS_HINT}, weightKg`,
  },
  nursing_note: {
    parse: (i) => parseNursingNote(i),
    base: { note: "x" },
    fields: { note: "Note", ...VITALS },
    freeText: "note",
    hint: `note (the patient's state, as said), ${VITALS_HINT}`,
  },
  doctor_report: {
    parse: parseReport,
    base: { patientSummary: "x", clinicalNote: "x" },
    fields: { patientSummary: "Summary for the patient", clinicalNote: "Clinical note" },
    freeText: "clinicalNote",
    hint: "patientSummary (plain words for the patient), clinicalNote (for clinicians)",
  },
  registration: {
    parse: parseRegistration,
    base: { name: "Test Patient", ageYears: "30", sex: "female", phone: "0712345678" },
    fields: { name: "Full name", phone: "Mobile number", dateOfBirth: "Date of birth", ageYears: "Age", sex: "Sex" },
    hint: 'name, phone, dateOfBirth (YYYY-MM-DD, only if the full date was said), ageYears, sex ("female", "male" or "other")',
  },
};

const LINE_LABEL: Record<Exclude<keyof FillLine, "drug">, string> = { dose: "dose", frequency: "how often", duration: "for how long", instructions: "instructions" };
const PRESCRIPTION_HINT = `lines: a list of medicines, each with drug (one of: ${FORMULARY.map((d) => d.drug).join(", ")}; or the name as said), dose (the amount each time, like "one capsule"; never the strength such as "500 mg"), frequency, duration, instructions (for the patient)`;

function prompt(kind: FillKind): string {
  return [
    "You fill in a hospital form from what a nurse or doctor said. The speech may be English, Kiswahili or a mix.",
    "Reply with one JSON object only, no other text.",
    `Keys: ${kind === "prescription" ? PRESCRIPTION_HINT : FORMS[kind].hint}.`,
    "Extract only what was said. Never invent, guess or calculate a value: leave out any key that was not said.",
    "In text fields, write numbers exactly as they were said.",
    "Keep text fields in the same language the speaker used. Do not translate.",
  ].join("\n");
}

// Spoken Kiswahili often uses a decimal comma (38,5); spoken phone numbers come in groups (0712 345 678).
const decimalPoint = (s: string) => s.replace(/(\d),(\d)/g, "$1.$2");
const joinDigitGroups = (s: string) => s.replace(/(\d)[\s-]+(?=\d)/g, "$1");

/** The guardrail: every number in a value must have been said. Names must have been said word for word. */
function wasSaid(key: string, value: string, said: string): boolean {
  if (key === "name") return value.toLowerCase().split(/\s+/).every((w) => said.toLowerCase().includes(w));
  if (key === "phone") return sameNumbers(joinDigitGroups(said), value.replace(/\D/g, ""));
  // The month is usually said as a word, so only the year and the day are checked.
  if (key === "dateOfBirth") return /^\d{4}-\d{2}-\d{2}$/.test(value) && sameNumbers(said, `${value.slice(0, 4)} ${Number(value.slice(8))}`);
  return sameNumbers(decimalPoint(said), value);
}

const asText = (v: unknown) => (typeof v === "string" || typeof v === "number" ? String(v).trim() : "");

function readJson(reply: string): Record<string, unknown> | null {
  const json = reply.match(/\{[\s\S]*\}/)?.[0];
  try {
    const value = json && JSON.parse(json);
    return value && typeof value === "object" && !Array.isArray(value) ? value : null;
  } catch {
    return null;
  }
}

function fillForm(form: Form, raw: Record<string, unknown>, said: string): Fill {
  const fields: Record<string, string> = {};
  const missed: string[] = [];
  for (const [key, label] of Object.entries(form.fields)) {
    const text = asText(raw[key]);
    // Measurements only: in text fields a comma between digits may be a thousands separator.
    const value = key in VITALS || key === "weightKg" || key === "ageYears" ? decimalPoint(text) : text;
    if (!value) continue;
    if (wasSaid(key, value, said) && form.parse({ ...form.base, [key]: value }).ok) fields[key] = value;
    else missed.push(label);
  }
  return { fields, lines: [], missed, fallback: false };
}

function fillPrescription(raw: Record<string, unknown>, said: string): Fill {
  const lines: FillLine[] = [];
  const missed: string[] = [];
  for (const r of Array.isArray(raw.lines) ? (raw.lines as Record<string, unknown>[]).slice(0, 10) : []) {
    const name = asText(r?.drug);
    const known = FORMULARY.find((d) => d.drug.toLowerCase() === name.toLowerCase());
    if (!known) {
      if (name) missed.push(`${name} (not in the formulary)`);
      continue;
    }
    const line: FillLine = { drug: known.drug, dose: "", frequency: "", duration: "", instructions: "" };
    for (const key of Object.keys(LINE_LABEL) as (keyof typeof LINE_LABEL)[]) {
      const value = asText(r?.[key]).slice(0, 300);
      if (value && wasSaid(key, value, said)) line[key] = value;
    }
    lines.push(line);
    if (!parseLines([{ ...line, strength: known.strength }]).ok) {
      const gaps = (Object.keys(LINE_LABEL) as (keyof typeof LINE_LABEL)[]).filter((k) => !line[k]).map((k) => LINE_LABEL[k]);
      missed.push(`${known.drug}: ${gaps.join(", ")}`);
    }
  }
  return { fields: {}, lines, missed, fallback: false };
}

/** Without a model (no key, an error, an unreadable reply) the words go into the form's free-text field. */
function fallback(kind: FillKind, said: string): Fill {
  const key = kind === "prescription" ? undefined : FORMS[kind].freeText;
  return { fields: key ? { [key]: said } : {}, lines: [], missed: [], fallback: true };
}

export async function extractFields(
  kind: FillKind,
  transcript: string,
  cfg: ModelConfig,
  ask: (messages: Message[], cfg: ModelConfig) => Promise<string> = chat,
): Promise<Fill> {
  const said = transcript.trim();
  if (!cfg.apiKey) return fallback(kind, said);
  let raw: Record<string, unknown> | null = null;
  try {
    raw = readJson(await ask([{ role: "system", content: prompt(kind) }, { role: "user", content: `<speech>${said}</speech>` }], cfg));
  } catch (error) {
    console.error("voice fill extraction failed", error instanceof Error ? error.message : error); // never the transcript
  }
  if (!raw) return fallback(kind, said);
  return kind === "prescription" ? fillPrescription(raw, said) : fillForm(FORMS[kind], raw, said);
}
