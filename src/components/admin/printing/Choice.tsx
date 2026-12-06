import { cn } from "@/lib/utils";

/** Small segmented control: one tap picks an option. */
export function Choice({ label, value, options, onChange }: {
  label: string; value: string; options: { value: string; label: string }[]; onChange: (v: string) => void;
}) {
  return (
    <div role="radiogroup" aria-label={label} className="flex flex-wrap items-center gap-2">
      <span className="text-sm text-muted-foreground">{label}</span>
      <div className="inline-flex rounded-md border p-0.5">
        {options.map((o) => (
          <button key={o.value} type="button" role="radio" aria-checked={value === o.value} onClick={() => onChange(o.value)}
            className={cn("rounded px-3 py-1 text-sm", value === o.value ? "bg-foreground text-background" : "hover:bg-muted")}>
            {o.label}
          </button>
        ))}
      </div>
    </div>
  );
}
