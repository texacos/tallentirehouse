import { describe, expect, it } from "vitest";
import { pinProblem, rolesFor } from "./staff.types";

describe("till PIN rules", () => {
  it("accepts 4 to 6 digits", () => {
    expect(pinProblem("4827")).toBeNull();
    expect(pinProblem("482719")).toBeNull();
  });
  it("rejects wrong length or non-digits", () => {
    expect(pinProblem("482")).not.toBeNull();
    expect(pinProblem("4827193")).not.toBeNull();
    expect(pinProblem("48a7")).not.toBeNull();
  });
  it("rejects repeated digits and simple runs", () => {
    expect(pinProblem("0000")).not.toBeNull();
    expect(pinProblem("1234")).not.toBeNull();
    expect(pinProblem("9876")).not.toBeNull();
  });
});

describe("roles", () => {
  it("owners keep admin access, others do not", () => {
    expect(rolesFor("owner")).toEqual(["owner", "admin"]);
    expect(rolesFor("assistant")).toEqual(["assistant"]);
  });
});
