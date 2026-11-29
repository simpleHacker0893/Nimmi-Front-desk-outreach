import { existsSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { NAV } from "./policy";

describe("NAV", () => {
  it("every sidebar link has a page, so no role sees a 404", () => {
    const missing = Object.values(NAV)
      .flat()
      .map((n) => n.href)
      .filter((href) => !existsSync(join(__dirname, "..", "app", "(dashboard)", href, "page.tsx")));
    expect(missing).toEqual([]);
  });
});
