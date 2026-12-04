import { z } from "zod";

const nameField = z.string().trim().max(80, "Names must be 80 characters or fewer.").default("");

export const customerDetailsSchema = z.object({
  firstName: nameField,
  familyName: nameField,
  companyName: nameField,
  phone: z.string().trim().max(40).default("").transform((value) => value.replace(/[\s()-]/g, ""))
    .refine((value) => value === "" || /^\+[1-9]\d{6,14}$/.test(value), "Enter an international phone number with + and country code, for example +94771234567."),
  email: z.string().trim().max(254, "Email must be 254 characters or fewer.").default("")
    .refine((value) => value === "" || z.string().email().safeParse(value).success, "Enter a valid email address."),
}).superRefine((value, ctx) => {
  if (!value.companyName && (!value.firstName || !value.familyName)) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["firstName"], message: "Enter both first and family name, or a company name." });
  }
});

export type CustomerDetails = z.input<typeof customerDetailsSchema>;
export const emptyCustomerDetails = { firstName: "", familyName: "", companyName: "", phone: "", email: "" };
export const customerDisplayName = (details: { firstName: string; familyName: string; companyName: string }) =>
  (details.companyName || `${details.firstName} ${details.familyName}`.trim()).slice(0, 80);

export const saveCustomerSchema = z.object({
  id: z.string().uuid().nullable().default(null),
  notes: z.string().trim().max(300).default(""),
}).and(customerDetailsSchema);