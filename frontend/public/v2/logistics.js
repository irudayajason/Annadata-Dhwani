// Buyer warehouse setup, distance and freight check on a lot, and local driver rates. Everything is saved on the server.
const HUBS=[['Bengaluru',12.9716,77.5946],['Mysuru',12.2958,76.6394],['Mandya',12.5242,76.8958],['Tumakuru',13.3379,77.1173],['Hassan',13.0033,76.1004],['Ramanagara',12.7217,77.2812],['Hubballi',15.3647,75.124],['Davanagere',14.4644,75.9218],['Shivamogga',13.9299,75.5681],['Mangaluru',12.9141,74.856],['Kochi',9.9312,76.2673]]
const VEHICLES=['Tata Ace','Bolero Pickup','407 Truck','10-Ton Truck']
const hubOptions=()=>'<option value="">Choose a hub</option>'+HUBS.map(([n],i)=>`<option value="${i}">${n}</option>`).join('')
const rupees=n=>money(Math.round(n))
const transportButton=cid=>btn('transport:'+cid,icon('map-pin',16)+'Check Distance & Transport','pill')

function warehouseSetup(){
 const s=db.logistics||{}
 pop('Warehouse & Transport Setup',`<p>Saved to your buyer account. Distances are straight-line, not road distances.</p>
 <form id="warehouse"><label>Regional hub<select name="hub">${hubOptions()}</select></label>
 <button type="button" class="pill" id="locate">${icon('map-pin',16)}Use Current Location</button>
 <label>Warehouse name or town<input name="warehouse_name" required maxlength="80" value="${esc(s.warehouse_name||'')}"></label>
 <label>Latitude<input name="warehouse_lat" type="number" step="any" min="-90" max="90" required value="${s.warehouse_lat??''}"></label>
 <label>Longitude<input name="warehouse_lng" type="number" step="any" min="-180" max="180" required value="${s.warehouse_lng??''}"></label>
 <label>Your own transport cost per km (₹)<input name="own_cost_per_km" type="number" step="any" min="1" max="1000" required value="${s.own_cost_per_km??28}"></label>
 <button class="primary">Save</button></form>`)
 const f=modal.querySelector('#warehouse'),put=(name,lat,lng)=>{f.warehouse_name.value=name;f.warehouse_lat.value=lat;f.warehouse_lng.value=lng}
 f.hub.onchange=()=>{const h=HUBS[f.hub.value];if(h&&f.hub.value!=='')put(...h)}
 $('#locate').onclick=()=>{
  if(!navigator.geolocation)return notify('This browser cannot share a location. Choose a hub.')
  navigator.geolocation.getCurrentPosition(p=>put('Current location',+p.coords.latitude.toFixed(5),+p.coords.longitude.toFixed(5)),
   ()=>notify('Location was not shared. Choose a hub.'),{timeout:10000})
 }
 f.onsubmit=async e=>{
  e.preventDefault()
  const b=Object.fromEntries(new FormData(f));delete b.hub
  try{db.logistics=await post('/api/buyer/logistics',b);modal.close();render();notify('Warehouse saved')}catch(err){notify(say(err))}
 }
}

