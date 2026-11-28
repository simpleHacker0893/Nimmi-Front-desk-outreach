import { describe, expect, it } from "vitest";
import { CODE_MAX_ATTEMPTS, CODE_TTL_MINUTES, codeState, generateCode, hashCode, verifyCode } from "./result-code";

const NOW = new Date("2026-11-29T11:40:00+03:00");
const inMin = (m: number) => new Date(NOW.getTime() + m * 60_000);

describe("simulated SMS code (D30, D42)", () => {
  it("is 6 digits, valid 10 minutes, 5 attempts", () => {
    expect(CODE_TTL_MINUTES).toBe(10);
    expect(CODE_MAX_ATTEMPTS).toBe(5);
    for (let i = 0; i < 50; i++) expect(generateCode()).toMatch(/^\d{6}$/);
  });

  it("is stored hashed: the stored form never contains the code, and two hashes of one code differ (salted)", () => {
    const h1 = hashCode("424242");
    const h2 = hashCode("424242");
    expect(h1).not.toContain("424242");
    expect(h1).not.toBe(h2);
    expect(verifyCode("424242", h1)).toBe(true);
    expect(verifyCode("424243", h1)).toBe(false);
    expect(verifyCode("", h1)).toBe(false);
    expect(verifyCode("424242", "garbage")).toBe(false);
  });

  it("is usable until it expires, is used, or runs out of attempts", () => {
    expect(codeState({ expiresAt: inMin(5), attempts: 0, usedAt: null }, NOW)).toBe("usable");
    expect(codeState({ expiresAt: inMin(5), attempts: 4, usedAt: null }, NOW)).toBe("usable");
    expect(codeState({ expiresAt: inMin(5), attempts: 5, usedAt: null }, NOW)).toBe("expired");
    expect(codeState({ expiresAt: inMin(-1), attempts: 0, usedAt: null }, NOW)).toBe("expired");
    expect(codeState({ expiresAt: NOW, attempts: 0, usedAt: null }, NOW)).toBe("expired");
    expect(codeState({ expiresAt: inMin(5), attempts: 0, usedAt: inMin(-1) }, NOW)).toBe("expired");
  });
});
