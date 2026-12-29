const assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs'),path=require('node:path');
const src=path.join(__dirname,'../app/src/main/assets');
const code=fs.readFileSync(path.join(src,'core.js'),'utf8')+'\n'+fs.readFileSync(path.join(src,'app.js'),'utf8');
const Photo=require('../app/src/main/assets/photos.js'),photoStorage=new Map();
const photoMock={...Photo,list:async(id)=>[...photoStorage.values()].filter(p=>!id||p.itemId===id),add:async(raw)=>{const p=Photo.validatePhoto(raw);photoStorage.set(p.id,p);return p;},remove:async(id,itemId)=>{assert.equal(photoStorage.get(id).itemId,itemId);photoStorage.delete(id);},replaceAll:async(rows,items)=>{const valid=Photo.validateBackup(rows,items);photoStorage.clear();for(const p of valid)photoStorage.set(p.id,p);}};
const storage=new Map(),key='gbc.fund.local.v1',saved=()=>JSON.parse(storage.get(key));
function env(){
 const map={},handlers={},calls=[];
 function el(id){if(map[id])return map[id];let html='';return map[id]={id,get innerHTML(){return html},set innerHTML(x){html=x;for(const m of html.matchAll(/id="([^"]+)"/g))el(m[1]);},textContent:'',value:'',hidden:false,click(){},focus(){}};}
 for(const id of ['header','nav','main','toast','import-file','photo-file','photo-viewer'])el(id);el('photo-viewer').hidden=true;
 const document={querySelector:q=>map[q.slice(1)]||null,addEventListener:(k,fn)=>handlers[k]=fn,createElement:()=>({click(){}})};
 const ctx={document,localStorage:{getItem:k=>storage.get(k)||null,setItem:(k,v)=>storage.set(k,v),removeItem:k=>storage.delete(k)},FUND_PHOTOS:photoMock,Intl,Date,JSON,console,Math,crypto:require('node:crypto').webcrypto,confirm:()=>true,setTimeout:()=>1,clearTimeout(){},Blob,URL,window:null,scrollTo(){},FundBridge:{exportBackup:(...args)=>calls.push(['backup',...args]),importBackup:()=>calls.push(['import']),pickPhotos:(id)=>calls.push(['photo',id]),exit(){}}};
 ctx.window=ctx;ctx.globalThis=ctx;vm.createContext(ctx);vm.runInContext(code,ctx);
 const html=()=>map.main.innerHTML;
 function input(data,value){handlers.input({target:{dataset:data,value:String(value)}});}
 return {map,html,calls,click:(act,d={})=>handlers.click({target:{closest:()=>({dataset:{act,...d}})}}),set:(key,value)=>{assert.match(html(),new RegExp('data-key="'+key+'"'));input({key},value);},line:(row,index,key,value)=>{assert.ok(html().includes('data-key="'+key+'" data-row="'+row+'" data-index="'+index+'"'));input({row,index,key},value);},choose:(id,v)=>{assert.ok(map[id]);map[id].value=v;},date:(k,v)=>handlers.change({target:{dataset:{periodField:k},value:v}}),event:e=>ctx.FundNative.onEvent(JSON.stringify(e))};
}
(async()=>{
let a=env();assert.match(a.html(),/Фонд пока пуст/);assert.match(a.map.nav.innerHTML,/Касса/);
a.click('nav',{page:'cash'});a.click('new-op',{type:'contribution'});a.set('person','Тимур');a.set('amount','20000');a.click('save-op');assert.equal(saved().ops[0].amount,20000);
a.click('new-op',{type:'contribution'});a.set('person','Виктор');a.set('amount','10000');a.click('save-op');assert.equal(saved().ops.length,2);
a.click('nav',{page:'fund'});a.click('new-item');assert.doesNotMatch(a.html(),/Приобретение|Закупка|acquisitionCost|acquisitionDate/);a.set('name','Тест M57');a.set('salePrice',5500);a.set('status','В восстановлении');a.choose('work-select','Мойка');a.click('add-preset');
a.click('add-row',{kind:'works'});a.line('works',1,'name','Сборка');a.click('add-row',{kind:'parts'});
a.line('parts',0,'name','Втулки');a.line('parts',0,'quantity',2);a.line('parts',0,'cost',500);
a.click('add-row',{kind:'expenses'});a.line('expenses',0,'name','Расходники');a.line('expenses',0,'amount',250);
a.click('save-item');let x=saved().items[0];assert.equal(x.number,1);assert.ok(!('acquisitionCost' in x));assert.equal(x.salePrice,5500);assert.match(a.html(),/Ф-001/);
assert.match(a.html(),/Работы/);assert.match(a.html(),/1[\s\u00a0]250/);
assert.equal(saved().items[0].status,'В восстановлении');assert.match(a.html(),/Отметить готовым к продаже/);assert.doesNotMatch(a.html(),/data-act="sell-item"/);
a.click('toggle-work',{index:'0'});assert.equal(saved().items[0].status,'В восстановлении');
a.click('toggle-work',{index:'1'});assert.equal(saved().items[0].status,'В восстановлении');
a.click('set-status',{status:'Готов к продаже'});assert.equal(saved().items[0].status,'Готов к продаже');
a.click('toggle-work',{index:'1'});assert.equal(saved().items[0].status,'Готов к продаже');
a.click('sell-item');assert.match(a.html(),/data-key="amount" type="number" value="5500"/);a.set('amount','5000');a.set('destination','timur');a.click('save-sale');assert.equal(saved().items[0].status,'Продан');assert.equal(saved().items[0].sale.destination,'timur');
a.click('new-op',{type:'payout',item:x.id});a.set('person','Виктор');a.set('amount','1500');a.set('note','За мотор');a.click('save-op');assert.equal(saved().ops[2].itemId,x.id);assert.equal(saved().ops[2].person,'Виктор');assert.match(a.html(),/Выдано из кассы/);
a.click('nav',{page:'cash'});a.click('new-op',{type:'equipment'});a.set('amount','2000');a.set('note','Инструмент');a.click('save-op');
assert.match(a.html(),/25[\s\u00a0]250/);assert.match(a.html(),/Продажа напрямую Тимуру/);
a.click('nav',{page:'finance'});a.click('period',{period:'all'});assert.match(a.html(),/3[\s\u00a0]750/);assert.match(a.html(),/10[\s\u00a0]000/);assert.match(a.html(),/20[\s\u00a0]000/);
a.date('from','2099-01-01');a.date('to','2025-01-01');assert.match(a.html(),/Проверьте границы периода/);a.click('period',{period:'all'});
a.click('nav',{page:'fund'});a.click('new-item');a.set('kind','ГБЦ');a.set('name','Тест ГБЦ');a.set('salePrice',30000);a.set('status','Готов к продаже');a.click('save-item');assert.equal(saved().items[1].salePrice,30000);assert.equal(saved().items[1].status,'Готов к продаже');assert.match(a.html(),/data-act="sell-item"/);
a.click('edit-item');a.set('notes','Сохранить примечание');a.set('status','В восстановлении');a.click('save-item');assert.equal(saved().items[1].notes,'Сохранить примечание');assert.equal(saved().items[1].status,'В восстановлении');
a=env();assert.match(a.html(),/Ф-001/);assert.doesNotMatch(a.html(),/Ф-002/);
a.click('category',{category:'ГБЦ'});assert.match(a.html(),/Ф-002/);assert.doesNotMatch(a.html(),/Ф-001/);
a.click('nav',{page:'settings'});await a.click('backup');const exported=a.calls.find(c=>c[0]==='backup');assert.ok(exported);assert.equal(JSON.parse(exported[1]).app,'GBC_FUND');
storage.delete(key);a=env();assert.equal(saved().items.length,0);await a.event({type:'import',payload:exported[1]});assert.equal(saved().items.length,2);assert.equal(saved().ops.length,4);assert.equal(saved().counter,2);
await a.event({type:'import',payload:'{"schemaVersion":1,"orders":[]}'});assert.equal(saved().items.length,2);assert.match(a.map.toast.textContent,/Не удалось восстановить/);
console.log('PASS: all four pages, local persistence, item and order creation, real expenses, checklist status, direct sale, deposits, payout, equipment, financial period, backup/export and restore.');

// Three real tabs; parts have their own cards and sale.
a.click('category',{category:'Двигатель'});assert.match(a.html(),/Ф-001/);assert.doesNotMatch(a.html(),/Ф-002/);
a.click('open-item',{id:x.id});assert.doesNotMatch(a.html(),/Снятые запчасти/);a.click('back');
a.click('category',{category:'Запчасть'});a.click('new-item');assert.match(a.html(),/Наименование запчасти/);assert.doesNotMatch(a.html(),/donorId|Мотор-донор/);
a.set('name','Турбина');a.set('compatibility','M57');a.set('salePrice','6500');a.set('status','Готов к продаже');a.click('save-item');
let spare=saved().items[2];assert.equal(spare.kind,'Запчасть');assert.ok(!('donorId' in spare));assert.equal(spare.number,3);assert.ok(!('acquisitionCost' in spare));assert.equal(spare.salePrice,6500);
assert.doesNotMatch(a.html(),/Мотор-донор|Ф-001/);assert.match(a.html(),/data-act="sell-item"/);
a.click('sell-item');a.set('amount','6000');a.set('destination','cash');a.click('save-sale');
assert.equal(saved().items[2].sale.amount,6000);assert.equal(saved().items[2].status,'Продан');
a.click('back');assert.match(a.html(),/Турбина/);assert.doesNotMatch(a.html(),/Тест ГБЦ/);
a.click('fund-filter',{filter:'sold'});assert.match(a.html(),/Турбина/);
a.click('category',{category:'Двигатель'});a.click('open-item',{id:x.id});assert.doesNotMatch(a.html(),/Турбина/);
a.click('nav',{page:'finance'});a.click('period',{period:'all'});assert.match(a.html(),/Продажи по разделам/);assert.match(a.html(),/Запчасти · 1 шт\./);
a.click('nav',{page:'settings'});await a.click('backup');const exported2=a.calls.filter(c=>c[0]==='backup').at(-1);assert.equal(JSON.parse(exported2[1]).schemaVersion,4);
storage.delete(key);a=env();await a.event({type:'import',payload:exported2[1]});assert.equal(saved().items[2].id,spare.id);assert.equal(saved().items[2].sale.amount,6000);assert.equal(saved().items[2].salePrice,6500);
a.click('category',{category:'Запчасть'});assert.match(a.html(),/Турбина/);
console.log('PASS: independent parts, cash sale, section reports, backup and restoration.');

// Photograph attachment is separate from monetary records and scoped to each item.
const jpeg='data:image/jpeg;base64,/9j/2Q==';
for(const id of [x.id,saved().items[1].id,spare.id]){
 a.click('open-item',{id});await new Promise(setImmediate);
 assert.match(a.html(),/Фотографии/);a.click('add-photos');assert.deepEqual(a.calls.at(-1),['photo',id]);
 await a.event({type:'photo',payload:JSON.stringify({itemId:id,src:jpeg})});
 assert.match(a.map['photo-gallery'].innerHTML,/Фото 1/);
 const photo=[...photoStorage.values()].find(p=>p.itemId===id);
 a.click('view-photo',{id:photo.id});assert.equal(a.map['photo-viewer'].hidden,false);a.click('close-photo');assert.equal(a.map['photo-viewer'].hidden,true);
}
assert.equal(photoStorage.size,3);
a.click('open-item',{id:x.id});await new Promise(setImmediate);const second=[...photoStorage.values()].find(p=>p.itemId===spare.id);assert.doesNotMatch(a.map['photo-gallery'].innerHTML,new RegExp(second.id));
a.click('nav',{page:'settings'});await a.click('backup');const full=a.calls.filter(c=>c[0]==='backup').at(-1);assert.equal(JSON.parse(full[1]).photos.length,3);
const goodBefore=saved();a.event({type:'import-start',payload:''});a.event({type:'import-chunk',payload:full[1].slice(0,200)});a.event({type:'import-chunk',payload:full[1].slice(200)});photoStorage.clear();await a.event({type:'import-end',payload:''});assert.equal(photoStorage.size,3);assert.deepEqual(saved(),goodBefore);
a.click('open-item',{id:spare.id});await new Promise(setImmediate);const remove=[...photoStorage.values()].find(p=>p.itemId===spare.id);await a.click('delete-photo',{id:remove.id});assert.equal(photoStorage.size,2);
assert.match(a.map['photo-gallery'].innerHTML,/Фотографий пока нет/);
assert.throws(()=>Photo.validateBackup([{...remove,itemId:'unknown'}],saved().items),/привязка/);
assert.throws(()=>Photo.validatePhoto({...remove,src:'data:image/svg+xml;base64,abc'}),/Некорректная/);
console.log('PASS: photo attachments in all three categories, enlarged view, deletion, backup, chunked restore, isolation.');
const native=fs.readFileSync(path.join(__dirname,'../app/src/main/java/ru/gbcceh/fund/MainActivity.java'),'utf8'),css=fs.readFileSync(path.join(src,'app.css'),'utf8');
assert.match(native,/root\.setOnApplyWindowInsetsListener/);assert.match(native,/view\.setPadding\(bars\.left,bars\.top,bars\.right,Math\.max/);assert.match(native,/root\.addView\(web/);
assert.match(css,/--nav-bottom:max\(12px,env\(safe-area-inset-bottom,0px\)\)/);
assert.match(css,/nav button\.active\{background:#111111;color:#ffffff\}/);
assert.match(css,/\.work-toggle\.todo span\{display:block;background:#dc2626;border:0;width:15px;height:15px;border-radius:0/);assert.match(css,/\.work-toggle\.done span\{color:#15803d/);
console.log('PASS: native root inset handling, CSS bottom clearance, monochrome active navigation.');
// Finance article is visible immediately, with no silent payment from a completed job.
a.click('nav',{page:'finance'});a.click('period',{period:'all'});assert.match(a.html(),/Работа · накопительный счёт/);
const core=require('../app/src/main/assets/core.js'),cashBefore=core.report(saved()).balance;
a.click('nav',{page:'fund'});a.click('category',{category:'ГБЦ'});a.click('new-item');a.set('name','ГБЦ — проверка работы');
a.click('add-row',{kind:'works'});a.line('works',0,'name','Притирка');a.line('works',0,'quantity',8);a.line('works',0,'rate',250);
assert.match(a.html(),/work-toggle editor-toggle todo/);a.click('toggle-draft-work',{index:'0'});assert.match(a.html(),/work-toggle editor-toggle done/);assert.match(a.html(),/Дата выполнения/);
a.click('add-row',{kind:'parts'});assert.doesNotMatch(a.html(),/data-key="date" data-row="parts"/);
a.line('parts',0,'name','Материал');a.line('parts',0,'quantity',1);a.line('parts',0,'cost',100);a.click('save-item');
const last=saved().items.at(-1);
assert.equal(core.report(saved()).balance,cashBefore-100);assert.equal(core.report(saved()).labor.balance,2000);
assert.equal(last.works[0].done,true);assert.ok(last.works[0].doneDate);assert.ok(last.parts[0].date);
assert.match(a.html(),/Выполнена/);assert.match(a.html(),/Выполнено на сумму/);
assert.match(a.html(),/1 \/ 1 выполнено/);assert.match(a.html(),/role="progressbar"/);assert.match(a.html(),/data-act="quick-add-line" data-kind="works"/);a.click('quick-add-line',{kind:'works'});assert.match(a.html(),/edit-row-works-1/);a.click('back');assert.match(a.html(),/1 \/ 1 выполнено/);a.click('quick-add-line',{kind:'parts'});assert.match(a.html(),/edit-row-parts-1/);a.click('back');
a.click('toggle-work',{index:'0'});assert.match(a.html(),/work-toggle todo/);assert.equal(core.report(saved()).labor.balance,0);
a.click('toggle-work',{index:'0'});assert.match(a.html(),/work-toggle done/);assert.equal(core.report(saved()).labor.balance,2000);
a.click('nav',{page:'finance'});a.click('period',{period:'all'});a.click('new-op',{type:'laborWithdrawal'});a.set('amount','500');a.set('note','Списание за работу');a.click('save-op');
assert.match(a.html(),/Работа · накопительный счёт/);assert.equal(core.report(saved()).labor.balance,1500);
assert.equal(core.report(saved()).balance,cashBefore-600);
const payId=saved().ops.at(-1).id;a.click('edit-op',{id:payId});a.click('void-op');assert.equal(core.report(saved()).labor.balance,2000);
assert.equal(core.report(saved()).balance,cashBefore-100);
a.click('nav',{page:'settings'});await a.click('backup');const laborBackup=a.calls.filter(c=>c[0]==='backup').at(-1);storage.delete(key);a=env();await a.event({type:'import',payload:laborBackup[1]});
assert.equal(core.report(saved()).labor.balance,2000);assert.equal(core.report(saved()).balance,cashBefore-100);assert.equal(saved().items.at(-1).works[0].rate,250);
console.log('PASS: completed work status, price and date, no spare part payment date input, labor account, manual withdrawal, cancellation and backup.');

})().catch(err=>{console.error(err);process.exitCode=1;});
