import { describe, expect, it } from "vitest";
import { customerDetailsSchema, customerDisplayName, saveCustomerSchema } from "./till-customer";

describe("till customer details", () => {
  it("requires first and family name for a personal account", () => {
    expect(customerDetailsSchema.safeParse({ firstName: "Carsten" }).success).toBe(false);
    const personal = customerDetailsSchema.parse({ firstName: "Carsten", familyName: "Antoni" });
    expect(customerDisplayName(personal)).toBe("Carsten Antoni");
  });
  it("allows a company account without a personal name", () => {
    const company = customerDetailsSchema.parse({ companyName: "Tallentire House" });
    expect(customerDisplayName(company)).toBe("Tallentire House");
  });
  it("rejects accounts without either identity", () => {
    expect(saveCustomerSchema.safeParse({}).success).toBe(false);
  });
  it("requires international phone format with country code", () => {
    const base = { companyName: "Tallentire House" };
    expect(customerDetailsSchema.safeParse({ ...base, phone: "0771234567" }).success).toBe(false);
    expect(customerDetailsSchema.safeParse({ ...base, phone: "+" }).success).toBe(false);
    expect(customerDetailsSchema.safeParse({ ...base, phone: "+941234567" }).success).toBe(false);
    expect(customerDetailsSchema.safeParse({ ...base, phone: "+4915" }).success).toBe(false);
    expect(customerDetailsSchema.safeParse({ ...base, phone: "+11234567890" }).success).toBe(false);
    expect(customerDetailsSchema.parse({ ...base, phone: "+49 30 1234 5678" }).phone).toBe("+493012345678");
    expect(customerDetailsSchema.parse({ ...base, phone: "+94 77 123 4567" }).phone).toBe("+94771234567");
  });
  it("validates email when provided on both save and entry schemas", () => {
    const base = { firstName: "Carsten", familyName: "Antoni" };
    expect(customerDetailsSchema.safeParse({ ...base, email: "not-an-email" }).success).toBe(false);
    expect(saveCustomerSchema.safeParse({ ...base, email: "user@" }).success).toBe(false);
    expect(saveCustomerSchema.parse({ ...base, email: " person@example.com " }).email).toBe("person@example.com");
  });
  it("keeps phone and email optional", () => {
    expect(customerDetailsSchema.parse({ companyName: "Tallentire House" })).toMatchObject({ phone: "", email: "" });
  });
});