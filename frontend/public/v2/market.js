// Buyer tools share the portal's records, session, notifications and dialogs.
let selectedLot,filters={},mapView=false,marketMap
function clearMarket(){filters={};selectedLot=null;mapView=false}
const isoDay=n=>new Date(Date.now()+86400000*n).toISOString().slice(0,10)
// the buyer's warehouse is saved on the server (logistics.js)
const myYard=()=>db.logistics?.configured?{lat:db.logistics.warehouse_lat,lng:db.logistics.warehouse_lng}:null
function remaining(c){
 let n=Math.ceil((c.close-Date.now())/60000)
 return c.status!=='Bidding'?c.status:n<=0?'Closed':Math.floor(n/60)+'h '+n%60+'m left'
}
const km=c=>role===3?Transport.road(c._id):''
function watched(c){return db.watches.some(w=>w.name===c.name&&(w.region==='Anywhere'||w.region===c.district))}
function available(){
 return db.market.filter(c=>[c.name,c.place,c.district,c.id].join(' ').toLowerCase().includes(filters.q||'')&&(!filters.grade||c.grade===filters.grade)&&(!filters.qty||c.qty>=filters.qty)&&(!filters.only||watched(c))&&(!filters.open||remaining(c).includes('left')))
}
function marketPage(){
 const home=tab==='Market'
 main.innerHTML=`<div class="line title"><div><small>${role===3?'<span id="buyer-org">'+esc(account().org||roles[role])+'</span>':'Buyer view · read only'} · Live</small><h1>${home?'Crop market':tab}</h1></div><div class="tools">${home?btn('map',icon(mapView?'layout-grid':'map-pin')+(mapView?'List view':'Map view'),'pill'):''}${role===3?btn('post',icon('plus')+'Post requirement','primary'):''}</div></div>
 ${role===3?'':'<div class="tabs">'+groups.Marketplace.map(t=>btn('go:Marketplace:'+t,t,t===tab?'selected':'')).join('')+'</div>'}
 <div class="desk">${home?`<section class="supply"><div class="line"><label class="pill">${icon('search')}<input id="look" type="search" aria-label="Search market" placeholder="Crop, district or yard" value="${esc(filters.q||'')}"></label>${btn('refine',icon('list-filter')+'Filters'+(Object.entries(filters).some(([k,v])=>k!=='q'&&v)?' •':''),'pill')}</div><div id="lots"></div></section><section id="inspector"></section>`:buyerRecords()}</div>`
 if(home){
 $('#look').oninput=e=>{filters.q=e.target.value.toLowerCase();showLots()}
 showLots()
 }
 $('nav .selected')?.scrollIntoView({block:'nearest',inline:'center'})
}
function showLots(){
 const all=available()
 const c=all.find(x=>x.id===selectedLot)||all[0]
 selectedLot=c?.id
 if(marketMap){marketMap.remove();marketMap=null}
 $('#lots').innerHTML=`<div class="line count"><small>${all.length} clusters · ${sum(all,'qty')} qtl</small>${btn('reset','Clear filters','link')}</div>`+(mapView?'<div id="geo"></div>':'')+all.map(x=>btn('lot:'+x.id,`
 <span><b>${x.name}</b> ${x.grade?'Grade '+x.grade:''}<small>${x.place} · ${x.qty} qtl${km(x)}</small></span>
 <span><b>${money(x.best||x.ask)}<small>/qtl</small></b><small>${remaining(x)}</small></span>`,x===c?'offer chosen':'offer')+transportButton(x._id)).join('')
 if(mapView)drawMarketMap(all)
 inspectLot(c)
}
function motionEnabled(){
 return localStorage.annaMotion!=='off'&&!matchMedia('(prefers-reduced-motion: reduce)').matches
}
function drawMarketMap(all){
 const animate=motionEnabled()
 const map=marketMap=L.map('geo',{zoomAnimation:animate,fadeAnimation:animate,markerZoomAnimation:animate})
 const coords=all.filter(c=>c.lat!=null).map(c=>[c.lat,c.lon])
 if(!coords.length)coords.push([12.3,76.65],[12.63,76.92])
 const yard=myYard()
 if(yard)coords.push(yard)
 const fit=()=>map.fitBounds(coords,{padding:[40,40],maxZoom:12,animate:false})
 fit()
 const resize=new ResizeObserver(()=>map.invalidateSize({pan:false}))
 resize.observe($('#geo'))
 map.on('unload',()=>resize.disconnect())
 const tiles=new MarketTiles()
 map.attributionControl.setPrefix(false)
 const controls=L.control({position:'topright'})
 controls.onAdd=()=>{
 const box=L.DomUtil.create('div','map-tools')
 box.innerHTML='<button type="button">Fit all</button><button type="button" hidden>Tiles unavailable · Retry</button>'
 L.DomEvent.disableClickPropagation(box)
 const [reset,retry]=box.children
 reset.onclick=fit
 retry.onclick=()=>{retry.hidden=true;tiles.redraw()}
 tiles.on('tileerror',()=>retry.hidden=false)
 tiles.on('loading',()=>retry.hidden=true)
 return box
 }
 controls.addTo(map)
 tiles.addTo(map)
 for(const place of new Set(all.filter(x=>x.lat!=null).map(x=>x.place))){
 const list=all.filter(x=>x.place===place)
 const marker=L.circleMarker(list[0],{radius:9,color:'#654d3e',fillColor:'#c5c598',fillOpacity:1}).addTo(map)
 marker.bindTooltip(place,{permanent:true,direction:place===yards[0]?'right':'left',offset:[place===yards[0]?6:-6,0]})
 marker.bindPopup('<strong>'+esc(place)+'</strong>'+list.map(x=>btn('lot:'+x.id,x.id+' · '+x.name+' · '+x.qty+' qtl')).join(''),{autoPanPaddingTopLeft:[42,44]})
 const path=marker.getElement()
 path.setAttribute('tabindex','0')
 path.setAttribute('role','button')
 path.setAttribute('aria-label',place+' crops')
 path.onkeydown=e=>{if(['Enter',' '].includes(e.key)){e.preventDefault();marker.openPopup()}}
 }
 if(yard)L.circleMarker(yard,{radius:6,color:'#654d3e',fillOpacity:1}).addTo(map).bindTooltip('My warehouse',{permanent:true,direction:'bottom'})
}
// Sell or hold. The server's own rules decide and calculate every number; Lyzr only puts the result into words, and
// the server's standard text is used when Lyzr is slow, unavailable or rejected. Administrators only: it shows what
// farmers could earn elsewhere, which a bidding buyer should not see.
const ADVICE={SELL_HERE:'Sell at the local yard now',SELL_AT:'Sell at a nearby mandi',HOLD:'Hold for a few weeks'}
const adviceSeen=new Map()
function drawAdvice(id,x){
 const box=$('#advice')
 if(!box||box.dataset.lot!==id)return
 if(x.none){box.innerHTML='<h2>Sell or hold</h2><p>'+esc(x.none)+'</p>';return}
 const a=x.advice,o=Object.fromEntries(a.options.map(v=>[v.kind,v])),here=o.SELL_HERE,at=o.SELL_AT,hold=o.HOLD
 const cell=(kind,label,value,note)=>`<div class="${a.recommendation===kind?'best':''}"><small>${label}</small>${money(value)}<small>${note}</small></div>`
 box.innerHTML=`<div class="line"><h2>Sell or hold</h2><small>Confidence: ${esc(pretty(a.confidence))}</small></div><p class="verdict">${icon('check',18)} ${esc(ADVICE[a.recommendation]||pretty(a.recommendation))}</p>
 <div class="choices">${cell('SELL_HERE','Sell here',here.net_per_qtl,'per qtl, after costs')}${at?cell('SELL_AT',esc(at.mandi),at.net_per_qtl,at.distance_km+' km away, after costs'):''}${hold?cell('HOLD','Hold '+hold.days+' days',hold.expected_net_per_qtl,money(hold.range[0])+' to '+money(hold.range[1])):''}</div>
 <p>${x.words?esc(x.words):'Writing the explanation…'}</p><small>${x.words?(x.ai?'Worded by Lyzr AI · ':'Standard text · '):''}Decision and numbers by our own rules · ${a.data_days} days of prices. A forecast, not a promise.</small>`
}
async function showAdvice(c){
 const id=c._id,old=adviceSeen.get(id)
 $('#advice').dataset.lot=id
 if(old&&Date.now()-old.at<600000)return drawAdvice(id,old)
 const x={at:Date.now()}
 adviceSeen.set(id,x)
 $('#advice').innerHTML='<h2>Sell or hold</h2><p>Checking prices…</p>'
 const explain=async()=>{const r=await post('/api/advice/explain',{cluster_id:id});x.advice=r.advice;x.words=r.explanation;x.ai=r.source==='MODEL';drawAdvice(id,x)}
 try{
 x.advice=await get('/api/advice?cluster_id='+encodeURIComponent(id))
 drawAdvice(id,x)
 await explain()
 // Lyzr often needs longer than the server waits. The server keeps the late reply, so ask again while this lot is open
 for(let n=0;n<3&&!x.ai;n++){
 await new Promise(done=>setTimeout(done,4000))
 if($('#advice')?.dataset.lot!==id)break
 await explain()
 }
 }catch(e){
 adviceSeen.delete(id)
 if(x.words)return
 x.none=e.body?.error==='NO_PRICE_DATA'?'No recent mandi price for this crop yet.':'Advice is not available right now.'
 drawAdvice(id,x)
 }
}
function inspectLot(c){
 const panel=$('#inspector')
 if(!c){panel.innerHTML='<p>No matching clusters. Try another crop or clear the filters.</p>';return}
 const min=Math.max(c.ask,c.best?c.best+10:0)
 const active=remaining(c).includes('left'), leading=db.offers.some(b=>b.id===c.id&&b.status==='Leading')
 const avg=c.wavg||(c.qty?sum(c.lots.map(l=>({total:l.ask*l.weight})),'total')/c.qty:0)
 panel.innerHTML=`<div class="lothead">${landscape(Math.max(0,crops.indexOf(c.name))%4)}<small>${c.id} · ${c.district}, Karnataka</small><h2>${c.name}</h2><div>${icon('map-pin',16)} ${c.place}${km(c)}</div></div>
 <div class="sheet"><div class="facts"><div><small>Available</small>${c.qty} qtl</div><div><small>FPO grade</small>${c.grade||'Pending'}</div><div><small>Best bid / qtl</small>${c.best?money(c.best):'—'}</div><div><small>Auction</small>${remaining(c)}</div></div>
 ${transportButton(c._id)}
 ${role===0&&c._id?'<section id="advice" aria-live="polite"></section>':''}
 ${active&&role===3?`<form id="bid"><h2>${leading?'Raise your bid':'Place a bid'}</h2><div class="bidrow"><label>Price per quintal (₹)<input name="price" type="number" min="${min}" value="${min}" required></label><label>Minimum quantity (qtl)<input name="qty" type="number" min="0.5" step="0.5" max="${c.qty}" value="${c.lots.filter(l=>l.ask<=min).reduce((n,l)=>n+l.weight,0)}" required></label><button class="primary">Review bid ${icon('arrow-right',16)}</button></div><p id="coverage"></p></form>`:'<p>'+(active?'Sign in as a wholesale buyer to bid.':c.status==='Confirming'?'Farmers are confirming the winning bid by phone.':c.grade?'Bidding has closed.':'Bidding opens after the FPO verifies this cluster.')+'</p>'}
 <details><summary>Farmer lots <small>${c.lots.length||'—'} lots · from ${money(c.ask)}/qtl</small></summary><table><thead><tr><th>Lot</th><th>Quantity</th><th>Ask per qtl</th></tr></thead><tbody>${c.lots.map((l,i)=>`<tr><td>${i+1}</td><td>${l.weight} qtl</td><td>${money(l.ask)}</td></tr>`).join('')}</tbody></table></details>
 <details><summary>Price references <small>Weighted ask ${money(+avg.toFixed(2))}/qtl</small></summary>${c.ref?`<p>Local market · ${money(+c.ref.modal_price)}/qtl · ${esc(c.ref.price_date||'')}. The weighted ask uses the quantity of each farmer’s lot.</p><p>Fair farm-gate price ${money(+c.ref.afpp)}${c.msp?' · MSP '+money(+c.msp):''} per qtl</p>`:'<p>The weighted ask uses the quantity of each farmer’s lot.</p>'}</details>
 <details><summary>Quality inspection <small>${c.grade?'Verified by FPO':'Awaiting verification'}</small></summary>${c.grade?'<p>Grade '+c.grade+' · '+c.place+'</p>'+(c.photo?'<img src="'+esc(c.photo.startsWith('http')?c.photo:API+c.photo)+'" alt="Grain sample photographed by the FPO agent">':''):'<p>Inspection pending</p>'}</details></div>`
 if(role===0&&c._id)showAdvice(c)
 if(!active||role!==3)return
 const f=$('#bid')
 f.oninput=()=>$('#coverage').textContent=c.lots.filter(l=>l.ask<=+f.price.value).reduce((n,l)=>n+l.weight,0)+' of '+c.qty+' qtl meet your price. Farmers confirm individually.'
 f.oninput()
 f.onsubmit=e=>{
 e.preventDefault()
 const price=+f.price.value,qty=+f.qty.value
 if(qty>c.lots.filter(l=>l.ask<=price).reduce((n,l)=>n+l.weight,0))return notify('Increase your price or lower your minimum quantity')
 pop('Review bid',`<p>${c.name} · ${c.id} · ${c.place}</p><dl><dt>Price per qtl</dt><dd>${money(price)}</dd><dt>Minimum quantity</dt><dd>${qty} qtl</dd><dt>Full cluster value</dt><dd>${money(price*c.qty)}</dd></dl><p>Final quantity depends on farmer acceptance. Each farmer confirms on a phone call.</p>${btn('submitBid','Place bid','primary')}`)
 $('[data-do="submitBid"]').onclick=()=>{
 if(c.close&&Date.now()>=c.close){modal.close();showLots();return notify('Auction closed')}
 act(post('/api/clusters/'+c._id+'/bids',{price_per_qtl:price,min_qty_qtl:qty},{'Idempotency-Key':crypto.randomUUID?crypto.randomUUID():String(Date.now())+Math.random()}),'Bid placed · '+c.id)
 }
 }
}
setInterval(()=>{if($('#bid')&&!modal.open){
 const c=db.market.find(x=>x.id===selectedLot)
 if(c&&remaining(c)==='Closed')showLots()
 else if(c)$('.facts div:last-child').innerHTML='<small>Auction</small>'+remaining(c)
}},15000)
function buyerRecords(){
 const mine=db.Deals
 const list=tab==='My bids'?db.offers:tab==='My deals'?mine:db.needs
 const empty=tab==='My bids'?'Your bids will appear here once you place one.':'You have no '+tab.toLowerCase()+' yet.'
 return `<section class="book">${list.map((r,i)=>btn((tab==='My bids'?'lot:'+r.id:tab==='My deals'?'purchase:'+db.Deals.indexOf(r):'need:'+i),`<span>${esc(r.name)} · ${esc(r.place)}<small>${esc(r.id)} · ${r.qty} qtl${r.due?' · by '+r.due:''}</small>${r._cid?Transport.lock(r._cid):''}</span><span>${money(r.price)}/qtl<small>${esc(r.status)}</small></span>${icon('chevron-right')}`,'task')).join('')||'<p>'+empty+'</p>'+btn('go:Marketplace:Market','Browse crops','pill')}
 ${tab==='Requirements'?'<h2>Other buyer demand</h2>'+db.Demand.filter(r=>r.status==='Open'&&!db.needs.some(n=>n.id===r.id)).map(r=>'<p>'+esc(r.name)+' · '+esc(r.place)+' · '+esc(r.Quantity)+' · '+esc(r.Price)+'</p>').join(''):''}</section>`
}
function marketForm(title,inputs,submit,callback){
 pop(title,'<form>'+inputs+'<button class="primary">'+submit+'</button></form>')
 const f=modal.querySelector('form')
 f.onsubmit=e=>{e.preventDefault();callback(Object.fromEntries(new FormData(f)))}
}
function handleMarket(action,k,i){
 const field=(name,label,attr='required')=>`<label>${label}<input name="${name}" ${attr}></label>`
 const select=(name,label,a,v)=>`<label>${label}<select name="${name}">${options(a,v)}</select></label>`
 switch(action){
 case 'terms':pop('Terms of use','<p>This is an evaluation server: trades have no financial effect. The platform never holds money. In a trade, farmers individually accept the price. Buyers pay the FPO directly and arrange collection. Contact the FPO for quality or weight disputes.</p>');break
 case 'privacy':pop('Privacy','<p>Records are stored on the Annadata Dhwani server. Farmer phone numbers are masked on every screen and never sent to third parties. Use sample information only. Opening the map may load map data from OpenFreeMap. Places a buyer searches for, and the warehouse and collection point of a road quote, are sent to free OpenStreetMap services (Photon, Nominatim, OSRM) without any name or account.</p>');break
 case 'register':registerBuyer();break
 case 'lot':
 selectedLot=k
 if(tab!=='Market'){clearMarket();selectedLot=k;go('Marketplace','Market')}else{
 const c=available().find(x=>x.id===k)
 if(!c)return true
 document.querySelectorAll('.offer').forEach(el=>el.classList.toggle('chosen',el.dataset.do==='lot:'+k))
 if(marketMap){
 marketMap.closePopup()
 marketMap.panInside([c.lat,c.lon],{padding:[45,45],animate:motionEnabled()})
 }
 inspectLot(c)
 }
 if(innerWidth<900)$('#inspector').scrollIntoView({behavior:motionEnabled()?'smooth':'instant'})
 break
 case 'reset':clearMarket();render();break
 case 'map':mapView=!mapView;render();break
 case 'refine':marketForm('Filter supply',select('grade','Quality grade',['Any','A','B','C'],filters.grade)+field('qty','Minimum quintals','type=number min=0 value="'+(filters.qty||'')+'"')+field('open','Open auctions only','type=checkbox '+(filters.open?'checked':''))+field('only','Watched crops only','type=checkbox '+(filters.only?'checked':'')),'Apply filters',b=>{
 filters={...b,q:filters.q,grade:b.grade==='Any'?'':b.grade};modal.close();showLots()
 });break
 case 'watch':{
 const o=db.options||{crops:[],districts:[]}
 marketForm('Crop watches',db.watches.map((w,i)=>btn('forget:'+i,w.name+' · '+w.region+' · Remove','task')).join('')+`<label>Crop<select name="crop">${o.crops.map(c=>`<option value="${esc(c.code)}">${esc(c.name)}</option>`).join('')}</select></label><label>District<select name="district"><option value="">Anywhere</option>${o.districts.map(d=>`<option value="${esc(d.code)}">${esc(d.name)}</option>`).join('')}</select></label>`,'Watch crop',b=>{
 filters.only=true;tab='Market';act(post('/api/watches',{crop:b.crop,district_code:b.district||null}),'Watching '+(o.crops.find(c=>c.code===b.crop)?.name||'crop'))
 });break}
 case 'forget':filters.only=false;act(post('/api/watches/'+db.watches[+k]._id+'/remove'),'Watch removed');break
 case 'post':{
 const o=db.options||{crops:[],districts:[]}
 marketForm('Post requirement',`<label>Crop<select name="crop">${o.crops.map(c=>`<option value="${esc(c.code)}">${esc(c.name)}</option>`).join('')}</select></label><label>District<select name="district"><option value="">Anywhere</option>${o.districts.map(d=>`<option value="${esc(d.code)}">${esc(d.name)}</option>`).join('')}</select></label>`+field('qty','Quantity (qtl)','required type=number min=1 max=10000')+select('grade','Minimum grade',['A','B','C'])+field('price','Offer per quintal (₹)','required type=number min=1')+field('due','Needed by','required type=date min='+isoDay(1)+' max='+isoDay(180))+field('note','Notes (optional)','maxlength=240'),'Post requirement',b=>{
 tab='Requirements'
 act(post('/api/requirements',{crop:b.crop,districts:b.district?[b.district]:o.districts.map(d=>d.code),qty_qtl:+b.qty,min_grade:b.grade,price_per_qtl:+b.price,need_by:b.due,note:b.note}),'Requirement posted')
 });break}
 case 'need':{
 const r=db.needs[k]
 pop('Requirement '+r.id,`<p>${r.name} · Grade ${r.grade} or better · ${r.place}</p><p>${r.qty} qtl at ${money(r.price)}/qtl by ${r.due}</p><p>${esc(r.note||'')}</p>${r.status==='Open'?btn('cancelNeed:'+k,'Cancel requirement','primary'):'Cancelled'}`);break}
 case 'cancelNeed':act(post('/api/requirements/'+db.needs[k]._id+'/cancel'),'Requirement cancelled');break
 case 'purchase':{
 const d=db.Deals[k]
 pop('Statement · '+d.id,`<p>${d.name} · ${d.place} · ${date(d.day)}</p><dl><dt>${d.qty} qtl × ${money(d.price)}</dt><dd>${money(d.amount)}</dd><dt>Platform fee</dt><dd>${money(d.amount*.015)}</dd><dt>Status</dt><dd>${d.status}</dd></dl>${d._raw?.cluster_id?transportButton(d._raw.cluster_id):''}${d._raw?.payment_ref?'<p>Reference '+esc(d._raw.payment_ref)+'</p>':''}${d._raw?.fpo?'<p>Pay '+esc(d._raw.fpo.name)+' · '+esc(d._raw.fpo.payee_details||'')+'</p>':''}${d.status==='Confirmed'?btn('payment:'+k,'Report payment','primary'):''}${btn('print','Print statement','pill')}`);break}
 case 'print':window.print();break
 case 'payment':marketForm('Report payment',field('reference','External payment reference'),'Submit reference',b=>act(post('/api/deals/'+db.Deals[k]._id+'/payment-reported',{payment_ref:b.reference}),'Awaiting FPO confirmation'));break
 default:return handleLogistics(action,k,i)
 }
 return true
}
// buyer registration in the portal's own dialog; an administrator approves it under Network › Buyers
function registerBuyer(){
 marketForm('Register as a buyer','<p>Your organisation can bid once an administrator approves it.</p>'+['org_name|Organisation|required maxlength=120','email|Work email|required type=email','phone|Phone|required type=tel','license_no|APMC licence or GST number|required maxlength=40','password|Password (8 or more characters)|required type=password minlength=8'].map(x=>{const [n,l,a]=x.split('|');return `<label>${l}<input name="${n}" ${a}></label>`}).join(''),'Submit registration',b=>{
  post('/api/auth/buyer/register',b).then(()=>{modal.close();notify('Registration received. An administrator will review it.')}).catch(e=>notify(say(e)))
 })
}
