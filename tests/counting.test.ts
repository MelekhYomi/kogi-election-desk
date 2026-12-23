import { describe, expect, it } from "vitest";
import { tally, summary, type Approved } from "@/lib/tally";
import { compare } from "@/lib/compare";
import { complete, type Results } from "@/lib/results";
import { rank, seatComplete, type SeatResult } from "@/lib/assembly";
import { registerIssue } from "@/lib/candidates";
import { unitsInLga } from "@/lib/units";

const row = (lga: string, votes: Record<string, number>, extra: Partial<Approved> = {}): Approved =>
  ({ lga, ward: 0, registered: 1000, accredited: 600, rejected: 10, votes, ...extra });

describe("tally", () => {
  const rows = [row("Adavi", { APC: 300, PDP: 200 }), row("Okene", { APC: 100, PDP: 250 }), row("Lokoja", { APC: 5, PDP: 5 })];
  it("adds up only the LGAs asked for", () => {
    const t = tally(rows, ["Adavi", "Okene"], ["APC", "PDP", "LP"]);
    expect(t.ranked).toEqual([["PDP", 450], ["APC", 400], ["LP", 0]]);
    expect(t.valid).toBe(850);
    expect(t.lgasIn).toBe(2);
    expect(t.lgasAll).toBe(2);
    expect(t.accredited).toBe(1200);
  });
  it("says who leads and what is still to come", () => {
    expect(summary(tally(rows, ["Adavi", "Okene", "Ibaji"], ["APC", "PDP"]))).toBe("PDP leads APC by 50 votes with 1 local government still to come.");
    expect(summary(tally(rows, ["Lokoja"], ["APC", "PDP"]))).toBe("APC and PDP are level.");
    expect(summary(tally([], ["Adavi"], ["APC"]))).toBe("Nothing approved yet.");
  });
});

describe("register check", () => {
  const reg = { Adavi: 1000 };
  it("flags accredited above the register first", () => expect(registerIssue(reg, "Adavi", 1000, 1200)).toMatch(/above INEC's register/));
  it("flags a registered figure that differs", () => expect(registerIssue(reg, "Adavi", 900, 500)).toMatch(/differs/));
  it("is quiet when it matches or no register is on file", () => {
    expect(registerIssue(reg, "Adavi", 1000, 500)).toBe("");
    expect(registerIssue(reg, "Okene", 5, 9)).toBe("");
  });
});

describe("field against IReV", () => {
  it("matches when IReV is complete and equal, and flags a difference", () => {
    const wards = { Adavi: 1 };
    const irev = [{ lga: "Adavi", ward: 1, ward_units: 2, sheets: 2, votes: { APC: 300, PDP: 200 } }];
    const same = compare([{ lga: "Adavi", ward: 0, votes: { APC: 300, PDP: 200 } }], irev, wards, ["APC", "PDP"]);
    const off = compare([{ lga: "Adavi", ward: 0, votes: { APC: 310, PDP: 200 } }], irev, wards, ["APC", "PDP"]);
    expect(same[0].status).toBe("match");
    expect(off[0].status).toBe("mismatch");
    expect(off[0].diff).toEqual({ APC: 10 });
  });
});

describe("completeness", () => {
  const base: Results = { rows: [row("Adavi", { APC: 1 }), row("Okene", { APC: 1 })], units: { Okene: 3 }, fromUnits: new Set(["Okene"]), error: false };
  it("treats an LGA total as complete, and polling units only when all are in", () => {
    expect(complete(base, "Adavi")).toBe(true);
    expect(complete(base, "Okene")).toBe(false);
    expect(complete({ ...base, units: { Okene: unitsInLga("Okene") } }, "Okene")).toBe(true);
    expect(complete(base, "Ibaji")).toBe(false);
  });
  it("judges assembly seats the same way", () => {
    const seat = { name: "Okene I", lga: "Okene", part: 1, district: "Kogi Central" };
    const figures = { registered: 10, accredited: 5, rejected: 0, votes: { APC: 3, PDP: 2 } };
    expect(seatComplete({ ...seat, figures, fromUnits: false, units: 0, unitsAll: 0 } as SeatResult)).toBe(true);
    expect(seatComplete({ ...seat, figures, fromUnits: true, units: 4, unitsAll: 0 } as SeatResult)).toBe(false);
    expect(seatComplete({ ...seat, figures, fromUnits: true, units: 4, unitsAll: 4 } as SeatResult)).toBe(true);
    expect(rank(figures)[0]).toEqual(["APC", 3]);
  });
});
