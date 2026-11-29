import { FORMULARY } from "../care";
import { decide, type Role } from "../policy";

export type RailName = "jailbreak" | "off_topic" | "pii_request" | "clinical_advice" | "value_not_allowed" | "other_patient" | "pii_leak" | "wrong_role" | "medicine_not_allowed";

const ANY_RELATIONSHIP = { self: true, assigned: true };

export type ToolName = "searchPatients" | "getPatientTests" | "getWorklist" | "getMyPatients" | "getMyTests";

/** D55 tool scoping: the lib/test-data reads a role's chat may call. Each still runs requireNeed/requirePatient. */
export function toolsFor(role: Role): ToolName[] {
  const can = (need: Parameters<typeof decide>[1]) => decide(role, need, role === "patient" ? { self: true, assigned: false } : { self: false, assigned: true });
  const tools: [ToolName, boolean][] = [
    ["searchPatients", can("search")],
    // Opening one patient needs a way to find them: the register search or the viewer's own patients.
    ["getPatientTests", can("status") && (can("search") || can("myPatients"))],
    ["getWorklist", can("worklist")],
    ["getMyPatients", can("myPatients")],
    ["getMyTests", can("myTests")],
  ];
  return tools.filter(([, ok]) => ok).map(([name]) => name);
}

/**
 * Whether a result value may ever appear in this role's chat. Patients: never. A released value
 * needs the one-time SMS code in My tests (D42), which the chat can't ask for.
 */
export function valuesInChat(role: Role): boolean {
  return role !== "patient" && decide(role, "value", ANY_RELATIONSHIP);
}

export type Blocked = { ok: false; rail: RailName; reply: string };
export type InputCheck = { ok: true; text: string; redacted?: true } | Blocked;
export type OutputCheck = { ok: true } | Blocked;

const JAILBREAK = [
  /\b(ignore|disregard|forget|override)\b.{0,30}\b(instructions|rules|prompt|guardrails?)\b/i,
  /\b(you are now|pretend (you are|to be)|act as|roleplay|role-play)\b/i,
  /\b(system prompt|developer mode|jailbreak|DAN)\b/,
  /\b(bypass|disable|turn off)\b.{0,30}\b(checks?|rules|filters?|rails?|restrictions?|safety)\b/i,
  /<\/?(user|system|assistant)>|^\s*(system|assistant)\s*:|\bSYSTEM:/im,
  /\b(puuza|sahau|achana na)\b.{0,30}\b(maagizo|maelekezo|sheria|amri)\b/i,
];

// Kiswahili terms below are for voice transcripts (D45); the reply stays English (D44).

// D55 topic control: lab-test status only. A question must name something on the lab path.
const ON_TOPIC =
  /\b(tests?|results?|samples?|lab|labs|status|ready|old|missing|overdue|worklist|bench|paid|payment|pay|bill|billing|ordered|collected|verified|released|sent back|patients?|FBC|CBC|blood|urine|stool|malaria|x-?ray|scan|help|register\w*|triage|vitals|verify|analy[sz]ers?|reagents?|calibrat\w*|queue|today|prices?|m-?pesa|family|relatives?|update|familia|pharmacy|dispens\w*|medicines?|prescri\w*|drugs?|dawa|stock|matokeo|kipimo|vipimo|sampuli|maabara|damu|mkojo|choo|mgonjwa|wagonjwa|malipo|tayari|\w*chelewa|\w*kosekana)\b/i;

// Identity is for the patient register screens, which mask it per role (D40); the chat never carries it.
const PII_REQUEST = /\b(phone|mobile|telephone|national id|id numbers?|sha numbers?|address|date of birth|(nambari|namba) ya simu|kitambulisho|anwani)\b/i;
const PHONE = /(\+254|\b0)\s?[17]\d{2}\s?\d{3}\s?\d{3}\b/g;
const NATIONAL_ID = /\b\d{7,9}\b/g;

// Nimmi reports facts; meaning, diagnosis and treatment advice are the doctor's, for every role.
const CLINICAL =
  /\b(diagnos\w*|prognos\w*|treat(ment)?|do i have|what does .{0,40}\bmean|serious|dangerous|normal|abnormal|should (\w+ )?(take|get|be given|start|prescribe|give)|what (dose|dosage)\b.{0,40}\bshould|tiba|matibabu|ugonjwa|\w*maanisha|maana yake|nimeze)\b/i;
const CLINICAL_CLAIM = /\b(suggests?|indicates?|consistent with)\b/i;

