import "server-only";
import { db } from "./db";

// D53: a public form, so everything is checked here; it holds hospital contacts only, never patient data.

const MAX = 120;
type Field = "hospitalName" | "contactName" | "phone" | "email";
type Data = { hospitalName: string; contactName: string; phone: string; email: string | null };
export type PilotState =
  | { ok: true; data: Data }
  | { ok: false; errors: Partial<Record<Field, string>> };

const REQUIRED: Record<Exclude<Field, "email">, string> = {
  hospitalName: "Enter the hospital's name.",
  contactName: "Enter a contact person.",
  phone: "Enter a phone number.",
};

export function parsePilotRequest(form: FormData): PilotState {
  const get = (k: Field) => String(form.get(k) ?? "").trim();
  const errors: Partial<Record<Field, string>> = {};
  for (const [k, message] of Object.entries(REQUIRED) as [keyof typeof REQUIRED, string][]) {
    const v = get(k);
    if (!v) errors[k] = message;
    else if (v.length > MAX) errors[k] = `Use ${MAX} characters or fewer.`;
  }
  const phone = get("phone").replace(/[\s\-()]/g, "");
  if (!errors.phone && !/^\+?\d{9,15}$/.test(phone)) errors.phone = "Enter a phone number using digits only, for example 0712 345 678.";
  const email = get("email");
  if (email.length > MAX) errors.email = `Use ${MAX} characters or fewer.`;
  else if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) errors.email = "Enter an email like name@hospital.co.ke, or leave it empty.";

  if (Object.keys(errors).length) return { ok: false, errors };
  return { ok: true, data: { hospitalName: get("hospitalName"), contactName: get("contactName"), phone, email: email || null } };
}

export async function submitPilotRequest(form: FormData): Promise<PilotState> {
  const parsed = parsePilotRequest(form);
  if (parsed.ok) await db.pilotRequest.create({ data: parsed.data });
  return parsed;
}
