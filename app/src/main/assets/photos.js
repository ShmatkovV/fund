(function(root,factory){if(typeof module==='object'&&module.exports)module.exports=factory(root);else root.FUND_PHOTOS=factory(root);})(typeof globalThis!=='undefined'?globalThis:this,function(root){
'use strict';
const DB_NAME='gbc.fund.photos.v1', STORE='photos', MAX_PER_ITEM=30, MAX_IMAGE_CHARS=347000, MAX_BACKUP_BYTES=64000000;
const idOk=v=>typeof v==='string'&&/^[A-Za-z0-9_-]{1,100}$/.test(v);
function validatePhoto(p){
 if(!p||!idOk(p.id)||!idOk(p.itemId)||typeof p.src!=='string'||p.src.length>MAX_IMAGE_CHARS||!/^data:image\/jpeg;base64,\/9j\/[A-Za-z0-9+/]*={0,2}$/.test(p.src))throw Error('Некорректная фотография');
 if(!Number.isFinite(p.createdAt)||p.createdAt<0)throw Error('Некорректная дата фото');
 return {id:p.id,itemId:p.itemId,src:p.src,createdAt:p.createdAt};
}
function validateBackup(rows,items){
 if(!Array.isArray(rows)||rows.length>600000)throw Error('Некорректный архив фотографий');
 const allowed=new Set(items.map(x=>x.id)),ids=new Set(),counts=new Map();
 return rows.map(raw=>{
  const p=validatePhoto(raw);
  if(!allowed.has(p.itemId)||ids.has(p.id))throw Error('Некорректная привязка фотографии');
  ids.add(p.id);const count=(counts.get(p.itemId)||0)+1;counts.set(p.itemId,count);
  if(count>MAX_PER_ITEM)throw Error('Слишком много фотографий в одной карточке');
  return p;
 });
}
let opening;
function open(){
 if(!root.indexedDB)return Promise.reject(Error('Хранилище фотографий недоступно в этом браузере'));
 if(!opening)opening=new Promise((resolve,reject)=>{
  const req=root.indexedDB.open(DB_NAME,1);
  req.onupgradeneeded=()=>{const store=req.result.createObjectStore(STORE,{keyPath:'id'});store.createIndex('itemId','itemId',{unique:false});};
  req.onsuccess=()=>{const db=req.result;db.onversionchange=()=>{db.close();opening=null;};resolve(db);};
  req.onerror=()=>{opening=null;reject(req.error||Error('Не удалось открыть хранилище'));};
  req.onblocked=()=>{opening=null;reject(Error('Закройте другую открытую копию приложения'));};
 });
 return opening;
}
async function readAll(itemId){
 const db=await open();
 return await new Promise((resolve,reject)=>{
  const tx=db.transaction(STORE,'readonly'),store=tx.objectStore(STORE);
  const req=itemId?store.index('itemId').getAll(itemId):store.getAll();
  req.onsuccess=()=>resolve(req.result.sort((a,b)=>a.createdAt-b.createdAt||a.id.localeCompare(b.id)));
  req.onerror=()=>reject(req.error||Error('Не удалось прочитать фотографии'));
 });
}
async function add(raw){
 const p=validatePhoto(raw),db=await open();
 return await new Promise((resolve,reject)=>{
  const tx=db.transaction(STORE,'readwrite'),store=tx.objectStore(STORE);let limit=false;
  const count=store.index('itemId').count(p.itemId);
  count.onsuccess=()=>{if(count.result>=MAX_PER_ITEM){limit=true;tx.abort();return;}store.add(p);};
  tx.oncomplete=()=>resolve(p);
  tx.onerror=tx.onabort=()=>reject(limit?Error('Максимум '+MAX_PER_ITEM+' фото на карточку'):tx.error||Error('Не удалось сохранить фото'));
 });
}
async function remove(id,itemId){
 const db=await open();
 return await new Promise((resolve,reject)=>{
  const tx=db.transaction(STORE,'readwrite'),store=tx.objectStore(STORE),req=store.get(id);let missing=false;
  req.onsuccess=()=>{if(!req.result||req.result.itemId!==itemId){missing=true;tx.abort();}else store.delete(id);};
  tx.oncomplete=()=>resolve();tx.onerror=tx.onabort=()=>reject(missing?Error('Фото не найдено'):tx.error||Error('Не удалось удалить фото'));
 });
}
async function replaceAll(rows,items){
 const photos=validateBackup(rows,items),db=await open();
 return await new Promise((resolve,reject)=>{
  const tx=db.transaction(STORE,'readwrite'),store=tx.objectStore(STORE);
  store.clear();for(const photo of photos)store.add(photo);
  tx.oncomplete=()=>resolve();tx.onerror=tx.onabort=()=>reject(tx.error||Error('Не удалось восстановить фотографии'));
 });
}
async function compress(file){
 if(!file||!file.type?.startsWith('image/')&&file.type!=='')throw Error('Выберите файл изображения');
 if(file.size>35_000_000)throw Error('Изображение слишком большое');
 let image,url;
 try{
  if(root.createImageBitmap)image=await root.createImageBitmap(file);
  else {url=URL.createObjectURL(file);image=await new Promise((res,rej)=>{const el=new Image();el.onload=()=>res(el);el.onerror=()=>rej(Error('Не удалось открыть фото'));el.src=url;});}
  const width=image.naturalWidth||image.width,height=image.naturalHeight||image.height;
  if(!width||!height)throw Error('Не удалось открыть фото');
  const canvas=document.createElement('canvas'),ctx=canvas.getContext('2d',{alpha:false});
  for(let max=1500;max>=500;max-=250){const scale=Math.min(1,max/Math.max(width,height));canvas.width=Math.max(1,Math.round(width*scale));canvas.height=Math.max(1,Math.round(height*scale));ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(image,0,0,canvas.width,canvas.height);
   for(const q of [.82,.7,.58,.46]){const data=canvas.toDataURL('image/jpeg',q);if(data.length<=MAX_IMAGE_CHARS&&data.startsWith('data:image/jpeg;base64,'))return data;}
  }
  throw Error('Не удалось уменьшить фото');
 }finally{image?.close?.();if(url)URL.revokeObjectURL(url);}
}
return {MAX_PER_ITEM,MAX_IMAGE_CHARS,MAX_BACKUP_BYTES,validatePhoto,validateBackup,list:readAll,add,remove,replaceAll,compress};
});
