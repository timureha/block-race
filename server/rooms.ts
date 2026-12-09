import {DatabaseSync} from 'node:sqlite';
import {randomUUID,randomInt} from 'node:crypto';
import {fresh,move,buildSequence,type Game} from '../src/game.ts';
export type Player={id:string;name:string;game:Game;withdrawn?:boolean};
export type Rating={rating:number;wins:number;losses:number;draws:number};
export type Room={race?:boolean;ranked?:boolean;rated?:boolean;ratingDeltas?:number[];ratingAfter?:number[];seed:number;sequence?:number[][];target:number;mode?:'score'|'time';duration?:number;players:Player[];start:number|null;end:number|null;winner:string|null;finished:boolean};
type Input={race?:boolean;ranked?:boolean;action?:string;name?:string;target?:number;mode?:string;duration?:number;code?:string;slot?:number;x?:number;y?:number;score?:number};
class ApiError extends Error{status:number;constructor(message:string,status=400){super(message);this.status=status;}}
export function createRoomService(db:DatabaseSync,now=()=>Date.now()){
 db.exec('PRAGMA journal_mode=WAL; CREATE TABLE IF NOT EXISTS rooms (code TEXT PRIMARY KEY, data TEXT NOT NULL, created INTEGER NOT NULL); CREATE INDEX IF NOT EXISTS rooms_created ON rooms(created)');
 db.exec('CREATE TABLE IF NOT EXISTS ratings (id TEXT PRIMARY KEY, rating INTEGER NOT NULL DEFAULT 1000, wins INTEGER NOT NULL DEFAULT 0, losses INTEGER NOT NULL DEFAULT 0, draws INTEGER NOT NULL DEFAULT 0)');
 if(!(db.prepare('PRAGMA table_info(ratings)').all() as {name:string}[]).some(c=>c.name==='name')){
  db.exec('BEGIN IMMEDIATE');
  try{
   db.exec("ALTER TABLE ratings ADD COLUMN name TEXT NOT NULL DEFAULT 'Игрок'");
   const rename=db.prepare('UPDATE ratings SET name=? WHERE id=?');
   for(const row of db.prepare('SELECT data FROM rooms ORDER BY created,code').all() as {data:string}[]){
    let room:Room;try{room=JSON.parse(row.data)}catch{continue;}
    for(const p of room.players??[])rename.run(playerName(p.name),p.id);
   }
   db.exec('COMMIT');
  }catch(e){db.exec('ROLLBACK');throw e;}
 }
 db.exec('CREATE INDEX IF NOT EXISTS ratings_leaderboard ON ratings(rating DESC)');
 function profile(id:string,name?:string):Rating{db.prepare('INSERT OR IGNORE INTO ratings(id) VALUES (?)').run(id);if(typeof name==='string')db.prepare('UPDATE ratings SET name=? WHERE id=? AND name<>?').run(playerName(name),id,playerName(name));return {...db.prepare('SELECT rating,wins,losses,draws FROM ratings WHERE id=?').get(id)} as Rating;}
 function leaderboard(id:string){
  const ranked='WITH ranked AS (SELECT id,name,rating,wins,losses,draws,RANK() OVER (ORDER BY rating DESC) AS place FROM ratings WHERE wins+losses+draws>0) ';
  const fields='place,name,rating,wins,losses,draws,id=? AS self';
  const players=db.prepare(ranked+'SELECT '+fields+' FROM ranked ORDER BY rating DESC,wins DESC,id LIMIT 100').all(id);
  const me=db.prepare(ranked+'SELECT '+fields+' FROM ranked WHERE id=?').get(id,id)??null;
  const {total}=db.prepare('SELECT COUNT(*) AS total FROM ratings WHERE wins+losses+draws>0').get() as {total:number};
  return {players,me,total};
 }
 function saveRoom(code:string,room:Room){
  db.exec('BEGIN IMMEDIATE');
  try{
   const stored=db.prepare('SELECT data FROM rooms WHERE code=?').get(code) as {data:string}|undefined;
   const prior=stored?JSON.parse(stored.data) as Room:null;
   if(prior?.rated){room.rated=true;room.ratingDeltas=prior.ratingDeltas;room.ratingAfter=prior.ratingAfter;}
   if(!room.race&&room.ranked&&room.finished&&room.players.length===2&&!room.rated){
    room.ratingDeltas=[];room.ratingAfter=[];
    for(const p of room.players){const before=profile(p.id),win=room.winner===p.id,draw=room.winner===null;const rating=Math.max(0,before.rating+(draw?0:win?25:-25));
     db.prepare('UPDATE ratings SET rating=?,wins=wins+?,losses=losses+?,draws=draws+? WHERE id=?').run(rating,Number(win),Number(!draw&&!win),Number(draw),p.id);
     room.ratingDeltas.push(rating-before.rating);room.ratingAfter.push(rating);
    }room.rated=true;
   }
   db.prepare('UPDATE rooms SET data=? WHERE code=?').run(JSON.stringify(room),code);db.exec('COMMIT');
  }catch(e){db.exec('ROLLBACK');throw e;}
 }
 const clean=db.prepare('DELETE FROM rooms WHERE created < ?');
 function racePlace(room:Room,p:Player){return 1+room.players.filter(q=>Number(!!q.withdrawn)<Number(!!p.withdrawn)||!!q.withdrawn===!!p.withdrawn&&q.game.score>p.game.score).length;}
 function finish(room:Room){room.finished=true;room.end=now();const eligible=room.players.filter(p=>!p.withdrawn).sort((a,b)=>b.game.score-a.game.score);room.winner=eligible.length&&(!eligible[1]||eligible[0].game.score>eligible[1].game.score)?eligible[0].id:null;}
 function view(room:Room,id:string){return {...room,isHost:room.race&&room.players[0]?.id===id,serverTime:now(),players:room.players.map((p,i)=>({...p,id:p.id===id?id:room.race?'opponent-'+i:'opponent',place:room.race?racePlace(room,p):undefined,rating:room.ratingAfter?.[i]??profile(p.id).rating,ratingDelta:room.ratingDeltas?.[i]})),winner:room.winner===id?'you':room.winner?'opponent':null};}
 function read(code:unknown){if(typeof code!=='string'||!/^[A-F0-9]{8}$/i.test(code))throw new ApiError('Проверьте код комнаты');const row=db.prepare('SELECT data,created FROM rooms WHERE code=?').get(code.toUpperCase()) as {data:string;created:number}|undefined;if(!row)throw new ApiError('Комната не найдена',404);if(now()-row.created>86400000)throw new ApiError('Срок комнаты истёк. Создайте новую.',410);const room=JSON.parse(row.data) as Room;if(room.mode==='time'&&!room.finished&&room.start!==null&&now()>=room.start+(room.duration??60)*1000){finish(room);room.end=room.start+(room.duration??60)*1000;saveRoom(code.toUpperCase(),room);}return room;}
 function playerName(name:unknown){return typeof name==='string'?name.trim().slice(0,20)||'Игрок':'Игрок';}
 return function handle(method:string,id:string,input:Input){
  try{
   if(!/^[-a-zA-Z0-9]{20,80}$/.test(id))throw new ApiError('Недействительный игрок',401);
   if(method==='GET'){const room=read(input.code);if(!room.players.some(p=>p.id===id))throw new ApiError('Войдите в комнату',403);return {status:200,body:view(room,id)};}
   if(method!=='POST')throw new ApiError('Метод не поддерживается',405);
   if(input.action==='profile')return {status:200,body:profile(id,input.name)};
   if(input.action==='leaderboard')return {status:200,body:leaderboard(id)};
   if(input.action==='inspect'){const room=read(input.code);return {status:200,body:{race:!!room.race,ranked:!!room.ranked,mode:room.mode??'score',target:room.target,duration:room.duration??60}};}
   if(input.action==='create'){
    clean.run(now()-86400000);
    let code:string;do{code=randomUUID().replaceAll('-','').slice(0,8).toUpperCase()}while(db.prepare('SELECT 1 FROM rooms WHERE code=?').get(code));
    const seed=randomInt(0,0x100000000),target=[1000,3000,5000,10000].includes(input.target??0)?input.target!:1000,mode=input.mode==='time'?'time':'score',duration=[30,60,120].includes(input.duration??0)?input.duration!:60,sequence=buildSequence(seed,mode==='time'?10000:target),room:Room={race:input.race===true,ranked:input.race!==true&&input.ranked===true,seed,target,mode,duration,sequence,players:[{id,name:playerName(input.name),game:fresh(seed,false,sequence)}],start:null,end:null,winner:null,finished:false};
    profile(id,input.name);db.prepare('INSERT INTO rooms (code,data,created) VALUES (?,?,?)').run(code,JSON.stringify(room),now());return {status:200,body:{code,...view(room,id)}};
   }
   const room=read(input.code),player=room.players.find(p=>p.id===id);
   if(input.action==='join'){
    if(room.finished&&!player)throw new ApiError('Матч уже завершён',409);
    if(!player){if(room.race&&room.start!==null)throw new ApiError('Гонка уже началась',409);if(room.players.length>=(room.race?10:2))throw new ApiError('Комната заполнена',409);room.players.push({id,name:playerName(input.name),game:fresh(room.seed,false,room.sequence)});if(!room.race)room.start=now()+5000;}profile(id,input.name);
   }else if(input.action==='start'){
    if(!room.race||room.players[0]?.id!==id)throw new ApiError('Запустить гонку может только создатель',403);
    if(room.finished||room.start!==null||room.players.length<2)throw new ApiError('Для старта нужны от 2 до 10 игроков',409);room.start=now()+5000;
   }else if(input.action==='resign'){
    if(!player)throw new ApiError('Вы не участник',403);if(!room.finished){if(room.race){if(room.start===null){room.players=room.players.filter(p=>p.id!==id);if(!room.players.length)finish(room);}else{player.withdrawn=true;player.game.over=true;if(room.players.every(p=>p.game.over))finish(room);}}else{room.finished=true;room.end=now();room.winner=room.players.find(p=>p.id!==id)?.id??null;}}
   }else if(input.action==='move'){
    if(!player)throw new ApiError('Вы не участник',403);
    if(player.withdrawn||player.game.over||room.finished||room.start===null||now()<room.start)throw new ApiError('Матч ещё не начался или уже завершён',409);
    const {slot,x,y,score}=input;
    if(![slot,x,y,score].every(Number.isInteger)||slot!<0||slot!>2||x!<0||x!>7||y!<0||y!>7||score!==player.game.score)throw new ApiError('Обновляем состояние игры',409);
    player.game=move(player.game,room.seed,slot!,x!,y!,room.sequence);
    if(room.mode!=='time'&&player.game.score>=room.target){room.winner=id;room.finished=true;}
    else if(room.players.every(p=>p.game.over))finish(room);
    if(room.finished)room.end=now();
   }else throw new ApiError('Неизвестное действие');
   // Synchronous read/validate/write on one Node process makes each move atomic.
   saveRoom(input.code!.toUpperCase(),room);return {status:200,body:view(room,id)};
  }catch(e){if(e instanceof ApiError)return {status:e.status,body:{error:e.message}};if(e instanceof Error&&e.message==='Фигура не помещается')return {status:400,body:{error:e.message}};console.error(e);return {status:500,body:{error:'Ошибка сервера. Попробуйте ещё раз.'}};}
 }
}
