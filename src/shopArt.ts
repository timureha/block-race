// Shared by the game board, drag previews and shop samples.
const palette=[
 ['green','#bcff95','#38cc77','#106342'],
 ['purple','#f7bcff','#b561ff','#5824a0'],
 ['yellow','#fff89b','#ffb82e','#aa4b10'],
 ['blue','#adffff','#26c3fc','#1655bd'],
 ['red','#ffb3af','#ff525c','#a31348'],
];
function texture(style:string,[,light,base,dark]:string[]){
 const tile=`<rect width="64" height="64" rx="10" fill="${dark}"/><rect x="2" y="2" width="60" height="58" rx="9" fill="url(#g)"/>`;
 const path=style==='nova'?tile+'<path fill="white" d="M32 6Q35 28 56 31Q35 34 32 56Q29 34 8 31Q29 28 32 6"/><circle cx="13" cy="12" r="3" fill="white"/><circle cx="50" cy="48" r="2" fill="white"/>':
 style==='circuit'?tile+'<g stroke="white" opacity=".8" fill="none" stroke-width="3"><path d="M4 16H16L24 24M60 46H48L40 38M4 42H14L24 32M60 20H50L40 30"/><rect x="21" y="19" width="22" height="24" rx="5"/></g><rect x="26" y="24" width="12" height="14" rx="2" fill="white"/>':
 style==='prism'?`
 <rect width="64" height="64" rx="8" fill="${dark}"/>
 <path fill="${light}" d="M3 16 16 3H48L61 16 48 48 16 61 3 48Z"/>
 <path fill="${base}" d="M16 3 48 3 61 16 61 48 48 61 16 61 3 48 17 17Z"/>
 <path fill="${dark}" opacity=".55" d="M16 61 17 46 48 16 61 48 48 61Z"/>
 <path fill="${light}" opacity=".72" d="M3 16 17 17 17 46 3 48ZM48 3 48 16 61 16Z"/>
 <path fill="url(#g)" d="M17 17 48 16 47 47 17 46Z"/>
 <path fill="#fff" d="M17 8 19 15 26 17 19 19 17 26 15 19 8 17 15 15Z"/>`
 :style==='arcade'?`
 <path fill="${dark}" d="M8 0H56V8H64V56H56V64H8V56H0V8H8Z"/>
 <path fill="${light}" d="M12 4H52V12H60V52H52V60H12V52H4V12H12Z"/>
 <path fill="${base}" d="M12 12H60V52H52V60H12Z"/>
 <path fill="${dark}" opacity=".36" d="M52 12H60V52H52V60H12V52H52Z"/>
 <path fill="#fff" opacity=".8" d="M16 16H32V24H24V32H16Z"/>
 <path fill="${dark}" opacity=".4" d="M32 40H40V32H48V48H32Z"/>`
 :`<rect width="64" height="64" rx="17" fill="${dark}"/>
 <rect x="2" y="2" width="60" height="56" rx="16" fill="url(#g)"/>
 <rect x="7" y="6" width="50" height="26" rx="13" fill="#fff" opacity=".22"/>
 <ellipse cx="17" cy="14" rx="8" ry="4" fill="white" opacity=".84" transform="rotate(-25 17 14)"/>
 <path d="M12 45Q32 61 53 44" fill="none" stroke="${light}" opacity=".6" stroke-width="4" stroke-linecap="round"/>`;
 const svg=`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><defs><linearGradient id="g" x2=".28" y2="1"><stop stop-color="${light}"/><stop offset=".58" stop-color="${base}"/><stop offset="1" stop-color="${dark}"/></linearGradient></defs>${path}</svg>`;
 return 'url("data:image/svg+xml,'+encodeURIComponent(svg)+'")';
}
const rules=document.createElement('style');
rules.textContent=['prism','arcade','jelly','nova','circuit'].map(id=>'[data-skin="'+id+'"]{'+palette.map(p=>'--block-'+p[0]+':'+texture(id,p)).join(';')+'}').join('');
document.head.appendChild(rules);
