// Live connection: signs in to the Annadata Dhwani API and turns its answers into the records the dashboard draws.
// Nothing here is sample data: every row comes from the server, and every action is sent to it.
const LIVE_API=['localhost','127.0.0.1'].includes(location.hostname)?'http://localhost:8000':'https://api-production-56541bca.up.railway.app'
const API=(()=>{try{return localStorage.annaApi||LIVE_API}catch{return LIVE_API}})()
const IVR={label:'080-472-90957',tel:'+918047290957'}
const RELEASE='https://github.com/irudayajason/Annadata-Dhwani/releases/latest/download/'
const APPS=[['Dhwani Buyer','Dhwani-Buyer.apk','store','For wholesale buyers · sign in with your buyer account'],['Dhwani Agent','Dhwani-Agent.apk','user-round','For FPO field agents · sign in with phone and PIN'],['Dhwani Farmer','Dhwani-Farmer.apk','sprout','For farmers · opens the phone line, no account needed']]
// sign-in endpoint kind for each dashboard role (index matches `roles` in app.js)
const KINDS=['admin','fpo','warehouse','buyer']
// Evaluation accounts, shown under "Sign-in credentials" in the footer so judges can get in quickly.
// The server still checks every sign-in; these are demo accounts on the evaluation server only.
const EVAL_PASSWORD='Annadata@2026'
const CREDS=[['admin','admin@demo.test','Platform administrator'],['fpo','manager@demo.test','Keregodu Farmer Producer Company'],['warehouse','warehouse@demo.test','Test warehouse'],['buyer','buyer1@demo.test','Mysuru Grain Traders'],['buyer','buyer2@demo.test','Second buyer, to outbid the first']]
const token={get(){try{return localStorage.getItem('token')}catch{return null}},set(t){if(!t)Transport.reset();try{t?localStorage.setItem('token',t):localStorage.removeItem('token')}catch{}}}
class Problem extends Error{constructor(status,body){super(body?.message||body?.error||('HTTP '+status));this.status=status;this.body=body}}
async function call(method,path,body,headers={}){
 const t=token.get()
 let r
 try{r=await fetch(API+path,{method,headers:{...(body?{'Content-Type':'application/json'}:{}),...(t?{Authorization:'Bearer '+t}:{}),...headers},body:body?JSON.stringify(body):undefined})}
 catch{throw new Problem(0,{message:'Cannot reach the server. Check your connection.'})}
 const text=await r.text();let data=null
 try{data=text?JSON.parse(text):null}catch{data={message:text.slice(0,120)}}
 if(!r.ok)throw new Problem(r.status,data)
 return data
}
const get=p=>call('GET',p), post=(p,b,h)=>call('POST',p,b||{},h)
const say=e=>{const b=e?.body||{};return b.message||({LOCKED:'Too many wrong attempts. Try again in 15 minutes.',BAD_CREDENTIALS:'Wrong email or password.',UNAUTHENTICATED:'Please sign in again.',FORBIDDEN:'This account cannot do that.'})[b.error]||(b.error?pretty(b.error):e?.message||'Something went wrong')}
const pretty=s=>s==null?'—':String(s).replaceAll('_',' ').toLowerCase().replace(/^./,c=>c.toUpperCase())
const ago=iso=>iso?Math.max(0,Math.floor((Date.now()-Date.parse(iso))/86400000)):0
const shortDate=iso=>iso?new Date(iso).toLocaleDateString('en-GB',{day:'numeric',month:'short'}):'—'
const short=id=>String(id||'').slice(0,6).toUpperCase()
const LANG={kn:'Kannada',hi:'Hindi',en:'English'}

async function signInAs(kind,email,password){
 token.set(null)
 const path={admin:'/api/auth/admin/login',fpo:'/api/auth/fpo/login',buyer:'/api/auth/buyer/login'}[kind]||'/api/auth/partner/login'
 const r=await post(path,{email,password,...(kind==='warehouse'||kind==='lender'?{role:kind}:{})})
 token.set(r.token)
 try{sessionStorage.annaOrg=r.buyer?.org_name||r.partner?.name||r.admin?.name||'';sessionStorage.annaEmail=email}catch{}
 return r
}
const quiet=p=>p.catch(()=>null)

