import type { TestStatus } from "@/lib/tests";
import { normaliseCode } from "@/lib/search-input";
import { formatDuration, formatTime } from "./format";

export function chaseText(status: TestStatus, requestedBy: string): string | null {
  if (status.flag === "ok") return null;
  switch (status.chase) {
    case "cash_office":
      return "Cash office";
    case "lab":
      return status.step === "paid" || status.step === "sent_back" ? "Lab (sample collection)" : "Lab";
    case "doctor":
      return requestedBy;
    case "reception":
      return "Call the patient";
    default:
      return null;
  }
}

const since = (status: TestStatus, now: Date) => formatTime(new Date(now.getTime() - status.minutesInStep * 60_000));

export function lateText(status: TestStatus, now: Date): string {
  if (status.flag === "missing") return `Missing since ${since(status, now)}`;
  return `${formatDuration(status.minutesLate ?? 0)} over`;
}

export function missingDetail(status: TestStatus, now: Date): string {
  if (status.step === "ordered") return "never paid";
  if (status.step === "sent_back") return `sent back ${since(status, now)}, no new sample`;
  return `paid ${since(status, now)}, no sample`;
}

export type WorklistFilter = "all" | "old" | "missing";

export function filterWorklist<T extends { status: TestStatus }>(rows: T[], filter: WorklistFilter): T[] {
  return filter === "all" ? rows : rows.filter((r) => r.status.flag === filter);
}

export function noMatchText(query: string): string {
  if (normaliseCode(query)) return "No patient found for this code. Check the card or search by name.";
  return `No patient matches "${query}". Try the phone number or national ID.`;
}
