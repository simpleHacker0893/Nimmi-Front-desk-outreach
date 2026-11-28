import { describe, expect, it } from "vitest";
import type { Relationship, Role } from "../policy";
import { checkMove, type MoveInput, type TestStep } from "./index";

const ASSIGNED: Relationship = { self: false, assigned: true };
const STRANGER: Relationship = { self: false, assigned: false };

// Extras that satisfy every per-move rule, so these tests isolate who may move what.
const EXTRAS = { paymentMethod: "mpesa", value: "12.4", reason: "haemolysed", confirmSensitive: true, sensitive: false };

const move = (role: Role, from: TestStep | null, to: TestStep, rel = ASSIGNED, extra: Partial<MoveInput> = {}) =>
  checkMove({ role, rel, from, to, ...EXTRAS, ...extra });

describe("checkMove: who may make each move (02-design §4)", () => {
  const allowed: [Role, TestStep | null, TestStep, Relationship][] = [
    ["doctor", null, "ordered", ASSIGNED],
    ["accounts_officer", "ordered", "paid", STRANGER],
    ["lab_technician", "paid", "sample_collected", STRANGER],
    ["lab_technician", "sent_back", "sample_collected", STRANGER],
    ["nurse", "paid", "sample_collected", ASSIGNED],
    ["nurse", "sent_back", "sample_collected", ASSIGNED],
    ["lab_technician", "sample_collected", "in_analysis", STRANGER],
    ["lab_technician", "in_analysis", "verified", STRANGER],
    ["doctor", "released_to_doctor", "released_to_patient", ASSIGNED],
    ["lab_technician", "sample_collected", "sent_back", STRANGER],
    ["lab_technician", "in_analysis", "sent_back", STRANGER],
    ["doctor", "ordered", "cancelled", ASSIGNED],
    ["doctor", "paid", "cancelled", ASSIGNED],
  ];
  it.each(allowed)("%s may move %s -> %s", (role, from, to, rel) => {
    expect(move(role, from, to, rel)).toEqual({ ok: true });
  });

  const forbidden: [Role, TestStep | null, TestStep, Relationship][] = [
    ["doctor", null, "ordered", STRANGER], // not the assigned doctor
    ["nurse", null, "ordered", ASSIGNED],
    ["receptionist", "ordered", "paid", STRANGER], // receptionists never move a test
    ["receptionist", "paid", "sample_collected", STRANGER],
    ["patient", "ordered", "paid", { self: true, assigned: false }],
    ["doctor", "ordered", "paid", ASSIGNED],
    ["nurse", "paid", "sample_collected", STRANGER], // D32: only for assigned patients
    ["accounts_officer", "paid", "sample_collected", STRANGER],
    ["nurse", "sample_collected", "in_analysis", ASSIGNED],
    ["doctor", "in_analysis", "verified", ASSIGNED],
    ["nurse", "in_analysis", "verified", ASSIGNED],
    ["doctor", "released_to_doctor", "released_to_patient", STRANGER],
    ["nurse", "released_to_doctor", "released_to_patient", ASSIGNED], // nurses never release
    ["lab_technician", "released_to_doctor", "released_to_patient", STRANGER],
    ["doctor", "in_analysis", "sent_back", ASSIGNED],
    ["doctor", "ordered", "cancelled", STRANGER],
    ["lab_technician", "paid", "cancelled", STRANGER],
  ];
  it.each(forbidden)("%s may not move %s -> %s", (role, from, to, rel) => {
    expect(move(role, from, to, rel)).toEqual({ ok: false, error: "FORBIDDEN" });
  });

  const invalid: [TestStep | null, TestStep][] = [
    ["ordered", "sample_collected"], // skips the billing gate
    ["paid", "in_analysis"],
    ["sample_collected", "verified"],
    ["verified", "released_to_patient"],
    ["released_to_doctor", "cancelled"],
    ["in_analysis", "cancelled"],
    ["sent_back", "in_analysis"],
    ["cancelled", "ordered"],
    ["released_to_patient", "released_to_doctor"],
    ["paid", "sent_back"],
    ["ordered", "ordered"],
    [null, "paid"],
  ];
  it.each(invalid)("%s -> %s is not a transition for anyone", (from, to) => {
    for (const role of ["doctor", "lab_technician", "accounts_officer", "nurse"] as Role[]) {
      expect(move(role, from, to)).toEqual({ ok: false, error: "INVALID_TRANSITION" });
    }
  });
});

describe("checkMove: extra rules per move", () => {
  const base = { rel: ASSIGNED, sensitive: false };

  it("marking paid needs a known payment method", () => {
    const paid = (paymentMethod?: string) =>
      checkMove({ ...base, role: "accounts_officer", from: "ordered", to: "paid", paymentMethod });
    expect(paid(undefined)).toEqual({ ok: false, error: "VALIDATION" });
    expect(paid("bitcoin")).toEqual({ ok: false, error: "VALIDATION" });
    for (const m of ["cash", "mpesa", "insurance", "sha"]) expect(paid(m)).toEqual({ ok: true });
  });

  it("verifying needs a value", () => {
    const verify = (value?: string) => checkMove({ ...base, role: "lab_technician", from: "in_analysis", to: "verified", value });
    expect(verify(undefined)).toEqual({ ok: false, error: "VALIDATION" });
    expect(verify("   ")).toEqual({ ok: false, error: "VALIDATION" });
    expect(verify("Reactive")).toEqual({ ok: true });
  });

  it("a send-back needs a reason from the picklist", () => {
    const sendBack = (reason?: string) =>
      checkMove({ ...base, role: "lab_technician", from: "in_analysis", to: "sent_back", reason });
    expect(sendBack(undefined)).toEqual({ ok: false, error: "VALIDATION" });
    expect(sendBack("the machine was hungry")).toEqual({ ok: false, error: "VALIDATION" });
    for (const r of ["haemolysed", "clotted", "insufficient_volume", "mislabelled", "wrong_tube", "other"]) {
      expect(sendBack(r)).toEqual({ ok: true });
    }
  });

  it("a cancel needs a reason", () => {
    const cancel = (reason?: string) => checkMove({ ...base, role: "doctor", from: "ordered", to: "cancelled", reason });
    expect(cancel(undefined)).toEqual({ ok: false, error: "VALIDATION" });
    expect(cancel("")).toEqual({ ok: false, error: "VALIDATION" });
    expect(cancel("Patient declined")).toEqual({ ok: true });
  });

  it("releasing a sensitive result needs the doctor's explicit confirmation; a routine one does not", () => {
    const release = (sensitive: boolean, confirmSensitive?: boolean) =>
      checkMove({ rel: ASSIGNED, role: "doctor", from: "released_to_doctor", to: "released_to_patient", sensitive, confirmSensitive });
    expect(release(true)).toEqual({ ok: false, error: "CONFIRM_REQUIRED" });
    expect(release(true, false)).toEqual({ ok: false, error: "CONFIRM_REQUIRED" });
    expect(release(true, true)).toEqual({ ok: true });
    expect(release(false)).toEqual({ ok: true });
  });

  it("the role check comes before the input check, so a receptionist learns nothing from validation", () => {
    expect(checkMove({ ...base, role: "receptionist", from: "ordered", to: "paid" })).toEqual({ ok: false, error: "FORBIDDEN" });
  });
});
