import { describe, expect, it } from "vitest";
import type { TestStatus } from "@/lib/tests";
import { byUrgency, urgencyOf } from "./urgency";

const status = (step: TestStatus["step"], flag: TestStatus["flag"]) => ({ step, flag }) as TestStatus;

describe("urgencyOf: one pill per test, sent back > missing > old", () => {
  it("a sent-back test is 'sent back' even when it is also missing", () => {
    expect(urgencyOf(status("sent_back", "missing"))).toBe("sent_back");
  });
  it("missing beats nothing; old is next", () => {
    expect(urgencyOf(status("paid", "missing"))).toBe("missing");
    expect(urgencyOf(status("in_analysis", "old"))).toBe("old");
  });
  it("an on-time test has no pill", () => {
    expect(urgencyOf(status("in_analysis", "ok"))).toBeNull();
  });
  it("sorts flagged tests first, in that order", () => {
    const tests = [status("in_analysis", "ok"), status("in_analysis", "old"), status("paid", "missing"), status("sent_back", "ok")].map(
      (s, i) => ({ id: String(i), status: s }),
    );
    expect([...tests].sort(byUrgency).map((t) => t.id)).toEqual(["3", "2", "1", "0"]);
  });
});
