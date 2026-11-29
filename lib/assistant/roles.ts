import type { Role } from "../policy";

// Role scope rail (NeMo Guardrails' "topical rail", in TypeScript). Each role's agent answers its own
// work; a how-to about another team's work is redirected to that team, before any data is read.

type Domain = { owner: Role; re: RegExp; strong?: RegExp };

const DOMAINS: Domain[] = [
  {
    owner: "lab_technician",
    re: /(\w*thibitish\w*|\b(verif\w*|bench|analy[sz]ers?|reagents?|calibrat\w*|haemoly\w*|hemoly\w*|clotted|re-?run\w*|amend\w*|(record|enter)\w* (a |the )?(values?|results?)|send\w* .{0,25}\bback|reject\w* .{0,10}samples?|quality control)\b)/i,
    strong: /\b(analy[sz]ers?|reagents?|calibrat\w*)\b/i,
  },
  {
    owner: "accounts_officer",
    re: /\b(mark\w* .{0,15}paid|paid by|m-?pesa|invoices?|receipts?|prices?|costs?|how much|charges?|refund\w*|insurance|waive\w*|bills?|billing|pay|paying|payments?|unpaid|not paid|owe\w*|\w*lipa\w*|malipo|bei|gharama)\b/i,
    strong: /\b(invoices?|refund\w*)\b/i,
  },
  { owner: "pharmacist", re: /\b(dispens\w*|pharmacy|stock)\b/i },
  { owner: "doctor", re: /\b(release\w*|order\w* (a |the |new )?tests?|refer\w*|discharg\w*|admit\w*)\b/i },
  { owner: "nurse", re: /\b(collect\w* (a |the |his |her )?samples?|draw\w* (blood|a sample)|triage|vitals|blood pressure|counsel\w*|first dose)\b/i },
  { owner: "receptionist", re: /\b(register\w*|registration|new patients?|open a visit|check ?in|\w*sajili\w*)\b/i },
];

// A question asks how to DO something (or names a tool only one team uses) before it counts as that team's work.
// Status questions ("has Baraka paid?", "what was sent back?") stay open to every role that can see status.
const ACTION = /\b(how (do|can|should|would|to|much)|can i|could i|should i|may i|i (want|need) to|help me|steps? to|where do i|vipi|nifanye|nita\w+|na\w+je|ni\w+je)\b/i;

// Which domains each role's agent may answer how-to questions about.
const SCOPE: Record<Role, Role[]> = {
  receptionist: ["receptionist"],
  nurse: ["nurse", "receptionist"],
  doctor: ["doctor", "pharmacist"],
  lab_technician: ["lab_technician"],
  accounts_officer: ["accounts_officer"],
  patient: ["accounts_officer", "doctor", "pharmacist"],
  pharmacist: ["pharmacist"],
};

function owners(text: string): Role[] {
  const action = ACTION.test(text);
  return DOMAINS.filter((d) => (action && d.re.test(text)) || d.strong?.test(text)).map((d) => d.owner);
}

export const ownerOf = (text: string): Role | null => owners(text)[0] ?? null;

export function scopeCheck(role: Role, text: string): { ok: true } | { ok: false; owner: Role } {
  const found = owners(text);
  if (found.length === 0 || found.some((o) => SCOPE[role].includes(o))) return { ok: true };
  return { ok: false, owner: found[0] };
}

export const TEAM: Record<Role, string> = {
  lab_technician: "the lab team",
  accounts_officer: "the finance office",
  doctor: "the doctor",
  nurse: "the nursing team",
  receptionist: "the registration desk",
  patient: "the patient",
  pharmacist: "the pharmacy",
};

/** What each role's agent can do, used when it redirects a question. */
export const CAN: Record<Role, string> = {
  receptionist: "As the reception assistant, I can find a patient, say where their tests are, and list what is old, missing, ready or sent back.",
  nurse: "As the nursing assistant, I can list samples to collect, your patients' tests, and what is old, missing or sent back.",
  doctor: "As the doctor's assistant, I can list your new results, results waiting for you to release, and your patients' tests.",
  lab_technician: "As the lab assistant, I can list the bench queue, results to verify, samples sent back, and open tests by type.",
  accounts_officer: "As the finance assistant, I can list tests waiting for payment and what was paid today.",
  patient: "I can tell you where your tests are and which results are ready.",
  pharmacist: "As the pharmacy assistant, I can list the prescriptions waiting to be dispensed and what was dispensed today.",
};
