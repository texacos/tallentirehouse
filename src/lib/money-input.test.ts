import { describe, expect, it } from "vitest";
import {
  formatAmountInput,
  formatAmountNumber,
  parseAmountInput,
  sanitizeAmountInput,
} from "./money-input";

describe("money input formatting", () => {
  it("groups a whole LKR amount with a thousands comma", () => {
    expect(formatAmountNumber(13300)).toBe("13,300.00");
    expect(formatAmountNumber(1234567.5)).toBe("1,234,567.50");
  });

  it("reformats a typed amount on the way out", () => {
    expect(formatAmountInput("13300")).toBe("13,300.00");
    expect(formatAmountInput("13,300.00")).toBe("13,300.00");
    expect(formatAmountInput("")).toBe("");
    expect(formatAmountInput("abc")).toBe("");
  });

  it("reads a separated amount back as a number", () => {
    expect(parseAmountInput("13,300.00")).toBe(13300);
    expect(parseAmountInput("13300")).toBe(13300);
    expect(parseAmountInput("")).toBe(0);
  });

  it("keeps only digits, commas and dots while typing", () => {
    expect(sanitizeAmountInput("13,3e00.5")).toBe("13,300.5");
  });
});