// ---------------------------------------------------------------- loading
async function loadLive(role){
 const d={Deals:[],Clusters:[],Demand:[],Prices:[],Farmers:[],Buyers:[],Agents:[],'Collection points':[],Partners:[],Requests:[],Calls:[],Disputes:[],Activity:[],Warehouse:[],Settlements:[],market:[],offers:[],needs:[],watches:[],live:true}
 const loaders=[loadAdmin,loadFpo,loadWarehouse,loadBuyer]
 await loaders[role](d)
 if(!d.org)try{d.org=sessionStorage.annaOrg||''}catch{}
 const names=new Set([...d.Deals,...d.Clusters,...d.market,...d.Prices].map(r=>r.name).filter(n=>n&&n!=='—'))
 d.crops=[...names].slice(0,5)
 return d
}
function clusterRow(c){
 return {name:c.crop_name,place:c.collection_point?.name||'—',status:pretty(c.status),id:'C-'+c.code,qty:c.total_qtl,Grade:c.grade||'—','Best bid':c.best_bid?money(c.best_bid.price_per_qtl):'—','Lots':c.listing_count,_id:c.id}
}
function dealRow(x,place){
 return {name:x.crop_name||x.crop||cropName(x.crop_code),place:place||x.collection_point||'—',status:pretty(x.status),id:'D-'+short(x.id),Buyer:x.buyer||account().org||'You',qty:x.qty_qtl??x.qty??0,price:x.price_per_qtl,day:ago(x.created_at||x.timeline?.confirmed),amount:x.gross_value??Math.round((x.qty_qtl||0)*(x.price_per_qtl||0)),'Platform fee':x.platform_fee!=null?money(x.platform_fee):'—','Pickup by':x.pickup_by||'—',_id:x.id,_raw:x}
}
let cropNames={}
const cropName=code=>cropNames[code]||pretty(code)
function listingRow(l){
 return {id:String(l.code),name:l.crop,place:l.point,Farmer:l.farmer,qty:l.qty_qtl,'Asking price':money(l.ask_price)+'/qtl',status:pretty(l.status),
  Village:l.village||'—',Phone:l.phone,FPO:l.fpo_name,Cluster:'C-'+l.cluster_code+' · '+pretty(l.cluster_status),'Fair price floor':l.afpp_at_listing?money(l.afpp_at_listing)+'/qtl':'—',
  'Listed by':l.source==='AGENT_PROXY'?'FPO agent for the farmer':l.provider==='exotel'?'Farmer · Exotel phone line':'Farmer · phone simulator',
  Listed:new Date(l.created_at).toLocaleString('en-GB',{day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'}),day:ago(l.created_at),_id:l.id}
}
function needRow(r){
 return {name:r.crop_name,place:(r.district_names||[]).join(', ')||'Anywhere',status:pretty(r.status),id:r.code,Quantity:r.qty_qtl+' qtl',Price:money(r.price_per_qtl)+'/qtl','Minimum grade':r.min_grade,'Need by':r.need_by,Bought:r.bought_qtl+' qtl',_id:r.id}
}
async function loadAdmin(d){
 const [deals,clusters,reqs,prices,farmers,buyers,agents,fpos,partners,audit,calls,crops,lots]=await Promise.all([
  get('/api/admin/deals'),get('/api/clusters'),quiet(get('/api/requirements')),quiet(get('/api/admin/prices/status')),get('/api/admin/farmers'),get('/api/admin/buyers'),
  get('/api/admin/agents'),get('/api/admin/fpos'),quiet(get('/api/admin/partners')),quiet(get('/api/admin/audit')),quiet(get('/api/admin/calls')),quiet(get('/api/admin/crops')),quiet(get('/api/admin/listings'))])
 for(const c of crops?.crops||[])cropNames[c.code]=c.name_en
 const where={};for(const c of clusters.clusters)where[c.id]=c.collection_point?.name
 d.Clusters=clusters.clusters.map(clusterRow)
 d.Listings=(lots?.listings||[]).map(listingRow)
 d.Deals=deals.deals.map(x=>dealRow({...x,crop_name:cropName(x.crop_code)},where[x.cluster_id]))
 d.Disputes=d.Deals.filter(x=>x.status==='Disputed').map(x=>({name:'Deal dispute · '+x.name,place:x.place,status:'Open',Reference:x.id,Note:x._raw.dispute_note||'—',_deal:x._id}))
 d.Settlements=d.Deals.filter(x=>['Picked up','Paid','Payment reported'].includes(x.status)).map(x=>({name:x.Buyer,place:x.place,status:x.status==='Picked up'?'Due':'Paid',Deal:x.id,Weight:x.qty+' qtl',Amount:money(x.amount),day:x.day}))
 d.Demand=(reqs?.requirements||[]).map(needRow)
 d.Prices=(prices?.prices||[]).filter(p=>p.afpp).map(p=>({name:p.crop,place:p.district,status:p.stale?'Stale':'Published','₹ per qtl':Math.round(p.afpp),Basis:pretty(p.floor_basis),Date:p.last_price_date||'—',_district:p.district_code,_crop:p.crop_code}))
 d.Farmers=farmers.farmers.map(f=>({name:f.name,place:f.village||'—',status:pretty(f.status),Language:LANG[f.lang]||'Not chosen',Phone:'+91 •••••• '+String(f.phone).slice(-4),FPO:f.fpo_name,'ID check':pretty(f.id_verification),_id:f.id}))
 d.Buyers=buyers.buyers.map(b=>({name:b.org_name,place:b.email,status:pretty(b.status),License:b.license_no||'—',Phone:b.phone||'—',Strikes:b.strikes,_id:b.id}))
 d.Agents=agents.agents.map(a=>({name:a.name,place:a.fpo_name,status:a.active?'Active':'Inactive',Phone:a.phone,_id:a.id}))
 const districts={};for(const x of fpos.districts||[])districts[x.code]=x.name
 for(const f of fpos.fpos)for(const p of f.points||[])d['Collection points'].push({name:p.name,place:districts[p.district_code]||p.district_code,status:'Active',FPO:f.name,Latitude:p.lat,Longitude:p.lon,_id:p.id,_fpo:f.name})
 for(const w of partners?.warehouses||[])d.Partners.push({name:w.name,place:districts[w.district_code]||w.district_code,status:w.active?'Active':'Inactive',Type:'Warehouse',Capacity:w.capacity_qtl+' qtl','Rate / qtl / month':money(w.rate_qtl_month),Login:w.email})
 for(const l of partners?.lenders||[])d.Partners.push({name:l.name,place:'Karnataka',status:l.active?'Active':'Inactive',Type:'Lender','Loan to value':l.ltv_pct+'%','Interest / year':l.rate_pct_year+'%',Login:l.email})
 d.Activity=(audit?.entries||[]).map(a=>({name:pretty(a.action.replace('.',' · ')),place:a.actor_label||'System',status:'Recorded',Date:shortDate(a.at),Target:pretty(a.target_type)}))
 d.Calls=(calls?.calls||[]).map(c=>({name:pretty(c.kind),place:c.village||'Unregistered caller',status:c.ended_at?pretty(c.outcome||'Ended'):'In progress',Caller:c.phone_masked,Language:LANG[c.lang]||'—',Step:pretty(c.state),Line:c.provider==='exotel'?'Exotel phone line':'Phone simulator',Started:new Date(c.started_at).toLocaleString('en-GB',{day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'}),Duration:c.ended_at?Math.round((Date.parse(c.ended_at)-Date.parse(c.started_at))/1000)+' sec':'—',day:ago(c.started_at)}))
 d.Requests=d.Buyers.filter(b=>b.status==='Pending').map(b=>({name:'Buyer registration · '+b.name,place:b.place,status:'Open',Buyer:b.name}))
 d.market=clusters.clusters.filter(c=>['OPEN','READY','BIDDING','CONFIRMING'].includes(c.status)).map(marketLot)
}
async function loadFpo(d){
 const [me,members,places,stock,demand,settle,clusters,lots]=await Promise.all([get('/api/fpo/me'),get('/api/fpo/members'),get('/api/fpo/places'),get('/api/fpo/stock'),quiet(get('/api/fpo/demand')),get('/api/fpo/settlements'),quiet(get('/api/clusters')),quiet(get('/api/fpo/listings'))])
 d.org=me.fpo;d.manager=me.manager
 d.Farmers=members.members.map(f=>({name:f.name,place:f.village||'—',status:pretty(f.status),Language:LANG[f.lang]||'Not chosen',Phone:f.phone,'Collection point':f.point||'—','Live lots':f.live_lots}))
 d.Agents=(places.agents||[]).map(a=>({name:a.name,place:me.fpo,status:a.active?'Active':'Inactive',Phone:a.phone}))
 d['Collection points']=(places.points||[]).map(p=>({name:p.name,place:p.district_code,status:'Active',FPO:me.fpo,Latitude:p.lat,Longitude:p.lon}))
 d.Listings=(lots?.listings||[]).map(listingRow)
 d.Clusters=(stock.stock||[]).map(s=>({name:s.crop,place:s.point,status:pretty(s.stage),qty:s.qty,Lots:s.lots}))
 d.Demand=(demand?.requirements||[]).map(needRow)
 d.Deals=(settle.deals||[]).map(x=>({...dealRow({...x,crop_name:x.crop}),Buyer:'Wholesale buyer',Transport:x.transport?`${x.transport.name} · ${x.transport.vehicle_type} · ${money(x.transport.total_cost)}${x.transport.includes_loaders?' · loaders included':''}`:'Not chosen yet'}))
 d.Settlements=(settle.deals||[]).flatMap(x=>(x.lots||[]).map(l=>({name:l.farmer,place:l.village,status:l.paid_at?'Paid':x.payable?'Due':'Awaiting pickup',Deal:'D-'+short(x.id),Crop:x.crop,Weight:l.actual_qtl!=null?l.actual_qtl+' qtl':'—',Amount:l.amount!=null?money(l.amount):'—',Reference:l.reference||'—',_deal:x.id,_lot:l.listing_id})))
 if(clusters)d.market=clusters.clusters.filter(c=>['OPEN','READY','BIDDING','CONFIRMING'].includes(c.status)).map(marketLot)
}
async function loadWarehouse(d){
 const w=await get('/api/warehouse/lots')
 d.org=w.warehouse?.name
 d.Warehouse=(w.lots||[]).map(l=>({name:cropName(l.crop_code),place:l.village||'—',status:pretty(l.status),Quantity:l.qty_qtl+' qtl',Grade:l.grade||'—',Receipt:l.receipt_no||'—','Value today':l.value_today?money(l.value_today):'—',Loan:pretty(l.loan_status),_id:l.lot_id}))
}
function marketLot(c){
 const st={OPEN:'Collecting',READY:'Ready',BIDDING:'Bidding',CONFIRMING:'Confirming'}[c.status]||pretty(c.status)
 return {name:c.crop_name,place:c.collection_point?.name||'—',qty:c.total_qtl,ask:c.min_ask||0,best:c.best_bid?.price_per_qtl||0,leading:!!c.best_bid?.mine,grade:c.grade||'',lots:[],id:'C-'+c.code,_id:c.id,close:c.bidding_ends_at?Date.parse(c.bidding_ends_at):0,status:st,district:c.district,lat:c.collection_point?.lat,lon:c.collection_point?.lon,photo:c.photo_url,wavg:c.wavg_ask,urgency:c.urgency_level}
}
async function loadBuyer(d){
 const [clusters,bids,deals,mine,open,watches,options]=await Promise.all([get('/api/clusters'),get('/api/bids/mine'),get('/api/deals/mine'),get('/api/requirements/mine'),quiet(get('/api/requirements')),quiet(get('/api/watches')),quiet(get('/api/requirements/options'))])
 d.logistics=await quiet(get('/api/buyers/me/warehouse'))
 Transport.load()
 d.options=options||{crops:[],districts:[]}
 for(const c of d.options.crops)cropNames[c.code]=c.name
 const code={};for(const c of clusters.clusters)code[c.id]=c
 d.market=clusters.clusters.filter(c=>['OPEN','READY','BIDDING','CONFIRMING'].includes(c.status)).map(marketLot)
 await Promise.all(d.market.map(async m=>{const x=await quiet(get('/api/clusters/'+m._id));if(x){m.lots=x.lots.map(l=>({weight:l.qty_qtl,ask:l.ask_price}));m.ref=x.price_ref;m.msp=x.msp}}))
 d.offers=bids.bids.map(b=>{const c=code[b.cluster_id]||{};return {id:'C-'+(c.code??'?'),name:c.crop_name||'—',place:c.collection_point?.name||'—',price:b.price_per_qtl,qty:b.min_qty_qtl,status:pretty(b.status),_cid:b.cluster_id}})
 d.Deals=deals.deals.map(x=>({...dealRow(x,x.collection_point),_cid:x.cluster_id}))
 d.needs=mine.requirements.map(r=>({id:r.code,name:r.crop_name,place:(r.district_names||[]).join(', ')||'Anywhere',qty:r.qty_qtl,price:r.price_per_qtl,due:r.need_by,grade:r.min_grade,note:r.note||'',status:pretty(r.status),_id:r.id}))
 d.Demand=(open?.requirements||[]).filter(r=>!r.mine).map(needRow)
 d.watches=(watches?.watches||[]).map(w=>({name:w.crop_name,region:w.district||w.state||'Anywhere',_id:w.id}))
}
