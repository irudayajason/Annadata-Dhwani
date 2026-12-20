const $=s=>document.querySelector(s), main=$('main'), modal=$('dialog')
const icon=(name,size=18)=>`<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${(icons[name]||[]).map(([tag,attrs])=>`<${tag} ${Object.entries(attrs).map(([k,v])=>k+'="'+v+'"').join(' ')}/>`).join('')}</svg>`
const esc=x=>String(x).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('"','&quot;')
const btn=(act,label,cls='',title='')=>`<button type="button" data-do="${act}" class="${cls}" ${title?'aria-label="'+title+'" title="'+title+'"':''}>${label}</button>`
const money=n=>'₹'+n.toLocaleString('en-IN'), sum=(a,key)=>a.reduce((s,r)=>s+r[key],0)
let crops=['Ragi','Paddy','Maize','Groundnut','Jowar'], yards=['Keregodu','Hosahalli','Mysuru'], buyers=['Malnad Foods','Kaveri Mills','Nandi Grains','Deccan Produce']
const date=d=>new Date(Date.now()-d*86400000).toLocaleDateString('en-GB',{day:'numeric',month:'short'})
const roles=['Administrator','FPO manager','Warehouse operator','Wholesale buyer']
const groups={Marketplace:['Market','My bids','My deals','Requirements'],Trading:['Listings','Deals','Clusters','Demand','Prices'],Network:['Farmers','Buyers','Agents','Collection points','Partners'],Operations:['Requests','Calls','Disputes','Activity'],Reports:['Trade report','Ledger','Settlements']}
const nav={Overview:'layout-grid',Marketplace:'store',Trading:'scale',Network:'users',Operations:'activity',Reports:'chart-no-axes-combined',Warehouse:'warehouse'}
const allowed=[Object.values(groups).flat(),['Listings','Deals','Clusters','Demand','Farmers','Agents','Collection points','Trade report','Settlements'],['Warehouse'],groups.Marketplace.slice(0,4)]
function blank(){return {Listings:[],Deals:[],Clusters:[],Demand:[],Prices:[],Farmers:[],Buyers:[],Agents:[],'Collection points':[],Partners:[],Requests:[],Calls:[],Disputes:[],Activity:[],Warehouse:[],Settlements:[],market:[],offers:[],needs:[],watches:[]}}
let db=blank(),loading=false
let role=location.hash==='#login'||!token.get()?-1:Number(sessionStorage.getItem('annaRole')??-1),page='Overview',tab='',days=7,filter='',query='',period='Daily',timer
const visible=k=>allowed[role]?.includes(k)
function rows(k){
 if(k==='Trade report')return summary()
 if(k==='Ledger')return rows('Deals').map(r=>({name:r.id,place:r.place,status:r.status==='Picked up'?'Recorded':'Pending',Gross:money(r.amount),'Platform fee':money(r.amount*.015)}))
 return (db[k]||[]).filter(r=>r.day==null||r.day<days)
}
function summary(){
 let deals=rows('Deals')
 return crops.map(name=>{let a=deals.filter(r=>r.name===name);return {name,Deals:a.length,Volume:sum(a,'qty')+' qtl',Value:money(sum(a,'amount'))}})
}
function notify(msg){
 $('#toast').innerHTML=icon('check')+esc(msg);$('#toast').className='on';clearTimeout(timer);timer=setTimeout(()=>$('#toast').className='',2600)
}
async function save(msg){
 if(modal.open)modal.close()
 notify(msg)
 await refresh(true)
}
async function refresh(force){
 if(role<0||loading)return
 if(!force&&(modal.open||document.activeElement?.matches('input,select,textarea')))return
 loading=true
 try{const next=await loadLive(role);db=next;if(db.crops.length)crops=db.crops;render()}
 catch(e){if(e.status===401||e.status===403){token.set(null);role=-1;render();notify('Please sign in again')}else notify(say(e))}
 finally{loading=false}
}
// one action against the server: shows the outcome and reloads the live records
async function act(promise,msg){
 try{await promise;await save(msg)}catch(e){notify(say(e))}
}
setInterval(()=>{if(!document.hidden)refresh(false)},20000)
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
 if(marketMap){marketMap.remove();marketMap=null}
 document.body.classList.toggle('still',localStorage.annaMotion==='off')
 document.body.classList.toggle('signed-out',role<0)
 if(role<0)return login()
 const buying=page==='Marketplace'&&groups.Marketplace.slice(0,4).includes(tab)
 const links=role===3?groups.Marketplace.slice(0,4):role===2?['Warehouse']:Object.keys(nav).filter(k=>k==='Overview'||groups[k]?.some(visible))
 $('header').innerHTML=`<div class="wrap">${brand}<nav>${links.map(k=>btn(role===3?'go:Marketplace:'+k:'go:'+k,icon(nav[k]||({Market:'store','My bids':'gavel','My deals':'handshake',Requirements:'file-text'})[k])+k,k===(role===3?tab:page)?'selected':'')).join('')}</nav><div class="tools">${buying?btn('watch',icon('eye',20),'round','Crop watches')+btn('yard',icon('warehouse',20),'round','My warehouse'):btn('search',icon('search',20),'round','Search records')+btn('queue',icon('bell',20)+(pending().length?'<i></i>':''),'round','Notifications')}${btn('profile',`<b>${esc(initials())}</b>${icon('chevron-down',15)}`,'profile',roles[role])}</div></div>`
 if(buying){marketPage();footer();return}
 let range=page==='Overview'||['Listings','Deals','Clusters','Trade report','Settlements','Ledger'].includes(tab)
 main.innerHTML=`<div class="line title"><div><small>${roles[role]} · ${db.org?esc(db.org)+' · ':''}Live workspace</small><h1>${page==='Overview'?'Marketplace overview':page}</h1></div><div class="tools">${range?`<label class="pill">${icon('calendar-days')}<select aria-label="Date range" id="range">${[7,14,30].map(n=>`<option value="${n}" ${n===days?'selected':''}>Last ${n} days</option>`).join('')}</select>${icon('chevron-down',15)}</label>`:''}${btn('export',icon('download')+'Export'+(page==='Overview'?' report':''),'primary')}</div></div><div class="enter">${page==='Overview'?overview():listing()}</div>`
 document.querySelector('nav .selected')?.scrollIntoView({block:'nearest',inline:'center'})
 if($('#range'))$('#range').onchange=e=>{days=+e.target.value;render()}
 if(page==='Overview')chart();else bindList()
 footer()
}
function footer(){
 main.insertAdjacentHTML('beforeend','<footer class="sitefoot"><a href="#team" data-do="team">Team sign in</a><a href="#apps" data-do="apps">Android apps and phone line</a><a href="#register" data-do="register">Register as a buyer</a><a href="#privacy" data-do="privacy">Privacy</a><a href="#terms" data-do="terms">Terms</a><a href="#creds" data-do="creds" class="credlink">Sign-in credentials</a></footer>')
}
function overview(){
 let deals=rows('Deals'),prev=db.Deals.filter(r=>r.day>=days&&r.day<days*2)
 let metrics=[['Trade value','banknote',a=>sum(a,'amount'),n=>'₹'+(n/100000).toFixed(2)+' L'],['Volume traded','wheat',a=>sum(a,'qty'),n=>n.toLocaleString('en-IN')+' <em>qtl</em>'],['Total deals','handshake',a=>a.length,String],['Completed pickups','warehouse',a=>a.filter(r=>r.status==='Picked up').length,String]]
 let parts=crops.map(name=>sum(deals.filter(r=>r.name===name),'qty')),total=sum(deals,'qty')||0,offset=0
 let colors=['#654D3E','#8D9059','#C5C598','#F5EECD','#ad927e']
 return `<section class="metrics">${metrics.map(([label,ic,calc,fmt],i)=>{
 let value=calc(deals),before=calc(prev),delta=before?(value/before-1)*100:0
 return `<article>${landscape(i)}<div>${icon(ic)}${label}</div><strong>${fmt(value)}</strong><small>${delta===0?'—':icon(delta<0?'arrow-down-right':'arrow-up-right',15)}${Math.abs(delta).toFixed(1)}% <span>vs prior ${days}d</span></small></article>`
 }).join('')}</section>
 <section class="grid"><article><div class="line"><h2>Trade volume</h2><label class="pill mini"><select id="period" aria-label="Chart interval">${options(['Daily','Weekly'],period)}</select>${icon('chevron-down',14)}</label></div>
 <div class="legend"><span>Traded (qtl)</span><span>Previous period</span></div><div id="plot"></div></article>
 <article><div class="line"><h2>Crop distribution</h2>${btn('go:Reports:Trade report',icon('arrow-up-right'),'round','Open trade report')}</div>
 <div class="distribution"><div class="ring"><svg viewBox="0 0 120 120">${parts.map((v,i)=>{
 let pct=total?v/total*100:0,start=offset;offset+=pct
 return `<circle cx="60" cy="60" r="49" pathLength="100" fill="none" stroke="${colors[i]}" stroke-width="17" stroke-dasharray="${Math.max(0,pct-.65)} 100" stroke-dashoffset="-${start}" transform="rotate(-90 60 60)"><title>${crops[i]} · ${v} qtl</title></circle>`
 }).join('')}</svg><div><strong>${total.toLocaleString('en-IN')}</strong><small>Total qtl</small></div></div>
 <div class="key">${parts.map((v,i)=>btn('crop:'+i,`<i style="background:${colors[i]}"></i>${crops[i]}<b>${(total?v/total*100:0).toFixed(1)}%</b>`)).join('')}</div></div></article></section>
 <section class="grid"><article><div class="line"><h2>Recent deals</h2>${btn('go:Marketplace:Deals','View all '+icon('arrow-right',16),'link')}</div>${table('Deals',deals.slice(0,5),true)}</article>
 <article><div class="line"><h2>Needs attention <sup>${pending().length}</sup></h2>${btn('queue','View all '+icon('arrow-right',16),'link')}</div><div class="tasks">${queue()}</div></article></section>`
}
function chart(){
 $('#period').onchange=e=>{period=e.target.value;chart()}
 const step=period==='Daily'?1:7
 const bins=Array.from({length:Math.ceil(days/step)},(_,i)=>i*step).reverse()
 const values=shift=>bins.map(d=>sum(db.Deals.filter(r=>r.day>=shift+d&&r.day<shift+Math.min(days,d+step)),'qty'))
 const a=values(0),b=values(days),top=Math.ceil(Math.max(...a,...b)/400)*400||400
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
 let fields=compact?['id','name','Buyer','amount','status']:k==='Deals'?['id','name','Buyer','qty','amount','status']:Object.keys(a[0]).filter(f=>f[0]!=='_'&&f!=='day').slice(0,7)
 return `<div class="scroll"><table><thead><tr>${fields.map(f=>`<th>${f==='name'&&['Listings','Deals','Prices','Demand','Clusters','Trade report','Warehouse'].includes(k)?'Crop':f==='id'&&k==='Listings'?'Listing no.':labels[f]||f}</th>`).join('')}<th></th></tr></thead><tbody>${a.map(r=>`<tr data-do="${rowAction(k,r)}">${fields.map(f=>`<td>${f==='status'?`<span class="badge ${['Picked up','Active','Approved','Paid','Completed','Published'].includes(r[f])?'good':''}">${esc(r[f])}</span>`:format(f,r[f]??'—')}</td>`).join('')}<td>${btn(rowAction(k,r),icon('chevron-right',16),'arrow','View details')}</td></tr>`).join('')}</tbody></table></div>`
}
const editable=['Farmers','Prices']
function listing(){
 let tabs=groups[page]?.filter(visible)||[], statuses=[...new Set(rows(tab).map(r=>r.status).filter(Boolean))]
 return `<div class="tabs">${tabs.map(t=>btn('go:'+page+':'+t,t,tab===t?'selected':'')).join('')}</div><article><div class="line filters"><label class="pill">${icon('search')}<input id="filter" placeholder="Search ${tab.toLowerCase()}" value="${esc(query)}"></label>${statuses.length?`<select id="status" aria-label="Filter by status">${options(['All statuses',...statuses],filter)}</select>`:''}${editable.includes(tab)&&role===0?btn('new',icon('plus')+(tab==='Farmers'?'Add farmer':'Add price'),'primary'):''}</div><div id="results"></div></article>`
}
function matches(r,q){return Object.entries(r).filter(([k])=>k[0]!=='_').some(([k,x])=>format(k,x).toLowerCase().includes(q.trim().toLowerCase()))}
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
 if(k==='Requests'&&r.Buyer){go('Network','Buyers');return}
 let next=role===0?({Buyers:r.status==='Approved'?'Suspend':'Approve',Disputes:'Resolve',Farmers:r.status==='Active'?'Deactivate':'Activate',Agents:r.status==='Active'?'Deactivate':'Activate'})[k]
  :role===1?({Settlements:r.status==='Due'?'Record payout':''})[k]
  :role===2?({Warehouse:r.status==='Booked'?'Deposit':r.status==='Deposited'?'Release':''})[k]:''
 if(['Resolved','Paid','Released'].includes(r.status))next=''
 pop(k,`<dl>${Object.entries(r).filter(([f])=>f[0]!=='_').map(([f,x])=>`<dt>${labels[f]||f}</dt><dd>${format(f,x)}</dd>`).join('')}</dl>${next?btn('change:'+k+':'+index+':'+next,next,'primary'):''} ${editable.includes(k)&&role===0&&k==='Prices'?btn('edit:'+k+':'+index,'Edit record','pill'):''}`)
}
function form(title,fields,done){
 pop(title,`<form>${fields.map(([label,value,type])=>`<label>${esc(label)}${Array.isArray(value)?`<select>${options(value,type)}</select>`:`<input required maxlength="70" type="${type||'text'}" ${type==='number'?'min="1"':'pattern=".*\\S.*"'} value="${esc(value||'')}">`}</label>`).join('')}<button class="primary">Confirm</button></form>`)
 modal.querySelector('form').onsubmit=e=>{e.preventDefault();done([...e.target.querySelectorAll('input,select')].map(x=>x.value.trim()))}
}
function edit(index,tabOverride=tab){
 const tab=tabOverride, r=index==null?null:db[tab][index]
 if(tab==='Farmers'){
  const points=db['Collection points']
  pop('Add farmer',`<p>Registered numbers hear the full farmer menu when they call ${IVR.label}.</p><form id="addFarmer"><label>Name<input name="name" required maxlength="70"></label><label>Mobile number<input name="phone" type="tel" required placeholder="+91 98xxxxxxxx" pattern="[+0-9 ]{10,16}"></label><label>Village<input name="village" required maxlength="70"></label><label>Collection point<select name="point">${points.map((p,i)=>`<option value="${i}">${esc(p.name)}</option>`).join('')}</select></label><button class="primary">Add farmer</button></form>`)
  $('#addFarmer').onsubmit=async e=>{
   e.preventDefault()
   const f=Object.fromEntries(new FormData(e.target)),p=points[+f.point]
   const q=v=>'"'+String(v).replaceAll('"','""')+'"'
   const csv='phone,name,village,lat,lon,fpo_name\n'+[f.phone.replace(/\s/g,''),f.name.trim(),f.village.trim(),p.Latitude,p.Longitude,p._fpo].map(q).join(',')
   try{
    const res=await post('/api/admin/farmers/import',{csv,apply:true})
    const bad=(res.rows||res.results||[]).find(x=>x.ok===false)
    if(bad)return notify((bad.errors||['Not saved']).join(', '))
    await save(f.name.trim()+' added')
   }catch(err){notify(say(err))}
  }
  return
 }
 if(tab==='Prices'){
  form(r?'Edit price · '+r.name:'Add price',[...(r?[]:[['Crop',[...new Set(db.Prices.map(x=>x.name))],'']]),['₹ per qtl (modal price)',r?.['₹ per qtl']||'','number']],(vals)=>{
   const [a,b]=vals, x=r||db.Prices.find(p=>p.name===a)
   act(post('/api/admin/prices/manual',{district_code:x._district,crop_code:x._crop,modal_price:Number(r?a:b),source_note:'Dashboard entry'}),x.name+' price updated')
  })
 }
}
function change(k,index,action){
 const r=db[k][index]
 const run={
  Approve:()=>post('/api/admin/buyers/'+r._id+(r.status==='Suspended'?'/reinstate':'/approve')),
  Suspend:()=>post('/api/admin/buyers/'+r._id+'/suspend',{note:'Suspended from dashboard'}),
  Activate:()=>post(k==='Farmers'?'/api/admin/farmers/'+r._id+'/unblock':'/api/admin/agents/'+r._id+'/activate'),
  Deactivate:()=>post(k==='Farmers'?'/api/admin/farmers/'+r._id+'/block':'/api/admin/agents/'+r._id+'/deactivate'),
  Release:()=>post('/api/warehouse/lots/'+r._id+'/release'),
 }
 if(run[action]){
  pop(action+' · '+r.name,`<p>This change is saved on the live server and recorded in the audit trail.</p>${btn('confirm','Confirm','primary')}`)
  modal.querySelector('[data-do="confirm"]').onclick=()=>act(run[action](),r.name+' · '+action.toLowerCase()+'d')
  return
 }
 if(action==='Resolve')return form('Resolve · '+r.name,[['Outcome',['Deal stands (picked up)','Cancel the deal'],'']],([o])=>act(post('/api/admin/deals/'+r._deal+'/resolve',{outcome:o.startsWith('Deal')?'PICKED_UP':'CANCELLED'}),'Dispute resolved'))
 if(action==='Record payout')return form('Record payout · '+r.name,[['Payment reference','']],([ref])=>act(post('/api/fpo/settlements/'+r._deal+'/lots/'+r._lot+'/paid',{reference:ref}),'Payout recorded'))
 if(action==='Deposit')return form('Deposit · '+r.name,[['Quantity (qtl)',parseFloat(r.Quantity)||'','number'],['Grade',['A','B','C'],'B'],['Receipt number','']],([qty,grade,receipt])=>act(post('/api/warehouse/lots/'+r._id+'/deposit',{qty_qtl:Number(qty),grade,receipt_no:receipt}),'Lot deposited'))
}
function download(){
 let a=page==='Overview'?summary():filtered()
 if(!a.length)return notify('No matching rows to export')
 let fields=[...new Set(a.flatMap(Object.keys))]
 const quote=v=>'"'+String(v).replace(/^[=+@-]/,"'$&").replaceAll('"','""')+'"'
 const csv=[fields,...a.map(r=>fields.map(k=>k==='day'?date(r[k]):r[k]??''))].map(row=>row.map(quote).join(',')).join('\r\n')
 let link=document.createElement('a')
 link.href=URL.createObjectURL(new Blob(['\ufeff'+csv],{type:'text/csv'}));link.download='Annadata-'+page+'-'+tab+'.csv';link.click();setTimeout(()=>URL.revokeObjectURL(link.href),1000)
}
function account(){
 return JSON.parse(localStorage.getItem('annaProfile:'+role)||'null')||
 {name:'',org:db.org||['Annadata Dhwani','FPO','Warehouse','Wholesale buyer'][role],email:(()=>{try{return sessionStorage.annaEmail||''}catch{return ''}})(),location:'',type:'Wholesale buyer'}
}
function initials(){
 const name=account().name
 return name?name.split(/\s+/).slice(0,2).map(part=>part[0]).join('').toUpperCase():['AD','FM','WO','WB'][role]
}
function profile(){
 const user=account()
 const input=(key,title,type='text')=>`<label>${title}<input name="${key}" type="${type}" maxlength="70" value="${esc(user[key])}"></label>`
 pop('My profile',`<p>${roles[role]} · Signed in to the live server${db.manager?' as '+esc(db.manager):''}</p>
 <form id="account">
 ${input('name','Display name')}
 ${input('org','Organisation')}
 ${role===3?'<label>Business type<select name="type">'+options(['Wholesale buyer','Distributor','Retailer','Processor','Exporter','Other'],user.type)+'</select></label>':''}
 ${input('location','City or district')}
 ${input('email','Work email','email')}
 <small>Display details are kept in this browser. Records you change are saved on the server.</small>
 <button class="primary">Save profile</button>
 </form>
 <label class="task">${icon('activity')}Motion<input type="checkbox" role="switch" id="motion" ${localStorage.annaMotion==='off'?'':'checked'}></label>
 ${role===0||role===1?btn('drivers',icon('users')+'Local drivers and rates','task'):''}${btn('apps',icon('download')+'Android apps and phone line','task')}${btn('role:-1',icon('log-out')+'Sign out or switch role','task')}`)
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
 main.innerHTML=`<section class="signin enter">${brand}<article class="login">${landscape(0)}<h1>Sign in</h1><a class="team-link" href="#team" data-do="team">Team sign in</a><a class="team-link" href="#review" data-do="review">Admin · Review buyer requests</a><p>Choose your role and sign in with your account.</p>${roles.map((r,i)=>btn('role:'+i,icon(['user-round','users','warehouse','store'][i])+r+icon('arrow-right'),'task')).join('')}</article></section>`
 footer()
}
// Sign in: every role needs its own email and password; nothing opens without the server accepting them
function teamLogin(kind=null,then=null,fill=null){
 const icons=['user-round','users','warehouse','store'], idx=kind==null?-1:KINDS.indexOf(kind)
 $('header').innerHTML=''
 main.innerHTML=`<section class="signin enter">${brand}<article class="login">${landscape(0)}<h1>${idx<0?'Team sign in':'Sign in'}</h1>
 ${idx<0?'<p>Use the account your team administrator gave you.</p>':`<p class="who">${icon(icons[idx])} ${roles[idx]}${then==='review'?' · review buyer requests':''}</p>`}
 <form id="team" class="signform">${idx<0?`<label>Role<select name="kind">${KINDS.map((k,i)=>`<option value="${k}">${roles[i]}</option>`).join('')}</select></label>`:''}
 <label>Email<input name="email" type="email" required autocomplete="username" placeholder="name@organisation.in" autofocus value="${esc(fill?.[0]||'')}"></label>
 <label>Password<span class="pw"><input name="password" type="password" required minlength="6" autocomplete="current-password" value="${esc(fill?.[1]||'')}"><button type="button" class="link" data-do="peek" aria-label="Show password">${icon('eye',18)}</button></span></label>
 <button class="primary">Sign in ${icon('arrow-right',16)}</button><p id="teamMsg" role="alert"></p></form>
 <a class="back" href="#login" data-do="role:-1">${icon('arrow-right',16)} All sign-in options</a></article></section>`
 const f=$('#team')
 f.onsubmit=async e=>{
  e.preventDefault()
  const k=idx<0?f.kind.value:kind, button=f.querySelector('.primary')
  $('#teamMsg').textContent='Signing in…';button.disabled=true
  try{await signInAs(k,f.email.value.trim(),f.password.value);f.password.value='';await enter(KINDS.indexOf(k));if(then==='review')go('Network','Buyers')}
  catch(err){$('#teamMsg').textContent=say(err);f.password.value='';f.password.focus()}
  finally{button.disabled=false}
 }
 footer()
}
function creds(){
 const icons={admin:'user-round',fpo:'users',warehouse:'warehouse',buyer:'store'}
 pop('Sign-in credentials',`<p>Evaluation accounts on the live server. Every account uses the password <b class="cred">${EVAL_PASSWORD}</b></p>
 <div class="tasks creds">${CREDS.map(([k,email,who],i)=>`<div class="task">${icon(icons[k])}<span><b>${roles[KINDS.indexOf(k)]}</b><small>${esc(who)}</small><code>${esc(email)}</code></span>${btn('useCred:'+i,'Sign in '+icon('arrow-right',14),'pill')}</div>`).join('')}
 <div class="task">${icon('phone')}<span><b>FPO field agent (Agent app)</b><small>Phone and PIN, in the Dhwani Agent Android app</small><code>+919800000101 · PIN 2468</code></span></div></div>
 <p><small>“Sign in” fills the form for you; the server still checks the password. Full walkthrough in the <a href="https://github.com/irudayajason/Annadata-Dhwani#readme" target="_blank" rel="noopener">README</a>.</small></p>`)
}
function apps(){
 pop('Android apps',`<p>Install on Android 8 or later. Allow “Install unknown apps” for your browser when asked. The Buyer and Agent apps already point to the live server.</p>
 <div class="tasks">${APPS.map(([n,f,ic,who])=>`<a class="task" href="${RELEASE+f}" download>${icon(ic)}<span>${n}<small>${who}</small></span>${icon('download')}</a>`).join('')}</div>
 <h2>Farmer phone line</h2><p>Give a missed call to <a href="tel:${IVR.tel}"><b>${IVR.label}</b></a> and answer the callback: the voice menu runs in Kannada, Hindi or English. Callbacks currently go to the team's registered phones only. Anyone can hear the same call in the phone simulator at <a href="/sim">/sim</a>.</p>
 <p><small>Server ${esc(API)}</small></p>`)
}
// after a successful sign-in: loads that role's live records
async function enter(i){
 clearMarket();location.hash='';role=i;sessionStorage.annaRole=role
 main.innerHTML='<p class="enter">Loading live records…</p>'
 try{db=await loadLive(role);if(db.crops.length)crops=db.crops}
 catch(e){token.set(null);role=-1;sessionStorage.annaRole=-1;render();return notify(say(e))}
 go(role===3?'Marketplace':role===2?'Warehouse':'Overview')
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
 if(control.tagName==='A'&&control.getAttribute('href')?.startsWith('#'))e.preventDefault()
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
 case 'team':modal.close();role=-1;document.body.classList.add('signed-out');return teamLogin()
 case 'review':modal.close();role=-1;document.body.classList.add('signed-out');return teamLogin('admin','review')
 case 'peek':{const p=control.previousElementSibling,show=p.type==='password';p.type=show?'text':'password';control.innerHTML=icon(show?'eye-off':'eye',18);control.setAttribute('aria-label',show?'Hide password':'Show password');return}
 case 'apps':return apps()
 case 'creds':return creds()
 case 'useCred':{const [kd,email]=CREDS[+k];modal.close();clearMarket();token.set(null);role=-1;sessionStorage.annaRole=-1;location.hash='login';document.body.classList.add('signed-out');return teamLogin(kd,null,[email,EVAL_PASSWORD])}
 case 'role':
  if(k==='-1'){clearMarket();token.set(null);location.hash='login';role=-1;sessionStorage.annaRole=-1;db=blank();modal.close();return render()}
  document.body.classList.add('signed-out');return teamLogin(KINDS[Number(k)])
 }
}
if(role>=0)enter(role);else render()
