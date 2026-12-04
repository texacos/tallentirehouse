import { Input } from "@/components/ui/input";
import { customerDetailsSchema, emptyCustomerDetails } from "@/lib/till-customer";

type Details = typeof emptyCustomerDetails;

function FieldError({ message }: { message?: string }) {
  return message ? <p role="alert" className="mt-1 text-xs text-destructive">{message}</p> : null;
}

/** Field-level messages from the shared customer validation. */
export function customerFieldErrors(value: Details): Partial<Record<keyof Details, string>> {
  const result = customerDetailsSchema.safeParse(value);
  const errors: Partial<Record<keyof Details, string>> = {};
  if (result.success) return errors;
  for (const issue of result.error.issues) {
    const field = issue.path[0] as keyof Details | undefined;
    if (field && !errors[field]) errors[field] = issue.message;
  }
  return errors;
}

export function CustomerDetailsFields({ value, onChange, disabled = false, showErrors = false }: {
  value: Details;
  onChange: (value: Details) => void;
  disabled?: boolean;
  /** Show messages under each faulty field (set after a failed save). */
  showErrors?: boolean;
}) {
  const errors = showErrors ? customerFieldErrors(value) : {};
  const nameError = errors.firstName ?? errors.familyName ?? errors.companyName;
  const update = (field: keyof Details, text: string) => onChange({ ...value, [field]: text });
  return (
    <div className="space-y-2">
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
        <label className="block text-sm">
          First name
          <Input aria-label="First name" autoComplete="given-name" maxLength={80} value={value.firstName} disabled={disabled} onChange={(e) => update("firstName", e.target.value)} />
        </label>
        <label className="block text-sm">
          Family name
          <Input aria-label="Family name" autoComplete="family-name" maxLength={80} value={value.familyName} disabled={disabled} onChange={(e) => update("familyName", e.target.value)} />
        </label>
      </div>
      <label className="block text-sm">
        Company name
        <Input aria-label="Company name" autoComplete="organization" maxLength={80} value={value.companyName} disabled={disabled} onChange={(e) => update("companyName", e.target.value)} />
      </label>
      <p className="text-xs text-muted-foreground">First and family name, or company name, required.</p>
      <FieldError message={nameError} />
      <label className="block text-sm">
        Phone (optional, country code first)
        <div className="relative">
          <span aria-hidden="true" className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-muted-foreground">+</span>
          <Input aria-label="Phone with country code" type="tel" autoComplete="tel" className="pl-7" placeholder="94 77 123 4567" maxLength={39} value={value.phone.replace(/^\+/, "")} disabled={disabled} onChange={(e) => {
            const number = e.target.value.replace(/^\+/, "");
            update("phone", number.trim() ? `+${number}` : "");
          }} />
        </div>
        <FieldError message={errors.phone} />
      </label>
      <label className="block text-sm">
        Email (optional)
        <Input aria-label="Email" type="email" autoComplete="email" maxLength={254} value={value.email} disabled={disabled} onChange={(e) => update("email", e.target.value)} />
        <FieldError message={errors.email} />
      </label>
    </div>
  );
}