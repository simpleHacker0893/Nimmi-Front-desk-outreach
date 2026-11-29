import { describe, expect, it } from "vitest";
import { checkAmend } from "./index";

const ok = { role: "lab_technician" as const, step: "released_to_doctor" as const, value: "11.8", reason: "Recalibrated analyser, reran sample" };

describe("checkAmend", () => {
  it("lets the lab correct a result that is with the doctor, with a reason", () => {
    expect(checkAmend(ok)).toEqual({ ok: true });
  });

  it.each(["doctor", "nurse", "receptionist", "accounts_officer", "patient"] as const)("refuses %s", (role) => {
    expect(checkAmend({ ...ok, role })).toEqual({ ok: false, error: "FORBIDDEN" });
  });

  it.each(["in_analysis", "released_to_patient", "sent_back", "ordered"] as const)("refuses a test at %s", (step) => {
    expect(checkAmend({ ...ok, step })).toEqual({ ok: false, error: "INVALID_TRANSITION" });
  });

  it("needs a value and a reason of at least 5 characters", () => {
    expect(checkAmend({ ...ok, value: "  " })).toEqual({ ok: false, error: "VALIDATION" });
    expect(checkAmend({ ...ok, reason: "typo" })).toEqual({ ok: false, error: "VALIDATION" });
  });
});
