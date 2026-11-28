import { describe, expect, it } from "vitest";
import staff from "@/scripts/seed-staff.json";
import { checkDemoSignIn, checkDemoSlug, DEMO_ACCOUNTS } from "./demo";

const ON = { DEMO_MODE: "true" };
const baraka = staff.patient["Baraka Otieno (34)"];

describe("checkDemoSignIn", () => {
  it("allows an allowlisted demo account when DEMO_MODE=true and sends it to its role home", () => {
    expect(checkDemoSignIn(staff.lab_technician[0], ON)).toEqual({ ok: true, home: "/lab" });
    expect(checkDemoSignIn(baraka, ON)).toEqual({ ok: true, home: "/patient" });
  });

  it("refuses a user id that is not on the allowlist", () => {
    expect(checkDemoSignIn("user_someone_else", ON)).toEqual({ ok: false, reason: "not_allowed" });
  });

  it("is off unless DEMO_MODE is exactly 'true'", () => {
    for (const env of [{}, { DEMO_MODE: "" }, { DEMO_MODE: "false" }, { DEMO_MODE: "TRUE" }, { DEMO_MODE: "1" }]) {
      expect(checkDemoSignIn(baraka, env)).toEqual({ ok: false, reason: "disabled" });
    }
  });
});

describe("DEMO_ACCOUNTS", () => {
  it("has the 7 demo people, one card each, all from seed-staff.json", () => {
    expect(DEMO_ACCOUNTS.map((a) => a.person)).toEqual([
      "Wanjiru Kariuki", "Njeri Wambugu", "Dr Kamau Njoroge", "Achieng Odhiambo", "Mwangi Kibet", "Baraka Otieno", "Wambui Macharia",
    ]);
    expect(new Set(DEMO_ACCOUNTS.map((a) => a.userId)).size).toBe(7);
  });
});

describe("demo links (one URL per role)", () => {
  const on = { DEMO_MODE: "true" };

  it("gives every demo account a unique, readable slug", () => {
    const slugs = DEMO_ACCOUNTS.map((a) => a.slug);
    expect(new Set(slugs).size).toBe(DEMO_ACCOUNTS.length);
    expect(slugs).toEqual(expect.arrayContaining(["reception", "nurse", "doctor", "lab", "accounts", "patient-baraka", "patient-wambui"]));
  });

  it("resolves a slug to that account's role home", () => {
    expect(checkDemoSlug("lab", on)).toEqual({ ok: true, home: "/lab", userId: DEMO_ACCOUNTS.find((a) => a.slug === "lab")!.userId });
  });

  it("refuses unknown slugs and is off without DEMO_MODE", () => {
    expect(checkDemoSlug("admin", on)).toEqual({ ok: false, reason: "not_allowed" });
    expect(checkDemoSlug("reception", {})).toEqual({ ok: false, reason: "disabled" });
  });
});
