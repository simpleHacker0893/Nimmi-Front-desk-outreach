import { describe, expect, it } from "vitest";
import { claimOnce } from "./show-once";

const memory = () => {
  const m = new Map<string, string>();
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) };
};

describe("claimOnce", () => {
  it("is true the first time for a key, then false", () => {
    const s = memory();
    expect(claimOnce(s, "sess_1")).toBe(true);
    expect(claimOnce(s, "sess_1")).toBe(false);
  });

  it("is true again for a new sign-in (a new session key)", () => {
    const s = memory();
    claimOnce(s, "sess_1");
    expect(claimOnce(s, "sess_2")).toBe(true);
  });

  it("shows nothing when storage is blocked, so a blocked browser isn't toasted on every page", () => {
    const blocked = {
      getItem: () => { throw new Error("SecurityError"); },
      setItem: () => { throw new Error("SecurityError"); },
    };
    expect(claimOnce(blocked, "sess_1")).toBe(false);
    expect(claimOnce(null, "sess_1")).toBe(false);
  });
});
