import { describe, expect, it } from "vitest";
import { lagosToday, status } from "@/lib/timetable";

describe("timetable", () => {
  it("marks days held, today, tomorrow, soon and later", () => {
    expect(status("2027-01-15", "2027-01-16")).toEqual({ label: "Held", kind: "held" });
    expect(status("2027-01-16", "2027-01-16").kind).toBe("today");
    expect(status("2027-01-17", "2027-01-16").label).toBe("Tomorrow");
    expect(status("2027-01-16", "2026-12-23")).toEqual({ label: "In 24 days", kind: "soon" });
    expect(status("2027-02-06", "2026-12-23").kind).toBe("later");
  });
  it("uses the date in Lagos, not the server's", () => {
    expect(lagosToday(new Date("2027-01-15T23:30:00Z"))).toBe("2027-01-16");
    expect(lagosToday(new Date("2027-01-15T22:30:00Z"))).toBe("2027-01-15");
  });
});
