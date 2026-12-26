let buyer,token='',server='',demo=false,db,preferences={},serial=0,session=0
const pending=new Map()
const errors={BAD_CREDENTIALS:'Check your email and password.',LOCKED:'This account is locked after 5 wrong passwords. Try again in 15 minutes.',BID_TOO_LOW:'A higher bid has arrived. Refresh this cluster.',CLUSTER_NOT_BIDDING:'This auction has closed.',ALREADY_WATCHING:'This crop is already on your watchlist.',EMAIL_TAKEN:'This email is already registered.',HAS_STRIKES:'Contact the platform about your account before posting.'}
function reply(id,status,text){
 const req=pending.get(id)
 pending.delete(id)
 if(!req)return
 if(req.session!==session)return req.reject(Error('Session changed.'))
 let body
 try{body=JSON.parse(text)}catch{}
 if(status>=200&&status<300&&body!=null)return req.resolve(body)
 if(status===401&&token){login();return req.reject(Error('Please sign in again.'))}
 const reason=Object.values(body?.fields||{})[0]||body?.message||errors[body?.error]||body?.error?.replaceAll('_',' ')
 req.reject(Object.assign(Error(reason||(status?'Unexpected server response ('+status+').':req.write?'Response lost. Refresh your records before retrying.':'Cannot reach the server. Check the address and connection.')),{code:body?.error}))
}
function api(path,body,key=''){
 return new Promise((resolve,reject)=>{
 if(!window.Device)return reject(Error('Use the Android app to access your team server.'))
 pending.set(++serial,{resolve,reject,session,write:!!body})
 Device.send(serial,server,path.startsWith('/media/v/')?path:'/api/'+path,token,body?JSON.stringify(body):'',key)
 })
}
function day(n=0){
 const d=new Date();d.setDate(d.getDate()+n)
 return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-')
}
const uid=()=>crypto.randomUUID?crypto.randomUUID():Array.from(crypto.getRandomValues(new Uint32Array(4))).join('-')
const prefKey=()=>JSON.stringify(['buyer',server,buyer.id])
function savePrefs(){localStorage.setItem(prefKey(),JSON.stringify(preferences))}
const demoKey='buyerSample1'
function seed(){
 const districts=['Mandya','Mysuru'].map(name=>({code:name,name,state:'Karnataka'}))
 const yards=[['Keregodu',12.63,76.92],['Hosahalli',12.58,76.88],['Mysuru',12.3,76.65]].map(([name,lat,lon])=>({name:name+' yard',lat,lon}))
 const crops=['Ragi','Paddy','Maize','Groundnut','Jowar'].map(name=>({code:name,name,min_price:500,max_price:15000}))
 const clusters=[
 ['Ragi',0,24,'A',3500,3590,74],
 ['Paddy',1,30,'B',2150,2250,138],
 ['Maize',2,36,'A',2050,null,256],
 ['Groundnut',0,21,'B',5800,5950,430],
 ['Jowar',2,18,null,2960,null,0],
 ['Paddy',0,16,null,2190,null,0]
 ].map(([name,y,qty,grade,ask,best,minutes],i)=>{
 const district=districts[y===2?1:0]
 const lots=Array.from({length:i===0?8:4},(_,j)=>({lot_no:j+1,qty_qtl:qty/(i===0?8:4),ask_price:ask+j*20}))
 return {id:'c'+i,code:101+i,crop_code:name,crop_name:name,collection_point:yards[y],district:district.name,district_code:district.code,state:district.state,total_qtl:qty,grade,status:minutes?'BIDDING':'OPEN',min_ask:ask,wavg_ask:ask+(lots.length-1)*10,listing_count:lots.length,lots,best_bid:best?{price_per_qtl:best,mine:false}:null,bidding_ends_at:minutes?new Date(Date.now()+minutes*60000).toISOString():null,price_ref:{price_date:day(),modal_price:ask+95,afpp:ask-65},msp:i===0?5205:null}
 })
 const d=makeDeal(clusters[1],2300,clusters[1].lots.slice(0,3))
 d.cluster_code=96;d.cluster_id='past'
 return {clusters,crops,districts,max_days:180,watches:[],bids:[],deals:[d],mine:[],open:[{id:'r1',crop_name:'Maize',remaining_qtl:35,qty_qtl:35,min_grade:'B',price_per_qtl:2250,need_by:day(5),district_names:['Mandya'],status:'OPEN'}]}
}
function makeDeal(c,price,lots){
 const qty=lots.reduce((a,l)=>a+l.qty_qtl,0)
 return {id:uid(),cluster_code:c.code,cluster_id:c.id,buyer:'Malnad Foods',crop_name:c.crop_name,collection_point:c.collection_point.name,qty_qtl:qty,price_per_qtl:price,gross_value:qty*price,platform_fee:qty*price*.015,status:'CONFIRMED',pickup_by:day(3),fpo:{name:c.district+' FPO',payee_details:'Sample transaction only. No transfer required.'},timeline:{confirmed:new Date().toISOString()},lots:lots.map((l,i)=>({lot_no:i+1,agreed_qtl:l.qty_qtl,weighed_qtl:null}))}
}
function saveDemo(){localStorage.setItem(demoKey,JSON.stringify(db))}
async function refresh(){
 if(demo){
 db=JSON.parse(localStorage.getItem(demoKey)||'null')||seed()
 saveDemo()
 // Keep untouched sample auctions usable on later demo days.
 for(const c of db.clusters){
 if(c.status==='BIDDING'&&!c.best_bid?.mine&&Date.parse(c.bidding_ends_at)<Date.now())
 c.bidding_ends_at=new Date(Date.now()+3600000*(1+db.clusters.indexOf(c))).toISOString()
 }
 saveDemo();return
 }
 const [market,bids,deals,options,mine,open,watches]=await Promise.all(['clusters?status=OPEN,READY,BIDDING,CONFIRMING,DEAL','bids/mine','deals/mine','requirements/options','requirements/mine','requirements','watches'].map(path=>api(path)))
 db={clusters:market.clusters,bids:bids.bids,deals:deals.deals,...options,mine:mine.requirements,open:open.requirements.filter(r=>!r.mine),watches:watches.watches}
 Transport.load()
}
async function commit(path,body,local,success,target=tab,key=''){
 if(demo){local();saveDemo()}
 else{
 await api(path,body,key)
 try{await refresh()}catch{
 if(buyer){home(target);notice('Saved on server. Refresh to see current records.')}
 return
 }
 }
 home(target);notice(success)
}
function simulate(b){
 const c=db.clusters.find(c=>c.id===b.cluster_id)
 const accepted=c.lots.filter(l=>l.ask_price<=b.price_per_qtl)
 const qty=accepted.reduce((a,l)=>a+l.qty_qtl,0)
 b.progress={accepted_qtl:qty,rejected_qtl:c.total_qtl-qty,pending_qtl:0}
 if(qty>=b.min_qty_qtl){
 b.status=c.status='DEAL'
 db.deals.unshift(makeDeal(c,b.price_per_qtl,accepted))
 }else{
 b.status='FAILED';c.best_bid=null
 c.bidding_ends_at=new Date(Date.now()+3600000).toISOString()
 }
 saveDemo();home(b.status==='DEAL'?3:1)
 notice(b.status==='DEAL'?'Demo deal created.':'Minimum not met. Auction reopened.')
}
