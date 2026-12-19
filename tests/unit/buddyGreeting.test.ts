import { describe, expect, it } from "vitest";
import { timeOfDayGreeting } from "@/components/buddy/rules";

describe("timeOfDayGreeting", () => {
  it("returns the morning greeting for hour 8", () => {
    expect(timeOfDayGreeting(new Date(2026, 0, 1, 8, 0, 0))).toBe(
      "Morning! Fresh brief, fresh coffee?"
    );
  });

  it("returns the afternoon greeting for hour 14", () => {
    expect(timeOfDayGreeting(new Date(2026, 0, 1, 14, 0, 0))).toBe(
      "Afternoon. Let's untangle a request."
    );
  });

  it("returns the evening greeting for hour 19", () => {
    expect(timeOfDayGreeting(new Date(2026, 0, 1, 19, 0, 0))).toBe(
      "Evening shift? I'll keep it quick."
    );
  });

  it("returns the late-night greeting for hour 2", () => {
    expect(timeOfDayGreeting(new Date(2026, 0, 1, 2, 0, 0))).toBe(
      "Burning the midnight oil? I'm here."
    );
  });
});
