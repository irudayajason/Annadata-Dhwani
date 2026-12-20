const main=document.querySelector('main'),nav=document.querySelector('nav')
let kn=localStorage.lang==='kn', page='login', previous='home', selected, draft
const t=(en,ka)=>kn?ka:en
const money=n=>'₹'+n.toLocaleString('en-IN',{maximumFractionDigits:2})
const crops=[['Ragi','ರಾಗಿ',3565],['Paddy','ಭತ್ತ',2250],['Maize','ಮೆಕ್ಕೆಜೋಳ',2320],['Black gram','ಉದ್ದು',6980]]
const crop=i=>crops[i][kn?1:0], unit=()=>t('qtl','ಕ್ವಿಂ'),yard=()=>t('Keregodu FPO yard · Mandya','ಕೆರೆಗೋಡು ರೈತ ಸಂಘ · ಮಂಡ್ಯ')
const seed=()=>[{crop:0,q:6,ask:3500,bid:3600,status:'offer'},{crop:1,q:12,ask:2260,status:'open'}]
let lots=JSON.parse(localStorage.lots||'null')||seed()
function save(){localStorage.lots=JSON.stringify(lots)}
const button=(action,body,cls='primary')=>`<button type="button" class="${cls}" data-action="${action}">${body}</button>`
const line=(a,b)=>`<div class="fact"><span>${a}</span><b>${b}</b></div>`
const row=(a,i,title,desc,end='')=>button(a,`<span class="badge">${icon(i)}</span><span class="copy"><strong>${title}</strong><small>${desc}</small></span>${end}${icon('chevron-right')}`,'row')
const header=(title,desc)=>`<h1>${title}</h1><p>${desc}</p>`
const lang=()=>button('lang',t('ಕನ್ನಡ','English'),'tag')
const market=()=>crops.map((c,i)=>row('new:'+i,'wheat',crop(i),t('Per quintal','ಪ್ರತಿ ಕ್ವಿಂಟಲ್'),'<b>'+money(c[2])+'</b>')).join('')
function state(l){return {open:t('Collecting','ಸಂಗ್ರಹಣೆ'),offer:t('Offer received','ಆಫರ್ ಬಂದಿದೆ'),accepted:t('Accepted · awaiting pool','ಒಪ್ಪಲಾಗಿದೆ · ದೃಢೀಕರಣ ಬಾಕಿ'),declined:t('Declined','ತಿರಸ್ಕರಿಸಲಾಗಿದೆ'),withdrawn:t('Withdrawn','ಹಿಂಪಡೆಯಲಾಗಿದೆ')}[l.status]}
function list(items){
 return items.map(l=>row('lot:'+lots.indexOf(l),'wheat',crop(l.crop)+' · '+l.q+' '+unit(),state(l),'<b>'+money(l.status==='offer'||l.status==='accepted'?l.bid:l.ask)+'<small>/ '+unit()+'</small></b>')).join('')||'<p>'+t('No listings yet','ಇನ್ನೂ ಬೆಳೆ ಸೇರಿಸಿಲ್ಲ')+'</p>'
}
// Live buyer requirements from the server. Everything else in this app is sample data.
let allPlaces=false, demandList=null, demandError='', demandSerial=0
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))
const cropIndex={ragi:0,paddy_common:1,maize:2}
function loadDemand(){
 demandList=null;demandError=''
 if(!window.Device?.requirements){demandError=t('Open this in the Android app.','ಆಂಡ್ರಾಯ್ಡ್ ಆ್ಯಪ್‌ನಲ್ಲಿ ತೆರೆಯಿರಿ.');return}
 Device.requirements(++demandSerial,allPlaces?'':'KA-MANDYA')
}
function demandReply(id,status,text){
 if(id!==demandSerial)return
 try{if(status!==200)throw 0;demandList=JSON.parse(text).requirements}
 catch{demandError=t('Could not reach the server. Check the connection and try again.','ಸರ್ವರ್ ಸಂಪರ್ಕ ಆಗಲಿಲ್ಲ. ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ.')}
 if(page==='demand')go('demand')
}
function demand(){
 const cards=(demandList||[]).map((r,n)=>`<article class="sheet"><h2>${esc(r.crop_name)}</h2>
 ${line(t('Quantity needed','ಬೇಕಾದ ಪ್ರಮಾಣ'),Number(r.remaining_qtl)+' '+unit())}
 ${line(t('Target price per quintal','ಪ್ರತಿ ಕ್ವಿಂಟಲ್ ಬೆಲೆ'),money(r.price_per_qtl))}
 ${line(t('District','ಜಿಲ್ಲೆ'),esc(r.district_names.join(', '))||t('Anywhere','ಎಲ್ಲಿಯಾದರೂ'))}
 ${line(t('Buyer','ಖರೀದಿದಾರ'),esc(r.buyer.org_name)+' · '+t('Wholesale buyer','ಸಗಟು ಖರೀದಿದಾರ'))}
 ${line(t('Needed by','ಕೊನೆಯ ದಿನ'),esc(r.need_by))}
 ${button('supply:'+n,t('Sell to This Requirement','ಈ ಬೇಡಿಕೆಗೆ ಮಾರಿ'))}</article>`).join('')
 return header(t('Buyer Requirements','ಖರೀದಿದಾರರ ಬೇಡಿಕೆ'),allPlaces?t('All locations','ಎಲ್ಲಾ ಜಿಲ್ಲೆಗಳು'):t('Mandya','ಮಂಡ್ಯ'))+
 button('places',allPlaces?t('Show Mandya only','ಮಂಡ್ಯ ಮಾತ್ರ'):t('All Locations','ಎಲ್ಲಾ ಜಿಲ್ಲೆಗಳು'),'secondary')+button('demand',t('Refresh','ಮತ್ತೆ ತರಿಸಿ'),'link')+
 (demandError?`<p>${demandError}</p>`:demandList===null?`<p>${t('Loading…','ತರಲಾಗುತ್ತಿದೆ…')}</p>`:cards||`<p>${t('No open requirements right now.','ಸದ್ಯ ಬೇಡಿಕೆ ಇಲ್ಲ.')}</p>`)
}
function login(){
 return brand+`<article>${landscape(0)}<div class="eyebrow">${t('Farmer','ರೈತ')}</div>
 <h1>${t('My farm','ನನ್ನ ಕೃಷಿ')}</h1>
 <p>${t('Manage crops, review offers and plan your trip to the yard.','ಬೆಳೆ, ಆಫರ್ ಮತ್ತು ಸಾಗಣೆ ವಿವರಗಳನ್ನು ನೋಡಿ.')}</p>
 ${button('home',t('Try the demo','ಡೆಮೊ ತೆರೆಯಿರಿ')+icon('arrow-right'))}
 <small>${t('Sample data stays on this phone.','ಮಾದರಿ ಮಾಹಿತಿ ಈ ಫೋನಿನಲ್ಲಿ ಮಾತ್ರ.')}</small>
 <details><summary>${t('Use the phone service','ದೂರವಾಣಿ ಸೇವೆ')}</summary>
 <form id="dial"><label>${t('Annadata number from your FPO','ನಿಮ್ಮ ಸಂಘ ನೀಡಿದ ಅನ್ನದಾತ ಸಂಖ್ಯೆ')}<input name="phone" type="tel" required maxlength="14" value="08047290957" pattern="[+]?[0-9]{10,13}"></label><button class="secondary">${t('Open dialer','ಡಯಲರ್ ತೆರೆಯಿರಿ')}</button></form></details>
 </article>`+lang()
}
function home(){
 const open=lots.filter(l=>l.status==='offer'),active=lots.filter(l=>['open','offer','accepted'].includes(l.status))
 return `<h1>${t('Namaskara, Ramesh','ನಮಸ್ಕಾರ, ರಮೇಶ್')}</h1><p>${yard()}</p>
 <article class="hero">${landscape(0)}<div class="eyebrow">${t('At the yard','ಸಂಗ್ರಹ ಕೇಂದ್ರ')}</div><h2>${active.reduce((sum,l)=>sum+l.q,0)} ${unit()}</h2><small>${active.length} ${t('active listings','ಸಕ್ರಿಯ ಬೆಳೆಗಳು')}</small>
 ${button('new',icon('plus')+t('Sell produce','ಬೆಳೆ ಮಾರಿ'),'')}</article>
 ${open.length?'<h2>'+t('Review offers','ಆಫರ್ ಪರಿಶೀಲಿಸಿ')+'</h2>'+list(open):''}
 ${row('demand','store',t('Buyer Requirements','ಖರೀದಿದಾರರ ಬೇಡಿಕೆ'),t('Live demand near you','ನಿಮ್ಮ ಜಿಲ್ಲೆಯ ಬೇಡಿಕೆ'))}
 <h2>${t('Mandi prices','ಮಂಡಿ ಬೆಲೆ')}</h2><small>${t('Mandya · Sample rates per quintal','ಮಂಡ್ಯ · ಮಾದರಿ ಬೆಲೆ')}</small>${market()}`
}
function newLot(){
 const d=draft
 return header(t('Sell produce','ಬೆಳೆ ಮಾರಿ'),yard())+(d.buyer?`<p>${t('For buyer','ಖರೀದಿದಾರ')}: ${esc(d.buyer)}</p>`:'')+`<form id="listing"><label>${t('Crop','ಬೆಳೆ')}<select name="crop">${crops.map((c,i)=>`<option value="${i}" ${d.crop===i?'selected':''}>${crop(i)}</option>`).join('')}</select></label>
 <p id="rate"></p>
 <label>${t('Quantity in quintals','ಪ್ರಮಾಣ ಕ್ವಿಂಟಲ್‌ನಲ್ಲಿ')}<input name="q" type="number" inputmode="numeric" min="1" max="999" required value="${d.q||''}"></label>
 <small>1 ${unit()} = 100 kg</small>
 <label>${t('Your asking price per quintal','ಪ್ರತಿ ಕ್ವಿಂಟಲ್‌ಗೆ ನಿಮ್ಮ ಬೆಲೆ')} (₹)<input name="ask" type="number" inputmode="numeric" required min="1" max="999999" value="${d.ask||''}"></label>
 <button class="primary">${t('Review listing','ವಿವರ ಪರಿಶೀಲಿಸಿ')}</button></form>`
}
function details(l){
 return `<article class="sheet">${landscape(1)}<h2>${crop(l.crop)}</h2><p>${l.q} ${unit()} · ${l.q*100} kg</p></article>
 ${line(t('Collection point','ಸಂಗ್ರಹ ಕೇಂದ್ರ'),yard())}
 ${line(t('Ask per quintal','ನಿಮ್ಮ ಬೆಲೆ'),money(l.ask))}
 ${line(t('Value at asking price','ಒಟ್ಟು ಮೌಲ್ಯ'),money(l.q*l.ask))}
 ${l.bid?line(t('Bid per quintal','ಬಿಡ್ ಬೆಲೆ'),money(l.bid))+line(t('Offer total','ಆಫರ್ ಮೊತ್ತ'),money(l.bid*l.q)):''}`
}
function lot(){
 let l=lots[selected]
 return header(state(l),t('Lot','ಬೆಳೆ')+' '+(selected+1))+details(l)+
 (l.status==='offer'?button('accept',t('Review acceptance','ಒಪ್ಪಿಗೆ ಪರಿಶೀಲಿಸಿ'))+button('decline',t('Decline offer','ಆಫರ್ ತಿರಸ್ಕರಿಸಿ'),'secondary'):
 l.status==='open'?button('withdraw',t('Withdraw listing','ಹಿಂಪಡೆಯಿರಿ'),'secondary'):
 l.status==='accepted'?'<p>'+t('Waiting for the other farmers and FPO confirmation. Payment is pending.','ಇತರ ರೈತರು ಮತ್ತು ಸಂಘದ ದೃಢೀಕರಣ ಬಾಕಿ. ಹಣ ಪಾವತಿ ಬಾಕಿ.')+'</p>':'')+
 (['open','accepted','offer'].includes(l.status)?button('plan',t('Estimate transport','ಸಾಗಣೆ ವೆಚ್ಚ ಲೆಕ್ಕಿಸಿ'),'secondary'):'')
}
function transport(){
 const active=lots.map((l,i)=>['open','offer','accepted'].includes(l.status)?`<option value="${i}" ${selected===i?'selected':''}>#${i+1} · ${crop(l.crop)} · ${l.q} ${unit()}</option>`:'').join('')
 return header(t('Transport','ಸಾಗಣೆ'),yard())+(active?`<form id="trip"><label>${t('Your lot','ನಿಮ್ಮ ಬೆಳೆ')}<select name="lot">${active}</select></label>
 <label>${t('Solo trip quote','ಪ್ರತ್ಯೇಕ ವಾಹನ ವೆಚ್ಚ')} (₹)<input name="solo" type="number" min="1" max="999999" required></label>
 <label>${t('Shared vehicle total','ಹಂಚಿಕೆ ವಾಹನದ ಒಟ್ಟು ವೆಚ್ಚ')} (₹)<input name="shared" type="number" min="1" max="999999" required></label>
 <label>${t('Other farmers’ load','ಇತರ ರೈತರ ಸರಕು')} (${unit()})<input name="other" type="number" min="1" max="9999" required></label>
 <div id="cost"></div><p>${t('Split by weight. This estimate does not book a vehicle.','ತೂಕದ ಆಧಾರದ ಮೇಲೆ ಅಂದಾಜು. ವಾಹನ ಬುಕ್ ಆಗುವುದಿಲ್ಲ.')}</p>
 <button class="primary">${t('Save estimate','ಅಂದಾಜು ಉಳಿಸಿ')}</button></form>`:button('new',t('Sell produce','ಬೆಳೆ ಮಾರಿ')))
}
function updateTrip(reset){
 const f=document.querySelector('#trip')
 if(!f)return
 const l=lots[+f.elements.lot.value]
 if(reset)for(const k of ['solo','shared','other'])f.elements[k].value=l.trip?.[k]??''
 const {solo,shared,other}=values(f),cost=shared*l.q/(l.q+other)
 document.querySelector('#cost').innerHTML=f.checkValidity()?line(t('Your share','ನಿಮ್ಮ ಪಾಲು'),money(cost))+line(t('Per quintal','ಪ್ರತಿ ಕ್ವಿಂಟಲ್'),money(cost/l.q))+line(solo>=cost?t('Savings','ಉಳಿತಾಯ'):t('Extra cost','ಹೆಚ್ಚುವರಿ ವೆಚ್ಚ'),money(Math.abs(solo-cost))):''
}
function values(form){const v={};new FormData(form).forEach((val,key)=>v[key]=Number(val));return v}
function back(){
 if(page==='login'||page==='home')return false
 go(page==='review'?'new':page==='accept'?'lot':['lot','new'].includes(page)?previous:'home')
 return true
}
function go(next){
 page=next
 const tabs=['home','crops','demand','transport','profile'],idx=tabs.indexOf(next)
 const labels=kn?['ಮನೆ','ಬೆಳೆ','ಬೇಡಿಕೆ','ಸಾಗಣೆ','ಪ್ರೊಫೈಲ್']:['Home','Crops','Buyers','Transport','Profile']
 document.documentElement.lang=kn?'kn':'en'
 document.body.className=page==='login'?'login':''
 nav.hidden=idx<0
 if(idx>=0){
 nav.innerHTML=tabs.map((a,i)=>button(a,icon(['store','wheat','store','map-pin','user-round'][i])+labels[i],idx===i?'active':'')).join('')
 nav.style.setProperty('--pos',idx*100+'%')
 }
 const screens={login,home,lot,transport,demand,new:newLot,
 crops:()=>header(t('My crops','ನನ್ನ ಬೆಳೆ'),yard())+list(lots)+button('new',t('Sell produce','ಬೆಳೆ ಮಾರಿ')),
 review:()=>header(t('Review listing','ವಿವರ ಪರಿಶೀಲಿಸಿ'),t('This listing stays in the demo.','ಡೆಮೊಗೆ ಮಾತ್ರ.'))+details(draft)+button('confirm',t('Confirm listing','ದೃಢೀಕರಿಸಿ'))+button('call',t('Call Annadata to list it for real','ನಿಜವಾಗಿ ಪಟ್ಟಿ ಮಾಡಲು ಕರೆ ಮಾಡಿ'),'secondary'),
 accept:()=>header(t('Accept this offer?','ಆಫರ್ ಒಪ್ಪುತ್ತೀರಾ?'),t('Confirm the full quantity at the offered price.','ಪೂರ್ತಿ ಪ್ರಮಾಣ ಮತ್ತು ಬೆಲೆ ದೃಢೀಕರಿಸಿ.'))+details(lots[selected])+button('agree',t('Confirm acceptance','ಒಪ್ಪಿಗೆ ದೃಢೀಕರಿಸಿ'))+button('lot',t('Go back','ಹಿಂದೆ'),'secondary'),
 profile:()=>header(t('My profile','ನನ್ನ ವಿವರ'),t('Ramesh · Demo farmer','ರಮೇಶ್ · ಡೆಮೊ ರೈತ'))+line(t('Collection point','ಸಂಗ್ರಹ ಕೇಂದ್ರ'),yard())+button('lang',t('ಕನ್ನಡ','English'),'secondary')+button('login',t('Exit demo','ಡೆಮೊ ಮುಗಿಸಿ'))+button('reset',t('Reset sample data','ಡೆಮೊ ಮರುಹೊಂದಿಸಿ'),'link')}
 main.innerHTML=(page==='login'?'':`<div class="line">${idx<0?button('back',icon('arrow-left')+t('Back','ಹಿಂದೆ'),''):brand.replace('class="brand"','class="brand small"')}<span class="tag">${next==='demand'?t('Live','ನೇರ'):t('Offline demo','ಆಫ್‌ಲೈನ್ ಡೆಮೊ')}</span></div>`)+screens[next]()
 if(next==='new')rate()
 if(next==='transport')updateTrip(true)
 main.style.animation='none';void main.offsetWidth;main.style.animation='';scrollTo(0,0)
}
function rate(){document.querySelector('#rate').textContent=t('Sample mandi price · ','ಮಾದರಿ ಮಂಡಿ ಬೆಲೆ · ')+money(crops[document.querySelector('select').value][2])+' / '+unit()}
document.oninput=e=>{if(page==='transport')updateTrip(e.target.name==='lot');if(page==='new')rate()}
document.onclick=e=>{
 const b=e.target.closest('[data-action]')
 if(!b)return
 const [a,i]=b.dataset.action.split(':')
 if(a==='back')return back()
 if(a==='lang'){kn=!kn;localStorage.lang=kn?'kn':'en';return go(page)}
 if(a==='new'){previous=page;draft={crop:Number(i||0)}}
 if(a==='lot'&&i!==undefined){selected=+i;previous=page}
 if(a==='plan')return go('transport')
 if(a==='call')return window.Device?.dial('08047290957')
 if(a==='places'){allPlaces=!allPlaces;loadDemand();return go('demand')}
 if(a==='demand'){loadDemand();return go('demand')}
 if(a==='supply'){const r=demandList[+i],c=cropIndex[r.crop]
 if(c===undefined)return window.Device?.dial('08047290957')
 previous='demand';draft={crop:c,q:Math.max(1,Math.min(999,Math.floor(r.remaining_qtl))),ask:Math.round(r.price_per_qtl),buyer:r.buyer.org_name};return go('new')}
 if(a==='confirm'){lots.push({...draft,status:'open'});save();return go('crops')}
 if(['agree','withdraw','decline'].includes(a)){
 if(a!=='agree'&&!confirm(a==='withdraw'?t('Withdraw this listing?','ಹಿಂಪಡೆಯಲಾ?'):t('Decline this offer?','ತಿರಸ್ಕರಿಸಲಾ?')))return
 lots[selected].status={agree:'accepted',decline:'declined',withdraw:'withdrawn'}[a];save();return go('lot')
 }
 if(a==='reset'){if(confirm(t('Replace all local sample data?','ಡೆಮೊ ಮರುಹೊಂದಿಸಲಾ?'))){lots=seed();selected=0;save();go('home')}return}
 go(a)
}
document.onsubmit=e=>{
 e.preventDefault()
 const f=e.target
 if(f.id==='dial')return window.Device?.dial(f.elements.phone.value)
 if(f.id==='listing'){draft={...values(f),buyer:draft.buyer};return go('review')}
 if(f.id==='trip'){const v=values(f);lots[v.lot].trip=v;save();f.querySelector('button').textContent=t('Saved on this phone','ಉಳಿಸಲಾಗಿದೆ')}
}
go('login')
