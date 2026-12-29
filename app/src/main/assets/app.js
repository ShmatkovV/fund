(function(){
'use strict';
const C=window.FUND,bridge=window.FundBridge||null,$=q=>document.querySelector(q);
const KEY='gbc.fund.local.v1',esc=v=>String(v??'').replace(/[&<>"']/g,x=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[x]));
const rup=n=>new Intl.NumberFormat('ru-RU',{maximumFractionDigits:0}).format(n||0)+' ₽';
const day=d=>d?d.slice(0,10).split('-').reverse().join('.'):'—';
const state={db:C.blankDB(),page:'fund',draft:null,id:null,dirty:false,category:'Двигатель',filter:'all',search:'',period:'month',...C.periodRange('month'),cashFilter:'all',returnPage:'cash',loadError:''};
let toastTimer;
function notify(msg){const e=$('#toast');e.textContent=msg;e.hidden=false;clearTimeout(toastTimer);toastTimer=setTimeout(()=>e.hidden=true,4500);}
function commit(db){try{localStorage.setItem(KEY,JSON.stringify(db));state.db=db;return true;}catch(e){notify('Не удалось сохранить. Проверьте свободное место.');return false;}}
function init(){try{const raw=localStorage.getItem(KEY);if(raw)state.db=C.validateDB(JSON.parse(raw));else commit(state.db);}catch(e){state.loadError='Не удалось открыть базу: '+e.message+'. Восстановите резервную копию. Сохранение отключено.';}render();}
function item(id=state.id){return state.db.items.find(x=>x.id===id);}
function op(id){return state.db.ops.find(x=>x.id===id);}
const categoryLabel=kind=>kind==='Двигатель'?'ДВС':kind==='Запчасть'?'Запчасти':kind;
function name(x){return (x.kind==='Двигатель'?'ДВС':x.kind)+' · '+x.name;}
function setCategory(kind){if(!C.TYPES.includes(kind))return;if(state.category!==kind){state.category=kind;state.filter='all';state.search='';}}
function num(x){return x.number?C.itemNo(x):'Новый наряд';}
function row(l,v,cl=''){return '<div class="sumrow"><span>'+esc(l)+'</span><b class="money '+cl+'">'+esc(v)+'</b></div>';}
function metric(l,v){return '<div class="metric"><b class="money">'+esc(v)+'</b><span>'+esc(l)+'</span></div>';}
function title(a,b='',button=''){return '<div class="section-head"><div class="grow"><h1>'+esc(a)+'</h1>'+(b?'<p class="muted">'+esc(b)+'</p>':'')+'</div>'+button+'</div>';}
function button(a,label,style='primary',more=''){return '<button type="button" class="btn '+style+'" data-act="'+a+'" '+more+'>'+esc(label)+'</button>';}
function field(key,label,val,o={}){
 const full=o.full?' full':'',attrs=' data-key="'+esc(key)+'"'+(o.row?' data-row="'+esc(o.row)+'" data-index="'+esc(o.index)+'"':'');
 const type=o.type||'text',extra=o.extra||'';
 let input;
 if(type==='select')input='<select'+attrs+' '+extra+'>'+o.options.map(opt=>{const [key,label]=Array.isArray(opt)?opt:[opt,opt];return '<option value="'+esc(key)+'"'+(String(key)===String(val)?' selected':'')+'>'+esc(label)+'</option>';}).join('')+'</select>';
 else if(type==='textarea')input='<textarea'+attrs+' '+extra+'>'+esc(val)+'</textarea>';
 else input='<input'+attrs+' type="'+type+'" value="'+esc(val)+'" '+(type==='number'?'inputmode="numeric" min="0" step="1" ':'')+extra+'>';
 return '<label class="field'+full+'"><span>'+esc(label)+'</span>'+input+'</label>';
}
function empty(a,b,action='',label=''){return '<div class="empty"><h2>'+esc(a)+'</h2><p>'+esc(b)+'</p>'+(action?button(action,label,'secondary'):'')+'</div>';}
function badge(s){return '<span class="pill '+(s===C.STATUS[1]?'work':s===C.STATUS[2]?'ready':s===C.STATUS[3]?'sold':'')+'">'+esc(s)+'</span>';}
function backButton(label,action='back'){return '<button class="nav-back" data-act="'+action+'">'+esc(label)+'</button>';}
function go(page){if(state.dirty&&!confirm('Отменить несохранённые изменения?'))return;state.page=page;state.id=null;state.draft=null;state.dirty=false;render();window.scrollTo(0,0);}
function render(){
 $('#header').innerHTML='<div class="head-inner"><div class="logo">Ф</div><div><div class="brand">ФОНД</div><div class="brand-sub">ГБЦ · ДВС · запчасти</div></div><span class="local">Локальная база</span></div>';
 const nav=[['fund','Фонд','▤'],['cash','Касса','₽'],['finance','Финансы','▥'],['settings','Настройки','⚙']];
 const active=['view','edit','sale'].includes(state.page)?'fund':state.page==='op'?state.returnPage==='view'?'fund':'cash':state.page;
 $('#nav').innerHTML='<div class="nav-inner">'+nav.map(([key,label,icon])=>'<button data-act="nav" data-page="'+key+'" class="'+(key===active?'active':'')+'"'+(key===active?' aria-current="page"':'')+'><span class="navicon" aria-hidden="true">'+icon+'</span>'+label+'</button>').join('')+'</div>';
 const pages={fund:renderFund,view:renderView,edit:renderEdit,sale:renderSale,cash:renderCash,finance:renderFinance,settings:renderSettings,op:renderOp};
 $('#main').innerHTML=(state.loadError?'<div class="banner bad">'+esc(state.loadError)+'</div>':'')+(pages[state.page]||renderFund)();
}
function renderFund(){
 const items=state.db.items.filter(x=>x.kind===state.category),working=items.filter(x=>x.status===C.STATUS[1]).length,ready=items.filter(C.canSell).length,invested=items.filter(x=>!x.sale).reduce((sum,x)=>sum+C.cost(x).total,0);
 return title('Фонд','',button('new-item','＋ Добавить'))+
 '<div class="category-tabs" role="group" aria-label="Категории фонда">'+C.TYPES.map(kind=>'<button class="category-tab '+(kind===state.category?'active':'')+'" data-act="category" data-category="'+esc(kind)+'" aria-pressed="'+(kind===state.category)+'"><span>'+esc(categoryLabel(kind))+'</span><b>'+state.db.items.filter(x=>x.kind===kind).length+'</b></button>').join('')+'</div>'+
 '<div class="metrics">'+metric('В восстановлении',working)+metric('Доступно к продаже',ready)+metric('Вложено в непроданные',rup(invested))+'</div>'+
 '<input class="search" data-search="fund" placeholder="Поиск по номеру, названию, маркировке" value="'+esc(state.search)+'">'+
 '<div class="filters">'+[['all','Все'],['stock','На складе'],['work','В работе'],['ready','К продаже'],['sold','Проданные']].map(([k,l])=>'<button class="chip '+(k===state.filter?'active':'')+'" data-act="fund-filter" data-filter="'+k+'">'+l+'</button>').join('')+'</div><div id="fund-list">'+fundList()+'</div>';
}
function fundList(){
 const q=state.search.toLowerCase().trim(),byFilter={stock:C.STATUS[0],work:C.STATUS[1],sold:C.STATUS[3]};
 const categoryItems=state.db.items.filter(x=>x.kind===state.category);
 const rows=categoryItems.filter(x=>(state.filter==='all'||(state.filter==='ready'?C.canSell(x):x.status===byFilter[state.filter]))&&(!q||[num(x),categoryLabel(x.kind),x.kind,x.name,x.serial,x.compatibility].some(v=>String(v||'').toLowerCase().includes(q)))).sort((a,b)=>b.number-a.number);
 if(!rows.length)return empty(categoryItems.length?'Ничего не найдено':'Фонд пока пуст',categoryItems.length?'Измените фильтр или поиск':'Добавьте первую позицию в раздел «'+categoryLabel(state.category)+'».','new-item','＋ Добавить');
 return rows.map(x=>{const c=C.cost(x),p=C.workProgress(x);return '<button class="list-card" data-act="open-item" data-id="'+esc(x.id)+'"><div class="list-meta"><span class="muted">'+esc(num(x))+' · '+day(x.receivedDate)+'</span>'+badge(x.status)+'</div><div class="list-title">'+esc(name(x))+'</div>'+(x.serial?'<span class="muted">'+esc(x.serial)+'</span>':'')+(x.compatibility?'<div class="muted">'+esc(x.compatibility)+'</div>':'')+'<div class="stat-line"><span class="muted">'+(x.sale?'Продажа: '+rup(x.sale.amount):x.kind==='Запчасть'&&!p.total?'Без восстановления':p.done+' из '+p.total+' работ')+'</span><b class="money">'+rup(c.total)+'</b></div></button>';}).join('');
}
function openItem(id){const x=item(id);if(!x){notify('Запись не найдена');return;}setCategory(x.kind);state.page='view';state.id=id;state.draft=null;state.dirty=false;render();window.scrollTo(0,0);}
function openEdit(id=null){const x=id?item(id):C.blankItem(state.category);if(!x)return;state.page='edit';state.id=id;state.draft=C.clone(x);if(!state.draft.acquisitionDate)state.draft.acquisitionDate=state.draft.receivedDate||C.today();state.dirty=false;render();window.scrollTo(0,0);}
function renderView(){
 const x=item();if(!x)return backButton('Фонд')+empty('Запись не найдена','Вернитесь в фонд.');const c=C.cost(x),p=C.workProgress(x);
 const related=C.ledger(state.db).filter(e=>e.itemId===x.id&&e.type==='payout');
 return backButton('Фонд')+title(num(x),name(x),button('edit-item','Изменить','secondary'))+
 '<div class="vstack"><section class="card"><div class="row between"><b>'+esc(x.kind==='Двигатель'?'ДВС':x.kind)+'</b>'+badge(x.status)+'</div>'+row('Модель / название',x.name)+(x.serial?row('Маркировка',x.serial):'')+(x.compatibility?row('Применимость',x.compatibility):'')+row('Поступил',day(x.receivedDate))+(x.notes?'<div class="divider"></div><p style="white-space:pre-wrap">'+esc(x.notes)+'</p>':'')+(x.status===C.STATUS[0]&&!(x.kind==='Запчасть'&&!x.works.length)?button('start-work','Начать восстановление','primary block'):'')+'</section>'+
 (x.kind==='Запчасть'&&!x.works.length?'':'<section class="card"><div class="card-title">Работы <span class="progress">'+p.done+' / '+p.total+'</span></div>'+(x.works.length?x.works.map((w,i)=>'<div class="work-row"><button type="button" class="work-toggle '+(w.done?'done':'todo')+'" data-act="toggle-work" data-index="'+i+'" aria-pressed="'+w.done+'" aria-label="'+esc((w.done?'Выполнено: ':'Не выполнено: ')+w.name)+'"'+(x.sale?' disabled':'')+'><span>'+ (w.done?'✓':'')+'</span></button><span class="work-text">'+esc(w.name)+' <small>· '+w.quantity+' шт.</small></span></div>').join(''):'<p class="muted">Добавьте работы через «Изменить».</p>')+'</section>')+
 '<section class="card"><div class="card-title">Учтённые затраты</div>'+row('Приобретение',x.acquisitionCost===null?'Не указано':rup(c.purchase))+row('Запчасти и материалы',rup(c.parts))+row('Другие расходы',rup(c.expenses))+
 (x.parts.length?'<div class="divider"></div>'+x.parts.map(v=>row(v.name+' · '+v.quantity+' шт.',rup(v.cost*v.quantity))).join(''):'')+
 (x.expenses.length?'<div class="divider"></div>'+x.expenses.map(v=>row(v.name,rup(v.amount))).join(''):'')+'<div class="total"><span>Учтённая себестоимость</span><b class="money">'+rup(c.total)+'</b></div></section>'+
 (x.sale?'<section class="card"><div class="card-title">Продажа</div>'+row('Дата',day(x.sale.date))+row('Получено',rup(x.sale.amount))+row('Получатель',x.sale.destination==='cash'?'Касса фонда':'Тимур')+row('Результат по затратам',rup(x.sale.amount-c.total),x.sale.amount>=c.total?'positive':'negative')+'<div class="toolbar">'+button('sell-item','Изменить продажу','light')+button('cancel-sale','Отменить продажу','danger')+'</div></section>':C.canSell(x)?button('sell-item','Продажа','primary block'):'')+
 '<section class="card"><div class="card-title">Выдано из кассы</div>'+(related.length?related.map(e=>row(e.person+' · '+day(e.date)+(e.voided?' · отменено':''),rup(e.amount))).join(''):'<p class="muted">Выдач по этой детали пока нет.</p>')+'<div style="margin-top:10px">'+button('new-op','Выдать деньги','secondary block','data-type="payout" data-item="'+esc(x.id)+'"')+'</div></section></div>';
}
function lineField(kind,i,key,label,value,opt={}){return field(key,label,value,{...opt,row:kind,index:i});}
function lineEdit(kind,i,x,sold){
 const remove=(kind==='works'&&sold?'':button('remove-row','×','light smallbtn','data-kind="'+kind+'" data-index="'+i+'" aria-label="Удалить строку"'));
 const title=kind==='works'?'Работа':kind==='parts'?'Запчасть / материал':'Расход';
 return '<div class="line-editor"><div class="line-tools"><b>'+title+' '+(i+1)+'</b>'+remove+'</div>'+
 lineField(kind,i,'name','Наименование',x.name,{extra:kind==='works'&&sold?'disabled':''})+
 (kind==='works'?'<div class="rowgrid">'+lineField(kind,i,'quantity','Кол-во, шт.',x.quantity,{type:'number',extra:'min="1" max="10000" '+(sold?'disabled':'')})+'<div class="field"><span>Статус</span><b style="padding:10px 0">'+(x.done?'✓ Готово':'Не выполнено')+'</b></div></div>':kind==='parts'?'<div class="rowgrid">'+lineField(kind,i,'quantity','Кол-во, шт.',x.quantity,{type:'number',extra:'min="1" max="10000"'})+lineField(kind,i,'cost','Закупка, ₽/шт.',x.cost,{type:'number'})+'</div><div style="margin-top:8px">'+lineField(kind,i,'date','Дата оплаты',x.date,{type:'date'})+'</div>':'<div class="rowgrid">'+lineField(kind,i,'amount','Сумма, ₽',x.amount,{type:'number'})+lineField(kind,i,'date','Дата оплаты',x.date,{type:'date'})+'</div>')+'</div>';
}
function draftCost(x){const n=v=>Number.isFinite(Number(v))&&Number(v)>=0?Number(v):0;return n(x.acquisitionCost)+x.parts.reduce((s,p)=>s+n(p.quantity)*n(p.cost),0)+x.expenses.reduce((s,e)=>s+n(e.amount),0);}
function renderEdit(){
 const x=state.draft;if(!x)return empty('Нет записи','Вернитесь в фонд.');const sold=!!x.sale;
 return backButton(state.id?'Карточка':'Фонд')+title(state.id?'Редактировать '+num(x):'Новая единица фонда','')+
 '<div class="vstack"><section class="card"><div class="card-title">Сведения о позиции</div><div class="formgrid">'+
 field('kind','Раздел',x.kind,{type:'select',options:C.TYPES.map(k=>[k,categoryLabel(k)]),full:true})+field('name',x.kind==='Запчасть'?'Наименование запчасти *':'Модель / название *',x.name,{full:true,extra:x.kind==='Запчасть'?'placeholder="Например, ТНВД, турбина, коленвал"':'placeholder="Например, M57D30"'})+
 (x.kind==='Запчасть'?field('compatibility','Модель двигателя / применимость',x.compatibility,{full:true}):'')+
 field('serial','Номер / маркировка',x.serial,{full:true})+field('receivedDate','Поступление',x.receivedDate,{type:'date'})+
 field('acquisitionCost','Приобретение, ₽ (если есть)',x.acquisitionCost,{type:'number',extra:'placeholder="Не указано"'})+
 field('acquisitionDate','Дата оплаты приобретения',x.acquisitionDate||x.receivedDate,{type:'date',full:true})+field('notes','Примечание',x.notes,{type:'textarea',full:true})+'</div></section>'+
 '<section class="card"><div class="card-title">'+(x.kind==='Запчасть'?'Работы (если нужны)':'Собственные работы')+'</div>'+(x.works.length?x.works.map((v,i)=>lineEdit('works',i,v,sold)).join(''):'<p class="muted">Работы пока не добавлены.</p>')+
 (!sold?'<label class="field"><span>Из списка работ</span><select id="work-select"><option value="">Выбрать…</option>'+C.DEFAULT_WORKS.map(w=>'<option value="'+esc(w)+'">'+esc(w)+'</option>').join('')+'</select></label><div class="toolbar" style="margin-top:8px">'+button('add-preset','Добавить','secondary')+button('add-row','Своя работа','light','data-kind="works"')+'</div>':'')+'<p class="note">Собственный труд не входит в себестоимость.</p></section>'+
 '<section class="card"><div class="card-title">Оплаченные запчасти и материалы</div>'+x.parts.map((v,i)=>lineEdit('parts',i,v,false)).join('')+button('add-row','＋ Запчасть','secondary block','data-kind="parts"')+'</section>'+
 '<section class="card"><div class="card-title">Другие оплаченные расходы</div>'+x.expenses.map((v,i)=>lineEdit('expenses',i,v,false)).join('')+button('add-row','＋ Расход','secondary block','data-kind="expenses"')+'</section>'+
 '<div class="total"><span>Учтённая себестоимость</span><b id="draft-cost" class="money">'+rup(draftCost(x))+'</b></div><p class="note">Приобретение, закупки и прочие расходы автоматически списываются из кассы фонда по датам оплаты.</p>'+
 button('save-item','Сохранить наряд','primary block')+'</div>';
}
function openSale(){
 const x=item();if(!x||!x.sale&&!C.canSell(x))return;
 state.page='sale';state.dirty=false;state.draft=x.sale?C.clone(x.sale):{date:C.today(),amount:'',destination:'cash'};render();window.scrollTo(0,0);
}
function renderSale(){
 const x=item();if(!x)return empty('Деталь не найдена','Вернитесь в фонд.');const s=state.draft;
 return backButton('Карточка')+title(x.sale?'Изменить продажу':'Продажа',num(x)+' · '+name(x))+
 '<section class="card"><div class="formgrid">'+field('date','Дата продажи',s.date,{type:'date',full:true})+field('amount','Получено, ₽ *',s.amount,{type:'number',full:true})+field('destination','Куда поступили деньги',s.destination,{type:'select',options:[['cash','В общую кассу фонда'],['timur','Напрямую Тимуру']],full:true})+'</div><div class="divider"></div>'+row('Учтённая себестоимость',rup(C.cost(x).total))+'<p class="note">Продажа напрямую Тимуру не увеличивает остаток общей кассы.</p><div style="margin-top:12px">'+button('save-sale','Сохранить продажу','primary block')+'</div></section>';
}
function periodControls(){return '<div class="card"><div class="card-title">Период</div><div class="filters">'+[['today','Сегодня'],['week','Неделя'],['month','Месяц'],['year','Год'],['all','Всё время']].map(([k,l])=>'<button class="chip '+(state.period===k?'active':'')+'" data-act="period" data-period="'+k+'">'+l+'</button>').join('')+'</div><div class="formgrid date-grid"><label class="field"><span>С</span><input type="date" data-period-field="from" value="'+esc(state.from)+'"></label><label class="field"><span>По</span><input type="date" data-period-field="to" value="'+esc(state.to)+'"></label></div></div>';}
function currentReport(){try{return C.report(state.db,state.from,state.to);}catch(e){return null;}}
function entryHTML(e){
 const x=e.itemId?item(e.itemId):null,o=e.origin?op(e.origin):null;
 const amount=e.type==='directSale'?'→ '+rup(e.amount):(e.delta<0?'−':e.delta>0?'+':'')+rup(e.amount);
 return '<div class="entry '+(e.voided?'voided':'')+'"><div class="grow"><b>'+esc(e.label)+'</b><div class="muted">'+day(e.date)+(x?' · '+esc(num(x)+' · '+name(x)):'')+(e.voided?' · Отменено':'')+'</div>'+(o?.note&&o.type!=='equipment'?'<div class="small">'+esc(o.note)+'</div>':'')+(o&&!o.voided?button('edit-op','Изм.','light smallbtn','data-id="'+esc(o.id)+'"'):x?button('open-item','Наряд','light smallbtn','data-id="'+esc(x.id)+'"'):'')+'</div><div class="entry-amount money '+(e.delta<0?'negative':e.delta>0?'positive':'')+'">'+esc(amount)+'</div></div>';
}
function renderCash(){
 const r=currentReport(),now=C.report(state.db),top=title('Касса','Независимый учёт фонда')+
 '<div class="balance-card"><span class="muted">Остаток общей кассы</span><strong class="money">'+rup(now.balance)+'</strong><div class="balance-detail"><div><span>Всего поступило</span><b>'+rup(now.inflow)+'</b></div><div><span>Всего выдано и оплачено</span><b>'+rup(now.outflow)+'</b></div></div></div>'+
 (now.balance<0?'<div class="banner bad">Остаток отрицательный. Проверьте взносы и внесённые расходы.</div>':'')+
 '<div class="action-bar" style="margin-bottom:12px">'+button('new-op','＋ Взнос','primary','data-type="contribution"')+button('new-op','Выдать','secondary','data-type="payout"')+button('new-op','Оборудование','light','data-type="equipment"')+'</div>'+periodControls();
 if(!r)return top+'<div class="banner bad">Проверьте границы периода.</div>';
 const types={all:e=>true,in:e=>e.delta>0,out:e=>e.delta<0,direct:e=>e.type==='directSale'};
 const entries=r.entries.filter(types[state.cashFilter]||types.all);
 return top+'<div class="vstack" style="margin-top:12px"><section class="card"><div class="card-title">Движение за период</div>'+row('На начало',rup(r.opening))+row('Поступило',rup(r.inflow),'positive')+row('Израсходовано',rup(r.outflow),'negative')+row('На конец',rup(r.closing))+row('Продажи напрямую Тимуру',rup(r.directSales))+'</section>'+
 '<section class="card"><div class="card-title">История операций</div><div class="filters">'+[['all','Все'],['in','Приход'],['out','Расход'],['direct','Напрямую Тимуру']].map(([k,l])=>'<button class="chip '+(state.cashFilter===k?'active':'')+'" data-act="cash-filter" data-filter="'+k+'">'+l+'</button>').join('')+'</div>'+(entries.length?entries.map(entryHTML).join(''):'<p class="muted">Нет операций за выбранный период.</p>')+'</section></div>';
}
function openOp(type,itemId='',id=null){
 const old=id?op(id):null;if(id&&(!old||old.voided))return;
 if(type==='payout'&&!state.db.items.length){notify('Сначала добавьте позицию в фонд.');return;}
 state.returnPage=state.page==='view'?'view':'cash';state.page='op';state.draft=old?C.clone(old):C.blankOp(type,itemId);state.dirty=false;render();window.scrollTo(0,0);
}
function renderOp(){
 const o=state.draft,label={contribution:'Взнос в кассу',payout:'Выдача из кассы',equipment:'Покупка оборудования'}[o.type];
 const editing=!!op(o.id);
 return backButton(state.returnPage==='view'?'Карточка':'Касса')+title(editing?'Изменить операцию':label,'')+
 '<section class="card"><div class="formgrid">'+field('date','Дата',o.date,{type:'date'})+field('amount','Сумма, ₽ *',o.amount,{type:'number'})+
 (o.type!=='equipment'?field('person',o.type==='contribution'?'Кто внёс':'Кому выдано',o.person,{type:'select',options:C.PEOPLE,full:true}):'')+
 (o.type==='payout'?field('itemId','За позицию фонда *',o.itemId,{type:'select',options:[['','Выберите наряд…'],...state.db.items.slice().sort((a,b)=>b.number-a.number).map(x=>[x.id,num(x)+' · '+name(x)])],full:true}):'')+
 field('note',o.type==='equipment'?'Название оборудования *':'Назначение / комментарий',o.note,{type:'textarea',full:true})+'</div>'+
 (o.type==='payout'?'<p class="note">Выдача партнёру уменьшает кассу, но не начисляется повторно в себестоимость позиции.</p>':'')+
 '<div class="divider"></div>'+button('save-op','Сохранить','primary block')+(editing?'<div style="margin-top:8px">'+button('void-op','Отменить операцию','danger block')+'</div>':'')+'</section>';
}
function renderFinance(){
 const r=currentReport(),now=C.report(state.db),top=title('Финансы','Учёт фонда без распределения 50/50')+periodControls();
 if(!r)return top+'<div class="banner bad">Проверьте границы периода.</div>';
 return top+'<div class="vstack" style="margin-top:12px"><section class="card"><div class="card-title">Продажи за период</div>'+row('Продано единиц',String(r.salesCount))+row('Выручка',rup(r.revenue))+row('Учтённая себестоимость проданных',rup(r.soldCost))+row('Поступило в кассу',rup(r.cashSales))+row('Напрямую Тимуру',rup(r.directSales))+'<div class="total"><span>Результат продаж по затратам</span><b class="money '+(r.saleResult<0?'negative':'positive')+'">'+rup(r.saleResult)+'</b></div>'+(r.missingPurchase?'<p class="note">У '+r.missingPurchase+' проданных деталей цена приобретения не указана. Результат рассчитан по внесённым затратам.</p>':'')+'</section>'+
 '<section class="card"><div class="card-title">Продажи по разделам</div>'+C.TYPES.map(k=>row(categoryLabel(k)+' · '+r.byKind[k].salesCount+' шт.',rup(r.byKind[k].revenue))).join('')+'</section>'+
 '<section class="card"><div class="card-title">Взносы и выдачи за период</div>'+row('Внесено Тимуром',rup(r.contribution.Тимур),'positive')+row('Внесено Виктором',rup(r.contribution.Виктор),'positive')+row('Выдано Тимуру из кассы',rup(r.payout.Тимур))+row('Выдано Виктору из кассы',rup(r.payout.Виктор))+row('Продажи напрямую Тимуру',rup(r.directSales))+'<p class="note">Взносы и выдачи не являются прибылью от продажи.</p></section>'+
 '<section class="card"><div class="card-title">Фонд и оборудование</div>'+row('Непроданных единиц (сейчас)',String(now.unsoldCount))+row('Учтённые вложения в непроданные',rup(now.unsoldCost))+row('Затраты на фонд за период',rup(r.unitOutflow))+row('Покупка оборудования за период',rup(r.equipment))+'<div class="total"><span>Остаток кассы на конец периода</span><b class="money">'+rup(r.closing)+'</b></div></section></div>';
}
function renderSettings(){
 return title('Настройки','Резервная копия и данные')+'<div class="vstack"><section class="card"><div class="card-title">Резервная копия</div><p class="muted">Сохраняет весь фонд и кассу в одном JSON-файле. Храните копию отдельно от телефона.</p><div class="vstack" style="margin-top:12px">'+button('backup','Сохранить копию','primary block')+button('restore','Восстановить из JSON','secondary block')+'</div></section>'+
 '<section class="card"><div class="card-title">О приложении <span class="pill">v1.1 α</span></div>'+row('База','Отдельная от ГБЦ ЦЕХ')+row('Хранение','На этом телефоне')+'<p class="note">Синхронизация между устройствами пока не подключена.</p></section></div>';
}
function saveItem(){
 if(state.loadError){notify(state.loadError);return;}
 const v=state.draft;
 try{const db=C.saveItem(state.db,v);if(commit(db)){notify('Наряд сохранён');openItem(v.id);}}catch(e){notify(e.message);}
}
function applyItem(v,msg){if(state.loadError){notify(state.loadError);return;}try{const db=C.saveItem(state.db,v);if(commit(db)){notify(msg);openItem(v.id);}}catch(e){notify(e.message);}}
function saveOp(){
 if(state.loadError){notify(state.loadError);return;}
 try{const db=C.saveOp(state.db,state.draft);if(commit(db)){notify('Операция сохранена');returnFromOp();}}catch(e){notify(e.message);}
}
function returnFromOp(){const ret=state.returnPage;state.draft=null;state.dirty=false;if(ret==='view'&&item())openItem(state.id);else go('cash');}
function back(){
 if(state.dirty&&!confirm('Отменить несохранённые изменения?'))return;
 state.dirty=false;
 if(state.page==='op'){returnFromOp();return;}
 if((state.page==='edit'||state.page==='sale')&&state.id){openItem(state.id);return;}
 if(['edit','view','sale'].includes(state.page)){go('fund');return;}
 if(state.page!=='fund')go('fund');else if(bridge?.exit)bridge.exit();
}
function backup(){
 if(state.loadError){notify('Не удалось загрузить базу. Восстановите исправную копию.');return;}
 const json=JSON.stringify({...state.db,exportedAt:new Date().toISOString()},null,2),filename='FUND_backup_'+C.today()+'.json';
 if(bridge?.exportBackup)bridge.exportBackup(json,filename);else{
 const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([json],{type:'application/json'}));a.download=filename;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),3000);}
}
function restore(raw){
 try{const db=C.validateDB(JSON.parse(raw));if(!confirm('Восстановить '+db.items.length+' деталей и '+db.ops.length+' операций? Текущая база будет заменена.'))return;
 const prev=localStorage.getItem(KEY);if(prev)localStorage.setItem(KEY+'.beforeRestore',prev);
 if(commit(db)){state.loadError='';state.dirty=false;go('fund');notify('Фонд восстановлен');}}
 catch(e){notify('Не удалось восстановить: '+e.message);}
}
function handleInput(t){
 const d=t.dataset||{};
 if(d.search==='fund'){state.search=t.value;const e=$('#fund-list');if(e)e.innerHTML=fundList();return;}
 if(d.periodField){state[d.periodField]=t.value;state.period='custom';return;}
 if(!state.draft)return;
 if(state.page==='edit'&&d.key==='kind'){if(C.TYPES.includes(t.value)&&state.draft.kind!==t.value){state.draft.kind=t.value;state.dirty=true;render();}return;}
 if(d.row&&state.page==='edit'){const x=state.draft[d.row]?.[Number(d.index)];if(x){if(d.row==='works'&&['quantity','name'].includes(d.key)&&String(x[d.key])!==String(t.value))x.done=false;x[d.key]=t.value;}}
 else if(d.key)state.draft[d.key]=t.value;
 else return;
 state.dirty=true;
 if(state.page==='edit'){const el=$('#draft-cost');if(el)el.textContent=rup(draftCost(state.draft));}
}
document.addEventListener('input',e=>handleInput(e.target));
document.addEventListener('change',e=>{const t=e.target;if(t.id==='import-file'&&t.files?.[0]){const f=t.files[0];if(f.size>8000000){notify('Файл слишком большой');return;}f.text().then(restore).catch(()=>notify('Не удалось открыть файл'));t.value='';return;}handleInput(t);if(t.dataset?.periodField)render();});
document.addEventListener('click',e=>{
 const b=e.target.closest('[data-act]');if(!b||b.disabled)return;const d=b.dataset;
 try{switch(d.act){
 case 'nav':go(d.page);break;
 case 'back':back();break;
 case 'category':setCategory(d.category);render();break;
 case 'fund-filter':state.filter=d.filter;render();break;
 case 'cash-filter':state.cashFilter=d.filter;render();break;
 case 'period':state.period=d.period;Object.assign(state,C.periodRange(d.period));render();break;
 case 'new-item':openEdit();break;
 case 'open-item':openItem(d.id);break;
 case 'edit-item':openEdit(state.id);break;
 case 'add-preset':{const v=$('#work-select').value;if(!v){notify('Выберите работу');break;}state.draft.works.push(C.blankWork(v));state.dirty=true;render();break;}
 case 'add-row':if(state.page==='edit'&&['works','parts','expenses'].includes(d.kind)&&!(state.draft.sale&&d.kind==='works')){state.draft[d.kind].push(d.kind==='works'?C.blankWork():d.kind==='parts'?C.blankPart():C.blankExpense());state.dirty=true;render();}break;
 case 'remove-row':if(state.page==='edit'&&['works','parts','expenses'].includes(d.kind)&&!(state.draft.sale&&d.kind==='works')){state.draft[d.kind].splice(Number(d.index),1);state.dirty=true;render();}break;
 case 'save-item':saveItem();break;
 case 'start-work':applyItem(C.startItem(item()),'Восстановление начато');break;
 case 'toggle-work':applyItem(C.toggleWork(item(),Number(d.index)),'Работа отмечена');break;
 case 'sell-item':openSale();break;
 case 'save-sale':applyItem(C.recordSale(item(),state.draft),'Продажа сохранена');break;
 case 'cancel-sale':if(confirm('Отменить запись о продаже? Поступление будет исключено из отчётов.'))applyItem(C.cancelSale(item()),'Продажа отменена');break;
 case 'new-op':openOp(d.type,d.item||'');break;
 case 'edit-op':openOp(op(d.id)?.type,'',d.id);break;
 case 'save-op':saveOp();break;
 case 'void-op':if(confirm('Отменить операцию? Она останется в истории без влияния на кассу.')){state.draft.voided=true;saveOp();}break;
 case 'backup':backup();break;
 case 'restore':if(bridge?.importBackup)bridge.importBackup();else $('#import-file').click();break;
 default:break;
 }}catch(e){notify(e.message||'Не удалось выполнить действие');}
});
window.FundNative={onEvent(raw){try{const e=JSON.parse(raw);if(e.type==='import')restore(e.payload);else notify(e.message);}catch(e){notify('Ошибка обработки файла');}},back};
init();
})();
