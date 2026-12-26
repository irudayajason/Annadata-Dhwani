try{if(!localStorage.agentServer)localStorage.agentServer='https://api-production-56541bca.up.railway.app'}catch(e){}
const $=s=>document.querySelector(s),main=$('main'),nav=$('nav')
const e=s=>String(s??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('"','&quot;')
const pretty=s=>e(s).toLowerCase().replaceAll('_',' ').replace(/^./,x=>x.toUpperCase())
const money=n=>'₹'+Number(n).toLocaleString('en-IN',{maximumFractionDigits:2})
const date=s=>new Date(s).toLocaleDateString('en-IN',{day:'numeric',month:'short',year:'numeric'})
const button=(action,body,cls='secondary',label='')=>`<button type="button" data-action="${e(action)}" class="${cls}" ${label?'aria-label="'+label+'"':''}>${body}</button>`
const round=(action,name,label)=>button(action,icon(name),'round',label)
const row=(action,img,title,desc,end='')=>button(action,`<span class="badge">${icon(img)}</span><span class="copy"><strong>${e(title)}</strong><small>${e(desc)}</small></span>${end?'<span class="end">'+end+'</span>':icon('chevron-right')}`,'row')
const tag=text=>'<span class="tag">'+e(text)+'</span>'
const submit=text=>'<button class="primary">'+text+'</button>'
const empty=text=>'<p>'+text+'</p>'
const tabs=['Yard','Deals','Farmers','History']
const statuses={CONFIRMED:'Awaiting payment',PAYMENT_REPORTED:'Check payment',PAID:'Ready for pickup',PICKED_UP:'Picked up',DISPUTED:'Disputed',CANCELLED:'Cancelled'}
let tab=0,yard='',detail=false,busy=false,timer,stream,capture,current,mode=0
function message(text){
 clearTimeout(timer);$('#toast').textContent=text
 timer=setTimeout(()=>$('#toast').textContent='',4500)
}
async function run(task){
 if(busy)return
 busy=true
 const target=document.activeElement
 if(target?.tagName==='BUTTON')target.disabled=true
 try{await task()}catch(err){message(err.message)}
 finally{busy=false;if(target?.tagName==='BUTTON')target.disabled=false}
}
function stop(){stream?.getTracks().forEach(t=>t.stop());stream=null;window.Device?.endPreview?.()}
function screen(html,sub=false){
 stop();detail=sub
 nav.hidden=sub
 main.innerHTML=(sub?'<div class="line">'+round('back','arrow-left','Back')+tag(demo?'Demo · Field agent':'Field agent')+'</div>':'')+html
 main.style.animation='none';void main.offsetWidth;main.style.animation=''
 window.scrollTo(0,0)
}
// One-tap evaluation sign-in: the same public account as "Sign-in credentials" on the website. The server still checks it.
const LIVE='https://api-production-56541bca.up.railway.app',QUICK={phone:'+919800000101',pin:'2468'}
function login(){
 session++;agent=token=data=current=capture=null;queue=[];tab=mode=0;yard=''
 nav.innerHTML=''
 document.body.className='login'
 screen(brand+`<article>${landscape(0)}<div class="eyebrow">FPO field agent</div><h1>Sign in</h1>
 <form id="signin"><label>Registered phone<input name="phone" type="tel" autocomplete="tel" placeholder="+91 98765 43210" required></label>
 <label>Agent PIN<input name="pin" type="password" inputmode="numeric" autocomplete="current-password" placeholder="Enter your PIN" required></label>
 <details id="connection" ${localStorage.agentServer?'':'open'}><summary>Team server</summary><input aria-label="Team server" name="host" type="url" placeholder="https://your-server.in" value="${e(localStorage.agentServer)}"><small>Use the HTTPS address from your FPO.</small></details>
 ${submit('Sign in '+icon('arrow-right'))}</form>
 <div class="quick"><h3>Quick sign-in</h3>${button('quick','<span class="copy"><strong>FPO field agent</strong><small>'+QUICK.phone+'</small></span>'+icon('arrow-right'),'row')}</div>
 ${button('demo','Try the demo','link')}</article>`)
}
async function start(form){
 demo=!form
 if(demo){agent={id:'demo',name:'Kavya',phone:'Demo account'};server='';token=''}
 else{
 if(!form.host){$('#connection').open=true;throw Error('Enter your FPO server address.')}
 const url=new URL(form.host)
 if(url.protocol!=='https:'||url.href!==url.origin+'/')throw Error('Enter an HTTPS server address without a path.')
 server=url.origin;token=''
 const phone=form.phone.replace(/[\s()-]/g,'')
 const result=await api('login',{phone:/^\d{10}$/.test(phone)?'+91'+phone:phone,pin:form.pin})
 if(!result.agent||!result.token)throw Error('Agent sign-in failed.')
 agent=result.agent;token=result.token;localStorage.agentServer=server
 queue=await disk(queueKey())||[]
 }
 await refresh()
 document.body.className=''
 nav.innerHTML=tabs.map((label,i)=>button('tab:'+i,icon(['sprout','scale','users-round','history'][i])+label,'')).join('')
 home()
}
function back(){
 if(busy)return true
 if(detail){
 if(capture&&!confirm('Discard the unsent inspection?'))return true
 home();return true
 }
 if(tab){tab=0;home();return true}
 return false
}
function home(){
 capture=current=null
 nav.style.setProperty('--pos',tab*100+'%')
 Array.from(nav.children).forEach((b,i)=>{b.classList.toggle('active',i===tab);b.setAttribute('aria-current',i===tab?'page':'false')})
 const header=`<div class="line">${brand.replace('class="brand"','class="brand small"')}<div class="start">${demo?tag('Demo'):''}${round('refresh','refresh-cw','Refresh')}${button('profile',e(agent.name[0]),'round','Profile')}</div></div>`
 screen(header+(queue.length?button('tab:3',icon('wifi-off')+'Saved inspections · '+queue.length,'secondary'):'')+[yardPage,dealsPage,people,historyPage][tab]())
}
function yardPage(){
 const all=data.clusters.filter(c=>!yard||c.collection_point_id===yard)
 const ready=all.filter(c=>c.status==='READY'&&!queue.some(q=>q.id===c.id))
 const first=ready[0]
 const rest=all.filter(c=>!ready.includes(c))
 const cluster=c=>row('cluster:'+c.id,'wheat',pretty(c.crop_code),c.collection_point_name+' · '+c.listing_count+' lots','<b>'+c.total_qtl+' qtl</b><small>'+(queue.some(q=>q.id===c.id)?'Saved':pretty(c.status))+'</small>')
 return `<h1>Collection yard</h1><select aria-label="Collection point" id="yard"><option value="">All collection points</option>${data.points.map(p=>'<option value="'+e(p.id)+'" '+(yard===p.id?'selected':'')+'>'+e(p.name)+'</option>').join('')}</select>
 <div class="hero yardhero"><div class="inside"><img class="art" alt="" src="grain.svg"><div class="eyebrow">${ready.length} ready for inspection</div>
 <h2>${first?pretty(first.crop_code)+' · '+first.total_qtl+' qtl':'All caught up'}</h2>
 <small>${first?e(first.collection_point_name)+' · '+first.listing_count+' lots':'No samples awaiting inspection.'}</small>
 ${first?button('cluster:'+first.id,'Inspect sample '+icon('arrow-right'),''):''}</div></div>
 ${ready.length>1?'<h3>Up next</h3>'+ready.slice(1).map(cluster).join(''):''}
 ${rest.length?'<h3>Other clusters</h3>'+rest.map(cluster).join(''):''}
 ${data.requirements.length?'<details><summary>Local buyer demand ('+data.requirements.length+')</summary>'+data.requirements.map(r=>'<p><b>'+e(r.crop_name)+' · '+r.remaining_qtl+' qtl · '+money(r.price_per_qtl)+'/qtl</b><br>Grade '+e(r.min_grade)+' or better · '+r.days_left+' days left<br>'+e(r.note)+'</p>').join('')+'</details>':''}`
}
function dealsPage(history=false){
 const list=data.deals.filter(d=>['PICKED_UP','CANCELLED','DISPUTED'].includes(d.status)===history)
 return (history?'<h3>Closed deals and disputes</h3>':'<h1>Deals</h1>')+(list.map(d=>row('deal:'+d.id,'scale',d.crop_name+' · '+d.qty_qtl+' qtl',d.buyer_name+' · '+d.collection_point,'<b>'+money(d.gross_value)+'</b><small>'+statuses[d.status]+'</small>')).join('')||empty('No deals here.'))
}
function historyPage(){
 return '<h1>History</h1>'+queue.map(q=>`<article><b>${pretty(q.crop)} · Grade ${e(q.capture.grade)}</b><small>Saved on device · ${date(q.capture.captured_at)}</small>${button('sync:'+q.id,'Send inspection')}${button('remove:'+q.id,'Delete saved inspection','link')}</article>`).join('')+
 '<h3>Inspections</h3>'+(data.history.map(h=>`<details><summary>${pretty(h.crop_code)} · ${h.total_qtl} qtl · ${e(h.grade)}<small>${date(h.verified_at)}</small></summary>Moisture · ${h.moisture_pct!=null?e(h.moisture_pct)+'%':'Unrecorded'}<p>${e(h.notes)}</p>${demo&&h.photo?'<img alt="Inspected grain" src="'+e(h.photo)+'">':''}</details>`).join('')||empty('Completed inspections will appear here.'))+dealsPage(true)
}
function roster(){
 return data.farmers.map(f=>row('farmer:'+f.id,'user-round',f.name,f.village+' · '+f.phone_masked)).join('')||empty('No matching farmers.')
}
function people(){
 return '<h1>Farmers</h1><div class="segment">'+['Members','Help requests · '+data.tickets.length].map((s,i)=>button('mode:'+i,s,mode===i?'active':'')).join('')+'</div>'+(mode?(data.tickets.map(t=>row('ticket:'+t.id,'headset',t.first_name||'Caller',t.village+' · '+pretty(t.reason),tag(t.mine?'Mine':t.claimed?'Taken':'Open'))).join('')||empty('No requests waiting.')):'<input type="search" id="search" placeholder="Search by name or village" aria-label="Find farmer"><div id="members">'+roster()+'</div>')
}
function profile(){
 screen('<h1>My profile</h1><article><h2>'+e(agent.name)+'</h2><p>'+e(agent.phone)+'</p>'+tag('FPO field agent')+'<p>'+e(server||'Demo · Changes stay on this device.')+'</p></article><h3>Collection points</h3>'+data.points.map(p=>'<p>'+e(p.name)+'</p>').join('')+(demo?button('reset','Reset demo data'):'')+button('logout',icon('log-out')+'Sign out','primary'),true)
}
async function cluster(id){
 const c=current=demo?data.clusters.find(c=>c.id===id):await api('clusters/'+id)
 const ready=c.status==='READY'&&!queue.some(q=>q.id===id)
 screen(`<h1>${pretty(c.crop_code)} · ${c.total_qtl} qtl</h1>
 <p>${e(c.collection_point_name)} · ${pretty(c.status)}</p>
 <details><summary>${c.listings.length} farmer lots · average ask ${money(c.wavg_ask)}/qtl</summary>
 ${c.listings.map(l=>`<div class="row"><div>${e(l.farmer_name)}<small>${e(l.village)} · ${l.qty_qtl} qtl · ${money(l.ask_price)}/qtl</small></div>${['READY','OPEN'].includes(c.status)?button('store:'+l.id,l.stored?'Booked':'Store','link'):''}</div>`).join('')}</details>
 ${ready?`<form id="inspect"><h3>Produce photo</h3><p>${demo?'Use a sample or take a new photo.':'Take a fresh photo at the yard. Precise location is required.'}</p>
 <div id="camera"></div>${button('camera',icon('camera')+'Open camera','primary')}${demo?button('sample','Use sample photo','link'):''}
 <h3>Quality grade</h3><div class="grades">${['Premium','Standard','Below standard','Reject sample'].map((label,i)=>`<label><input type="radio" name="grade" value="${['A','B','C','REJECT'][i]}" required><span>${i===3?label:'ABC'[i]+'<small>'+label+'</small>'}</span></label>`).join('')}</div>
 <label>Moisture (%)<input name="moisture_pct" type="number" inputmode="decimal" step="0.1" min="0" max="100" placeholder="Optional"></label>
 <label>Inspection notes<textarea name="notes" rows="2" maxlength="500" placeholder="Condition, moisture or defects"></textarea></label>
 ${submit('Submit inspection')}${demo?'':button('saveOffline','Save for later')}</form>`:empty(c.grade?'Verified grade '+e(c.grade):'Inspection unlocks when the cluster is ready.')}`,true)
}
async function camera(){
 stop()
 if(!navigator.mediaDevices)throw Error('Camera unavailable. Check permissions.')
 stream=await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:'environment'}},audio:false})
 $('#camera').innerHTML='<video autoplay muted playsinline></video>'+button('snap','Capture photo','primary')
 $('video').srcObject=stream
 capture=null
}
function gps(){
 return new Promise((resolve,reject)=>navigator.geolocation.getCurrentPosition(p=>resolve({lat:p.coords.latitude,lon:p.coords.longitude,accuracy_m:p.coords.accuracy}),()=>reject(Error('Turn on precise location, then retry outside.')),{enableHighAccuracy:true,timeout:18000,maximumAge:0}))
}
async function snapshot(sample){
 const captured_at=new Date().toISOString()
 let photo='sample.jpg'
 if(!sample){
 const v=$('video'),canvas=document.createElement('canvas')
 if(!v?.videoWidth)throw Error('Wait for the camera preview.')
 const scale=Math.min(1,1280/Math.max(v.videoWidth,v.videoHeight))
 canvas.width=v.videoWidth*scale;canvas.height=v.videoHeight*scale
 canvas.getContext('2d').drawImage(v,0,0,canvas.width,canvas.height)
 photo=canvas.toDataURL('image/jpeg',.84)
 }
 stop();capture=null
 $('#camera').innerHTML='<img src="'+photo+'" alt="Sample photo"><small>Checking location…</small>'
 try{
 const position=demo?{}:await gps()
 if(position.accuracy_m>200)throw Error('Location is too imprecise. Retake outdoors.')
 capture={photo,captured_at,...position}
 $('#camera small').textContent=demo?'Demo capture · GPS skipped':'GPS accuracy ±'+Math.round(position.accuracy_m)+' m'
 }catch(err){$('#camera small').textContent='Location missing. Retake the photo.';throw err}
}
async function inspect(values,saveOnly=false){
 if(!capture)throw Error('Capture the produce photo first.')
 if(!values.grade)throw Error('Select a grade.')
 const c=current,body={...capture,...values}
 if(!body.moisture_pct)delete body.moisture_pct
 if(!confirm(saveOnly?'Save this sample on this device for later submission?':body.grade==='REJECT'?'Reject this sample?':'Submit grade '+body.grade+' for '+pretty(c.crop_code)+'?'))return
 if(!saveOnly){
 try{
 const saved=await update('clusters/'+c.id+'/verify',body,()=>{
 c.grade=body.grade;c.status=body.grade==='REJECT'?'REJECTED':'BIDDING'
 data.history.unshift({...body,crop_code:c.crop_code,total_qtl:c.total_qtl,verified_at:new Date().toISOString()})
 })
 if(saved){tab=3;home();message('Inspection recorded')}
 return
 }catch(err){if(err.status!==0)throw err}
 }
 const next=[...queue,{id:c.id,crop:c.crop_code,capture:body}]
 await disk(queueKey(),next);queue=next
 tab=3;home();message('Saved locally. Send from History within 12 hours.')
}
async function deal(id){
 const d=current=demo?data.deals.find(d=>d.id===id):await api('deals/'+id)
 const active=['CONFIRMED','PAYMENT_REPORTED','PAID'].includes(d.status)
 screen(`<h1>${e(d.crop_name)} · ${d.qty_qtl} qtl</h1>
 <p>${e(d.buyer_name)} · ${e(d.collection_point)}</p>
 <section class="hero">${landscape(2)}<div class="eyebrow">${statuses[d.status]}</div><h2>${money(d.gross_value)}</h2><small>${money(d.price_per_qtl)}/qtl · C-${e(d.cluster_code)}</small></section>
 <p>Pickup by ${date(d.pickup_by)}<br>Payment reference · ${e(d.payment_ref||'Not reported')}</p>
 ${d.status==='PAYMENT_REPORTED'?'<form id="payment"><label class="start"><input type="checkbox" required>I checked the FPO account and verified the full payment.</label>'+submit('Confirm payment')+'</form>':''}
 ${d.status==='PAID'?`<form id="pickup"><h3>Weigh each lot</h3><p>Enter actual quintals. Use zero if a lot did not arrive.</p>
 ${d.lots.map((l,i)=>`<label class="row"><span>${e(l.first_name)}<small>${e(l.village)} · agreed ${l.agreed_qtl} qtl</small></span><input type="number" name="w${i}" min="0" max="${(l.agreed_qtl*1.1).toFixed(3)}" step="0.01" inputmode="decimal" required placeholder="qtl"></label>`).join('')}
 <h3 id="amount">0 qtl · ₹0</h3>${submit('Record pickup')}</form>`:''}
 ${d.status==='PICKED_UP'?d.lots.map(l=>'<p>'+e(l.first_name)+' · '+l.actual_qtl+' qtl</p>').join(''):''}
 ${active?`<details><summary>Report a problem</summary><form id="problem"><label>Reason<textarea name="note" required maxlength="300"></textarea></label>${submit('Raise dispute')}${d.overdue?button('noShow','Buyer did not collect'):''}</form></details>`:empty(e(d.dispute_note||d.cancel_reason||''))}`,true)
}
function weights(){
 return current.lots.map((l,i)=>({listing_id:l.listing_id,actual_qtl:Number($('#pickup [name=w'+i+']').value)}))
}
async function trade(action,body,status,question){
 if(!confirm(question))return
 const d=current
 if(await update('deals/'+d.id+'/'+action,body,()=>{
 d.status=status;d.dispute_note=body.note||body.reason
 if(body.weights){
 d.lots.forEach((l,i)=>l.actual_qtl=body.weights[i].actual_qtl)
 d.qty_qtl=body.weights.reduce((a,l)=>a+l.actual_qtl,0)
 d.gross_value=d.qty_qtl*d.price_per_qtl
 }
 })){
 if(status==='PAID')await deal(d.id)
 else{tab=3;home()}
 message(statuses[status])
 }
}
function farmer(id){
 const f=current=data.farmers.find(x=>x.id===id)
 screen(`<h1>${e(f.name)}</h1><p>${e(f.village)} · ${e(f.collection_point)}<br>${e(f.phone_masked)}</p>
 <h3>Identity check</h3>${tag(pretty(f.id_verification))}
 ${f.has_id&&f.id_verification==='UNVERIFIED'?`<form id="identity"><label>Last four digits on the ID card<input name="last4" inputmode="numeric" maxlength="4" pattern="[0-9]{4}" required placeholder="${demo?'Demo code 1234':'Last four digits'}"></label>${submit('Confirm ID seen')}</form>`:''}
 <h3>Farm location</h3><p>${f.location_source==='AGENT_GPS'?'Recorded · ±'+Math.round(f.location_accuracy_m)+' m':'Stand on the farm before recording its location.'}</p>
 ${button('locate',icon('map-pin')+(demo?'Record demo location':'Record farm location'))}`,true)
}
async function member(action,body){
 const f=current
 if(await update('farmers/'+f.id+'/'+action,body,()=>{
 if(action==='id-seen'){
 if(body.last4!=='1234')throw Error('Demo code is 1234.')
 f.id_verification='SEEN_BY_AGENT'
 }else{f.location_source='AGENT_GPS';f.location_accuracy_m=body.accuracy_m}
 })){farmer(f.id);message('Member updated')}
}
function ticket(id){
 const t=current=data.tickets.find(t=>t.id===id)
 screen(`<h1>${e(t.first_name||'Caller')}</h1><p>${e(t.village)} · ${pretty(t.reason)}</p>
 ${t.review_note?empty(e(t.review_note)):''}
 ${t.proxy?'<article>'+pretty(t.proxy.crop_code)+' · '+t.proxy.qty_qtl+' qtl · '+money(t.proxy.ask_price)+'/qtl<small>'+pretty(t.proxy.status)+'</small></article>':''}
 ${!t.claimed?button('claim','Claim request','primary'):!t.mine?empty('Another agent is handling this request.'):`
 ${t.has_recording?'<div id="recording">'+button('listen','Listen to recording')+'</div>':''}
 <div id="call">${t.code_used||t.code_expired?'':button('bridge',icon('phone')+(demo?'Simulate masked call':'Start masked call'),'primary')}</div>
 ${t.can_list&&!t.proxy?`<form id="listing"><h3>Enter a farmer listing</h3><p>The farmer must confirm this listing by phone before it reaches buyers.</p>
 <label>Crop<select name="crop_code">${data.crops.map(c=>'<option value="'+e(c.code)+'">'+e(c.name)+'</option>').join('')}</select></label>
 <label>Quantity (qtl)<input type="number" inputmode="decimal" min="0.01" step="0.01" name="qty_qtl" required></label>
 <label>Ask per quintal (₹)<input type="number" inputmode="numeric" min="1" name="ask_price" required></label>${submit('Request farmer confirmation')}</form>`:''}
 <details><summary>Resolve request</summary><form id="resolve"><label>Outcome<select name="reason">${['HELPED','LISTING_ENTERED','NO_ANSWER','WRONG_NUMBER','NOT_A_FARMER','OTHER'].map(x=>'<option value="'+x+'">'+pretty(x)+'</option>').join('')}</select></label><label>Note<textarea name="note" maxlength="300"></textarea></label>${t.proxy?.status==='PENDING_CONFIRM'?empty('Closing will cancel the pending listing.'):''}${submit('Close request')}</form></details>`}`,true)
}
async function help(action,body={}){
 const t=current
 if(action==='resolve'&&!confirm('Close this help request?'))return
 if(!await update('triage/'+t.id+'/'+action,body,()=>{
 if(action==='claim')t.mine=t.claimed=t.can_list=true
 if(action==='resolve')data.tickets=data.tickets.filter(x=>x!==t)
 if(action==='proxy-listing')t.proxy={...body,status:'PENDING_CONFIRM'}
 }))return
 if(action==='resolve')home()
 else ticket(t.id)
}
async function act(action,id){
 switch(action){
 case 'demo':return start()
 case 'quick':return start({host:LIVE,...QUICK})
 case 'logout':return login()
 case 'profile':return profile()
 case 'reset':if(confirm('Replace demo records with the original examples?')){data=seed();await disk('demo',data);yard='';home()}return
 case 'back':busy=false;return back()
 case 'tab':tab=+id;return home()
 case 'mode':mode=+id;return home()
 case 'refresh':await refresh();home();return message('Up to date')
 case 'cluster':return cluster(id)
 case 'store':{
 const l=current.listings.find(x=>x.id===id)
 if(l.stored||!confirm('Book warehouse storage for this lot?'))return
 if(await update('storage',{listing_id:id},()=>l.stored=true)){home();message('Storage booked')}
 return
 }
 case 'camera':return camera()
 case 'snap':return snapshot(false)
 case 'sample':return snapshot(true)
 case 'saveOffline':if($('#inspect').reportValidity())return inspect(Object.fromEntries(new FormData($('#inspect'))),true);return
 case 'sync':await syncItem(id);home();message('Inspection submitted');await refresh();return home()
 case 'remove':if(confirm('Delete this unsent inspection?')){await removeQueued(id);home()}return
 case 'deal':return deal(id)
 case 'noShow':return trade('no-show',{reason:$('#problem textarea').value},'CANCELLED','Report a missed pickup?')
 case 'farmer':return farmer(id)
 case 'locate':{
 if(!confirm('Record this location for the selected farm?'))return
 const pos=demo?{accuracy_m:12}:await gps()
 if(pos.accuracy_m>50)throw Error('GPS must be accurate to 50 m. Try again outside.')
 return member('location',pos)
 }
 case 'ticket':return ticket(id)
 case 'claim':return help('claim')
 case 'listen':{
 const src=await api('triage/'+current.id+'/recording')
 $('#recording').innerHTML='<audio controls src="'+e(src)+'"></audio>'
 return
 }
 case 'bridge':{
 const result=demo?{verbal_code:'36',mode:'simulated'}:await api('triage/'+current.id+'/bridge',{})
 $('#call').innerHTML='<article><h2>'+e(result.verbal_code)+'</h2><p>'+(result.mode==='simulated'?'Simulated call. No phone will ring.':'Read this code to the farmer when connected.')+'</p></article>'
 return
 }
 }
}
document.onclick=event=>{
 const b=event.target.closest('[data-action]')
 if(b)run(()=>act(...b.dataset.action.split(':')))
}
document.onsubmit=event=>{
 event.preventDefault()
 const values=Object.fromEntries(new FormData(event.target))
 run(async()=>{
 switch(event.target.id){
 case 'signin':return start(values)
 case 'inspect':return inspect(values)
 case 'identity':return member('id-seen',values)
 case 'payment':return trade('payment-confirmed',{},'PAID','Confirm receipt of '+money(current.gross_value)+'?')
 case 'problem':return trade('dispute',values,'DISPUTED','Send this dispute for review?')
 case 'pickup':{
 const lots=weights()
 if(!lots.some(l=>l.actual_qtl>0))throw Error('Enter at least one positive weight.')
 return trade('pickup',{weights:lots},'PICKED_UP','Record '+$('#amount').textContent+'? This cannot be undone.')
 }
 case 'listing':return help('proxy-listing',{...values,qty_qtl:+values.qty_qtl,ask_price:+values.ask_price})
 case 'resolve':return help('resolve',values)
 }
 })
}
document.onchange=event=>{
 if(event.target.id==='yard'){yard=event.target.value;home()}
}
let searchTimer,searchVersion=0
document.oninput=event=>{
 if(event.target.closest('#pickup')){
 const total=weights().reduce((a,l)=>a+l.actual_qtl,0)
 $('#amount').textContent=total.toFixed(2)+' qtl · '+money(total*current.price_per_qtl)
 }
 if(event.target.id==='search'){
 const input=event.target,q=input.value.toLowerCase(),version=++searchVersion
 if(demo)document.querySelectorAll('#members button').forEach(b=>b.hidden=!b.innerText.toLowerCase().includes(q))
 else{
 clearTimeout(searchTimer)
 searchTimer=setTimeout(async()=>{
 try{
 const result=await api('farmers?q='+encodeURIComponent(q))
 if(input.isConnected&&version===searchVersion){data.farmers=result;$('#members').innerHTML=roster()}
 }catch(err){message(err.message)}
 },300)
 }
 }
}
document.addEventListener('visibilitychange',()=>{
 if(document.hidden&&stream){stop();$('#camera').innerHTML='<p>Camera paused. Open it again to continue.</p>'}
})
login()
