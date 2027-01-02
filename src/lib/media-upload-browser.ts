import {useServerFn} from '@tanstack/react-start';
import {adminMediaPreflight,adminUploadJournal,adminMediaRelease} from './media-upload.functions';
import {prepareProductImage,type PreparedProductImage} from './product-image-prepare';
import {prepareHeroImage} from './hero-image';
import {hashUpload,type UploadProfile,type UploadMetrics,type Preflight} from './media-upload';
export function encodeUploadBytes(buffer:ArrayBuffer){let s='';const b=new Uint8Array(buffer);for(let i=0;i<b.length;i+=32768)s+=String.fromCharCode(...b.subarray(i,i+32768));return btoa(s);}
export type CheckedPreparation=PreparedProductImage&{reuseHash:string;uploadLease?:string;uploadVersion:string;profile:UploadProfile;metrics:UploadMetrics};
export function useMediaPreparation(){const check=useServerFn(adminMediaPreflight),release=useServerFn(adminMediaRelease);return async(file:File,profile?:UploadProfile,allowConflict=false,recovery?:{resume?:{hash?:string;lease?:string;versionId?:string};onReserved?:(flight:Preflight)=>Promise<void>}):Promise<CheckedPreparation>=>{
 if(file.size>8*1024*1024)throw new Error('File exceeds 8 MB.');const begin=performance.now(),buffer=await file.arrayBuffer(),hash=await hashUpload(buffer);const bitmap=await createImageBitmap(file);const w=bitmap.width,h=bitmap.height;bitmap.close();const selected=profile??(w===1920&&h===1080?'hero':w===h&&w>=1200?'product':'raw');
 if(selected==='product'&&(w!==h||w<1200))throw new Error('Product photographs must be square and at least 1200 pixels.');if(selected==='hero'&&(w!==1920||h!==1080))throw new Error('Hero images must be 1920 × 1080 pixels.');
 const flight:Preflight=await check({data:{hash,profile:selected,filename:file.name,relativePath:file.webkitRelativePath||file.name,allowConflict:profile?true:allowConflict,...(recovery?.resume?.hash===hash?{lease:recovery.resume.lease,versionId:recovery.resume.versionId}:{})}});const checkMs=performance.now()-begin;
 if(recovery?.onReserved)await recovery.onReserved(flight);
 const start=performance.now();
 const mime=file.type==='image/png'?'image/png':file.type==='image/webp'?'image/webp':'image/jpeg';
 let prepared:PreparedProductImage={filename:file.name,fileSize:file.size,master:{w,h,mime,base64:'',bytes:0},derivatives:[]};
 try {if(!flight.complete){prepared=selected==='product'?await prepareProductImage(file,true,flight.missing):selected==='hero'?await prepareHeroImage(file,flight.missing):{...prepared,master:{w,h,mime,base64:encodeUploadBytes(buffer),bytes:buffer.byteLength}};
 if(flight.originalStored)prepared.master={...prepared.master,base64:'',bytes:0};}
 }catch(e){if(flight.lease)await release({data:{versionId:flight.versionId,lease:flight.lease}});throw e;}
 if(prepared.master.base64)prepared.derivatives=prepared.derivatives.map(d=>d.base64===prepared.master.base64?{...d,base64:'',bytes:0}:d);
 const metrics:UploadMetrics={checkMs,prepareMs:performance.now()-start,uploadMs:0,originalBytes:prepared.master.bytes,derivativeBytes:prepared.derivatives.reduce((sum,d)=>sum+d.bytes,0),payloadBytes:0};
 return {...prepared,reuseHash:hash,uploadVersion:flight.versionId,...(flight.lease?{uploadLease:flight.lease}:{}),profile:selected,metrics};
 };}
export function useUploadJournal(){const journal=useServerFn(adminUploadJournal);return {async load(batchKey:string){const all=new Map<string,any>();for(let offset=0;;){const r=await journal({data:{batchKey,offset}});for(const i of r.items)all.set(i.item_key,{...i.details as object,hash:i.content_hash});if(r.items.length<100)break;offset+=r.items.length;}return all;},async saveMany(batchKey:string,items:Array<{key:string;hash:string;details:Record<string,unknown>}>){for(let i=0;i<items.length;i+=100)await journal({data:{batchKey,items:items.slice(i,i+100)}});},async save(batchKey:string,key:string,hash:string,details:Record<string,unknown>){await journal({data:{batchKey,items:[{key,hash,details}]}});}};}
export async function uploadBatchKey(files:File[],mode:string,destination=''){return hashUpload(new TextEncoder().encode(JSON.stringify({mode,destination,files:files.map(f=>[f.webkitRelativePath||f.name,f.size]).sort((a,b)=>String(a[0]).localeCompare(String(b[0])))})).buffer);}
