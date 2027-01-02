import { useRef, useState } from "react";
import { ImageIcon, Link2, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { MediaSelector } from "@/components/admin/media/MediaLibrary";
import { PhotographPreview } from "@/components/admin/media/PhotographPreview";
import { ProductImage } from "@/components/site/ProductImage";
import { useProductImageUpload } from "@/components/admin/products/ImageUploader";
import { mediaUrl } from "@/lib/media-library";
import { cn } from "@/lib/utils";

/** 60 px thumbnail with the shared Media Library, upload, inheritance and detach actions. */
export function VariantImageCell({
  label,
  image,
  mainImage,
  suggestedSku,
  onChange,
  size = 60,
}: {
  label: string;
  image: string;
  mainImage: string;
  suggestedSku: string;
  onChange: (image: string) => void;
  size?: number;
}) {
  const upload = useProductImageUpload();
  const input = useRef<HTMLInputElement>(null);
  const [picking, setPicking] = useState(false);
  const [viewing, setViewing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [over, setOver] = useState(false);
  const shown = image || mainImage;
  const inherited = !image && !!mainImage;

  const send = async (file: File | undefined) => {
    if (!file) return;
    setBusy(true);
    try {
      onChange(await upload(file));
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Upload failed. Please try again.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      {size > 60 && shown && <button type="button" aria-label={`View full-size photograph for ${label}`} className="mb-2 block max-w-full rounded border border-border bg-muted/30" onClick={() => setViewing(true)}><ProductImage src={shown} alt={label} sizes="200px" width={size} height={size} className="size-[200px] max-w-full object-contain" /></button>}
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <button
            type="button"
            aria-label={`Photograph for ${label}${inherited ? " (using main product image)" : ""}`}
            title={inherited ? "Using the main product image. It follows the main image until you choose a photograph for this variant." : image ? "This variant has its own photograph." : "No photograph yet."}
            style={{ width: 60, height: 60 }}
            className={cn("relative shrink-0 overflow-hidden rounded border bg-muted/30", over ? "border-foreground" : "border-border")}
            onDragOver={(e) => { e.preventDefault(); setOver(true); }}
            onDragLeave={() => setOver(false)}
            onDrop={(e) => { e.preventDefault(); e.stopPropagation(); setOver(false); void send(e.dataTransfer.files[0]); }}
          >
            {shown ? (
              <ProductImage src={shown} alt="" sizes={`${size}px`} width={size} height={size} className={cn("size-full object-contain", inherited && "opacity-80")} />
            ) : (
              <ImageIcon className="m-auto size-5 text-muted-foreground" aria-hidden />
            )}
            {inherited && (
              <span className="absolute bottom-0.5 right-0.5 rounded-sm bg-background/90 p-0.5" aria-hidden>
                <Link2 className="size-3" />
              </span>
            )}
            {busy && <span role="status" aria-label={`Uploading photograph for ${label}`} className="absolute inset-0 grid place-content-center bg-background/70"><Loader2 className="size-4 animate-spin" /></span>}
          </button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start">
          <DropdownMenuItem onSelect={() => setPicking(true)}>Choose from Media Library</DropdownMenuItem>
          <DropdownMenuItem onSelect={() => input.current?.click()}>Upload new image</DropdownMenuItem>
          <DropdownMenuItem disabled={!image} onSelect={() => onChange("")}>Use main product image</DropdownMenuItem>
          <DropdownMenuItem disabled={!shown} onSelect={() => setViewing(true)}>View full-size image</DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem disabled={!image} onSelect={() => onChange("")}>Remove custom image and revert to main image</DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      <input ref={input} type="file" accept="image/jpeg,image/png,image/webp" className="hidden" aria-label={`Upload photograph for ${label}`}
        onChange={(e) => { void send(e.target.files?.[0]); e.target.value = ""; }} />
      {picking && (
        <MediaSelector
          trigger={false}
          defaultOpen
          query={suggestedSku}
          assignedUrls={image ? [image] : []}
          onClose={() => setPicking(false)}
          onSelect={(asset) => {
            const url = mediaUrl(asset);
            if (url) onChange(url);
            else toast.error("This photograph has no usable file yet.");
          }}
        />
      )}
      {viewing && shown && (
        <Dialog open onOpenChange={setViewing}>
          <DialogContent className="w-[calc(100%-2rem)] max-w-2xl">
            <DialogTitle>{label}</DialogTitle>
            <DialogDescription>{inherited ? "Main product image, used by this variant." : "Photograph chosen for this variant."}</DialogDescription>
            <PhotographPreview src={shown} alt={label} width={1200} height={1200} className="max-h-[70dvh]" />
          </DialogContent>
        </Dialog>
      )}
    </>
  );
}
