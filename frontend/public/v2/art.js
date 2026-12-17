const repeat=(n,f)=>Array.from({length:n},(_,i)=>f(i)).join('')
const brand=`<div class="brand"><svg width="43" height="43" viewBox="0 0 48 48" fill="#8d9059"><path d="M23 26Q6 26 5 9Q22 9 23 26M25 21Q25 3 44 3Q43 19 25 21"/><path d="M3 30Q22 26 35 41M7 36Q20 34 26 44M23 30Q32 23 45 24M31 34Q35 30 43 31M24 29V18" fill="none" stroke="#654d3e" stroke-width="3.6" stroke-linecap="round"/></svg>Annadata<br>Dhwani</div>`
function landscape(i){
 const stalk=`<path d="M0 0V-83"/>`+repeat(7,j=>`<path transform="translate(0 ${-25-j*8})" d="M0 0Q-9 -5 -8 -15Q0 -10 0 0Q9 -6 8 -15Q0 -10 0 0Z M-8 -15l-2 -9M8 -15l2 -9"/>`)
 const tree=(x,y,s)=>`<g transform="translate(${x} ${y}) scale(${s})"><path d="M0 0v-38M0 -5C-18 -6 -7 -46 0 -50C6 -47 15 -6 0 -5Z"/>${repeat(9,j=>`<path d="M-5 ${-11-j*3}l5 5 5 -6"/>`)}</g>`
 const objects=[
 `<circle cx="122" cy="75" r="26"/>${repeat(29,j=>`<path transform="rotate(${j*6-84} 122 75)" d="M122 44v-${j%2?8:16}"/>`)}${tree(171,91,1.1)}${tree(155,89,.68)}`,
 repeat(5,j=>`<g transform="translate(${113+j*13} 151) rotate(${j*15-24}) scale(${[.8,1.09,1.35,1.1,.95][j]})">${stalk}</g>`),
 `<path d="M85 84V57l21 -20 45 7 19 24v23M85 57l43 6 23 -19M128 63v22M141 86V66h16v23M141 66l16 20M157 66l-16 20M80 58l25 -25 48 7 22 28"/>${repeat(9,j=>`<path d="M${90+j*4} 62v22"/>`)}${tree(177,89,1.2)}${tree(70,86,.7)}`,
 `<path d="M120 86l7 -42h12l7 42M123 44l10 -11 10 11Z M130 86v-13h6v13"/>${repeat(4,j=>`<path transform="rotate(${j*90+32} 133 44)" d="M133 44v-40h-7v27h7"/>`)}${tree(161,86,.85)}${tree(180,88,1.2)}${tree(83,89,.6)}`]
 return `<svg class="art" aria-hidden="true" viewBox="0 0 190 145" fill="none" stroke="currentColor" stroke-width="1.15" stroke-linejoin="round">${objects[i]}
 ${i===1?'':`<path d="M0 94Q58 70 112 85T190 79M49 86Q80 59 85 70M146 88Q170 74 190 70"/>${repeat(13,j=>`<path d="M${j*17-40} 150Q${j*10} 105 190 ${83+j*2.7}"/>`)}${repeat(9,j=>`<path d="M${j*11-20} 82l45 13"/>`)}`}${repeat(3,j=>`<path d="M${45+j*16} ${40-j%2*12}q6 0 7 4q2 -5 8 -5"/>`)}</svg>`
}
