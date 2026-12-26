let agent,token,server,demo,data,queue=[],session=0,serial=0
const pending=new Map()
function reply(id,status,raw){
 const call=pending.get(id)
 pending.delete(id)
 if(!call)return
 let body
 try{body=JSON.parse(raw)}catch{}
 if(call.session!==session)return call.reject(Error('Session changed'))
 if(status>=200&&status<300&&body!=null)return call.resolve(body)
 const message=status===0?'Server unreachable. Check your connection and server address.':
 status===401?'Check your phone and PIN or sign in again.':body?.error==='LOCKED'?'This account is locked after 5 wrong PINs. Try again in 15 minutes.':String(body?.error||'Request failed ('+status+')').replaceAll('_',' ')
 call.reject(Object.assign(Error(message),{status}))
}
function api(path,body){
 return new Promise((resolve,reject)=>{
 if(!window.Device)return reject(Error('Live access requires the Android app.'))
 pending.set(++serial,{resolve,reject,session})
 Device.send(serial,server,'/api/agent/'+path,token||'',body?JSON.stringify(body):'')
 })
}
const dbReady=new Promise((resolve,reject)=>{
 const request=indexedDB.open('DhwaniAgent',1)
 request.onupgradeneeded=()=>request.result.createObjectStore('field')
 request.onsuccess=()=>resolve(request.result)
 request.onerror=()=>reject(request.error)
})
async function disk(key,value){
 const db=await dbReady
 return new Promise((resolve,reject)=>{
 const tx=db.transaction('field',value===undefined?'readonly':'readwrite')
 const store=tx.objectStore('field')
 const req=value===undefined?store.get(key):store.put(value,key)
 tx.oncomplete=()=>resolve(req.result)
 tx.onabort=()=>reject(Error('Could not save on device. Check storage.'))
 })
}
const queueKey=()=>server+'|'+agent.id
function seed(){
 const points=['Keregodu','Hosahalli'].map((name,i)=>({id:'y'+i,name:name+' yard'}))
 const farmers=['Lakshmi','Ramesh','Meena','Ravi','Shilpa','Mahesh'].map((name,i)=>({id:'f'+i,name,village:['Holalu','Keregodu','Mandya'][i%3],collection_point:points[i%2].name,phone_masked:'+91 •••••• '+(5010+i),has_id:true,id_verification:'UNVERIFIED'}))
 const clusters=['Ragi','Paddy','Maize','Groundnut'].map((crop_code,i)=>{
 const y=points[i%2],price=[3550,2150,2090,5980][i],qty=[24,30,12,21][i]
 return {id:'c'+i,collection_point_id:y.id,collection_point_name:y.name,crop_code,status:['READY','READY','OPEN','BIDDING'][i],min_ask:price,wavg_ask:price+25,total_qtl:qty,listing_count:3,listings:farms(i%2).map((f,j)=>({id:i+f.id,farmer_name:f.name,village:f.village,qty_qtl:qty/3,ask_price:price+25*j}))}
 })
 function farms(y){return farmers.filter((f,i)=>i%2===y)}
 const deals=['Paddy','Ragi'].map((crop_name,i)=>({id:'d'+i,cluster_code:92+i,crop_name,collection_point:points[i].name,buyer_name:['Malnad Foods','Kaveri Mills'][i],payment_ref:'DEMO-'+(2041+i),qty_qtl:18,price_per_qtl:i?3680:2250,gross_value:18*(i?3680:2250),status:i?'PAID':'PAYMENT_REPORTED',pickup_by:new Date(Date.now()+(i?-1:1)*86400000).toISOString(),overdue:!!i,lots:farms(i).map(f=>({listing_id:f.id,first_name:f.name,village:f.village,agreed_qtl:6}))}))
 return {points,farmers,clusters,deals,history:[],tickets:[{id:'t1',first_name:'Lakshmi',village:'Holalu',reason:'HELP_KEY'},{id:'t2',first_name:'Ravi',village:'Holalu',reason:'IVR_FAIL_3'}],crops:clusters.map(c=>({name:c.crop_code,code:c.crop_code})),requirements:[{crop_name:'Ragi',min_grade:'B',remaining_qtl:40,price_per_qtl:3660,days_left:3}]}
}
async function refresh(){
 if(demo){data=await disk('demo')||seed();return}
 const [points,clusters,open,closed,history,farmers,tasks,crops,demand]=await Promise.all(['collection-points','clusters','deals','deals?history=true','verifications','farmers','tasks','crops','requirements'].map(path=>api(path)))
 data={points,clusters,deals:[...new Map([...open.deals,...closed.deals].map(d=>[d.id,d])).values()],history,farmers,tickets:tasks.tickets,crops:crops.crops,requirements:demand.requirements}
}
async function update(path,body,local){
 if(demo){local();await disk('demo',data)}
 else{
 const result=await api(path,body)
 try{await refresh()}catch{message('Saved on server. Refresh to see changes.');home();return false}
 return result
 }
 return true
}
async function syncItem(id){
 const item=queue.find(x=>x.id===id)
 await api('clusters/'+id+'/verify',{...item.capture,queued_offline:true})
 await removeQueued(id)
}
async function removeQueued(id){
 const next=queue.filter(x=>x.id!==id)
 await disk(queueKey(),next)
 queue=next
}
