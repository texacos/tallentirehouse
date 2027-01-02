export const ADMIN_LINKS = [
  { to: "/till", label: "Shop till", roles: ["admin", "owner", "manager", "assistant"] },
  { to: "/admin/products", label: "Products", roles: ["admin"] },
  { to: "/admin/orders", label: "Orders", roles: ["admin"] },
  { to: "/admin/categories", label: "Categories", roles: ["admin"] },
  { to: "/admin/styles", label: "Garment styles", roles: ["admin"] },
  { to: "/admin/variant-templates", label: "Variant templates", roles: ["admin"] },
  { to: "/admin/staff", label: "Staff", roles: ["admin"] },
  { to: "/admin/closings", label: "Daily closings", roles: ["admin"] },
  { to: "/admin/reports", label: "Reports", roles: ["admin"] },
  { to: "/admin/printing", label: "Printing", roles: ["admin", "owner", "manager"] },
  { to: "/admin/media", label: "Media Library", roles: ["admin"] },
  { to: "/admin/hero", label: "Hero slider", roles: ["admin"] },
  { to: "/admin/currencies", label: "Currencies", roles: ["admin"] },
  { to: "/admin/shipping", label: "Shipping", roles: ["admin"] },
] as const;

export function visibleAdminLinks(roles: readonly string[]) {
  const granted = new Set(roles);
  return ADMIN_LINKS.filter((link) => link.roles.some((role) => granted.has(role)));
}

const ROLE_LABELS: [string, string][] = [
  ["owner", "Owner"],
  ["admin", "Admin"],
  ["manager", "Manager"],
  ["accountant", "Accountant"],
  ["assistant", "Sales assistant"],
];

/** The highest role a person holds, for menu and page headings. */
export function roleLabel(roles: readonly string[]) {
  const granted = new Set(roles);
  return ROLE_LABELS.find(([role]) => granted.has(role))?.[1] ?? "Staff";
}
