// Who may see what. Pure: no I/O, imported by lib/access.ts, lib/tests and the UI shell.
// The whole prd §4 matrix + ADR 0002 + D27, D32, D37, D40 lives here.

export const ROLES = ["patient", "receptionist", "nurse", "doctor", "lab_technician", "accounts_officer", "pharmacist"] as const;
export type Role = (typeof ROLES)[number];

/**
 * The viewer's relationship to one patient: it is them, they are an assigned clinician on an open
 * assignment, or they hold an active access grant (read-only: a grant never lets anyone act).
 */
export type Relationship = { self: boolean; assigned: boolean; granted?: boolean };

export type Need =
  | "search"
  | "worklist"
  | "bench"
  | "billing"
  | "myPatients"
  | "myTests"
  | "byTest"
  | "callPatient"
  | "status"
  | "value"
  | "move"
  | "clinical"
  | "report"
  | "prescribe"
  | "refer"
  | "referral"
  | "counsel"
  | "register"
  | "triage"
  | "visits"
  | "checkout"
  | "grant"
  | "myRecord"
  | "notes"
  | "writeNote"
  | "pharmacy"
  | "dispense"
  | "roster"
  | "rosterEdit"
  | "rosterSuggest";

type Rule = (rel: Relationship) => boolean;
const always: Rule = () => true;
const self: Rule = (rel) => rel.self;
const assigned: Rule = (rel) => rel.assigned;
const reads: Rule = (rel) => rel.assigned || rel.granted === true;

/**
 * The access matrix (prd §4, 02-design §2). A missing cell means denied.
 * Patient "value" is only the relationship half: release + SMS code are enforced in lib/test-data.ts.
 * Lab "value" covers tests on the bench; the bench query limits which tests those are.
 */
const MATRIX: Record<Role, Partial<Record<Need, Rule>>> = {
  patient: { status: self, value: self, myTests: self, clinical: self, grant: self, myRecord: self },
  receptionist: {
    search: always,
    worklist: always,
    byTest: always,
    status: always,
    callPatient: always,
    register: always,
    visits: always,
    checkout: always,
  },
  nurse: {
    search: always,
    worklist: always,
    byTest: always,
    status: always,
    callPatient: always,
    value: reads,
    myPatients: always,
    move: assigned,
    clinical: reads,
    counsel: assigned,
    referral: assigned,
    register: always,
    triage: always,
    visits: always,
    checkout: assigned,
    notes: reads,
    writeNote: assigned,
    rosterSuggest: always,
  },
  doctor: {
    status: reads,
    value: reads,
    myPatients: always,
    move: assigned,
    clinical: reads,
    report: assigned,
    prescribe: assigned,
    refer: assigned,
    referral: assigned,
    checkout: assigned,
    grant: assigned,
    notes: reads,
    writeNote: assigned,
    rosterSuggest: always,
  },
  lab_technician: { value: always, bench: always, byTest: always, move: always },
  accounts_officer: { billing: always, move: always },
  // The pharmacy works from the prescriptions sent to it; the queue query limits which ones (D76).
  pharmacist: { pharmacy: always, dispense: always },
};

const NO_RELATIONSHIP: Relationship = { self: false, assigned: false };

/** Extra Clerk publicMetadata on a staff account, read in lib/access.ts. */
export type StaffFlags = { nurseInCharge?: boolean };

export function isRole(value: unknown): value is Role {
  return typeof value === "string" && (ROLES as readonly string[]).includes(value);
}

/** Pure yes/no for one role, one need, one relationship. No role, or an unknown one, gets nothing (D27). */
export function decide(role: Role | null, need: Need, rel: Relationship = NO_RELATIONSHIP, flags: StaffFlags = {}): boolean {
  if (!isRole(role)) return false;
  // The duty roster holds staff names and shifts only, no patient data (D75).
  if (need === "roster") return role !== "patient";
  // The nurse in charge stays a nurse for patient data; the flag only opens roster editing.
  if (need === "rosterEdit") return role === "nurse" && flags.nurseInCharge === true;
  const rule = MATRIX[role][need];
  return rule ? rule(rel) : false;
}

export const CONFIDENTIAL_TEST_NAME = "Confidential test";

/** D37: a sensitive test's real name is for the doctor, the lab, assigned nurses and the patient themselves. */
export function testNameFor(role: Role | null, rel: Relationship, name: string, sensitive: boolean): string {
  if (!sensitive) return name;
  const sees =
    role === "lab_technician" ||
    (role === "doctor" && reads(rel)) ||
    (role === "nurse" && reads(rel)) ||
    (role === "patient" && rel.self);
  return sees ? name : CONFIDENTIAL_TEST_NAME;
}

export type FieldView = "none" | "last4" | "full";
export type IdentityView = { ageSex: boolean; phone: FieldView; nationalId: "none" | "last4"; sha: "none" | "last4" };

