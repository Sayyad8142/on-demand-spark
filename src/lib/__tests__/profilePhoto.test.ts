import {describe,it,expect,vi} from 'vitest';
import {replaceOwnProfilePhoto} from '../profilePhoto';
function adapter(options:{rows?:unknown[];uploadError?:boolean;switchOnUpload?:boolean;uncertain?:boolean}={}){
 let account='A';const url='https://example.test/storage/v1/object/public/worker-photos/A/new.jpg';
 const remove=vi.fn().mockResolvedValue({error:null});const upload=vi.fn(async()=>{if(options.switchOnUpload)account='B';return {error:options.uploadError?{}:null};});
 const builder={eq:vi.fn(),select:vi.fn(),maybeSingle:vi.fn().mockResolvedValue({data:{id:'worker-A',photo_url:'old'},error:null})};
 builder.eq.mockReturnValue(builder);builder.select.mockResolvedValue({data:options.rows??[{id:'worker-A',photo_url:url}],error:options.uncertain?{}:null});
 const read={...builder,select:vi.fn().mockReturnValue(builder)};
 const update=vi.fn().mockReturnValue(builder);
 const client={auth:{getSession:async()=>({data:{session:{user:{id:account}}},error:null})},storage:{from:()=>({upload,remove,getPublicUrl:()=>({data:{publicUrl:url}})})},from:()=>({update,select:read.select})};
 return {client:client as never,remove,upload,update,builder,url};
}
describe('authoritative photo replacement',()=>{
 it('uploads and confirms one own worker row before deleting the old photo',async()=>{const h=adapter();expect(await replaceOwnProfilePhoto('A','worker-A',new Blob(),'jpg','https://example.test/storage/v1/object/public/worker-photos/A/old.jpg',h.client)).toBe(h.url);expect(h.builder.eq).toHaveBeenCalledWith('user_id','A');expect(h.remove).toHaveBeenCalledWith(['A/old.jpg']);expect(h.update.mock.invocationCallOrder[0]).toBeLessThan(h.remove.mock.invocationCallOrder[0]);});
 it('failed upload never deletes the old photo or updates the worker',async()=>{const h=adapter({uploadError:true});await expect(replaceOwnProfilePhoto('A','worker-A',new Blob(),'jpg','old',h.client)).rejects.toThrow();expect(h.remove).not.toHaveBeenCalled();expect(h.update).not.toHaveBeenCalled();});
 it('zero updated rows cannot report success and cleans the proven orphan, not the old photo',async()=>{const h=adapter({rows:[]});await expect(replaceOwnProfilePhoto('A','worker-A',new Blob(),'jpg','old',h.client)).rejects.toThrow();expect(h.remove).toHaveBeenCalledOnce();expect(h.remove.mock.calls[0][0][0]).toMatch(/^A\/.+\.jpg$/);});
 it('account switch after upload never writes or deletes objects as the next account',async()=>{const h=adapter({switchOnUpload:true});await expect(replaceOwnProfilePhoto('A','worker-A',new Blob(),'jpg','old',h.client)).rejects.toThrow();expect(h.update).not.toHaveBeenCalled();expect(h.remove).not.toHaveBeenCalled();});
 it('unreadable row after an uncertain update retains both objects for reconciliation',async()=>{const h=adapter({uncertain:true});h.builder.maybeSingle.mockResolvedValue({data:null,error:null} as never);await expect(replaceOwnProfilePhoto('A','worker-A',new Blob(),'jpg','old',h.client)).rejects.toThrow();expect(h.remove).not.toHaveBeenCalled();});
 it('missing own worker never uploads',async()=>{const h=adapter();await expect(replaceOwnProfilePhoto('A','',new Blob(),'jpg','old',h.client)).rejects.toThrow();expect(h.upload).not.toHaveBeenCalled();});
 it('foreign old URL is never deleted',async()=>{const h=adapter();await replaceOwnProfilePhoto('A','worker-A',new Blob(),'jpg','https://other.test/storage/v1/object/public/worker-photos/A/old.jpg',h.client);expect(h.remove).not.toHaveBeenCalled();});
});