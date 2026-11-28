import { describe, expect, it, vi } from "vitest";

vi.mock("./db", () => ({ db: {} }));

import { parsePilotRequest } from "./pilot-request";

const form = (fields: Record<string, string>) => {
  const f = new FormData();
  for (const [k, v] of Object.entries(fields)) f.set(k, v);
  return f;
};
const valid = { hospitalName: "  Mwangaza Mission Hospital ", contactName: "Grace Wairimu", phone: "+254 712 000 111", email: "" };

describe("parsePilotRequest", () => {
  it("accepts a valid request, trims it, keeps phone digits and +, and drops an empty email", () => {
    expect(parsePilotRequest(form(valid))).toEqual({
      ok: true,
      data: { hospitalName: "Mwangaza Mission Hospital", contactName: "Grace Wairimu", phone: "+254712000111", email: null },
    });
  });

  it("keeps an optional email when given", () => {
    const r = parsePilotRequest(form({ ...valid, email: " grace@example.com " }));
    expect(r.ok && r.data.email).toBe("grace@example.com");
  });

  it("rejects empty required fields, naming each one", () => {
    expect(parsePilotRequest(form({ hospitalName: " ", contactName: "", phone: "", email: "" }))).toEqual({
      ok: false,
      errors: {
        hospitalName: "Enter the hospital's name.",
        contactName: "Enter a contact person.",
        phone: "Enter a phone number.",
      },
    });
  });

  it("rejects oversized fields", () => {
    const long = "x".repeat(121);
    const r = parsePilotRequest(form({ ...valid, hospitalName: long, contactName: long, email: `${long}@example.com` }));
    expect(r).toMatchObject({ ok: false, errors: { hospitalName: expect.any(String), contactName: expect.any(String), email: expect.any(String) } });
  });

  it("rejects a phone with letters or too few digits, and a malformed email", () => {
    expect(parsePilotRequest(form({ ...valid, phone: "call me" }))).toMatchObject({ ok: false, errors: { phone: expect.any(String) } });
    expect(parsePilotRequest(form({ ...valid, phone: "12345" }))).toMatchObject({ ok: false, errors: { phone: expect.any(String) } });
    expect(parsePilotRequest(form({ ...valid, email: "not-an-email" }))).toMatchObject({ ok: false, errors: { email: expect.any(String) } });
  });
});
