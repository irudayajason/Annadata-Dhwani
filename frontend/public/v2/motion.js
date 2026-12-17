// Animate the active pill from its previous bounds, even when a view replaces its controls.
document.addEventListener('click',event=>{
 const target=event.target.closest('button,a')
 const rail=target?.closest('nav,.tabs,.rail')
 if(!rail||matchMedia('(prefers-reduced-motion: reduce)').matches||localStorage.annaMotion==='off')return
 const active='.selected,[aria-current="page"],[aria-pressed="true"]'
 const before=rail.querySelector(active)?.getBoundingClientRect()
 if(!before||target.matches(active))return
 const selector=rail.matches('nav')?'nav':rail.matches('.tabs')?'.tabs':'.rail:not(nav)'
 requestAnimationFrame(()=>{
 const item=document.querySelector(selector)?.querySelector(active)
 if(!item||item.textContent.trim()!==target.textContent.trim())return
 const after=item.getBoundingClientRect()
 item.animate([{transform:'translateX('+(before.left-after.left)+'px) scaleX('+before.width/after.width+')'},{transform:'none'}],{duration:420,easing:'cubic-bezier(.2,.85,.22,1)',pseudoElement:'::before'})
 })
},true)
