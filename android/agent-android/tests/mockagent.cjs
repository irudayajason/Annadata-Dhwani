const {chromium}=require('playwright-core')
const assert=require('node:assert/strict')
;(async()=>{
const b=await chromium.launch({channel:'chrome'})
try{
const p=await b.newPage({viewport:{width:390,height:820}})
p.on('pageerror',e=>console.log('ERROR',e.message))
p.on('dialog',d=>d.accept())
p.setDefaultTimeout(2800)
await p.goto(require('node:url').pathToFileURL(require('node:path').resolve(__dirname,'../assets/index.html')).href)
const click=name=>p.getByRole('button',{name,exact:true}).first().click()
const tap=selector=>p.locator(selector).first().click()
const act=a=>tap('[data-action="'+a+'"]')
const check=async s=>p.getByText(s,{exact:false}).first().waitFor()
await p.evaluate(()=>{
 const db=seed()
 const responses={'login':{agent:{name:'Test',id:'a1'},token:'test'},'collection-points':db.points,clusters:db.clusters,deals:{deals:db.deals},'deals?history=true':{deals:[]},verifications:[],farmers:db.farmers,tasks:{tickets:db.tickets},crops:{crops:db.crops},requirements:{requirements:db.requirements},'clusters/c0':db.clusters[0]}
 window.Device={send(id,url,path,token,body){
 const key=path.slice(11)
 if(path.endsWith('/verify')){window.sent=JSON.parse(body);return reply(id,201,'{"status":"BIDDING"}')}
 reply(id,responses[key]?200:404,JSON.stringify(responses[key]))
 }}
})
await p.locator('#connection').evaluate(d=>{d.open=true})
await p.fill('[name=host]','https://example.org')
await p.fill('[name=phone]','9800000000')
await p.fill('[name=pin]','0000')
await click('Sign in')
await click('Inspect sample')
await p.evaluate(()=>capture={photo:'data:image/jpeg;base64,AQ==',lat:12.6,lon:76.6,captured_at:new Date().toISOString(),accuracy_m:20})
await tap('[value=B]')
await click('Save for later')
await click('Send inspection')
await p.waitForFunction(()=>window.sent?.queued_offline)
console.log('queue passed',await p.evaluate(()=>window.sent.grade))
}finally{await b.close()}})()
