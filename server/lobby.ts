import {openSeats} from '../src/royale.ts';
import {publicId} from './publicId.ts';
import {randomUUID} from 'node:crypto';
import {createRoomService} from './rooms.ts';

type Presence={activity?:string;key:string;friendId:string;name:string;seen:number;available:boolean;room?:string;lastInvite:number};
type Invite={botSize?:number;botLevel?:string;archived?:boolean;id:string;from:string;to:string;coop:boolean;teamBattle:boolean;royale?:boolean;race:boolean;room?:string;gold:boolean;attack:boolean;ranked:boolean;mode:'score'|'time'|'endless';target:number;duration:number;expires:number;status:'pending'|'accepted'|'declined'|'cancelled'|'expired';code?:string;acks:Set<string>};
type Input={checkOnly?:boolean;activity?:unknown;action?:unknown;name?:unknown;available?:unknown;room?:unknown;to?:unknown;invite?:unknown;coop?:unknown;teamBattle?:unknown;royale?:unknown;race?:unknown;gold?:unknown;attack?:unknown;ranked?:unknown;mode?:unknown;target?:unknown;duration?:unknown};
const ONLINE_TTL=30000,INVITE_TTL=60000;

// Presence is intentionally ephemeral; durable rooms and rating remain in SQLite.
export function createLobbyService(roomApi:ReturnType<typeof createRoomService>,now=()=>Date.now(),db?:import('node:sqlite').DatabaseSync,send?:import('./push.ts').Sender,reachable?:(id:string)=>boolean){
 db?.exec('CREATE TABLE IF NOT EXISTS invite_log(owner TEXT,invite TEXT,at INTEGER,payload TEXT,PRIMARY KEY(owner,invite)); CREATE INDEX IF NOT EXISTS invite_time ON invite_log(owner,at)');
 function archive(i:Invite){
  if(!db||i.archived||i.status==='pending')return;
  for(const owner of [i.from,i.to]){
   const peer=owner===i.from?i.to:i.from;
   const data={id:i.id,direction:owner===i.from?'outgoing':'incoming',status:i.status,name:people.get(peer)?.name??'Игрок',publicId:publicId(peer),ranked:i.ranked,attack:i.attack,gold:i.gold,royale:i.royale,race:i.race,teamBattle:i.teamBattle,coop:i.coop};
   db.prepare('INSERT OR IGNORE INTO invite_log VALUES (?,?,?,?)').run(owner,i.id,Math.min(now(),i.expires),JSON.stringify(data));
   db.prepare('DELETE FROM invite_log WHERE owner=? AND invite NOT IN (SELECT invite FROM invite_log WHERE owner=? ORDER BY at DESC LIMIT 30)').run(owner,owner);
  }
  i.archived=true;
 }
 function past(id:string){
  return db?.prepare('SELECT at,payload FROM invite_log WHERE owner=? ORDER BY at DESC LIMIT 30').all(id).map(row=>({...JSON.parse(String(row.payload)),at:row.at}))??[];
 }
 const people=new Map<string,Presence>(),invites=new Map<string,Invite>();
 const searches=new Map<string,{since:number;seen:number;ranked:boolean;rating:number}>(),matches=new Map<string,string>();
 const range=(since:number)=>Math.min(1000,100+Math.floor((now()-since)/15000)*100);
 function cancelInvites(id:string){for(const i of invites.values())if(i.status==='pending'&&(i.from===id||i.to===id))i.status='cancelled';}
 function matchPlayers(){
  for(const [id,q] of searches){const p=people.get(id);if(!p||now()-q.seen>12000||active(p,id))searches.delete(id);}
  while(searches.size>1){
   const entries=[...searches];let pair:[string,string]|undefined,best=Infinity,oldest=Infinity;
   for(let i=0;i<entries.length;i++)for(let j=i+1;j<entries.length;j++){
    const [a,qa]=entries[i],[b,qb]=entries[j],gap=Math.abs(qa.rating-qb.rating),since=Math.min(qa.since,qb.since);
    if(qa.ranked!==qb.ranked||gap>Math.min(range(qa.since),range(qb.since)))continue;
    if(gap<best||gap===best&&since<oldest){pair=[a,b];best=gap;oldest=since;}
   }
   if(!pair)return;const [id,other]=pair,q=searches.get(id)!,p=people.get(id)!,peer=people.get(other)!;
   const made=roomApi('POST',id,{action:'create',name:p.name,ranked:q.ranked,mode:'time',duration:60});
   if(made.status!==200||!('code' in made.body))return;
   const code=made.body.code as string,joined=roomApi('POST',other,{action:'join',code,name:peer.name});
   if(joined.status!==200){roomApi('POST',id,{action:'resign',code});return;}
   for(const who of [id,other]){searches.delete(who);matches.set(who,code);cancelInvites(who);people.get(who)!.room=code;}
  }
 }
 const fail=(status:number,error:string)=>({status,body:{error}});
 function canReceive(id:string){
  return !searches.has(id)&&!matches.has(id)&&![...invites.values()].some(i=>i.status==='accepted'&&(i.from===id||i.to===id)&&!i.acks.has(id));
 }
 function active(p:Presence,id:string){
  if(p.room){const result=roomApi('GET',id,{code:p.room});if(result.status===200&&'finished' in result.body&&!result.body.finished&&result.body.players.some(player=>player.id===id&&!player.left&&!player.withdrawn&&!player.idleExit))return true;p.room=undefined;}
  return !p.available;
 }
 function waitingRoom(code:string,id:string){const result=roomApi('GET',id,{code});if(result.status!==200||!('isHost' in result.body))return null;const room=result.body;return !room.finished&&!room.dailyDate&&room.start===null&&room.isHost&&(room.royale?openSeats(room)>0:room.players.length<(room.botSize??((room.race||room.teamBattle||room.coop)?10:2)))?room:null;}
 function allowedOutgoing(i:Invite){return !!i.room&&!!waitingRoom(i.room,i.from);}
 function clean(){
  for(const [id,q] of searches)if(now()-q.seen>12000)searches.delete(id);
  for(const [id,code] of matches){const p=people.get(id),room=roomApi('GET',id,{code});if(!p||now()-p.seen>ONLINE_TTL*10||room.status!==200||!('finished' in room.body)||room.body.finished)matches.delete(id);}
  for(const [key,p] of people)if(now()-p.seen>ONLINE_TTL*10)people.delete(key);
  for(const [key,i] of invites){
   if(i.status==='pending'&&i.room&&!allowedOutgoing(i))i.status='cancelled';
   if(i.status==='pending'&&(now()>=i.expires||!people.has(i.from)))i.status='expired';
   archive(i);
   if(now()>i.expires+120000)invites.delete(key);
  }
 }
 function snapshot(id:string){
  const q=searches.get(id),code=matches.get(id);
  for(const i of invites.values())archive(i);
  const social=roomApi('POST',id,{action:'social'}).body;
  if(db&&reachable&&'contacts' in social)for(const c of social.contacts){
   if(!c.sent||!c.received)continue;
   const peer=db.prepare('SELECT id FROM public_profiles WHERE publicId=?').get(c.publicId);
   if(peer)c.push=Number(reachable(String(peer.id)));
  }
  return {past:past(id),social,quickMatch:code?{status:'matched',code}:q?{status:'searching',since:q.since,range:range(q.since),ranked:q.ranked}:null,serverTime:now(),players:[...people].filter(([key,p])=>key!==id&&now()-p.seen<ONLINE_TTL).map(([key,p])=>({id:p.key,friendId:p.friendId,activity:p.activity,name:p.name,invitable:canReceive(key),available:!active(p,key)&&!searches.has(key)&&!matches.has(key)})),
   invitations:[...invites.values()].filter(i=>(i.from===id||i.to===id)&&!i.acks.has(id)).map(i=>({id:i.id,publicId:publicId(i.from===id?i.to:i.from),direction:i.from===id?'outgoing':'incoming',name:people.get(i.from===id?i.to:i.from)?.name??'Игрок',recipient:i.from===id?people.get(i.to)?.key:undefined,botSize:i.botSize,botLevel:i.botLevel,coop:i.coop,teamBattle:i.teamBattle,royale:i.royale,race:i.race,gold:i.gold,attack:i.attack,ranked:i.ranked,mode:i.mode,target:i.target,duration:i.duration,expires:i.expires,status:i.status,code:i.status==='accepted'?i.code:undefined}))};
 }
 return function handle(method:string,id:string,input:Input){
  if(!/^[-a-zA-Z0-9]{20,80}$/.test(id))return fail(401,'Недействительный игрок');
  if(method!=='POST')return fail(405,'Метод не поддерживается');
  clean();
  if(input.action==='heartbeat'){
   let p=people.get(id);if(!p){p={key:randomUUID(),friendId:publicId(id),name:'Игрок',seen:now(),available:true,lastInvite:-Infinity};people.set(id,p);roomApi('POST',id,{action:'profile',name:typeof input.name==='string'?input.name:'Игрок'});}
   p.activity=typeof input.activity==='string'&&['solo','bot','create','attack','ranked','race','royale','team','coop','daily'].includes(input.activity)?input.activity:undefined;
   p.seen=now();p.name=typeof input.name==='string'?input.name.trim().slice(0,20)||'Игрок':'Игрок';p.available=input.available===true;
   if(typeof input.room==='string'&&/^[A-F0-9]{8}$/i.test(input.room)){
    const r=roomApi('GET',id,{code:input.room});if(r.status===200&&'finished' in r.body&&!r.body.finished)p.room=input.room;
   }
   if(active(p,id))for(const i of invites.values())if(i.status==='pending'&&i.from===id&&!allowedOutgoing(i))i.status='cancelled';
   const q=searches.get(id);if(q)q.seen=now();matchPlayers();
   return {status:200,body:snapshot(id)};
  }
  const self=people.get(id);if(!self||now()-self.seen>=ONLINE_TTL)return fail(409,'Обнови список игроков и попробуй снова');
  if(input.action==='search-start'||input.action==='search-cancel'||input.action==='search-ack'){
   if(input.action==='search-cancel')searches.delete(id);
   else if(input.action==='search-ack')matches.delete(id);
   else if(!matches.has(id)){
    if(active(self,id))return fail(409,'Сначала заверши текущий матч');
    if(!searches.has(id)){const profile=roomApi('POST',id,{action:'profile'});if(!('rating' in profile.body))return fail(500,'Не удалось получить рейтинг');searches.set(id,{since:now(),seen:now(),ranked:input.ranked===true,rating:profile.body.rating});cancelInvites(id);}
   }
   matchPlayers();return {status:200,body:snapshot(id)};
  }
  if(input.action==='invite'){
   if(searches.has(id)||matches.has(id))return fail(409,'Сначала отмени быстрый поиск');
   let recipient=[...people].find(([,p])=>p.key===input.to);
   if(!recipient&&db&&reachable&&typeof input.to==='string'&&input.to.startsWith('friend:')){
    const peer=db.prepare('SELECT id,name FROM public_profiles JOIN ratings USING(id) WHERE publicId=? AND id IN (SELECT peer FROM follows WHERE owner=? INTERSECT SELECT owner FROM follows WHERE peer=?)').get(input.to.slice(7),id,id);
    if(peer&&reachable(String(peer.id))){
     const key=String(peer.id),live=people.get(key);
     recipient=[key,live&&now()-live.seen<ONLINE_TTL?live:{key:String(input.to),friendId:publicId(key),name:String(peer.name),seen:now(),available:true,lastInvite:0}];
    }
   }
   if(!recipient||now()-recipient[1].seen>=ONLINE_TTL)return fail(409,'Игрок уже не в сети');
   const [other,person]=recipient;
   if(searches.has(other)||matches.has(other))return fail(409,'Игрок занят быстрым поиском');
   if(id===other)return fail(400,'Нельзя пригласить себя');
   const existing=typeof input.room==='string'?waitingRoom(input.room,id):null;
   if(input.room&&!existing)return fail(409,'Приглашать можно только в свою комнату до старта');
   if(!canReceive(other))return fail(409,'Игрок подключается к комнате');
   if(existing&&active(person,other)&&person.room===input.room)return fail(409,'Игрок уже в этой комнате');
   if(!input.checkOnly&&active(self,id)&&(!existing||!!self.room&&self.room!==input.room))return fail(409,'Сначала выйди из текущей комнаты');
   if([...invites.values()].some(i=>i.status==='pending'&&i.from===id&&((!existing?.race&&!existing?.teamBattle&&!existing?.coop)||i.to===other)))return fail(409,'Дождись ответа или отмени приглашение');
   if(now()-self.lastInvite<5000)return fail(429,'Подожди несколько секунд перед новым приглашением');
   if([...invites.values()].filter(i=>i.status==='pending'&&i.to===other).length>=3)return fail(429,'У игрока уже есть приглашения. Попробуй позже');
   if(input.checkOnly)return {status:200,body:{ok:true}};
   if(existing)self.room=String(input.room);
   const coop=existing?.coop??input.coop===true;
   const teamBattle=!coop&&(existing?.teamBattle??input.teamBattle===true);
   const race=!coop&&!teamBattle&&(existing?.race??input.race===true);
   const invitation:Invite={botSize:existing?.botSize,botLevel:existing?.botLevel,id:randomUUID(),from:id,to:other,coop,teamBattle,race,royale:race&&(existing?.royale??input.royale===true),room:existing?String(input.room):undefined,gold:!coop&&(!teamBattle||!!existing?.botSize)&&!race&&(existing?!!existing.gold:input.gold===true&&input.ranked!==true),attack:!coop&&(!teamBattle||!!existing?.botSize)&&!race&&(existing?!!existing.attack:input.attack===true&&input.ranked!==true),ranked:!coop&&!teamBattle&&!race&&(existing?!!existing.ranked:input.ranked===true),mode:coop?'endless':existing?.mode??(input.mode==='time'?'time':'score'),target:existing?.target??([1000,3000,5000,10000].includes(Number(input.target))?Number(input.target):1000),duration:existing?.duration??([30,60,120].includes(Number(input.duration))?Number(input.duration):60),expires:now()+INVITE_TTL,status:'pending',acks:new Set()};
   invites.set(invitation.id,invitation);self.lastInvite=now();send?.(other,'invite',self.name+' приглашает в матч · ответь за минуту','invite-'+invitation.id+'pending',60);
  }else{
   const invitation=typeof input.invite==='string'?invites.get(input.invite):undefined;
   if(!invitation||(invitation.from!==id&&invitation.to!==id))return fail(404,'Приглашение не найдено');
   if(input.action==='ack'){
    if(invitation.status==='pending')return fail(409,'Сначала ответь на приглашение');invitation.acks.add(id);
   }else if(input.action==='accept'){
    if(invitation.to!==id)return fail(403,'Только получатель может принять приглашение');
    if(searches.has(id)||searches.has(invitation.from)||matches.has(id)||matches.has(invitation.from))return fail(409,'Игрок занят быстрым поиском');
    if(invitation.status==='accepted')return {status:200,body:snapshot(id)};
    if(invitation.status!=='pending')return fail(409,'Приглашение уже недействительно');
    const sender=people.get(invitation.from);
    if(!sender||now()-sender.seen>=ONLINE_TTL){invitation.status='expired';return fail(409,'Отправитель уже не в сети');}
    if(!input.checkOnly&&active(self,id))return fail(409,'Сначала выйди из текущей комнаты');
    if((active(sender,invitation.from)&&!(allowedOutgoing(invitation)&&sender.room===invitation.room))){invitation.status='cancelled';return fail(409,'Один из игроков уже в матче');}
    let code=invitation.room;
    if(code&&!waitingRoom(code,invitation.from)){invitation.status='cancelled';return fail(409,'Комната уже заполнена или игра началась');}
    if(input.checkOnly)return {status:200,body:{ok:true}};
    if(!code){const created=roomApi('POST',invitation.from,{action:'create',name:sender.name,coop:invitation.coop,teamBattle:invitation.teamBattle,royale:invitation.royale,race:invitation.race,gold:invitation.gold,attack:invitation.attack,ranked:invitation.ranked,mode:invitation.mode,target:invitation.target,duration:invitation.duration});
     if(created.status!==200||!('code' in created.body))return fail(500,'Не удалось создать матч');code=created.body.code as string;}
    const joined=roomApi('POST',id,{action:'join',code,name:self.name});
    if(joined.status!==200){if(!invitation.room)roomApi('POST',invitation.from,{action:'resign',code});return fail(409,'Не удалось подключиться к матчу');}
    invitation.code=code;invitation.status='accepted';sender.room=code;self.room=code;
    for(const i of invites.values())if(i.status==='pending'&&[i.from,i.to].some(p=>p===id||p===invitation.from)&&!(i.from===invitation.from&&i.room===code&&allowedOutgoing(i)))i.status='cancelled';
   }else if(input.action==='decline'||input.action==='cancel'){
    if((input.action==='decline'?invitation.to:invitation.from)!==id)return fail(403,'Недоступное действие');
    if(invitation.status==='pending')invitation.status=input.action==='decline'?'declined':'cancelled';
   }else return fail(400,'Неизвестное действие');
  }
  return {status:200,body:snapshot(id)};
 };
}
