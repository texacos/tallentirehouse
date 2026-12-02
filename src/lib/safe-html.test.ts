import { describe, expect, it } from "vitest";
import { sanitizeShippingHtml } from "./safe-html";
import { isAllowedOrigin } from "./checkout.functions";

describe("sanitizeShippingHtml", () => {
  it("strips scripts and event handlers", () => {
    const out = sanitizeShippingHtml('<p onclick="x()">Hi</p><script>alert(1)</script><img src=x onerror=alert(1)>');
    expect(out).toBe("<p>Hi</p>");
  });
  it("blocks javascript links", () => {
    expect(sanitizeShippingHtml('<a href="javascript:alert(1)">x</a>')).not.toContain("javascript");
  });
});

describe("isAllowedOrigin", () => {
  it("accepts own domain and rejects others", () => {
    expect(isAllowedOrigin("https://tallentirehouse.com")).toBe(true);
    expect(isAllowedOrigin("https://evil.example")).toBe(false);
    expect(isAllowedOrigin("https://tallentirehouse.com.evil.example")).toBe(false);
  });
});
