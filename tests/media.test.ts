import test from 'node:test';
import assert from 'node:assert/strict';
import type { SupabaseClient } from '@supabase/supabase-js';
import { photoBlob, savePropertyWithPhotos } from '../src/lib/property-media';

const id='30000000-0000-0000-0000-000000000001';
const old=id+'/30000000-0000-0000-0000-000000000002.jpg';
const preview='data:image/jpeg;base64,/9j/2Q==';
function fakeClient(failUpdate=false, failUpload=false, serverVersion=1) {
  const calls: { type:string; data:any }[]=[];
  const result=(data:any={id},error:any=null)=>Promise.resolve({data,error});
  const finish=(type:string,data:any)=>{
    calls.push({type,data});
    const response=type==='read'?result({fotos:[old],version:serverVersion}):result({id},type==='update'&&failUpdate?new Error('DB failed'):null);
    const chain={select:()=>chain,eq:(key:string,value:any)=>{calls.push({type:'filter',data:{key,value}});return chain;},single:()=>response};
    return chain;
  };
  return {calls,client:{
    from:()=>({insert:(v:any)=>finish('insert',v),update:(v:any)=>finish('update',v),delete:()=>finish('delete',null),select:()=>finish('read',null)}),
    storage:{from:()=>({upload:async(path:string)=>{calls.push({type:'upload',data:path});return {error:failUpload?new Error('Upload failed'):null};},remove:async(paths:string[])=>{calls.push({type:'remove',data:paths});return {error:null};}})},
  } as unknown as SupabaseClient};
}
test('invalid media batch causes no database write or upload',async()=>{
  const {client,calls}=fakeClient();
  await assert.rejects(savePropertyWithPhotos({values:{},photos:['https://unknown/photo.jpg'],main:''},client),/não pertence/);
  await assert.rejects(savePropertyWithPhotos({values:{},photos:['data:text/html;base64,YQ=='],main:''},client),/Formato/);
  assert.deepEqual(calls,[]);
});
test('saves Storage paths and never the Base64 preview',async()=>{
  const {client,calls}=fakeClient();
  await savePropertyWithPhotos({values:{titulo:'Apartamento'},photos:[preview],main:preview},client);
  const update=calls.find(c=>c.type==='update').data;
  assert.match(update.fotos[0],new RegExp('^'+id+'/'));
  assert.equal(update.foto_principal,update.fotos[0]);
  assert.ok(!JSON.stringify(update).includes('base64'));
  assert.equal(photoBlob(preview).type,'image/jpeg');
});
test('uncertain database save preserves potentially committed files and existing property',async()=>{
  const {client,calls}=fakeClient(true);
  await assert.rejects(savePropertyWithPhotos({id,expectedVersion:1,values:{titulo:'Edited'},photos:[preview],main:preview},client),/DB failed/);
  assert.equal(calls.filter(c=>c.type==='delete').length,0);
  assert.equal(calls.filter(c=>c.type==='remove').length,0);

});
test('failed upload preserves a draft rather than deleting a possibly edited record',async()=>{
  const {client,calls}=fakeClient(false,true);
  await assert.rejects(savePropertyWithPhotos({values:{titulo:'New'},photos:[preview],main:preview},client),/Upload failed/);
  assert.equal(calls.filter(c=>c.type==='delete').length,0);
});
test('replacement preserves previous files for safe recovery and concurrent readers',async()=>{
  const {client,calls}=fakeClient();
  await savePropertyWithPhotos({id,expectedVersion:1,values:{titulo:'Edited'},photos:[preview],main:preview},client);
  assert.equal(calls.filter(c=>c.type==='remove').length,0);
});

test('save uses the version that populated the form, not the latest server version',async()=>{
  const {client,calls}=fakeClient(false,false,2);
  await savePropertyWithPhotos({id,expectedVersion:1,values:{titulo:'Old form'},photos:[],main:''},client);
  assert.equal(calls.find(c=>c.type==='filter'&&c.data.key==='version').data.value,1);
});
