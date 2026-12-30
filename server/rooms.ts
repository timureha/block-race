import {type ExitReason,strength,strengths,openSeats,botDecision,reaction} from '../src/royale.ts';
import {directMessages} from './messages.ts';
import {moveAccuracy,matchAccuracy,prizes,type AccuracyRun} from './accuracy.ts';
import {BOT_LEVELS,chooseBotMove,type Difficulty} from '../src/bot.ts';
import {validShowcase,type Showcase} from '../src/profileAwards.ts';
import {experience} from './experience.ts';
import {setupCoins} from './wallet.ts';
import {badges as badgeList} from '../src/badges.ts';
import {rankedPrize,rankedPenalty,rankedMilestones} from '../src/streaks.ts';
import {publicId} from './publicId.ts';
import {goldAt} from '../src/gold.ts';
import {recorded} from '../src/review.ts';
import {DatabaseSync} from 'node:sqlite';
import {randomUUID,randomInt} from 'node:crypto';
import {fresh,freezeRival,resolvePlacement,buildSequence,fits,type Game} from '../src/game.ts';
function liveBoard({review,...game}:Game){return game}
import {appearance,botStyle,moveArt,type StyledPlayer} from '../src/playerStyle.ts';
export type Player=StyledPlayer & {tier?:number;out?:number;outReason?:ExitReason;scoredAt?:number;aim?:AccuracyRun;cpu?:boolean;nextMove?:number;activity?:number;idleExit?:boolean;ready?:boolean;rematchReady?:boolean;left?:boolean;id:string;name:string;game:Game;withdrawn?:boolean;team?:0|1};
export type Rating={rating:number;wins:number;losses:number;draws:number};
export type Room={royaleBots?:number;royale?:boolean;cuts?:number;accuracyBonus?:number;unrewarded?:boolean;botSize?:number;botLevel?:Difficulty;gold?:boolean;attack?:boolean;dailyDate?:string;rematchClosed?:boolean;round?:number;endReason?:'survival'|'time'|'target'|'no_moves'|'player_left'|'cancelled';endedBy?:string;endedActors?:string[];coop?:boolean;nextPlayer?:number;revision?:number;lastMove?:{revision:number;actor:number;slot:number;x:number;y:number};teamBattle?:boolean;winnerTeam?:0|1|null;race?:boolean;ranked?:boolean;winCoins?:number;rated?:boolean;ratingDeltas?:number[];ratingAfter?:number[];seed:number;sequence?:number[][];target:number;mode?:'score'|'time'|'endless';duration?:number;players:Player[];start:number|null;end:number|null;winner:string|null;finished:boolean};
type Input={royaleBots?:number;royale?:boolean;nonce?:string;seen?:number;after?:number;showcase?:unknown;appearance?:unknown;botSize?:number;botLevel?:Difficulty;path?:string;recent?:number;add?:boolean;publicId?:string;endlessBest?:number;badges?:number;details?:boolean;gold?:boolean;attack?:boolean;kind?:string;text?:string;round?:number;ready?:boolean;figureX?:number;figureY?:number;active?:boolean;pointerX?:number;pointerY?:number;pointerSeq?:number;coop?:boolean;revision?:number;teamBattle?:boolean;team?:number;race?:boolean;ranked?:boolean;action?:string;name?:string;target?:number;mode?:string;duration?:number;code?:string;slot?:number;x?:number;y?:number;score?:number};
type ChatMessage={id:string;round:number;actor:number;sender:string;name:string;text:string;time:number};
class ApiError extends Error{status:number;constructor(message:string,status=400){super(message);this.status=status;}}
export function createRoomService(db:DatabaseSync,now=Date.now,send?:import('./push.ts').Sender){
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
 const hadRecords=!!db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='coop_records'").get();
 db.exec('CREATE TABLE IF NOT EXISTS coop_records (pair TEXT PRIMARY KEY, score INTEGER NOT NULL)');
 db.exec('CREATE TABLE IF NOT EXISTS daily_runs (day TEXT NOT NULL,id TEXT NOT NULL,code TEXT NOT NULL UNIQUE,name TEXT NOT NULL,score INTEGER NOT NULL DEFAULT 0,finished INTEGER NOT NULL DEFAULT 0,PRIMARY KEY(day,id))');
 db.exec('CREATE TABLE IF NOT EXISTS match_history (code TEXT NOT NULL,round INTEGER NOT NULL,id TEXT NOT NULL,mode TEXT NOT NULL,score INTEGER NOT NULL,opponent_score INTEGER NOT NULL,place INTEGER,players INTEGER NOT NULL,result TEXT NOT NULL,ended INTEGER NOT NULL,reason TEXT,PRIMARY KEY(code,round,id))');
 db.exec('CREATE INDEX IF NOT EXISTS match_history_player ON match_history(id,ended DESC)');
 const today=()=>new Date(now()).toISOString().slice(0,10);
 function dailySeed(day:string){let hash=2166136261;for(const char of day)hash=Math.imul(hash^char.charCodeAt(0),16777619);return hash>>>0;}
 function dailyStatus(id:string){const day=today(),own=db.prepare('SELECT code,score,finished FROM daily_runs WHERE day=? AND id=?').get(day,id) as {code:string;score:number;finished:number}|undefined;const leaders=db.prepare('SELECT name,score,finished,(SELECT publicId FROM public_profiles WHERE id=daily_runs.id) AS publicId FROM daily_runs WHERE day=? ORDER BY score DESC,finished DESC,name LIMIT 100').all(day);const rank=own?Number((db.prepare('SELECT COUNT(*) AS n FROM daily_runs WHERE day=? AND score>?').get(day,own.score) as {n:number}).n)+1:null;return {day,seed:dailySeed(day),own:own?{score:own.score,finished:!!own.finished,code:own.finished?undefined:own.code,rank}:null,leaders};}

 function pairKey(room:Room){return JSON.stringify(room.players.map(p=>p.id).sort());}
 function coopKey(room:Room){return JSON.stringify(room.players.length===2?room.players.map(p=>p.id).sort():['group',...room.players.map(p=>p.id)].sort());}
 function sharedKey(room:Room){return JSON.stringify(['shared',...room.players.map(p=>p.id).sort()]);}
 function nextActive(room:Room,from:number){for(let step=1;step<=room.players.length;step++){const index=(from+step)%room.players.length;if(!room.players[index].left)return index;}return from;}
 function recordCoop(room:Room){if(room.coop&&room.players.length>=2)db.prepare('INSERT INTO coop_records(pair,score) VALUES (?,?) ON CONFLICT(pair) DO UPDATE SET score=MAX(score,excluded.score)').run(room.players.length===2?coopKey(room):sharedKey(room),room.players[0].game.score);}
 function coopBest(room:Room){if(!room.coop||room.players.length<2)return 0;return Number(db.prepare('SELECT score FROM coop_records WHERE pair=?').get(room.players.length===2?coopKey(room):sharedKey(room))?.score??0);}
 if(!hadRecords)for(const row of db.prepare('SELECT data FROM rooms').all() as {data:string}[]){try{recordCoop(JSON.parse(row.data))}catch{}}
 type Pointer={round:number;shape?:number;figureX?:number;figureY?:number;owner:string;revision:number;seq:number;active:boolean;x:number;y:number;slot:number;updated:number};
 const pointers=new Map<string,Pointer>();
 function pointerView(code:string,room:Room,id:string){const p=pointers.get(code.toUpperCase());
  if(!p||p.round!==(room.round??1)||!p.active||p.owner===id||!room.coop||room.finished||p.revision!==(room.revision??0)||room.players[room.nextPlayer??0]?.id!==p.owner||now()-p.updated>1200)return null;
  return {round:p.round,...(p.shape!==undefined?{shape:p.shape,figureX:p.figureX,figureY:p.figureY}:{}),x:p.x,y:p.y,slot:p.slot,revision:p.revision,seq:p.seq,ttl:1200-(now()-p.updated)};
 }

 db.exec('CREATE TABLE IF NOT EXISTS public_profiles (id TEXT PRIMARY KEY, publicId TEXT UNIQUE NOT NULL, endlessBest INTEGER DEFAULT 0, badges INTEGER DEFAULT 0)');
 const register=db.prepare('INSERT OR IGNORE INTO public_profiles(id,publicId) VALUES (?,?)');
 for(const row of db.prepare('SELECT id FROM ratings WHERE id NOT IN (SELECT id FROM public_profiles)').all() as {id:string}[])register.run(row.id,publicId(row.id));

 db.exec(`CREATE TABLE IF NOT EXISTS follows(owner TEXT,peer TEXT,PRIMARY KEY(owner,peer));
 CREATE INDEX IF NOT EXISTS followers ON follows(peer,owner);
 CREATE TABLE IF NOT EXISTS friend_events(seq INTEGER PRIMARY KEY AUTOINCREMENT,recipient TEXT,actor TEXT,at INTEGER,mutual INTEGER);
 CREATE INDEX IF NOT EXISTS events_for_player ON friend_events(recipient,seq);`);
 db.exec(`CREATE TABLE IF NOT EXISTS excluded_matches(code TEXT,round INTEGER,PRIMARY KEY(code,round));
 CREATE TABLE IF NOT EXISTS record_growth(id TEXT PRIMARY KEY,day TEXT,baseline INTEGER)`);
 db.exec(`CREATE TABLE IF NOT EXISTS showcases(id TEXT PRIMARY KEY,selection TEXT NOT NULL);
 CREATE TABLE IF NOT EXISTS rating_points(id TEXT,code TEXT,round INTEGER,rating INTEGER,delta INTEGER,ended INTEGER,opponent TEXT,PRIMARY KEY(id,code,round));
 CREATE INDEX IF NOT EXISTS rating_points_player ON rating_points(id,ended DESC)`);
 function showcase(id:string):Showcase{
  const saved=db.prepare('SELECT selection FROM showcases WHERE id=?').get(id);
  return saved?JSON.parse(String(saved.selection)):{title:null,pins:[]};
 }
 db.exec(`CREATE TABLE IF NOT EXISTS ranked_accuracy(
  id TEXT,code TEXT,round INTEGER,value REAL NOT NULL,moves INTEGER NOT NULL,PRIMARY KEY(id,code,round))`);
 function accuracyStats(id:string){
  const row=db.prepare('SELECT ROUND(AVG(value),1) AS mean, COUNT(*) AS n FROM ranked_accuracy WHERE id=? AND moves>=3').get(id)!;
  return {averageAccuracy:row.mean===null?null:Number(row.mean),accuracyMatches:Number(row.n)};
 }
 const {awardBadge,awardWin}=setupCoins(db);
 const messages=directMessages(db,now);
 function contacts(id:string){
  return db.prepare(`SELECT name,publicId,
   EXISTS(SELECT 1 FROM follows WHERE owner=? AND peer=p.id) AS sent,
   EXISTS(SELECT 1 FROM follows WHERE peer=? AND owner=p.id) AS received,
   (SELECT COUNT(*) FROM direct_messages WHERE recipient=? AND sender=p.id AND seen=0) AS unread
   FROM public_profiles p JOIN ratings USING(id)
   WHERE p.id IN (SELECT peer FROM follows WHERE owner=? UNION SELECT owner FROM follows WHERE peer=?) ORDER BY name`).all(id,id,id,id,id);
 }
 function social(id:string){
  const events=db.prepare('SELECT seq,at,mutual,name,publicId FROM friend_events JOIN ratings ON actor=ratings.id JOIN public_profiles ON actor=public_profiles.id WHERE recipient=? ORDER BY seq DESC LIMIT 50').all(id);
  const day=today();
  return {contacts:contacts(id),events,day,dailyPlayed:!!db.prepare('SELECT 1 FROM daily_runs WHERE day=? AND id=?').get(day,id)};
 }
 const watchCache=new Map<string,string>();
 function watch(viewer:string,key:unknown){
  if(typeof key!=='string'||!/^[a-f0-9]{64}$/.test(key))throw new ApiError('Некорректный профиль');
  const target=db.prepare('SELECT id FROM public_profiles WHERE publicId=?').get(key)?.id;
  if(typeof target!=='string'||target===viewer||!db.prepare('SELECT 1 FROM follows a JOIN follows b ON b.owner=a.peer AND b.peer=a.owner WHERE a.owner=? AND a.peer=?').get(viewer,target))
   throw new ApiError('Смотреть можно только матчи друзей',403);
  const cached=watchCache.get(target);
  function inspect(code:string){
   const room=read(code),p=room.players.find(v=>v.id===target&&!v.left);
   if(!p||room.finished||room.dailyDate||room.start===null||room.start>now()||room.players.some(v=>v.id===viewer))return;
   watchCache.set(String(target),code);
   return {name:p.name,score:p.game.score,board:p.game.board,skin:p.appearance?.skin,mode:historyMode(room),elapsed:Math.floor((now()-room.start)/1000),over:p.game.over};
  }
  if(cached){
   try{const data=inspect(cached);if(data)return data}catch(e){if(!(e instanceof ApiError))throw e}
   watchCache.delete(target);
  }
  for(const row of db.prepare('SELECT code FROM rooms WHERE created>=? AND instr(data,?)>0 ORDER BY created DESC').all(now()-86400000,JSON.stringify(target))){
   if(row.code===cached)continue;
   const data=inspect(String(row.code));if(data)return data;
  }
  return null;
 }
 function publicProfile(viewer:string,key:unknown){
  if(typeof key!=='string'||!/^[a-f0-9]{64}$/.test(key))throw new ApiError('Некорректный профиль');
  const row=db.prepare('SELECT id,name,rating,wins,losses,draws,endlessBest,badges FROM ratings JOIN public_profiles USING(id) WHERE publicId=?').get(key);
  if(!row)throw new ApiError('Профиль недоступен',404);
  const {id:privateId,...info}=row;
  const target=String(privateId);
  const versus=viewer===target?null:db.prepare(`SELECT COUNT(*) AS matches,
   COALESCE(SUM(a.result='win'),0) AS wins,COALESCE(SUM(a.result='loss'),0) AS losses,
   COALESCE(SUM(a.result='draw'),0) AS draws
   FROM match_history a JOIN match_history b USING(code,round)
   WHERE a.id=? AND b.id=? AND a.mode IN ('friendly','ranked','attack','mixed','gold')`).get(viewer,target);
  const headToHead=viewer===target?null:db.prepare(`SELECT a.mode,COUNT(*) AS games,
   ROUND(AVG(a.score)) AS mine,ROUND(AVG(b.score)) AS theirs,
   MAX(a.score) AS best,MAX(b.score) AS rivalBest,
   SUM(a.result='win') AS wins,SUM(a.result='loss') AS losses,
   ROUND(AVG(CASE WHEN x.moves>=3 THEN x.value END),1) AS accuracy,
   ROUND(AVG(CASE WHEN y.moves>=3 THEN y.value END),1) AS rivalAccuracy
   FROM match_history a JOIN match_history b USING(code,round)
   LEFT JOIN ranked_accuracy x ON x.code=a.code AND x.round=a.round AND x.id=a.id
   LEFT JOIN ranked_accuracy y ON y.code=b.code AND y.round=b.round AND y.id=b.id
   WHERE a.id=? AND b.id=? AND a.mode IN ('friendly','ranked','attack','mixed','gold')
   GROUP BY a.mode ORDER BY MAX(a.ended) DESC`).all(viewer,target);
  return {...info,headToHead,...accuracyStats(target),showcase:showcase(target),xp:experience(db,target),friends:contacts(target).filter(c=>c.sent&&c.received).map(({publicId,name})=>({publicId,name})),rankedWins:rankedStreak(target),versus};
 }
 function profile(id:string,name?:string):Rating{if(db.prepare('INSERT OR IGNORE INTO ratings(id) VALUES (?)').run(id).changes)register.run(id,publicId(id));if(typeof name==='string')db.prepare('UPDATE ratings SET name=? WHERE id=? AND name<>?').run(playerName(name),id,playerName(name));return {...db.prepare('SELECT rating,wins,losses,draws FROM ratings WHERE id=?').get(id)} as Rating;}
 function leaderboard(id:string){
  const ranked='WITH ranked AS (SELECT id,name,rating,wins,losses,draws,RANK() OVER (ORDER BY rating DESC) AS place FROM ratings WHERE wins+losses+draws>0) ';
  const fields='place,name,rating,wins,losses,draws,id=? AS self,(SELECT publicId FROM public_profiles WHERE id=ranked.id) AS publicId';
  const players=db.prepare(ranked+'SELECT '+fields+' FROM ranked ORDER BY rating DESC,wins DESC,id LIMIT 100').all(id);
  const me=db.prepare(ranked+'SELECT '+fields+' FROM ranked WHERE id=?').get(id,id)??null;
  const {total}=db.prepare('SELECT COUNT(*) AS total FROM ratings WHERE wins+losses+draws>0').get() as {total:number};
  return {players,me,total};
 }
 db.exec('CREATE TABLE IF NOT EXISTS match_replays(code TEXT, round INTEGER, payload TEXT NOT NULL, PRIMARY KEY(code,round))');
 function storeReplay(code:string,room:Room){
  if(!room.finished||!room.players.some(p=>p.game.review))return;
  const players=room.players.map(p=>({id:p.id,name:p.name,score:p.game.score,review:p.game.review}));
  db.prepare('INSERT OR IGNORE INTO match_replays VALUES (?,?,?)').run(code,room.round??1,JSON.stringify({coop:room.coop,players}));
 }
 function replay(id:string,code:unknown,round:unknown){
  if(typeof code!=='string'||typeof round!=='number'||!Number.isSafeInteger(round))throw new ApiError('Проверьте номер партии');
  const row=db.prepare('SELECT payload FROM match_replays JOIN match_history USING(code,round) WHERE code=? AND round=? AND id=?').get(code,round,id) as {payload:string}|undefined;
  if(!row)throw new ApiError('Запись недоступна',404);
  const data=JSON.parse(row.payload) as {coop:boolean;players:{id:string;name:string;score:number;review?:Game['review']}[]};
  const players=data.players.map((p,i)=>({id:p.id===id?'you':'player-'+i,name:p.name,publicId:publicId(p.id),game:{score:p.score,review:p.review}}));
  return {players:data.coop?[players.find(p=>p.id==='you')??players[0]]:players};
 }
 function rankedStreak(id:string){
  const rows=db.prepare("SELECT result FROM match_history WHERE id=? AND mode='ranked' AND NOT EXISTS(SELECT 1 FROM excluded_matches e WHERE e.code=match_history.code AND e.round=match_history.round) ORDER BY ended DESC,rowid DESC").iterate(id);
  let count=0;
  for(const row of rows){
   if(row.result!=='win')break;
   count++;
  }
  return count;
 }
 function historyMode(room:Room){return room.royale?'royale':room.botSize?'teamBots':room.dailyDate?'daily':room.coop?'coop':room.teamBattle?'team':room.race?'race':room.gold?(room.attack?'mixed':'gold'):room.attack?'attack':room.ranked?'ranked':'friendly';}
 function archiveRoom(code:string,room:Room,alerts: (()=>void)[]){if(room.start===null)return;storeReplay(code,room);const mode=historyMode(room),round=room.round??1,ended=room.end??now();for(const p of room.players){if(p.cpu||!room.finished&&!p.left)continue;const place=room.race?racePlace(room,p):null,opponentScore=room.teamBattle?teamScores(room)[p.team===0?1:0]:room.players.filter(q=>q.id!==p.id).reduce((max,q)=>Math.max(max,q.game.score),0);const result=p.left&&!room.finished?'left':room.coop||room.dailyDate?'finished':room.race?place===1?'win':'place':room.teamBattle?room.winnerTeam===null?'draw':room.winnerTeam===p.team?'win':'loss':room.winner===null?'draw':room.winner===p.id?'win':'loss';const inserted=db.prepare('INSERT OR IGNORE INTO match_history(code,round,id,mode,score,opponent_score,place,players,result,ended,reason) VALUES (?,?,?,?,?,?,?,?,?,?,?)').run(code,round,p.id,mode,p.game.score,opponentScore,place,room.players.length,result,ended,room.endReason??null);
 if(inserted.changes&&!room.unrewarded&&result==='win')awardWin(p.id,code,round,room.ranked?room.winCoins:undefined);
 if(inserted.changes&&room.finished&&!room.dailyDate&&!p.left){
  const label=room.race?place+' место':result==='win'?'Победа':result==='loss'?'Поражение':result==='draw'?'Ничья':'Матч завершён';
  if(!room.unrewarded&&result==='win'&&mode==='ranked'){
   const wins=rankedStreak(p.id);
   for(const {index:i,wins:threshold} of rankedMilestones){
    if(wins!==threshold)continue;
    const mask=1<<i;
    if(db.prepare('UPDATE public_profiles SET badges=badges | ? WHERE id=? AND (badges & ?)=0').run(mask,p.id,mask).changes)
      {awardBadge(p.id,i);alerts.push(()=>send?.(p.id,'badge','Получено достижение «'+badgeList[i][0]+'»','badge-'+i));}
   }
  }
  alerts.push(()=>send?.(p.id,'result',label+' · '+p.game.score+' очк.','result-'+code+'-'+round));
 }}}
 function playerHistory(id:string){const rows=db.prepare('SELECT code,round,mode,score,opponent_score AS opponentScore,place,players,result,ended,reason,EXISTS(SELECT 1 FROM match_replays r WHERE r.code=match_history.code AND r.round=match_history.round) AS replay FROM match_history WHERE id=? ORDER BY ended DESC,code DESC,round DESC LIMIT 50').all(id);const totals=db.prepare("SELECT COUNT(*) AS matches,COALESCE(SUM(score),0) AS totalScore,COALESCE(MAX(score),0) AS bestScore,COALESCE(SUM(result='win'),0) AS wins,COALESCE(SUM(result='loss'),0) AS losses,COALESCE(SUM(result='draw'),0) AS draws FROM match_history WHERE id=?").get(id);const modes=db.prepare('SELECT mode,COUNT(*) AS matches FROM match_history WHERE id=? GROUP BY mode').all(id);const participants=db.prepare('SELECT name,publicId FROM match_history JOIN ratings USING(id) JOIN public_profiles USING(id) WHERE code=? AND round=? AND id<>? ORDER BY name');
  const accuracy=db.prepare('SELECT value FROM ranked_accuracy WHERE id=? AND code=? AND round=?');
  const history=rows.map(row=>({...row,accuracy:row.mode==='ranked'?accuracy.get(id,row.code,row.round)?.value:undefined,participants:participants.all(row.code,row.round,id)}));
  const points=db.prepare('SELECT rating,delta,ended,opponent FROM rating_points WHERE id=? ORDER BY ended DESC,rowid DESC LIMIT 50').all(id).reverse();
  return {totals,modes,history,points,rating:profile(id).rating};}
 for(const row of db.prepare('SELECT code,data FROM rooms').all() as {code:string;data:string}[]){try{const room=JSON.parse(row.data) as Room;if(room.finished||room.players.some(p=>p.left))archiveRoom(row.code,room,[]);}catch{}}
 function initializeBots(room:Room){
  if(room.royale&&room.royaleBots&&room.start!==null&&!room.finished){
   if(!room.players.some(p=>p.cpu)){
    for(let i=0;i<room.royaleBots;i++){
     const tier=strength(room.seed,i);
     room.players.push({id:':cpu:'+i,cpu:true,tier,name:'Бот '+(i+1)+' · '+strengths[tier].name,game:fresh(room.seed,false,room.sequence)});
    }
   }
   for(const p of room.players)if(p.cpu)p.nextMove??=room.start+reaction(p.tier!);
   return;
  }

  if(!room.botSize||!room.botLevel||room.start===null||room.finished)return;
  if(!room.players.some(p=>p.cpu)){
   for(let i=0;i<room.botSize;i++)room.players.push({id:':cpu:'+i,cpu:true,team:1,name:'Бот '+(i+1),game:fresh(room.seed,false,room.sequence)});
  }
  const delay=BOT_LEVELS[room.botLevel].delay;
  room.players.filter(p=>p.cpu).forEach((p,i)=>{
   p.nextMove??=room.start!+delay+i*65;
  });
 }
 function attackOpponent(room:Room,actor:Player,placement:ReturnType<typeof resolvePlacement>){
  if(!room.attack||!placement.cleared.length)return;
  const rivals=room.players.filter(p=>!p.left&&!p.game.over&&(room.botSize?p.team!==actor.team:p!==actor));
  const index=room.players.filter(p=>p.team===actor.team).indexOf(actor);
  const target=room.botSize?room.players.filter(p=>p.team!==actor.team)[index]:rivals[0];
  const rival=rivals.includes(target)?target:rivals[index%rivals.length];
  if(rival)rival.game=freezeRival(rival.game,placement);
 }
 function checkTeams(room:Room){
  if(!room.botSize||room.finished||room.start===null)return;
  if(room.players.every(p=>p.cpu||p.left)){finish(room,'player_left');room.winnerTeam=1;return}
  const scores=teamScores(room);
  for(const team of [0,1]){
   if(room.mode!=='time'&&scores[team]>=room.target){finish(room,'target');return}
   if(scores[team]<scores[1-team]&&room.players.every(p=>p.team!==team||p.game.over||p.left)){finish(room);return}
  }
  if(room.players.every(p=>p.game.over||p.left))finish(room);
 }
 function botDue(room:Room){
  return (room.botSize||room.royaleBots)&&!room.finished?Math.min(...room.players.map(p=>p.cpu&&!p.game.over?p.nextMove??Infinity:Infinity)):Infinity;
 }
 // Resolve ticks before each cutoff, including when a sleeping server catches up.
 function playRoyale(room:Room){
  if(!room.royaleBots||room.finished||room.start===null||!room.sequence)return false;
  let changed=false;
  const until=now();
  while(!room.finished){
   const at=botDue(room);
   if(at>until)break;
   advanceRoyale(room,at);
   if(room.finished)break;
   for(const p of room.players){
    if(!p.cpu||p.game.over||p.nextMove!==at)continue;
    const tier=p.tier!;
    const move=chooseBotMove({...p.game,review:undefined},room.seed,room.sequence,botDecision(tier),Math.random,undefined,true);
    if(move){
     const result=resolvePlacement(p.game,room.seed,move.slot,move.x,move.y,room.sequence);
     p.art=moveArt(result);
     p.game=recorded(result,undefined,undefined,at);
     p.scoredAt=at;
    }else p.game.over=true;
    // Keep bots on shared ticks, so the room is saved at most twice per second for bots.
    p.nextMove=at+reaction(tier);
    changed=true;
    if(p.game.over)advanceRoyale(room,at);
    if(room.finished)break;
   }
  }
  return advanceRoyale(room,until)||changed||room.finished;
 }
 function advanceBots(room:Room){
  if(!room.botSize||!room.botLevel||!room.sequence||room.start===null||room.finished)return false;
  const limit=room.mode==='time'?room.start+(room.duration??60)*1000:Infinity;
  let changed=false;
  for(let n=0;n<10&&!room.finished;n++){
   const at=botDue(room);
   if(at>now()||at>=limit)break;
   const bot=room.players.find(p=>p.cpu&&!p.game.over&&p.nextMove===at)!;
   const star=goldAt(room,at,bot.game.goldClaim);
   const move=chooseBotMove({...bot.game,review:undefined},room.seed,room.sequence,room.botLevel,Math.random,star);
   if(move){
    const placement=resolvePlacement(bot.game,room.seed,move.slot,move.x,move.y,room.sequence,false,star);
    bot.art=moveArt(placement);
    bot.game=recorded(placement,undefined,undefined,at);
    attackOpponent(room,bot,placement);
   }else bot.game.over=true;
   bot.nextMove=at+BOT_LEVELS[room.botLevel].delay;
   changed=true;checkTeams(room);
  }
  return changed;
 }
 function saveRoom(code:string,room:Room){
  initializeBots(room);advanceRoyale(room);checkTeams(room);
  db.exec('BEGIN IMMEDIATE');
  try{
   const stored=db.prepare('SELECT data FROM rooms WHERE code=?').get(code) as {data:string}|undefined;
   const prior=stored?JSON.parse(stored.data) as Room:null;
   if(room.ranked&&room.start!==null&&room.players.length===2&&!room.rated){
    for(const p of room.players)p.aim??={sum:0,moves:0,prior:accuracyStats(p.id).averageAccuracy};
   }
   if(prior?.rated&&(prior.round??1)===(room.round??1)){room.rated=true;room.ratingDeltas=prior.ratingDeltas;room.ratingAfter=prior.ratingAfter;room.winCoins=prior.winCoins;room.accuracyBonus=prior.accuracyBonus;}
   // Ignore repeated near-empty wins, including those against rotating accounts.
   if(room.finished&&room.winner&&!room.coop&&!room.teamBattle&&!room.race&&room.players.length===2){
    const round=room.round??1;
    if(prior?.finished&&(prior.round??1)===round)room.unrewarded=prior.unrewarded;
    else{
     const loser=room.players.find(p=>p.id!==room.winner)!;
     const won=room.players.find(p=>p.id===room.winner)!;
     const since=now()-3600000;
     const quick=won.game.score<50&&loser.game.score<10&&db.prepare(
      "SELECT 1 FROM match_history WHERE id=? AND result='win' AND score<50 AND opponent_score<10 AND ended>=? LIMIT 1"
     ).get(won.id,since);
     const rotating=loser.game.score<10&&Number(db.prepare(
      "SELECT COUNT(*) n FROM match_history WHERE id=? AND result='win' AND opponent_score<10 AND ended>=?"
     ).get(won.id,since)?.n)>=5;
     const repeated=room.ranked&&loser.game.score<50&&Number(db.prepare(
      "SELECT COUNT(*) n FROM match_history a JOIN match_history b USING(code,round) WHERE a.id=? AND b.id=? AND a.mode='ranked' AND a.result='win' AND b.score<50 AND a.ended>=?"
     ).get(won.id,loser.id,since)?.n)>=5;
     if(quick||rotating||repeated){
      room.unrewarded=true;room.winCoins=0;
      db.prepare('INSERT OR IGNORE INTO excluded_matches VALUES(?,?)').run(code,round);
     }
    }
   }
   if(!room.unrewarded&&!room.coop&&!room.teamBattle&&!room.race&&room.ranked&&room.finished&&room.players.length===2&&!room.rated){
    room.ratingDeltas=[];room.ratingAfter=[];
    for(const p of room.players){const before=profile(p.id),win=room.winner===p.id,draw=room.winner===null;
     const previous=win?rankedStreak(p.id):0;
     const run=p.aim!,rival=room.players.find(other=>other.id!==p.id)!;
     const reward=prizes(previous,run,rival.aim!);
     if(win){room.winCoins=reward.coins;room.accuracyBonus=reward.adjustment}
     db.prepare('INSERT OR IGNORE INTO ranked_accuracy VALUES(?,?,?,?,?)').run(p.id,code,room.round??1,matchAccuracy(run),run.moves);
     const rating=Math.max(0,before.rating+(draw?0:win?reward.elo:-rankedPenalty(before.rating)));
     db.prepare('UPDATE ratings SET rating=?,wins=wins+?,losses=losses+?,draws=draws+? WHERE id=?').run(rating,Number(win),Number(!draw&&!win),Number(draw),p.id);
     db.prepare('INSERT OR IGNORE INTO rating_points(id,code,round,rating,delta,ended,opponent) VALUES(?,?,?,?,?,?,?)')
      .run(p.id,code,room.round??1,rating,rating-before.rating,room.end??now(),room.players.find(other=>other.id!==p.id)!.name);
     room.ratingDeltas.push(rating-before.rating);room.ratingAfter.push(rating);
    }room.rated=true;
   }
   const alerts:(()=>void)[]=[];recordCoop(room);archiveRoom(code,room,alerts);if(room.dailyDate)db.prepare('UPDATE daily_runs SET score=?,finished=? WHERE code=?').run(room.players[0].game.score,Number(room.finished),code);db.prepare('UPDATE rooms SET data=? WHERE code=?').run(JSON.stringify(room),code);if(prior&&(prior.round??1)!==(room.round??1))db.prepare('UPDATE rooms SET created=? WHERE code=?').run(now(),code);db.exec('COMMIT');
   alerts.forEach(fn=>queueMicrotask(fn));schedule(code,room);
  }catch(e){db.exec('ROLLBACK');throw e;}
 }
 const clean=db.prepare('DELETE FROM rooms WHERE created < ?');
 function compareSurvivors(room:Room,a:Player,b:Player){
  return b.game.score-a.game.score||(a.scoredAt??0)-(b.scoredAt??0)||room.players.indexOf(a)-room.players.indexOf(b);
 }
 function nextCut(room:Room){
  return room.royale&&!room.finished&&room.start!==null?room.start+30000*((room.cuts??0)+1):Infinity;
 }
 function advanceRoyale(room:Room,at=now()){
  if(!room.royale||room.start===null||room.finished)return false;
  const alive=room.players.filter(p=>!p.out);
  let changed=false;
  function eliminate(p:Player,reason:ExitReason){
   p.outReason=reason;
   p.out=alive.length;p.game.over=true;alive.splice(alive.indexOf(p),1);changed=true;
  }
  for(const p of [...alive])if(p.game.over||p.withdrawn)eliminate(p,p.idleExit?'idle':p.withdrawn?'left':'space');
  // Do not simulate an unattended bot match after every human has left.
  if(room.royaleBots&&room.players.every(p=>p.cpu||p.left)){
   const remaining=alive.slice().sort((a,b)=>compareSurvivors(room,b,a));
   while(remaining.length>1)eliminate(remaining.shift()!,'empty');
  }
  while(alive.length>1&&nextCut(room)<=at){
   const [lowest,next]=alive.slice().sort((a,b)=>compareSurvivors(room,b,a));
   eliminate(lowest,lowest.game.score<next.game.score?'score':lowest.scoredAt!==next.scoredAt?'slower':'joined');room.cuts=(room.cuts??0)+1;
  }
  if(alive.length<=1){
   room.finished=true;room.end=at;room.winner=alive[0]?.id??null;room.endReason='survival';changed=true;
  }
  return changed;
 }
 function racePlace(room:Room,p:Player){if(room.royale)return p.out??1+room.players.filter(q=>!q.out&&compareSurvivors(room,q,p)<0).length;return 1+room.players.filter(q=>Number(!!q.withdrawn)<Number(!!p.withdrawn)||!!q.withdrawn===!!p.withdrawn&&q.game.score>p.game.score).length;}
 function teamScores(room:Room){return [0,1].map(team=>room.players.filter(p=>p.team===team).reduce((sum,p)=>sum+p.game.score,0));}
 function finish(room:Room,reason:Room['endReason']='no_moves'){room.endReason=reason;room.finished=true;room.end=now();if(room.teamBattle){const [a,b]=teamScores(room);room.winnerTeam=a===b?null:a>b?0:1;room.winner=null;return;}const eligible=room.players.filter(p=>!p.withdrawn).sort((a,b)=>b.game.score-a.game.score);room.winner=eligible.length&&(!eligible[1]||eligible[0].game.score>eligible[1].game.score)?eligible[0].id:null;}
 type Signal={kind:string;actor:number;shape?:number;slot?:number;x?:number;y?:number;round:number;revision:number;expires:number};
 const signals=new Map<string,Map<string,Signal>>(),signalLast=new Map<string,number>();
 const chats=new Map<string,ChatMessage[]>(),chatLast=new Map<string,number>();
 function chatView(code:string,room:Room,id:string){const key=room.dailyDate?'DAILY:'+room.dailyDate:code.toUpperCase();return (chats.get(key)??[]).filter(m=>m.round===(room.round??1)).map(({sender,...message})=>({...message,publicId:publicId(sender),mine:sender===id}));}
 function signalView(code:string,room:Room){return [...(signals.get(code.toUpperCase())?.values()??[])].filter(v=>!room.finished&&v.round===(room.round??1)&&v.revision===(room.revision??0)&&v.expires>now());}
 function view(room:Room,id:string,code:string){const mine=room.players.find(p=>p.id===id);
  return {...room,idleDeadline:mine?deadline(room,mine):null,chat:chatView(code,room,id),signals:room.coop?signalView(code,room):undefined,round:room.round??1,coopBest:room.coop?coopBest(room):undefined,myTurn:!!room.coop&&room.players[room.nextPlayer??0]?.id===id&&!room.finished,teamScores:room.teamBattle?teamScores(room):undefined,isHost:room.players[0]?.id===id,serverTime:now(),players:room.players.map((p,i)=>({...p,aim:undefined,...(room.finished&&room.ranked&&p.aim?{accuracy:matchAccuracy(p.aim),accuracyMoves:p.aim.moves,accuracyBefore:p.aim.prior}:{}),appearance:p.cpu?botStyle(room.seed,i):p.appearance,publicId:p.cpu?undefined:publicId(p.id),game:room.finished?p.game:liveBoard(p.game),id:p.id===id?id:(room.race||room.teamBattle)?'opponent-'+i:'opponent',place:room.race?racePlace(room,p):undefined,rating:p.cpu?undefined:room.ratingAfter?.[i]??profile(p.id).rating,ratingDelta:room.ratingDeltas?.[i]})),winner:room.teamBattle?(room.winnerTeam==null?null:room.players.find(p=>p.id===id)?.team===room.winnerTeam?'you':'opponent'):room.winner===id?'you':room.winner?'opponent':null};}
 function read(code:unknown){if(typeof code!=='string'||!/^[A-F0-9]{8}$/i.test(code))throw new ApiError('Проверьте код комнаты');const row=db.prepare('SELECT data,created FROM rooms WHERE code=?').get(code.toUpperCase()) as {data:string;created:number}|undefined;if(!row)throw new ApiError('Комната не найдена',404);if(now()-row.created>86400000)throw new ApiError('Срок комнаты истёк. Создайте новую.',410);const room=JSON.parse(row.data) as Room;if(room.dailyDate&&!room.finished&&room.dailyDate!==today()){room.finished=true;room.end=now();room.endReason='time';saveRoom(code.toUpperCase(),room);}if(room.royaleBots?playRoyale(room):advanceRoyale(room))saveRoom(code.toUpperCase(),room);if(advanceBots(room))saveRoom(code.toUpperCase(),room);if(expireIdle(room))saveRoom(code.toUpperCase(),room);if(room.mode==='time'&&!room.finished&&room.start!==null&&now()>=room.start+(room.duration??60)*1000){finish(room,'time');room.end=room.start+(room.duration??60)*1000;saveRoom(code.toUpperCase(),room);}schedule(code.toUpperCase(),room);return room;}
 function playerName(name:unknown){return typeof name==='string'?name.trim().slice(0,20)||'Игрок':'Игрок';}
 function groupRoom(room:Room){return !!(room.coop||room.teamBattle||room.race);}
 function groupCanStart(room:Room){const players=room.players.filter(p=>!p.left);if(room.botSize)return players.length===room.botSize&&players.every(p=>p.ready&&!p.cpu);return players.length+(room.royaleBots??0)>=2&&players.every(p=>p.ready)&&(!room.teamBattle||players.filter(p=>p.team===0).length===players.filter(p=>p.team===1).length);}
 function deadline(room:Room,p:Player){
  if(p.cpu||room.finished||room.dailyDate||p.left||p.withdrawn||p.game.over)return null;
  if(room.start===null)return groupRoom(room)&&p.activity!=null?p.activity+210000:null;
  if(room.coop)return null;
  const due=Math.max(room.start,p.activity??0)+90000;
  return room.mode==='time'&&due-30000>=room.start+(room.duration??60)*1000?null:due;
 }
 function expireIdle(room:Room){
  const first=Math.min(...room.players.map(p=>deadline(room,p)??Infinity));
  if(room.mode==='time'&&room.start!==null&&first>=room.start+(room.duration??60)*1000)return false;
  if(first>now())return false;
  const out=room.players.filter(p=>deadline(room,p)===first);
  if(room.start===null){
   room.players=room.players.filter(p=>!out.includes(p));
   if(!room.players.length)finish(room,'cancelled');
   else if(groupCanStart(room))room.start=now()+5000;
   else expireIdle(room);
  }else{
   for(const p of out){p.left=true;p.idleExit=true;p.withdrawn=true;p.game.over=true;}
   if(room.royale)advanceRoyale(room);
   else if(!groupRoom(room)||room.players.every(p=>p.game.over)){
    finish(room,'player_left');
    room.endedActors=out.map(p=>publicId(p.id));room.endedBy=out.map(p=>p.name).join(', ');
    room.end=first;
   }else expireIdle(room);
  }
  return true;
 }
 const warnings=new Map<string,ReturnType<typeof setTimeout>>();
 const warned=new Map<string,number>();
 const timers=new Map<string,ReturnType<typeof setTimeout>>();
 function schedule(code:string,room:Room){
  if(now!==Date.now)return;
  clearTimeout(timers.get(code));timers.delete(code);
  clearTimeout(warnings.get(code));warnings.delete(code);
  const end=!room.finished&&room.mode==='time'&&room.start!==null?room.start+(room.duration??60)*1000:Infinity;
  const due=Math.min(end,nextCut(room),botDue(room),...room.players.map(p=>deadline(room,p)??Infinity));
  if(room.finished)warned.delete(code);
  if(send){
   const next=Math.min(...room.players.map(p=>deadline(room,p)??Infinity).filter(t=>t>now()&&t-30000<end&&t>(warned.get(code)??0)));
   if(Number.isFinite(next)){
    const alarm=setTimeout(()=>{
     warnings.delete(code);
     if(!db.isOpen||now()>=Math.min(next,end))return;
     warned.set(code,next);
     for(const p of room.players)if(deadline(room,p)===next)send(p.id,'idle','Вы ещё тут? Подтверди присутствие в игре.','idle-'+code+'-'+next,Math.max(1,Math.floor((next-now())/1000)));
     schedule(code,room);
    },Math.max(1,next-30000-now()));
    alarm.unref();warnings.set(code,alarm);
   }
  }
  if(!Number.isFinite(due))return;
  const timer=setTimeout(()=>{
   timers.delete(code);
   try{if(db.isOpen)read(code)}catch(error){if(!(error instanceof ApiError))console.error(error)}
  },Math.max(1,due-now()));
  timer.unref();timers.set(code,timer);
 }
 if(now===Date.now)for(const row of db.prepare('SELECT code,data FROM rooms WHERE created>=?').iterate(now()-86400000) as Iterable<{code:string;data:string}>){
  schedule(row.code,JSON.parse(row.data));
 }
 return function handle(method:string,id:string,input:Input){
  try{
   if(!/^[-a-zA-Z0-9]{20,80}$/.test(id))throw new ApiError('Недействительный игрок',401);
   if(method==='GET'){const room=read(input.code);if(!room.players.some(p=>p.id===id))throw new ApiError('Войдите в комнату',403);return {status:200,body:view(room,id,input.code!)};}
   if(method!=='POST')throw new ApiError('Метод не поддерживается',405);
   if(input.action==='daily-status')return {status:200,body:dailyStatus(id)};
   if(input.action==='daily-start'){
    const day=today(),existing=db.prepare('SELECT code,finished FROM daily_runs WHERE day=? AND id=?').get(day,id) as {code:string;finished:number}|undefined;
    if(existing){if(existing.finished)throw new ApiError('Сегодняшняя попытка уже завершена. Новое испытание будет завтра.',409);return {status:200,body:{code:existing.code,...view(read(existing.code),id,existing.code)}};}
    let code:string;do{code=randomUUID().replaceAll('-','').slice(0,8).toUpperCase()}while(db.prepare('SELECT 1 FROM rooms WHERE code=?').get(code));
    const seed=dailySeed(day),sequence=buildSequence(seed,10000),room:Room={dailyDate:day,seed,sequence,target:1000000000,mode:'endless',players:[{id,name:playerName(input.name),game:fresh(seed,false,sequence)}],start:now(),end:null,winner:null,finished:false};
    db.exec('BEGIN IMMEDIATE');try{db.prepare('INSERT INTO daily_runs(day,id,code,name) VALUES (?,?,?,?)').run(day,id,code,playerName(input.name));db.prepare('INSERT INTO rooms(code,data,created) VALUES (?,?,?)').run(code,JSON.stringify(room),now());db.exec('COMMIT')}catch(e){db.exec('ROLLBACK');throw e}
    return {status:200,body:{code,...view(room,id,code)}};
   }
   if(input.action==='messages'||input.action==='message-send'||input.action==='message-read')return messages(id,input,input.action==='message-send',input.action==='message-read');
   if(input.action==='social')return {status:200,body:social(id)};
   if(input.action==='friend'){
    const peer=typeof input.publicId==='string'?db.prepare('SELECT id FROM public_profiles WHERE publicId=?').get(input.publicId)?.id:null;
    if(typeof peer!=='string'||peer===id||typeof input.add!=='boolean')throw new ApiError('Игрок недоступен');
    profile(id);
    const reverse=db.prepare('SELECT 1 FROM follows WHERE owner=? AND peer=?').get(peer,id);
    if(input.add){
     const last=db.prepare('SELECT at FROM friend_events WHERE recipient=? AND actor=? ORDER BY seq DESC LIMIT 1').get(peer,id);
     if(last&&now()-Number(last.at)<30000&&!reverse&&!db.prepare('SELECT 1 FROM follows WHERE owner=? AND peer=?').get(id,peer))throw new ApiError('Повтори заявку через 30 секунд',429);
     if(db.prepare('INSERT OR IGNORE INTO follows VALUES (?,?)').run(id,peer).changes){
      const at=now();const event=db.prepare('INSERT INTO friend_events(recipient,actor,at,mutual) VALUES (?,?,?,?)').run(peer,id,at,Number(!!reverse));
      const actor=db.prepare('SELECT name FROM ratings WHERE id=?').get(id);
      send?.(peer,'friend',(reverse?'Теперь вы друзья · ':'Заявка в друзья · ')+actor?.name,'friend-'+event.lastInsertRowid+'-'+at);
      db.prepare('DELETE FROM friend_events WHERE recipient=? AND seq NOT IN (SELECT seq FROM friend_events WHERE recipient=? ORDER BY seq DESC LIMIT 50)').run(peer,peer);
     }
    }else{
     db.prepare('DELETE FROM follows WHERE (owner=? AND peer=?) OR (owner=? AND peer=?)').run(id,peer,peer,id);
    }
    return {status:200,body:social(id)};
   }
   if(input.action==='watch')return {status:200,body:{live:watch(id,input.publicId)}};
   if(input.action==='public-profile')return {status:200,body:publicProfile(id,input.publicId)};
   if(input.action==='sync-progress'){
    const {endlessBest}=input;let {badges}=input;
    if(typeof endlessBest!=='number'||!Number.isSafeInteger(endlessBest)||endlessBest<0||typeof badges!=='number'||!Number.isInteger(badges)||badges<0||badges>1023)throw new ApiError('Некорректный прогресс');
    profile(id);
    const stored=db.prepare('SELECT badges,endlessBest FROM public_profiles WHERE id=?').get(id);
    const previous=Number(stored?.badges??0),best=Number(stored?.endlessBest??0);
    let acceptedBest=endlessBest;
    if(endlessBest>best){
     const date=new Date(now()).toISOString().slice(0,10);
     const baseline=Number(db.prepare('SELECT baseline FROM record_growth WHERE id=? AND day=?').get(id,date)?.baseline??best);
     acceptedBest=Math.min(endlessBest,baseline+100000);
     db.prepare('INSERT OR REPLACE INTO record_growth VALUES(?,?,?)').run(id,date,baseline);
    }
    // Ranked milestones are awarded only by archiveRoom.
    badges&=~((1<<6)|(1<<7)|(1<<8));
    if(Math.max(acceptedBest,best)<1000)badges&=~(1<<3);
    if(Math.max(acceptedBest,best)<5000)badges&=~(1<<4);
    const verified=badges;
    badgeList.forEach((_,i)=>{if(verified&(1<<i))awardBadge(id,i)});
    const freshBits=badges&~previous&Number(input.recent??0);
    db.prepare('UPDATE public_profiles SET endlessBest=MAX(endlessBest,?),badges=badges | ? WHERE id=?').run(acceptedBest,badges,id);
    badgeList.forEach(([label],i)=>{if(freshBits&(1<<i))send?.(id,'badge','Получено достижение «'+label+'»','badge-'+i)});
    return {status:200,body:acceptedBest<endlessBest?{ok:true,partial:true}:{ok:true}};
   }
   if(input.action==='showcase'){
    const mask=Number(db.prepare('SELECT badges FROM public_profiles WHERE id=?').get(id)?.badges??0);
    if(!validShowcase(input.showcase,mask,!!db.prepare("SELECT 1 FROM coin_events WHERE owner=? AND event='pass1:50'").get(id)))throw new ApiError('Выберите открытый титул и до трёх разных достижений.');
    const {title,pins}=input.showcase;
    db.prepare('INSERT OR REPLACE INTO showcases VALUES(?,?)').run(id,JSON.stringify({title,pins}));
    return {status:200,body:{title,pins}};
   }
   if(input.action==='profile'){
    const base=profile(id,input.name);
    if(input.details!==true)return {status:200,body:base};
    const rankedWins=rankedStreak(id);
    return {status:200,body:{...base,...accuracyStats(id),showcase:showcase(id),badges:Number(db.prepare('SELECT badges FROM public_profiles WHERE id=?').get(id)?.badges??0),xp:experience(db,id),publicId:publicId(id),rankedWins,nextPrize:rankedPrize(rankedWins)}};
   }
   if(input.action==='recover'){
    for(const row of db.prepare('SELECT code,data FROM rooms WHERE created>=? ORDER BY created DESC').all(now()-86400000) as {code:string;data:string}[]){
     const stored=JSON.parse(row.data) as Room;
     if(!stored.players.some(p=>p.id===id)||stored.finished||stored.dailyDate)continue;
     const candidate=read(row.code);
     if(!candidate.dailyDate&&!candidate.finished&&candidate.players.some(p=>p.id===id&&!p.left&&!p.withdrawn))return {status:200,body:{code:row.code,round:candidate.round??1}};
    }
    return {status:200,body:{code:null}};
   }
   if(input.action==='leaderboard')return {status:200,body:leaderboard(id)};
   if(input.action==='replay')return {status:200,body:replay(id,input.code,input.round)};
   if(input.action==='history')return {status:200,body:playerHistory(id)};
   if(input.action==='inspect'){const room=read(input.code);return {status:200,body:{botSize:room.botSize,botLevel:room.botLevel,coop:!!room.coop,teamBattle:!!room.teamBattle,race:!!room.race,royale:!!room.royale,gold:!!room.gold,attack:!!room.attack,ranked:!!room.ranked,mode:room.mode??'score',target:room.target,duration:room.duration??60}};}
   if(input.action==='create'){
    clean.run(now()-86400000);
    let code:string;do{code=randomUUID().replaceAll('-','').slice(0,8).toUpperCase()}while(db.prepare('SELECT 1 FROM rooms WHERE code=?').get(code));
    const seed=randomInt(0,0x100000000),target=[1000,3000,5000,10000].includes(input.target??0)?input.target!:1000,mode=input.coop===true?'endless':input.royale===true&&input.race===true?'score':input.mode==='time'?'time':'score',duration=[30,60,120].includes(input.duration??0)?input.duration!:60,sequence=input.coop===true?undefined:buildSequence(seed,mode==='time'||input.royale===true?10000:target),room:Room={gold:input.gold===true&&input.ranked!==true&&input.coop!==true&&input.teamBattle!==true&&input.race!==true,attack:input.attack===true&&input.ranked!==true&&input.coop!==true&&input.teamBattle!==true&&input.race!==true,round:1,coop:input.coop===true,nextPlayer:0,revision:0,teamBattle:input.coop!==true&&input.teamBattle===true,race:input.coop!==true&&input.teamBattle!==true&&input.race===true,ranked:input.coop!==true&&input.teamBattle!==true&&input.race!==true&&input.ranked===true,seed,target,mode,duration,sequence,players:[{id,team:input.teamBattle===true?0:undefined,name:playerName(input.name),game:fresh(seed,input.coop===true,sequence)}],start:null,end:null,winner:null,finished:false};
    if(input.royale===true&&room.race){room.royale=true;room.mode='score';room.target=10000}
    if(input.botSize!==undefined){
     if(!room.teamBattle||![2,3,4,5].includes(input.botSize)||!['easy','medium','hard'].includes(input.botLevel??''))
      throw new ApiError('Выбери от 2 до 5 игроков и сложность ботов');
     room.botSize=input.botSize;room.botLevel=input.botLevel;
     room.attack=input.attack===true;room.gold=input.gold===true;
    }
    room.players[0].activity=now();profile(id,input.name);db.prepare('INSERT INTO rooms (code,data,created) VALUES (?,?,?)').run(code,JSON.stringify(room),now());schedule(code,room);return {status:200,body:{code,...view(room,id,code)}};
   }
   const room=read(input.code),player=room.players.find(p=>p.id===id);
   const round=room.round??1;
   if(['move','resign','team','start','royale-bots','ready','rematch','pointer','signal','chat'].includes(input.action??'')&&(input.round!==undefined||round>1||input.action==='rematch'||input.action==='signal'||input.action==='chat')&&input.round!==round)throw new ApiError('Уже началась новая партия. Обновляем комнату.',409);
   if(input.action==='present'){
    if(!player||player.left||player.withdrawn)throw new ApiError('Вы уже покинули комнату',403);
    const due=deadline(room,player);
    if(input.round===round&&due!==null&&now()>=due-30000){
     player.activity=now();
     saveRoom(input.code!.toUpperCase(),room);
    }
    return {status:200,body:view(room,id,input.code!)};
   }
   if(input.action==='chat'){
    if(!player||player.left||player.withdrawn)throw new ApiError('Вы не участник комнаты',403);
    if(typeof input.text!=='string')throw new ApiError('Введите сообщение');
    const text=input.text.trim().replace(/[\x00-\x1f\x7f]/g,' ');
    if(!text||text.length>200)throw new ApiError('Сообщение должно содержать от 1 до 200 символов');
    const key=room.dailyDate?'DAILY:'+room.dailyDate:input.code!.toUpperCase(),last=chatLast.get(key+':'+id)??-Infinity;
    if(now()-last<700)throw new ApiError('Пиши чуть медленнее',429);
    const items=chats.get(key)??[];
    items.push({id:randomUUID(),round,actor:room.players.indexOf(player),sender:id,name:player.name,text,time:now()});
    chats.set(key,items.filter(m=>m.round===round).slice(-50));chatLast.set(key+':'+id,now());
    if(chats.size>500)chats.delete(chats.keys().next().value!);
    return {status:200,body:view(room,id,input.code!)};
   }
   if(input.action==='signal'){
    if(!player)throw new ApiError('Вы не участник',403);
    if(!room.coop||room.finished||room.start===null||now()<room.start||player.left||input.revision!==(room.revision??0))throw new ApiError('Поле уже изменилось или партия не идёт',409);
    if(!['nice','here','wait','placement'].includes(input.kind??''))throw new ApiError('Неизвестная подсказка');
    const code=input.code!.toUpperCase(),last=signalLast.get(code+':'+id)??-Infinity;
    const signal:Signal={kind:input.kind!,actor:room.players.indexOf(player),round,revision:room.revision??0,expires:now()+(input.kind==='placement'?3000:4000)};
    if(input.kind==='placement'){
     if(room.players[room.nextPlayer??0]?.id===id)throw new ApiError('Подсказывать место можно во время хода напарника',409);
     const {slot,x,y}=input;
     if(![slot,x,y].every(Number.isInteger)||slot!<0||slot!>2||x!<0||x!>7||y!<0||y!>7||player.game.pieces[slot!]==null||!fits(player.game.board,player.game.pieces[slot!]!,x!,y!))throw new ApiError('Фигура не помещается');
     Object.assign(signal,{shape:player.game.pieces[slot!],slot,x,y});
    }
    if(now()-last<1000)throw new ApiError('Подожди секунду перед следующей подсказкой',429);
    for(const [key,items] of signals){for(const [who,v] of items)if(v.expires<=now())items.delete(who);if(!items.size)signals.delete(key);}
    const items=signals.get(code)??new Map<string,Signal>();items.set(id+':'+(input.kind==='placement'?'placement':'reaction'),signal);signals.set(code,items);signalLast.set(code+':'+id,now());
    return {status:200,body:view(room,id,code)};
   }
   if(input.action==='rematch'){
    if(!player)throw new ApiError('Вы не участник',403);
    if(!room.finished||room.rematchClosed||room.players.length<2||player.left)throw new ApiError('Реванш недоступен: комната закрыта или партия не завершена',409);
    if(typeof input.ready!=='boolean')throw new ApiError('Укажи готовность к реваншу');
    player.rematchReady=input.ready;
    if(room.players.every(p=>p.cpu||p.rematchReady&&!p.left)){
     const previousSeed=room.seed;room.seed=randomInt(0,0x100000000);if(room.seed===previousSeed)room.seed=(previousSeed+1)>>>0;
     room.sequence=room.coop?undefined:buildSequence(room.seed,room.mode==='time'?10000:room.target);
     const game=fresh(room.seed,!!room.coop,room.sequence);
     delete room.cuts;room.round=round+1;room.start=now()+5000;room.end=null;room.finished=false;room.winner=null;
     room.nextPlayer=room.coop?round%room.players.length:0;room.revision=0;
     delete room.rematchClosed;delete room.endReason;delete room.endedBy;delete room.endedActors;delete room.winnerTeam;delete room.lastMove;
     delete room.accuracyBonus;delete room.unrewarded;delete room.rated;delete room.winCoins;delete room.ratingDeltas;delete room.ratingAfter;
     room.players.forEach(p=>{p.game=structuredClone(game);delete p.aim;delete p.art;delete p.nextMove;delete p.activity;delete p.idleExit;delete p.out;delete p.outReason;delete p.scoredAt;delete p.withdrawn;delete p.left;delete p.ready;delete p.rematchReady;});
     pointers.delete(input.code!.toUpperCase());signals.delete(input.code!.toUpperCase());
    }
    saveRoom(input.code!.toUpperCase(),room);return {status:200,body:view(room,id,input.code!)};
   }
   if(input.action==='pointer-read'||input.action==='pointer'){
    if(!player)throw new ApiError('Вы не участник',403);
    if(!room.coop)throw new ApiError('Указатель доступен в товариществе');
    const code=input.code!.toUpperCase();
    if(input.action==='pointer-read')return {status:200,body:{pointer:pointerView(code,room,id)}};
    if(typeof input.active!=='boolean'||!Number.isSafeInteger(input.pointerSeq)||input.pointerSeq!<0)throw new ApiError('Неверные данные указателя');
    const prior=pointers.get(code);
    if(prior?.owner===id&&input.pointerSeq!<=prior.seq)return {status:200,body:{ok:true}};
    if(input.active){
     if(room.finished||room.start===null||now()<room.start||room.players[room.nextPlayer??0]?.id!==id||input.revision!==(room.revision??0))throw new ApiError('Сейчас нельзя перемещать фигуру',409);
     if(!Number.isInteger(input.slot)||input.slot!<0||input.slot!>2||player.game.pieces[input.slot!]==null||!Number.isFinite(input.pointerX)||!Number.isFinite(input.pointerY)||Math.abs(input.pointerX!)>3||Math.abs(input.pointerY!)>3)throw new ApiError('Неверные координаты указателя');
     if((input.figureX!==undefined||input.figureY!==undefined)&&(!Number.isFinite(input.figureX)||!Number.isFinite(input.figureY)||Math.abs(input.figureX!)>4||Math.abs(input.figureY!)>4))throw new ApiError('Неверные координаты фигуры');
    }else if(prior?.owner!==id)return {status:200,body:{ok:true}};
    for(const [key,p] of pointers)if(now()-p.updated>10000)pointers.delete(key);
    pointers.set(code,{round,...(input.active&&input.figureX!==undefined?{shape:player.game.pieces[input.slot!]!,figureX:input.figureX,figureY:input.figureY}:{}),owner:id,revision:input.revision??-1,seq:input.pointerSeq!,active:input.active,x:input.pointerX??0,y:input.pointerY??0,slot:input.slot??0,updated:now()});
    return {status:200,body:{ok:true}};
   }
   if(input.action==='join'){
    if(room.finished&&!player)throw new ApiError('Матч уже завершён',409);
    if(!player){if(room.dailyDate)throw new ApiError('Это личная попытка',403);if(groupRoom(room)&&room.start!==null||room.coop&&(room.revision??0)>0)throw new ApiError('Матч уже начался',409);if(room.royale?openSeats(room)<=0:room.players.length>=(room.botSize??((room.race||room.teamBattle||room.coop)?10:2)))throw new ApiError('Комната заполнена',409);room.players.push({id,activity:now(),team:room.botSize?0:room.teamBattle?(room.players.filter(p=>p.team===0).length<=room.players.filter(p=>p.team===1).length?0:1):undefined,name:playerName(input.name),game:room.coop?structuredClone(room.players[0].game):fresh(room.seed,false,room.sequence)});if(!groupRoom(room)&&room.players.length===2&&room.start===null)room.start=now()+5000;}else if(player.idleExit){throw new ApiError("Вы вышли из матча из-за бездействия",403)}else if(player.left){delete player.left;delete player.rematchReady;delete player.ready;}profile(id,input.name);
   }else if(input.action==='royale-bots'){
    if(!room.royale||room.start!==null||room.finished)throw new ApiError('Состав можно менять только до старта битвы',409);
    if(!player||room.players[0]!==player)throw new ApiError('Только создатель меняет число ботов',403);
    const count=input.royaleBots;
    if(typeof count!=='number'||!Number.isInteger(count)||count<0||count>openSeats(room)+(room.royaleBots??0))throw new ApiError('В битве всего 25 мест. Проверь число ботов');
    room.royaleBots=count;
    player.ready=false;player.activity=now();
   }else if(input.action==='ready'){
    if(!player||player.left)throw new ApiError('Вы не участник',403);
    if(!groupRoom(room)||room.finished||room.start!==null)throw new ApiError('Подтверждение готовности сейчас недоступно',409);
    if(typeof input.ready!=='boolean')throw new ApiError('Укажи готовность');
    player.activity=now();player.ready=input.ready;if(input.appearance)player.appearance=appearance(input.appearance);
    if(groupCanStart(room))room.start=now()+5000;
   }else if(input.action==='team'){
    if(!player)throw new ApiError('Вы не участник',403);
    if(room.botSize||!room.teamBattle||room.finished||room.start!==null)throw new ApiError('Выбор команды доступен только до старта',409);
    if(input.team!==0&&input.team!==1)throw new ApiError('Выбери команду');
    if(player.team!==input.team&&room.players.filter(p=>p.team===input.team).length>=5)throw new ApiError('В команде уже 5 игроков',409);
    if(player.team!==input.team){player.activity=now();player.team=input.team;player.ready=false;}
   }else if(input.action==='start'){
    if((!room.race&&!room.teamBattle)||room.players[0]?.id!==id)throw new ApiError('Подтвердить готовность может только участник',403);
    if(room.finished||room.start!==null||!groupCanStart(room))throw new ApiError('Начало возможно, когда все участники готовы',409);room.start=now()+5000;
   }else if(input.action==='resign'){
    if(!player)throw new ApiError('Вы не участник',403);if(player.idleExit)return {status:200,body:view(room,id,input.code!)};player.left=true;player.rematchReady=false;if(room.finished)room.rematchClosed=true;if(!room.finished){const leftName=player.name;room.endedActors=[publicId(player.id)];if(room.coop){if(room.start===null){room.players=room.players.filter(p=>p.id!==id);room.nextPlayer=0;if(!room.players.length){finish(room,'cancelled');room.endedBy=leftName;}}else{room.endedBy=leftName;room.revision=(room.revision??0)+1;if(room.players.filter(p=>!p.left).length<2){room.endReason='player_left';room.finished=true;room.end=now();room.winner=null;}else if(room.players[room.nextPlayer??0]?.id===id){room.nextPlayer=nextActive(room,room.nextPlayer??0);}}}else if(room.race||room.teamBattle){if(room.start===null){room.players=room.players.filter(p=>p.id!==id);if(!room.players.length){finish(room,'cancelled');room.endedBy=leftName;}}else{player.withdrawn=true;player.game.over=true;if(room.royale)advanceRoyale(room);else if(room.players.every(p=>p.game.over)){finish(room,'player_left');room.endedBy=leftName;}}}else{room.endReason=room.start===null?'cancelled':'player_left';room.endedBy=leftName;room.finished=true;room.end=now();room.winner=room.players.find(p=>p.id!==id)?.id??null;}}
   }else if(input.action==='move'){
    if(!player)throw new ApiError('Вы не участник',403);
    if(room.dailyDate&&room.dailyDate!==today())throw new ApiError('Испытание завершилось',409);
    if(player.withdrawn||player.game.over||room.finished||room.start===null||now()<room.start)throw new ApiError('Матч ещё не начался или уже завершён',409);
    const due=deadline(room,player);
    if(due!==null&&now()>=due-30000)throw new ApiError('Подтвердите присутствие',409);
    if(room.coop&&(room.players[room.nextPlayer??0]?.id!==id||input.revision!==(room.revision??0)))throw new ApiError('Сейчас ход напарника или поле уже обновилось',409);
    const {slot,x,y,score}=input;
    if(![slot,x,y,score].every(Number.isInteger)||slot!<0||slot!>2||x!<0||x!>7||y!<0||y!>7||score!==player.game.score)throw new ApiError('Обновляем состояние игры',409);
    const placement=resolvePlacement(player.game,room.seed,slot!,x!,y!,room.sequence,false,goldAt(room,now(),player.game.goldClaim));
    if(room.ranked){
     const run=player.aim??={sum:0,moves:0,prior:accuracyStats(id).averageAccuracy};
     run.sum+=room.mode!=='time'&&placement.game.score>=room.target?100:moveAccuracy(player.game,{slot:slot!,x:x!,y:y!});
     run.moves++;
    }
    if(input.appearance)player.appearance=appearance(input.appearance);
    if(!room.coop&&!room.dailyDate)player.art=moveArt(placement);
    player.game=recorded(placement,room.coop?player.name:undefined,input.path,now(),room.coop?publicId(player.id).slice(0,16):undefined);
    attackOpponent(room,player,placement);
    player.activity=now();
    if(room.coop){
     room.revision=(room.revision??0)+1;room.lastMove={revision:room.revision,actor:room.nextPlayer??0,slot:slot!,x:x!,y:y!};
     room.nextPlayer=nextActive(room,room.nextPlayer??0);room.players.forEach(p=>{p.game=player.game;});
     if(player.game.over){room.endReason='no_moves';room.finished=true;room.winner=null;}
    }else if(room.royale){player.scoredAt=now();advanceRoyale(room)}else if(room.mode!=='time'&&(room.teamBattle?teamScores(room)[player.team!]:player.game.score)>=room.target){if(room.teamBattle)finish(room,'target');else{room.endReason='target';room.winner=id;room.finished=true;}}
    else if(!room.race&&!room.teamBattle&&room.players.length===2&&room.players.some(p=>p.game.over)&&room.players[0].game.score!==room.players[1].game.score){const leader=room.players[0].game.score>room.players[1].game.score?room.players[0]:room.players[1];if(!leader.game.over)finish(room,'no_moves');else if(room.players.every(p=>p.game.over))finish(room);}
    else if(room.players.every(p=>p.game.over))finish(room);
    if(room.finished)room.end=now();
   }else throw new ApiError('Неизвестное действие');
   // Synchronous read/validate/write on one Node process makes each move atomic.
   saveRoom(input.code!.toUpperCase(),room);return {status:200,body:view(room,id,input.code!)};
  }catch(e){if(e instanceof ApiError)return {status:e.status,body:{error:e.message}};if(e instanceof Error&&e.message==='Фигура не помещается')return {status:400,body:{error:e.message}};console.error(e);return {status:500,body:{error:'Ошибка сервера. Попробуйте ещё раз.'}};}
 }
}
