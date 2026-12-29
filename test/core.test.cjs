const assert=require('node:assert/strict');
const C=require('../app/src/main/assets/core.js');
const d1='2025-01-01',d2='2025-01-02',d3='2025-01-03',d4='2025-01-04',d5='2025-01-05';
let db=C.blankDB(),x={...C.blankItem(),name:'Тестовый двигатель',receivedDate:d1,salePrice:10000,works:[{...C.blankWork('Мойка')},{...C.blankWork('Сборка')}],parts:[{...C.blankPart(),name:'Втулки',quantity:2,cost:500,date:d2}],expenses:[{...C.blankExpense(),name:'Мойка расходники',amount:200,date:d2}]};
db=C.saveItem(db,x);x=db.items[0];assert.equal(C.itemNo(x),'Ф-001');assert.equal(x.status,C.WORKING);assert.equal(x.salePrice,10000);assert.ok(!('acquisitionCost' in x));assert.equal(C.cost(x).total,1200);assert.equal(C.report(db).balance,-1200);
x=C.toggleWork(x,0);assert.equal(x.status,C.WORKING);x=C.toggleWork(x,1);assert.equal(x.status,C.WORKING);x=C.toggleWork(x,1);assert.equal(x.status,C.WORKING);
assert.throws(()=>C.recordSale(x,{date:d3,amount:9000,destination:'cash'}));x=C.setStatus(x,C.READY);assert.equal(x.status,C.READY);assert.equal(x.works[1].done,false);
db=C.saveItem(db,x);assert.equal(C.report(db).balance,-1200);
const tm=C.blankOp('contribution'),vk=C.blankOp('contribution');
db=C.saveOp(db,{...tm,person:'Тимур',amount:20000,date:d1});
db=C.saveOp(db,{...vk,person:'Виктор',amount:10000,date:d1});
db=C.saveItem(db,C.recordSale(x,{date:d3,amount:9000,destination:'cash'}));
let r=C.report(db);assert.equal(r.balance,37800);assert.equal(r.revenue,9000);assert.equal(r.saleResult,7800);assert.equal(r.contribution.Тимур,20000);assert.equal(r.contribution.Виктор,10000);
assert.equal(r.cashSales,9000);assert.equal(r.directSales,0);assert.equal(r.salesCount,1);assert.equal(r.unsoldCount,0);assert.equal(db.items[0].salePrice,10000);
const direct={...C.blankItem(),name:'Тестовая ГБЦ',kind:'ГБЦ',receivedDate:d1,salePrice:8000,status:C.READY,expenses:[{...C.blankExpense(),name:'Расход на восстановление',amount:3000,date:d1}]};
db=C.saveItem(db,direct);const y=db.items[1];assert.equal(C.itemNo(y),'Ф-002');assert.equal(y.status,C.READY);
db=C.saveItem(db,C.recordSale(y,{date:d4,amount:8000,destination:'timur'}));r=C.report(db);
assert.equal(r.balance,34800);assert.equal(r.revenue,17000);assert.equal(r.soldCost,4200);assert.equal(r.saleResult,12800);assert.equal(r.directSales,8000);assert.equal(r.inflow,39000);assert.equal(r.unitOutflow,4200);
const pay={...C.blankOp('payout',x.id),person:'Виктор',date:d4,amount:4000,note:'Выдача по мотору'};
const equip={...C.blankOp('equipment'),date:d5,amount:5000,note:'Станок'};
db=C.saveOp(db,pay);db=C.saveOp(db,equip);r=C.report(db);
assert.equal(r.balance,25800);assert.equal(r.payout.Виктор,4000);assert.equal(r.equipment,5000);assert.equal(r.saleResult,12800);assert.equal(r.salesCount,2);
// Date-filtered report includes independent opening/closing balances and only sales in period.
r=C.report(db,d3,d4);assert.equal(r.opening,25800);assert.equal(r.inflow,9000);assert.equal(r.outflow,4000);assert.equal(r.closing,30800);assert.equal(r.directSales,8000);assert.equal(r.revenue,17000);assert.equal(r.contribution.Виктор,0);
db=C.saveOp(db,{...pay,voided:true});assert.equal(C.report(db).balance,29800);assert.equal(C.report(db).payout.Виктор,0);assert.ok(C.ledger(db).find(e=>e.id===pay.id).voided);
db=C.saveItem(db,C.cancelSale(db.items[0]));assert.equal(C.report(db).revenue,8000);assert.equal(C.report(db).balance,20800);assert.equal(db.items[0].status,C.READY);
const copy=C.validateDB(JSON.parse(JSON.stringify(db)));assert.deepEqual(copy,db);assert.throws(()=>C.validateDB({schemaVersion:1,orders:[]}));
assert.throws(()=>C.saveOp(db,{...C.blankOp('payout'),amount:10,date:d1}));
assert.throws(()=>C.saveOp(db,{...C.blankOp('equipment'),amount:-1,note:'Ошибка',date:d1}));
assert.throws(()=>C.saveItem(db,{...C.blankItem(),name:'Ошибка',parts:[{...C.blankPart(),name:'Запчасть',cost:''}]}));
assert.equal(C.cost(C.validateItem({...C.blankItem(),name:'Деталь со склада',salePrice:5000})).total,0);
assert.throws(()=>C.validateItem({...C.blankItem(),name:'Ошибка',salePrice:-1}));
assert.throws(()=>C.report(db,d4,d1));
console.log('PASS: independent database; fund numbering, planned price, manual status, work checklist, real cost, received and direct sale, cash contributions, payouts, equipment, custom period, operation cancellation, invalid backup.');

