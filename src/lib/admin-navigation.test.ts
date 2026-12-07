import { describe, expect, it } from "vitest";
import { ADMIN_LINKS, visibleAdminLinks } from "./admin-navigation";

const destinations = (roles: string[]) => visibleAdminLinks(roles).map((link) => link.to);

describe("admin navigation privileges", () => {
  it("shows owners and admins every dashboard", () => {
    expect(destinations(["owner", "admin"])).toEqual(ADMIN_LINKS.map((link) => link.to));
  });

  it("shows managers only the Shop till and Printing", () => {
    expect(destinations(["manager"])).toEqual(["/till", "/admin/printing"]);
  });

  it("shows shop assistants only the Shop till", () => {
    expect(destinations(["assistant"])).toEqual(["/till"]);
  });

  it("does not show admin dashboards to customers or accountants without dashboard access", () => {
    expect(destinations([])).toEqual([]);
    expect(destinations(["accountant"])).toEqual([]);
  });
});
