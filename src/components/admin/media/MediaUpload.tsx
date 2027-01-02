import {useRef,useState,useEffect} from 'react';
import {useMutation,useQueryClient} from '@tanstack/react-query';
import {useServerFn} from '@tanstack/react-start';
import {Button} from '@/components/ui/button';
import {adminMediaUpload,adminMediaEdit} from '@/lib/media-library.functions';
import {adminEnsureUploadFolder} from '@/lib/media-upload.functions';
import {useMediaPreparation,useUploadJournal,uploadBatchKey,encodeUploadBytes} from '@/lib/media-upload-browser';
import {hashUpload,shouldRestoreCheckpoint,type UploadMetrics} from '@/lib/media-upload';
import type {MediaFolder} from '@/lib/media-library';
import {Upload,FolderOpen,Pause,Play,Download} from 'lucide-react';
type Row={file:File;path:string;status:'pending'|'working'|'uploaded'|'reused'|'failed';message:string;id?:string;url?:string;hash?:string;metrics?:UploadMetrics};
export function MediaUpload({folders,folder,initialFiles=[]}:{folders:MediaFolder[];folder?:string;initialFiles?:File[]}){
 const [rows,setRows]=useState<Row[]>([]),[busy,setBusy]=useState(false),[paused,setPaused]=useState(false),[allowConflict,setAllowConflict]=useState(false),[page,setPage]=useState(0),[elapsed,setElapsed]=useState(0);
 const current=useRef<Row[]>([]),pause=useRef(false),alive=useRef(true),files=useRef<HTMLInputElement>(null),directory=useRef<HTMLInputElement>(null);const qc=useQueryClient(),prepare=useMediaPreparation(),journal=useUploadJournal();
 const upload=useMutation({mutationFn:useServerFn(adminMediaUpload)}),edit=useMutation({mutationFn:useServerFn(adminMediaEdit)}),createFolder=useMutation({mutationFn:useServerFn(adminEnsureUploadFolder)});
 useEffect(()=>{alive.current=true;pause.current=false;return ()=>{alive.current=false;pause.current=true;};},[]);
 function update(row:Row,patch:Partial<Row>){Object.assign(row,patch);if(alive.current)setRows([...current.current]);}
 function select(list:File[]){if(busy)return;pause.current=false;setPaused(false);setPage(0);current.current=list.sort((a,b)=>(a.webkitRelativePath||a.name).localeCompare(b.webkitRelativePath||b.name,undefined,{numeric:true})).map(file=>({file,path:file.webkitRelativePath||file.name,status:'pending',message:''}));setRows([...current.current]);}
 useEffect(()=>{if(initialFiles.length)select(initialFiles);},[initialFiles]);
 async function run(){if(busy)return;setBusy(true);pause.current=false;setPaused(false);const begin=performance.now(),folderMap=new Map(folders.map(f=>[`${f.parent_id??''}:${f.name}`,f.id]));
 try{const batchKey=await uploadBatchKey(current.current.map(r=>r.file),'media',folder),saved=await journal.load(batchKey);
 await journal.saveMany(batchKey,current.current.filter(r=>!saved.has(r.path)).map(r=>({key:r.path,hash:'',details:{filename:r.file.name,relativePath:r.path,destination:folder??'',status:'pending'}})));
 for(const row of current.current){if(pause.current||!alive.current)break;if(row.status==='uploaded'||row.status==='reused')continue;update(row,{status:'working',message:'Checking original content before image preparation…'});
 try{
 const file=row.file;let r:{id:string;url:string;reused:boolean};
 const old=saved.get(row.path);if(old){const hashStarted=performance.now();const hash=await hashUpload(await file.arrayBuffer());if(shouldRestoreCheckpoint(old,hash)){update(row,{status:old.status,id:old.id,url:old.url,hash,metrics:{checkMs:performance.now()-hashStarted,prepareMs:0,uploadMs:0,originalBytes:0,derivativeBytes:0,payloadBytes:0},message:'Completed item restored; no encoding or transfer.'});continue;}}
 let prepared;const started=performance.now();
 if(file.type.startsWith('image/')){prepared=await prepare(file,undefined,allowConflict,{resume:old,onReserved:async flight=>{saved.set(row.path,{hash:flight.hash,lease:flight.lease,versionId:flight.versionId});await journal.save(batchKey,row.path,flight.hash,{filename:file.name,relativePath:row.path,destination:folder??'',status:'pending',lease:flight.lease,versionId:flight.versionId});}});row.hash=prepared.reuseHash;}else{row.hash=await hashUpload(await file.arrayBuffer());}
 await journal.save(batchKey,row.path,row.hash!,{filename:file.name,relativePath:row.path,destination:folder??'',status:'pending',lease:prepared?.uploadLease,versionId:prepared?.uploadVersion});
 const request=prepared?{filename:file.name,relativePath:row.path,mime:prepared.master.mime,allowConflict,prepared}:{filename:file.name,relativePath:row.path,mime:file.type,allowConflict,source:encodeUploadBytes(await file.arrayBuffer())};
 const uploadStart=performance.now();r=await upload.mutateAsync({data:request});
 const metrics=prepared?.metrics??{checkMs:0,prepareMs:0,uploadMs:0,originalBytes:file.size,derivativeBytes:0,payloadBytes:0};metrics.uploadMs=performance.now()-uploadStart;metrics.payloadBytes=new TextEncoder().encode(JSON.stringify(request)).length;
 let destination=folder;const parts=row.path.split('/').slice(0,-1);for(const part of parts){const key=`${destination??''}:${part}`;let id=folderMap.get(key);if(!id){const f=await createFolder.mutateAsync({data:{name:part,...(destination?{parent:destination}:{})}});id=f.id;folderMap.set(key,id);}destination=id;}
 if(destination)await edit.mutateAsync({data:{ids:[r.id],folder:destination}});
 const status=r.reused?'reused':'uploaded';await journal.save(batchKey,row.path,row.hash!,{filename:file.name,relativePath:row.path,destination:destination??'',status,id:r.id,url:r.url,metrics,totalMs:performance.now()-started});
 update(row,{status,message:r.reused?'Complete content reused; no image transfer.':'Original saved unchanged; all required sizes verified.',id:r.id,url:r.url,metrics});
 }catch(e){const message=e instanceof Error?e.message:'Upload failed; retry safely.';update(row,{status:'failed',message});await journal.save(batchKey,row.path,row.hash??'',{...saved.get(row.path),filename:row.file.name,relativePath:row.path,destination:folder??'',status:'failed',message});}
 setElapsed(performance.now()-begin);
 }}finally{if(alive.current){setBusy(false);setPaused(pause.current);setElapsed(performance.now()-begin);void qc.invalidateQueries({queryKey:['media']});}}
 }
 function report(){const quote=(s:string)=>`"${(/^[=+\-@\t\r]/.test(s)?"'"+s:s).replaceAll('"','""')}"`;const csv=['filename,relative_path,status,asset_id,url,check_ms,prepare_ms,upload_ms,original_transfer_bytes,derivative_transfer_bytes,payload_bytes,message',...rows.map(r=>[r.file.name,r.path,r.status,r.id??'',r.url??'',r.metrics?.checkMs??'',r.metrics?.prepareMs??'',r.metrics?.uploadMs??'',r.metrics?.originalBytes??'',r.metrics?.derivativeBytes??'',r.metrics?.payloadBytes??'',r.message].map(v=>quote(String(v))).join(','))].join('\r\n');const url=URL.createObjectURL(new Blob([csv],{type:'text/csv;charset=utf-8'}));const a=document.createElement('a');a.href=url;a.download='media-upload-results.csv';a.click();setTimeout(()=>URL.revokeObjectURL(url),30000);}
 const completed=rows.filter(r=>r.status==='uploaded'||r.status==='reused').length,measured=rows.filter(r=>r.metrics),sum=(k:keyof UploadMetrics)=>measured.reduce((n,r)=>n+(r.metrics?.[k]??0),0);
 return <section className="rounded-md border bg-muted/20 p-4 space-y-3" aria-label="Media uploading">
 <div className="flex flex-wrap gap-2 items-center"><Button variant="outline" disabled={busy} onClick={()=>files.current?.click()}><Upload size={16}/>Select media files</Button><Button variant="outline" disabled={busy} onClick={()=>directory.current?.click()}><FolderOpen size={16}/>Select entire folder</Button><span className="text-sm text-muted-foreground">JPEG, PNG, WebP, MP4, WebM · 8 MB each · no selection limit</span></div>
 <input ref={files} aria-label="Media files" hidden multiple type="file" accept="image/jpeg,image/png,image/webp,video/mp4,video/webm" onChange={e=>{select([...e.target.files??[]]);e.target.value='';}}/>
 <input ref={directory} aria-label="Media folder files" hidden multiple type="file" {...{webkitdirectory:'',directory:''}} onChange={e=>{select([...e.target.files??[]]);e.target.value='';}}/>
 {rows.length>0&&<><p role="status" className="text-sm">{completed} / {rows.length} complete · sequential batch {Math.min(Math.floor(completed/25)+1,Math.ceil(rows.length/25))} / {Math.ceil(rows.length/25)} · {rows.filter(r=>r.status==='failed').length} failed{paused?' · paused':''}</p><progress aria-label="Overall upload progress" max={rows.length} value={completed} className="w-full"/>
 {measured.length>0&&<p className="text-xs text-muted-foreground">Elapsed {(elapsed/1000).toFixed(1)}s · average check {(sum('checkMs')/measured.length/1000).toFixed(2)}s · preparation {(sum('prepareMs')/measured.length/1000).toFixed(2)}s · upload {(sum('uploadMs')/measured.length/1000).toFixed(2)}s · image transfer {((sum('originalBytes')+sum('derivativeBytes'))/1048576).toFixed(2)} MiB</p>}
 <label className="flex gap-2 text-sm"><input type="checkbox" checked={allowConflict} disabled={busy} onChange={e=>setAllowConflict(e.target.checked)}/>Allow conflicting filenames (CSV references will require manual resolution)</label>
 <div className="flex flex-wrap gap-2"><Button disabled={busy||completed===rows.length} onClick={()=>void run()}><Play size={16}/>{paused?'Resume uploads':rows.some(r=>r.status==='failed')?'Retry incomplete files':'Start upload'}</Button><Button variant="outline" disabled={!busy} onClick={()=>{pause.current=true;setPaused(true);}}><Pause size={16}/>Pause after current file</Button><Button variant="outline" disabled={busy} onClick={report}><Download size={16}/>Download upload report</Button></div>
 <div className="max-h-52 overflow-auto space-y-1 text-sm" aria-label="Upload results">{rows.slice(page*100,(page+1)*100).map((r,i)=><div key={i} className="grid grid-cols-[minmax(0,1fr)_auto] gap-2 border-b py-2"><div className="min-w-0 break-all">{r.path}<p className={r.status==='failed'?'text-destructive':'text-muted-foreground'}>{r.message}</p></div><span>{r.status}</span></div>)}</div>{rows.length>100&&<div className="flex justify-between gap-2"><Button variant="outline" disabled={page===0} onClick={()=>setPage(p=>p-1)}>Previous upload results</Button><span className="text-sm">Page {page+1} / {Math.ceil(rows.length/100)}</span><Button variant="outline" disabled={(page+1)*100>=rows.length} onClick={()=>setPage(p=>p+1)}>Next upload results</Button></div>}<p className="text-xs text-muted-foreground">After refresh, reselect the same folder and destination. Durable progress restores completed items after checking their original content. Unassigned collections stay indefinitely.</p></>}
 </section>;
}
