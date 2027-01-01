import {useRef,useState,useEffect} from 'react';
import {useMutation,useQueryClient} from '@tanstack/react-query';
import {useServerFn} from '@tanstack/react-start';
import {Button} from '@/components/ui/button';
import {adminMediaUpload,adminMediaEdit,adminMediaCreateFolder} from '@/lib/media-library.functions';
import {prepareProductImage} from '@/lib/product-image-prepare';
import {prepareHeroImage,sniffMime} from '@/lib/hero-image';
import type {MediaFolder} from '@/lib/media-library';
import {Upload,FolderOpen,Pause,Play,Download} from 'lucide-react';
type Row={file:File;path:string;status:'pending'|'working'|'uploaded'|'reused'|'failed';message:string;id?:string;url?:string};
function base64(buf:ArrayBuffer){let s='';const b=new Uint8Array(buf);for(let i=0;i<b.length;i+=32768)s+=String.fromCharCode(...b.subarray(i,i+32768));return btoa(s);}
export function MediaUpload({folders,folder,initialFiles=[]}:{folders:MediaFolder[];folder?:string;initialFiles?:File[]}){
 const [rows,setRows]=useState<Row[]>([]),[busy,setBusy]=useState(false),[paused,setPaused]=useState(false),[allowConflict,setAllowConflict]=useState(false),[page,setPage]=useState(0);
 const current=useRef<Row[]>([]),pause=useRef(false),alive=useRef(true),files=useRef<HTMLInputElement>(null),directory=useRef<HTMLInputElement>(null);const qc=useQueryClient();
 const upload=useMutation({mutationFn:useServerFn(adminMediaUpload)}),edit=useMutation({mutationFn:useServerFn(adminMediaEdit)}),createFolder=useMutation({mutationFn:useServerFn(adminMediaCreateFolder)});
 useEffect(()=>{alive.current=true;pause.current=false;return ()=>{alive.current=false;pause.current=true;};},[]);
 function update(row:Row,patch:Partial<Row>){Object.assign(row,patch);if(alive.current)setRows([...current.current]);}
 function select(list:File[]){if(busy)return;pause.current=false;setPaused(false);setPage(0);current.current=list.sort((a,b)=>(a.webkitRelativePath||a.name).localeCompare(b.webkitRelativePath||b.name,undefined,{numeric:true})).map(file=>({file,path:file.webkitRelativePath||file.name,status:'pending',message:''}));setRows([...current.current]);}
 useEffect(()=>{if(initialFiles.length)select(initialFiles);},[initialFiles]);
 async function run(){if(busy)return;setBusy(true);pause.current=false;setPaused(false);const folderMap=new Map(folders.map(f=>[`${f.parent_id??''}:${f.name}`,f.id]));
 try{for(const row of current.current){if(pause.current||!alive.current)break;if(row.status==='uploaded'||row.status==='reused')continue;update(row,{status:'working',message:'Preserving original and preparing required representations…'});
 try{
 const file=row.file;if(file.size>8*1024*1024)throw new Error('File exceeds 8 MB.');const buf=await file.arrayBuffer();const mime=sniffMime(new Uint8Array(buf.slice(0,16)))||file.type;let prepared;
 if(mime.startsWith('image/')){const b=await createImageBitmap(new Blob([buf],{type:mime}));const w=b.width,h=b.height;b.close();if(w===1920&&h===1080)prepared=await prepareHeroImage(file);else if(w===h&&w>=1200)prepared=await prepareProductImage(file);}
 const r=await upload.mutateAsync({data:{filename:file.name,relativePath:row.path,source:base64(buf),mime,allowConflict,...(prepared?{prepared}:{})}});
 let destination=folder;const parts=row.path.split('/').slice(0,-1);for(const part of parts){const key=`${destination??''}:${part}`;let id=folderMap.get(key);if(!id){const f=await createFolder.mutateAsync({data:{name:part,...(destination?{parent:destination}:{})}});id=f.id;folderMap.set(key,id);}destination=id;}
 if(destination)await edit.mutateAsync({data:{ids:[r.id],folder:destination}});
 update(row,{status:r.reused?'reused':'uploaded',message:r.reused?'Exact original reused; no new physical files.':'Original saved unchanged.',id:r.id,url:r.url});
 }catch(e){update(row,{status:'failed',message:e instanceof Error?e.message:'Upload failed; retry safely.'});}
 } }finally{if(alive.current){setBusy(false);setPaused(pause.current);void qc.invalidateQueries({queryKey:['media']});}}
 }
 function report(){const quote=(s:string)=>`"${s.replaceAll('"','""')}"`;const csv=['filename,relative_path,status,asset_id,url,message',...rows.map(r=>[r.file.name,r.path,r.status,r.id??'',r.url??'',r.message].map(quote).join(','))].join('\r\n');const url=URL.createObjectURL(new Blob([csv],{type:'text/csv;charset=utf-8'}));const a=document.createElement('a');a.href=url;a.download='media-upload-results.csv';document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),30000);}
 const completed=rows.filter(r=>r.status==='uploaded'||r.status==='reused').length;
 return <section className="rounded-md border bg-muted/20 p-4 space-y-3" aria-label="Media uploading">
 <div className="flex flex-wrap gap-2 items-center"><Button variant="outline" disabled={busy} onClick={()=>files.current?.click()}><Upload size={16}/>Select media files</Button><Button variant="outline" disabled={busy} onClick={()=>directory.current?.click()}><FolderOpen size={16}/>Select entire folder</Button><span className="text-sm text-muted-foreground">JPEG, PNG, WebP, MP4, WebM · 8 MB each · no selection limit</span></div>
 <input ref={files} aria-label="Media files" hidden multiple type="file" accept="image/jpeg,image/png,image/webp,video/mp4,video/webm" onChange={e=>{select([...e.target.files??[]]);e.target.value='';}}/>
 <input ref={directory} aria-label="Media folder files" hidden multiple type="file" {...{webkitdirectory:'',directory:''}} onChange={e=>{select([...e.target.files??[]]);e.target.value='';}}/>
 {rows.length>0&&<><p role="status" className="text-sm">{completed} / {rows.length} complete · sequential batch {Math.min(Math.floor(completed/25)+1,Math.ceil(rows.length/25))} / {Math.ceil(rows.length/25)} · {rows.filter(r=>r.status==='failed').length} failed{paused?' · paused':''}</p><progress aria-label="Overall upload progress" max={rows.length} value={completed} className="w-full"/>
 <label className="flex gap-2 text-sm"><input type="checkbox" checked={allowConflict} disabled={busy} onChange={e=>setAllowConflict(e.target.checked)}/>Allow conflicting filenames (CSV references will require manual resolution)</label>
 <div className="flex flex-wrap gap-2"><Button disabled={busy||completed===rows.length} onClick={()=>void run()}><Play size={16}/>{paused?'Resume uploads':rows.some(r=>r.status==='failed')?'Retry incomplete files':'Start upload'}</Button><Button variant="outline" disabled={!busy} onClick={()=>{pause.current=true;setPaused(true);}}><Pause size={16}/>Pause after current file</Button><Button variant="outline" disabled={busy} onClick={report}><Download size={16}/>Download upload report</Button></div>
 <div className="max-h-52 overflow-auto space-y-1 text-sm" aria-label="Upload results">{rows.slice(page*100,(page+1)*100).map((r,i)=><div key={i} className="grid grid-cols-[minmax(0,1fr)_auto] gap-2 border-b py-2"><div className="min-w-0 break-all">{r.path}<p className={r.status==='failed'?'text-destructive':'text-muted-foreground'}>{r.message}</p></div><span>{r.status}</span></div>)}</div>{rows.length>100&&<div className="flex justify-between gap-2"><Button variant="outline" disabled={page===0} onClick={()=>setPage(p=>p-1)}>Previous upload results</Button><span className="text-sm">Page {page+1} / {Math.ceil(rows.length/100)}</span><Button variant="outline" disabled={(page+1)*100>=rows.length} onClick={()=>setPage(p=>p+1)}>Next upload results</Button></div>}<p className="text-xs text-muted-foreground">After refresh, reselect the folder. Completed originals are reused by their exact content. Unassigned collections stay indefinitely.</p></>}
 </section>;
}
