(function(root,factory){if(typeof module==='object'&&module.exports)module.exports=factory();else root.FUND=factory();})(typeof globalThis!=='undefined'?globalThis:this,function(){
'use strict';
const SCHEMA=4, APP='GBC_FUND', TYPES=['ГБЦ','Двигатель','Запчасть'], PEOPLE=['Тимур','Виктор'], STATUS=['В восстановлении','Готов к продаже','Продан'];
const [WORKING,READY,SOLD]=STATUS;
const DEFAULT_WORKS=['Разборка','Мойка','Опрессовка','Дефектовка','Шлифовка','Замена направляющих','Обработка седел','Притирка клапанов','Сборка','Контроль'];
const clone=v=>JSON.parse(JSON.stringify(v));
const today=(d=new Date())=>{const x=new Date(d);return new Date(x.getTime()-x.getTimezoneOffset()*60000).toISOString().slice(0,10)};
const uid=()=>globalThis.crypto?.randomUUID?.()||'id-'+Date.now().toString(36)+'-'+Math.random().toString(36).slice(2);
const blankDB=()=>({app:APP,schemaVersion:SCHEMA,counter:0,items:[],ops:[]});
function text(v,label='Поле',max=200,required=true){
 const s=String(v??'').trim();if(required&&!s)throw Error(label+': заполните поле');if(s.length>max)throw Error(label+': не более '+max+' символов');return s;
}
function money(v,label='Сумма',optional=false,positive=false){
 if(v===''||v===null||v===undefined){if(optional)return null;throw Error(label+': укажите сумму');}
 const n=Number(v);if(!Number.isSafeInteger(n)||n<0||n>1000000000||positive&&n===0)throw Error(label+': '+(positive?'положительное':'неотрицательное')+' целое число рублей');return n;
}
function qty(v){const n=Number(v);if(!Number.isSafeInteger(n)||n<1||n>10000)throw Error('Количество: от 1 до 10 000 шт.');return n;}
function validDate(v){if(typeof v!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(v))return false;const ms=Date.parse(v+'T00:00:00Z');return Number.isFinite(ms)&&new Date(ms).toISOString().slice(0,10)===v;}
function date(v,label='Дата'){if(!validDate(v)||v>today())throw Error(label+': укажите дату не позже сегодня');return v;}
function id(v){if(typeof v!=='string'||!/^[A-Za-z0-9_-]{1,100}$/.test(v))throw Error('Некорректный идентификатор');return v;}
function checkList(rows,fn,label,limit=500){if(!Array.isArray(rows)||rows.length>limit)throw Error(label+': не более '+limit+' записей');const out=rows.map(fn);if(new Set(out.map(x=>x.id)).size!==out.length)throw Error('Повторяющиеся записи');return out;}
const blankItem=(kind='Двигатель')=>({id:uid(),number:null,kind,name:'',serial:'',compatibility:'',receivedDate:today(),salePrice:null,notes:'',status:kind==='Запчасть'?READY:WORKING,works:[],parts:[],expenses:[],sale:null});
const blankWork=(name='')=>({id:uid(),name,quantity:1,rate:null,done:false,doneDate:null});
const blankPart=()=>({id:uid(),name:'',quantity:1,cost:'',date:today()});
const blankExpense=()=>({id:uid(),name:'',amount:'',date:today()});
const workProgress=x=>({total:x.works.length,done:x.works.filter(w=>w.done===true).length});
function migrateLegacyItem(x){
 if(!x||!TYPES.includes(x.kind))throw Error('Выберите тип детали');
 // The initial stock value was never a required field. A recorded old payment
 // is preserved as an ordinary historical expense, never charged twice.
 const v=clone(x),oldCost=money(v.acquisitionCost,'Ранее учтённая сумма',true);
 if(oldCost>0){
   if(!Array.isArray(v.expenses))throw Error('Неверные расходы');
   const used=new Set([...v.expenses,...(Array.isArray(v.parts)?v.parts:[])].map(e=>e.id));
   let n=0,key;
   do{key='legacy-'+id(v.id).slice(0,75)+'-'+n++;}while(used.has(key));
   v.expenses.push({id:key,name:'Ранее учтённый расход на позицию',amount:oldCost,date:date(v.acquisitionDate,'Дата ранее учтённого расхода')});
 }
 delete v.acquisitionCost;delete v.acquisitionDate;
 if(v.status==='На складе')v.status=v.kind==='Запчасть'&&Array.isArray(v.works)&&!v.works.length?READY:WORKING;
 v.salePrice=v.salePrice??v.sale?.amount??null;
 return v;
}
function validateWork(w,receivedDate){
 const rate=money(w.rate,'Цена работы за единицу',true);
 const done=w.done===true,doneDate=done&&w.doneDate?date(w.doneDate,'Дата выполнения работы'):null;
 if(doneDate&&doneDate<receivedDate)throw Error('Дата выполнения работы раньше поступления позиции');
 if(done&&rate>0&&!doneDate)throw Error('Укажите дату выполнения оплачиваемой работы');
 return {id:id(w.id),name:text(w.name,'Работа'),quantity:qty(w.quantity),rate,done,doneDate};
}
function workCost(x){
 const planned=x.works.reduce((sum,w)=>sum+w.quantity*(w.rate??0),0);
 const earned=x.works.reduce((sum,w)=>sum+(w.done&&w.doneDate?w.quantity*(w.rate??0):0),0);
 return {planned,earned};
}
function validateItem(x){
 if(!x||!TYPES.includes(x.kind))throw Error('Выберите тип детали');
 if(!STATUS.includes(x.status))throw Error('Некорректный статус фонда');
 const receivedDate=date(x.receivedDate,'Дата поступления'),salePrice=money(x.salePrice,'Продажная цена',true,true);
 const v={id:id(x.id),number:x.number??null,kind:x.kind,name:text(x.name,'Модель / название'),serial:text(x.serial,'Маркировка',100,false),compatibility:x.kind==='Запчасть'?text(x.compatibility,'Применимость',200,false):'',receivedDate,salePrice,notes:text(x.notes,'Примечание',3000,false),status:x.status,
 works:checkList(x.works,w=>validateWork(w,receivedDate),'Работы'),
 parts:checkList(x.parts,p=>({id:id(p.id),name:text(p.name,'Запчасть / материал'),quantity:qty(p.quantity),cost:money(p.cost,'Фактические затраты на единицу'),date:date(p.date,'Дата оплаты запчасти')}),'Запчасти'),
 expenses:checkList(x.expenses,e=>({id:id(e.id),name:text(e.name,'Расход'),amount:money(e.amount,'Расход',false,true),date:date(e.date,'Дата расхода')}),'Расходы',501),sale:null};
 if(v.number!==null&&(!Number.isSafeInteger(v.number)||v.number<1))throw Error('Неверный номер фонда');
 if(x.sale!==null&&x.sale!==undefined){
   if(!['cash','timur'].includes(x.sale.destination))throw Error('Выберите получателя продажи');
   const sd=date(x.sale.date,'Дата продажи');if(sd<v.receivedDate)throw Error('Дата продажи раньше поступления');
   v.sale={date:sd,amount:money(x.sale.amount,'Сумма продажи',false,true),destination:x.sale.destination};
   v.status=SOLD;
 }else if(v.status===SOLD)throw Error('Для статуса «Продан» оформите продажу');
 return v;
}
const canSell=x=>!!x&&!x.sale&&x.status===READY;
function setStatus(x,status){if(!x||x.sale)throw Error('Позиция уже продана');if(![WORKING,READY].includes(status))throw Error('Выберите статус');return validateItem({...x,status});}
function toggleWork(x,i){
 if(x.sale)throw Error('Позиция продана');const v=clone(x);if(!v.works[i])throw Error('Работа не найдена');v.works[i].done=!v.works[i].done;v.works[i].doneDate=v.works[i].done?today():null;return validateItem(v);
}
function recordSale(x,sale){
 if(!x.sale&&!canSell(x))throw Error('Установите статус «Готов к продаже»');
 return validateItem({...x,sale:{...sale},status:SOLD});
}
function cancelSale(x){if(!x.sale)throw Error('Продажа не найдена');return validateItem({...x,sale:null,status:READY});}
function cost(x){const parts=x.parts.reduce((s,p)=>s+p.quantity*p.cost,0),expenses=x.expenses.reduce((s,e)=>s+e.amount,0);const labor=workCost(x).earned;return {parts,expenses,total:parts+expenses,labor,fullTotal:parts+expenses+labor};}
function blankOp(type,itemId=''){return {id:uid(),type,date:today(),person:PEOPLE[0],itemId,amount:'',note:'',voided:false};}
function validateOp(x,items){
 if(!['contribution','payout','equipment','laborWithdrawal'].includes(x.type))throw Error('Неизвестный вид операции');
 const person=['contribution','payout'].includes(x.type)?x.person:null;
 if(['contribution','payout'].includes(x.type)&&!PEOPLE.includes(person))throw Error('Выберите Виктора или Тимура');
 const itemId=x.type==='payout'?id(x.itemId):null;
 if(itemId&&!items.some(i=>i.id===itemId))throw Error('Выберите позицию фонда');
 return {id:id(x.id),type:x.type,date:date(x.date),person,itemId,amount:money(x.amount,'Сумма',false,true),note:text(x.note,x.type==='equipment'?'Оборудование':'Назначение',300,x.type==='equipment'),voided:x.voided===true};
}
function saveItem(db,raw){
 const v=validateItem(raw),next=clone(db),i=next.items.findIndex(x=>x.id===v.id);
 if(i>=0){v.number=next.items[i].number;next.items[i]=v;}else{v.number=++next.counter;next.items.push(v);}
 return next;
}
function saveOp(db,raw){
 const v=validateOp(raw,db.items),next=clone(db),i=next.ops.findIndex(x=>x.id===v.id);
 if(i>=0)next.ops[i]=v;else next.ops.push(v);
 if(v.type==='laborWithdrawal'&&!v.voided){
   const account=laborReport(next);
   if(account.balance<0||laborReport(next,'',v.date).closing<0)throw Error('Списание больше остатка по счёту «Работа»');
 }
 return next;
}
function validateDB(raw){
 if(!raw||raw.app!==APP||![1,2,3,SCHEMA].includes(raw.schemaVersion))throw Error('Это не резервная копия приложения ФОНД');
 if(!Array.isArray(raw.items)||!Array.isArray(raw.ops)||raw.items.length>20000||raw.ops.length>50000)throw Error('Неверный формат базы');
 if(raw.schemaVersion===1&&raw.items.some(x=>!x||!['Двигатель','ГБЦ'].includes(x.kind)))throw Error('Неверные категории в старой резервной копии');
 const items=raw.items.map(x=>validateItem(raw.schemaVersion<3?migrateLegacyItem(x):x)),ops=raw.ops.map(x=>validateOp(x,items));
 if(items.some(x=>x.number===null)||new Set(items.map(x=>x.id)).size!==items.length||new Set(items.map(x=>x.number)).size!==items.length||new Set(ops.map(x=>x.id)).size!==ops.length)throw Error('Дублирующиеся идентификаторы или номера');
 const counter=Math.max(0,...items.map(x=>x.number));
 return {app:APP,schemaVersion:SCHEMA,counter:Math.max(counter,Number.isSafeInteger(raw.counter)&&raw.counter>=0?raw.counter:0),items,ops};
}
function itemNo(x){return 'Ф-'+String(x.number??'').padStart(3,'0');}
function ledger(db){
 const entries=[];
 const add=(id,date,type,label,amount,delta,itemId=null,person=null,origin=null,voided=false)=>entries.push({id,date,type,label,amount,delta,itemId,person,origin,voided});
 for(const x of db.items){
   for(const p of x.parts){const amount=p.quantity*p.cost;if(amount>0)add(p.id,p.date,'part',p.name,amount,-amount,x.id);}
   for(const e of x.expenses)add(e.id,e.date,'expense',e.name,e.amount,-e.amount,x.id);
   if(x.sale){const direct=x.sale.destination==='timur';add(x.id+':sale',x.sale.date,direct?'directSale':'sale',direct?'Продажа напрямую Тимуру':'Продажа в кассу',x.sale.amount,direct?0:x.sale.amount,x.id,direct?'Тимур':null);}
 }
 for(const o of db.ops){
   const label=o.type==='contribution'?'Взнос · '+o.person:o.type==='payout'?'Выдано · '+o.person:o.type==='laborWithdrawal'?'Выплата по счёту «Работа»':'Оборудование · '+o.note;
   add(o.id,o.date,o.type,label,o.amount,o.voided?0:o.type==='contribution'?o.amount:-o.amount,o.itemId,o.person,o.id,o.voided);
 }
 return entries.sort((a,b)=>b.date.localeCompare(a.date)||a.id.localeCompare(b.id));
}
function inPeriod(d,from='',to=''){return validDate(d)&&(!from||d>=from)&&(!to||d<=to);}
function laborLedger(db){
 const entries=[];
 for(const x of db.items)for(const w of x.works){
   const amount=w.quantity*(w.rate??0);
   if(w.done&&w.doneDate&&amount>0)entries.push({id:x.id+':work:'+w.id,date:w.doneDate,type:'laborAccrual',label:'Работа · '+w.name,amount,delta:amount,itemId:x.id,origin:null,voided:false});
 }
 for(const o of db.ops)if(o.type==='laborWithdrawal')entries.push({id:o.id,date:o.date,type:o.type,label:'Списание по счёту «Работа»',amount:o.amount,delta:o.voided?0:-o.amount,itemId:null,origin:o.id,voided:o.voided});
 return entries.sort((a,b)=>b.date.localeCompare(a.date)||a.id.localeCompare(b.id));
}
function laborReport(db,from='',to=''){
 const all=laborLedger(db),entries=all.filter(e=>inPeriod(e.date,from,to));
 const opening=from?all.filter(e=>e.date<from).reduce((sum,e)=>sum+e.delta,0):0;
 const accrued=entries.reduce((sum,e)=>sum+Math.max(0,e.delta),0),withdrawn=entries.reduce((sum,e)=>sum+Math.max(0,-e.delta),0);
 return {entries,opening,accrued,withdrawn,closing:opening+accrued-withdrawn,balance:all.reduce((sum,e)=>sum+e.delta,0)};
}
function periodRange(p,t=today()){
 const d=new Date(t+'T12:00:00');if(p==='all')return {from:'',to:''};
 if(p==='today')return {from:t,to:t};
 if(p==='week')d.setDate(d.getDate()-((d.getDay()+6)%7));
 else if(p==='month')d.setDate(1);
 else if(p==='year')d.setMonth(0,1);
 return {from:today(d),to:t};
}
function report(db,from='',to=''){
 if(from&&!validDate(from)||to&&!validDate(to)||from&&to&&from>to)throw Error('Проверьте даты периода');
 const all=ledger(db),entries=all.filter(e=>inPeriod(e.date,from,to)),active=entries.filter(e=>!e.voided);
 const opening=from?all.filter(e=>e.date<from).reduce((s,e)=>s+e.delta,0):0;
 const inflow=active.reduce((s,e)=>s+Math.max(0,e.delta),0),outflow=active.reduce((s,e)=>s+Math.max(0,-e.delta),0);
 const total=(type,person=null)=>active.filter(e=>e.type===type&&(!person||e.person===person)).reduce((s,e)=>s+e.amount,0);
 const sales=db.items.filter(x=>x.sale&&inPeriod(x.sale.date,from,to)),revenue=sales.reduce((s,x)=>s+x.sale.amount,0),soldCost=sales.reduce((s,x)=>s+cost(x).total,0);
 const unsold=db.items.filter(x=>!x.sale),soldLabor=sales.reduce((sum,x)=>sum+workCost(x).earned,0),unsoldLabor=unsold.reduce((sum,x)=>sum+workCost(x).earned,0);
 const byKind=Object.fromEntries(TYPES.map(kind=>{const sold=sales.filter(x=>x.kind===kind),stock=unsold.filter(x=>x.kind===kind);return [kind,{salesCount:sold.length,revenue:sold.reduce((s,x)=>s+x.sale.amount,0),soldCost:sold.reduce((s,x)=>s+cost(x).total,0),unsoldCount:stock.length,unsoldCost:stock.reduce((s,x)=>s+cost(x).total,0)}];}));
 return {byKind,entries,labor:laborReport(db,from,to),soldLabor,unsoldLabor,resultAfterLabor:revenue-soldCost-soldLabor,opening,inflow,outflow,closing:opening+inflow-outflow,balance:all.reduce((s,e)=>s+e.delta,0),cashSales:total('sale'),directSales:total('directSale'),contribution:Object.fromEntries(PEOPLE.map(p=>[p,total('contribution',p)])),payout:Object.fromEntries(PEOPLE.map(p=>[p,total('payout',p)])),equipment:total('equipment'),unitOutflow:total('part')+total('expense'),salesCount:sales.length,revenue,soldCost,saleResult:revenue-soldCost,unsoldCount:unsold.length,unsoldCost:unsold.reduce((s,x)=>s+cost(x).total,0)};
}
return {APP,SCHEMA,TYPES,PEOPLE,STATUS,WORKING,READY,SOLD,DEFAULT_WORKS,clone,today,uid,blankDB,blankItem,blankWork,blankPart,blankExpense,validateItem,workProgress,workCost,canSell,setStatus,toggleWork,recordSale,cancelSale,cost,blankOp,validateOp,saveItem,saveOp,validateDB,itemNo,ledger,laborLedger,laborReport,inPeriod,periodRange,report};
});
