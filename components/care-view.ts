import { JOURNEY, VISIT_OUTCOMES, journeyLabel, type Department, type TriageCategory, type VisitOutcome, type VisitStage } from "@/lib/care";
import type { Role } from "@/lib/policy";

export const DEPARTMENT_LABEL: Record<Department, string> = {
  lab: "Lab",
  pharmacy: "Pharmacy",
  radiology: "Radiology",
  physiotherapy: "Physiotherapy",
  specialist_clinic: "Specialist clinic",
  nutrition: "Nutrition",
  counselling: "Counselling",
};

export const TRIAGE_LABEL: Record<TriageCategory, string> = { emergency: "Emergency", priority: "Priority", queue: "Queue" };

export function takeLine(l: { dose: string; frequency: string; duration: string }): string {
  return `Take ${l.dose} ${l.frequency} for ${l.duration}`;
}

/** Recording a death is clinical: only the patient's doctor or nurse may (D64). */
export function outcomesFor(role: Role): VisitOutcome[] {
  return role === "doctor" || role === "nurse" ? [...VISIT_OUTCOMES] : VISIT_OUTCOMES.filter((o) => o !== "deceased");
}

export type JourneyStep = { label: string; state: "done" | "current" | "todo"; detail?: string };

export function journeySteps(j: { stage: VisitStage; outcome: VisitOutcome | null; referrals: { department: Department }[] | null }): JourneyStep[] {
  const back = j.stage === "back_with_doctor";
  const at = JOURNEY.indexOf(back ? "with_doctor" : j.stage);
  return JOURNEY.map((stage, i) => {
    const step: JourneyStep = {
      label: stage === "checked_out" ? journeyLabel(stage, j.outcome) : journeyLabel(back && i === at ? j.stage : stage, null),
      state: i < at ? "done" : i === at ? "current" : "todo",
    };
    if (stage === "referred" && j.referrals?.length) step.detail = j.referrals.map((r) => DEPARTMENT_LABEL[r.department]).join(", ");
    return step;
  });
}

