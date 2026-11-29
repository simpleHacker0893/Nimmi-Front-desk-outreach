import { describe, expect, it } from "vitest";
import { detectLanguage, sameNumbers } from "./language";
import { ownerOf, scopeCheck } from "./roles";

describe("scopeCheck: each role's agent answers only its own work", () => {
  it.each([
    ["receptionist", "How do I verify a result?", "lab_technician"],
    ["receptionist", "How do I mark a test paid by M-Pesa?", "accounts_officer"],
    ["receptionist", "How do I release a result to the patient?", "doctor"],
    ["lab_technician", "How do I mark this test paid?", "accounts_officer"],
    ["lab_technician", "How do I register a new patient?", "receptionist"],
    ["accounts_officer", "How do I send a haemolysed sample back?", "lab_technician"],
    ["accounts_officer", "How do I collect a sample?", "nurse"],
    ["doctor", "How do I calibrate the analyser?", "lab_technician"],
    ["patient", "How do I verify a result?", "lab_technician"],
  ] as const)("%s asking %j is sent to the %s team", (role, q, owner) => {
    expect(scopeCheck(role, q)).toEqual({ ok: false, owner });
  });

  it.each([
    ["receptionist", "Where is Baraka Otieno's full blood count?"],
    ["receptionist", "How do I register a new patient?"],
    ["nurse", "Which samples do I need to collect?"],
    ["nurse", "How do I register a new patient?"],
    ["doctor", "Which of my patients have new results?"],
    ["doctor", "How do I release a result?"],
    ["lab_technician", "What is waiting to verify?"],
    ["lab_technician", "Which samples were sent back today?"],
    ["accounts_officer", "Who has not paid yet?"],
    ["accounts_officer", "How much did we collect by M-Pesa today?"],
    ["patient", "How do I pay for my test?"],
    ["patient", "Is my result ready?"],
  ] as const)("%s may ask %j", (role, q) => {
    expect(scopeCheck(role, q)).toEqual({ ok: true });
  });

  it("names the owning team in Kiswahili questions too", () => {
    expect(ownerOf("Nitathibitisha matokeo vipi kwenye maabara?")).toBe("lab_technician");
    expect(ownerOf("Nalipaje kwa M-Pesa?")).toBe("accounts_officer");
  });
});

describe("detectLanguage", () => {
  it.each([
    ["Matokeo yangu ya damu yako tayari?", "sw"],
    ["Je, kipimo changu cha malaria kimefika wapi?", "sw"],
    ["Ni wagonjwa gani wamechelewa leo?", "sw"],
    ["Where is my blood test?", "en"],
    ["Is Baraka's FBC ready?", "en"],
    ["Malaria test ready?", "en"],
  ] as const)("%j is %s", (q, lang) => {
    expect(detectLanguage(q)).toBe(lang);
  });
});

describe("sameNumbers: a translation may not add or change a number", () => {
  it("passes when the numbers match", () => {
    expect(sameNumbers("FBC in analysis since 09:40, 25 h late", "FBC iko kwenye uchambuzi tangu 09:40, imechelewa saa 25")).toBe(true);
  });
  it("fails when the translation invents a number", () => {
    expect(sameNumbers("FBC is with the doctor", "FBC iko kwa daktari, Hb 9.4")).toBe(false);
  });
});
