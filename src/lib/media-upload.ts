/** Client-safe upload contracts. Profile identity remains separate in Step 1. */
export type UploadProfile = 'product' | 'hero' | 'raw';
export type Representation = {w:number;h:number;mime:string};
export type UploadMetrics = {checkMs:number;prepareMs:number;uploadMs:number;originalBytes:number;derivativeBytes:number;payloadBytes:number};
export type Preflight = {hash:string;profile:UploadProfile;versionId:string;lease?:string;complete:boolean;originalStored:boolean;missing:Representation[]};
export function expectedRepresentations(profile:UploadProfile):Representation[]{return (profile==='product'?[400,700,1200]:profile==='hero'?[640,960,1280,1920]:[]).flatMap(w=>['image/jpeg','image/webp'].map(mime=>({w,h:profile==='hero'?Math.round(w*1080/1920):w,mime})));}
export function missingRepresentations(profile:UploadProfile,available:Representation[]):Representation[]{return expectedRepresentations(profile).filter(e=>!available.some(a=>a.w===e.w&&a.h===e.h&&a.mime===e.mime));}
export function shouldRestoreCheckpoint(saved:{hash?:string;status?:string}|undefined,hash:string){return !!saved&&saved.hash===hash&&(saved.status==='uploaded'||saved.status==='reused');}
export async function hashUpload(buffer:ArrayBuffer):Promise<string>{return [...new Uint8Array(await crypto.subtle.digest('SHA-256',buffer))].map(n=>n.toString(16).padStart(2,'0')).join('');}
