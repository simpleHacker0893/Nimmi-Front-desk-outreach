import "server-only";
import { auth, clerkClient } from "@clerk/nextjs/server";
import staff from "@/scripts/seed-staff.json";
import { homeFor, type Role } from "./policy";

// D50: one-click sign-in as a demo account. Only these 8 Clerk users, and only while DEMO_MODE=true.
// Acceptable because all data is synthetic; DEMO_MODE must stay off in any real deployment.

// `email` is the Clerk test address for signing in by hand (one-time code 424242); never a password.
export type DemoAccount = { slug: string; userId: string; role: Role; person: string; can: string; email: string; tryThis: string[] };

export const DEMO_ACCOUNTS: DemoAccount[] = [
  { slug: "reception", userId: staff.receptionist[0], role: "receptionist", person: "Wanjiru Kariuki", can: "Answers “where’s my result?” by name, phone or patient code, and sees the old and missing list.", email: "nimmi.reception+clerk_test@example.com", tryThis: ["Search \"Baraka Otieno\" and pick the 34-year-old.", "See his full blood count flagged Old, and who to chase.", "Open Old & missing to find the urinalysis that was never collected."] },
  { slug: "nurse", userId: staff.nurse[0], role: "nurse", person: "Njeri Wambugu", can: "Collects samples, follows her assigned patients, and covers the front desk when it is busy.", email: "nimmi.nurse+clerk_test@example.com", tryThis: ["Open My patients to see who is assigned to you.", "In Collect samples, mark a sample as collected.", "Open Baraka (34): as his assigned nurse you can see his values."] },
  { slug: "doctor", userId: staff.doctor[0], role: "doctor", person: "Dr Kamau Njoroge", can: "Orders tests, reads results for his own patients, and releases them to the patient.", email: "nimmi.doctor+clerk_test@example.com", tryThis: ["Open New results to see what is waiting for you.", "Read Baraka's result and release it to his phone.", "Open My patients to follow the rest of your list."] },
  { slug: "lab", userId: staff.lab_technician[0], role: "lab_technician", person: "Achieng Odhiambo", can: "Moves tests through the bench, records and verifies values, and sends back rejected samples.", email: "nimmi.lab+clerk_test@example.com", tryThis: ["Pick a test from the Bench queue and record its value.", "Check and verify it in To verify.", "Send back a haemolysed sample and see it in Sent back."] },
  { slug: "accounts", userId: staff.accounts_officer[0], role: "accounts_officer", person: "Mwangi Kibet", can: "Marks tests paid so they can go ahead. Sees the price, never a result.", email: "nimmi.accounts+clerk_test@example.com", tryThis: ["Open Waiting for payment and mark a test paid by M-Pesa.", "Check Paid today.", "Notice that no result value appears anywhere."] },
  { slug: "pharmacy", userId: staff.pharmacist[0], role: "pharmacist", person: "Mwaiga Valerie", can: "Dispenses what doctors prescribe, and sees medicines, never lab results.", email: "nimmi.pharmacy+clerk_test@example.com", tryThis: ["Open Pharmacy queue and choose Start on the oldest prescription.", "Check the name, code and age, then choose Dispensed.", "Mark one Out of stock with a reason, and see it in Dispensed today."] },
  { slug: "patient-baraka", userId: staff.patient["Baraka Otieno (34)"], role: "patient", person: "Baraka Otieno", can: "Follows his full blood count step by step on his phone.", email: "nimmi.patient.baraka+clerk_test@example.com", tryThis: ["Open My tests and follow each test step by step.", "See which test is taking longer than usual."] },
  { slug: "patient-wambui", userId: staff.patient["Wambui Njeri Macharia (29)"], role: "patient", person: "Wambui Macharia", can: "Has a result her doctor has released, and opens it with a one-time code.", email: "nimmi.patient.amina+clerk_test@example.com", tryThis: ["Open My tests and choose See result on the released test.", "Enter the one-time code shown on screen: no real SMS is sent."] },
];

type Env = Record<string, string | undefined>;
export type DemoCheck = { ok: true; home: string } | { ok: false; reason: "disabled" | "not_allowed" };

export const demoEnabled = (env: Env = process.env) => env.DEMO_MODE === "true";

export function checkDemoSignIn(userId: string, env: Env = process.env): DemoCheck {
  if (!demoEnabled(env)) return { ok: false, reason: "disabled" };
  const account = DEMO_ACCOUNTS.find((a) => a.userId === userId);
  const home = account && homeFor(account.role);
  return home ? { ok: true, home } : { ok: false, reason: "not_allowed" };
}

export function checkDemoSlug(
  slug: string,
  env: Env = process.env,
): { ok: true; home: string; userId: string } | { ok: false; reason: "disabled" | "not_allowed" } {
  const account = DEMO_ACCOUNTS.find((a) => a.slug === slug);
  const check = checkDemoSignIn(account?.userId ?? "", env);
  return check.ok ? { ...check, userId: account!.userId } : check;
}

// Ends any current session first: Clerk refuses a sign-in ticket while someone is already signed in,
// which would stop a presenter switching roles. The token is short-lived and used at once.
export async function demoSignInUrl(userId: string, home: string): Promise<string> {
  const clerk = await clerkClient();
  const { sessionId } = await auth();
  if (sessionId) await clerk.sessions.revokeSession(sessionId);
  const { token } = await clerk.signInTokens.createSignInToken({ userId, expiresInSeconds: 60 });
  return `/sign-in?__clerk_ticket=${encodeURIComponent(token)}&redirect_url=${encodeURIComponent(home)}`;
}
