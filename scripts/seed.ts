/**
 * Nimmi synthetic seed (NIM-1). SYNTHETIC DATA ONLY: every name, phone, national ID and SHA number
 * here is invented. Plan: docs/handoffs/NIM-1/05-data.md §5.
 *
 * Deterministic (fixed PRNG seed); timestamps are "now minus an offset" so the old/missing flags
 * are live whenever it runs. Re-runnable: it truncates every Nimmi table first.
 *
 * Run: `npm run db:seed` (or `npx prisma db seed`).
 */
import "dotenv/config";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { PrismaNeon } from "@prisma/adapter-neon";
import { PrismaClient } from "../lib/generated/prisma/client";
import type {
  BillStatus,
  ClinicianRole,
  Department,
  PaymentMethod,
  ReferralStatus,
  Role,
  Sex,
  TestStep,
  TriageCategory,
  VisitType,
} from "../lib/generated/prisma/enums";
import { dutySlot, FORMULARY, shiftAt, suggestTriage, visitBill, visitStage, type Shift, type VisitOutcome } from "../lib/care";

// ---------------------------------------------------------------------------
// Deterministic randomness
// ---------------------------------------------------------------------------
function mulberry32(a: number) {
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const rand = mulberry32(20261129);
const between = (lo: number, hi: number) => lo + rand() * (hi - lo);
const intBetween = (lo: number, hi: number) => Math.floor(between(lo, hi + 1));
const digits = (n: number) => Array.from({ length: n }, () => intBetween(0, 9)).join("");
let idCounter = 0;
const newId = (prefix: string) =>
  `${prefix}${(++idCounter).toString(36).padStart(4, "0")}${Math.floor(rand() * 2 ** 40).toString(36)}`;

const NOW = new Date();
const MIN = 60_000;
const ago = (minutes: number) => new Date(NOW.getTime() - minutes * MIN);
const minutesSince = (d: Date) => (NOW.getTime() - d.getTime()) / MIN;

// ---------------------------------------------------------------------------
// Demo staff (Clerk userIds) from scripts/seed-staff.json
// ---------------------------------------------------------------------------
type StaffFile = Record<Exclude<Role, "patient">, string[]> & { patient: Record<string, string> };
const staff = JSON.parse(readFileSync(join(process.cwd(), "scripts", "seed-staff.json"), "utf8")) as StaffFile;
const isPlaceholder = (id: string | undefined) => !id || id.includes("PLACEHOLDER");
const pick = (list: string[], i: number, role: string) => {
  if (!list?.length) throw new Error(`seed-staff.json: no ids for ${role}`);
  return list[i % list.length];
};

// ---------------------------------------------------------------------------
// Test type catalogue: docs/domain-knowledge.md §3 (prices are synthetic KES)
// ---------------------------------------------------------------------------
type TypeDef = {
  canonicalName: string;
  aliases: string[];
  specimen: string;
  tatMinutes: number;
  sensitive: boolean;
  priceKes: number;
};
const TEST_TYPES: TypeDef[] = [
  { canonicalName: "Full blood count", aliases: ["CBC", "FBC", "haemogram"], specimen: "Blood (EDTA, purple top)", tatMinutes: 60, sensitive: false, priceKes: 800 },
  { canonicalName: "Malaria (blood slide)", aliases: ["BS for MPs", "malaria smear"], specimen: "Blood", tatMinutes: 60, sensitive: false, priceKes: 300 },
  { canonicalName: "Malaria rapid test", aliases: ["mRDT"], specimen: "Blood", tatMinutes: 30, sensitive: false, priceKes: 200 },
  { canonicalName: "Random blood sugar", aliases: ["RBS"], specimen: "Blood", tatMinutes: 30, sensitive: false, priceKes: 250 },
  { canonicalName: "HbA1c", aliases: ["A1c", "glycated haemoglobin"], specimen: "Blood (EDTA)", tatMinutes: 1440, sensitive: false, priceKes: 2000 },
  { canonicalName: "Urea, electrolytes & creatinine", aliases: ["UECs", "U&E", "renal function"], specimen: "Blood (serum)", tatMinutes: 120, sensitive: false, priceKes: 1800 },
  { canonicalName: "Liver function tests", aliases: ["LFTs"], specimen: "Blood (serum)", tatMinutes: 240, sensitive: false, priceKes: 2200 },
  { canonicalName: "Lipid profile", aliases: ["Lipids"], specimen: "Blood (serum)", tatMinutes: 240, sensitive: false, priceKes: 2000 },
  { canonicalName: "Urinalysis", aliases: ["Urine routine", "U/A"], specimen: "Urine", tatMinutes: 60, sensitive: false, priceKes: 400 },
  { canonicalName: "Stool microscopy", aliases: ["Stool O/C"], specimen: "Stool", tatMinutes: 120, sensitive: false, priceKes: 400 },
  { canonicalName: "HIV test", aliases: ["HIV"], specimen: "Blood", tatMinutes: 60, sensitive: true, priceKes: 500 },
  { canonicalName: "Pregnancy test", aliases: ["PDT", "UPT"], specimen: "Urine", tatMinutes: 30, sensitive: true, priceKes: 300 },
  { canonicalName: "Blood culture", aliases: ["BC"], specimen: "Blood", tatMinutes: 4320, sensitive: false, priceKes: 4500 },
  { canonicalName: "Thyroid function (TSH)", aliases: ["TSH", "TFTs", "thyroid test"], specimen: "Blood (serum)", tatMinutes: 1440, sensitive: false, priceKes: 2500 },
  // Sensitive like HIV: a positive result needs counselling and family screening before the patient reads it.
  { canonicalName: "Hepatitis B surface antigen", aliases: ["HBsAg", "Hep B"], specimen: "Blood (serum)", tatMinutes: 60, sensitive: true, priceKes: 800 },
  { canonicalName: "H. pylori stool antigen", aliases: ["H. pylori", "HPSA"], specimen: "Stool", tatMinutes: 60, sensitive: false, priceKes: 1200 },
  { canonicalName: "Typhoid (Salmonella antigen)", aliases: ["Typhoid", "SAT", "Salmonella stool antigen"], specimen: "Stool", tatMinutes: 60, sensitive: false, priceKes: 1000 },
];
const NEW_TYPES = TEST_TYPES.slice(13).map((t) => t.canonicalName);
const typeByName = new Map(TEST_TYPES.map((t) => [t.canonicalName, t]));
const ROUTINE_SHORT = TEST_TYPES.filter((t) => !t.sensitive && t.tatMinutes <= 240).map((t) => t.canonicalName);
const ROUTINE_ANY = TEST_TYPES.filter((t) => !t.sensitive).map((t) => t.canonicalName);
const SENSITIVE = TEST_TYPES.filter((t) => t.sensitive).map((t) => t.canonicalName);

/** Plausible single-analyte result per type. force: push the value high/low/normal. */
function resultFor(name: string, force?: "H" | "L" | "N") {
  const num = (lo: number, hi: number, refLo: number | null, refHi: number, unit: string, dp = 1) => {
    let v = between(lo, hi);
    if (force === "H") v = refHi * between(1.15, 1.6);
    if (force === "L" && refLo !== null) v = refLo * between(0.6, 0.85);
    if (force === "N") v = between(refLo ?? refHi * 0.5, refHi);
    return { value: v.toFixed(dp), unit, referenceLow: refLo, referenceHigh: refHi };
  };
  const options = TEXT_RESULTS[name];
  if (options)
    return { value: force === "H" ? options[1] : force === "N" ? options[0] : options[rand() < 0.75 ? 0 : 1], unit: null, referenceLow: null, referenceHigh: null };
  switch (name) {
    case "Full blood count": return num(8, 17, 12, 17, "g/dL (Hb)");
    case "Random blood sugar": return num(3, 15, 3.9, 7.8, "mmol/L");
    case "HbA1c": return num(4.5, 11, 4, 5.6, "%");
    case "Urea, electrolytes & creatinine": return num(50, 300, 62, 115, "µmol/L (creatinine)", 0);
    case "Liver function tests": return num(10, 150, 7, 56, "U/L (ALT)", 0);
    case "Lipid profile": return num(3, 7.5, null, 5.2, "mmol/L (total cholesterol)");
    case "Thyroid function (TSH)": return num(0.1, 8, 0.4, 4.0, "mIU/L", 2);
    default: throw new Error(`no result generator for ${name}`);
  }
}

/** Qualitative results: [normal, abnormal]. */
const TEXT_RESULTS: Record<string, [string, string]> = {
  "Malaria (blood slide)": ["No malaria parasites seen", "P. falciparum seen (+)"],
  "Malaria rapid test": ["Negative", "Positive (P. falciparum)"],
  Urinalysis: ["Protein nil, glucose nil, leucocytes nil", "Protein +, leucocytes ++, nitrites positive"],
  "Stool microscopy": ["No ova or cysts seen", "Entamoeba histolytica cysts seen"],
  "HIV test": ["Non-reactive", "Reactive"],
  "Pregnancy test": ["Negative", "Positive"],
  "Blood culture": ["No growth after 72 h", "Staphylococcus aureus isolated"],
  "Hepatitis B surface antigen": ["Non-reactive", "Reactive"],
  "H. pylori stool antigen": ["Negative", "Positive"],
  "Typhoid (Salmonella antigen)": ["Negative", "Positive"],
};

function resultFlag(name: string, value: string, lo: number | null, hi: number | null): "N" | "H" | "L" {
  if (TEXT_RESULTS[name]) return value === TEXT_RESULTS[name][1] ? "H" : "N";
  const n = Number(value);
  return hi !== null && n > hi ? "H" : lo !== null && n < lo ? "L" : "N";
}

// ---------------------------------------------------------------------------
// Doctor reports and medicines per result. {v} = value with its unit. Drugs come from lib/care.ts FORMULARY.
// ---------------------------------------------------------------------------
type Plan = { summary: string; note: string; drugs?: string[] };
const NO_MALARIA: Plan = { summary: "No malaria was found in your blood. Take paracetamol for the fever and come back if it lasts more than 3 days.", note: "Malaria: neg. Fever ?viral. PCM, r/v if persists > 72 h.", drugs: ["Paracetamol"] };
const MALARIA: Plan = { summary: "You have malaria. Take the malaria tablets with food for 3 days, finish them all, and use paracetamol for the fever.", note: "Malaria: P. falciparum +. Uncomplicated malaria. AL 4 tabs BD x3/7 + PCM.", drugs: ["Artemether-lumefantrine", "Paracetamol"] };
const CARE: Record<string, Partial<Record<"N" | "H" | "L", Plan>>> = {
  "Full blood count": {
    N: { summary: "Your blood count is normal (haemoglobin {v}).", note: "FBC: Hb {v}, WNL." },
    L: { summary: "Your blood level is low (haemoglobin {v}). Take the iron tablet once a day and eat beans, green vegetables and liver. We will check it again in 4 weeks.", note: "FBC: Hb {v} (L). ?IDA. FeSO4 + folate, repeat FBC 4/52.", drugs: ["Ferrous sulphate + folic acid"] },
    H: { summary: "Your haemoglobin is a little high ({v}). Drink more water and we will repeat the test.", note: "FBC: Hb {v} (H). ?haemoconcentration. Oral fluids, repeat FBC." },
  },
  "Malaria (blood slide)": { N: NO_MALARIA, H: MALARIA },
  "Malaria rapid test": { N: NO_MALARIA, H: MALARIA },
  "Random blood sugar": {
    N: { summary: "Your blood sugar is normal ({v}).", note: "RBS {v}, WNL." },
    H: { summary: "Your blood sugar is high ({v}). Take the sugar tablet with breakfast and supper, cut down on sugary drinks, and we will do a 3-month sugar test (HbA1c).", note: "RBS {v} (H). ?T2DM. Metformin 500 mg BD, HbA1c, diet advice, r/v 2/52.", drugs: ["Metformin"] },
    L: { summary: "Your blood sugar was low ({v}). Eat regular meals and always carry something sweet.", note: "RBS {v} (L). Hypoglycaemia, corrected orally. Regular meals, r/v." },
  },
  HbA1c: {
    N: { summary: "Your 3-month sugar level is normal ({v}).", note: "HbA1c {v}, non-diabetic range." },
    H: { summary: "Your 3-month sugar level is high ({v}), which means diabetes. Take the sugar tablet with breakfast and supper and we will see you again in 4 weeks.", note: "HbA1c {v} (H). T2DM. Metformin 500 mg BD, lifestyle, r/v 4/52.", drugs: ["Metformin"] },
  },
  "Urea, electrolytes & creatinine": {
    N: { summary: "Your kidney test is normal (creatinine {v}).", note: "UECs: creat {v}, WNL." },
    H: { summary: "Your kidney test is higher than normal (creatinine {v}). Drink enough water, avoid pain killers like ibuprofen, and we will repeat it.", note: "UECs: creat {v} (H). ?AKI vs CKD. Hydrate, avoid NSAIDs, repeat UECs 48 h." },
  },
  "Liver function tests": {
    N: { summary: "Your liver test is normal (ALT {v}).", note: "LFTs: ALT {v}, WNL." },
    H: { summary: "Your liver test is raised (ALT {v}). Avoid alcohol and herbal medicines, and we will repeat the test in 2 weeks.", note: "LFTs: ALT {v} (H). ?hepatitis. Stop EtOH/herbals, HBsAg, repeat LFTs 2/52." },
  },
  "Lipid profile": {
    N: { summary: "Your cholesterol is normal ({v}).", note: "Lipids: TC {v}, WNL." },
    H: { summary: "Your cholesterol is high ({v}). Take the cholesterol tablet at night, eat less fried food, and walk 30 minutes a day.", note: "Lipids: TC {v} (H). Atorvastatin 20 mg nocte, lifestyle, repeat 3/12.", drugs: ["Atorvastatin"] },
  },
  Urinalysis: {
    N: { summary: "Your urine test is normal.", note: "U/A: NAD." },
    H: { summary: "Your urine shows an infection. Take the antibiotic twice a day, finish it, and drink plenty of water.", note: "U/A: prot +, leuc ++, nitrites +. UTI. Cipro 500 mg BD + PCM.", drugs: ["Ciprofloxacin", "Paracetamol"] },
  },
  "Stool microscopy": {
    N: { summary: "No parasites were found in your stool.", note: "Stool O/C: no O/C seen." },
    H: { summary: "Your stool test found amoeba. Take the tablets three times a day for 5 days with food, avoid alcohol, and drink the rehydration solution.", note: "Stool O/C: E. histolytica cysts. Amoebiasis. Metronidazole 400 mg TDS x5/7 + ORS/zinc.", drugs: ["Metronidazole", "Oral rehydration salts + zinc"] },
  },
  "HIV test": {
    N: { summary: "Your HIV test is negative.", note: "HIV: NR. Post-test counselling done." },
    H: { summary: "Your HIV test is positive. You will meet a counsellor today, and we will start treatment at the comprehensive care clinic. Treatment works and keeps you well.", note: "HIV: R. Confirmatory test sent, post-test counselling, link to CCC for ART." },
  },
  "Pregnancy test": {
    N: { summary: "Your pregnancy test is negative.", note: "UPT: neg." },
    H: { summary: "Your pregnancy test is positive. Take the iron and folic acid tablet daily and book your first antenatal visit.", note: "UPT: pos. FeSO4/folate, book ANC, obstetric USS.", drugs: ["Ferrous sulphate + folic acid"] },
  },
  "Blood culture": {
    N: { summary: "No infection grew in your blood test.", note: "BC: no growth at 72 h." },
    H: { summary: "Your blood test grew a germ. The ward team is treating it with antibiotics through the drip.", note: "BC: S. aureus isolated. Await sensitivities; IV abx per ward protocol." },
  },
  "Thyroid function (TSH)": {
    N: { summary: "Your thyroid test is normal (TSH {v}).", note: "TSH {v}, euthyroid." },
    H: { summary: "Your thyroid gland is underactive (TSH {v}). Take the thyroid tablet every morning before breakfast, and we will repeat the test in 6 weeks.", note: "TSH {v} (H). Primary hypothyroidism. Levothyroxine 50 mcg OD, repeat TFTs 6/52.", drugs: ["Levothyroxine"] },
    L: { summary: "Your thyroid gland may be overactive (TSH {v}). We are booking you at the specialist clinic.", note: "TSH {v} (L). ?hyperthyroidism. FT4, refer MOPC." },
  },
  "Hepatitis B surface antigen": {
    N: { summary: "Your hepatitis B test is negative.", note: "HBsAg: NR. Offer HBV vaccination." },
    H: { summary: "Your hepatitis B test is positive. You will see a counsellor and the liver clinic, and your family should be tested too.", note: "HBsAg: R. LFTs, HBV DNA, refer liver clinic, contact screening." },
  },
  "H. pylori stool antigen": {
    N: { summary: "No H. pylori germ was found. Take the stomach capsule before meals for 2 weeks.", note: "H. pylori SAg: neg. Dyspepsia. PPI x14/7.", drugs: ["Omeprazole"] },
    H: { summary: "Your stomach has the H. pylori germ, which causes ulcers. Take all the tablets for 14 days and avoid alcohol.", note: "H. pylori SAg: pos. Eradication: omeprazole + amoxicillin + metronidazole x14/7.", drugs: ["Omeprazole", "Amoxicillin", "Metronidazole"] },
  },
  "Typhoid (Salmonella antigen)": {
    N: { summary: "Your typhoid test is negative. Take paracetamol for the fever.", note: "Salmonella SAg: neg. ?viral. PCM, r/v if persists.", drugs: ["Paracetamol"] },
    H: { summary: "You have typhoid. Take the antibiotic twice a day for 7 days, finish it, and wash your hands well before eating.", note: "Salmonella SAg: pos. Typhoid fever. Cipro 500 mg BD x7/7 + PCM.", drugs: ["Ciprofloxacin", "Paracetamol"] },
  },
};
/** [dose, frequency, duration, plain-English instructions] */
const DOSING: Record<string, [string, string, string, string]> = {
  "Artemether-lumefantrine": ["4 tablets", "twice a day", "3 days", "Take with food or milk. Finish all the tablets."],
  Amoxicillin: ["2 capsules (1 g)", "twice a day", "14 days", "Finish the course even if you feel better."],
  Paracetamol: ["2 tablets", "three times a day", "3 days", "For fever or pain. No more than 8 tablets in a day."],
  Metformin: ["1 tablet", "twice a day", "30 days", "Take with breakfast and supper."],
  Atorvastatin: ["1 tablet", "once at night", "30 days", "Take at bedtime."],
  Omeprazole: ["1 capsule", "twice a day", "14 days", "Take 30 minutes before breakfast and supper."],
  Ciprofloxacin: ["1 tablet", "twice a day", "7 days", "Drink plenty of water. Do not take with milk."],
  Metronidazole: ["1 tablet", "three times a day", "5 days", "Take after food. No alcohol during the course and for 2 days after."],
  "Oral rehydration salts + zinc": ["1 ORS sachet after each loose stool; 1 zinc tablet", "zinc once a day", "10 days", "Mix each sachet in 1 litre of clean water."],
  "Ferrous sulphate + folic acid": ["1 tablet", "once a day", "30 days", "Take with orange juice, not with tea."],
  Levothyroxine: ["1 tablet", "once every morning", "30 days", "Take on an empty stomach, 30 minutes before breakfast."],
};

// ---------------------------------------------------------------------------
// Patients (~100, synthetic Kenyan names across communities in the pilot hospital's catchment)
// ---------------------------------------------------------------------------
type Pool = "openOut" | "inpatient" | "emergency" | "endedToday" | "endedPast";
type Stage = "registered" | "triaged" | "with_doctor" | "awaiting_payment" | "ready_to_leave";
type PatientDef = {
  name: string; sex: Sex; age: number; pool: Pool; noNationalId?: boolean;
  stage?: Stage; outcome?: VisitOutcome; type?: VisitType; complaint?: number; // care-flow fixtures (102+)
};
const PATIENTS: PatientDef[] = [
  { name: "Baraka Otieno", sex: "male", age: 34, pool: "openOut" }, // 0: PRD journey 1, demo patient
  { name: "Baraka Otieno", sex: "male", age: 61, pool: "inpatient" }, // 1: same-name pair
  { name: "Faith Akinyi Ochieng", sex: "female", age: 22, pool: "openOut" }, // 2: same-name pair
  { name: "Faith Akinyi Ochieng", sex: "female", age: 47, pool: "endedPast" }, // 3
  { name: "Wambui Njeri Macharia", sex: "female", age: 29, pool: "openOut" }, // 4: demo patient 2
  { name: "Kiprotich Ruto", sex: "male", age: 45, pool: "endedToday" }, // 5: missing urinalysis
  { name: "Mwende Mutua", sex: "female", age: 38, pool: "openOut" },
  { name: "Harpreet Kaur Sehmi", sex: "female", age: 52, pool: "endedPast" },
  { name: "Omondi Onyango", sex: "male", age: 27, pool: "emergency" },
  { name: "Atieno Awino Odhiambo", sex: "female", age: 31, pool: "openOut" },
  { name: "Wafula Barasa", sex: "male", age: 58, pool: "inpatient" },
  { name: "Nafula Wanjala", sex: "female", age: 24, pool: "openOut" },
  { name: "Kipchumba Kibet", sex: "male", age: 19, pool: "openOut" },
  { name: "Chebet Jepkosgei", sex: "female", age: 66, pool: "inpatient" }, // 13: inpatient missing
  { name: "Mutiso Kioko", sex: "male", age: 41, pool: "endedPast" },
  { name: "Nduku Mwikali", sex: "female", age: 9, pool: "openOut", noNationalId: true },
  { name: "Nyaboke Moraa", sex: "female", age: 36, pool: "endedToday" },
  { name: "Ongeri Nyamweya", sex: "male", age: 50, pool: "endedPast" },
  { name: "Kirimi Murithi", sex: "male", age: 44, pool: "openOut" },
  { name: "Gacheri Kendi", sex: "female", age: 27, pool: "endedToday" },
  { name: "Kahindi Karisa", sex: "male", age: 33, pool: "openOut" },
  { name: "Dama Kadzo", sex: "female", age: 4, pool: "openOut", noNationalId: true },
  { name: "Abdi Hassan Mohamed", sex: "male", age: 39, pool: "emergency", noNationalId: true }, // emergency, ID not yet taken (D40)
  { name: "Fatuma Ali Abdullahi", sex: "female", age: 55, pool: "inpatient" },
  { name: "Gurpreet Singh Bhamra", sex: "male", age: 71, pool: "inpatient" },
  { name: "Simran Kaur Matharu", sex: "female", age: 15, pool: "openOut", noNationalId: true },
  { name: "Njoroge Mwangi", sex: "male", age: 62, pool: "openOut" },
  { name: "Njoki Wairimu", sex: "female", age: 48, pool: "endedPast" },
  { name: "Mwangi Kariuki Githinji", sex: "male", age: 85, pool: "inpatient" },
  { name: "Otieno Ouma", sex: "male", age: 12, pool: "openOut", noNationalId: true },
  { name: "Akinyi Adhiambo", sex: "female", age: 26, pool: "openOut" },
  { name: "Wekesa Simiyu", sex: "male", age: 37, pool: "emergency" },
  { name: "Jeruto Cheruiyot", sex: "female", age: 30, pool: "openOut" },
  { name: "Musyoka Ndambuki", sex: "male", age: 54, pool: "endedToday" },
  { name: "Kerubo Nyanchama", sex: "female", age: 43, pool: "openOut" },
  { name: "Mwenda Gitonga", sex: "male", age: 23, pool: "openOut" }, // 35: patient code revoked
  { name: "Kazungu Baya", sex: "male", age: 67, pool: "inpatient" },
  { name: "Hodan Abdi Farah", sex: "female", age: 32, pool: "openOut" },
  { name: "Jaswinder Singh Rayat", sex: "male", age: 46, pool: "endedToday" },
  { name: "Muthoni Wanjiku Ndegwa", sex: "female", age: 1, pool: "openOut", noNationalId: true },
  // 40+: appended so the first 40 keep their PRNG draws (same codes, phones and IDs as before).
  // Same-name pairs (avoiding "Kamau", which is the demo doctor's name):
  { name: "John Kariuki", sex: "male", age: 42, pool: "openOut" },
  { name: "John Kariuki", sex: "male", age: 67, pool: "inpatient" },
  { name: "Mary Wanjiku", sex: "female", age: 35, pool: "openOut" },
  { name: "Mary Wanjiku", sex: "female", age: 58, pool: "endedPast" },
  { name: "Gurpreet Singh", sex: "male", age: 29, pool: "openOut" },
  { name: "Gurpreet Singh", sex: "male", age: 74, pool: "endedToday" },
  { name: "Mohamed Hassan", sex: "male", age: 51, pool: "emergency" },
  { name: "Mohamed Hassan", sex: "male", age: 8, pool: "openOut" },
  { name: "Njeri Wambugu", sex: "female", age: 0, pool: "openOut" },
  { name: "Gathoni Muriuki", sex: "female", age: 90, pool: "inpatient" },
  { name: "Kinyanjui Ngugi", sex: "male", age: 56, pool: "endedPast" },
  { name: "Wairimu Nduta Kimani", sex: "female", age: 33, pool: "openOut" },
  { name: "Mugo Kahara", sex: "male", age: 71, pool: "endedToday" },
  { name: "Odhiambo Okoth", sex: "male", age: 40, pool: "openOut" },
  { name: "Anyango Auma", sex: "female", age: 19, pool: "openOut" },
  { name: "Ochieng Owino", sex: "male", age: 63, pool: "inpatient" },
  { name: "Adongo Akoth", sex: "female", age: 6, pool: "openOut" },
  { name: "Onyango Opiyo", sex: "male", age: 28, pool: "emergency" },
  { name: "Wanyama Masinde", sex: "male", age: 47, pool: "endedPast" },
  { name: "Nekesa Naliaka", sex: "female", age: 34, pool: "openOut" },
  { name: "Shikuku Mukhwana", sex: "male", age: 52, pool: "endedToday" },
  { name: "Khisa Nasimiyu", sex: "female", age: 17, pool: "openOut" },
  { name: "Kipkemoi Langat", sex: "male", age: 38, pool: "openOut" },
  { name: "Chepkoech Rotich", sex: "female", age: 26, pool: "inpatient" },
  { name: "Kiplagat Korir", sex: "male", age: 81, pool: "inpatient" },
  { name: "Jepchirchir Koech", sex: "female", age: 44, pool: "endedPast" },
  { name: "Kibet Cheruiyot", sex: "male", age: 3, pool: "openOut" },
  { name: "Mutua Musyoki", sex: "male", age: 60, pool: "endedPast" },
  { name: "Kanini Mbithe", sex: "female", age: 21, pool: "openOut" },
  { name: "Muli Kyalo", sex: "male", age: 33, pool: "emergency" },
  { name: "Ndinda Wambua", sex: "female", age: 70, pool: "inpatient" },
  { name: "Nyakundi Ombati", sex: "male", age: 49, pool: "openOut" },
  { name: "Kwamboka Bosibori", sex: "female", age: 37, pool: "endedToday" },
  { name: "Onchari Mogaka", sex: "male", age: 14, pool: "openOut" },
  { name: "Mutethia Kinoti", sex: "male", age: 55, pool: "inpatient" },
  { name: "Kagwiria Nkatha", sex: "female", age: 31, pool: "openOut" },
  { name: "Muriungi Mwiti", sex: "male", age: 66, pool: "endedPast" },
  { name: "Charo Katana", sex: "male", age: 45, pool: "openOut" },
  { name: "Sidi Kahindi", sex: "female", age: 28, pool: "endedToday" },
  { name: "Baya Ngala", sex: "male", age: 2, pool: "openOut" },
  { name: "Rehema Kache", sex: "female", age: 59, pool: "inpatient" },
  { name: "Ahmed Abdirahman Ali", sex: "male", age: 36, pool: "openOut" },
  { name: "Amina Yusuf Ibrahim", sex: "female", age: 24, pool: "endedPast" },
  { name: "Farah Omar Abdi", sex: "male", age: 77, pool: "inpatient" },
  { name: "Sahra Mohamud Aden", sex: "female", age: 11, pool: "openOut" },
  { name: "Parsimei Lemayian", sex: "male", age: 41, pool: "endedToday" },
  { name: "Naserian Sintamei", sex: "female", age: 23, pool: "openOut" },
  { name: "Sankale Meitamei", sex: "male", age: 58, pool: "inpatient" },
  { name: "Nashipae Resian", sex: "female", age: 30, pool: "emergency" },
  { name: "Manjit Kaur Sohal", sex: "female", age: 63, pool: "endedPast" },
  { name: "Harjit Singh Kalsi", sex: "male", age: 82, pool: "inpatient" },
  { name: "Navneet Kaur Dhillon", sex: "female", age: 7, pool: "openOut" },
  { name: "Amarjit Singh Ghataure", sex: "male", age: 54, pool: "openOut" },
  { name: "Priya Shah", sex: "female", age: 39, pool: "endedPast" },
  { name: "Rakesh Patel", sex: "male", age: 61, pool: "openOut" },
  { name: "Kuldip Singh Hayer", sex: "male", age: 48, pool: "emergency" },
  { name: "Brian Kiprono", sex: "male", age: 25, pool: "openOut" },
  { name: "Grace Atieno Oduor", sex: "female", age: 50, pool: "endedPast" },
  { name: "Kevin Wafula Wekesa", sex: "male", age: 18, pool: "endedToday" },
  { name: "Esther Nyambura Gichuru", sex: "female", age: 86, pool: "inpatient" },
  { name: "Daniel Kilonzo", sex: "male", age: 44, pool: "openOut" },
  { name: "Caroline Moraa", sex: "female", age: 27, pool: "endedToday" },
  // 102+: care-flow fixtures, one or more per visit stage. Appended so earlier patients keep their draws.
  { name: "Njambi Wangari Gitau", sex: "female", age: 41, pool: "openOut", stage: "registered" },
  { name: "Juma Mwinyi Bakari", sex: "male", age: 36, pool: "openOut", stage: "registered" },
  { name: "Lokwang Ekai", sex: "male", age: 29, pool: "openOut", stage: "registered" },
  { name: "Mumbi Waithera", sex: "female", age: 3, pool: "openOut", stage: "registered" },
  { name: "Odera Okello", sex: "male", age: 52, pool: "openOut", stage: "triaged" },
  { name: "Chelangat Ngetich", sex: "female", age: 24, pool: "openOut", stage: "triaged" },
  { name: "Ali Hussein Noor", sex: "male", age: 67, pool: "openOut", stage: "triaged" },
  { name: "Nalangu Nkoitiko", sex: "female", age: 33, pool: "openOut", stage: "triaged" },
  { name: "Kamene Mutheu", sex: "female", age: 45, pool: "openOut", stage: "with_doctor" },
  { name: "Ekiru Lomuria", sex: "male", age: 38, pool: "openOut", stage: "with_doctor" },
  { name: "Nanjala Wanyonyi", sex: "female", age: 7, pool: "openOut", stage: "with_doctor" },
  { name: "Raj Kumar Varsani", sex: "male", age: 58, pool: "openOut", stage: "with_doctor" },
  { name: "Moraa Kemunto", sex: "female", age: 31, pool: "openOut", stage: "awaiting_payment", complaint: 6 },
  { name: "Rashid Omar Salim", sex: "male", age: 44, pool: "openOut", stage: "awaiting_payment", complaint: 1 },
  { name: "Jemutai Kiprop", sex: "female", age: 27, pool: "openOut", stage: "ready_to_leave", complaint: 3 },
  { name: "Mwikali Nzioka", sex: "female", age: 39, pool: "openOut", stage: "ready_to_leave", complaint: 0 },
  { name: "Gakuru Ndungu", sex: "male", age: 79, pool: "endedPast", type: "inpatient", outcome: "deceased" },
  { name: "Awuor Anyango Ogola", sex: "female", age: 84, pool: "endedToday", type: "emergency", outcome: "deceased" },
  { name: "Saitoti Ole Kaelo", sex: "male", age: 47, pool: "endedToday", outcome: "admitted" },
  { name: "Halima Abdalla Said", sex: "female", age: 35, pool: "endedPast", outcome: "referred_out" },
];
const FIRST_CARE_FIXTURE = 102;
const REVOKED_CODE_PATIENT = 35;

const CROCKFORD = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";
const code4 = () => Array.from({ length: 4 }, () => CROCKFORD[intBetween(0, 31)]).join("");

function buildPatients() {
  const used = new Set<string>();
  const unique = (gen: () => string) => {
    for (;;) {
      const v = gen();
      if (!used.has(v)) return used.add(v), v;
    }
  };
  const today = new Date(Date.UTC(NOW.getUTCFullYear(), NOW.getUTCMonth(), NOW.getUTCDate()));
  return PATIENTS.map((p, i) => {
    const dob = new Date(today);
    dob.setUTCFullYear(dob.getUTCFullYear() - p.age);
    dob.setUTCDate(dob.getUTCDate() - (5 + ((i * 37) % 300))); // birthday already passed this year
    const label = `${p.name} (${p.age})`;
    const clerk = staff.patient?.[label];
    return {
      id: newId("pat"),
      name: p.name,
      dateOfBirth: dob,
      sex: p.sex,
      phone: unique(() => (i % 6 === 5 ? `+2541${digits(8)}` : `+2547${digits(8)}`)),
      nationalId: p.noNationalId || p.age < 18 ? null : unique(() => `${intBetween(2, 3)}${digits(7)}`),
      shaNumber: i % 4 === 3 || i === 1 ? null : unique(() => `SHA${digits(8)}`), // [assumption] format unverified
      patientCode: unique(() => `NMK-${code4()}-${code4()}`),
      patientCodeRevokedAt: i === REVOKED_CODE_PATIENT ? ago(2 * 1440) : null,
      clerkUserId: isPlaceholder(clerk) ? null : clerk!,
      createdAt: ago(400 * 1440 - i * 1440),
    };
  });
}

// ---------------------------------------------------------------------------
// Test specs: which tests exist and where they rest now
// ---------------------------------------------------------------------------
type Kind = "ok" | "old" | "missing" | "past";
type Spec = {
  step: TestStep;
  kind: Kind;
  patient?: number; // pin to a patient's visit
  type?: string;
  sensitive?: boolean;
  recollected?: boolean; // history contains a send-back then a retake
  fromPaid?: boolean; // cancelled after payment; sent back from in_analysis
  force?: "H" | "L" | "N";
  minutesInStep?: number; // exact time resting in current step
  sinceCollected?: number; // exact minutes since sample collected (sample_collected / in_analysis)
  createdMinutesAgo?: number; // inpatient missing
  pool?: Pool; // round-robin within this pool only (long-TAT types go to inpatients)
};

const SENT_BACK_REASONS = ["haemolysed", "clotted", "insufficient volume", "mislabelled", "wrong tube"];
const CANCEL_REASONS = ["Duplicate request", "Patient declined the test", "Doctor changed the plan", "Requested under the wrong visit"];

function buildSpecs(): Spec[] {
  // The PRD's missing urinalysis "paid at 08:10" (EAT = UTC+3), if that is at least an hour ago.
  const eight10 = new Date(NOW);
  eight10.setUTCHours(5, 10, 0, 0);
  const sincePaid = minutesSince(eight10);
  const pinned: Spec[] = [
    { step: "in_analysis", kind: "old", patient: 0, type: "Full blood count", sinceCollected: 85.5 }, // "1 h 25 min, 25 min over"
    { step: "released_to_patient", kind: "ok", patient: 0, type: "Malaria rapid test", minutesInStep: 40, force: "N" },
    { step: "released_to_doctor", kind: "ok", patient: 0, type: "Random blood sugar", minutesInStep: 20, force: "N" },
    { step: "in_analysis", kind: "ok", patient: 1, type: "HbA1c", sinceCollected: 300 },
    { step: "released_to_doctor", kind: "ok", patient: 1, type: "Urea, electrolytes & creatinine", minutesInStep: 90, force: "H" },
    { step: "released_to_doctor", kind: "ok", patient: 2, type: "Pregnancy test", sensitive: true, minutesInStep: 35 },
    { step: "released_to_patient", kind: "past", patient: 3, type: "Lipid profile" },
    { step: "released_to_patient", kind: "ok", patient: 4, type: "Random blood sugar", force: "H", minutesInStep: 60 },
    { step: "released_to_patient", kind: "ok", patient: 4, type: "Malaria (blood slide)", minutesInStep: 95 },
    { step: "in_analysis", kind: "ok", patient: 4, type: "Liver function tests", sinceCollected: 70 },
    { step: "paid", kind: "missing", patient: 5, type: "Urinalysis", minutesInStep: sincePaid >= 60 ? sincePaid : 180 },
    { step: "paid", kind: "missing", patient: 13, type: "Full blood count", createdMinutesAgo: 30 * 60 }, // inpatient > 24 h
    { step: "released_to_patient", kind: "ok", patient: 114, type: "H. pylori stool antigen", force: "H", minutesInStep: 50 },
    { step: "released_to_patient", kind: "ok", patient: 115, type: "Typhoid (Salmonella antigen)", force: "H", minutesInStep: 35 },
    { step: "released_to_patient", kind: "ok", patient: 116, type: "Urinalysis", force: "H", minutesInStep: 45 },
    { step: "released_to_patient", kind: "ok", patient: 117, type: "Malaria rapid test", force: "H", minutesInStep: 30 },
  ];
  const RESTING: TestStep[] = ["ordered", "paid", "sample_collected", "in_analysis", "sent_back", "released_to_doctor", "released_to_patient", "cancelled"];
  const newTypeSpread: Spec[] = NEW_TYPES.flatMap((type) => {
    const t = typeByName.get(type)!;
    return RESTING.map((step) => ({ step, kind: "ok" as Kind, type, sensitive: t.sensitive, pool: t.tatMinutes > 300 ? "inpatient" as Pool : undefined }));
  });
  const n = (count: number, s: Omit<Spec, "kind"> & { kind?: Kind }) =>
    Array.from({ length: count }, () => ({ kind: "ok" as Kind, ...s }));
  return [
    ...pinned,
    ...newTypeSpread,
    // ordered 30
    ...n(22, { step: "ordered" }),
    ...n(6, { step: "ordered", kind: "old" }),
    ...n(2, { step: "ordered", kind: "missing" }),
    // paid 34 (2 pinned)
    ...n(14, { step: "paid" }),
    ...n(3, { step: "paid", sensitive: true }),
    ...n(7, { step: "paid", kind: "old" }),
    ...n(8, { step: "paid", kind: "missing" }),
    // sample_collected 30
    ...n(21, { step: "sample_collected" }),
    ...n(2, { step: "sample_collected", recollected: true }),
    ...n(7, { step: "sample_collected", kind: "old" }),
    // in_analysis 40 (3 pinned)
    ...n(23, { step: "in_analysis" }),
    ...n(3, { step: "in_analysis", sensitive: true }),
    ...n(2, { step: "in_analysis", recollected: true }),
    ...n(1, { step: "in_analysis", type: "Blood culture", patient: 10, sinceCollected: 20 * 60 }),
    ...n(8, { step: "in_analysis", kind: "old" }),
    // sent_back 14
    ...n(7, { step: "sent_back" }),
    ...n(3, { step: "sent_back", fromPaid: true }),
    ...n(2, { step: "sent_back", kind: "old" }),
    ...n(2, { step: "sent_back", kind: "missing" }),
    // released_to_doctor 55 (3 pinned)
    ...n(40, { step: "released_to_doctor" }),
    ...n(4, { step: "released_to_doctor", sensitive: true }),
    ...n(2, { step: "released_to_doctor", sensitive: true, kind: "past" }), // D39: doctor-only flag after 24 h
    ...n(6, { step: "released_to_doctor", kind: "past" }), // routine, waiting > 24 h
    // released_to_patient 80 (4 pinned)
    ...n(34, { step: "released_to_patient" }),
    ...n(30, { step: "released_to_patient", kind: "past" }),
    ...n(4, { step: "released_to_patient", sensitive: true }),
    ...n(3, { step: "released_to_patient", sensitive: true, kind: "past" }),
    ...n(5, { step: "released_to_patient", recollected: true }),
    // cancelled 18 (2 on visits that have ended: cancelled is never missing)
    ...n(10, { step: "cancelled" }),
    ...n(6, { step: "cancelled", fromPaid: true }),
    ...n(1, { step: "cancelled", patient: 16 }),
    ...n(1, { step: "cancelled", fromPaid: true, patient: 19 }),
  ];
}

// ---------------------------------------------------------------------------
// Build everything in memory
// ---------------------------------------------------------------------------
type VisitRow = {
  id: string; patientId: string; type: VisitType; startedAt: Date; endedAt: Date | null;
  pool: Pool; patientIndex: number; doctor: string | null; nurse: string | null; anchorMinutes: number;
  registeredByUserId: string; outcome: VisitOutcome | null; checkedOutByUserId: string | null;
  billStatus: BillStatus; billPaymentMethod: PaymentMethod | null; billClearedAt: Date | null; billClearedByUserId: string | null;
};
type LabRow = {
  id: string; visitId: string; testTypeId: string; requestedByUserId: string; currentStep: TestStep; stepEnteredAt: Date;
  sampleCollectedAt: Date | null; paymentMethod: PaymentMethod | null; value: string | null; unit: string | null;
  referenceLow: number | null; referenceHigh: number | null; createdAt: Date;
};
type EventRow = { id: string; labTestId: string; fromStep: TestStep | null; toStep: TestStep; actorUserId: string; actorRole: Role; reason: string | null; at: Date };

function main_build() {
  const patients = buildPatients();
  // The demo doctor and nurse each carry a realistic list (~20 patients); the rest go to synthetic
  // clinicians who have no Clerk account (the app shows them as "Doctor").
  const otherDoctors = [staff.doctor[1] ?? "user_seed_doctor_2", "user_seed_doctor_3", "user_seed_doctor_4"];
  const nurses = [pick(staff.nurse, 0, "nurse"), staff.nurse[1] ?? "user_seed_nurse_2", "user_seed_nurse_3"];
  let nurseTurn = 0;
  const visits: VisitRow[] = patients.map((p, i) => {
    const def = PATIENTS[i];
    const type: VisitType = def.type ?? (def.pool === "inpatient" ? "inpatient" : def.pool === "emergency" ? "emergency" : "outpatient");
    const needsNurse = type !== "outpatient" || i % 3 === 0;
    const beforeDoctor = def.stage === "registered" || def.stage === "triaged";
    return {
      id: newId("vis"), patientId: p.id, type, startedAt: NOW, endedAt: null, pool: def.pool, patientIndex: i,
      // patient 0 (Baraka 34) gets the first doctor (Dr Kamau)
      doctor: beforeDoctor ? null
        : i < 10 || i % 10 === 0 || (def.stage && i % 2 === 0) ? pick(staff.doctor, 0, "doctor") : otherDoctors[i % otherDoctors.length],
      nurse: needsNurse && def.stage !== "registered" ? nurses[nurseTurn++ % nurses.length] : null,
      anchorMinutes: 0,
      registeredByUserId: pick(staff.receptionist, i, "receptionist"),
      outcome: null, checkedOutByUserId: null, billStatus: "open", billPaymentMethod: null, billClearedAt: null, billClearedByUserId: null,
    };
  });
  const pools: Record<Pool, VisitRow[]> = { openOut: [], inpatient: [], emergency: [], endedToday: [], endedPast: [] };
  for (const v of visits) pools[v.pool].push(v);
  pools.endedPast.forEach((v, k) => (v.anchorMinutes = [1, 2, 3, 4, 6][k % 5] * 1440 + 120));
  pools.inpatient.forEach((v, k) => (v.anchorMinutes = (1 + (k % 4)) * 1440));
  // The named demo patients (Baraka x2, Faith x2, Wambui, Kiprotich) keep only their pinned tests.
  // The care-flow fixtures (102+) also keep only their pinned tests.
  const rrPool = (...ps: Pool[]) => ps.flatMap((p) => pools[p]).filter((v) => v.patientIndex > 5 && v.patientIndex < FIRST_CARE_FIXTURE);
  const openAll = rrPool("openOut", "emergency", "inpatient");
  const releasedAll = rrPool("openOut", "emergency", "inpatient", "endedToday");
  const rr: Record<string, number> = {};
  const roundRobin = (key: string, list: VisitRow[]) => list[(rr[key] = (rr[key] ?? -1) + 1) % list.length];

  const labTests: LabRow[] = [];
  const events: EventRow[] = [];
  const lab = (i: number) => pick(staff.lab_technician, i, "lab_technician");
  const accounts = (i: number) => pick(staff.accounts_officer, i, "accounts_officer");
  const shortOnly = (v: VisitRow) => v.pool === "openOut" || v.pool === "emergency" || v.pool === "endedToday";
  let sbReason = 0;
  let cancelReason = 0;

  buildSpecs().forEach((spec, idx) => {
    // 1. visit
    const visit =
      spec.patient !== undefined ? visits[spec.patient]
      : spec.pool ? roundRobin(spec.pool, rrPool(spec.pool))
      : spec.kind === "missing" ? roundRobin("missing", rrPool("endedToday"))
      : spec.kind === "past" ? roundRobin("past", rrPool("endedPast"))
      : spec.step === "released_to_patient" ? roundRobin("released", releasedAll)
      : roundRobin("open", openAll);

    // 2. test type
    const typeName =
      spec.type ??
      (spec.sensitive ? SENSITIVE[idx % SENSITIVE.length]
        : (shortOnly(visit) || spec.kind === "old") ? ROUTINE_SHORT[intBetween(0, ROUTINE_SHORT.length - 1)]
        : ROUTINE_ANY[intBetween(0, ROUTINE_ANY.length - 1)]);
    const type = typeByName.get(typeName)!;
    const tat = type.tatMinutes;

    // 3. path of steps up to the current one
    const path: TestStep[] = ["ordered"];
    const after = (...s: TestStep[]) => path.push(...s);
    const collectAndRetake = () => after("paid", "sample_collected", "sent_back", "sample_collected");
    switch (spec.step) {
      case "ordered": break;
      case "paid": after("paid"); break;
      case "sample_collected": if (spec.recollected) collectAndRetake(); else after("paid", "sample_collected"); break;
      case "in_analysis": if (spec.recollected) collectAndRetake(); else after("paid", "sample_collected"); after("in_analysis"); break;
      case "sent_back": after("paid", "sample_collected"); if (spec.fromPaid) after("in_analysis"); after("sent_back"); break;
      case "released_to_doctor":
      case "released_to_patient":
        if (spec.recollected) collectAndRetake(); else after("paid", "sample_collected");
        after("in_analysis", "verified", "released_to_doctor");
        if (spec.step === "released_to_patient") after("released_to_patient");
        break;
      case "cancelled": if (spec.fromPaid) after("paid"); after("cancelled"); break;
      default: throw new Error(`no seed path for ${spec.step}`);
    }

    // 4. how long it has rested in the current step (minutes)
    let rest: number;
    let gapCollectToAnalysis = between(3, 12);
    if (spec.minutesInStep !== undefined) rest = spec.minutesInStep;
    else if (spec.createdMinutesAgo !== undefined) rest = spec.createdMinutesAgo - 20;
    else if (spec.sinceCollected !== undefined) {
      gapCollectToAnalysis = Math.min(gapCollectToAnalysis, spec.sinceCollected * 0.3, 0.5);
      rest = spec.step === "in_analysis" ? spec.sinceCollected - gapCollectToAnalysis : spec.sinceCollected;
    } else if (spec.kind === "past") rest = visit.anchorMinutes - between(0, 100); // always > 24 h
    else if (spec.step === "sample_collected" || spec.step === "in_analysis") {
      const since = spec.kind === "old" ? tat + between(10, 90) : between(0.2, 0.85) * Math.min(tat, 300);
      gapCollectToAnalysis = Math.min(gapCollectToAnalysis, since * 0.3);
      rest = spec.step === "in_analysis" ? since - gapCollectToAnalysis : since;
    } else if (spec.step === "ordered" || spec.step === "paid" || spec.step === "sent_back") {
      rest = spec.kind === "old" ? 30 + between(10, 120) : spec.kind === "missing" ? between(150, 360) : between(2, 25);
    } else if (spec.step === "released_to_doctor") rest = spec.sensitive ? between(15, 240) : between(5, 300);
    else rest = between(5, 360); // released_to_patient, cancelled

    // 5. walk backwards assigning a time to each step
    const times: Date[] = new Array(path.length);
    let t = NOW.getTime() - rest * MIN;
    for (let k = path.length - 1; k >= 0; k--) {
      times[k] = new Date(t);
      if (k === 0) break;
      const to = path[k];
      const from = path[k - 1];
      let gap: number;
      if (to === "paid") gap = between(5, 25);
      else if (to === "sample_collected") gap = from === "sent_back" ? between(15, 40) : between(5, 25);
      else if (to === "in_analysis") gap = gapCollectToAnalysis;
      else if (to === "verified") gap = Math.max(5, between(0.5, 0.95) * tat - gapCollectToAnalysis);
      else if (to === "released_to_doctor") gap = 1 / 60; // same transaction as verified
      else if (to === "released_to_patient") gap = spec.sensitive ? between(30, 300) : between(10, 180);
      else if (to === "sent_back") gap = from === "in_analysis" ? between(10, 30) : between(5, 20);
      else if (to === "cancelled") gap = between(5, 60);
      else gap = 5;
      t -= gap * MIN;
    }
    const createdAt = times[0];

    // 6. events
    const labTestId = newId("lab");
    const collectedByNurse = visit.nurse && idx % 3 === 0;
    path.forEach((to, k) => {
      const from = k === 0 ? null : path[k - 1];
      let actorUserId = lab(idx);
      let actorRole: Role = "lab_technician";
      let reason: string | null = null;
      if (to === "ordered" || to === "cancelled" || to === "released_to_patient") { actorUserId = visit.doctor!; actorRole = "doctor"; }
      if (to === "paid") { actorUserId = accounts(idx); actorRole = "accounts_officer"; }
      if (to === "sample_collected" && collectedByNurse) { actorUserId = visit.nurse!; actorRole = "nurse"; }
      if (to === "sent_back") reason = SENT_BACK_REASONS[sbReason++ % SENT_BACK_REASONS.length];
      if (to === "cancelled") reason = CANCEL_REASONS[cancelReason++ % CANCEL_REASONS.length];
      events.push({ id: newId("evt"), labTestId, fromStep: from, toStep: to, actorUserId, actorRole, reason, at: times[k] });
    });

    // 7. the test row
    const lastCollect = path.lastIndexOf("sample_collected");
    const hasValue = path.includes("verified");
    const result = hasValue ? resultFor(typeName, spec.force) : null;
    labTests.push({
      id: labTestId,
      visitId: visit.id,
      testTypeId: typeName, // replaced by the real id at insert time
      requestedByUserId: visit.doctor!,
      currentStep: spec.step,
      stepEnteredAt: times[path.length - 1],
      // a send-back clears the collection time (02-design §4); a retake sets it again
      sampleCollectedAt: spec.step === "sent_back" || lastCollect < 0 ? null : times[lastCollect],
      paymentMethod: path.includes("paid") ? (["cash", "mpesa", "mpesa", "insurance", "sha"] as PaymentMethod[])[idx % 5] : null,
      value: result?.value ?? null,
      unit: result?.unit ?? null,
      referenceLow: result?.referenceLow ?? null,
      referenceHigh: result?.referenceHigh ?? null,
      createdAt,
    });
  });

  // 8. visit windows: start before the first test; ended outpatients leave after their last front-desk step
  const preLab = new Set<TestStep>(["ordered", "paid", "sample_collected", "sent_back", "cancelled"]);
  for (const v of visits) {
    const tests = labTests.filter((lt) => lt.visitId === v.id);
    const firstCreated = Math.min(NOW.getTime(), ...tests.map((lt) => lt.createdAt.getTime()));
    const defaultStart = v.pool === "inpatient" ? NOW.getTime() - v.anchorMinutes * MIN
      : v.pool === "endedPast" ? NOW.getTime() - v.anchorMinutes * MIN
      : NOW.getTime() - between(30, 240) * MIN;
    const early = ({ registered: [5, 20], triaged: [20, 50], with_doctor: [40, 100] } as Partial<Record<Stage, number[]>>)[PATIENTS[v.patientIndex].stage!];
    if (early) { v.startedAt = ago(between(early[0], early[1])); continue; }
    v.startedAt = new Date(Math.min(defaultStart, firstCreated - between(10, 40) * MIN));
    if (v.pool === "endedToday" || v.pool === "endedPast") {
      const ids = new Set(tests.map((lt) => lt.id));
      const lastFront = Math.max(v.startedAt.getTime(), ...events.filter((e) => ids.has(e.labTestId) && preLab.has(e.toStep)).map((e) => e.at.getTime()));
      v.endedAt = new Date(Math.min(NOW.getTime() - 5 * MIN, lastFront + 20 * MIN));
    }
  }

  const care = buildCare(patients, visits, labTests, events, nurses);

  // 9. assigned clinicians. An assignment ends with the visit only when every test on it is finished
  //    (released to patient or cancelled); otherwise the doctor stays responsible for the open results.
  const assignments: { id: string; visitId: string; staffUserId: string; role: ClinicianRole; assignedAt: Date; endedAt: Date | null }[] = [];
  for (const v of visits) {
    const done = labTests.filter((lt) => lt.visitId === v.id).every((lt) => lt.currentStep === "released_to_patient" || lt.currentStep === "cancelled");
    const endedAt = v.endedAt && done ? v.endedAt : null;
    if (v.doctor) assignments.push({ id: newId("asg"), visitId: v.id, staffUserId: v.doctor, role: "doctor", assignedAt: v.startedAt, endedAt });
    if (v.nurse) assignments.push({ id: newId("asg"), visitId: v.id, staffUserId: v.nurse, role: "nurse", assignedAt: v.startedAt, endedAt });
  }

  return { patients, visits, labTests, events, assignments, ...care };
}

// ---------------------------------------------------------------------------
// Care flow on the same visits: triage, referrals, reports, prescriptions, bills, checkout, grants
// ---------------------------------------------------------------------------
/** [complaint, [temperature °C, systolic, diastolic, pulse, SpO2]] */
const COMPLAINTS: Record<VisitType, [string, number[]][]> = {
  outpatient: [
    ["Fever, headache and body aches for 3 days", [38.2, 122, 78, 96, 98]],
    ["High fever and chills since last night", [39.1, 118, 74, 108, 97]],
    ["Cough and sore throat for a week", [37.4, 120, 80, 84, 97]],
    ["Burning when passing urine", [37.3, 118, 76, 82, 99]],
    ["Very thirsty, tired and passing urine often", [36.9, 134, 86, 86, 98]],
    ["Diarrhoea and stomach cramps for 2 days", [37.6, 112, 70, 92, 98]],
    ["Upper abdominal pain and heartburn after meals", [36.8, 126, 82, 78, 99]],
    ["Headaches; known high blood pressure, ran out of tablets", [36.8, 168, 102, 88, 98]],
    ["Feeling weak and dizzy, tires easily", [36.7, 104, 66, 98, 98]],
    ["Joint pains and swelling of the knees", [36.9, 132, 84, 80, 98]],
    ["Always tired and cold, gaining weight", [36.4, 128, 84, 62, 98]],
    ["Missed period, nausea in the mornings", [36.9, 112, 72, 86, 99]],
  ],
  emergency: [
    ["Chest pain since morning, sweating", [36.9, 178, 104, 118, 95]],
    ["Difficulty breathing and wheezing", [37.8, 130, 84, 124, 88]],
    ["Road accident: cut on the leg with heavy bleeding", [36.5, 96, 60, 126, 96]],
    ["Vomiting blood since this morning", [36.8, 102, 64, 112, 97]],
    ["Found collapsed at home, unresponsive", [35.4, 84, 50, 132, 86]],
  ],
  inpatient: [
    ["Admitted: severe pneumonia, on oxygen", [38.9, 110, 70, 116, 91]],
    ["Admitted: very high sugars, drowsy", [37.1, 140, 88, 104, 97]],
    ["Admitted: severe malaria, vomiting and weak", [39.6, 98, 62, 122, 96]],
    ["Admitted: swollen legs and breathless lying flat", [36.8, 164, 98, 108, 92]],
    ["Admitted: dehydrated from diarrhoea", [37.9, 92, 58, 118, 97]],
  ],
};
const REFERRAL_NOTES: Record<Department, string> = {
  lab: "",
  pharmacy: "Dispense as prescribed.",
  radiology: "CXR PA: ?pneumonia / ?cardiomegaly.",
  physiotherapy: "Mechanical low back pain. Assess, exercise plan.",
  specialist_clinic: "MOPC review: BP poorly controlled on current Rx.",
  nutrition: "Diet advice: raised sugar and lipids, weight reduction.",
  counselling: "Psychosocial support and adherence counselling.",
};
const OTHER_DEPARTMENTS: Department[] = ["radiology", "physiotherapy", "specialist_clinic", "nutrition", "counselling"];
const DONE_STEPS = new Set<TestStep>(["released_to_doctor", "released_to_patient", "cancelled"]);
const RELEASED = new Set<TestStep>(["released_to_doctor", "released_to_patient"]);

type Referral = { id: string; visitId: string; department: Department; note: string | null; status: ReferralStatus; referredByUserId: string; updatedByUserId: string | null; createdAt: Date; updatedAt: Date };
type Rx = {
  id: string; visitId: string; prescribedByUserId: string; priceKes: number; counselledAt: Date | null; counselledByUserId: string | null; createdAt: Date;
  dispensedAt?: Date | null; dispensedByUserId?: string | null; notDispensedAt?: Date | null; notDispensedReason?: string | null;
};

function buildCare(patients: ReturnType<typeof buildPatients>, visits: VisitRow[], labTests: LabRow[], events: EventRow[], nurses: string[]) {
  const latest = NOW.getTime() - MIN;
  const clamp = (ms: number) => new Date(Math.min(ms, latest));
  const later = (d: Date, lo: number, hi: number) => clamp(d.getTime() + between(lo, hi) * MIN);
  const eventAt = (labTestId: string, step: TestStep) => events.find((e) => e.labTestId === labTestId && e.toStep === step)?.at;
  const accounts = pick(staff.accounts_officer, 0, "accounts_officer");
  const reception = pick(staff.receptionist, 0, "receptionist");

  const triages: Record<string, unknown>[] = [];
  const referrals: Referral[] = [];
  const reports: { id: string; labTestId: string; patientSummary: string; clinicalNote: string; doctorUserId: string; createdAt: Date }[] = [];
  const prescriptions: Rx[] = [];
  const lines: Record<string, unknown>[] = [];
  const pharmacist = pick(staff.pharmacist, 0, "pharmacist");
  let pharmTurn = 0;
  let overrides = 0, extra = 0, rxTurn = 0, ended = 0, doneOpen = 0, triageTurn = 0;

  for (const v of visits) {
    const def = PATIENTS[v.patientIndex];
    const fixture = v.patientIndex >= FIRST_CARE_FIXTURE;
    const tests = labTests.filter((lt) => lt.visitId === v.id);
    if (def.stage === "registered") continue;

    // Triage: Nimmi suggests from the vitals and complaint; the nurse decides (a few overrides).
    const list = COMPLAINTS[v.type];
    const [complaint, [t, s, d, p, o]] = list[(def.complaint ?? v.patientIndex) % list.length];
    const child = def.age < 12;
    const vitals = {
      temperatureC: +(t + between(-0.3, 0.3)).toFixed(1),
      systolic: child ? null : Math.round(s + between(-6, 6)),
      diastolic: child ? null : Math.round(d + between(-4, 4)),
      pulse: Math.round(p + (child ? 20 : 0) + between(-5, 5)),
      spo2: Math.min(100, Math.round(o + between(-1, 1))),
    };
    const suggested = suggestTriage({ ...vitals, complaint, ageYears: def.age });
    let category: TriageCategory = suggested;
    if (v.type === "outpatient" && !fixture && suggested !== "emergency" && ++triageTurn % 16 === 9) { category = suggested === "queue" ? "priority" : "queue"; overrides++; }
    v.nurse ??= fixture && v.patientIndex % 2 === 0 ? nurses[0] : nurses[1 + (v.patientIndex % 2)];
    const triageAt = later(v.startedAt, 3, 8);
    triages.push({
      id: newId("tri"), visitId: v.id, complaint, ...vitals, weightKg: +(def.age < 18 ? 3.5 + def.age * 2.8 : between(48, 92)).toFixed(1),
      suggested, category, nurseUserId: v.nurse, at: triageAt,
    });
    if (!v.doctor) continue;

    // Referrals. The lab referral mirrors the visit's lab tests.
    const visitReferrals: Referral[] = [];
    const refer = (department: Department, note: string | null, status: ReferralStatus, createdAt: Date, updatedAt: Date) =>
      visitReferrals.push({ id: newId("ref"), visitId: v.id, department, note, status, referredByUserId: v.doctor!, updatedByUserId: status === "pending" ? null : v.nurse ?? v.doctor, createdAt, updatedAt: status === "pending" ? createdAt : updatedAt });
    if (tests.length) {
      const status: ReferralStatus = tests.every((lt) => DONE_STEPS.has(lt.currentStep)) ? "done"
        : tests.some((lt) => lt.currentStep !== "ordered" && lt.currentStep !== "paid") ? "seen" : "pending";
      const first = new Date(Math.min(...tests.map((lt) => lt.createdAt.getTime())));
      const last = new Date(Math.max(...tests.map((lt) => lt.stepEnteredAt.getTime())));
      refer("lab", tests.map((lt) => typeByName.get(lt.testTypeId)!.aliases[0]).join(", "), status, first, last);
    }
    if ((!fixture && v.patientIndex % 4 === 1) || def.outcome) {
      const k = extra++;
      const status: ReferralStatus = v.endedAt ? "done" : (["pending", "seen", "done"] as const)[k % 3];
      const createdAt = later(triageAt, 10, 30);
      const department: Department = def.outcome === "deceased" ? "radiology" : def.outcome ? "specialist_clinic" : OTHER_DEPARTMENTS[k % OTHER_DEPARTMENTS.length];
      refer(department, REFERRAL_NOTES[department], status, createdAt, later(createdAt, 10, 40));
    }

    // Doctor reports on ~40% of released results (always the demo patients' and fixtures'), and medicines when the result calls for them.
    const forced = v.patientIndex === 0 || v.patientIndex === 4 || fixture;
    const rxLines: string[] = [];
    let rxAt = 0;
    for (const lt of tests.filter((x) => RELEASED.has(x.currentStep))) {
      if (!forced && rand() >= 0.4) continue;
      const flag = resultFlag(lt.testTypeId, lt.value!, lt.referenceLow, lt.referenceHigh);
      const plan = CARE[lt.testTypeId][flag] ?? CARE[lt.testTypeId].N!;
      const shown = `${lt.value}${lt.unit ? ` ${lt.unit.replace(/ \(.*\)$/, "")}` : ""}`;
      const toDoctor = eventAt(lt.id, "released_to_doctor")!.getTime();
      const toPatient = eventAt(lt.id, "released_to_patient")?.getTime() ?? Math.min(latest, toDoctor + 60 * MIN);
      const createdAt = new Date(toDoctor + (toPatient - toDoctor) * between(0.2, 0.8)); // written before release to the patient
      reports.push({ id: newId("rep"), labTestId: lt.id, patientSummary: plan.summary.replaceAll("{v}", shown), clinicalNote: plan.note.replaceAll("{v}", shown), doctorUserId: v.doctor, createdAt });
      if (def.age >= 12) for (const drug of plan.drugs ?? []) if (!rxLines.includes(drug)) { rxLines.push(drug); rxAt = Math.max(rxAt, createdAt.getTime()); }
    }
    if (rxLines.length) {
      const id = newId("rx");
      const chosen = rxLines.slice(0, 3).map((drug) => FORMULARY.find((f) => f.drug === drug)!);
      for (const f of chosen) {
        const [dose, frequency, duration, instructions] = DOSING[f.drug];
        lines.push({ id: newId("med"), prescriptionId: id, drug: f.drug, strength: f.strength, dose, frequency, duration, instructions, priceKes: f.priceKes });
      }
      const createdAt = clamp(rxAt + 2 * MIN);
      const counselled = v.endedAt || rxTurn++ % 2 === 0;
      const counselledAt = counselled ? later(createdAt, 5, 15) : null;
      prescriptions.push({ id, visitId: v.id, prescribedByUserId: v.doctor, priceKes: chosen.reduce((n, f) => n + f.priceKes, 0), counselledAt, counselledByUserId: counselled ? v.nurse : null, createdAt });
      const labDone = visitReferrals.every((r) => r.department !== "lab" || r.status === "done");
      // Open visits spread across the pharmacy queue (D76); fixtures keep the stage their test expects.
      const status: ReferralStatus = v.endedAt || def.stage ? "done" : (["pending", "seen", "done", "pending", "done"] as const)[pharmTurn++ % 5];
      refer("pharmacy", REFERRAL_NOTES.pharmacy, status, createdAt, later(createdAt, 5, 20));
      const ref = visitReferrals.at(-1)!;
      const rx = prescriptions.at(-1)!;
      if (status !== "pending") ref.updatedByUserId = pharmacist;
      if (status === "done") {
        rx.dispensedByUserId = pharmacist;
        if (!v.endedAt && !def.stage && pharmTurn % 3 === 0) Object.assign(rx, { notDispensedAt: ref.updatedAt, notDispensedReason: "Out of stock at the pharmacy" });
        else rx.dispensedAt = ref.updatedAt;
      }
    }
    referrals.push(...visitReferrals);

    // Bill and checkout.
    const rx = prescriptions.filter((x) => x.visitId === v.id);
    if (v.endedAt) {
      const k = ended++;
      const lastCare = Math.max(triageAt.getTime(), ...rx.map((x) => (x.counselledAt ?? x.createdAt).getTime()),
        ...visitReferrals.filter((r) => r.department !== "lab").map((r) => r.updatedAt.getTime()));
      v.endedAt = clamp(Math.max(v.endedAt.getTime(), lastCare + between(8, 15) * MIN));
      v.billClearedAt = new Date(Math.min(v.endedAt.getTime() - MIN, lastCare + between(3, 6) * MIN));
      v.billClearedByUserId = accounts;
      if (k % 7 === 3 || v.patientIndex === 118) v.billStatus = "waived";
      else {
        v.billStatus = "paid";
        v.billPaymentMethod = patients[v.patientIndex].shaNumber && k % 3 === 0 ? "sha" : (["mpesa", "cash", "mpesa", "insurance"] as const)[k % 4];
      }
      v.outcome = def.outcome ?? (k % 9 === 4 ? "admitted" : k % 9 === 7 ? "referred_out" : "discharged_home");
      // A death is recorded by the doctor; an admission by the nurse; everyone else leaves through reception.
      v.checkedOutByUserId = v.outcome === "deceased" ? v.doctor : v.outcome === "admitted" ? v.nurse : reception;
    } else if (visitReferrals.length && visitReferrals.every((r) => r.status === "done")) {
      if (def.stage === "ready_to_leave" || (!fixture && doneOpen++ % 3 === 1)) {
        const lastCare = Math.max(...visitReferrals.map((r) => r.updatedAt.getTime()), ...rx.map((x) => (x.counselledAt ?? x.createdAt).getTime()));
        Object.assign(v, { billStatus: "paid", billPaymentMethod: v.patientIndex % 2 ? "mpesa" : "cash", billClearedAt: clamp(lastCare + 3 * MIN), billClearedByUserId: accounts });
      }
    }
  }

  // Access grants and a short "who viewed my record" history for Baraka Otieno (34).
  const [baraka, wambui] = [patients[0], patients[4]];
  const [drKamau, nurseNjeri] = [pick(staff.doctor, 0, "doctor"), nurses[0]];
  const barakaUser = baraka.clerkUserId ?? "user_seed_patient_baraka";
  const grant = (patientId: string, staffUserId: string, staffRole: Role, reason: string, grantedByUserId: string, grantedMinutesAgo: number, expiresAt: Date | null = null, revokedAt: Date | null = null) =>
    ({ id: newId("grt"), patientId, staffUserId, staffRole, reason, grantedByUserId, grantedAt: ago(grantedMinutesAgo), expiresAt, revokedAt });
  const grants = [
    grant(baraka.id, drKamau, "doctor", "My doctor for this visit. Please follow up my results.", barakaUser, 70),
    grant(baraka.id, nurseNjeri, "nurse", "The nurse looking after me today.", barakaUser, 65),
    grant(baraka.id, "user_seed_doctor_2", "doctor", "Second opinion on my blood sugar last month.", barakaUser, 30 * 1440, ago(23 * 1440)),
    grant(wambui.id, "user_seed_nurse_2", "nurse", "Nurse at the diabetes clinic.", wambui.clerkUserId ?? "user_seed_patient_wambui", 3 * 1440, null, ago(1440)),
    grant(patients[1].id, "user_seed_doctor_3", "doctor", "Second opinion on raised creatinine.", drKamau, 600, new Date(NOW.getTime() + 7 * 1440 * MIN)),
  ];
  const barakaTests = labTests.filter((lt) => lt.visitId === visits[0].id);
  const testOf = (name: string) => barakaTests.find((lt) => lt.testTypeId === name)!.id;
  const log = (actorUserId: string, actorRole: Role, action: "view_clinical" | "view_value" | "grant_access", minutesAgo: number, labTestId: string | null = null) =>
    ({ id: newId("log"), actorUserId, actorRole, patientId: baraka.id, labTestId, action, outcome: "allowed" as const, at: ago(minutesAgo) });
  const accessLogs = [
    log(barakaUser, "patient", "grant_access", 70),
    log(barakaUser, "patient", "grant_access", 65),
    log(drKamau, "doctor", "view_clinical", 60),
    log(nurseNjeri, "nurse", "view_clinical", 50),
    log(drKamau, "doctor", "view_value", 45, testOf("Malaria rapid test")),
    log(nurseNjeri, "nurse", "view_value", 35, testOf("Malaria rapid test")),
    log(drKamau, "doctor", "view_value", 12, testOf("Random blood sugar")),
  ];

  return { triages, referrals, reports, prescriptions, lines, grants, accessLogs, overrides };
}

// ---------------------------------------------------------------------------
// Flag rules (mirrors 02-design §2 "Clocks" and "Missing"; used only to print the proof)
// ---------------------------------------------------------------------------
function flagOf(lt: { currentStep: TestStep; stepEnteredAt: Date; createdAt: Date; sampleCollectedAt: Date | null },
  tat: number, sensitive: boolean, visit: { type: VisitType; endedAt: Date | null }): "ok" | "old" | "missing" {
  const s = lt.currentStep;
  if ((s === "ordered" || s === "paid" || s === "sent_back") &&
      (visit.endedAt || (visit.type !== "outpatient" && minutesSince(lt.createdAt) > 1440))) return "missing";
  const inStep = minutesSince(lt.stepEnteredAt);
  if (s === "ordered" || s === "paid" || s === "sent_back") return inStep > 30 ? "old" : "ok";
  if (s === "sample_collected" || s === "in_analysis") return minutesSince(lt.sampleCollectedAt!) > tat ? "old" : "ok";
  if (s === "released_to_doctor") return inStep > 1440 ? "old" : "ok"; // sensitive: doctor-only flag (D39)
  return "ok";
}

// Shift notes (D73) on two of every three triaged open visits, so My patients shows some notes due.
const NOTES = [
  "Settled. Eating and drinking well.",
  "Mild headache, given water and rest. Will review in an hour.",
  "Afebrile now. Walking without help.",
  "Slept poorly, pain 4 out of 10. Told the doctor.",
  "Anxious about the results; explained the wait.",
];
function buildNursingNotes(visits: { id: string; endedAt: Date | null; nurse?: string | null }[], triages: { visitId: string; at: Date }[]) {
  return visits
    .filter((v) => !v.endedAt && v.nurse)
    .flatMap((v, i) => {
      const triage = triages.find((t) => t.visitId === v.id);
      if (!triage || i % 3 === 2) return [];
      const createdAt = new Date(Math.min(NOW.getTime() - 2 * MIN, triage.at.getTime() + (5 + (i % 4) * 10) * MIN));
      return [{
        id: newId("note"), visitId: v.id, authorUserId: v.nurse!, shift: shiftAt(createdAt), shiftDate: new Date(`${dutySlot(createdAt).date}T00:00:00Z`), note: NOTES[i % NOTES.length], createdAt,
        temperatureC: i % 2 ? +(36.6 + (i % 5) / 10).toFixed(1) : null, pulse: i % 2 ? 72 + (i % 9) : null, spo2: i % 2 ? 96 + (i % 3) : null,
      }];
    });
}

// Duty roster (D75): yesterday through the next 7 days. Every shift has a nurse and a doctor; the demo
// nurse (Njeri, in charge) and Dr Kamau work days, the second nurse and doctor cover afternoons and nights,
// and the single-person roles work the day shifts so every demo account is on duty in the daytime.
function buildRoster() {
  const [njeri, akinyi] = staff.nurse;
  const [kamau, halima] = staff.doctor;
  const today = new Date(NOW.getTime() + 3 * 60 * MIN).toISOString().slice(0, 10); // the EAT calendar day
  const rows: { staffUserId: string; role: Role; date: Date; shift: Shift }[] = [];
  for (let d = -1; d <= 7; d++) {
    const date = new Date(new Date(`${today}T00:00:00Z`).getTime() + d * 1440 * MIN);
    const on = (role: Role, ids: (string | undefined)[], shifts: Shift[]) =>
      ids.filter((id): id is string => Boolean(id)).forEach((staffUserId) => shifts.forEach((shift) => rows.push({ staffUserId, role, date, shift })));
    const dayOff = (d + 7) % 7 === 5; // one weekday off for the day team; the second nurse and doctor cover it
    on("nurse", [njeri], dayOff ? [] : ["morning", "afternoon"]);
    on("doctor", [kamau], dayOff ? [] : ["morning", "afternoon"]);
    on("nurse", [akinyi], dayOff ? ["morning", "afternoon", "night"] : ["afternoon", "night"]);
    on("doctor", [halima], dayOff ? ["morning", "afternoon", "night"] : ["afternoon", "night"]);
    for (const role of ["pharmacist", "lab_technician", "receptionist", "accounts_officer"] as const) on(role, staff[role], ["morning", "afternoon"]);
  }
  return rows;
}

// ---------------------------------------------------------------------------
async function main() {
  const url = process.env.DATABASE_URL ?? process.env.DATABASE_URL_UNPOOLED;
  if (!url) throw new Error("DATABASE_URL is not set");
  const prisma = new PrismaClient({ adapter: new PrismaNeon({ connectionString: url }) });

  const placeholders = Object.entries(staff).flatMap(([role, ids]) =>
    role.startsWith("_") ? [] : (Array.isArray(ids) ? ids : Object.values(ids)).filter(isPlaceholder).map(() => role));
  if (placeholders.length) console.warn(`seed-staff.json: ${placeholders.length} placeholder id(s) still in place (${[...new Set(placeholders)].join(", ")}); seeding anyway.`);

  const { patients, visits, labTests, events, assignments, triages, referrals, reports, prescriptions, lines, grants, accessLogs, overrides } = main_build();
  const nursingNotes = buildNursingNotes(visits, triages as { visitId: string; at: Date }[]);

  await prisma.$transaction(async (tx) => {
    await tx.$executeRawUnsafe(
      `TRUNCATE "DutyShift", "NursingNote", "AccessLog", "AccessGrant", "ResultCode", "MedicationLine", "Prescription", "DoctorReport", "Referral", "Triage", "TestEvent", "LabTest", "StaffAssignment", "Visit", "TestType", "Patient" CASCADE`);
    const types = await tx.testType.createManyAndReturn({ data: TEST_TYPES, select: { id: true, canonicalName: true } });
    const typeId = new Map(types.map((t) => [t.canonicalName, t.id]));
    await tx.patient.createMany({ data: patients });
    await tx.visit.createMany({ data: visits.map(({ pool, patientIndex, doctor, nurse, anchorMinutes, ...row }) => row) });
    await tx.staffAssignment.createMany({ data: assignments });
    await tx.labTest.createMany({ data: labTests.map((lt) => ({ ...lt, testTypeId: typeId.get(lt.testTypeId)! })) });
    await tx.testEvent.createMany({ data: events });
    await tx.triage.createMany({ data: triages as never });
    await tx.referral.createMany({ data: referrals });
    await tx.doctorReport.createMany({ data: reports });
    await tx.prescription.createMany({ data: prescriptions });
    await tx.medicationLine.createMany({ data: lines as never });
    await tx.accessGrant.createMany({ data: grants });
    await tx.nursingNote.createMany({ data: nursingNotes });
    await tx.dutyShift.createMany({ data: buildRoster() });
    // The app writes AccessLog only through lib/access.ts; the seed adds a short history so "who viewed my record" has rows.
    await tx.accessLog.createMany({ data: accessLogs });
  }, { timeout: 180_000, maxWait: 30_000 });

  // ---- proof ---------------------------------------------------------------
  const rows = await prisma.labTest.findMany({
    include: { testType: true, visit: { include: { patient: true } }, events: { orderBy: { at: "asc" } } },
  });
  const counts = {
    TestType: await prisma.testType.count(), Patient: await prisma.patient.count(), Visit: await prisma.visit.count(),
    StaffAssignment: await prisma.staffAssignment.count(), LabTest: rows.length, TestEvent: await prisma.testEvent.count(),
    Triage: await prisma.triage.count(), Referral: await prisma.referral.count(), DoctorReport: await prisma.doctorReport.count(),
    Prescription: await prisma.prescription.count(), MedicationLine: await prisma.medicationLine.count(), AccessGrant: await prisma.accessGrant.count(), AccessLog: await prisma.accessLog.count(),
    NursingNote: await prisma.nursingNote.count(), DutyShift: await prisma.dutyShift.count(),
  };
  console.log("\nRows:", counts);

  const steps: TestStep[] = ["ordered", "paid", "sample_collected", "in_analysis", "verified", "released_to_doctor", "released_to_patient", "sent_back", "cancelled"];
  const table = steps.map((s) => {
    const r = rows.filter((x) => x.currentStep === s);
    const flags = r.map((x) => flagOf(x, x.testType.tatMinutes, x.testType.sensitive, x.visit));
    return { step: s, total: r.length, ok: flags.filter((f) => f === "ok").length, old: flags.filter((f) => f === "old").length,
      missing: flags.filter((f) => f === "missing").length, sensitive: r.filter((x) => x.testType.sensitive).length };
  });
  console.log("\nTests per step and flag (flags computed with the 02-design rules at seed time):");
  console.table(table);

  // consistency checks
  const problems: string[] = [];
  for (const x of rows) {
    const last = x.events[x.events.length - 1];
    if (!last || last.toStep !== x.currentStep) problems.push(`${x.id}: last event ${last?.toStep} != ${x.currentStep}`);
    if (last && last.at.getTime() !== x.stepEnteredAt.getTime()) problems.push(`${x.id}: stepEnteredAt != last event`);
    for (let k = 1; k < x.events.length; k++) if (x.events[k].fromStep !== x.events[k - 1].toStep) problems.push(`${x.id}: broken chain`);
    if (x.createdAt < x.visit.startedAt) problems.push(`${x.id}: created before visit start`);
    if (x.events.some((e) => e.at > NOW)) problems.push(`${x.id}: event in the future`);
    if (x.currentStep === "cancelled" && flagOf(x, x.testType.tatMinutes, x.testType.sensitive, x.visit) !== "ok") problems.push(`${x.id}: cancelled flagged`);
  }
  console.log(`\nHistory consistency: ${problems.length === 0 ? "OK (every chain ends at the current step, no future events)" : problems.join("\n")}`);

  const cases = {
    "missing (outpatient visit ended)": rows.filter((x) => flagOf(x, x.testType.tatMinutes, x.testType.sensitive, x.visit) === "missing" && x.visit.type === "outpatient").length,
    "missing (inpatient > 24 h)": rows.filter((x) => flagOf(x, x.testType.tatMinutes, x.testType.sensitive, x.visit) === "missing" && x.visit.type !== "outpatient").length,
    "sent_back then retaken (history)": rows.filter((x) => x.events.some((e) => e.toStep === "sent_back") && x.currentStep !== "sent_back").length,
    "cancelled on an ended visit (not missing)": rows.filter((x) => x.currentStep === "cancelled" && x.visit.endedAt).length,
    "sensitive waiting for doctor release": rows.filter((x) => x.testType.sensitive && x.currentStep === "released_to_doctor").length,
    "sensitive waiting > 24 h (D39, doctor-only flag)": rows.filter((x) => x.testType.sensitive && x.currentStep === "released_to_doctor" && minutesSince(x.stepEnteredAt) > 1440).length,
    "sensitive released to patient": rows.filter((x) => x.testType.sensitive && x.currentStep === "released_to_patient").length,
    "values outside reference range": rows.filter((x) => x.value && x.referenceHigh && (Number(x.value) > Number(x.referenceHigh) || (x.referenceLow && Number(x.value) < Number(x.referenceLow)))).length,
    "patients without national ID": patients.filter((p) => !p.nationalId).length,
    "patients without SHA number": patients.filter((p) => !p.shaNumber).length,
    "revoked patient codes": patients.filter((p) => p.patientCodeRevokedAt).length,
    "patients linked to a Clerk sign-in": patients.filter((p) => p.clerkUserId).length,
  };
  console.log("\nDemo cases:");
  console.table(cases);

  const baraka = rows.filter((x) => x.visit.patient.name === "Baraka Otieno");
  console.log("\nSame-name pair 'Baraka Otieno':");
  for (const p of patients.filter((q) => q.name === "Baraka Otieno"))
    console.log(`  code ${p.patientCode}  phone …${p.phone.slice(-4)}  ID ${p.nationalId ?? "—"}  SHA ${p.shaNumber ?? "—"}  tests: ${baraka.filter((x) => x.visit.patientId === p.id).map((x) => `${x.testType.canonicalName} [${x.currentStep}]`).join(", ")}`);
  const fbc = baraka.find((x) => x.testType.canonicalName === "Full blood count" && x.currentStep === "in_analysis")!;
  console.log(`  Baraka (34) FBC: in analysis ${Math.floor(minutesSince(fbc.stepEnteredAt))} min, ${Math.floor(minutesSince(fbc.sampleCollectedAt!) - 60)} min over TAT`);
  const revoked = patients.find((p) => p.patientCodeRevokedAt)!;
  console.log(`  Revoked code for the "No patient found" demo: ${revoked.patientCode}`);

  const caseload = (userId: string) => new Set(assignments.filter((a) => a.staffUserId === userId && !a.endedAt).map((a) => a.visitId)).size;
  console.log(`\nDemo doctor: ${caseload(staff.doctor[0])} patients with an open assignment; demo nurse: ${caseload(staff.nurse[0])}.`);

  // Cheat-sheet for demoing search, taken from the generated rows.
  const who = (i: number) => `${PATIENTS[i].name} (${PATIENTS[i].age})`;
  const first2 = (field: "phone" | "nationalId" | "shaNumber", idx: number[]) =>
    idx.filter((i) => patients[i][field]).slice(0, 2).map((i) => `${patients[i][field]}  -> ${who(i)}`);
  const namesSeen = (name: string) => PATIENTS.filter((p) => p.name.startsWith(name)).map((p) => `${p.name} (${p.age})`).join(", ");
  console.log("\nHow to search (synthetic data):");
  for (const n of ["Baraka Otieno", "Mary Wanjiku", "Gurpreet Singh"]) console.log(`  name   "${n}"  -> ${namesSeen(n)}`);
  for (const l of first2("phone", [42, 43])) console.log(`  phone  ${l}`);
  for (const l of first2("nationalId", [40, 41])) console.log(`  ID     ${l}`);
  for (const l of first2("shaNumber", [46, 44, 45, 0])) console.log(`  SHA    ${l}`);
  for (const i of [0, 4, 1]) console.log(`  code   ${patients[i].patientCode}  -> ${who(i)}`);
  console.log(`  code   ${revoked.patientCode}  -> revoked: "No patient found"`);

  // ---- care-flow proof ------------------------------------------------------
  const vrows = await prisma.visit.findMany({
    include: { patient: true, triage: true, assignments: true, referrals: true, prescriptions: { include: { lines: true } }, labTests: { include: { testType: true, report: true } } },
    orderBy: { startedAt: "asc" },
  });
  const stageOf = (v: (typeof vrows)[number]) => visitStage({
    endedAt: v.endedAt, triaged: !!v.triage, doctorAssigned: v.assignments.some((a) => a.role === "doctor"),
    referrals: v.referrals.map((r) => r.status), prescriptions: v.prescriptions.length, billStatus: v.billStatus,
  });
  const tally = (xs: (string | null)[]) => Object.fromEntries([...new Set(xs)].map((x) => [x ?? "—", xs.filter((y) => y === x).length]));
  console.log("\nVisits by stage:", tally(vrows.map(stageOf)));
  console.log("Checked-out visits by outcome:", tally(vrows.filter((v) => v.endedAt).map((v) => v.outcome)));
  console.log("Bills:", tally(vrows.map((v) => `${v.billStatus}${v.billPaymentMethod ? `/${v.billPaymentMethod}` : ""}`)));
  console.log("\nNew test types by step:");
  console.table(NEW_TYPES.map((name) => ({ type: name, ...tally(rows.filter((x) => x.testType.canonicalName === name).map((x) => x.currentStep)) })));
  const tri = vrows.flatMap((v) => (v.triage ? [v.triage] : []));
  console.log(`Triage: ${tri.length} (category ${JSON.stringify(tally(tri.map((t) => t.category)))}; ${overrides} overridden by the nurse; ${tri.filter((t) => t.suggested !== t.category).length} differ from the suggestion)`);
  const refs = vrows.flatMap((v) => v.referrals);
  console.log("Referrals by department and status:");
  console.table(Object.fromEntries([...new Set(refs.map((r) => r.department))].map((d) => [d, tally(refs.filter((r) => r.department === d).map((r) => r.status))])));
  const rxs = vrows.flatMap((v) => v.prescriptions);
  const releasedCount = rows.filter((x) => RELEASED.has(x.currentStep)).length;
  console.log(`Doctor reports: ${reports.length} of ${releasedCount} released tests (${Math.round((100 * reports.length) / releasedCount)}%)`);
  console.log(`Prescriptions: ${rxs.length} with ${rxs.reduce((n, p) => n + p.lines.length, 0)} medication lines; ${rxs.filter((p) => p.counselledAt).length} counselled by the nurse`);
  const active = (g: { expiresAt: Date | null; revokedAt: Date | null }) => !g.revokedAt && (!g.expiresAt || g.expiresAt > NOW);
  console.log(`Access grants: ${grants.filter(active).length} active, ${grants.filter((g) => g.expiresAt && g.expiresAt <= NOW).length} expired, ${grants.filter((g) => g.revokedAt).length} revoked; seeded access-log rows: ${accessLogs.length}`);

  for (const p of vrows.filter((v) => v.patient.patientCode === patients[0].patientCode || v.patient.patientCode === patients[4].patientCode)) {
    const bill = visitBill({ tests: p.labTests.map((x) => ({ priceKes: x.testType.priceKes, currentStep: x.currentStep })), prescriptions: p.prescriptions });
    console.log(`\n${p.patient.name} (${PATIENTS[patients.findIndex((q) => q.id === p.patientId)].age})  code ${p.patient.patientCode}  stage ${stageOf(p)}`);
    console.log(`  triage: "${p.triage?.complaint}"  suggested ${p.triage?.suggested}, nurse chose ${p.triage?.category}`);
    console.log(`  referrals: ${p.referrals.map((r) => `${r.department} [${r.status}]`).join(", ")}`);
    for (const x of p.labTests.filter((t) => t.report)) console.log(`  report on ${x.testType.canonicalName} (${x.value}): "${x.report!.patientSummary}"`);
    for (const rx of p.prescriptions) console.log(`  prescription KES ${rx.priceKes}${rx.counselledAt ? " (counselled)" : ""}: ${rx.lines.map((l) => `${l.drug} ${l.strength}, ${l.dose} ${l.frequency} for ${l.duration}`).join("; ")}`);
    console.log(`  bill: ${p.billStatus}, total KES ${bill.totalKes}, already paid ${bill.alreadyPaidKes}, due ${bill.dueKes}`);
  }
  console.log(`  Baraka Otieno (34) grants: ${grants.filter((g) => g.patientId === patients[0].id).map((g) => `${g.staffRole} ${g.staffUserId} ${active(g) ? "active" : "expired"}`).join("; ")}`);

  const fixtureStages = PATIENTS.flatMap((d, i) => (d.stage ? [[i, d.stage] as const] : []));
  for (const [i, want] of fixtureStages) {
    const got = stageOf(vrows.find((v) => v.patientId === patients[i].id)!);
    if (got !== want) problems.push(`${who(i)}: stage ${got}, expected ${want}`);
  }
  if (vrows.some((v) => v.outcome === "deceased" && (v.patientId === patients[0].id || v.patientId === patients[4].id))) problems.push("a demo patient is deceased");
  for (const rx of rxs) if (rx.priceKes !== rx.lines.reduce((n, l) => n + l.priceKes, 0)) problems.push(`${rx.id}: price != sum of lines`);
  for (const v of vrows) {
    if (v.prescriptions.length && !v.referrals.some((r) => r.department === "pharmacy")) problems.push(`${v.id}: prescription without pharmacy referral`);
    if (v.labTests.length && !v.referrals.some((r) => r.department === "lab")) problems.push(`${v.id}: lab tests without lab referral`);
    if (v.endedAt && (v.billStatus === "open" || !v.outcome || !v.billClearedAt)) problems.push(`${v.id}: checked out with an open bill or no outcome`);
  }
  console.log(`Care-flow consistency: ${problems.length === 0 ? "OK (fixture stages, prices, lab/pharmacy referrals, checked-out bills)" : problems.join("\n")}`);

  console.log("\nWho to search for each visit stage:");
  const stages = [...new Set(vrows.map(stageOf))];
  for (const s of stages) {
    const vs = vrows.filter((v) => stageOf(v) === s);
    const named = vs.filter((v) => patients.findIndex((q) => q.id === v.patientId) >= FIRST_CARE_FIXTURE).concat(vs).slice(0, 3);
    console.log(`  ${s.padEnd(16)} ${[...new Set(named)].map((v) => `${who(patients.findIndex((q) => q.id === v.patientId))} ${v.patient.patientCode}${v.outcome ? ` [${v.outcome}]` : ""}`).join("; ")}`);
  }
  for (const v of vrows.filter((x) => x.outcome && x.outcome !== "discharged_home" && patients.findIndex((q) => q.id === x.patientId) >= FIRST_CARE_FIXTURE))
    console.log(`  ${v.outcome!.padEnd(16)} ${who(patients.findIndex((q) => q.id === v.patientId))} ${v.patient.patientCode}`);

  // append-only trigger proof (nothing is left behind: the failed statement rolls its transaction back)
  const rejected = async (label: string, attempt: () => Promise<unknown>) => {
    try {
      await attempt();
      console.log(`Append-only ${label}: FAILED (allowed)`);
      problems.push(`append-only ${label} allowed`);
    } catch (e) {
      const msg = String((e as Error).message).match(/\w+ is append-only: \w+ is not allowed/)?.[0] ?? "rejected";
      console.log(`Append-only ${label}: OK (${msg})`);
    }
  };
  console.log("");
  await rejected("TestEvent UPDATE", () => prisma.testEvent.updateMany({ where: { id: events[0].id }, data: { reason: "tamper" } }));
  await rejected("TestEvent DELETE", () => prisma.testEvent.deleteMany({ where: { id: events[0].id } }));
  await rejected("AccessLog DELETE", () => prisma.$transaction(async (tx) => {
    const log = await tx.accessLog.create({ data: { actorUserId: "seed-proof", action: "search", outcome: "allowed" } });
    await tx.accessLog.delete({ where: { id: log.id } });
  }));
  // the running app may log concurrently, so look only for the probe row
  if (await prisma.accessLog.count({ where: { actorUserId: "seed-proof" } })) problems.push("AccessLog proof row was left behind");

  await prisma.$disconnect();
  if (problems.length) process.exit(1);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
