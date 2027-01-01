import {createFileRoute,useNavigate} from '@tanstack/react-router';
import {useEffect} from 'react';
import {useAuth} from '@/lib/auth';
import {RoleEyebrow} from '@/components/admin/RoleEyebrow';
import {MediaLibrary} from '@/components/admin/media/MediaLibrary';
import type {MediaFilters} from '@/lib/media-library';
export const Route=createFileRoute('/admin/media')({
 validateSearch:(s:Record<string,unknown>):MediaFilters=>({q:typeof s['q']==='string'?s['q']:'',kind:typeof s['kind']==='string'?s['kind']:'',protected:s['protected']===true||s['protected']==='true',usage:typeof s['usage']==='string'?s['usage']:'',...(typeof s['folder']==='string'&&/^[0-9a-f-]{36}$/i.test(s['folder'])?{folder:s['folder']}:{}),sort:typeof s['sort']==='string'?s['sort']:'newest',page:Math.max(1,Math.floor(Number(s['page'])||1))}),
 head:()=>({meta:[{title:'Media Library — Tallentire House'},{name:'description',content:'Shared photographs, videos, original files, aliases and usage information.'},{property:'og:title',content:'Media Library — Tallentire House'},{property:'og:description',content:'Administrator media organisation and safe shared image selection.'},{property:'og:type',content:'website'},{name:'twitter:card',content:'summary'},{name:'robots',content:'noindex,nofollow'}]}),
 component:AdminMediaPage,
});
function AdminMediaPage(){const {user,isAdmin,loading}=useAuth();const navigate=useNavigate(),routeNavigate=Route.useNavigate(),filters=Route.useSearch();useEffect(()=>{if(!loading&&!user)void navigate({to:'/login'});},[loading,user,navigate]);if(loading)return <main className="p-8">Loading…</main>;if(!user||!isAdmin)return <main className="p-8">Administrator access required.</main>;return <main className="mx-auto max-w-7xl px-6 py-10 lg:px-10"><RoleEyebrow/><h1 className="mt-3 font-display text-4xl">Media Library</h1><p className="mt-3 mb-8 text-sm text-muted-foreground">Upload once, organise freely, reuse safely. Existing photographs and links are retained; recycling and permanent deletion remain disabled.</p><MediaLibrary filters={filters} onFilters={f=>void routeNavigate({to:'.',search:f})}/></main>;}
