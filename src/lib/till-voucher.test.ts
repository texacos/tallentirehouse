import { describe, expect, it } from "vitest";
import { isVoucherCode, newVoucherCode, normalizeVoucherCode } from "./till-voucher";

describe("gift voucher codes", () => {
  it("makes codes that read back as valid", () => {
    const code = newVoucherCode();
    expect(isVoucherCode(code)).toBe(true);
    expect(code).toMatch(/^GV-[23456789ABCDEFGHJKMNPQRSTUVWXYZ]{4}(-[23456789ABCDEFGHJKMNPQRSTUVWXYZ]{4}){2}$/);
  });
  it("avoids characters that are easy to confuse on a printed slip", () => {
    for (let i = 0; i < 50; i++) expect(newVoucherCode()).not.toMatch(/[01OIL]/);
  });
  it("accepts a code typed from a slip with the prefix missing or spacing added", () => {
    expect(normalizeVoucherCode("gv aaaa bbbb cccc")).toBe("GV-AAAA-BBBB-CCCC");
    expect(normalizeVoucherCode("AAAA-BBBB-CCCC")).toBe("GV-AAAA-BBBB-CCCC");
    expect(normalizeVoucherCode("GV-AAAA-BBBB-CCCC")).toBe("GV-AAAA-BBBB-CCCC");
    expect(normalizeVoucherCode("   ")).toBe("");
  });
  it("rejects codes that are the wrong shape", () => {
    expect(isVoucherCode("GV-AAAA-BBBB")).toBe(false);
    expect(isVoucherCode("GV-AAAA-BBBB-CC00")).toBe(false);
    expect(isVoucherCode("")).toBe(false);
  });
});
