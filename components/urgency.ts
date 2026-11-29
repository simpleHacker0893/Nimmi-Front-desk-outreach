import type { TestStatus } from "@/lib/tests";

export type Urgency = "sent_back" | "missing" | "old";

const RANK: Record<Urgency, number> = { sent_back: 0, missing: 1, old: 2 };

/** The one pill a test row carries. A sent-back sample needs action now, so it outranks missing and old. */
export function urgencyOf(status: Pick<TestStatus, "step" | "flag">): Urgency | null {
  if (status.step === "sent_back") return "sent_back";
  return status.flag === "ok" ? null : status.flag;
}

export function byUrgency(a: { status: Pick<TestStatus, "step" | "flag"> }, b: { status: Pick<TestStatus, "step" | "flag"> }): number {
  const rank = (s: Pick<TestStatus, "step" | "flag">) => {
    const u = urgencyOf(s);
    return u ? RANK[u] : 3;
  };
  return rank(a.status) - rank(b.status);
}
