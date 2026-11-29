import { describe, expect, it } from "vitest";
import { buttonClass } from "./button";

const classes = (s: string) => s.split(/\s+/);

describe("buttonClass: one button look across the app", () => {
  it("primary is the solid brand fill", () => {
    expect(classes(buttonClass("primary", "md"))).toEqual(expect.arrayContaining(["bg-accent", "text-accent-ink", "min-h-11"]));
  });

  it("secondary is the brand outline that tints on hover, for row actions", () => {
    const c = classes(buttonClass("secondary", "sm"));
    expect(c).toEqual(expect.arrayContaining(["border", "border-accent", "text-accent", "bg-raised", "hover:bg-accent-soft"]));
    expect(c).not.toContain("bg-accent");
  });

  it("ghost has no fill and no border", () => {
    const c = classes(buttonClass("ghost", "md"));
    expect(c).not.toContain("bg-accent");
    expect(c).not.toContain("border");
  });

  it("sm is compact; md keeps the 44 px touch target", () => {
    expect(classes(buttonClass("secondary", "sm"))).toEqual(expect.arrayContaining(["min-h-10", "px-3", "text-sm"]));
    expect(classes(buttonClass("secondary", "md"))).toContain("min-h-11");
  });

  it("never wraps its label onto two lines", () => {
    for (const v of ["primary", "secondary", "ghost"] as const) {
      expect(classes(buttonClass(v, "sm"))).toEqual(expect.arrayContaining(["whitespace-nowrap", "inline-flex", "rounded-lg", "font-semibold"]));
    }
  });
});
