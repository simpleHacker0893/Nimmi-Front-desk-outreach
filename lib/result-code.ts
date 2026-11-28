import { randomBytes, randomInt, scryptSync, timingSafeEqual } from "node:crypto";

// The simulated SMS code a patient enters before a released value is shown (D15, D30, D42).
// Shown on screen in the proof of concept; only its salted hash is stored.

export const CODE_TTL_MINUTES = 10;
export const CODE_MAX_ATTEMPTS = 5;

export function generateCode(): string {
  return randomInt(0, 1_000_000).toString().padStart(6, "0");
}

/** "salt:hash", both hex. scrypt + a per-code salt; 5 attempts and 10 minutes bound online guessing. */
export function hashCode(code: string): string {
  const salt = randomBytes(16).toString("hex");
  return `${salt}:${scryptSync(code, salt, 32).toString("hex")}`;
}

export function verifyCode(code: string, stored: string): boolean {
  const [salt, hash] = stored.split(":");
  if (!salt || !hash || !/^\d{6}$/.test(code)) return false;
  const expected = Buffer.from(hash, "hex");
  const actual = scryptSync(code, salt, 32);
  return expected.length === actual.length && timingSafeEqual(expected, actual);
}

export type CodeRow = { expiresAt: Date; attempts: number; usedAt: Date | null };

/** A used, expired or exhausted code is "expired": the patient asks for a new one. */
export function codeState(row: CodeRow, now: Date): "usable" | "expired" {
  if (row.usedAt) return "expired";
  if (row.expiresAt.getTime() <= now.getTime()) return "expired";
  if (row.attempts >= CODE_MAX_ATTEMPTS) return "expired";
  return "usable";
}