// New stock categories; migration preserves legacy transactions and numbering.
const legacy=JSON.parse(JSON.stringify(db));legacy.schemaVersion=1;
for(const i of legacy.items){delete i.compatibility;}
const migrated=C.validateDB(legacy);assert.equal(migrated.schemaVersion,4);
assert.deepEqual(migrated.items,db.items);assert.deepEqual(migrated.ops,db.ops);
assert.equal(C.report(migrated).balance,C.report(db).balance);
let stock=C.blankDB(),engine={...C.blankItem('Двигатель'),name:'ДВС',receivedDate:d1,salePrice:10000};
stock=C.saveItem(stock,engine);
let part={...C.blankItem('Запчасть'),name:'Турбина',compatibility:'M57',receivedDate:d2,salePrice:6500};
assert.equal(C.saveItem(C.blankDB(),part).items.length,1); // No engine needed.
stock=C.saveItem(stock,part);part=stock.items[1];assert.equal(part.status,C.READY);assert.ok(C.canSell(part));
assert.equal(C.report(stock).balance,0);assert.equal(C.cost(part).total,0);
part=C.recordSale(part,{date:d3,amount:6000,destination:'cash'});stock=C.saveItem(stock,part);
assert.equal(C.report(stock).balance,6000);assert.equal(C.report(stock).revenue,6000);
assert.deepEqual(C.report(stock).byKind.Запчасть,{salesCount:1,revenue:6000,soldCost:0,unsoldCount:0,unsoldCost:0});
assert.equal(C.report(stock).byKind.Двигатель.unsoldCost,0);
stock=C.saveItem(stock,C.cancelSale(stock.items[1]));assert.equal(stock.items[1].status,C.READY);assert.ok(C.canSell(stock.items[1]));
let second={...C.blankItem('Запчасть'),name:'ТНВД',receivedDate:d2,status:C.WORKING,works:[C.blankWork('Проверка')],expenses:[{...C.blankExpense(),name:'Тестирование',amount:500,date:d2}]};
stock=C.saveItem(stock,second);second=stock.items[2];assert.ok(!C.canSell(second));assert.throws(()=>C.recordSale(second,{date:d3,amount:4000,destination:'cash'}));
second=C.toggleWork(second,0);assert.ok(!C.canSell(second));second=C.setStatus(second,C.READY);assert.ok(C.canSell(second));stock=C.saveItem(stock,C.recordSale(second,{date:d3,amount:4000,destination:'timur'}));
assert.equal(C.report(stock).balance,-500);assert.equal(C.report(stock).directSales,4000);assert.equal(C.report(stock).byKind.Запчасть.soldCost,500);
assert.deepEqual(C.validateDB(JSON.parse(JSON.stringify(stock))),stock);
const previousDraft=C.clone(stock);previousDraft.items[1].donorId='old-link';
assert.deepEqual(C.validateDB(previousDraft),stock);
console.log('PASS: independent spare parts, prior draft migration, zero initial cost, direct sale, optional work, cancellation.');

