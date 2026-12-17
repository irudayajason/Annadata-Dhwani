// Leaflet canvas tiles. The demo region is bundled so file:// works offline.
const regionalCache=new Map()
function regionalTile(key){
 if(!regionalCache.has(key)){
 const data=Uint8Array.from(atob(localTiles[key]),c=>c.charCodeAt(0))
 regionalCache.set(key,MapData.decode(data))
 }
 return regionalCache.get(key)
}
function paintRegion(ctx,layers,size){
 function draw(name,style){
 const layer=layers[name]
 if(!layer)return
 for(let i=0;i<layer.length;i++){
 const f=layer.feature(i)
 const [color,width]=style(f.properties.class)
 if(!color)continue
 const scale=size/f.extent
 ctx.beginPath()
 for(const line of f.loadGeometry()){
 for(const [j,p] of line.entries())ctx[j?'lineTo':'moveTo'](scale*p.x,scale*p.y)
 }
 if(width){ctx.lineWidth=width;ctx.strokeStyle=color;ctx.stroke()}
 else{ctx.fillStyle=color;ctx.fill('evenodd')}
 }
 }
 draw('landcover',c=>[c==='wood'?'#d5e1be':'#e3e9ce'])
 draw('landuse',c=>[c==='residential'?'#e7e2d8':null])
 draw('water',()=>['#adcfda'])
 draw('waterway',()=>['#a3c7d3',1.2])
 const roads={motorway:3,trunk:2.5,primary:2,secondary:1.5,tertiary:1}
 draw('transportation',c=>[roads[c]?'#fff':'#dad6cb',(roads[c]||0)+.8])
 draw('transportation',c=>[roads[c]?(roads[c]>=2?'#e6b578':'#e0cfab'):null,roads[c]])
 const places=layers.place
 if(!places)return
 ctx.textAlign='center'
 ctx.font='500 11px Figtree,sans-serif'
 ctx.lineWidth=3
 ctx.strokeStyle='#fffdf7'
 ctx.fillStyle='#655d52'
 for(let i=0;i<places.length;i++){
 const f=places.feature(i),p=f.properties
 if(!['city','town','village'].includes(p.class))continue
 const label=p['name:en']||p.name
 if(!label)continue
 const pt=f.loadGeometry()[0][0],x=pt.x*size/f.extent,y=pt.y*size/f.extent
 ctx.strokeText(label,x,y)
 ctx.fillText(label,x,y)
 }
}
function localCoverage(ctx,{x,y,z}){
 const factor=2**(z-9),size=256*factor
 let painted=false
 for(const key in localTiles){
 const [,tx,ty]=key.split('/').map(Number)
 const left=tx*size-x*256,top=ty*size-y*256
 if(left>=256||top>=256||left+size<=0||top+size<=0)continue
 ctx.save()
 ctx.translate(left,top)
 ctx.beginPath()
 ctx.rect(0,0,size,size)
 ctx.clip()
 paintRegion(ctx,regionalTile(key),size)
 ctx.restore()
 painted=true
 }
 return painted
}
let source
async function remoteLayers({x,y,z}){
 source??=fetch('https://tiles.openfreemap.org/planet').then(r=>r.json()).then(info=>info.tiles[0]).catch(err=>{source=null;throw err})
 const response=await fetch(L.Util.template(await source,{x,y,z}))
 if(!response.ok)throw Error('Map data unavailable')
 return MapData.decode(new Uint8Array(await response.arrayBuffer()))
}
const MarketTiles=L.GridLayer.extend({
 options:{maxNativeZoom:14,maxZoom:18,attribution:'<a href="https://openfreemap.org/" target="_blank" rel="noopener">OpenFreeMap</a> · OpenMapTiles · <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">© OpenStreetMap contributors</a>'},
 createTile(coords,done){
 const canvas=document.createElement('canvas')
 canvas.width=canvas.height=512
 const ctx=canvas.getContext('2d')
 ctx.scale(2,2)
 ctx.fillStyle='#faf7eb'
 ctx.fillRect(0,0,256,256)
 const local=coords.z>=8&&localCoverage(ctx,coords)
 if(local&&coords.z===9)queueMicrotask(()=>done(null,canvas))
 else remoteLayers(coords).then(layers=>{
 ctx.fillRect(0,0,256,256)
 paintRegion(ctx,layers,256)
 done(null,canvas)
 }).catch(err=>done(local?null:err,canvas))
 return canvas
 }
})
