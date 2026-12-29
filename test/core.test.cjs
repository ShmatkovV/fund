const assert=require('node:assert/strict');
const C=require('../app/src/main/assets/core.js');
const d1='2025-01-01',d2='2025-01-02',d3='2025-01-03',d4='2025-01-04',d5='2025-01-05';
let db=C.blankDB(),x={...C.blankItem(),name:'Тестовый двигатель',receivedDate:d1,acquisitionCost:null,works:[{...C.blankWork('Мойка')},{...C.blankWork('Сборка')}],parts:[{...C.blankPart(),name:'Втулки',quantity:2,cost:500,date:d2}],expenses:[{...C.blankExpense(),name:'Мойка расходники',amount:200,date:d2}]};
db=C.saveItem(db,x);x=db.items[0];assert.equal(C.itemNo(x),'Ф-001');assert.equal(x.status,C.STATUS[0]);assert.equal(x.acquisitionCost,null);assert.equal(C.cost(x).total,1200);assert.equal(C.report(db).balance,-1200);
x=C.startItem(x);assert.equal(x.status,C.STATUS[1]);x=C.toggleWork(x,0);assert.equal(x.status,C.STATUS[1]);x=C.toggleWork(x,1);assert.equal(x.status,C.STATUS[2]);x=C.toggleWork(x,1);assert.equal(x.status,C.STATUS[1]);
assert.throws(()=>C.recordSale(x,{date:d3,amount:9000,destination:'cash'}));x=C.toggleWork(x,1);assert.equal(x.status,C.STATUS[2]);
db=C.saveItem(db,x);assert.equal(C.report(db).balance,-1200);
const tm=C.blankOp('contribution'),vk=C.blankOp('contribution');
db=C.saveOp(db,{...tm,person:'Тимур',amount:20000,date:d1});
db=C.saveOp(db,{...vk,person:'Виктор',amount:10000,date:d1});
db=C.saveItem(db,C.recordSale(x,{date:d3,amount:9000,destination:'cash'}));
let r=C.report(db);assert.equal(r.balance,37800);assert.equal(r.revenue,9000);assert.equal(r.saleResult,7800);assert.equal(r.contribution.Тимур,20000);assert.equal(r.contribution.Виктор,10000);
assert.equal(r.cashSales,9000);assert.equal(r.directSales,0);assert.equal(r.salesCount,1);assert.equal(r.unsoldCount,0);assert.equal(r.missingPurchase,1);
const direct={...C.blankItem(),name:'Тестовая ГБЦ',kind:'ГБЦ',receivedDate:d1,acquisitionCost:3000,acquisitionDate:d1,works:[{...C.blankWork('Проверка'),done:true}]};
db=C.saveItem(db,direct);const y=db.items[1];assert.equal(C.itemNo(y),'Ф-002');assert.equal(y.status,C.STATUS[2]);
db=C.saveItem(db,C.recordSale(y,{date:d4,amount:8000,destination:'timur'}));r=C.report(db);
assert.equal(r.balance,34800);assert.equal(r.revenue,17000);assert.equal(r.soldCost,4200);assert.equal(r.saleResult,12800);assert.equal(r.directSales,8000);assert.equal(r.inflow,39000);assert.equal(r.unitOutflow,4200);
const pay={...C.blankOp('payout',x.id),person:'Виктор',date:d4,amount:4000,note:'Выдача по мотору'};
const equip={...C.blankOp('equipment'),date:d5,amount:5000,note:'Станок'};
db=C.saveOp(db,pay);db=C.saveOp(db,equip);r=C.report(db);
assert.equal(r.balance,25800);assert.equal(r.payout.Виктор,4000);assert.equal(r.equipment,5000);assert.equal(r.saleResult,12800);assert.equal(r.salesCount,2);
// Date-filtered report includes independent opening/closing balances and only sales in period.
r=C.report(db,d3,d4);assert.equal(r.opening,25800);assert.equal(r.inflow,9000);assert.equal(r.outflow,4000);assert.equal(r.closing,30800);assert.equal(r.directSales,8000);assert.equal(r.revenue,17000);assert.equal(r.contribution.Виктор,0);
db=C.saveOp(db,{...pay,voided:true});assert.equal(C.report(db).balance,29800);assert.equal(C.report(db).payout.Виктор,0);assert.ok(C.ledger(db).find(e=>e.id===pay.id).voided);
db=C.saveItem(db,C.cancelSale(db.items[0]));assert.equal(C.report(db).revenue,8000);assert.equal(C.report(db).balance,20800);assert.equal(db.items[0].status,C.STATUS[2]);
const copy=C.validateDB(JSON.parse(JSON.stringify(db)));assert.deepEqual(copy,db);assert.throws(()=>C.validateDB({schemaVersion:1,orders:[]}));
assert.throws(()=>C.saveOp(db,{...C.blankOp('payout'),amount:10,date:d1}));
assert.throws(()=>C.saveOp(db,{...C.blankOp('equipment'),amount:-1,note:'Ошибка',date:d1}));
assert.throws(()=>C.saveItem(db,{...C.blankItem(),name:'Ошибка',parts:[{...C.blankPart(),name:'Запчасть',cost:''}]}));
assert.equal(C.cost(C.validateItem({...C.blankItem(),name:'Бесплатная деталь',acquisitionCost:0})).total,0);
assert.throws(()=>C.report(db,d4,d1));
console.log('PASS: independent database; fund numbering, optional purchase, work checklist, real cost, received and direct sale, cash contributions, payouts, equipment, custom period, operation cancellation, invalid backup.');

