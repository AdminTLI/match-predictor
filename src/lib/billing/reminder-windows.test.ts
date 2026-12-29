import { describe, expect, it } from "vitest";
import { annualReminderDays, trialReminderDays } from "@/lib/billing/reminder-windows";

describe("billing reminder windows", () => {
  it("sends the trial reminders inside the 3-day and 1-day windows", () => {
    expect(trialReminderDays(3)).toBe(3);
    expect(trialReminderDays(2.2)).toBe(3);
    expect(trialReminderDays(1)).toBe(1);
    expect(trialReminderDays(0.4)).toBe(1);
    expect(trialReminderDays(3.1)).toBeNull();
    expect(trialReminderDays(0)).toBeNull();
  });

  it("sends annual reminders inside the 28-day and 14-day windows", () => {
    expect(annualReminderDays(28)).toBe(28);
    expect(annualReminderDays(20)).toBe(28);
    expect(annualReminderDays(14)).toBe(14);
    expect(annualReminderDays(2)).toBe(14);
    expect(annualReminderDays(29)).toBeNull();
    expect(annualReminderDays(0)).toBeNull();
  });
});
