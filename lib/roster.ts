import "server-only";
import { AccessDenied, getViewer, requireNeed } from "./access";
import { dutySlot, rosterRemovalBlocked, suggestionEdit, SHIFTS, SUGGESTION_KINDS, type RosterEdit, type RosterEntry, type Shift, type SuggestionKind } from "./care";
import type { ActionResult, StaffMember } from "./contract";
import { db } from "./db";
import { decide, type Role } from "./policy";
import { staffDirectory } from "./test-data";

// The duty roster (D75): staff names, roles and shifts. No patient data, so reading it writes no access
// log row; every edit is logged as edit_roster through requireNeed.

const DAY = 86_400_000;
export const ROSTER_ROLES: Role[] = ["nurse", "doctor", "pharmacist", "lab_technician", "receptionist", "accounts_officer"];

export type RosterCell = { date: string; shift: Shift; staff: (StaffMember & { mine: boolean })[] };
export type RosterSuggestionView = {
  id: string;
  date: string;
  shift: Shift;
  kind: SuggestionKind;
  byName: string;
  aboutName: string | null;
  message: string;
  status: "open" | "accepted" | "declined";
  reply: string | null;
};
export type RosterWeek = {
  days: string[];
  cells: RosterCell[];
  now: { date: string; shift: Shift };
  canEdit: boolean;
  canSuggest: boolean;
  everyone: StaffMember[];
  /** The nurse in charge: every open suggestion. Anyone else who may suggest: their own, with status (D80). */
  suggestions: RosterSuggestionView[];
};

const day = (iso: string) => new Date(`${iso}T00:00:00Z`);
const isoDay = (d: Date) => d.toISOString().slice(0, 10);

/** Yesterday through the next 7 days, in EAT. */
export async function getRoster(): Promise<RosterWeek> {
  const viewer = await getViewer();
  if (!decide(viewer.role, "roster")) throw new AccessDenied("roster");
  const now = new Date();
  const today = isoDay(new Date(now.getTime() + 3 * 3_600_000)); // the EAT calendar day, so a night shift's own day stays in view
  const days = Array.from({ length: 9 }, (_, i) => isoDay(new Date(day(today).getTime() + (i - 1) * DAY)));
  const [rows, staff] = await Promise.all([
    db.dutyShift.findMany({ where: { date: { gte: day(days[0]), lte: day(days.at(-1)!) } }, orderBy: { createdAt: "asc" } }),
    staffDirectory(),
  ]);
  const name = (id: string, role: Role) => staff.get(id) ?? { userId: id, name: "Staff member", role };
  const cells = days.flatMap((date) =>
    SHIFTS.map((shift) => ({
      date,
      shift,
      staff: rows
        .filter((r) => isoDay(r.date) === date && r.shift === shift)
        .map((r) => ({ ...name(r.staffUserId, r.role), mine: r.staffUserId === viewer.userId })),
    })),
  );
  const canEdit = decide(viewer.role, "rosterEdit", undefined, viewer);
  const canSuggest = !canEdit && decide(viewer.role, "rosterSuggest");
  const everyone =
    canEdit || canSuggest
      ? [...staff.values()].filter((s) => s.role !== "patient" && (canEdit || s.userId !== viewer.userId)).sort((a, b) => a.name.localeCompare(b.name))
      : [];
  const suggestions =
    canEdit || canSuggest
      ? await db.rosterSuggestion.findMany({ where: canEdit ? { status: "open" } : { suggestedByUserId: viewer.userId }, orderBy: { createdAt: "desc" }, take: 50 })
      : [];
  const who = (id: string) => staff.get(id)?.name ?? "Staff member";
  return {
    days,
    cells,
    now: dutySlot(now),
    canEdit,
    canSuggest,
    everyone,
    suggestions: suggestions.map((s) => ({
      id: s.id,
      date: isoDay(s.date),
      shift: s.shift,
      kind: s.kind,
      byName: who(s.suggestedByUserId),
      aboutName: s.aboutUserId ? who(s.aboutUserId) : null,
      message: s.message,
      status: s.status,
      reply: s.reply,
    })),
  };
}

export type { RosterEdit };

const fail = (error: "VALIDATION" | "INVALID_TRANSITION" | "NOT_FOUND", message: string): ActionResult => ({ ok: false, error, message });
export const SHIFT_NEEDS_COVER = "Each shift needs at least one nurse and one doctor";

/** The nurse in charge adds, removes or swaps one person on one shift (D75). */
export async function editRoster(edit: RosterEdit): Promise<ActionResult> {
  await requireNeed("rosterEdit");
  return applyEdit(edit);
}

