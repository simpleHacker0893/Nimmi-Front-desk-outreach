import { formatDuration } from "@/lib/tests";

export { formatDuration };

export function spokenDuration(minutes: number): string {
  const m = Math.max(0, Math.round(minutes));
  const h = Math.floor(m / 60);
  const rest = m % 60;
  const parts = [];
  if (h) parts.push(`${h} hour${h === 1 ? "" : "s"}`);
  if (rest || !h) parts.push(`${rest} minute${rest === 1 ? "" : "s"}`);
  return parts.join(" ");
}

const time = new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit", hourCycle: "h23", timeZone: "Africa/Nairobi" });

export function formatTime(at: Date | string): string {
  return time.format(typeof at === "string" ? new Date(at) : at);
}

const dateTime = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", hourCycle: "h23", timeZone: "Africa/Nairobi" });

export function formatDateTime(at: string): string {
  return dateTime.format(new Date(at));
}

export function formatKes(amount: number): string {
  return `KES ${amount.toLocaleString("en-KE")}`;
}

export function compactDuration(minutes: number): string {
  return formatDuration(minutes).replace(/ min$/, " m");
}