// New stock categories; migration preserves legacy transactions and numbering.
const legacy=JSON.parse(JSON.stringify(db));legacy.schemaVersion=1;
for(const i of legacy.items){delete i.compatibility;}
const migrated=C.validateDB(legacy);assert.equal(migrated.schemaVersion,2);
assert.deepEqual(migrated.items,db.items);assert.deepEqual(migrated.ops,db.ops);
assert.equal(C.report(migrated).balance,C.report(db).balance);
let stock=C.blankDB(),engine={...C.blankItem('Двигатель'),name:'ДВС',receivedDate:d1,acquisitionCost:10000,acquisitionDate:d1};
stock=C.saveItem(stock,engine);
let part={...C.blankItem('Запчасть'),name:'Турбина',compatibility:'M57',receivedDate:d2,acquisitionCost:1000,acquisitionDate:d2};
assert.equal(C.saveItem(C.blankDB(),part).items.length,1); // No engine needed.
stock=C.saveItem(stock,part);part=stock.items[1];assert.equal(part.status,C.STATUS[0]);assert.ok(C.canSell(part));
assert.equal(C.report(stock).balance,-11000);assert.equal(C.cost(part).total,1000);
part=C.recordSale(part,{date:d3,amount:6000,destination:'cash'});stock=C.saveItem(stock,part);
assert.equal(C.report(stock).balance,-5000);assert.equal(C.report(stock).revenue,6000);
assert.deepEqual(C.report(stock).byKind.Запчасть,{salesCount:1,revenue:6000,soldCost:1000,unsoldCount:0,unsoldCost:0});
assert.equal(C.report(stock).byKind.Двигатель.unsoldCost,10000);
stock=C.saveItem(stock,C.cancelSale(stock.items[1]));assert.equal(stock.items[1].status,C.STATUS[0]);assert.ok(C.canSell(stock.items[1]));
let second={...C.blankItem('Запчасть'),name:'ТНВД',receivedDate:d2,works:[C.blankWork('Проверка')],expenses:[{...C.blankExpense(),name:'Тестирование',amount:500,date:d2}]};
stock=C.saveItem(stock,second);second=stock.items[2];assert.ok(!C.canSell(second));assert.throws(()=>C.recordSale(second,{date:d3,amount:4000,destination:'cash'}));
second=C.toggleWork(second,0);assert.ok(C.canSell(second));stock=C.saveItem(stock,C.recordSale(second,{date:d3,amount:4000,destination:'timur'}));
assert.equal(C.report(stock).balance,-11500);assert.equal(C.report(stock).directSales,4000);assert.equal(C.report(stock).byKind.Запчасть.soldCost,500);
assert.deepEqual(C.validateDB(JSON.parse(JSON.stringify(stock))),stock);
const previousDraft=C.clone(stock);previousDraft.items[1].donorId='old-link';
assert.deepEqual(C.validateDB(previousDraft),stock);
console.log('PASS: independent spare parts, prior draft migration, own acquisition, direct sale, optional work, cancellation.');
