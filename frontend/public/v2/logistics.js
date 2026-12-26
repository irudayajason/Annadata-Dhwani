// The web dashboard's side of transport.js, and local driver rates for administrators and FPO managers.
const VEHICLES=['Tata Ace','Bolero Pickup','Eicher 407','10-Ton Truck']
const TOWNS=[['Keregodu','Mandya',12.6368,76.9144],['Mandya town','Mandya',12.5239,76.8962],['Maddur','Mandya',12.5849,77.0449],['Malavalli','Mandya',12.3864,77.0589],['Nagamangala','Mandya',12.8196,76.7542],['Mysuru','Mysuru',12.3041,76.653],['Tumakuru','Tumakuru',13.3379,77.1173],['Hassan','Hassan',13.0033,76.1004],['Doddaballapura','Bengaluru Rural',13.293,77.5431],['Hubballi','Dharwad',15.3518,75.138]]
const put=(p,b)=>call('PUT',p,b)
const readable=promise=>promise.catch(e=>{throw Object.assign(new Error(say(e)),{code:e.body?.error})})
const TransportHost={
 get:p=>readable(get(p)),post:(p,b)=>readable(post(p,b)),saveWarehouse:b=>readable(put('/api/buyers/me/warehouse',b)),
 show(title,html){if(modal.open)modal.close();pop(title,html);return modal},
 notify:text=>notify(text),icon:n=>icon(n,16),
 saved(s,more){db.logistics=s;if(!more)modal.close();if(role===3)render();notify('Warehouse saved')},
}
// a dialog replaced by another one also closes: only drop the map when nothing is open
document.querySelector('dialog').addEventListener('close',e=>{if(!e.target.open)Transport.drop()})
const transportButton=cid=>role===3?'<div class="tp-card">'+btn('transport:'+cid,icon('map-pin',16)+'Check Distance & Transport')+Transport.lock(cid)+'</div>':''

async function driverRates(){
 let list
 try{list=(await get('/api/drivers')).drivers}catch(err){return notify(say(err))}
 pop('Local drivers',`<p>Buyers see a new rate on their next check. Prices they have already locked in do not change.</p>
 ${list.map(d=>`<form class="task rate" data-id="${d.id}"><span><b>${esc(d.name)}</b><small>${esc(d.vehicle_type)} · ${d.capacity_quintals} qtl · ${esc(d.base_village||d.base_district)}${d.is_sample?' · Sample':''}</small>
 <small><label><input type="checkbox" name="is_available" ${d.is_available?'checked':''}> Available</label></small></span>
 <label>₹/km<input name="rate_per_km" type="number" step="any" min="1" max="1000" value="${d.rate_per_km}" required></label><label>Loaders ₹<input name="loader_fee_flat" type="number" step="any" min="0" max="10000" value="${d.loader_fee_flat}" required></label><button class="pill">Save</button></form>`).join('')}
 <details><summary>Add a driver</summary><form id="driver">
 <label>Name<input name="name" required maxlength="80"></label><label>Phone<input name="phone" type="tel" required pattern="[+]?[0-9]{10,13}"></label>
 <label>Vehicle<select name="vehicle_type">${options(VEHICLES,'Tata Ace')}</select></label><label>Capacity (qtl)<input name="capacity_quintals" type="number" min="1" max="1000" step="any" required></label>
 <label>Based at<select name="town">${TOWNS.map((t,i)=>`<option value="${i}">${t[0]} · ${t[1]}</option>`).join('')}</select></label><label>Rate per km (₹)<input name="rate_per_km" type="number" min="1" max="1000" step="any" required></label>
 <label><input type="checkbox" name="includes_loaders">Loaders included in the rate</label><label>Extra loader fee (₹, 0 if none)<input name="loader_fee_flat" type="number" min="0" max="10000" step="any" value="0" required></label>
 <label><input type="checkbox" name="fpo_verified">Verified by the FPO</label><button class="primary">Add driver</button></form></details>`)
 const send=async(request,done)=>{modal.close();try{await request;notify(done);driverRates()}catch(err){notify(say(err))}}
 modal.querySelectorAll('form.rate').forEach(f=>f.onsubmit=e=>{e.preventDefault();send(call('PATCH','/api/drivers/'+f.dataset.id,{rate_per_km:+f.rate_per_km.value,loader_fee_flat:+f.loader_fee_flat.value,is_available:f.is_available.checked}),'Rate saved')})
 $('#driver').onsubmit=e=>{
  e.preventDefault()
  const b=Object.fromEntries(new FormData(e.target)),[base_village,base_district,lat,lng]=TOWNS[b.town];delete b.town
  send(post('/api/drivers',{...b,base_village,base_district,lat,lng,includes_loaders:b.includes_loaders==='on',fpo_verified:b.fpo_verified==='on'}),'Driver added')
 }
}

function handleLogistics(action,k){
 switch(action){
  case 'yard':Transport.setup();break
  case 'transport':Transport.quote(k);break
  case 'drivers':driverRates();break
  default:return false
 }
 return true
}
