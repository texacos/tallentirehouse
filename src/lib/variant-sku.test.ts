import { describe, expect, it } from "vitest";
import { TEMP_SKU_PREFIX, isTempSku } from "./variant-sku";

describe("temporary rename codes", () => {
  it("marks a throwaway rename code so it is never kept as an old code", () => {
    expect(isTempSku(`${TEMP_SKU_PREFIX}396ec02a-c51a-407b-9149-4e0d6b5905d9__PSA-SS-V-1-S`)).toBe(true);
    expect(isTempSku("TP-SS-V-1-S")).toBe(false);
  });
});
