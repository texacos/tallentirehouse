import { useRef, type ComponentProps } from "react";
import { Bold, Italic, List } from "lucide-react";
import { Textarea } from "@/components/ui/textarea";
import { toggleBullets, wrapSelection } from "@/lib/rich-text";

type Props = Omit<ComponentProps<typeof Textarea>, "onChange" | "value"> & {
  value: string;
  onValueChange: (v: string) => void;
};

export function FormattedTextarea({ value, onValueChange, ...rest }: Props) {
  const ref = useRef<HTMLTextAreaElement>(null);
  const apply = (kind: "b" | "i" | "list") => {
    const el = ref.current;
    if (!el) return;
    const r = kind === "list"
      ? toggleBullets(value, el.selectionStart, el.selectionEnd)
      : wrapSelection(value, el.selectionStart, el.selectionEnd, kind === "b" ? "**" : "*");
    onValueChange(r.value);
    requestAnimationFrame(() => { el.focus(); el.setSelectionRange(r.start, r.end); });
  };
  const btn = "inline-flex h-7 w-7 items-center justify-center rounded-sm border border-border hover:bg-muted";
  return (
    <div className="space-y-1.5">
      <div className="flex items-center gap-1">
        <button type="button" className={btn} aria-label="Bold" title="Bold" onClick={() => apply("b")}><Bold size={14} /></button>
        <button type="button" className={btn} aria-label="Italic" title="Italic" onClick={() => apply("i")}><Italic size={14} /></button>
        <button type="button" className={btn} aria-label="Bullet list" title="Bullet list" onClick={() => apply("list")}><List size={14} /></button>
      </div>
      <Textarea ref={ref} value={value} onChange={(e) => onValueChange(e.target.value)} {...rest} />
      <p className="text-xs text-muted-foreground">Select text and use the buttons, or type **bold**, *italics* and "- " at the start of a line for bullets.</p>
    </div>
  );
}
