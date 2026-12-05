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

describe("till PIN check failures", async () => {
  const { checkTillPin } = await import("./till-pin.server");
  it("reports a broken stored PIN as unavailable, not as a wrong PIN", async () => {
    expect(await checkTillPin("1972", "garbage")).toBe("unavailable");
  });
  it("keeps accepting a PIN saved at an older, lower strength", async () => {
    const stored = await hashPin("1972");
    const [, , salt, hash] = stored.split("$");
    expect(await checkTillPin("1972", `pbkdf2$100000$${salt}$${hash}`)).toBe("ok");
  });
});
