import { describe, expect, it } from "vitest";
import { canUseTill, tillPrice, tillAvailable, stockedTillItems, validTillQuantity, type PriceRules } from "./till.types";
import { verifyTillPin, digestToken, newTillToken } from "./till-pin.server";
const rules: PriceRules = {
  lkr: 333.0052,
  eur: 0.92,
  lkrDate: "2026-11-30",
  eurDate: "2026-12-02",
  rounding: [
    { currency: "LKR", increment: 50, mode: "nearest" },
    { currency: "EUR", increment: 1, mode: "nearest" },
  ],
};
describe("till pricing", () => {
  it("rounds converted LKR prices to the closest LKR 50", () =>
    expect(tillPrice(21.5, "LKR", rules)).toBe(7150));
  it("rounds EUR prices from USD to the closest full euro", () =>
    expect(tillPrice(21.5, "EUR", rules)).toBe(20));
  it("uses admin-edited rounding steps", () =>
    expect(
      tillPrice(21.5, "LKR", {
        ...rules,
        rounding: [{ currency: "LKR", increment: 100, mode: "nearest" }],
      }),
    ).toBe(7200));
  it("does not invent missing exchange rates", () =>
    expect(tillPrice(21.5, "EUR", { ...rules, eur: null })).toBeNull());
});
describe("till access and quantities", () => {
  it("hides zero-Shop-stock products even when Studio holds stock", () => {
    expect(stockedTillItems([
      { unit: "metre", shop: 0, studio: 253 },
      { unit: "piece", shop: 0, studio: 0 },
      { unit: "metre", shop: 23, studio: 230 },
    ])).toEqual([{ unit: "metre", shop: 23, studio: 230 }]);
  });
  it("sells only the 23 m at Shop from 253 m split fabric stock", () => {
    const available = tillAvailable({ unit: "metre", shop: 23, studio: 230 });
    expect(available).toBe(23);
    expect(validTillQuantity(24, "metre", available)).toBe(false);
    expect(validTillQuantity(23, "metre", available)).toBe(true);
  });
  it("cannot sell Studio-only fabric before transfer", () => {
    expect(validTillQuantity(1, "metre", tillAvailable({ unit: "metre", shop: 0, studio: 253 }))).toBe(false);
  });
  it("does not include Studio pieces in till stock", () => expect(tillAvailable({unit:"piece",shop:2,studio:249})).toBe(2));
  it("allows active assistants but not accountants", () => {
    expect(canUseTill(["assistant"], true)).toBe(true);
    expect(canUseTill(["accountant"], true)).toBe(false);
  });
  it("blocks inactive staff even when owners", () =>
    expect(canUseTill(["owner", "admin"], false)).toBe(false));
  it("allows one-decimal metres but only whole pieces", () => {
    expect(validTillQuantity(1.2, "metre", 2)).toBe(true);
    expect(validTillQuantity(1.25, "metre", 2)).toBe(false);
    expect(validTillQuantity(1.25, "piece", 2)).toBe(false);
  });
  it("does not sell more than available Shop stock", () =>
    expect(validTillQuantity(3, "piece", 2)).toBe(false));
});
describe("till PIN verification", () => {
  it("accepts the correct hashed PIN and rejects a different PIN", async () => {
    const salt = new Uint8Array(16);
    const key = await crypto.subtle.importKey(
      "raw",
      new TextEncoder().encode("7294"),
      "PBKDF2",
      false,
      ["deriveBits"],
    );
    const bytes = await crypto.subtle.deriveBits(
      { name: "PBKDF2", hash: "SHA-256", salt, iterations: 10000 },
      key,
      256,
    );
    const encode = (b: Uint8Array) => btoa(String.fromCharCode(...b));
    const stored = `pbkdf2$10000$${encode(salt)}$${encode(new Uint8Array(bytes))}`;
    expect(await verifyTillPin("7294", stored)).toBe(true);
    expect(await verifyTillPin("7295", stored)).toBe(false);
  });
  it("rejects malformed hashes", async () =>
    expect(await verifyTillPin("7294", "invalid")).toBe(false));
  it("stores a digest rather than the unlock token", async () => {
    const token = newTillToken();
    expect(token).toHaveLength(64);
    expect(await digestToken(token)).not.toBe(token);
  });
});

import { normalizeScannedCode } from "./till.types";
describe("scanned barcodes", () => {
  it("matches the stored SKU-based code exactly, ignoring stray spaces and case", () => {
    expect(normalizeScannedCode(" cc-p-v-8\n")).toBe("CC-P-V-8");
  });
});
