import { describe, expect, it } from "vitest";
import { getTimeOfDayStyle } from "./time-of-day";

describe("getTimeOfDayStyle (24-hour continuous atmosphere)", () => {
  it("produces continuous valid rgb tokens across every 15-minute interval of the day", () => {
    for (let m = 0; m < 24 * 60; m += 15) {
      const d = new Date(2026, 11, 16, Math.floor(m / 60), m % 60, 0);
      const style = getTimeOfDayStyle(d);
      expect(String(style["--sky-top"])).toMatch(/^rgb\(\d+ \d+ \d+\)$/);
      expect(String(style["--dune-ground"])).toMatch(/^rgb\(\d+ \d+ \d+\)$/);
      expect(Number(style["--stars"])).toBeGreaterThanOrEqual(0);
      expect(Number(style["--stars"])).toBeLessThanOrEqual(1);
    }
  });

  it("shows full starlight at midnight, zero stars at noon, and has no midnight rollover jump", () => {
    const midnight = getTimeOfDayStyle(new Date(2026, 11, 16, 0, 0, 0));
    const almostMidnight = getTimeOfDayStyle(new Date(2026, 11, 16, 23, 59, 59));
    const noon = getTimeOfDayStyle(new Date(2026, 11, 16, 12, 0, 0));

    expect(midnight["--stars"]).toBe(1);
    expect(noon["--stars"]).toBe(0);
    expect(almostMidnight["--sky-top"]).toBe(midnight["--sky-top"]);
    expect(almostMidnight["--dune-ground"]).toBe(midnight["--dune-ground"]);
  });
});
