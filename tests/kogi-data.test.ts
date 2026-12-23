import { describe, expect, it } from "vitest";
import { ASSEMBLY_SEATS, CONSTITUENCIES, SENATE_DISTRICTS, WARDS, assemblySeat, contests, races } from "@/lib/kogi";
import { seatOf } from "@/lib/candidates";
import { TOTAL_UNITS, UNIT_NAMES, parseCode, unitCode, unitExists, unitsInLga } from "@/lib/units";
import { csv } from "@/lib/csv";

describe("Kogi geography", () => {
  it("has 21 LGAs, 239 wards and 3,508 polling units", () => {
    expect(Object.keys(WARDS)).toHaveLength(21);
    expect(Object.values(WARDS).reduce((a, b) => a + b, 0)).toBe(239);
    expect(TOTAL_UNITS).toBe(3508);
    expect(Object.keys(UNIT_NAMES).sort()).toEqual(Object.keys(WARDS).sort());
  });
  it("puts every LGA in exactly one senatorial district and one federal constituency", () => {
    for (const lga of Object.keys(WARDS)) {
      expect(Object.values(SENATE_DISTRICTS).filter((l) => l.includes(lga))).toHaveLength(1);
      expect(Object.values(CONSTITUENCIES).filter((l) => l.includes(lga))).toHaveLength(1);
    }
    expect(Object.keys(CONSTITUENCIES)).toHaveLength(9);
  });
  it("gives each LGA its own race in each election", () => {
    expect(seatOf("president", "Ibaji")).toBe("Kogi State");
    expect(seatOf("senate", "Okene")).toBe("Kogi Central");
    expect(seatOf("reps", "Dekina")).toBe("Bassa / Dekina");
    expect(Object.keys(contests("senate"))).toHaveLength(3);
  });
  it("has 25 State House of Assembly seats, two each in the four split LGAs", () => {
    expect(ASSEMBLY_SEATS).toHaveLength(25);
    expect(new Set(ASSEMBLY_SEATS.map((s) => s.name)).size).toBe(25);
    expect(races("assembly")).toHaveLength(25);
    for (const lga of ["Ankpa", "Dekina", "Lokoja", "Okene"]) expect(ASSEMBLY_SEATS.filter((s) => s.lga === lga)).toHaveLength(2);
    expect(assemblySeat("Lokoja", 2)).toBe("Lokoja II");
    expect(assemblySeat("Lokoja")).toBe("");
    expect(seatOf("assembly", "Kogi (KK)")).toBe("Kogi (Koton-Karfe)");
  });
});

describe("polling unit codes", () => {
  it("formats and reads back INEC codes", () => {
    expect(unitCode("Adavi", 1, 1)).toBe("22/01/01/001");
    expect(unitCode("Yagba West", 3, 12)).toBe("22/21/03/012");
    expect(parseCode("22/01/01/001")).toEqual({ lga: "Adavi", ward: 1, unit: 1 });
    expect(parseCode("01-01-001")).toEqual({ lga: "Adavi", ward: 1, unit: 1 });
  });
  it("rejects codes that are not on INEC's list", () => {
    expect(parseCode("22/99/01/001")).toBeNull();
    expect(parseCode("22/01/99/001")).toBeNull();
    expect(parseCode("nonsense")).toBeNull();
    expect(unitExists("Adavi", 1, 9999)).toBe(false);
    expect(unitsInLga("Nowhere")).toBe(0);
  });
});

describe("CSV export", () => {
  it("quotes cells, keeps numbers, and defuses formulas", () => {
    const out = csv([["a", 1, null], ["=HYPERLINK(\"x\")", "-12", "+cmd", 'say "hi"']]);
    expect(out.startsWith("\uFEFF")).toBe(true);
    expect(out).toContain('"a","1",""');
    expect(out).toContain(`"'=HYPERLINK(""x"")","-12","'+cmd","say ""hi"""`);
  });
});
