try{if(!localStorage.buyerServer)localStorage.buyerServer='https://api-production-56541bca.up.railway.app'}catch(e){}
const $=s=>document.querySelector(s),main=$('main'),nav=$('nav')
const esc=v=>String(v??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('"','&quot;')
const pretty=s=>s.replaceAll('_',' ').toLowerCase().replace(/^./,s=>s.toUpperCase())
const money=n=>n==null?'—':'₹'+Number(n).toLocaleString('en-IN',{maximumFractionDigits:2})
const date=s=>new Date(s).toLocaleDateString('en-IN',{day:'numeric',month:'short',year:'numeric'})
const btn=(action,body,cls='secondary',label='')=>`<button type="button" data-do="${esc(action)}" class="${cls}" ${label?'aria-label="'+esc(label)+'"':''}>${body}</button>`
const round=(action,name,label)=>btn(action,icon(name),'round',label)
const tag=text=>'<span class="tag">'+esc(text)+'</span>'
const note=text=>'<p>'+esc(text)+'</p>'
const submit=text=>'<button class="primary">'+text+'</button>'
const option=(key,name,selected)=>`<option value="${esc(key)}" ${selected===key?'selected':''}>${esc(name)}</option>`
const line=(label,value)=>'<div class="fact"><span>'+esc(label)+'</span><b>'+esc(value)+'</b></div>'
const row=(action,title,desc,end)=>btn(action,`<span class="copy"><strong>${esc(title)}</strong><small>${esc(desc)}</small></span>${end||icon('chevron-right')}`,'row')
const tabs=['Market','My bids','Demand','Deals']
const statusLabel={BIDDING:'Bidding',OPEN:'Collecting',READY:'Awaiting grade',CONFIRMING:'Farmer replies',DEAL:'Deal agreed',CONFIRMED:'Report payment',PAYMENT_REPORTED:'Awaiting FPO check',PAID:'Ready for pickup',PICKED_UP:'Picked up',CANCELLED:'Cancelled',DISPUTED:'Disputed'}
let tab=0,sub=false,view='all',filters={},query='',mapMode=false,mapInstance,selected,draft,timer,locked=false,demandMode=0,returnTo=null
const pick=(list,id)=>list.find(v=>v.id===id)
function notice(text){
 clearTimeout(timer);$('#toast').textContent=text
 timer=setTimeout(()=>$('#toast').textContent='',4200)
}
async function run(fn){
 if(locked)return
 locked=true
 const active=document.activeElement
 const wait=setTimeout(()=>document.body.classList.add('loading'),240)
 if(active?.tagName==='BUTTON')active.disabled=true
 try{await fn()}catch(err){notice(err.message)}
 finally{clearTimeout(wait);locked=false;document.body.classList.remove('loading');if(active?.tagName==='BUTTON')active.disabled=false}
}
function clearMap(){Transport.drop();mapInstance?.remove();mapInstance=null}
function screen(html,detail=false){
 clearMap();sub=detail;nav.hidden=detail
 main.innerHTML=(detail?'<div class="line">'+round('back','arrow-left','Back')+tag(demo?'Demo · Buyer':buyer.org_name)+'</div>':'')+html
 main.style.animation='none';void main.offsetWidth;main.style.animation=''
 scrollTo(0,0)
}
// One-tap evaluation sign-in: the same public accounts as "Sign-in credentials" on the website. The server still checks them.
const LIVE='https://api-production-56541bca.up.railway.app',EVAL_PASSWORD='Annadata@2026'
const QUICK=[['buyer1@demo.test','Mysuru Grain Traders'],['buyer2@demo.test','Second buyer, to outbid the first']]
function login(register=false,email=''){
 Transport.reset();session++;token='';buyer=db=selected=draft=null;query='';filters={};view='all';mapMode=false;tab=demandMode=0
 document.body.className='login';nav.innerHTML=''
 screen(brand+`<article>${landscape(2)}<div class="eyebrow">Wholesale buyer</div><h1>${register?'Register':'Sign in'}</h1>
 <form id="${register?'register':'signin'}">
 ${register?'<label>Organisation<input name="org_name" required minlength="2"></label><label>Business phone<input name="phone" type="tel" required></label><label>APMC licence or GST number<input name="license_no" required minlength="5"></label>':''}
 <label>Business email<input type="email" autocomplete="email" placeholder="you@company.in" name="email" value="${esc(email)}" required></label>
 <label>Password<input name="password" type="password" autocomplete="${register?'new':'current'}-password" placeholder="${register?'At least 10 characters':'Enter your password'}" minlength="${register?10:1}" required></label>
 <details id="connection" ${localStorage.buyerServer?'':'open'}><summary>Team server</summary><input aria-label="Team server" name="host" placeholder="https://your-server.in" value="${esc(localStorage.buyerServer)}"><small>Use your team’s trusted HTTPS address.</small></details>
 ${register?note('Your account must be approved before you can bid.'):''}
 ${submit(register?'Request approval':'Sign in '+icon('arrow-right'))}</form>
 ${register?'':'<div class="quick"><h3>Quick sign-in</h3>'+QUICK.map(([mail,who])=>row('quick:'+mail,mail,who,icon('arrow-right'))).join('')+'</div>'+btn('demo','Try the demo','link')}</article>
 ${btn(register?'login':'register',register?'Back to sign in':'Register as a buyer','link')}`)
}
async function start(form,register=false){
 demo=!form;token=''
 if(demo){buyer={org_name:'Malnad Foods',id:'demo'};server=''}
 else{
 const {host,...body}=form
 if(!host){$('#connection').open=true;throw Error('Enter a team server or try the demo.')}
 const url=new URL(host)
 if(url.protocol!=='https:'||url.href!==url.origin+'/')throw Error('Use the HTTPS server address without a path.')
 server=url.origin
 const result=await api('auth/buyer/'+(register?'register':'login'),body)
 localStorage.buyerServer=server
 if(register){login(false,form.email);return notice('Registration submitted for approval.')}
 if(!result.token||!result.buyer)throw Error('Buyer account unavailable.')
 token=result.token;buyer={...result.buyer,email:body.email}
 }
 try{await refresh()}catch(err){token='';buyer=null;throw err}
 preferences=JSON.parse(localStorage.getItem(prefKey())||'{}')
 await loadLogistics()
 document.body.className=''
 nav.innerHTML=tabs.map((label,i)=>btn('tab:'+i,icon(['store','gavel','clipboard-list','handshake'][i])+label,'')).join('')
 home(0)
}
function back(){
 if(locked)return true
 if($('#register')){login();return true}
 if(returnTo){const prev=returnTo;returnTo=null;prev();return true}
 if(sub||tab){home(sub?tab:0);return true}
 if(mapMode){mapMode=false;home();return true}
 return false
}
// Poll only visible order lists. Never interrupt a form or a bid review.
let polling=false
async function updateOrders(){
 if(!buyer||!token||demo||sub||locked||polling||document.hidden||![1,3].includes(tab))return
 const current=db,index=tab,key=tab===1?'bids':'deals'
 polling=true
 try{
 const page=await api(key+'/mine')
 if(current!==db||locked||sub||index!==tab||!Array.isArray(page[key]))return
 if(JSON.stringify(db[key])!==JSON.stringify(page[key])){
 db[key]=page[key]
 const y=scrollY
 home();scrollTo(0,y)
 }
 }catch{if(buyer)notice('Could not refresh orders. Check your connection.')}
 finally{polling=false}
}
setInterval(updateOrders,30000)
document.addEventListener('visibilitychange',updateOrders)
function home(i=tab){
 tab=i;selected=draft=returnTo=null
 nav.style.setProperty('--pos',tab*100+'%')
 Array.from(nav.children).forEach((b,j)=>{b.classList.toggle('active',j===tab);b.setAttribute('aria-current',j===tab?'page':'false')})
 screen(`<div class="line">${brand.replace('class="brand"','class="brand small"')}<div class="start">${demo?tag('Demo'):round('warehouse','warehouse','Warehouse and transport')}${round('refresh','refresh-cw','Refresh')}${btn('profile',esc(buyer.org_name[0]),'round','Profile')}</div></div>`+[market,bids,demand,deals][tab]())
 if(!tab)results()
}
const isOpen=c=>c.status==='BIDDING'&&(!c.bidding_ends_at||Date.parse(c.bidding_ends_at)>Date.now())
function remaining(c){
 if(c.status!=='BIDDING')return statusLabel[c.status]||pretty(c.status)
 if(!c.bidding_ends_at)return 'Bidding'
 const m=Math.ceil((Date.parse(c.bidding_ends_at)-Date.now())/60000)
 return m<=0?'Ended':(m>=60?Math.floor(m/60)+'h ':'')+(m%60)+'m left'
}
setInterval(()=>{
 document.querySelectorAll('[data-clock]').forEach(el=>{
 const c=pick(db.clusters,el.dataset.clock)
 if(c)el.textContent=remaining(c)
 })
 if($('#bid')&&!isOpen(selected))$('#bid button').disabled=true
},10000)
function watched(c){return db.watches.some(w=>c.crop_code===w.crop_code&&(!w.district_code||w.district_code===c.district_code)&&(!w.state||w.state===c.state))}
// Warehouse, road distance and local drivers live in transport.js (shared with the web dashboard). They need the server,
// so the offline demo only shows an estimate from a chosen hub.
let logistics=null
const TransportHost={
 get:path=>api(path.slice(5)),post:(path,body)=>api(path.slice(5),body),
 saveWarehouse:body=>api('buyer/logistics',body),          // the phone bridge sends GET and POST only
 show(title,html){const prev=returnTo;screen('<h1>'+esc(title)+'</h1>'+html,true);returnTo=prev;return main},
 notify:notice,icon,
 saved(s,more){useWarehouse(s);if(!more){if(returnTo)back();else home()}notice('Warehouse saved')},
}
function useWarehouse(s){
 logistics=s
 preferences.yard=s?.configured?{lat:s.warehouse_lat,lng:s.warehouse_lng}:null
}
async function loadLogistics(){
 logistics=null
 if(demo)return
 try{useWarehouse(await api('buyers/me/warehouse'))}catch(e){return}
 Transport.load(true)
}
function distance(c){
 if(!demo)return Transport.road(c.id)
 if(!preferences.yard)return ''
 return ' · about '+Math.round(L.latLng(preferences.yard).distanceTo(c.collection_point)/1000*1.32)+' km by road (estimate)'
}
const transportCard=(id,from)=>demo?'':'<div class="tp-card">'+btn('transport:'+id+':'+from,icon('map-pin')+'Check Distance & Transport','')+Transport.lock(id)+'</div>'
function market(){
 return `<div class="line title"><h1>Crop market</h1>${round('watches','bell','Crop watches')}</div>
 <div class="line search"><label class="searchbox">${icon('search')}<input id="query" type="search" aria-label="Search market" placeholder="Crop, yard or district" value="${esc(query)}"></label>
 ${btn('filter',icon('list-filter'),Object.values(filters).some(Boolean)?'round applied':'round','Filters')}</div>
 <div class="line switches"><div class="segment">${[['all','All'],['open','Bidding'],['watch','Watching']].map(([key,label])=>btn('view:'+key,label,view===key?'active':'')).join('')}</div>${round('map',mapMode?'list':'map',mapMode?'List view':'Map view')}</div>
 <div id="results"></div>`
}
function results(){
 clearMap()
 const items=db.clusters.filter(c=>(view==='all'||(view==='open'?isOpen(c):watched(c)))&&(!filters.grade||filters.grade===c.grade)&&(!filters.state||filters.state===c.state)&&c.total_qtl>=Number(filters.qty||0)&&[c.crop_name,c.district,c.collection_point.name,c.code].join(' ').toLowerCase().includes(query.trim().toLowerCase()))
 const listing=items.map(c=>btn('cluster:'+c.id,`<div class="line"><b>${esc(c.crop_name)} ${c.grade?tag('Grade '+c.grade):''}</b><strong>${money(c.best_bid?.price_per_qtl??c.min_ask)}<small>/qtl</small></strong></div>
 <small>${esc(c.collection_point.name)} · ${esc(c.district)}${distance(c)}</small>
 <div class="line foot"><span>${c.total_qtl} qtl · ${c.listing_count} lots</span><span data-clock="${esc(c.id)}">${remaining(c)}</span></div>`,'supply')+transportCard(c.id,'market')).join('')
 $('#results').innerHTML=`<div class="line summary"><small>${items.length} clusters · ${Number(items.reduce((n,c)=>n+c.total_qtl,0).toFixed(2))} qtl</small>${btn('resetFilters','Clear filters','text')}</div>`+
 (mapMode&&items.length?'<div id="geo"></div><small id="mapinfo">Tap a yard to choose a cluster.</small>':'')+
 (listing||note(view==='watch'?'No matching supply. Add a crop watch to follow new clusters.':'No matching clusters. Clear your filters or post a requirement.')+btn(view==='watch'?'watches':'post',view==='watch'?'Manage watches':'Post requirement'))
 if($('#geo'))showMap(items)
}
function showMap(items){
 const map=mapInstance=L.map('geo',{zoomAnimation:false,fadeAnimation:false})
 const coords=items.map(c=>c.collection_point)
 if(preferences.yard)coords.push(preferences.yard)
 map.fitBounds(coords,{padding:[42,42],maxZoom:11})
 map.attributionControl.setPrefix(false)
 new MarketTiles().on('tileerror',()=>{if(mapInstance===map)$('#mapinfo').textContent='Some map detail is offline. Use the markers or list below.'}).addTo(map)
 const groups=new Map()
 for(const c of items){
 const key=c.collection_point.lat+','+c.collection_point.lon
 if(!groups.has(key))groups.set(key,[])
 groups.get(key).push(c)
 }
 for(const list of groups.values()){
 const pt=list[0].collection_point
 L.circleMarker(pt,{radius:10,color:'#654d3e',fillColor:'#c5c598',fillOpacity:1}).addTo(map)
 .bindPopup('<b>'+esc(pt.name)+'</b>'+list.map(c=>btn('cluster:'+c.id,esc(c.crop_name)+' · '+c.total_qtl+' qtl','text')).join(''))
 }
 if(preferences.yard)L.circleMarker(preferences.yard,{radius:6,color:'#654d3e',fillOpacity:1}).addTo(map).bindTooltip('Warehouse')
}
const crops=()=>db.crops.map(c=>option(c.code,c.name)).join('')
const districts=()=>option('','Anywhere')+db.districts.map(d=>option(d.code,d.name+' · '+d.state)).join('')
function watches(){
 screen(`<h1>Crop watches</h1><p>Follow a crop across the market or narrow it to a district. See matching clusters under Watching.</p>
 ${db.watches.map(w=>row('removeWatch:'+w.id,w.crop_name,w.district||w.state||'Anywhere','Remove')).join('')}
 <form id="watch"><label>Crop<select name="crop">${crops()}</select></label><label>District<select name="district_code">${districts()}</select></label>${submit('Watch crop')}</form>`,true)
}
function filter(){
 screen(`<h1>Market filters</h1><form id="filter"><label>State<select name="state">${option('','All states')+[...new Set(db.clusters.map(c=>c.state).filter(Boolean))].map(s=>option(s,s,filters.state)).join('')}</select></label><label>Grade<select name="grade">${option('','Any grade')+['A','B','C'].map(x=>option(x,x,filters.grade)).join('')}</select></label><label>Minimum quantity (qtl)<input type="number" min="0" step="any" name="qty" value="${esc(filters.qty)}"></label>${submit('Apply filters')}</form>${btn('resetFilters','Clear filters','link')}`,true)
}
const floor=c=>Math.max(c.min_ask||1,c.best_bid?c.best_bid.price_per_qtl+10:0)
const coverage=(c,price)=>Number(c.lots.reduce((a,l)=>a+(l.ask_price<=price?l.qty_qtl:0),0).toFixed(3))
async function cluster(id){
 const c=selected=demo?pick(db.clusters,id):await api('clusters/'+id)
 if(!c)throw Error('Cluster unavailable.')
 const old=pick(db.clusters,id)
 if(old)Object.assign(old,c)
 renderCluster(c)
}
function renderCluster(c,values={}){
 const price=values.price||floor(c)
 const ref=c.price_ref
 screen(`<h1>${esc(c.crop_name)} · ${c.total_qtl} qtl</h1><p>C-${esc(c.code)} · ${esc(c.collection_point.name)} · ${esc(c.district)}${distance(c)}</p>
 ${transportCard(c.id,'cluster')}
 <div class="quote">${landscape(1)}<div class="eyebrow">${c.best_bid?.mine?'Your leading bid':c.best_bid?'Best bid':'Minimum ask'}</div><h2>${money(c.best_bid?.price_per_qtl??c.min_ask)} / qtl</h2><div>${c.grade?'Grade '+esc(c.grade)+' · ':''}<span data-clock="${esc(c.id)}">${remaining(c)}</span></div></div>
 <details><summary>FPO inspection &amp; price references</summary>
 ${line('Agent grade',c.grade||'Awaiting check')}
 ${demo&&c.grade?'<img class="sample" src="sample.jpg" alt="Illustrative grain sample"><small>Example photo only</small>':c.photo_url?btn('photo','View inspection photo')+'<div id="photo"></div>':''}
 ${line('Minimum ask',money(c.min_ask))}${line('Weighted average',money(c.wavg_ask))}
 ${ref?line('Mandi modal',money(ref.modal_price))+line('Farm-gate estimate',money(ref.afpp))+'<small>Market data · '+date(ref.price_date)+'</small>':''}
 ${c.msp?line('MSP (reference)',money(c.msp)):''}</details>
 <details><summary>${c.lots.length} farmer lots</summary>${c.lots.map(l=>line('Lot '+l.lot_no+' · '+l.qty_qtl+' qtl',money(l.ask_price)+'/qtl')).join('')}</details>
 ${isOpen(c)?`<form id="bid"><h3>${c.best_bid?.mine?'Raise your bid':'Place a bid'}</h3>
 <div class="pair"><label>Price (₹/qtl)<input type="number" inputmode="decimal" required step=".01" name="price" min="${floor(c)}" value="${price}"></label>
 <label>Minimum qtl<input type="number" inputmode="decimal" required step=".01" min=".01" max="${c.total_qtl}" name="qty" value="${values.qty||coverage(c,price)||c.total_qtl}"></label></div>
 <small>Next bid from ${money(floor(c))}/qtl</small><p id="coverage"></p>${submit('Review bid')}</form>`:note('Bidding is unavailable for this cluster.')}${btn('cluster:'+c.id,'Refresh cluster','link')}`,true)
 if($('#bid'))estimate()
}
function estimate(){
 const qty=coverage(selected,Number($('#bid [name=price]').value))
 $('#coverage').textContent=qty+' of '+selected.total_qtl+' qtl meet your offer price. '+(qty<Number($('#bid [name=qty]').value)?'This is below your minimum.':'Each farmer still decides.')
}
function review(v){
 if(!isOpen(selected))throw Error('The auction has ended.')
 const c=selected,price=Number(v.price),qty=Number(v.qty)
 if(price<floor(c)||qty<=0||qty>c.total_qtl)throw Error('Check the minimum price and quantity.')
 if(!draft||draft.price!==price||draft.qty!==qty)draft={price,qty,key:uid()}
 returnTo=()=>renderCluster(c,draft)
 screen('<h1>Review bid</h1><p>'+esc(c.crop_name)+' · C-'+esc(c.code)+' · '+esc(c.collection_point.name)+'</p>'+
 line('Bid per quintal',money(price))+line('Minimum required',qty+' qtl')+line('Available',c.total_qtl+' qtl')+line('At or below bid',coverage(c,price)+' qtl')+
 '<h3>Full cluster value</h3><h2>'+money(price*c.total_qtl)+'</h2>'+note('Before fees. You may purchase more than your minimum. A deal forms only if enough farmers accept.')+
 (coverage(c,price)<qty?note('Fewer lots meet your price than you require. Consider editing your bid.'):'')+
 btn('place','Place bid','primary')+btn('back','Edit bid','link'),true)
}
async function place(){
 const c=selected,{price,qty,key}=draft
 if(!isOpen(c))throw Error('Auction closed. Refresh the cluster.')
 const body={price_per_qtl:price,min_qty_qtl:qty}
 await commit('clusters/'+c.id+'/bids',body,()=>{
 db.bids.filter(b=>b.cluster_id===c.id&&b.status==='LEADING').forEach(b=>b.status='OUTBID')
 db.bids.unshift({...body,id:key,cluster_id:c.id,status:'LEADING'})
 c.best_bid={price_per_qtl:price,mine:true}
 },'Bid placed',1,key)
}
function bids(){
 return '<h1>My bids</h1>'+(db.bids.map(b=>{
 const c=pick(db.clusters,b.cluster_id),p=b.progress
 const d=db.deals.find(d=>d.cluster_id===b.cluster_id)
 return `<section><div class="line"><b>${c?esc(c.crop_name)+' · C-'+esc(c.code):'Cluster '+esc(b.cluster_id.slice(0,8))}</b>${tag(pretty(b.status))}</div>
 <h2>${money(b.price_per_qtl)}/qtl</h2><small>Minimum ${b.min_qty_qtl} qtl${c?' · '+esc(c.collection_point.name):''}</small>
 ${Transport.lock(b.cluster_id)}
 ${p?line('Accepted',p.accepted_qtl+' qtl')+line('Pending',p.pending_qtl+' qtl')+line('Declined',p.rejected_qtl+' qtl'):''}
 ${b.status==='DEAL'&&d?btn('deal:'+d.id,'View deal'):btn('cluster:'+b.cluster_id,b.status==='OUTBID'&&c&&isOpen(c)?'Bid again':'View cluster')}
 ${demo&&b.status==='LEADING'?btn('simulate:'+b.id,'Simulate farmer replies','link'):''}</section>`
 }).join('')||note('Review a cluster and place a bid to track it here.')+btn('tab:0','Explore market'))
}
function demand(){
 const list=demandMode?db.open:db.mine
 return '<h1>Requirements</h1>'+btn('post',icon('plus')+'Post requirement','primary')+
 '<div class="segment">'+['Mine','Other demand'].map((v,i)=>btn('mode:'+i,v,i===demandMode?'active':'')).join('')+'</div>'+
 (list.map(r=>`<section><div class="line"><b>${esc(r.crop_name)} · Grade ${esc(r.min_grade)}+</b>${tag(pretty(r.status))}</div>
 <h2>${r.remaining_qtl} qtl left</h2><p>${money(r.price_per_qtl)}/qtl · By ${date(r.need_by)}<br>${esc(r.district_names.join(', ')||'Anywhere')}</p>
 ${demandMode?'':line('Bought / pending',r.bought_qtl+' / '+r.pending_qtl+' qtl')}
 ${r.note?note(r.note):''}${!demandMode&&r.status==='OPEN'?btn('cancel:'+r.id,'Cancel requirement','link'):''}</section>`).join('')||note(demandMode?'No other open requirements.':'Post the crop, grade and price you need.'))
}
function post(){
 screen(`<h1>New requirement</h1>${note(demo?'This demo saves your request locally. No real bid is placed.':'Matching verified clusters can trigger automatic bids at your price. Farmers still choose whether to sell.')}
 <form id="request"><label>Crop<select name="crop">${crops()}</select></label>
 <div class="pair"><label>Quantity (qtl)<input name="qty_qtl" type="number" inputmode="decimal" min=".01" max="10000" step=".01" required></label>
 <label>Minimum grade<select name="min_grade">${['A','B','C'].map(x=>option(x,x,'B')).join('')}</select></label></div>
 <label>Price per quintal (₹)<input type="number" name="price_per_qtl" inputmode="decimal" step=".01" required></label>
 <label>Needed by<input type="date" name="need_by" min="${day(1)}" max="${day(db.max_days)}" value="${day(7)}" required></label>
 <label>District<select name="district">${districts()}</select></label>
 <label>Note (optional)<textarea name="note" maxlength="300" rows="2"></textarea></label>${submit('Post requirement')}</form>`,true)
 limits()
}
function limits(){
 const c=db.crops.find(c=>c.code===$('[name=crop]').value)
 if(c)Object.assign($('[name=price_per_qtl]'),{min:c.min_price,max:c.max_price,placeholder:c.min_price+' – '+c.max_price})
}
function request(v){
 const {district,...rest}=v
 const body={...rest,qty_qtl:+v.qty_qtl,price_per_qtl:+v.price_per_qtl,districts:district?[district]:[]}
 if(!confirm('Post '+body.qty_qtl+' qtl of '+db.crops.find(c=>c.code===v.crop).name+' at '+money(body.price_per_qtl)+'/qtl?'+(demo?'':' This authorizes matching bids.')))return
 demandMode=0
 return commit('requirements',body,()=>db.mine.unshift({...body,id:uid(),crop_name:db.crops.find(c=>c.code===v.crop).name,remaining_qtl:body.qty_qtl,status:'OPEN',bought_qtl:0,pending_qtl:0,district_names:db.districts.filter(d=>d.code===district).map(d=>d.name)}),'Requirement posted',2)
}
function deals(){
 return '<h1>My deals</h1>'+(db.deals.map(d=>row('deal:'+d.id,d.crop_name+' · '+d.qty_qtl+' qtl',d.collection_point+' · '+date(d.pickup_by),'<div class="end"><b>'+money(d.gross_value)+'</b><small>'+esc(statusLabel[d.status]||pretty(d.status))+'</small></div>')).join('')||note('Your deals appear here once enough farmers accept a winning bid.'))
}
function pickupPlan(d){
 if(['CANCELLED','PICKED_UP','DISPUTED'].includes(d.status))return ''
 const v=preferences.pickups?.[d.id]||{}
 const deadline=String(d.pickup_by).slice(0,10)
 if(deadline<day())return note('Pickup deadline passed. Contact your FPO.')
 return `<details><summary>Plan pickup · ${d.qty_qtl*100} kg</summary>
 <p>${esc(d.collection_point)} · Confirm payment clearance and timing with the FPO before dispatch.</p>
 <form id="pickup"><label>Target day<input name="when" type="date" min="${day()}" max="${esc(deadline)}" required value="${esc(v.when||day())}"></label>
 <label>Vehicle capacity (kg)<input name="capacity" type="number" min="1" max="100000" required value="${esc(v.capacity)}"></label>
 <label>Transport per trip (₹)<input name="freight" type="number" min="0" max="1000000" required value="${esc(v.freight)}"></label>
 <div id="estimate"></div><small>Local estimate only. Arrange pickup separately with your transporter.</small>${submit('Save pickup plan')}</form></details>`
}
function estimatePickup(){
 const f=$('#pickup')
 if(!f)return
 const d=selected,trips=Math.ceil(d.qty_qtl*100/f.capacity.value),total=trips*f.freight.value
 $('#estimate').innerHTML=f.checkValidity()?line('Trips required',trips)+line('Transport total',money(total))+line('Transport per quintal',money(total/d.qty_qtl)):''
}
async function deal(id){
 const d=selected=demo?pick(db.deals,id):await api('deals/'+id+'/statement')
 screen(`<h1>${esc(d.crop_name)} · C-${esc(d.cluster_code)}</h1><p>${esc(d.collection_point)} · ${esc(d.fpo.name)}</p>
 <div class="quote">${landscape(2)}<div class="eyebrow">${esc(statusLabel[d.status]||pretty(d.status))}</div><h2>${money(d.gross_value)}</h2><div>${d.qty_qtl} qtl at ${money(d.price_per_qtl)}/qtl</div></div>
 ${line('Pickup by',date(d.pickup_by))}${line('Platform fee',money(d.platform_fee))}
 ${d.payment_ref?line('Payment ref.',d.payment_ref):''}${d.cancel_reason?note(d.cancel_reason):''}
 ${d.status==='CONFIRMED'?`<h3>Report payment</h3>${note(d.fpo.payee_details||'Confirm the payee with the FPO.')}
 <form id="payment"><label>${demo?'Demo reference':'External payment reference'}<input name="payment_ref" required maxlength="120" placeholder="${demo?'e.g. DEMO-218':'Enter transaction ID'}"></label><small>This only records a reference. The FPO verifies receipt.</small>${submit('Report payment')}</form>`:''}
 ${transportCard(d.cluster_id,'deal')}
 ${pickupPlan(d)}
 <details><summary>Lot statement</summary>${line('Buyer',d.buyer)}${d.lots.map(l=>line('Lot '+l.lot_no+' · '+l.agreed_qtl+' qtl',l.weighed_qtl==null?'Not weighed':l.weighed_qtl+' qtl weighed')).join('')}</details>
 <details open><summary>Timeline</summary>${Object.entries(d.timeline).filter(([,v])=>v).map(([k,v])=>line(pretty(k),date(v))).join('')}</details>`,true)
 estimatePickup()
}
function profile(){
 const y=preferences.yard
 screen(`<h1>Buyer profile</h1><h2>${esc(buyer.org_name)}</h2>${note(demo?'Demo · Changes stay on this device.':buyer.email+' · '+server)}
 <form id="profile"><label>Contact name<input name="name" value="${esc(preferences.name)}" maxlength="60"></label><label>Business type<select name="type">${['Wholesale buyer','Distributor','Processor','Retailer','Exporter'].map(v=>option(v,v,preferences.type)).join('')}</select></label>
 ${demo?`<label>Warehouse hub (demo)<select name="hub">${option('','No warehouse')+Transport.HUBS.map((h,i)=>option(String(i),h[0],y&&y.lat===h[3]?String(i):'')).join('')}</select></label>`:''}
 ${submit('Save profile')}</form>${demo?'':row('warehouse','Warehouse & Transport Setup',logistics?.configured?logistics.warehouse_name+' · ₹'+logistics.own_cost_per_km+'/km':'Set your location and cost per km')}${btn('watches',icon('bell')+'Crop watches')}${demo?btn('reset','Reset demo data','link'):''}${btn('login',icon('log-out')+'Sign out','link')}`,true)
}
async function action(key,id,extra){
 switch(key){
 case 'login':return login()
 case 'register':return login(true)
 case 'demo':return start()
 case 'quick':return start({host:LIVE,email:id,password:EVAL_PASSWORD})
 case 'profile':return profile()
 case 'reset':if(confirm('Replace demo data and reset your local buyer preferences?')){
 db=seed();preferences={};savePrefs();saveDemo();filters={};query='';view='all';mapMode=false;demandMode=0;home(0)
 }return
 case 'tab':home(Number(id));setTimeout(updateOrders,0);return
 case 'refresh':await refresh();home();return notice('Up to date')
 case 'map':mapMode=!mapMode;return home()
 case 'filter':return filter()
 case 'resetFilters':filters={};query='';view='all';return home()
 case 'view':view=id;return home()
 case 'watches':return watches()
 case 'removeWatch':return commit('watches/'+id+'/remove',{},()=>db.watches=db.watches.filter(w=>w.id!==id),'Watch removed',0)
 case 'cluster':return cluster(id)
 case 'transport':{
 const c=selected
 returnTo=extra==='cluster'?()=>renderCluster(c):extra==='deal'?()=>run(()=>deal(c.id)):null
 return Transport.quote(id)
 }
 case 'warehouse':returnTo=null;return Transport.setup()
 case 'photo':{
 const src=await api(selected.photo_url)
 const img=new Image();img.alt='FPO inspection';img.className='sample';img.src=src
 $('#photo').replaceChildren(img);return
 }
 case 'place':return place()
 case 'simulate':{
 const b=pick(db.bids,id)
 if(demo&&b?.status==='LEADING'&&confirm('End the demo auction? In this example, farmers whose asking price is met accept. Real farmers decide by phone.'))simulate(b)
 return
 }
 case 'mode':demandMode=Number(id);return home()
 case 'post':return post()
 case 'cancel':if(confirm('Cancel this requirement? Already placed bids may remain active.'))return commit('requirements/'+id+'/cancel',{},()=>pick(db.mine,id).status='CANCELLED','Requirement cancelled');return
 case 'deal':return deal(id)
 }
}
document.onclick=event=>{
 const control=event.target.closest('[data-do]')
 if(!control)return
 if(control.dataset.do==='back')return back()
 run(()=>action(...control.dataset.do.split(':')))
}
document.oninput=event=>{
 if(event.target.id==='query'){query=event.target.value;results()}
 if(event.target.closest('#bid'))estimate()
 if(event.target.closest('#pickup'))estimatePickup()
}
document.onchange=event=>{
 if(event.target.closest('#request')&&event.target.name==='crop')limits()
}
document.onsubmit=event=>{
 event.preventDefault()
 const v=Object.fromEntries(new FormData(event.target))
 run(async()=>{
 switch(event.target.id){
 case 'signin':return start(v)
 case 'register':return start(v,true)
 case 'filter':filters=v;return home()
 case 'bid':return review(v)
 case 'request':return request(v)
 case 'pickup':{
 if(!preferences.pickups)preferences.pickups={}
 preferences.pickups[selected.id]=v
 savePrefs()
 return notice('Pickup plan saved on this device')
 }
 case 'payment':{
 const ref=v.payment_ref.trim(),d=selected
 if(!ref)throw Error('Enter a payment reference.')
 if(!confirm('Report reference '+ref+' to '+d.fpo.name+'?'))return
 return commit('deals/'+d.id+'/payment-reported',{payment_ref:ref},()=>{
 d.payment_ref=ref;d.status='PAYMENT_REPORTED';d.timeline.payment_reported=new Date().toISOString()
 },'Reported for FPO verification',3)
 }
 case 'profile':{
 preferences={...preferences,type:v.type,name:v.name.trim()}
 if(demo){const h=v.hub&&Transport.HUBS[v.hub];preferences.yard=h?{lat:h[3],lng:h[4]}:null}
 savePrefs();home();return notice('Saved on this device')
 }
 case 'watch':{
 if(db.watches.some(w=>w.crop_code===v.crop&&(w.district_code||'')===v.district_code&&!w.state))throw Error('Already watching this crop.')
 view='watch';query='';filters={}
 return commit('watches',v,()=>db.watches.push({id:uid(),crop_code:v.crop,crop_name:db.crops.find(c=>c.code===v.crop).name,district_code:v.district_code,district:db.districts.find(d=>d.code===v.district_code)?.name}),'Watch added',0)
 }
 }
 })
}
login()
