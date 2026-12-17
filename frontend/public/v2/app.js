const $=s=>document.querySelector(s), main=$('main'), modal=$('dialog')
const icon=(name,size=18)=>`<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${(icons[name]||[]).map(([tag,attrs])=>`<${tag} ${Object.entries(attrs).map(([k,v])=>k+'="'+v+'"').join(' ')}/>`).join('')}</svg>`
const esc=x=>String(x).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('"','&quot;')
const btn=(act,label,cls='',title='')=>`<button type="button" data-do="${act}" class="${cls}" ${title?'aria-label="'+title+'" title="'+title+'"':''}>${label}</button>`
const money=n=>'₹'+n.toLocaleString('en-IN'), sum=(a,key)=>a.reduce((s,r)=>s+r[key],0)
const crops=['Ragi','Paddy','Maize','Groundnut','Jowar'], yards=['Keregodu','Hosahalli','Mysuru'], buyers=['Malnad Foods','Kaveri Mills','Nandi Grains','Deccan Produce']
const date=d=>new Date(Date.now()-d*86400000).toLocaleDateString('en-GB',{day:'numeric',month:'short'})
const roles=['Administrator','FPO manager','Warehouse operator','Wholesale buyer']
const groups={Marketplace:['Market','My bids','My deals','Requirements'],Trading:['Deals','Clusters','Demand','Prices'],Network:['Farmers','Buyers','Agents','Collection points','Partners'],Operations:['Requests','Calls','Disputes','Activity'],Reports:['Trade report','Ledger','Settlements']}
const nav={Overview:'layout-grid',Marketplace:'store',Trading:'scale',Network:'users',Operations:'activity',Reports:'chart-no-axes-combined',Warehouse:'warehouse'}
const allowed=[Object.values(groups).flat(),['Deals','Clusters','Demand','Farmers','Agents','Collection points','Trade report','Settlements'],['Warehouse'],groups.Marketplace.slice(0,4)]
function seed(){
 const data={Deals:[],Clusters:[],Demand:[],Prices:[],Farmers:[],Buyers:[],Agents:[],'Collection points':[],Partners:[],Requests:[],Calls:[],Disputes:[],Activity:[],Warehouse:[],Settlements:[]}
 const add=(k,name,place,status,details={})=>data[k].push({name,place,status,...details})
 const names=['Lakshmi','Ramesh','Manju','Savitha','Meena','Geetha','Ravi','Anitha','Gopal','Prakash','Asha','Kiran']
 names.forEach((n,i)=>add('Farmers',n+' '+['Gowda','Kumar','Rao','Naik','Patil'][i%5],yards[i%3],'Active',{Language:['Kannada','Hindi','English'][i%3]}))
 buyers.concat('Sahyadri Agro','Mandya Traders').forEach((n,i)=>add('Buyers',n,yards[i%3],i<4?'Approved':'Pending',{License:'APMC-'+(7220+i)}))
 yards.forEach((y,i)=>{
 add('Agents',['Deepa K','Arun M','Vidya S'][i],y,'Active')
 add('Collection points',y+' Yard',y,'Active',{FPO:y+' FPO'})
 add('Partners',y+' Storage',y,'Active',{Type:'Warehouse'})
 add('Warehouse',crops[i],yards[0],i?'Deposited':'Booked',{Quantity:(i+2)*5+' qtl',Receipt:i?'WR-'+(452+i):'—'})
 add('Demand',crops[i],y,'Open',{Buyer:buyers[i],Quantity:(i+2)*30+' qtl',Price:money([3600,2400,2150][i])+'/qtl','Minimum grade':'B','Need by':date(-5-i)})
 add('Requests',['Unlisted crop','Missed callback','Farmer onboarding'][i],y,'Open',{Farmer:names[i]})
 add('Calls',['Listing','Offer','Callback'][i],y,i===2?'Dropped':'Completed',{Caller:'+91 •••••• 01'+i+'2',Language:'Kannada',Duration:(i+1)*34+' sec'})
 })
 add('Disputes','Weight discrepancy',yards[1],'Open',{Reference:'D-4820'})
 add('Activity','Price reference updated',yards[0],'Recorded',{Date:date(0)})
 crops.forEach((c,i)=>add('Prices',c,'Mandya','Published',{'₹ per qtl':[3650,2390,2160,6050,3100][i],Date:date(0)}))
 const volumes=[148,223,169,305,234,389,325]
 for(let d=0;d<60;d++){
 const total=volumes[6-d%7]+(d>=7?(d*37%97)-67:0)
 for(let i=0;i<4;i++){
 let qty=Math.floor(total*[.39,.28,.2,.13][i])+(i===3?total-[.39,.28,.2,.13].reduce((s,f)=>s+Math.floor(f*total),0):0)
 let c=i===3&&d%3===1?4:i, yard=yards[(d+i)%3],id='D-'+(4827-d*4-i),price=data.Prices[c]['₹ per qtl']
 add('Deals',crops[c],yard,d*4+i===7?'Disputed':d===0?['Confirmed','Paid','Picked up','Payment reported'][i]:'Picked up',{id,Buyer:buyers[(i+d)%4],qty,price,day:d,amount:price*qty})
 if(data.Deals.at(-1).status==='Picked up')add('Settlements',data.Farmers[(d+i)%3+3*(d%4)].name,yard,d<3?'Due':'Paid',{Deal:id,Weight:qty+' qtl',Amount:money(qty*price),day:d})
 add('Clusters',crops[c],yard,d===0?['Bidding','Ready','Open','Confirming'][i]:'Closed',{id:'C-'+(5827-d*4-i),qty:qty+10,day:d,Grade:d===0&&[1,2].includes(i)?'—':'A'})
 }}
 return data
}
let db=JSON.parse(localStorage.getItem('annaDemo1')||'null')||seed()
let role=location.hash==='#login'?-1:Number(sessionStorage.getItem('annaRole')??-1),page='Overview',tab='',days=7,filter='',query='',period='Daily',timer
const visible=k=>allowed[role]?.includes(k)
function rows(k){
 if(k==='Trade report')return summary()
 if(k==='Ledger')return rows('Deals').map(r=>({name:r.id,place:r.place,status:r.status==='Picked up'?'Recorded':'Pending',Gross:money(r.amount),'Platform fee':money(r.amount*.015)}))
 return (db[k]||[]).filter(r=>(role!==1||r.place===yards[0])&&(r.day==null||r.day<days))
}
function summary(){
 let deals=rows('Deals')
 return crops.map(name=>{let a=deals.filter(r=>r.name===name);return {name,Deals:a.length,Volume:sum(a,'qty')+' qtl',Value:money(sum(a,'amount'))}})
}
function notify(msg){
 $('#toast').innerHTML=icon('check')+esc(msg);$('#toast').className='on';clearTimeout(timer);timer=setTimeout(()=>$('#toast').className='',2600)
}
function save(msg){
 db.Activity.unshift({name:msg,place:role===1?yards[0]:'Platform',status:'Recorded',Date:date(0),Role:roles[role]})
 localStorage.setItem('annaDemo1',JSON.stringify(db));modal.close();render();notify(msg)
}
function pop(title,body){
 modal.className=''
 modal.innerHTML=`<div class="line"><h2>${esc(title)}</h2>${btn('close',icon('x'),'round','Close')}</div>${body}`
 modal.showModal()
}
function options(a,v){return a.map(x=>`<option ${v==x?'selected':''}>${esc(x)}</option>`).join('')}
function go(p,t=''){

 page=p; tab=t||groups[p]?.find(visible)||p;query=filter='';modal.close();render();scrollTo(0,0)
}
function pending(){
 return ['Buyers','Requests','Disputes','Settlements','Warehouse'].filter(visible).flatMap(k=>rows(k).filter(r=>['Pending','Open','Due','Booked'].includes(r.status)).map(r=>[k,r]))
}
const ref=(k,r)=>'detail:'+k+':'+db[k].indexOf(r)
function queue(){
 return pending().map(([k,r])=>btn(ref(k,r),icon(({Buyers:'users',Disputes:'scale',Requests:'phone',Settlements:'wallet',Warehouse:'warehouse'})[k])+`<span>${esc(r.name)}<small>${k==='Buyers'?'Buyer approval':k} · ${esc(r.place)}</small></span>`+icon('chevron-right'),'task')).join('')||'<p>All caught up.</p>'
}
function render(){
 marketSeed()
 const active=db.market.map(c=>({name:c.name,place:c.place,status:remaining(c)==='Closed'?'Closed':c.status,id:c.id,qty:c.qty,Grade:c.grade||'Pending','Best bid':c.best?money(c.best):'—'}))
 db.Clusters=[...active,...db.Clusters.filter(c=>c.day>0)]
 if(marketMap){marketMap.remove();marketMap=null}
 document.body.classList.toggle('still',localStorage.annaMotion==='off')
 document.body.classList.toggle('signed-out',role<0)
 if(role<0)return login()
 const buying=page==='Marketplace'&&groups.Marketplace.slice(0,4).includes(tab)
 const links=role===3?groups.Marketplace.slice(0,4):role===2?['Warehouse']:Object.keys(nav).filter(k=>k==='Overview'||groups[k]?.some(visible))
 $('header').innerHTML=`<div class="wrap">${brand}<nav>${links.map(k=>btn(role===3?'go:Marketplace:'+k:'go:'+k,icon(nav[k]||({Market:'store','My bids':'gavel','My deals':'handshake',Requirements:'file-text'})[k])+k,k===(role===3?tab:page)?'selected':'')).join('')}</nav><div class="tools">${buying?btn('watch',icon('eye',20),'round','Crop watches')+btn('yard',icon('warehouse',20),'round','My warehouse'):btn('search',icon('search',20),'round','Search records')+btn('queue',icon('bell',20)+(pending().length?'<i></i>':''),'round','Notifications')}${btn('profile',`<b>${esc(initials())}</b>${icon('chevron-down',15)}`,'profile',roles[role])}</div></div>`
 if(buying){marketPage();footer();return}
 let range=page==='Overview'||['Deals','Clusters','Trade report','Settlements','Ledger'].includes(tab)
 main.innerHTML=`<div class="line title"><div><small>${roles[role]} · ${role===1?'Keregodu FPO · ':''}Demo workspace</small><h1>${page==='Overview'?'Marketplace overview':page}</h1></div><div class="tools">${range?`<label class="pill">${icon('calendar-days')}<select aria-label="Date range" id="range">${[7,14,30].map(n=>`<option value="${n}" ${n===days?'selected':''}>Last ${n} days</option>`).join('')}</select>${icon('chevron-down',15)}</label>`:''}${btn('export',icon('download')+'Export'+(page==='Overview'?' report':''),'primary')}</div></div><div class="enter">${page==='Overview'?overview():listing()}</div>`
 document.querySelector('nav .selected')?.scrollIntoView({block:'nearest',inline:'center'})
 if($('#range'))$('#range').onchange=e=>{days=+e.target.value;render()}
 if(page==='Overview')chart();else bindList()
 footer()
}
function footer(){
 main.insertAdjacentHTML('beforeend','<footer class="sitefoot"><a href="/admin">Team admin</a>'+btn('register','Register as a buyer')+btn('privacy','Privacy')+btn('terms','Terms')+'</footer>')
}
function overview(){
 let deals=rows('Deals'),prev=db.Deals.filter(r=>r.day>=days&&r.day<days*2&&(!role||r.place===yards[0]))
 let metrics=[['Trade value','banknote',a=>sum(a,'amount'),n=>'₹'+(n/100000).toFixed(2)+' L'],['Volume traded','wheat',a=>sum(a,'qty'),n=>n.toLocaleString('en-IN')+' <em>qtl</em>'],['Total deals','handshake',a=>a.length,String],['Completed pickups','warehouse',a=>a.filter(r=>r.status==='Picked up').length,String]]
 let parts=crops.map(name=>sum(deals.filter(r=>r.name===name),'qty')),total=sum(deals,'qty'),offset=0
 let colors=['#654D3E','#8D9059','#C5C598','#F5EECD','#ad927e']
 return `<section class="metrics">${metrics.map(([label,ic,calc,fmt],i)=>{
 let value=calc(deals),delta=(value/calc(prev)-1)*100
 return `<article>${landscape(i)}<div>${icon(ic)}${label}</div><strong>${fmt(value)}</strong><small>${delta===0?'—':icon(delta<0?'arrow-down-right':'arrow-up-right',15)}${Math.abs(delta).toFixed(1)}% <span>vs prior ${days}d</span></small></article>`
 }).join('')}</section>
 <section class="grid"><article><div class="line"><h2>Trade volume</h2><label class="pill mini"><select id="period" aria-label="Chart interval">${options(['Daily','Weekly'],period)}</select>${icon('chevron-down',14)}</label></div>
 <div class="legend"><span>Traded (qtl)</span><span>Previous period</span></div><div id="plot"></div></article>
 <article><div class="line"><h2>Crop distribution</h2>${btn('go:Reports:Trade report',icon('arrow-up-right'),'round','Open trade report')}</div>
 <div class="distribution"><div class="ring"><svg viewBox="0 0 120 120">${parts.map((v,i)=>{
 let pct=v/total*100,start=offset;offset+=pct
 return `<circle cx="60" cy="60" r="49" pathLength="100" fill="none" stroke="${colors[i]}" stroke-width="17" stroke-dasharray="${Math.max(0,pct-.65)} 100" stroke-dashoffset="-${start}" transform="rotate(-90 60 60)"><title>${crops[i]} · ${v} qtl</title></circle>`
 }).join('')}</svg><div><strong>${total.toLocaleString('en-IN')}</strong><small>Total qtl</small></div></div>
 <div class="key">${parts.map((v,i)=>btn('crop:'+i,`<i style="background:${colors[i]}"></i>${crops[i]}<b>${(v/total*100).toFixed(1)}%</b>`)).join('')}</div></div></article></section>
 <section class="grid"><article><div class="line"><h2>Recent deals</h2>${btn('go:Marketplace:Deals','View all '+icon('arrow-right',16),'link')}</div>${table('Deals',deals.slice(0,5),true)}</article>
 <article><div class="line"><h2>Needs attention <sup>${pending().length}</sup></h2>${btn('queue','View all '+icon('arrow-right',16),'link')}</div><div class="tasks">${queue()}</div></article></section>`
}
function chart(){
 $('#period').onchange=e=>{period=e.target.value;chart()}
 const step=period==='Daily'?1:7
 const bins=Array.from({length:Math.ceil(days/step)},(_,i)=>i*step).reverse()
 const values=shift=>bins.map(d=>sum(db.Deals.filter(r=>(!role||r.place===yards[0])&&r.day>=shift+d&&r.day<shift+Math.min(days,d+step)),'qty'))
 const a=values(0),b=values(days),top=Math.ceil(Math.max(...a,...b)/400)*400
 let width=Math.max(260,$('#plot').clientWidth),x=i=>40+(width-66)*(bins.length===1?.5:i/(bins.length-1)),y=n=>187-n/top*168
 function path(arr){
 return arr.map((n,i)=>i?`C${(x(i)+x(i-1))/2} ${y(arr[i-1])} ${(x(i)+x(i-1))/2} ${y(n)} ${x(i)} ${y(n)}`:`M${x(0)} ${y(n)}`).join(' ')
 }
 $('#plot').innerHTML=`<svg width="100%" height="222" role="img" aria-label="Traded quintals against previous period"><defs><linearGradient id="shade" x2="0" y2="1"><stop stop-color="#8d9059" stop-opacity=".38"/><stop offset="1" stop-color="#c5c598" stop-opacity=".04"/></linearGradient></defs>
 ${repeat(5,i=>`<text x="0" y="${y(i*top/4)+4}">${i*top/4}</text><path d="M40 ${y(i*top/4)}H${width-20}" stroke="#eeeae3" stroke-dasharray="4 4"/>`)}
 <path d="${path(a)}L${x(a.length-1)} 187H${x(0)}Z" fill="url(#shade)"/>
 <path d="${path(b)}" fill="none" stroke="#997968" stroke-width="2" stroke-dasharray="6 5"/>
 <path class="draw" pathLength="1" d="${path(a)}" fill="none" stroke="#85894e" stroke-width="3"/>
 ${bins.map((d,i)=>`<g tabindex="0" data-index="${i}" aria-label="${date(d)}, ${a[i]} quintals, previous ${b[i]}">${i%Math.ceil(bins.length/(width<460?4:8))===0?`<text x="${x(i)}" y="215" text-anchor="middle">${date(d)}</text>`:''}<circle cx="${x(i)}" cy="${y(b[i])}" r="${bins.length===1?4:0}" fill="#654d3e"/><circle cx="${x(i)}" cy="${y(a[i])}" r="${bins.length<10?4:2}" fill="#8d9059" stroke="white" stroke-width="2"/><rect x="${x(i)-Math.min(26,width/bins.length/2)}" y="0" width="${Math.min(52,width/bins.length)}" height="190" fill="transparent"/></g>`).join('')}</svg><output hidden></output>`
 let tip=$('output')
 document.querySelectorAll('[data-index]').forEach(g=>{
 let i=+g.dataset.index
 g.onmouseenter=g.onfocus=g.onclick=()=>{tip.hidden=false;tip.style.left=Math.max(0,Math.min(width-155,x(i)-75))+'px';tip.innerHTML=date(bins[i])+' · '+a[i]+' qtl<br>Previous · '+b[i]+' qtl'}
 g.onmouseleave=g.onblur=()=>tip.hidden=true
 })
}
window.onresize=()=>{if($('#plot'))chart()}
const labels={name:'Name',place:'Location',status:'Status',qty:'Quantity',amount:'Value',price:'₹ / qtl',id:'ID',day:'Date'}
function format(k,x){return esc(k==='day'?date(x):k==='amount'?money(x):k==='qty'?x+' qtl':x)}
function rowAction(k,r){
 if(k==='Ledger')return ref('Deals',db.Deals.find(d=>d.id===r.name))
 return db[k]?ref(k,r):'report:'+esc(r.name)
}
function table(k,a,compact=false){
 if(!a.length)return '<p>No matching records.</p>'
 let fields=compact?['id','name','Buyer','amount','status']:k==='Deals'?['id','name','Buyer','qty','amount','status']:Object.keys(a[0]).slice(0,7)
 return `<div class="scroll"><table><thead><tr>${fields.map(f=>`<th>${f==='name'&&['Deals','Prices','Demand','Clusters','Trade report','Warehouse'].includes(k)?'Crop':labels[f]||f}</th>`).join('')}<th></th></tr></thead><tbody>${a.map(r=>`<tr data-do="${rowAction(k,r)}">${fields.map(f=>`<td>${f==='status'?`<span class="badge ${['Picked up','Active','Approved','Paid','Completed','Published'].includes(r[f])?'good':''}">${esc(r[f])}</span>`:format(f,r[f]??'—')}</td>`).join('')}<td>${btn(rowAction(k,r),icon('chevron-right',16),'arrow','View details')}</td></tr>`).join('')}</tbody></table></div>`
}
const editable=['Farmers','Agents','Collection points','Partners','Buyers','Prices']
function listing(){
 let tabs=groups[page]?.filter(visible)||[], statuses=[...new Set(rows(tab).map(r=>r.status).filter(Boolean))]
 return `<div class="tabs">${tabs.map(t=>btn('go:'+page+':'+t,t,tab===t?'selected':'')).join('')}</div><article><div class="line filters"><label class="pill">${icon('search')}<input id="filter" placeholder="Search ${tab.toLowerCase()}" value="${esc(query)}"></label>${statuses.length?`<select id="status" aria-label="Filter by status">${options(['All statuses',...statuses],filter)}</select>`:''}${editable.includes(tab)?btn('new',icon('plus')+'Add record','primary'):''}</div><div id="results"></div></article>`
}
function matches(r,q){return Object.entries(r).some(([k,x])=>format(k,x).toLowerCase().includes(q.trim().toLowerCase()))}
function filtered(){return rows(tab).filter(r=>(!filter||r.status===filter)&&matches(r,query))}
function bindList(){
 const update=()=>$('#results').innerHTML=table(tab,filtered())
 $('#filter').oninput=e=>{query=e.target.value;update()}
 if($('#status'))$('#status').onchange=e=>{filter=e.target.selectedIndex?e.target.value:'';update()}
 update()
}

