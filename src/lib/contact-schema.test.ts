import { describe, expect, it } from "vitest";
import { CONTACT_RECIPIENT } from "./contact-schema";

describe("contact notification recipient", () => {
  it("routes contact notifications to Carsten", () => {
    expect(CONTACT_RECIPIENT).toBe("carsten@tallentirehouse.com");
  });
});