import { useEffect, useRef, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { FolderOpen, Images, Download, Loader2, Upload } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { adminCheckBulkPhotos, adminStageBulkPhoto, adminAttachBulkPhotos } from "@/lib/bulk-photos.functions";
import { MAX_BULK_PHOTOS, parsePhotoFilename, photoReportCsv, type PhotoCandidate, type PhotoValidation } from "@/lib/bulk-photos";
import {useMediaPreparation,useUploadJournal,uploadBatchKey} from "@/lib/media-upload-browser";
import { MAX_PRODUCT_IMAGE_BYTES } from "@/lib/product-images";

type Row = PhotoCandidate & PhotoValidation & {
  key: number; file: File; thumbnail: string; included: boolean;
  phase?: "storing" | "staged" | "uploaded" | "failed"; stagedId?: string; url?: string;
};
function base64(buffer: ArrayBuffer) {
  const bytes = new Uint8Array(buffer);
  let text = "";
  for (let i = 0; i < bytes.length; i += 32768) text += String.fromCharCode(...bytes.subarray(i, i + 32768));
  return btoa(text);
}
async function examine(file: File, key: number): Promise<Row> {
  const parsed = parsePhotoFilename(file.name);
  const row: Row = { key, file, thumbnail: "", included: true, filename: file.name, hash: "0".repeat(64), sku: parsed?.sku ?? "", sequence: parsed?.sequence ?? 1, error: "", status: "invalid", message: "Not validated" };
  if (!parsed) { row.error = "Use the exact SKU followed by _01.jpg, _02.jpg, etc."; return row; }
  if (file.size > MAX_PRODUCT_IMAGE_BYTES) { row.error = "File exceeds the 8 MB limit."; return row; }
  try {
    const buffer = await file.arrayBuffer();
    const bytes = new Uint8Array(buffer);
    if (bytes[0] !== 255 || bytes[1] !== 216 || bytes[2] !== 255) throw new Error("The file must contain a JPEG photograph.");
    row.hash = [...new Uint8Array(await crypto.subtle.digest("SHA-256", buffer))].map((n) => n.toString(16).padStart(2, "0")).join("");
    const image = await createImageBitmap(new Blob([buffer], { type: "image/jpeg" }));
    const { width, height } = image;
    image.close();
    if (width !== height || width < 1200) throw new Error(`Expected square 1200+ px; received ${width} × ${height} px.`);
    row.thumbnail = URL.createObjectURL(file);
  } catch (error) { row.error = error instanceof Error ? error.message : "Could not read this photograph."; }
  return row;
}

export function BulkPhotos() {
  const [open, setOpen] = useState(false);
  return <>
    <Button variant="outline" onClick={() => setOpen(true)}><Images /> Bulk Photos</Button>
    {open && <BulkPhotosDialog onClose={() => setOpen(false)} />}
  </>;
}

function BulkPhotosDialog({ onClose }: { onClose: () => void }) {
  const prepare=useMediaPreparation(),journal=useUploadJournal(),batchRef=useRef(""),savedRef=useRef(new Map<string,any>());
  const [rows, setRows] = useState<Row[]>([]);
  const [busy, setBusy] = useState(false);
  const [validated, setValidated] = useState(false);
  const [replace, setReplace] = useState(false);
  const [confirmed, setConfirmed] = useState(false);
  const [notice, setNotice] = useState("");
  const [dragging, setDragging] = useState(false);
  const [paused, setPaused] = useState(false);
  const [reportPage, setReportPage] = useState(0);
  const pauseRequested = useRef(false);
  const filesInput = useRef<HTMLInputElement>(null);
  const folderInput = useRef<HTMLInputElement>(null);
  const urls = useRef<string[]>([]);
  const queryClient = useQueryClient();
  const checkFn = useServerFn(adminCheckBulkPhotos);
  const stageFn = useServerFn(adminStageBulkPhoto);
  const attachFn = useServerFn(adminAttachBulkPhotos);
  const check = useMutation({ mutationFn: checkFn });
  const stage = useMutation({ mutationFn: stageFn });
  const attach = useMutation({ mutationFn: attachFn });
  useEffect(() => () => { for (const url of urls.current) URL.revokeObjectURL(url); }, []);

  async function selectFiles(files: File[]) {
    if (busy) return;
    pauseRequested.current = false; setPaused(false); setReportPage(0);
    files.sort((a,b) => a.name.localeCompare(b.name, undefined, { numeric: true }));
    setBusy(true); setValidated(false); setConfirmed(false); setNotice("Reading photographs — nothing is uploaded yet.");
    for (const url of urls.current) URL.revokeObjectURL(url);
    urls.current = [];
    const next: Row[] = [];
    try {
      for (const [key, file] of files.entries()) {
        const row = await examine(file, key);
        if (row.thumbnail) urls.current.push(row.thumbnail);
        next.push(row);
        if ((key + 1) % MAX_BULK_PHOTOS === 0) setNotice(`Reading photographs: ${key + 1} / ${files.length}. Nothing is uploaded yet.`);
      }
      setRows(next); setNotice("Photographs selected. Validate the batch before uploading.");
    } finally { setBusy(false); }
  }

  async function validate() {
    setBusy(true); setNotice("Checking exact SKUs and previous uploads — no photographs are being uploaded.");
    try {
      batchRef.current=await uploadBatchKey(rows.map(r=>r.file),replace?"bulk-replace":"bulk-add");
      savedRef.current=await journal.load(batchRef.current);
      const included = rows.filter((r) => r.included);
      const result: PhotoValidation[] = [];
      // Keep each SKU's entire set together so numeric ordering, duplicate
      // detection and confirmed replacement do not change at batch boundaries.
      const groups = new Map<string, Row[]>();
      for (const row of included) groups.set(row.sku, [...(groups.get(row.sku) ?? []), row]);
      const byRow = new Map<number, PhotoValidation>();
      let batch: Row[] = [];
      async function checkBatch() {
        if (!batch.length) return;
        const values = await check.mutateAsync({ data: { candidates: batch.map(({ filename, hash, sku, sequence, error }) => ({ filename, hash, sku, sequence, error })), replace } });
        batch.forEach((r, i) => { const v=values[i]; if(v) byRow.set(r.key,v); });
        setNotice(`Validated ${byRow.size} / ${included.length} photographs — no files uploaded.`);
        batch=[];
      }
      for (const group of groups.values()) {
        if (group.length > MAX_BULK_PHOTOS) {
          for(const row of group) byRow.set(row.key, { status: "conflict", message: "Too many photographs for one SKU. A product allows 30 photos and a variant one." });
          continue;
        }
        if(batch.length + group.length > MAX_BULK_PHOTOS) await checkBatch();
        batch.push(...group);
      }
      await checkBatch();
      included.forEach(r=>result.push(byRow.get(r.key) ?? { status: "invalid", message: "Validation did not return this photograph." }));
      const byKey = new Map(included.map((r, index) => [r.key, result[index]]));
      setRows((old) => old.map((r) => {
        const v = byKey.get(r.key);
        const old=savedRef.current.get(r.file.webkitRelativePath||r.filename);
        if(v?.target&&old?.hash===r.hash&&old.target&&v.target.id===old.target.id)return {...r,...v,target:{...v.target,expected:old.target.expected},phase:old.phase,stagedId:old.stagedId??v.resume?.id,url:old.url??v.resume?.image_url,included:old.included??r.included};
        return v ? { ...r, ...v, phase: undefined, stagedId: v.resume?.id, url: v.resume?.image_url } : r;
      }));
      await journal.saveMany(batchRef.current,rows.map(r=>{const v=byKey.get(r.key),prior=savedRef.current.get(r.file.webkitRelativePath||r.filename);return {key:r.file.webkitRelativePath||r.filename,hash:r.hash,details:prior?.hash===r.hash?prior:{filename:r.filename,relativePath:r.file.webkitRelativePath||r.filename,sequence:r.sequence,target:v?.target??null,included:r.included,replace,status:v?.status??r.status}};}));
      setValidated(true); setNotice("Validation complete. Review matches and exclusions, then confirm the upload.");
    } catch (error) { setValidated(false); setNotice(error instanceof Error ? error.message : "Validation failed. Please try again."); }
    finally { setBusy(false); }
  }

  const update = (key: number, patch: Partial<Row>) => setRows((old) => old.map((r) => r.key === key ? { ...r, ...patch } : r));
  async function saveCheckpoint(key:string,hash:string,details:Record<string,unknown>){const value={...savedRef.current.get(key),...details};await journal.save(batchRef.current,key,hash,value);savedRef.current.set(key,{...value,hash});}
  async function upload(onlyKey?: number) {
    if (!validated || (replace && !confirmed)) return;
    const eligible = rows.filter((r) => r.included && r.status === "ready" && r.phase !== "uploaded");
    const groups = new Map<string, Row[]>();
    for (const row of rows.filter(r=>r.included&&(r.status==="ready"||r.phase==="uploaded"))) {
      if (!row.target) continue;
      const key = `${row.target.kind}:${row.target.id}`;
      groups.set(key, [...(groups.get(key) ?? []), { ...row }]);
    }
    const batches = [...groups.values()].filter(group=>group.some(r=>r.phase!=="uploaded")&&(onlyKey===undefined||group.some(r=>r.key===onlyKey)));
    if (!batches.length) return;
    pauseRequested.current = false; setPaused(false);
    setBusy(true); setNotice("Uploading. Keep this window open; stored photographs can be resumed if interrupted.");
    let cursor = 0;
    async function worker() {
      while (cursor < batches.length && !pauseRequested.current) {
        const group = batches[cursor++].sort((a, b) => a.sequence - b.sequence || a.filename.localeCompare(b.filename));
        const target = group[0].target!;
        let failed = false;
        for (const row of group) {
          try {
            if (!row.stagedId) {
              update(row.key, { phase: "storing", message: "Saving photograph…" });
              const prepared = await prepare(row.file,"product",false,{resume:savedRef.current.get(row.file.webkitRelativePath||row.filename),onReserved:async flight=>{await saveCheckpoint(row.file.webkitRelativePath||row.filename,row.hash,{filename:row.filename,relativePath:row.file.webkitRelativePath||row.filename,sequence:row.sequence,target,replace,confirmed,included:row.included,phase:"storing",lease:flight.lease,versionId:flight.versionId});}});
              const result = await stage.mutateAsync({ data: { target, hash: row.hash, prepared } });
              row.stagedId = result.id; row.url = result.url;
            }
            await saveCheckpoint(row.file.webkitRelativePath||row.filename,row.hash,{filename:row.filename,relativePath:row.file.webkitRelativePath||row.filename,sequence:row.sequence,target,replace,confirmed,included:row.included,phase:"staged",stagedId:row.stagedId,url:row.url});
            update(row.key, { phase: "staged", stagedId: row.stagedId, url: row.url, message: "Stored; waiting to attach this product’s photographs in order." });
          } catch (error) {
            failed = true;
            await saveCheckpoint(row.file.webkitRelativePath||row.filename,row.hash,{phase:"failed",message:error instanceof Error?error.message:"Upload failed"});
            update(row.key, { phase: "failed", message: error instanceof Error ? error.message : "Upload failed. Retry this photograph." });
          }
        }
        if (failed) {
          for (const row of group.filter((r) => r.stagedId)) update(row.key, { phase: "failed", message: "Stored safely. Retry after the failed photograph to attach this group in order." });
          continue;
        }
        try {
          await attach.mutateAsync({ data: { ids: group.map((r) => r.stagedId!), replace, confirmed, expected: target.expected,operationKey:batchRef.current+":"+target.kind+":"+target.id } });
          for (const row of group){await saveCheckpoint(row.file.webkitRelativePath||row.filename,row.hash,{filename:row.filename,relativePath:row.file.webkitRelativePath||row.filename,sequence:row.sequence,target,replace,confirmed,included:row.included,phase:"uploaded",status:"uploaded",stagedId:row.stagedId,url:row.url});update(row.key, { phase: "uploaded", url: row.url, message: "Successfully attached." });}
          await queryClient.invalidateQueries({ queryKey: ["admin-products"] });
          await queryClient.invalidateQueries({ queryKey: ["products"] });
          await queryClient.invalidateQueries({ queryKey: ["product-inventory"] });
          await queryClient.invalidateQueries({ queryKey: ["till-catalog"] });
        } catch (error) {
          for (const row of group){await saveCheckpoint(row.file.webkitRelativePath||row.filename,row.hash,{phase:"failed",message:error instanceof Error?error.message:"Attachment failed"});update(row.key, { phase: "failed", message: error instanceof Error ? error.message : "Could not attach this group. Retry safely." });}
        }
      }
    }
    try { await worker(); setPaused(pauseRequested.current); setNotice(pauseRequested.current ? "Paused after the current product group. Resume keeps stored files and numeric order." : "All batches finished. Review one final report; retry failures without re-uploading stored files."); }
    finally { setBusy(false); }
  }

  function downloadReport() {
    const csv = photoReportCsv(rows.map((r) => ({ filename: r.filename, sku: r.target?.sku ?? "", name: r.target?.name ?? "", status: !r.included ? "excluded" : r.phase ?? r.status, url: r.url ?? r.resume?.image_url ?? "", message: !r.included ? "Excluded by user" : r.error || r.message })));
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    const link = document.createElement("a"); link.href = url; link.download = "bulk-photo-results.csv";
    document.body.appendChild(link); link.click(); link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 30000);
  }
  const ready = rows.filter((r) => r.included && r.status === "ready" && r.phase !== "uploaded").length;
  const succeeded = rows.filter((r) => r.phase === "uploaded").length;
  const skipped = rows.filter((r) => !r.included || (r.status !== "ready" && r.phase !== "uploaded")).length;
  const failed = rows.filter((r) => r.phase === "failed").length;

  return <Dialog open onOpenChange={(value) => { if (!value && !busy) onClose(); }}>
    <DialogContent className="flex max-h-[92dvh] w-[calc(100%_-_2rem)] max-w-5xl flex-col gap-4 overflow-hidden p-4 sm:p-6">
      <div className="pr-8"><DialogTitle className="font-display text-2xl">Bulk Photos</DialogTitle>
        <DialogDescription className="mt-2">Match square JPEG photographs to exact product or variant SKUs. Select any number of files; automatic sequential batches of up to 100, 8 MB each.</DialogDescription></div>
      <div className="min-h-0 space-y-4 overflow-y-auto pr-1">
        <div className={`rounded-md border-2 border-dashed p-5 text-center ${dragging ? "border-primary bg-accent" : "border-border bg-muted/20"}`}
          onDragOver={(event) => { event.preventDefault(); if (!busy) setDragging(true); }} onDragLeave={() => setDragging(false)}
          onDrop={(event) => { event.preventDefault(); setDragging(false); void selectFiles([...event.dataTransfer.files]); }}>
          <Upload className="mx-auto mb-2 size-6 text-muted-foreground" />
          <p className="text-sm">Drop photographs here, or select files or a folder.</p>
          <p className="mt-1 text-xs text-muted-foreground">SKU_01.jpg, SKU_02.jpg… · VARIANT-SKU_01.jpg · square 1200+ px</p>
          <div className="mt-3 flex flex-wrap justify-center gap-2">
            <Button variant="outline" size="sm" disabled={busy} onClick={() => filesInput.current?.click()}><Images /> Select photographs</Button>
            <Button variant="outline" size="sm" disabled={busy} onClick={() => folderInput.current?.click()}><FolderOpen /> Select folder</Button>
          </div>
          <input ref={filesInput} aria-label="Photograph files" type="file" accept="image/jpeg" multiple hidden onChange={(event) => { void selectFiles([...event.target.files ?? []]); event.target.value = ""; }} />
          <input ref={folderInput} aria-label="Photograph folder" type="file" multiple hidden {...{ webkitdirectory: "", directory: "" }} onChange={(event) => { void selectFiles([...event.target.files ?? []]); event.target.value = ""; }} />
        </div>
        <fieldset disabled={busy} className="rounded-md border border-border p-3">
          <legend className="px-1 text-sm font-medium">Existing photographs</legend>
          <div className="flex flex-wrap gap-x-5 gap-y-2 text-sm">
            <label className="flex items-center gap-2"><input type="radio" name="photo-mode" checked={!replace} onChange={() => { setReplace(false); setConfirmed(false); setValidated(false); }} /> ADD — keep existing pictures</label>
            <label className="flex items-center gap-2"><input type="radio" name="photo-mode" checked={replace} onChange={() => { setReplace(true); setConfirmed(false); setValidated(false); }} /> REPLACE — replace matched pictures</label>
          </div>
          <p className="mt-2 text-xs text-muted-foreground">ADD preserves existing order and appends incoming photos by number. Variants have one photo; existing variant photos are skipped in ADD.</p>
          {replace && <div className="mt-3 rounded border border-destructive/40 p-3 text-sm">
            <p>Warning: REPLACE removes the existing picture references for each successfully uploaded product or variant. Other product information stays unchanged.</p>
            <label className="mt-2 flex items-start gap-2"><Checkbox aria-label="Confirm replacing existing pictures" checked={confirmed} onCheckedChange={(v) => setConfirmed(v === true)} /><span>I confirm replacing existing pictures for the matched items.</span></label>
          </div>}
        </fieldset>
        {rows.length > 0 && <div className="space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2"><p className="text-sm font-medium">{rows.length} photographs · {ready} ready · {succeeded} uploaded · {skipped} skipped · {failed} failed</p>
            <Button variant="outline" size="sm" disabled={busy || !rows.some((r) => r.included)} onClick={() => void validate()}>Validate batch</Button></div>
          <div className="space-y-2" aria-label="Photo validation report">
            {rows.slice(reportPage * 100, (reportPage + 1) * 100).map((row) => <div key={row.key} data-testid={`photo-row-${row.key}`} className="grid grid-cols-[auto_minmax(0,1fr)] items-start gap-3 rounded-md border border-border p-3 sm:grid-cols-[auto_56px_minmax(0,1fr)_auto]">
              <Checkbox className="mt-2" aria-label={`Include ${row.filename}`} disabled={busy || row.phase === "uploaded"} checked={row.included} onCheckedChange={(v) => { update(row.key, { included: v === true }); setValidated(false); }} />
              {row.thumbnail ? <img src={row.thumbnail} alt="" width={56} height={56} loading="lazy" className="hidden size-14 rounded object-contain sm:block" /> : <div className="hidden size-14 items-center justify-center rounded bg-muted sm:flex"><Images className="size-5 text-muted-foreground" /></div>}
              <div className="min-w-0 break-words text-sm">
                <p className="font-medium break-all">{row.filename}</p>
                {row.target && <p className="mt-1">{row.target.name} · <span className="font-mono">{row.target.sku}</span> · {row.target.kind} · {row.target.images.length} existing {row.target.images.length === 1 ? "photo" : "photos"}</p>}
                <p className={`mt-1 ${row.error || row.phase === "failed" || row.status === "conflict" || row.status === "unmatched" ? "text-destructive" : "text-muted-foreground"}`}>{!row.included ? "Excluded — validate again to update the remaining matches." : row.error || row.message}</p>
              </div>
              <div className="col-start-2 flex items-center gap-2 text-xs sm:col-start-auto">
                {row.phase === "storing" && <Loader2 className="size-4 animate-spin" />}
                <span className="rounded bg-muted px-2 py-1">{!row.included ? "excluded" : row.phase ?? row.status}</span>
                {row.phase === "failed" && <Button size="sm" variant="outline" disabled={busy || !validated || (replace && !confirmed)} onClick={() => void upload(row.key)}>Retry</Button>}
              </div>
            </div>)}
          </div>
          {rows.length > 100 && <div className="flex justify-between gap-2"><Button variant="outline" disabled={reportPage === 0} onClick={() => setReportPage(p=>p-1)}>Previous results</Button><span className="text-sm">Results page {reportPage+1} / {Math.ceil(rows.length/100)}</span><Button variant="outline" disabled={(reportPage+1)*100>=rows.length} onClick={() => setReportPage(p=>p+1)}>Next results</Button></div>}
        </div>}
      </div>
      <div className="shrink-0 border-t border-border pt-3">
        <p role="status" className="mb-3 text-sm text-muted-foreground">{notice || "No photographs selected. Validation does not upload anything."}</p>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Button variant="outline" disabled={!rows.length || busy} onClick={downloadReport}><Download /> Download CSV report</Button>
          <div className="flex flex-wrap gap-2"><Button variant="outline" disabled={!busy} onClick={() => { pauseRequested.current = true; setPaused(true); }}>Pause after current product</Button><Button variant="outline" disabled={busy} onClick={onClose}>Close</Button>
            <Button disabled={busy || !validated || !ready || (replace && !confirmed)} onClick={() => void upload()}>{busy ? <Loader2 className="animate-spin" /> : <Upload />}{paused ? "Resume photographs" : failed ? "Retry failed photographs" : `Upload ${ready} photographs`}</Button></div>
        </div>
      </div>
    </DialogContent>
  </Dialog>;
}