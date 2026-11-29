import { auth } from "@clerk/nextjs/server";
import { readViewer } from "@/lib/access";
import type { Role } from "@/lib/policy";
import { OnceToast } from "./once-toast";

const ROLE_NAME: Record<Role, string> = {
  receptionist: "Receptionist",
  nurse: "Nurse",
  doctor: "Doctor",
  lab_technician: "Lab technician",
  accounts_officer: "Accounts officer",
  pharmacist: "Pharmacist",
  patient: "Patient",
};

/** "Signed in as {role}" once per sign-in; on the landing page, a no-role account gets a plain notice instead. */
export async function WelcomeToast() {
  const [viewer, { sessionId }] = await Promise.all([readViewer(), auth()]);
  if (!viewer || !sessionId) return null;
  const message = viewer.role ? `Signed in as ${ROLE_NAME[viewer.role]}` : "No role assigned to this account yet.";
  return <OnceToast message={message} onceKey={sessionId} />;
}