async function checkTransport(cid){
 let t
 try{t=await get('/api/clusters/'+cid+'/transport')}catch(err){return notify(say(err))}
 const o=t.origin,s=t.warehouse
 if(!s.configured){
  return pop('Distance & transport',`<p>${esc(o.name)} · ${esc(o.district)}</p><p>${role===3?'Set your warehouse to see distance and freight.':'Only a buyer with a saved warehouse sees distances.'}</p>${role===3?btn('yard','Warehouse & Transport Setup','primary'):''}`)
 }
 const route=`https://www.google.com/maps/dir/?api=1&origin=${s.warehouse_lat},${s.warehouse_lng}&destination=${o.lat},${o.lng}`
 pop('Distance & transport',`<p><b>~${t.distance_km} km straight-line</b> · ${esc(s.warehouse_name)} → ${esc(o.name)}, ${esc(o.district)}</p>
 <p><a href="${route}" target="_blank" rel="noopener">Open route in Google Maps</a></p>
 <dl><dt>Your own fleet · ₹${s.own_cost_per_km}/km</dt><dd>${rupees(t.own_cost)}</dd></dl>
 <h3>FPO-verified local drivers near this lot</h3>
 ${t.drivers.map(d=>`<div class="task"><span><b>${esc(d.name)}</b><small>${esc(d.vehicle_type)} · ${d.capacity_quintals} qtl · ${esc(d.base_district)} · ₹${d.rate_per_km}/km → ${rupees(d.cost)}</small>
 ${d.trips>1?`<small>This lot (${t.qty_qtl} qtl) needs ${d.trips} trips with this vehicle; cost shown is one trip.</small>`:d.savings>0?`<small><b>Save ${rupees(d.savings)} with Local Verified Driver</b></small>`:''}
 ${t.requested_driver_id===d.id?`<small>Selected · call ${esc(d.phone)} to confirm</small>`:''}</span>
 ${role===3&&t.requested_driver_id!==d.id?btn('askDriver:'+cid+':'+d.id,'Select driver','pill'):''}</div>`).join('')||'<p>No verified driver is listed near this lot yet.</p>'}
 <small>One-way estimate for one trip, excluding loading, tolls and return. Sample drivers and rates on this evaluation server.</small>`)
}

async function driverRates(){
 let list
 try{list=(await get('/api/drivers')).drivers}catch(err){return notify(say(err))}
 pop('Local drivers',`<p>Change a rate and buyers see it on their next check.</p>
 ${list.map(d=>`<form class="task rate" data-id="${d.id}"><span><b>${esc(d.name)}</b><small>${esc(d.vehicle_type)} · ${esc(d.base_district)}</small></span><label>₹/km<input name="rate_per_km" type="number" step="any" min="1" max="1000" value="${d.rate_per_km}" required></label><button class="pill">Save</button></form>`).join('')}
 <details><summary>Add a driver</summary><form id="driver">
 <label>Name<input name="name" required maxlength="80"></label><label>Phone<input name="phone" type="tel" required pattern="[+]?[0-9]{10,13}"></label>
 <label>Vehicle<select name="vehicle_type">${options(VEHICLES,'Tata Ace')}</select></label><label>Capacity (qtl)<input name="capacity_quintals" type="number" min="1" max="1000" step="any" required></label>
 <label>Base town<select name="hub" required>${hubOptions()}</select></label><label>Rate per km (₹)<input name="rate_per_km" type="number" min="1" max="1000" step="any" required></label>
 <label class="task">Verified by the FPO<input type="checkbox" name="fpo_verified"></label><button class="primary">Add driver</button></form></details>`)
 const send=async(body,done)=>{try{await post('/api/drivers',body);notify(done);driverRates()}catch(err){notify(say(err))}}
 modal.querySelectorAll('form.rate').forEach(f=>f.onsubmit=e=>{e.preventDefault();modal.close();send({id:f.dataset.id,rate_per_km:+f.rate_per_km.value},'Rate saved')})
 $('#driver').onsubmit=e=>{
  e.preventDefault()
  const b=Object.fromEntries(new FormData(e.target)),h=HUBS[b.hub];delete b.hub
  modal.close();send({...b,base_district:h[0],lat:h[1],lng:h[2],fpo_verified:b.fpo_verified==='on'},'Driver added')
 }
}

function handleLogistics(action,k,i){
 switch(action){
  case 'yard':warehouseSetup();break
  case 'transport':checkTransport(k);break
  case 'askDriver':post('/api/clusters/'+k+'/driver',{driver_id:i}).then(()=>checkTransport(k)).catch(e=>notify(say(e)));break
  case 'drivers':driverRates();break
  default:return false
 }
 return true
}
