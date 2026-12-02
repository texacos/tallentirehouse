import { z } from "zod";

export const STAFF_ROLES = ["owner", "manager", "accountant", "assistant"] as const;
export type StaffRole = (typeof STAFF_ROLES)[number];

export const ROLE_LABEL: Record<StaffRole, string> = {
  owner: "Owner",
  manager: "Manager",
  accountant: "Accountant",
  assistant: "Shop assistant",
};

export const ROLE_HINT: Record<StaffRole, string> = {
  owner: "Everything, including staff, settings and this admin area.",
  manager: "Till, refunds, returns, stock counts and closing the till.",
  accountant: "Reports and exports only.",
  assistant: "Sells at the till. Refunds need a manager's PIN.",
};

/** Database roles a staff role grants. Owners keep full admin access. */
export function rolesFor(role: StaffRole): string[] {
  return role === "owner" ? ["owner", "admin"] : [role];
}

/** 4–6 digits, not all the same digit, not a simple run like 1234. */
export function pinProblem(pin: string): string | null {
  if (!/^\d{4,6}$/.test(pin)) return "PIN must be 4 to 6 digits.";
  if (/^(\d)\1+$/.test(pin)) return "PIN can't be the same digit repeated.";
  const asc = "0123456789", desc = "9876543210";
  if (asc.includes(pin) || desc.includes(pin)) return "PIN can't be a simple run like 1234.";
  return null;
}

export const pinSchema = z.string().refine((p) => pinProblem(p) === null, {
  message: "Invalid PIN",
});

export const createStaffSchema = z.object({
  email: z.string().trim().email().max(255),
  displayName: z.string().trim().min(1).max(80),
  password: z.string().min(8).max(72),
  role: z.enum(STAFF_ROLES),
  homeLocationId: z.string().uuid().nullable(),
  pin: pinSchema.nullable(),
});

export const updateStaffSchema = z.object({
  userId: z.string().uuid(),
  displayName: z.string().trim().min(1).max(80),
  role: z.enum(STAFF_ROLES),
  homeLocationId: z.string().uuid().nullable(),
});

export type StaffMember = {
  userId: string;
  email: string;
  displayName: string;
  role: StaffRole | null;
  homeLocationId: string | null;
  hasPin: boolean;
  isActive: boolean;
  lockedUntil: string | null;
  lastSignIn: string | null;
};

export type StaffLocation = { id: string; code: string; name: string };
