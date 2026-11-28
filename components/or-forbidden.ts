import "server-only";
import { forbidden } from "next/navigation";
import { AccessDenied } from "@/lib/access";

/** A read that lib/test-data.ts refused (and logged) renders the 403 page instead of an error. */
export async function orForbidden<T>(read: Promise<T>): Promise<T> {
  try {
    return await read;
  } catch (error) {
    if (error instanceof AccessDenied) forbidden();
    throw error;
  }
}
