// Buyer tools share the portal's records, session, notifications and dialogs.
let selectedLot,filters={},mapView=false,marketMap
function clearMarket(){filters={};selectedLot=null;mapView=false}
const isoDay=n=>new Date(Date.now()+86400000*n).toISOString().slice(0,10)
function marketSeed(){
 if(db.market){
 // Keep demo auctions available across visits while retaining past bid history.
 for(const c of db.market){
 if(c.status==='Bidding'&&Date.now()-c.close>86400000){
 db.offers.filter(b=>b.id===c.id&&b.status==='Leading').forEach(b=>b.status='Ended')
 c.close=Date.now()+6*3600000
 }
 }
 return
 }
 const supply=[
 ['Paddy',1,26,2150,2260,'B',95],['Ragi',0,34,3540,3670,'A',202],
 ['Maize',2,48,2050,2170,'B',317],['Groundnut',0,25,5950,6140,'A',415],
 ['Jowar',1,31,2990,3120,'A',550],['Ragi',2,17,3500,0,'',0],['Maize',0,23,2100,0,'',0]]
 db.market=supply.map(([name,y,qty,ask,best,grade,mins],i)=>{
 let lots=Array.from({length:6},(_,j)=>({weight:Math.floor(qty/6)+(j<qty%6?1:0),ask:ask+j*25}))
 return {name,place:yards[y],qty,ask,best,grade,lots,id:'C-'+(103+i),close:Date.now()+mins*60000,status:grade?'Bidding':qty<20?'Collecting':'Ready',district:y===2?'Mysuru':'Mandya',lat:[12.63,12.58,12.3][y],lon:[76.92,76.88,76.65][y]}
 })
 db.watches=[];db.offers=[];db.needs=[]
 localStorage.setItem('annaDemo1',JSON.stringify(db))
}
function remaining(c){
 let n=Math.ceil((c.close-Date.now())/60000)
 return c.status!=='Bidding'?c.status:n<=0?'Closed':Math.floor(n/60)+'h '+n%60+'m left'
}
function km(c){
 if(!db.yard)return ''
 let distance=L.latLng(c.lat,c.lon).distanceTo(db.yard)/1000
 return ' · '+distance.toFixed(1)+' km'
}
function watched(c){return db.watches.some(w=>w.name===c.name&&(w.region==='Anywhere'||w.region===c.district))}
function available(){
 return db.market.filter(c=>[c.name,c.place,c.district,c.id].join(' ').toLowerCase().includes(filters.q||'')&&(!filters.grade||c.grade===filters.grade)&&(!filters.qty||c.qty>=filters.qty)&&(!filters.only||watched(c))&&(!filters.open||remaining(c).includes('left')))
}
function marketPage(){
 const home=tab==='Market'
 main.innerHTML=`<div class="line title"><div><small>${role===3?'<span id="buyer-org">'+esc(account().org||roles[role])+'</span>':'Malnad Foods · Buyer view'} · Demo</small><h1>${home?'Crop market':tab}</h1></div><div class="tools">${home?btn('map',icon(mapView?'layout-grid':'map-pin')+(mapView?'List view':'Map view'),'pill'):''}${btn('post',icon('plus')+'Post requirement','primary')}</div></div>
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
 <span><b>${money(x.best||x.ask)}<small>/qtl</small></b><small>${remaining(x)}</small></span>`,x===c?'offer chosen':'offer')).join('')
 if(mapView)drawMarketMap(all)
 inspectLot(c)
}
function motionEnabled(){
 return localStorage.annaMotion!=='off'&&!matchMedia('(prefers-reduced-motion: reduce)').matches
}
function drawMarketMap(all){
 const animate=motionEnabled()
 const map=marketMap=L.map('geo',{zoomAnimation:animate,fadeAnimation:animate,markerZoomAnimation:animate})
 const coords=all.map(c=>[c.lat,c.lon])
 if(!coords.length)coords.push([12.3,76.65],[12.63,76.92])
 if(db.yard)coords.push(db.yard)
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
 for(const place of new Set(all.map(x=>x.place))){
 const list=all.filter(x=>x.place===place)
 const marker=L.circleMarker(list[0],{radius:9,color:'#654d3e',fillColor:'#c5c598',fillOpacity:1}).addTo(map)
 marker.bindTooltip(place,{permanent:true,direction:place===yards[0]?'right':'left',offset:[place===yards[0]?6:-6,0]})
 marker.bindPopup('<strong>'+esc(place)+' FPO yard</strong>'+list.map(x=>btn('lot:'+x.id,x.id+' · '+x.name+' · '+x.qty+' qtl')).join(''),{autoPanPaddingTopLeft:[42,44]})
 const path=marker.getElement()
 path.setAttribute('tabindex','0')
 path.setAttribute('role','button')
 path.setAttribute('aria-label',place+' crops')
 path.onkeydown=e=>{if(['Enter',' '].includes(e.key)){e.preventDefault();marker.openPopup()}}
 }
 if(db.yard)L.circleMarker(db.yard,{radius:6,color:'#654d3e',fillOpacity:1}).addTo(map).bindTooltip('My warehouse',{permanent:true,direction:'bottom'})
}
function inspectLot(c){
 const panel=$('#inspector')
 if(!c){panel.innerHTML='<p>No matching clusters. Try another crop or clear the filters.</p>';return}
 const refPrice=db.Prices.find(x=>x.name===c.name), min=Math.max(c.ask,c.best+10)
 const active=remaining(c).includes('left'), leading=db.offers.some(b=>b.id===c.id&&b.status==='Leading')
 const avg=sum(c.lots.map(l=>({total:l.ask*l.weight})),'total')/c.qty
 panel.innerHTML=`<div class="lothead">${landscape(crops.indexOf(c.name)%4)}<small>${c.id} · ${c.district}, Karnataka</small><h2>${c.name}</h2><div>${icon('map-pin',16)} ${c.place} FPO yard${km(c)}</div></div>
 <div class="sheet"><div class="facts"><div><small>Available</small>${c.qty} qtl</div><div><small>FPO grade</small>${c.grade||'Pending'}</div><div><small>Best bid / qtl</small>${c.best?money(c.best):'—'}</div><div><small>Auction</small>${remaining(c)}</div></div>
 ${active?`<form id="bid"><h2>${leading?'Raise your bid':'Place a bid'}</h2><div class="bidrow"><label>Price per quintal (₹)<input name="price" type="number" min="${min}" value="${min}" required></label><label>Minimum quantity (qtl)<input name="qty" type="number" min="0.5" step="0.5" max="${c.qty}" value="${c.lots.filter(l=>l.ask<=min).reduce((n,l)=>n+l.weight,0)}" required></label><button class="primary">Review bid ${icon('arrow-right',16)}</button></div><p id="coverage"></p></form>`:'<p>'+ (c.grade?'Bidding has closed.':'Bidding opens after the FPO verifies this cluster.')+'</p>'}
 <details><summary>Farmer lots <small>${c.lots.length} lots · from ${money(c.ask)}/qtl</small></summary><table><thead><tr><th>Lot</th><th>Quantity</th><th>Ask per qtl</th></tr></thead><tbody>${c.lots.map((l,i)=>`<tr><td>${i+1}</td><td>${l.weight} qtl</td><td>${money(l.ask)}</td></tr>`).join('')}</tbody></table></details>
 <details><summary>Price references <small>Weighted ask ${money(+avg.toFixed(2))}/qtl</small></summary><p>Local market · ${money(+refPrice['₹ per qtl'])}/qtl · ${esc(refPrice.Date)}. The weighted ask uses the quantity of each farmer’s lot.</p>${c.name==='Paddy'||c.name==='Ragi'?'<p>Sample fair farm-gate price '+money(c.name==='Paddy'?2090:3430)+' · MSP '+money(c.name==='Paddy'?2441:5205)+' per qtl</p>':''}</details>
 <details><summary>Quality inspection <small>${c.grade?'Verified by FPO':'Awaiting verification'}</small></summary>${c.grade?'<p>Grade '+c.grade+' · '+c.place+' yard</p><img src="sample.jpg" alt="Sample grain photograph">':'<p>Inspection pending</p>'}</details></div>`
 if(!active)return
 const f=$('#bid')
 f.oninput=()=>$('#coverage').textContent=c.lots.filter(l=>l.ask<=+f.price.value).reduce((n,l)=>n+l.weight,0)+' of '+c.qty+' qtl meet your price. Farmers confirm individually.'
 f.oninput()
 f.onsubmit=e=>{
 e.preventDefault()
 const price=+f.price.value,qty=+f.qty.value
 if(qty>c.lots.filter(l=>l.ask<=price).reduce((n,l)=>n+l.weight,0))return notify('Increase your price or lower your minimum quantity')
 pop('Review bid',`<p>${c.name} · ${c.id} · ${c.place}</p><dl><dt>Price per qtl</dt><dd>${money(price)}</dd><dt>Minimum quantity</dt><dd>${qty} qtl</dd><dt>Full cluster value</dt><dd>${money(price*c.qty)}</dd></dl><p>Final quantity depends on farmer acceptance. This is a demo bid.</p>${btn('submitBid','Place bid','primary')}`)
 $('[data-do="submitBid"]').onclick=()=>{
 if(Date.now()>=c.close){modal.close();showLots();return notify('Auction closed')}
 db.offers.filter(b=>b.id===c.id).forEach(b=>b.status='Replaced')
 db.offers.unshift({id:c.id,name:c.name,place:c.place,price,qty,status:'Leading'})
 c.best=price;save('Bid placed · '+c.id)
 }
 }
}
setInterval(()=>{if($('#bid')&&!modal.open){
 const c=db.market.find(x=>x.id===selectedLot)
 if(c&&remaining(c)==='Closed')showLots()
 else if(c)$('.facts div:last-child').innerHTML='<small>Auction</small>'+remaining(c)
}},15000)
function buyerRecords(){
 const mine=db.Deals.filter(d=>d.Buyer===buyers[0])
 const list=tab==='My bids'?db.offers:tab==='My deals'?mine:db.needs
 const empty=tab==='My bids'?'Your bids will appear here once you place one.':'You have no '+tab.toLowerCase()+' yet.'
 return `<section class="book">${list.map((r,i)=>btn((tab==='My bids'?'lot:'+r.id:tab==='My deals'?'purchase:'+db.Deals.indexOf(r):'need:'+i),`<span>${esc(r.name)} · ${esc(r.place)}<small>${esc(r.id)} · ${r.qty} qtl${r.due?' · by '+r.due:''}</small></span><span>${money(r.price)}/qtl<small>${esc(r.status)}</small></span>${icon('chevron-right')}`,'task')).join('')||'<p>'+empty+'</p>'+btn('go:Marketplace:Market','Browse crops','pill')}
 ${tab==='Requirements'?'<h2>Other buyer demand</h2>'+db.Demand.filter(r=>r.status==='Open'&&!db.needs.some(n=>n.id===r.id)).map(r=>'<p>'+esc(r.name)+' · '+esc(r.place)+' · '+esc(r.Quantity)+' · '+esc(r.Price)+'</p>').join(''):''}</section>`
}
function marketForm(title,inputs,submit,callback){
 pop(title,'<form>'+inputs+'<button class="primary">'+submit+'</button></form>')
 const f=modal.querySelector('form')
 f.onsubmit=e=>{e.preventDefault();callback(Object.fromEntries(new FormData(f)))}
}
function handleMarket(action,k){
 const field=(name,label,attr='required')=>`<label>${label}<input name="${name}" ${attr}></label>`
 const select=(name,label,a,v)=>`<label>${label}<select name="${name}">${options(a,v)}</select></label>`
 switch(action){
 case 'terms':pop('Terms of use','<p>Demo transactions have no financial effect. In a trade, farmers individually accept the price. Buyers pay the FPO directly and arrange collection. Contact the FPO for quality or weight disputes.</p>');break
 case 'privacy':pop('Privacy','<p>This preview stores entries on this device. Use sample information only. Opening the map uses local regional data and may load additional map data from OpenFreeMap. Clear site data to remove saved entries.</p>');break
 case 'register':location.assign('/register');break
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
 case 'watch':marketForm('Crop watches',db.watches.map((w,i)=>btn('forget:'+i,w.name+' · '+w.region+' · Remove','task')).join('')+select('name','Crop',crops)+select('region','District',['Anywhere','Mandya','Mysuru']),'Watch crop',b=>{
 if(!db.watches.some(w=>w.name===b.name&&w.region===b.region))db.watches.push(b)
 filters.only=true;tab='Market';save('Showing watched crops')
 });break
 case 'forget':db.watches.splice(+k,1);filters.only=false;save('Watch removed');break
 case 'yard':marketForm('My warehouse','<p>Distances are straight-line estimates in kilometres.</p>'+field('lat','Latitude','type=number step=any min=-90 max=90 required value="'+(db.yard?.lat??'')+'"')+field('lng','Longitude','type=number step=any min=-180 max=180 required value="'+(db.yard?.lng??'')+'"')+(db.yard?btn('unyard','Clear location','link'):''),'Save location',b=>{db.yard={lat:+b.lat,lng:+b.lng};save('Warehouse saved')});break
 case 'unyard':delete db.yard;save('Location cleared');break
 case 'post':marketForm('Post requirement',select('name','Crop',crops)+select('place','District',['Anywhere','Mandya','Mysuru'])+field('qty','Quantity (qtl)','required type=number min=1 max=10000')+select('grade','Minimum grade',['A','B','C'])+field('price','Offer per quintal (₹)','required type=number min=1')+field('due','Needed by','required type=date min='+isoDay(1)+' max='+isoDay(180))+field('note','Notes (optional)','maxlength=240'),'Post requirement',b=>{
 const id='R-'+(db.needs.length+1)
 db.needs.unshift({...b,id,qty:+b.qty,price:+b.price,status:'Open'})
 db.Demand.unshift({id,name:b.name,place:b.place,Quantity:b.qty+' qtl',Price:money(+b.price)+'/qtl',Buyer:buyers[0],status:'Open','Need by':b.due,'Minimum grade':b.grade})
 tab='Requirements';save('Requirement posted')
 });break
 case 'need':{
 const r=db.needs[k]
 pop('Requirement '+r.id,`<p>${r.name} · Grade ${r.grade} or better · ${r.place}</p><p>${r.qty} qtl at ${money(r.price)}/qtl by ${r.due}</p><p>${esc(r.note)}</p>${r.status==='Open'?btn('cancelNeed:'+k,'Cancel requirement','primary'):'Cancelled'}`);break}
 case 'cancelNeed':db.needs[k].status='Cancelled';db.Demand.find(d=>d.id===db.needs[k].id).status='Cancelled';save('Requirement cancelled');break
 case 'purchase':{
 const d=db.Deals[k]
 pop('Statement · '+d.id,`<p>${d.name} · ${d.place} FPO · ${date(d.day)}</p><dl><dt>${d.qty} qtl × ${money(d.price)}</dt><dd>${money(d.amount)}</dd><dt>Platform fee</dt><dd>${money(d.amount*.015)}</dd><dt>Status</dt><dd>${d.status}</dd></dl>${d.reference?'<p>Reference '+esc(d.reference)+'</p>':''}${d.status==='Confirmed'?btn('payment:'+k,'Report payment','primary'):''}${btn('print','Print statement','pill')}`);break}
 case 'print':window.print();break
 case 'payment':marketForm('Report payment',field('reference','External payment reference'),'Submit reference',b=>{Object.assign(db.Deals[k],b,{status:'Payment reported'});save('Awaiting FPO confirmation')});break
 default:return false
 }
 return true
}
