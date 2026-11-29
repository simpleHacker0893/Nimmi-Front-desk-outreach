import { describe, expect, it } from "vitest";
import { pushRecent, readRecent } from "./recent";

const p = (n: number) => ({ name: `Patient ${n}`, href: `/reception/patients/${n}` });

describe("Recently viewed: last 5 patients opened, names and links only", () => {
  it("puts the newest first and keeps five", () => {
    let list: ReturnType<typeof readRecent> = [];
    for (const n of [1, 2, 3, 4, 5, 6]) list = pushRecent(list, p(n));
    expect(list.map((e) => e.name)).toEqual(["Patient 6", "Patient 5", "Patient 4", "Patient 3", "Patient 2"]);
  });

  it("reopening a patient moves them to the top without a duplicate", () => {
    const list = pushRecent(pushRecent(pushRecent([], p(1)), p(2)), p(1));
    expect(list.map((e) => e.name)).toEqual(["Patient 1", "Patient 2"]);
  });

  it("keeps only the name and link, whatever else is passed", () => {
    const list = pushRecent([], { ...p(1), result: "HIV positive" } as never);
    expect(list).toEqual([p(1)]);
  });

  it("reads garbage or foreign storage as an empty list", () => {
    expect(readRecent(null)).toEqual([]);
    expect(readRecent("{not json")).toEqual([]);
    expect(readRecent(JSON.stringify([{ name: 1 }]))).toEqual([]);
    expect(readRecent(JSON.stringify([p(1)]))).toEqual([p(1)]);
  });
});
