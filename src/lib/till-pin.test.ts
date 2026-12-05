import { describe, expect, it } from "vitest";
import { hashPin } from "./staff.server";
import { verifyTillPin } from "./till-pin.server";

describe("till PIN hashing", () => {
  it("accepts a PIN saved by the staff page and refuses a wrong one", async () => {
    const stored = await hashPin("1972");
    expect(await verifyTillPin("1972", stored)).toBe(true);
    expect(await verifyTillPin("1973", stored)).toBe(false);
  });
  it("stays within the server's PBKDF2 limit of 100,000 iterations", async () => {
    expect(Number((await hashPin("1972")).split("$")[1])).toBeLessThanOrEqual(100000);
  });
});
