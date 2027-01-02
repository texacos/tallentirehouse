import {createServerFn} from '@tanstack/react-start';
import {z} from 'zod';
import {requireSupabaseAuth} from '@/integrations/supabase/auth-middleware';
import type {Json} from '@/integrations/supabase/types';
import {assertAdmin} from './admin-products.server';
const hash=z.string().regex(/^[a-f0-9]{64}$/);
export const adminMediaPreflight=createServerFn({method:'POST'}).middleware([requireSupabaseAuth]).inputValidator((v:unknown)=>z.object({hash,profile:z.enum(['product','hero','raw']),filename:z.string().min(1).max(255),relativePath:z.string().max(2000).optional(),allowConflict:z.boolean().optional(),lease:z.string().uuid().optional(),versionId:z.string().uuid().optional()}).parse(v)).handler(async({data,context})=>{await assertAdmin(context.supabase as never,context.userId);const {supabaseAdmin}=await import('@/integrations/supabase/client.server');const {preflightUpload}=await import('./media-upload.server');return preflightUpload(supabaseAdmin,context.userId,data);});
export const adminUploadJournal=createServerFn({method:'POST'}).middleware([requireSupabaseAuth]).inputValidator((v:unknown)=>z.object({batchKey:hash,offset:z.number().int().min(0).default(0),items:z.array(z.object({key:z.string().min(1).max(2100),hash:z.string().max(64),details:z.record(z.string(),z.unknown())})).max(100).optional()}).parse(v)).handler(async({data,context})=>{
 await assertAdmin(context.supabase as never,context.userId);const {supabaseAdmin:db}=await import('@/integrations/supabase/client.server');
 if(data.items){const r=await db.from('media_upload_checkpoints').upsert(data.items.map(i=>({actor_id:context.userId,batch_key:data.batchKey,item_key:i.key,content_hash:i.hash,details:JSON.parse(JSON.stringify(i.details)) as NonNullable<Json>,updated_at:new Date().toISOString()})),{onConflict:'actor_id,batch_key,item_key'});if(r.error)throw new Error('Could not save upload progress.');return {items:[]};}
 const r=await db.from('media_upload_checkpoints').select('item_key,content_hash,details').eq('actor_id',context.userId).eq('batch_key',data.batchKey).order('item_key').range(data.offset,data.offset+99);if(r.error)throw new Error('Could not restore upload progress.');return {items:r.data};
});

export const adminMediaRelease=createServerFn({method:'POST'}).middleware([requireSupabaseAuth]).inputValidator((v:unknown)=>z.object({versionId:z.string().uuid(),lease:z.string().uuid()}).parse(v)).handler(async({data,context})=>{await assertAdmin(context.supabase as never,context.userId);const {supabaseAdmin:db}=await import('@/integrations/supabase/client.server');await db.from('media_upload_leases').delete().eq('version_id',data.versionId).eq('token',data.lease).eq('actor_id',context.userId);return {ok:true};});
