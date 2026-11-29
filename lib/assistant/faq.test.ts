import { describe, expect, it } from "vitest";
import { ROLES } from "../policy";
import { faqFor } from "./faq";
import { checkInput, checkOutput, toolsFor } from "./rails";

describe("faqFor", () => {
  it.each(ROLES)("gives %s at least four suggestions, with no question repeated", (role) => {
    const faq = faqFor(role);
    expect(faq.length).toBeGreaterThanOrEqual(4);
    expect(new Set(faq.map((f) => f.question)).size).toBe(faq.length);
  });

  it.each(ROLES)("only suggests %s questions that get past the input rails and that the role has a tool for", (role) => {
    for (const f of faqFor(role).filter((f) => f.kind === "ask")) {
      expect(checkInput(role, f.question), f.question).toMatchObject({ ok: true });
      expect(toolsFor(role).length, f.question).toBeGreaterThan(0);
    }
  });

  it.each(ROLES)("gives %s help answers that would pass the output rails", (role) => {
    for (const f of faqFor(role).filter((f) => f.kind === "help"))
      expect(checkOutput(role, f.answer!, { valuesShown: false }), f.question).toMatchObject({ ok: true });
  });

  it("gives nothing to an account with no role", () => {
    expect(faqFor(null)).toEqual([]);
  });
});
