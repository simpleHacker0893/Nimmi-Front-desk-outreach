import type { Role } from "@/lib/policy";

export const ROLE_LABEL: Record<Role, string> = {
  patient: "Patient",
  receptionist: "Reception",
  nurse: "Nurse",
  doctor: "Doctor",
  lab_technician: "Lab",
  accounts_officer: "Accounts",
  pharmacist: "Pharmacy",
};
