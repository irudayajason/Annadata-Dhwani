// Warehouse map setup, road distance and driver comparison. Shared by the web dashboard and the Buyer app:
// frontend/public/v2/transport.js and android/buyer-android/assets/transport.js must stay identical (tests/test_frontend_mirror.py).
// Each page provides TransportHost: get, post, saveWarehouse, show(title,html) -> element, notify, icon, saved, selected.
const Transport=(()=>{
 const HUBS=[['Yeshwanthpur, Bengaluru','Yeshwanthpur APMC Yard, Bengaluru','Bengaluru Urban',13.016,77.5451],['Mysuru','Mysuru','Mysuru',12.3041,76.653],['Mandya','Mandya','Mandya',12.5239,76.8962],['Tumakuru','Tumakuru','Tumakuru',13.3379,77.1173],['Hassan','Hassan','Hassan',13.0033,76.1004],['Hubballi','Hubballi','Dharwad',15.3518,75.138]]
 const TRIPS=[['ONE_WAY','One way'],['ROUND_TRIP','Round trip']]
 const safe=v=>String(v??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('"','&quot;')
 const inr=n=>n==null?'—':'₹'+Math.round(n).toLocaleString('en-IN')
 const rate=n=>'₹'+Number(n).toLocaleString('en-IN',{maximumFractionDigits:2})+'/km'
 const time=m=>m<60?m+' min':Math.floor(m/60)+' hr'+(m%60?' '+m%60+' min':'')
 const toggle=(name,value)=>`<div class="tp-toggle" role="radiogroup" aria-label="Trip type">${TRIPS.map(([k,l])=>`<label><input type="radio" name="${name}" value="${k}" ${k===value?'checked':''}><span>${l}</span></label>`).join('')}</div>`
 const byRoad=r=>(r.distance_source==='osrm_road'?r.distance_km+' km by road':'about '+r.distance_km+' km by road (estimate)')
 let map,watcher,roads={distances:{},selections:{}},loaded=0,visit=0

 function drop(){visit++;watcher?.disconnect();map?.remove();map=watcher=null}
 function open(title,html){
  drop()
  const root=TransportHost.show(title,'<div class="tp">'+html+'<p class="tp-msg" role="status"></p></div>')
  return root.querySelector('.tp')
 }
 const tell=(root,text)=>{root.querySelector('.tp-msg').textContent=text||''}
 function draw(el,options){
  map=L.map(el,{...options,zoomAnimation:false,fadeAnimation:false,markerZoomAnimation:false})
  map.attributionControl.setPrefix(false)
  new MarketTiles().addTo(map)
  const m=map
  watcher=new ResizeObserver(()=>m.invalidateSize({pan:false}));watcher.observe(el)
  return map
 }
 const dot=(point,label,color)=>L.circleMarker(point,{radius:8,color:'#fffefa',weight:3,fillColor:color,fillOpacity:1}).bindTooltip(safe(label),{permanent:true,direction:'top',offset:[0,-8]})

 // ---- warehouse
 async function setup(after){
  let s
  try{s=await TransportHost.get('/api/buyers/me/warehouse')}catch(e){return TransportHost.notify(e.message)}
  const root=open('Warehouse & Transport Setup',`
  <form class="tp-form" autocomplete="off"><label class="tp-field">Find your warehouse
  <input type="search" class="tp-q" placeholder="City, APMC yard, area or town" aria-label="Find your warehouse"></label>
  <div class="tp-hits" aria-live="polite"></div>
  <div class="tp-chips">${HUBS.map((h,i)=>`<button type="button" data-hub="${i}">${h[0]}</button>`).join('')}</div>
  <div class="tp-map tp-pick" aria-label="Map: tap to place your warehouse"></div>
  <button type="button" class="tp-here">${TransportHost.icon('map-pin')}Use My Current Location</button>
  <p class="tp-address"></p>
  <label class="tp-field">Warehouse name<input name="warehouse_name" maxlength="80" required value="${safe(s.warehouse_name)}" placeholder="e.g. Yeshwanthpur APMC Godown"></label>
  <label class="tp-field">Your Fleet / Transport Cost (₹ / km)<input name="own_cost_per_km" type="number" inputmode="decimal" min="1" max="1000" step="any" required value="${s.own_cost_per_km}"></label>
  <small>Used to calculate your real transport cost from any village cluster to your warehouse.</small>
  ${toggle('default_trip_type',s.default_trip_type)}
  <button class="primary">Save Warehouse &amp; Rate</button></form>`)
  const f=root.querySelector('form'),name=f.elements.warehouse_name,hits=root.querySelector('.tp-hits'),line=root.querySelector('.tp-address')
  const mine=visit
  let pin=s.configured?{lat:s.warehouse_lat,lng:s.warehouse_lng,address:s.warehouse_address,district:s.warehouse_district}:null
  let auto=!s.warehouse_name||(s.warehouse_address||'').startsWith(s.warehouse_name),turn=0,timer        // auto: the name came from the map, so the next place may replace it
  const m=draw(root.querySelector('.tp-map')).setView(pin||[12.75,77.1],pin?12:8)
  const marker=L.marker(pin||[0,0],{draggable:true,title:'Your warehouse',icon:L.divIcon({className:'tp-pin',html:'<i></i>',iconSize:[30,38],iconAnchor:[15,37]})})
  const show=()=>{
   line.innerHTML=pin?'<b>'+safe(pin.address||name.value||'Pinned location')+'</b><small>'+pin.lat.toFixed(4)+', '+pin.lng.toFixed(4)+'</small>':'Search, choose a hub or tap the map.'
   if(pin)marker.setLatLng(pin).addTo(m)
  }
  const choose=(p,zoom)=>{
   turn++;pin={lat:p.lat,lng:p.lng,address:p.address,district:p.district}
   if(auto||!name.value.trim()){name.value=p.label.slice(0,80);auto=true}
   hits.innerHTML='';tell(root,'');show()
   if(zoom)m.setView(pin,zoom)
  }
  const drag=async(at,zoom)=>{
   const my=++turn
   pin={lat:at.lat,lng:at.lng,address:'Reading the address…',district:''};show()
   if(zoom)m.setView(pin,zoom)
   try{
    const p=await TransportHost.get('/api/geo/reverse?lat='+at.lat.toFixed(6)+'&lng='+at.lng.toFixed(6))
    if(my===turn&&mine===visit)choose({...p,lat:at.lat,lng:at.lng})
   }catch(e){if(my===turn&&mine===visit){pin.address='';show();tell(root,e.message)}}
  }
  show()
  m.on('click',e=>drag(e.latlng.wrap()))
  marker.on('dragend',()=>drag(marker.getLatLng().wrap()))
  name.oninput=()=>{auto=false}
  root.querySelectorAll('[data-hub]').forEach(b=>b.onclick=()=>{const [,label,district,lat,lng]=HUBS[b.dataset.hub];choose({label,address:label+', Karnataka',district,lat,lng},12)})
  root.querySelector('.tp-here').onclick=()=>{
   if(!navigator.geolocation)return tell(root,'This device cannot share a location. Search or choose a hub.')
   tell(root,'Finding your location…')
   navigator.geolocation.getCurrentPosition(p=>{if(mine===visit){tell(root,'');drag({lat:p.coords.latitude,lng:p.coords.longitude},14)}},
    ()=>{if(mine===visit)tell(root,'Location was not shared. Search or choose a hub.')},{timeout:12000,maximumAge:60000})
  }
  const q=root.querySelector('.tp-q')
  const find=async()=>{
   const text=q.value.trim()
   if(text.length<3){hits.innerHTML='';return}
   if(!hits.innerHTML)hits.innerHTML='<p>Searching…</p>'
   try{
    const {results}=await TransportHost.get('/api/geo/search?q='+encodeURIComponent(text))
    if(mine!==visit||q.value.trim()!==text)return
    hits.innerHTML=results.map((r,i)=>`<button type="button" data-hit="${i}"><b>${safe(r.label)}</b><small>${safe(r.address)}</small></button>`).join('')||'<p>No place found. Try a nearby town or tap the map.</p>'
    hits.querySelectorAll('[data-hit]').forEach(b=>b.onclick=()=>{choose(results[b.dataset.hit],14);q.value=''})
   }catch(e){if(mine===visit&&q.value.trim()===text){hits.innerHTML='';tell(root,e.message)}}
  }
  q.oninput=()=>{clearTimeout(timer);timer=setTimeout(find,450)}
  q.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();const first=hits.querySelector('button');first?first.click():(clearTimeout(timer),find())}}
  f.onsubmit=async e=>{
   e.preventDefault()
   if(!pin)return tell(root,'Choose where your warehouse is first.')
   const save=f.querySelector('.primary');save.disabled=true
   try{
    const now=await TransportHost.saveWarehouse({warehouse_name:name.value,warehouse_address:pin.address==='Reading the address…'?'':pin.address,warehouse_district:pin.district,warehouse_lat:pin.lat,warehouse_lng:pin.lng,own_cost_per_km:+f.elements.own_cost_per_km.value,default_trip_type:f.elements.default_trip_type.value})
    roads.distances={}
    TransportHost.saved(now,!!after)
    load(true)
    if(after)await after()
   }catch(err){if(mine===visit){save.disabled=false;tell(root,err.message)}else TransportHost.notify(err.message)}
  }
 }

 // ---- quote
 const sum=(km,r,trips,loader,total)=>`${km} km × ${rate(r)}${trips>1?' × '+trips+' trips':''}${loader?' + '+inr(loader)+' loaders':''} = <b>${inr(total)}</b>`
 function driver(d,q){
  const c=q.selection,mine=c?.driver_id===d.id&&c.trip_type===q.trip_type&&c.total_cost===d.driver_total_cost
  const saves=d.savings_vs_own_fleet
  return `<article class="tp-driver${mine?' tp-chosen':''}"><div class="tp-top"><div><b>${safe(d.name)}</b><small>${safe(d.vehicle_type)} · ${d.capacity_quintals} qtl · ${safe(d.base_village||d.base_district)}</small></div><strong>${inr(d.driver_total_cost)}</strong></div>
  <div class="tp-tags"><span>✓ FPO verified</span><span>${d.includes_loaders?'Loaders included':d.loader_fee_flat?'Loaders '+inr(d.loader_fee_flat):'No loaders'}</span>${d.rating?`<span>★ ${d.rating} · ${d.completed_trips} trips</span>`:''}${d.is_sample?'<span>Sample</span>':''}</div>
  ${d.fpo_name?`<small>Verified by ${safe(d.fpo_name)}</small>`:''}
  <p>${sum(q.effective_km,d.rate_per_km,d.trips,d.loader_fee_flat,d.driver_total_cost)}</p>
  ${saves>0?`<p class="tp-save">Save ${inr(saves)} (${d.savings_pct}% less than your own fleet)</p>`:saves<0?`<small>${inr(-saves)} more than your own fleet</small>`:''}
  ${d.landed_total!=null?`<div class="tp-row"><span>Total landed cost</span><b>${inr(d.landed_total)}</b></div>`:''}
  ${mine?'<p class="tp-done">✓ Selected</p>':`<button type="button" class="primary" data-pick="${safe(d.id)}">${c?.driver_id===d.id?'Update to This Price':'Select This Driver'}</button>`}</article>`
 }
 function costs(q){
  const l=q.landed,c=q.selection,w=q.warehouse
  const basis={DEAL:'your deal price',BEST_BID:'the best bid',MIN_ASK:'the lowest ask'}[l.price_basis]
  return `${c?`<div class="tp-locked"><b>Locked in: ${safe(c.name)} · ${inr(c.total_cost)}</b><small>${safe(c.vehicle_type)} · ${c.trip_type==='ROUND_TRIP'?'Round trip':'One way'} · ${c.distance_km} km each way${c.warehouse_name?' · to '+safe(c.warehouse_name):''}</small>
  ${c.landed_total!=null?`<div class="tp-row"><span>Total landed cost</span><b>${inr(c.landed_total)}</b></div>`:''}
  <small>${c.is_sample?'Sample driver for this demonstration. Please do not call the number.':'Call '+safe(c.phone)+' to confirm the pickup.'}</small></div>`:''}
  <article class="tp-own"><h3>Your own transport</h3><p>${sum(q.effective_km,q.own_cost_per_km,1,0,q.own_fleet_cost)}</p>
  ${l.crop_value!=null?`<div class="tp-row"><span>Crop value · ${q.qty_qtl} qtl at ${basis}</span><b>${inr(l.crop_value)}</b></div><div class="tp-row"><span>Platform fee (1.5%)</span><b>${inr(l.platform_fee)}</b></div><div class="tp-row"><span>Your transport</span><b>${inr(q.own_fleet_cost)}</b></div><div class="tp-row tp-total"><span>Total landed cost</span><b>${inr(l.own_fleet_total)}</b></div>`:''}</article>
  <h3>Trusted local drivers &amp; loaders</h3>
  ${q.drivers.map(d=>driver(d,q)).join('')||'<p>No verified driver is listed near this lot yet.</p>'}
  <small>Freight only: tolls and waiting time are extra. The platform does not take transport payments.</small>`
 }
 async function quote(cid,trip){
  const ask=t=>TransportHost.post('/api/logistics/transport-quote',{cluster_id:cid,...(t?{trip_type:t}:{})})
  let q
  try{q=await ask(trip)}catch(e){
   if(e.code==='NO_WAREHOUSE'){TransportHost.notify('Set your warehouse first');return setup(()=>quote(cid,trip))}
   return TransportHost.notify(e.message)
  }
  const w=q.warehouse,o=q.origin
  const link='https://www.google.com/maps/dir/?api=1&origin='+w.warehouse_lat+','+w.warehouse_lng+'&destination='+o.lat+','+o.lng+'&travelmode=driving'
  const root=open('Distance & transport',`<p class="tp-route"><b>${safe(w.warehouse_name)}</b> ↔ <b>${safe(o.village)}, ${safe(o.district)}</b><small>${safe(q.crop_name)} · C-${safe(q.cluster_code)} · ${q.qty_qtl} qtl</small></p>
  <p class="tp-km">${q.distance_source==='osrm_road'?`<b>${q.distance_km} km</b> via road`:`<b>~${q.distance_km} km</b> estimated road distance`} · ~${time(q.duration_minutes)}</p>
  ${q.distance_source==='osrm_road'?'':'<small>The free route service is not answering, so this is an estimate. Open this again in a minute.</small>'}
  <div class="tp-map" aria-label="Road route map"></div>
  <div class="tp-links"><a href="${link}" target="_blank" rel="noopener">Open in Google Maps</a><button type="button" class="tp-change">Change warehouse or rate</button></div>
  ${toggle('tp_trip',q.trip_type)}<div class="tp-costs"></div>`)
  const mine=visit,box=root.querySelector('.tp-costs')
  const m=draw(root.querySelector('.tp-map'),{scrollWheelZoom:false,dragging:!matchMedia('(pointer:coarse)').matches}),ends=[[w.warehouse_lat,w.warehouse_lng],[o.lat,o.lng]]
  const path=q.route_geojson?L.geoJSON(q.route_geojson,{style:{color:'#654d3e',weight:5,opacity:.85}}):L.polyline(ends,{color:'#654d3e',weight:3,dashArray:'6 8'})
  m.fitBounds(path.getBounds().extend(ends[0]).extend(ends[1]),{padding:[34,34]})
  path.addTo(m);dot(ends[0],'Warehouse','#654d3e').addTo(m);dot(ends[1],o.village,'#8d9059').addTo(m)
  let turn=0
  const fill=()=>{
   box.innerHTML=costs(q)
   box.querySelectorAll('[data-pick]').forEach(b=>b.onclick=async()=>{
    b.disabled=true
    try{
     await TransportHost.post('/api/lots/'+cid+'/select-driver',{driver_id:b.dataset.pick,trip_type:q.trip_type})
     const next=await ask(q.trip_type)
     load(true);TransportHost.selected?.(cid)
     if(mine===visit){q=next;fill();tell(root,'Driver saved to your order.');box.querySelector('.tp-locked')?.scrollIntoView({block:'nearest'})}
    }catch(e){if(mine===visit){b.disabled=false;tell(root,e.message)}}
   })
  }
  fill()
  root.querySelector('.tp-change').onclick=()=>setup(()=>quote(cid,q.trip_type))
  root.querySelectorAll('[name=tp_trip]').forEach(r=>r.onchange=async()=>{
   const my=++turn
   box.classList.add('tp-wait')
   try{const next=await ask(r.value);if(my===turn&&mine===visit){q=next;tell(root,'');fill()}}
   catch(e){if(my===turn&&mine===visit){tell(root,e.message);root.querySelector(`[value=${q.trip_type}]`).checked=true}}
   if(my===turn)box.classList.remove('tp-wait')
  })
 }

 // ---- lot cards: road km and the locked driver appear as soon as the server answers
 const roadText=cid=>{const r=roads.distances[cid];return r?' · '+byRoad(r):''}
 const lockText=cid=>{const s=roads.selections[cid];return s?'✓ '+s.name+' · '+inr(s.total_cost)+' transport'+(s.landed_total!=null?' · landed '+inr(s.landed_total):''):''}
 const road=cid=>`<span data-road="${safe(cid)}">${safe(roadText(cid))}</span>`
 const lock=cid=>`<small class="tp-lock" data-lock="${safe(cid)}">${safe(lockText(cid))}</small>`
 async function load(force){
  if(!force&&Date.now()-loaded<60000)return
  const at=loaded=Date.now()
  try{
   const r=await TransportHost.get('/api/logistics/distances')
   if(at!==loaded)return
   roads=r
   document.querySelectorAll('[data-road]').forEach(el=>{el.textContent=roadText(el.dataset.road)})
   document.querySelectorAll('[data-lock]').forEach(el=>{el.textContent=lockText(el.dataset.lock)})
  }catch{if(at===loaded)loaded=0}
 }
 function reset(){drop();roads={distances:{},selections:{}};loaded=0}
 return {setup,quote,road,lock,load,reset,drop,HUBS}
})()