async function applyEdit(edit: RosterEdit): Promise<ActionResult> {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(edit.date) || !SHIFTS.includes(edit.shift)) return fail("VALIDATION", "Choose a day and a shift.");
  const date = day(edit.date);
  const slot = await db.dutyShift.findMany({ where: { date, shift: edit.shift } });
  const entries: RosterEntry[] = slot.map((r) => ({ staffUserId: r.staffUserId, role: r.role, date: edit.date, shift: r.shift }));
  const current = entries.find((e) => e.staffUserId === edit.staffUserId);
  const key = (staffUserId: string) => ({ staffUserId_date_shift: { staffUserId, date, shift: edit.shift } });

  if (edit.op === "remove") {
    if (!current) return fail("INVALID_TRANSITION", "They are not on this shift.");
    if (rosterRemovalBlocked(entries, current)) return fail("INVALID_TRANSITION", `${SHIFT_NEEDS_COVER}.`);
    await db.dutyShift.delete({ where: key(edit.staffUserId) });
    return { ok: true, data: undefined };
  }

  const staff = await staffDirectory();
  const incoming = staff.get(edit.op === "add" ? edit.staffUserId : edit.withUserId);
  if (!incoming || !ROSTER_ROLES.includes(incoming.role)) return fail("VALIDATION", "Choose a staff member.");
  if (entries.some((e) => e.staffUserId === incoming.userId)) return fail("INVALID_TRANSITION", `${incoming.name} is already on this shift.`);
  const row = { staffUserId: incoming.userId, role: incoming.role, date, shift: edit.shift };
  if (edit.op === "add") {
    await db.dutyShift.create({ data: row });
    return { ok: true, data: undefined };
  }
  // A swap trades like for like, so the shift never loses its nurse or doctor.
  if (!current) return fail("INVALID_TRANSITION", "They are not on this shift.");
  if (current.role !== incoming.role) return fail("VALIDATION", "Swap with someone in the same role.");
  await db.$transaction([db.dutyShift.delete({ where: key(current.staffUserId) }), db.dutyShift.create({ data: row })]);
  return { ok: true, data: undefined };
}

/** D80: a nurse or doctor asks the nurse in charge for a swap, cover or time off. It changes nothing by itself. */
export async function suggestRosterChange(input: { date: string; shift: Shift; kind: SuggestionKind; aboutUserId: string | null; message: string }): Promise<ActionResult> {
  const viewer = await requireNeed("rosterSuggest");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(input.date) || !SHIFTS.includes(input.shift)) return fail("VALIDATION", "Choose a day and a shift.");
  if (!SUGGESTION_KINDS.includes(input.kind)) return fail("VALIDATION", "Choose swap, cover or time off.");
  const message = input.message.trim().slice(0, 300);
  if (!message) return fail("VALIDATION", "Say what you'd like changed and why.");
  const aboutUserId = input.aboutUserId || null;
  if (input.kind === "swap" && (!aboutUserId || aboutUserId === viewer.userId)) return fail("VALIDATION", "Choose who you'd swap with.");
  await db.rosterSuggestion.create({ data: { date: day(input.date), shift: input.shift, kind: input.kind, aboutUserId, message, suggestedByUserId: viewer.userId } });
  return { ok: true, data: undefined };
}

/** D80: the nurse in charge accepts (through the same roster rules as an edit) or declines with an optional reply. */
export async function decideSuggestion(input: { id: string; accept: boolean; reply?: string }): Promise<ActionResult> {
  const viewer = await requireNeed("rosterEdit");
  const s = await db.rosterSuggestion.findUnique({ where: { id: input.id } });
  if (!s || s.status !== "open") return fail("NOT_FOUND", "That suggestion has already been decided.");
  if (input.accept) {
    const date = isoDay(s.date);
    const onShift = (await db.dutyShift.findMany({ where: { date: s.date, shift: s.shift } })).map((r) => r.staffUserId);
    const edit = suggestionEdit({ date, shift: s.shift, kind: s.kind, suggestedBy: s.suggestedByUserId, about: s.aboutUserId }, onShift);
    if ("error" in edit) return fail("INVALID_TRANSITION", edit.error);
    const applied = await applyEdit(edit);
    if (!applied.ok) return applied;
  }
  const reply = input.reply?.trim().slice(0, 300) || null;
  const { count } = await db.rosterSuggestion.updateMany({
    where: { id: s.id, status: "open" },
    data: { status: input.accept ? "accepted" : "declined", reply, decidedByUserId: viewer.userId, decidedAt: new Date() },
  });
  return count ? { ok: true, data: undefined } : fail("NOT_FOUND", "That suggestion has already been decided.");
}
