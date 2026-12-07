/** Display-only counter; game rules always use the real score. */
export class ScoreAnimation {
 value:number;
 target:number;
 private from:number;
 private start=0;
 private duration=0;
 constructor(value:number){this.value=value;this.target=value;this.from=value;}
 setTarget(target:number,now:number,reducedMotion=false){
  if(reducedMotion||target<=this.value){this.value=target;this.target=target;this.from=target;this.duration=0;return;}
  if(target===this.target)return;
  this.from=this.value;this.target=target;this.start=now;
  this.duration=Math.min(950,Math.max(140,100+Math.sqrt(target-this.value)*30));
 }
 sample(now:number){
  if(this.value===this.target||!this.duration)return this.value;
  // RAF timestamps can precede performance.now() from the same frame.
  const progress=Math.max(0,Math.min(1,(now-this.start)/this.duration));
  const eased=1-Math.pow(1-progress,3);
  const next=progress===1?this.target:this.from+Math.floor((this.target-this.from)*eased);
  this.value=Math.min(this.target,Math.max(this.value,next));
  return this.value;
 }
}
