type Duel={gold?:boolean;start:number|null;seed:number;finished:boolean};
export function goldAt(room:Duel|null,now:number,claimed?:number){
 if(!room?.gold||room.finished||room.start===null)return null;
 const elapsed=now-room.start-5000;
 if(elapsed<0||elapsed%10000>=5000)return null;
 const wave=Math.floor(elapsed/10000);
 if(wave===claimed)return null;
 // Both boards use the same permutation of the 64 cells.
 const n=(wave+(room.seed&63))&63;
 const cell=((n*37)^((room.seed>>>8)&63))&63;
 return {wave,cell,seconds:Math.ceil((5000-elapsed%10000)/1000)};
}
