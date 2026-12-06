import {randomUUID} from 'node:crypto';
import {createRoomService} from './rooms.ts';

type Presence={key:string;name:string;seen:number;available:boolean;room?:string;lastInvite:number};
type Invite={id:string;from:string;to:string;ranked:boolean;mode:'score'|'time';target:number;duration:number;expires:number;status:'pending'|'accepted'|'declined'|'cancelled'|'expired';code?:string;acks:Set<string>};
type Input={action?:unknown;name?:unknown;available?:unknown;room?:unknown;to?:unknown;invite?:unknown;ranked?:unknown;mode?:unknown;target?:unknown;duration?:unknown};
const ONLINE_TTL=30000,INVITE_TTL=60000;

// Presence is intentionally ephemeral; durable rooms and rating remain in SQLite.
export function createLobbyService(roomApi:ReturnType<typeof createRoomService>,now=()=>Date.now()){
 const people=new Map<string,Presence>(),invites=new Map<string,Invite>();
 const fail=(status:number,error:string)=>({status,body:{error}});
 function active(p:Presence,id:string){
  if(p.room){const result=roomApi('GET',id,{code:p.room});if(result.status===200&&'finished' in result.body&&!result.body.finished)return true;p.room=undefined;}
  return !p.available;
 }
 function clean(){
  for(const [key,p] of people)if(now()-p.seen>ONLINE_TTL*10)people.delete(key);
  for(const [key,i] of invites){
   if(i.status==='pending'&&(now()>=i.expires||!people.has(i.from)||!people.has(i.to)))i.status='expired';
   if(now()>i.expires+120000)invites.delete(key);
  }
 }
 function snapshot(id:string){
  return {serverTime:now(),players:[...people].filter(([key,p])=>key!==id&&now()-p.seen<ONLINE_TTL).map(([key,p])=>({id:p.key,name:p.name,available:!active(p,key)})),
   invitations:[...invites.values()].filter(i=>(i.from===id||i.to===id)&&!i.acks.has(id)).map(i=>({id:i.id,direction:i.from===id?'outgoing':'incoming',name:people.get(i.from===id?i.to:i.from)?.name??'Игрок',ranked:i.ranked,mode:i.mode,target:i.target,duration:i.duration,expires:i.expires,status:i.status,code:i.status==='accepted'?i.code:undefined}))};
 }
 return function handle(method:string,id:string,input:Input){
  if(!/^[-a-zA-Z0-9]{20,80}$/.test(id))return fail(401,'Недействительный игрок');
  if(method!=='POST')return fail(405,'Метод не поддерживается');
  clean();
  if(input.action==='heartbeat'){
   let p=people.get(id);if(!p){p={key:randomUUID(),name:'Игрок',seen:now(),available:true,lastInvite:-Infinity};people.set(id,p);}
   p.seen=now();p.name=typeof input.name==='string'?input.name.trim().slice(0,20)||'Игрок':'Игрок';p.available=input.available===true;
   if(typeof input.room==='string'&&/^[A-F0-9]{8}$/i.test(input.room)){
    const r=roomApi('GET',id,{code:input.room});if(r.status===200&&'finished' in r.body&&!r.body.finished)p.room=input.room;
   }
   if(active(p,id))for(const i of invites.values())if(i.status==='pending'&&(i.from===id||i.to===id))i.status='cancelled';
   return {status:200,body:snapshot(id)};
  }
  const self=people.get(id);if(!self||now()-self.seen>=ONLINE_TTL)return fail(409,'Обнови список игроков и попробуй снова');
  if(input.action==='invite'){
   const recipient=[...people].find(([,p])=>p.key===input.to);
   if(!recipient||now()-recipient[1].seen>=ONLINE_TTL)return fail(409,'Игрок уже не в сети');
   const [other,person]=recipient;
   if(id===other)return fail(400,'Нельзя пригласить себя');
   if(active(self,id)||active(person,other))return fail(409,'Один из игроков уже в матче');
   if([...invites.values()].some(i=>i.status==='pending'&&i.from===id))return fail(409,'Дождись ответа или отмени приглашение');
   if(now()-self.lastInvite<5000)return fail(429,'Подожди несколько секунд перед новым приглашением');
   if([...invites.values()].filter(i=>i.status==='pending'&&i.to===other).length>=3)return fail(429,'У игрока уже есть приглашения. Попробуй позже');
   const invitation:Invite={id:randomUUID(),from:id,to:other,ranked:input.ranked===true,mode:input.mode==='time'?'time':'score',target:[1000,3000,5000,10000].includes(Number(input.target))?Number(input.target):1000,duration:[30,60,120].includes(Number(input.duration))?Number(input.duration):60,expires:now()+INVITE_TTL,status:'pending',acks:new Set()};
   invites.set(invitation.id,invitation);self.lastInvite=now();
  }else{
   const invitation=typeof input.invite==='string'?invites.get(input.invite):undefined;
   if(!invitation||(invitation.from!==id&&invitation.to!==id))return fail(404,'Приглашение не найдено');
   if(input.action==='ack'){
    if(invitation.status==='pending')return fail(409,'Сначала ответь на приглашение');invitation.acks.add(id);
   }else if(input.action==='accept'){
    if(invitation.to!==id)return fail(403,'Только получатель может принять приглашение');
    if(invitation.status==='accepted')return {status:200,body:snapshot(id)};
    if(invitation.status!=='pending')return fail(409,'Приглашение уже недействительно');
    const sender=people.get(invitation.from);
    if(!sender||now()-sender.seen>=ONLINE_TTL){invitation.status='expired';return fail(409,'Отправитель уже не в сети');}
    if(active(self,id)||active(sender,invitation.from)){invitation.status='cancelled';return fail(409,'Один из игроков уже в матче');}
    const created=roomApi('POST',invitation.from,{action:'create',name:sender.name,ranked:invitation.ranked,mode:invitation.mode,target:invitation.target,duration:invitation.duration});
    if(created.status!==200||!('code' in created.body))return fail(500,'Не удалось создать матч');
    const code=created.body.code as string;
    const joined=roomApi('POST',id,{action:'join',code,name:self.name});
    if(joined.status!==200){roomApi('POST',invitation.from,{action:'resign',code});return fail(500,'Не удалось подключиться к матчу');}
    invitation.code=code;invitation.status='accepted';sender.room=code;self.room=code;
    for(const i of invites.values())if(i.status==='pending'&&[i.from,i.to].some(p=>p===id||p===invitation.from))i.status='cancelled';
   }else if(input.action==='decline'||input.action==='cancel'){
    if((input.action==='decline'?invitation.to:invitation.from)!==id)return fail(403,'Недоступное действие');
    if(invitation.status==='pending')invitation.status=input.action==='decline'?'declined':'cancelled';
   }else return fail(400,'Неизвестное действие');
  }
  return {status:200,body:snapshot(id)};
 };
}
