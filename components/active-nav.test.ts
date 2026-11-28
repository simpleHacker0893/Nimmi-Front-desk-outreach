import { describe, expect, it } from "vitest";
import { NAV } from "@/lib/policy";
import { currentNavHref } from "./active-nav";

describe("current nav item (03-ux §1 aria-current)", () => {
  it("marks the home item on the home page", () => {
    expect(currentNavHref(NAV.nurse, "/nurse")).toBe("/nurse");
  });

  it("marks the deeper item, not the home, on a sub-page", () => {
    expect(currentNavHref(NAV.nurse, "/nurse/worklist")).toBe("/nurse/worklist");
  });

  it("keeps the home item current on a patient page under it", () => {
    expect(currentNavHref(NAV.receptionist, "/reception/patients/p1")).toBe("/reception");
  });

  it("does not match a sibling path that only shares a prefix", () => {
    expect(currentNavHref(NAV.lab_technician, "/laboratory")).toBeUndefined();
  });
});