// Real v1.2 backup: historical paid amount remains a single expense after migration.
const old={...C.blankDB(),schemaVersion:2,counter:3,items:[
 {...C.blankItem('Двигатель'),number:1,name:'Старый ДВС',status:'На складе',acquisitionCost:4500,acquisitionDate:d1},
 {...C.blankItem('Запчасть'),number:2,name:'Старая турбина',status:'На складе',acquisitionCost:null,acquisitionDate:null},
 {...C.blankItem('ГБЦ'),number:3,name:'Старая проданная ГБЦ',status:'Продан',acquisitionCost:2000,acquisitionDate:d2,receivedDate:d1,sale:{date:d3,amount:9000,destination:'cash'}}
]};
const upgraded=C.validateDB(old);
assert.equal(upgraded.schemaVersion,4);
assert.equal(upgraded.items[0].status,C.WORKING);
assert.equal(upgraded.items[1].status,C.READY);
assert.equal(upgraded.items[2].status,C.SOLD);
assert.equal(upgraded.items[2].salePrice,9000);
assert.ok(upgraded.items.every(i=>!('acquisitionCost' in i)&&!('acquisitionDate' in i)));
assert.equal(upgraded.items[0].expenses.length,1);
assert.equal(C.report(upgraded).balance,2500);
assert.deepEqual(C.validateDB(upgraded),upgraded);
for(const kind of C.TYPES){
 const v=C.validateItem({...C.blankItem(kind),name:'Тест '+kind,receivedDate:d1,salePrice:15000,status:C.WORKING});
 const ready=C.setStatus(v,C.READY);
 assert.ok(C.canSell(ready));assert.equal(C.cost(ready).total,0);
 const sold=C.recordSale(ready,{date:d3,amount:14000,destination:'cash'});
 assert.equal(sold.status,C.SOLD);assert.equal(sold.salePrice,15000);assert.equal(sold.sale.amount,14000);
 assert.throws(()=>C.setStatus(sold,C.WORKING));
 assert.equal(C.cancelSale(sold).status,C.READY);
}
console.log('PASS: v1.2 historical expense migration, manual status in all sections, and independent asking versus actual sale price.');

// Labor accrual is independent from cash until a deliberate payout.
let laborDB=C.blankDB(),laborItem={...C.blankItem('ГБЦ'),name:'ГБЦ — расчёт работы',receivedDate:d1,status:C.WORKING,salePrice:15000,
 works:[{...C.blankWork('Притирка'),quantity:8,rate:250,done:true,doneDate:d2},{...C.blankWork('Шлифовка'),rate:2000}],
 parts:[{...C.blankPart(),name:'Расходник',cost:500,date:d1}]};
laborDB=C.saveOp(laborDB,{...C.blankOp('contribution'),amount:10000,date:d1});
laborDB=C.saveItem(laborDB,laborItem);let l=C.report(laborDB);
assert.equal(l.balance,9500);assert.equal(l.labor.accrued,2000);assert.equal(l.labor.balance,2000);
assert.deepEqual(C.workCost(laborDB.items[0]),{planned:4000,earned:2000});
assert.equal(C.cost(laborDB.items[0]).fullTotal,2500);
assert.equal(laborDB.items[0].status,C.WORKING);assert.equal(C.report(laborDB,d1,d1).labor.accrued,0);
laborDB=C.saveItem(laborDB,C.setStatus(laborDB.items[0],C.READY));
assert.equal(C.report(laborDB).labor.balance,2000); // Status is not a completion check.
let withdrawal={...C.blankOp('laborWithdrawal'),amount:800,date:d3,note:'Выплата'};
assert.throws(()=>C.saveOp(laborDB,{...withdrawal,amount:2001}),/Списание больше/);
assert.throws(()=>C.saveOp(laborDB,{...withdrawal,date:d1}),/Списание больше/);
laborDB=C.saveOp(laborDB,withdrawal);l=C.report(laborDB);
assert.equal(l.balance,8700);assert.equal(l.labor.withdrawn,800);assert.equal(l.labor.balance,1200);assert.equal(l.unitOutflow,500);
assert.equal(C.report(laborDB,d3,d3).labor.opening,2000);assert.equal(C.report(laborDB,d3,d3).labor.closing,1200);
laborDB=C.saveItem(laborDB,C.recordSale(laborDB.items[0],{date:d4,amount:10000,destination:'cash'}));
l=C.report(laborDB);assert.equal(l.saleResult,9500);assert.equal(l.resultAfterLabor,7500);assert.equal(l.labor.balance,1200);
assert.equal(l.balance,18700);assert.equal(C.ledger(laborDB).filter(e=>e.type==='laborWithdrawal').length,1);
laborDB=C.saveOp(laborDB,{...withdrawal,amount:500});assert.equal(C.report(laborDB).labor.balance,1500);assert.equal(C.report(laborDB).balance,19000);
laborDB=C.saveOp(laborDB,{...withdrawal,amount:500,voided:true});assert.equal(C.report(laborDB).labor.balance,2000);assert.equal(C.report(laborDB).balance,19500);
assert.deepEqual(C.validateDB(C.clone(laborDB)),laborDB);
const oldWork=C.clone(laborDB);oldWork.schemaVersion=3;for(const w of oldWork.items[0].works){delete w.rate;delete w.doneDate;}
const oldUpgraded=C.validateDB(oldWork);assert.equal(oldUpgraded.items[0].works[0].done,true);assert.equal(C.laborReport(oldUpgraded).balance,0);
assert.throws(()=>C.validateItem({...oldUpgraded.items[0],works:[{...oldUpgraded.items[0].works[0],rate:250}]}),/дату выполнения/);
console.log('PASS: work quantities and rates, completed-only accrual, separate manual withdrawal, dates, correction, cancelled payout, sale, and old work migration.');
