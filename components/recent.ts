// Recently viewed patients. Lives in this browser only, so it holds a name and a link and
// never clinical data: no test names, steps or values (ADR 0002).

export type RecentPatient = { name: string; href: string };

export const RECENT_KEY = "nimmi.recent";
const MAX = 5;

const isEntry = (e: unknown): e is RecentPatient =>
  typeof e === "object" && e !== null && typeof (e as RecentPatient).name === "string" && typeof (e as RecentPatient).href === "string";

export function readRecent(raw: string | null): RecentPatient[] {
  try {
    const list: unknown = JSON.parse(raw ?? "[]");
    return Array.isArray(list) && list.every(isEntry) ? list.map(({ name, href }) => ({ name, href })) : [];
  } catch {
    return [];
  }
}

export function pushRecent(list: RecentPatient[], { name, href }: RecentPatient): RecentPatient[] {
  return [{ name, href }, ...list.filter((e) => e.href !== href)].slice(0, MAX);
}