const HIDDEN: IdentityView = { ageSex: false, phone: "none", nationalId: "none", sha: "none" };

/**
 * D40 + UX §11. `list` = search results and table rows; `header` = the one-patient page header.
 * Name and patient code are shown to every role that may see the patient at all.
 */
export function identityView(role: Role | null, rel: Relationship, where: "list" | "header"): IdentityView {
  switch (role) {
    case "receptionist":
    case "nurse":
    case "pharmacist": // the last 4 digits let the pharmacy window confirm who is collecting
      // The full number only via revealPhoneToCall, which logs it (D40).
      return { ageSex: true, phone: "last4", nationalId: "last4", sha: "last4" };
    case "doctor":
      return reads(rel) ? { ageSex: true, phone: "full", nationalId: "last4", sha: "last4" } : HIDDEN;
    case "patient":
      return rel.self ? { ageSex: true, phone: "full", nationalId: "last4", sha: "last4" } : HIDDEN;
    case "lab_technician":
      return { ...HIDDEN, ageSex: true };
    default:
      return HIDDEN; // accounts_officer, no role
  }
}

// One sidebar, per-role items (UX §1, D36). `icon` is a lucide-react icon name.

export type NavItem = { href: string; label: string; icon: string };

export const NAV: Record<Role, NavItem[]> = {
  receptionist: [
    { href: "/reception", label: "Find a patient", icon: "Search" },
    { href: "/reception/today", label: "Today's patients", icon: "CalendarDays" },
    { href: "/reception/worklist", label: "Old & missing", icon: "TriangleAlert" },
    { href: "/reception/ready", label: "Ready for patient", icon: "CircleCheck" },
    { href: "/reception/sent-back", label: "Sent back", icon: "Undo2" },
    { href: "/reception/by-test", label: "Browse by test", icon: "FlaskConical" },
    { href: "/reception/register", label: "Register a patient", icon: "UserPlus" },
    { href: "/reception/visits", label: "Visits & checkout", icon: "DoorOpen" },
    { href: "/roster", label: "Duty roster", icon: "CalendarClock" },
  ],
  nurse: [
    { href: "/nurse", label: "Find a patient", icon: "Search" },
    { href: "/nurse/my-patients", label: "My patients", icon: "Users" },
    { href: "/nurse/collect", label: "Collect samples", icon: "TestTube" },
    { href: "/nurse/worklist", label: "Old & missing", icon: "TriangleAlert" },
    { href: "/nurse/by-test", label: "Browse by test", icon: "FlaskConical" },
    { href: "/nurse/register", label: "Register a patient", icon: "UserPlus" },
    { href: "/nurse/triage", label: "Triage", icon: "Stethoscope" },
    { href: "/nurse/visits", label: "Visits & checkout", icon: "DoorOpen" },
    { href: "/roster", label: "Duty roster", icon: "CalendarClock" },
  ],
  lab_technician: [
    { href: "/lab", label: "Bench queue", icon: "FlaskConical" },
    { href: "/lab/verify", label: "To verify", icon: "CircleCheck" },
    { href: "/lab/sent-back", label: "Sent back", icon: "Undo2" },
    { href: "/lab/by-test", label: "Browse by test", icon: "Layers" },
    { href: "/roster", label: "Duty roster", icon: "CalendarClock" },
  ],
  doctor: [
    { href: "/doctor", label: "New results", icon: "Inbox" },
    { href: "/doctor/sensitive", label: "Sensitive to release", icon: "ShieldAlert" },
    { href: "/doctor/patients", label: "My patients", icon: "Users" },
    { href: "/doctor/queue", label: "Waiting to see me", icon: "ClipboardList" },
    { href: "/roster", label: "Duty roster", icon: "CalendarClock" },
  ],
  accounts_officer: [
    { href: "/accounts", label: "Waiting for payment", icon: "Receipt" },
    { href: "/accounts/paid-today", label: "Paid today", icon: "Check" },
    { href: "/accounts/visits", label: "Visits to clear", icon: "Wallet" },
    { href: "/roster", label: "Duty roster", icon: "CalendarClock" },
  ],
  pharmacist: [
    { href: "/pharmacy", label: "Pharmacy queue", icon: "Pill" },
    { href: "/pharmacy/dispensed", label: "Dispensed today", icon: "Check" },
    { href: "/roster", label: "Duty roster", icon: "CalendarClock" },
  ],
  patient: [
    { href: "/patient", label: "My tests", icon: "List" },
    { href: "/patient/ready", label: "Results ready", icon: "CircleCheck" },
    { href: "/patient/details", label: "My details", icon: "User" },
    { href: "/patient/medicines", label: "My medicines", icon: "Pill" },
    { href: "/patient/record", label: "My record", icon: "FileText" },
  ],
};

/** Where a signed-in user lands. null = no role assigned yet: no patient data anywhere (E1-S4). */
export function homeFor(role: Role | null): string | null {
  return isRole(role) ? NAV[role][0].href : null;
}