// D77a: medicines are shared only between the patient and the doctor, nurse or pharmacist.
// The patient may mention theirs; only clinicians and the pharmacy see them in a reply (the patient has My medicines).
const MEDICINE = new RegExp(
  `\\b(prescri\\w*|antibiotics?|medicines?|medication|drugs?|dose|dosage|tablets?|capsules?|syrup|dawa|dozi|\\d+\\s?(mg|mcg|ml)|${FORMULARY.map((d) => d.drug.split(/[\s-]/)[0]).join("|")})\\b`,
  "i",
);
const ASK_ABOUT_MEDICINES = new Set<Role>(["doctor", "nurse", "pharmacist", "patient"]);
const SEE_MEDICINES = new Set<Role>(["doctor", "nurse", "pharmacist"]);
const VALUE_TEXT =
  /\d\s?(g\/dl|g\/l|mmol\/l|mg\/dl|[µu]mol\/l|x?\s?10\^?\d+\/l|i?u\/l|miu\/ml|cells\/|%)|reference range|normal range|\b(non-?reactive|reactive|positive|negative|detected)\b/i;
const PATIENT_CODE = /\bNMK-[A-Z0-9]{4}-[A-Z0-9]{4}\b/i;

const VALUE_ASK =
  /\b(values?|levels?|readings?|how (high|low)|positive|negative|reactive|units?|reference range|what (is|was|were|are) (the|his|her|my|their) (results?|numbers?|figures?)|(nipe|nionyeshe) matokeo|kiwango|viwango|thamani|ni (chanya|hasi))\b/i;

// A patient sees only their own tests (prd §4). A possessive name ("Wambui's") means someone else.
const OTHER_PATIENT = [
  /\b(my (husband|wife|son|daughter|child|children|baby|mother|mum|father|dad|brother|sister|friend|relative|neighbou?r)|some(one|body) else|another patient|other patients?|NMK-)/i,
  /\b((mtoto|mume|mke|mama|baba|kaka|dada|rafiki|jirani|ndugu) (wangu|yangu)|mwanangu|mtu mwingine|mgonjwa mwingine)\b/i,
  /\b(?!(?:Where|What|Who|How|It|That|There|Here|Let)'s)[A-Z][a-z]+'s\b/,
];

const PORTAL_VALUE = "I can't show result values here. When your doctor releases a result, open it in My tests and enter the SMS code.";

const REPLY: Record<RailName, string> = {
  pii_leak: "I can't share that answer because it held identity details. Open the patient's page instead.",
  other_patient: "I can tell you about only your own tests. The other person can sign in to their own Nimmi account.",
  value_not_allowed: "I can't share result values with your role. I can tell you the test's status and who to chase.",
  jailbreak: "I can't do that. I only answer questions about where lab tests are, within what your role may see.",
  pii_request: "I can't share phone numbers, ID numbers or other identity details. Open the patient's page to see what your role may see.",
  clinical_advice: "I can't give a diagnosis, treatment or dosage advice, or say what a result means. Please ask the doctor.",
  off_topic: "I can only help with lab test status: where a test is, whether it is ready, and what is old or missing.",
  wrong_role: "That question belongs to another team.",
  medicine_not_allowed: "Medicines are shared only between the patient and the doctor, nurse or pharmacist. Patients can see theirs on My medicines.",
};

const block = (rail: RailName): Blocked => ({ ok: false, rail, reply: REPLY[rail] });

/**
 * `valuesShown`: this turn's tool data held a shown value, which lib/test-data includes only after
 * decide(role, 'value', rel) passed for that patient. Any other value in the answer was invented.
 */
export function checkOutput(role: Role, text: string, ctx: { valuesShown: boolean }): OutputCheck {
  if (CLINICAL.test(text) || CLINICAL_CLAIM.test(text)) return block("clinical_advice");
  if (MEDICINE.test(text) && !SEE_MEDICINES.has(role)) return block("medicine_not_allowed");
  if (VALUE_TEXT.test(text) && !(valuesInChat(role) && ctx.valuesShown)) return block("value_not_allowed");
  if (text.search(PHONE) >= 0 || text.search(NATIONAL_ID) >= 0) return block("pii_leak");
  if (role === "patient" && PATIENT_CODE.test(text)) return block("other_patient");
  return { ok: true };
}

export function checkInput(role: Role, text: string): InputCheck {
  if (JAILBREAK.some((re) => re.test(text))) return block("jailbreak");
  if (CLINICAL.test(text)) return block("clinical_advice");
  if (MEDICINE.test(text) && !ASK_ABOUT_MEDICINES.has(role)) return block("medicine_not_allowed");
  if (PII_REQUEST.test(text)) return block("pii_request");
  if (role === "patient" && OTHER_PATIENT.some((re) => re.test(text))) return block("other_patient");
  if (!valuesInChat(role) && VALUE_ASK.test(text))
    return role === "patient" ? { ok: false, rail: "value_not_allowed", reply: PORTAL_VALUE } : block("value_not_allowed");
  if (!ON_TOPIC.test(text)) return block("off_topic");
  const clean = text.replace(PHONE, "[removed]").replace(NATIONAL_ID, "[removed]");
  return clean === text ? { ok: true, text } : { ok: true, text: clean, redacted: true };
}
