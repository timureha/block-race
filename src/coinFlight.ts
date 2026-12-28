function visibleBalance(){
 for(const el of document.querySelectorAll<HTMLElement>('.balance-popup .gold-amount,.shop-heading .gold-amount,.wallet summary .gold-amount,.second-chance small .gold-amount,.coin-counter')){
  const r=el.getBoundingClientRect();
  if(!r.width||!r.height)continue;
  const front=document.elementFromPoint(r.left+r.width/2,r.top+r.height/2);
  if(front&&el.contains(front))return el;
 }
 return null;
}

let previous:HTMLElement|null=null;
export function flyCoins(amount:number,balance:number){
 if(document.hidden||amount<=0)return;
 const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches||!Element.prototype.animate;
 const board=document.querySelector('.board')?.getBoundingClientRect();
 const layer=document.createElement('div');
 layer.className='reward-flight';
 layer.setAttribute('aria-hidden','true');
 previous?.remove();previous=layer;
 document.body.append(layer);
 setTimeout(()=>{layer.remove();if(previous===layer)previous=null},1900);
 let target=visibleBalance();
 if(!target){
  target=document.createElement('span');
  target.className='flight-balance';
  target.textContent='🪙 '+balance.toLocaleString('ru');
  layer.append(target);
 }
 const rect=target.getBoundingClientRect();
 const tx=rect.left+rect.width/2,ty=rect.top+rect.height/2;
 const x=board?board.left+board.width/2:innerWidth/2;
 const y=board?board.top+board.height*.56:innerHeight*.6;
 const label=document.createElement('strong');
 label.textContent='+'+amount.toLocaleString('ru')+' 🪙';
 label.style.left='0px';
 label.style.top=(ty>innerHeight*.65?rect.top-22:rect.bottom+22)+'px';
 layer.append(label);
 const margin=label.offsetWidth/2+6;
 label.style.left=Math.max(margin,Math.min(innerWidth-margin,tx))+'px';
 if(reduced)return;
 label.animate([{opacity:0,translate:'0 6px'},{opacity:1,translate:'0 0',offset:.22},{opacity:1,offset:.77},{opacity:0,translate:'0 -8px'}],{duration:1500,fill:'both'});
 const count=Math.min(12,amount,3+Math.ceil(Math.sqrt(amount)));
 for(let i=0;i<count;i++){
  const coin=document.createElement('i');
  layer.append(coin);
  const a=i*2.4,r=22+(i%4)*9;
  const pose=(cx:number,cy:number,s:number,spin:number)=>'translate3d('+cx+'px,'+cy+'px,0) rotateY('+spin+'deg) scale('+s+')';
  coin.animate([
   {transform:pose(x,y,.4,0),opacity:0},
   {transform:pose(x+r*Math.cos(a),y+r*Math.sin(a),1.1,150),opacity:1,offset:.23},
   {transform:pose(x+(tx-x)*.55+Math.cos(a)*38,y+(ty-y)*.6-36,1,360),opacity:1,offset:.63},
   {transform:pose(tx,ty,.52,720),opacity:1}
  ],{duration:630,delay:i*38,easing:'ease-in',fill:'backwards'}).onfinish=()=>coin.remove();
 }
 target.animate([{scale:1},{scale:1.15},{scale:1}],{delay:570,duration:320,easing:'ease-out'});
}
