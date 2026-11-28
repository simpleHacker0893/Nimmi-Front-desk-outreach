"use server";

import { submitPilotRequest, type PilotState } from "@/lib/pilot-request";

export async function requestPilot(_prev: PilotState | null, form: FormData): Promise<PilotState> {
  return submitPilotRequest(form);
}
