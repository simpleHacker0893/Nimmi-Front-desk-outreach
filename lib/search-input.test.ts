import { describe, expect, it } from "vitest";
import { normaliseCode, normalisePhone } from "./search-input";

describe("search input (E3-S1, D34)", () => {
  it("phone numbers in any common Kenyan form become E.164", () => {
    expect(normalisePhone("0712 345 678")).toBe("+254712345678");
    expect(normalisePhone("254712345678")).toBe("+254712345678");
    expect(normalisePhone("+254 712-345-678")).toBe("+254712345678");
    expect(normalisePhone("0112345678")).toBe("+254112345678");
    expect(normalisePhone("Baraka")).toBeNull();
    expect(normalisePhone("29876543")).toBeNull(); // a national ID, not a phone
  });

  it("a patient code typed loosely or scanned matches the stored form", () => {
    expect(normaliseCode("NMK-7Q4X-29TB")).toBe("NMK-7Q4X-29TB");
    expect(normaliseCode("nmk 7q4x 29tb")).toBe("NMK-7Q4X-29TB");
    expect(normaliseCode("NMK7Q4X29TB")).toBe("NMK-7Q4X-29TB");
    expect(normaliseCode("Baraka Otieno")).toBeNull();
    expect(normaliseCode("NMK-7Q4X")).toBeNull();
  });
});
