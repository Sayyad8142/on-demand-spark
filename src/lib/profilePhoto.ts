import {supabase} from '@/integrations/supabase/client';

/** Replace only a resolved own worker. Upload first; retain the old object on every refused/uncertain write. */
export async function replaceOwnProfilePhoto(accountId:string,workerId:string,file:File|Blob,extension:string,oldUrl:string|null,client=supabase):Promise<string>{
 const same=async()=>{const s=await client.auth.getSession();return !s.error&&s.data.session?.user.id===accountId;};
 if(!accountId||!workerId||!await same())throw Error('unavailable');
 const bucket=client.storage.from('worker-photos');
 const path=`${accountId}/${crypto.randomUUID()}.${/^(jpe?g|png|webp)$/.test(extension)?extension:'jpg'}`;
 const upload=await bucket.upload(path,file,{cacheControl:'3600',upsert:false});
 if(upload.error)throw Error('unavailable');
 const {data:{publicUrl}}=bucket.getPublicUrl(path);
 let committed=false;
 try {
  if(!await same())throw Error('unavailable');
  const updated=await client.from('workers').update({photo_url:publicUrl}).eq('id',workerId).eq('user_id',accountId).select('id,photo_url');
  if(updated.error)throw Error('unavailable');
  if(updated.data?.length!==1||updated.data[0].id!==workerId||updated.data[0].photo_url!==publicUrl)throw Error('unavailable');
  committed=true;
  if(!await same())throw Error('unavailable');
  if(oldUrl){try{const url=new URL(oldUrl),base=new URL(publicUrl);const prefix=`/storage/v1/object/public/worker-photos/${accountId}/`;const oldPath=decodeURIComponent(url.pathname);if(url.origin===base.origin&&oldPath.startsWith(prefix)&&oldPath.slice(prefix.length)&&!oldPath.slice(prefix.length).includes('/'))await bucket.remove([`${accountId}/${oldPath.slice(prefix.length)}`]);}catch{/* Replacement is authoritative; old-object cleanup is best effort. */}}
  return publicUrl;
 }catch{
  // Unknown transport outcomes may have committed: retain new object unless zero rows proves no write.
  if(!committed&&await same()){
   try{const check=await client.from('workers').select('id,photo_url').eq('id',workerId).eq('user_id',accountId).maybeSingle();if(!check.error&&check.data?.id===workerId&&check.data.photo_url!==publicUrl)await bucket.remove([path]);}catch{/* Keep on uncertainty. */}
  }
  throw Error('unavailable');
 }
}