function detail(k,index){
 let r=db[k][index]
 if(k==='Clusters'&&role===0&&db.market.some(c=>c.id===r.id)){
 clearMarket();selectedLot=r.id;go('Marketplace','Market');return
 }
 let next=({Buyers:r.status==='Approved'?'Suspend':'Approve',Requests:'Resolve',Disputes:'Resolve',Settlements:'Record payout',Warehouse:r.status==='Booked'?'Deposit':'Release',Farmers:r.status==='Active'?'Deactivate':'Activate',Agents:r.status==='Active'?'Deactivate':'Activate','Collection points':r.status==='Active'?'Deactivate':'Activate',Partners:r.status==='Active'?'Deactivate':'Activate'})[k]
 if(['Resolved','Paid','Released'].includes(r.status)||role===1&&k==='Settlements'&&r.status!=='Due')next=''
 pop(k,`<dl>${Object.entries(r).map(([f,x])=>`<dt>${labels[f]||f}</dt><dd>${format(f,x)}</dd>`).join('')}</dl>${next?btn('change:'+k+':'+index+':'+next,next,'primary'):''} ${editable.includes(k)?btn('edit:'+k+':'+index,'Edit record','pill'):''}`)
}
function form(title,fields,done){
 pop(title,`<form>${fields.map(([label,value,type])=>`<label>${esc(label)}${Array.isArray(value)?`<select>${options(value,type)}</select>`:`<input required maxlength="70" type="${type||'text'}" ${type==='number'?'min="1"':'pattern=".*\\S.*"'} value="${esc(value||'')}">`}</label>`).join('')}<button class="primary">Confirm</button></form>`)
 modal.querySelector('form').onsubmit=e=>{e.preventDefault();done([...e.target.querySelectorAll('input,select')].map(x=>x.value.trim()))}
}
function edit(index,tabOverride=tab){
 const tab=tabOverride
 const r=db[tab][index],extra=({Prices:'₹ per qtl',Farmers:'Language',Partners:'Type',Buyers:'License'})[tab]
 let fields=[['Name',r?.name]]
 if(tab!=='Prices')fields.push(['Location',role===1?[yards[0]]:yards,r?.place])
 if(extra)fields.push([extra,r?.[extra],tab==='Prices'?'number':'text'])
 form(r?'Edit record':'Add record',fields,([name,place,value])=>{
 let item=r||{status:tab==='Buyers'?'Pending':tab==='Prices'?'Published':'Active'}
 item.name=name;item.place=tab==='Prices'?'Mandya':place
 if(extra)item[extra]=tab==='Prices'?Number(place):value
 if(tab==='Prices')item.Date=date(0)
 if(tab==='Collection points')item.FPO=place+' FPO'
 if(!r)db[tab].unshift(item)
 save(name+(r?' updated':' added'))
 })
}
function change(k,index,action){
 let r=db[k][index],target=({Approve:'Approved',Suspend:'Suspended',Resolve:'Resolved','Record payout':'Paid',Deposit:'Deposited',Release:'Released',Activate:'Active',Deactivate:'Inactive'})[action]
 let field=({Resolve:'Resolution','Record payout':'Payment reference',Deposit:'Receipt'})[action]
 form(action+' · '+r.name,field?[[field,'']]:[],([value])=>{
 if(field)r[field]=value
 r.status=target
 if(k==='Disputes'){let d=db.Deals.find(x=>x.id===r.Reference);if(d)d.status='Confirmed'}
 filter='';save(r.name+' · '+target)
 })
}
function download(){
 let a=page==='Overview'?summary():filtered()
 if(!a.length)return notify('No matching rows to export')
 let fields=[...new Set(a.flatMap(Object.keys))]
 const quote=v=>'"'+String(v).replace(/^[=+@-]/,"'$&").replaceAll('"','""')+'"'
 const csv=[fields,...a.map(r=>fields.map(k=>k==='day'?date(r[k]):r[k]??''))].map(row=>row.map(quote).join(',')).join('\r\n')
 let link=document.createElement('a')
 link.href=URL.createObjectURL(new Blob(['\ufeff'+csv],{type:'text/csv'}));link.download='Demo-'+page+'-'+tab+'.csv';link.click();setTimeout(()=>URL.revokeObjectURL(link.href),1000)
}
function account(){
 return JSON.parse(localStorage.getItem('annaProfile:'+role)||'null')||
 {name:'',org:['Annadata Dhwani','Keregodu FPO','','Malnad Foods'][role],email:'',location:'',type:'Wholesale buyer'}
}
function initials(){
 const name=account().name
 return name?name.split(/\s+/).slice(0,2).map(part=>part[0]).join('').toUpperCase():['AD','FM','WO','WB'][role]
}
function profile(){
 const user=account()
 const input=(key,title,type='text')=>`<label>${title}<input name="${key}" type="${type}" maxlength="70" value="${esc(user[key])}"></label>`
 pop('My profile',`<p>${roles[role]} · Demo account</p>
 <form id="account">
 ${input('name','Display name')}
 ${input('org','Organisation')}
 ${role===3?'<label>Business type<select name="type">'+options(['Wholesale buyer','Distributor','Retailer','Processor','Exporter','Other'],user.type)+'</select></label>':''}
 ${input('location','City or district')}
 ${input('email','Work email','email')}
 <small>Use sample details. Saved only in this browser for this role.</small>
 <button class="primary">Save profile</button>
 </form>
 <label class="task">${icon('activity')}Motion<input type="checkbox" role="switch" id="motion" ${localStorage.annaMotion==='off'?'':'checked'}></label>
 ${btn('role:-1',icon('log-out')+'Sign out or switch role','task')}`)
 $('#account').onsubmit=e=>{
 e.preventDefault()
 for(const [key,value] of new FormData(e.target))user[key]=value.trim()
 localStorage.setItem('annaProfile:'+role,JSON.stringify(user))
 $('.profile b').textContent=initials()
 if($('#buyer-org'))$('#buyer-org').textContent=user.org||roles[role]
 modal.close()
 notify('Profile saved')
 }
 $('#motion').onchange=e=>{
 localStorage.annaMotion=e.target.checked?'on':'off'
 document.body.classList.toggle('still',!e.target.checked)
 }
}
function login(){
 $('header').innerHTML=''
 main.innerHTML=`<section class="signin enter">${brand}<article class="login">${landscape(0)}<h1>Sign in</h1><a class="team-link" href="/login">Team sign in</a><a class="team-link" href="/admin">Admin · Review buyer requests</a><p>Offline demo accounts below save changes in this browser only.</p>${roles.map((r,i)=>btn('role:'+i,icon(['user-round','users','warehouse','store'][i])+r+icon('arrow-right'),'task')).join('')}</article></section>`
 footer()
}
function search(){
 pop('Search workspace','<input type="search" id="find" autofocus placeholder="Search by crop, name or ID"><div id="hits"></div>')
 $('#find').oninput=e=>{
 let q=e.target.value
 $('#hits').innerHTML=allowed[role].filter(k=>db[k]).flatMap(k=>rows(k).filter(r=>matches(r,q)).map(r=>btn(ref(k,r),esc(r.name)+' · '+k+' · '+esc(r.id||r.place),'task'))).slice(0,25).join('')||'<p>No results in the selected period.</p>'
 }
}
document.onclick=e=>{
 let control=e.target.closest('[data-do]')
 if(!control)return
 let [action,k,i,a]=control.dataset.do.split(':')
 if(handleMarket(action,k,i))return
 switch(action){
 case 'go':return go(k,i)
 case 'detail':return detail(k,i)
 case 'change':return change(k,i,a)
 case 'new':return edit()
 case 'edit':return edit(i,k)
 case 'close':return modal.close()
 case 'search':return search()
 case 'queue':return pop('Needs attention',queue())
 case 'export':return download()
 case 'crop':case 'report':
 go('Trading','Deals');$('#filter').value=action==='crop'?crops[k]:k;return $('#filter').dispatchEvent(new Event('input'))

 case 'profile':return profile()
 case 'role':clearMarket();location.hash=k==='-1'?'login':'';role=Number(k);sessionStorage.annaRole=role;return go(role===3?'Marketplace':role===2?'Warehouse':'Overview')
 }
}
go(role===3?'Marketplace':role===2?'Warehouse':'Overview')

