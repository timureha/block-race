import {test} from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {createRoomService} from '../server/rooms.ts';
import {createWallet} from '../server/wallet.ts';
import {secondChance} from '../src/secondChance.ts';
import {fresh,fits,resolvePlacement} from '../src/game.ts';
import {saveEndless,readEndless} from '../src/endlessSave.ts';
const a='coins-player-a-123456789012',b='coins-player-b-123456789012';
const buy={action:'revive',mode:'endless',run:'123-1700000000000'};
const balance=async(who,w)=> (await w.api(who,{action:'balance'})).body.balance;

test('one credit per winning match, badge and daily entry, even on retries',async t=>{
 const db=new DatabaseSync(':memory:');t.after(()=>db.close());
 let now=Date.parse('2026-12-11T12:00:00Z');
 const rooms=createRoomService(db,()=>now),w=createWallet(db);
 const post=(id,input)=>rooms('POST',id,input);
 const code=post(a,{action:'create',ranked:true}).body.code;
 post(b,{action:'join',code});now+=6000;
 post(b,{action:'resign',code});post(b,{action:'resign',code});
 assert.equal(await balance(a,w),15);assert.equal(await balance(b,w),0);
 for(let i=0;i<2;i++){
  post(a,{action:'sync-progress',badges:3,endlessBest:10});
  post(a,{action:'daily-start'});
 }
 assert.equal(await balance(a,w),105);
 createRoomService(db,()=>now);
 assert.equal(await balance(a,w),105);
});
test('second chance cannot be purchased in competitive modes, overdrawn or charged twice',async t=>{
 const db=new DatabaseSync(':memory:');t.after(()=>db.close());
 const rooms=createRoomService(db),w=createWallet(db);
 assert.equal((await w.api(a,buy)).status,409);
 rooms('POST',a,{action:'sync-progress',badges:1,endlessBest:0});
 for(const mode of ['time','score','ranked','coop','daily','bot','race','team','duel']){
  assert.equal((await w.api(a,{...buy,mode})).status,400);
 }
 assert.equal(await balance(a,w),30);
 const both=await Promise.all([w.api(a,buy),w.api(a,buy)]);
 assert.ok(both.every(x=>x.body.balance===0&&x.body.ok));
 assert.equal((await w.api(a,{...buy,run:'42-1700000000000'})).status,409);
 assert.equal(await balance(a,w),0);
 assert.equal((await w.api(b,buy)).status,409);
 assert.equal((await w.api(a,{action:'win',amount:999})).status,400);
 for(let i=0;i<2;i++)await w.api(a,{action:'bot-win',level:'medium',amount:999});
 assert.equal(await balance(a,w),10);
});
test('revival clears only the middle, preserves score and survives a save and next placement',()=>{
 const game={...fresh(42,true),score:1234,streak:3,over:true,board:Array(64).fill(1)};
 assert.equal(secondChance({...game,over:false},42),null);
 assert.equal(secondChance({...game,adaptive:false},42),null);
 const next=secondChance(game,42);
 assert.equal(next.score,1234);assert.equal(next.over,false);assert.equal(next.streak,0);
 assert.equal(game.board.filter(Boolean).length,64);
 assert.equal(next.board.filter(Boolean).length,48);
 assert.equal(next.pieces.length,3);
 let value;
 const store={setItem:(_,s)=>value=s,getItem:()=>value,removeItem:()=>value=null};
 saveEndless({seed:42,started:1234,game,pending:true},store);
 assert.equal(readEndless(store).pending,true);
 saveEndless({seed:42,started:1234,game:next},store);
 const restored=readEndless(store).game;
 const i=next.board.findIndex((_,i)=>fits(next.board,next.pieces[0],i%8,i>>3));
 assert.ok(i>=0);
 const moved=resolvePlacement(restored,42,0,i%8,i>>3).game;
 assert.equal(moved.revived,true);assert.equal(secondChance({...moved,over:true},42),null);
});
test('failed remote sync keeps queued events and never spends the local balance',async t=>{
 const db=new DatabaseSync(':memory:');t.after(()=>db.close());
 const rooms=createRoomService(db);
 rooms('POST',a,{action:'sync-progress',badges:3,endlessBest:0});
 const calls=[];
 const w=createWallet(db,async(...args)=>{
  calls.push(args);
  if(calls.length===1)throw Error('offline');
  return [10,1];
 });
 assert.equal((await w.api(a,buy)).status,503);
 assert.equal((await w.api(a,buy)).body.balance,10);
 assert.deepEqual(calls[0],calls[1]);assert.ok(!calls[0].includes(a));
 assert.equal(db.prepare('SELECT count(*) AS n FROM coin_events WHERE synced=0').get().n,0);
});
test('shop prices are authoritative, purchases permanent and scoped to their owner',async t=>{
 const db=new DatabaseSync(':memory:');t.after(()=>db.close());
 const rooms=createRoomService(db),w=createWallet(db);
 // Seed previously verified milestones for the shop fixture.
 rooms('POST',a,{action:'profile'});
 db.prepare('UPDATE public_profiles SET badges=1023 WHERE id=?').run(a);
 for(let i=0;i<10;i++)db.prepare('INSERT INTO coin_events(owner,event,amount) VALUES(?,?,20)').run(a,'badge:'+i);
 const buy=item=>w.api(a,{action:'buy',item,price:0,amount:999});
 assert.equal((await buy('cheat')).status,400);
 assert.equal((await w.api(a,{action:'frame',item:'royal'})).status,409);
 assert.equal((await buy('jelly')).body.balance,190);
 assert.equal((await buy('jelly')).body.balance,190);
 assert.equal((await buy('lagoon')).body.balance,140);
 assert.equal((await buy('royal')).body.balance,40);
 assert.equal((await buy('ice')).status,409);
 const restored=createWallet(db);
 const data=(await restored.api(a,{action:'balance'})).body;
 assert.deepEqual(data.owned,['jelly','lagoon','royal','nova','circuit','summit','tide','runes','voltage','treasure']);
 assert.equal(data.frame,'royal');
 const key=rooms('POST',a,{action:'profile',details:true}).body.publicId;
 assert.equal(await restored.frame(key),'royal');
 assert.equal((await restored.api(a,{action:'frame',item:'none'})).body.frame,'none');
 assert.equal((await restored.api(a,{action:'frame',item:'royal'})).body.balance,40);
 assert.equal((await restored.api(a,{action:'frame',item:'jelly'})).status,400);
 assert.deepEqual((await restored.api(b,{action:'balance'})).body.owned,[]);
 assert.equal((await restored.api(b,{action:'frame',item:'royal'})).status,409);
});
test('remote shop submits fixed prices and returns only owned cosmetics',async t=>{
 const db=new DatabaseSync(':memory:');t.after(()=>db.close());
 createRoomService(db);
 const wallet=createWallet(db,async(...args)=>{
  assert.deepEqual(args.slice(4,7),['shop:ice','45','ice']);
  return [20,1,'ice',',ice,jelly'];
 });
 const result=await wallet.api(a,{action:'buy',item:'ice',price:1});
 const {tasks,...purchase}=result.body;assert.deepEqual(tasks.counts,[0,0,0]);
 assert.deepEqual(purchase.paid.daily,[0,0,0,0]);
 delete purchase.paid;
 assert.deepEqual(purchase,{pass:{points:0,level:0,claimed:0},balance:20,ok:true,frame:'ice',owned:['ice','jelly']});
});
import {dailyGoals,advance,combine,utcDay,earned,tracker,weeklyGoals,weekStart,ahead} from '../src/quests.ts';
test('tasks rotate at UTC midnight and count actual player placements, not other days',()=>{
 const day='2026-03-04',next=utcDay(Date.parse(day+'T23:59:59Z')+1000);
 assert.equal(next,'2026-03-05');
 assert.notDeepEqual(dailyGoals(day).map(g=>g.label),dailyGoals(next).map(g=>g.label));
 for(const date of [day,next,'2026-03-06','2026-03-07']){
  let p=combine(date);
  const goals=dailyGoals(date);
  for(let i=0;i<20;i++)p=advance(p,{cells:4,lines:0,points:4});
  assert.equal(p.counts[0],goals[0].goal);
  assert.equal(p.counts[1],0);
  assert.deepEqual(earned(p),[10,0,0,0]);
  for(let i=0;i<6;i++)p=advance(p,{cells:4,lines:2,points:200});
  assert.deepEqual(earned(p),[10,15,20,10]);
  assert.deepEqual(combine('2026-03-08',p).counts,[0,0,0]);
 }
});
test('daily coins, including the bonus, are paid once and stale saves cannot roll progress back',async t=>{
 const db=new DatabaseSync(':memory:');t.after(()=>db.close());
 createRoomService(db);
 const w=createWallet(db),day=utcDay(),goals=dailyGoals(day).map(g=>g.goal);
 const upload=counts=>w.api(a,{action:'quests',day,counts,amount:9000});
 const take=index=>w.api(a,{action:'claim-quests',day,index,weekly:false});
 const save=async counts=>{const res=await upload(counts);return res.status===200?take('all'):res};
 assert.equal((await upload([goals[0],0,0])).body.balance,0);
 assert.equal((await take(1)).body.balance,0);
 assert.equal((await take(0)).body.balance,10);
 assert.equal((await take(0)).body.balance,10);
 assert.equal((await save([goals[0],0,0])).body.balance,10);
 assert.equal((await save([0,goals[1],0])).body.balance,25);
 assert.equal((await save(goals)).body.balance,55);
 assert.equal((await save(goals)).body.balance,55);
 const state=await createWallet(db).api(a,{action:'balance'});
 assert.deepEqual(state.body.tasks,tracker(day,{day,counts:goals}));
 assert.equal(await balance(b,w),0);
 for(const counts of [[-1,0,0],[1,2],['4',2,1],[goals[0]+1,0,0]])assert.equal((await save(counts)).status,400);
 assert.equal((await w.api(a,{action:'quests',day:'2000-01-01',counts:goals})).status,400);
});
test('remote progress is restored after losing the local store',async t=>{
 const db=new DatabaseSync(':memory:');t.after(()=>db.close());createRoomService(db);
 const day=utcDay(),tasks=tracker(day,{day,counts:[1,1,0]});
 const w=createWallet(db,async()=>[10,1,'none','',JSON.stringify(tasks)]);
 assert.deepEqual((await w.api(a,{action:'balance'})).body.tasks,tasks);
 assert.deepEqual((await createWallet(db).api(a,{action:'balance'})).body.tasks,tasks);
});
test('daily and weekly progress advance together, reset only at the respective UTC boundaries',()=>{
 const day='2026-12-31',monday='2026-12-28';
 assert.equal(weekStart(day),monday);
 assert.equal(weekStart('2027-01-03'),monday);
 assert.equal(weekStart('2027-01-04'),'2027-01-04');
 const start=tracker(day);
 const move={cells:4,lines:2,points:210};
 const after={...advance(start,move),week:advance(start.week,move,true)};
 assert.ok(ahead(after,start));
 assert.ok(after.counts[0]>0&&after.week.counts[0]>0);
 const friday=tracker('2027-01-01',after);
 assert.deepEqual(friday.counts,[0,0,0]);assert.deepEqual(friday.week,after.week);
 assert.deepEqual(tracker('2027-01-04',friday).week.counts,[0,0,0]);
 let week=friday.week;
 for(let i=0;i<200;i++)week=advance(week,move,true);
 assert.deepEqual(earned(week,true),[40,60,90,40]);
});
test('weekly rewards persist across sync retries and old clients and reject invalid periods',async t=>{
 const db=new DatabaseSync(':memory:');t.after(()=>db.close());
 createRoomService(db);const w=createWallet(db),day=utcDay(),monday=weekStart(day);
 const counts=dailyGoals(day).map(g=>g.goal),goals=weeklyGoals(monday).map(g=>g.goal);
 const post=async week=>{
  const res=await w.api(a,{action:'quests',day,counts,week});
  if(res.status!==200)return res;
  await w.api(a,{action:'claim-quests',day,weekly:false,index:'all'});
  return w.api(a,{action:'claim-quests',day:monday,weekly:true,index:'all'});
 };
 assert.equal((await post({day:'1900-01-01',counts:goals})).status,400);
 assert.equal((await post({day:monday,counts:[goals[0]+1,0,0]})).status,400);
 assert.equal((await post({day:monday,counts:[goals[0],0,0]})).body.balance,95);
 assert.equal((await post({day:monday,counts:goals})).body.balance,285);
 assert.equal((await post({day:monday,counts:goals})).body.balance,285);
 assert.deepEqual((await post(undefined)).body.tasks.week.counts,goals);
 assert.equal(await balance(a,createWallet(db)),285);
 assert.equal(await balance(b,w),0);
});

test('exclusive items follow existing achievements and cannot be purchased',async t=>{
 const db=new DatabaseSync(':memory:');t.after(()=>db.close());
 const rooms=createRoomService(db);
 rooms('POST',a,{action:'sync-progress',badges:17,endlessBest:5000});
 const wallet=createWallet(db);
 const read=async()=> (await wallet.api(a,{action:'balance'})).body;
 const before=await read();
 assert.deepEqual(before.owned,['nova','summit']);
 for(const item of ['nova','circuit','summit','tide','runes','voltage','treasure']){
  assert.equal((await wallet.api(a,{action:'buy',item})).status,400);
 }
 assert.equal((await wallet.api(a,{action:'frame',item:'tide'})).status,409);
 assert.equal((await wallet.api(a,{action:'frame',item:'summit'})).status,200);
 assert.equal((await read()).frame,'summit');
 assert.equal((await read()).balance,before.balance);
});

test('effect purchases are permanent, and badges grant the matching effects',async t=>{
 const db=new DatabaseSync(':memory:');t.after(()=>db.close());
 const rooms=createRoomService(db),wallet=createWallet(db);
 rooms('POST',a,{action:'sync-progress',badges:42,endlessBest:1000});
 const before=(await wallet.api(a,{action:'balance'})).body;
 assert.deepEqual(before.owned,['runes','voltage','treasure']);
 for(let i=0;i<2;i++){
  const result=await wallet.api(a,{action:'buy',item:'orbit',price:0});
  assert.equal(result.body.balance,before.balance-35);
  assert.ok(result.body.owned.includes('orbit'));
 }
 assert.equal((await wallet.api(a,{action:'buy',item:'fireworks'})).status,409);
});

test('level milestones pay retroactively once, cannot be bought and persist after reopening',async t=>{
 const db=new DatabaseSync(':memory:');t.after(()=>db.close());
 const rooms=createRoomService(db),wallet=createWallet(db);
 const call=(action,item)=>wallet.api(a,{action,item});
 rooms('POST',a,{action:'sync-progress',badges:0,endlessBest:11000});
 assert.equal((await call('buy','level-5')).status,400);
 assert.equal((await call('frame','level-10')).status,409);
 const state=(await call('frame','level-5')).body;
 assert.equal(state.balance,40);
 assert.deepEqual(state.owned,['level-5']);
 assert.equal(state.frame,'level-5');
 const restored=createWallet(db);
 assert.equal(await balance(a,restored),40);
 assert.equal((await restored.api(b,{action:'frame',item:'level-5'})).status,409);
 assert.equal((await call('balance')).body.frame,'level-5');
});

test('referrals pay both accounts once, survive reopening and reject self and circular invitations',async t=>{
 const db=new DatabaseSync(':memory:');t.after(()=>db.close());createRoomService(db);
 let w=createWallet(db);
 const c='coins-player-c-123456789012',d='coins-player-d-123456789012';
 const info=async id=>(await w.api(id,{action:'referrals'})).body;
 const redeem=(id,code)=>w.api(id,{action:'redeem-referral',code,amount:999});
 const key=(await info(a)).code;
 assert.match(key,/^[0-9A-F]{12}$/);
 assert.equal((await redeem(a,key)).status,400);
 assert.equal((await redeem(b,'bad')).status,400);
 const results=await Promise.all([redeem(b,key.toLowerCase()),redeem(b,key)]);
 assert.deepEqual(results.map(r=>r.status),[200,400]);
 assert.equal(await balance(a,w),40);assert.equal(await balance(b,w),40);
 w=createWallet(db);
 assert.deepEqual(await info(a),{code:key,count:1,used:false});
 assert.equal((await redeem(b,(await info(c)).code)).status,400);
 assert.equal((await redeem(a,(await info(b)).code)).status,400);
 assert.equal((await redeem(c,(await info(b)).code)).status,200);
 assert.equal((await redeem(a,(await info(c)).code)).status,400);
 assert.equal((await redeem(d,key)).status,200);
 assert.equal((await info(a)).count,2);
 assert.equal(await balance(a,w),80);assert.equal(await balance(b,w),80);
 assert.equal(await balance(c,w),40);assert.equal(await balance(d,w),40);
});

test('seven UTC login days pay once each, wrap, and reset after a missed day',async t=>{
 const db=new DatabaseSync(':memory:');t.after(()=>db.close());createRoomService(db);
 let now=Date.UTC(2026,11,28);
 let wallet=createWallet(db,undefined,()=>now);
 const call=async action=>(await wallet.api(a,{action})).body;
 let sum=0;
 for(let i=0;i<16;i++){
  const day=i%7+1;
  assert.deepEqual((await call('calendar')).day,day);
  sum+=[10,10,15,15,20,30,50][day-1];
  for(let j=0;j<2;j++){
   const result=await call('claim-login');
   assert.equal(result.login.day,day);assert.equal(result.balance,sum);
   assert.equal((await call('calendar')).claimed,true);
  }
  now+=86400000;
  wallet=createWallet(db,undefined,()=>now);
 }
 now+=86400000;
 assert.equal((await call('calendar')).day,1);
 assert.equal((await call('claim-login')).balance,sum+10);
});
test('server filters forged ranked badges and excessive cumulative daily record growth',async t=>{
 const db=new DatabaseSync(':memory:');t.after(()=>db.close());let now=10000;const api=createRoomService(db,()=>now);
 const sync=endlessBest=>api('POST',a,{action:'sync-progress',endlessBest,badges:472});
 assert.equal(sync(0).status,200);
 assert.equal(await balance(a,createWallet(db)),0);
 assert.equal(sync(60000).status,200);
 assert.equal(sync(110000).body.partial,true);
 assert.equal(sync(Number.MAX_SAFE_INTEGER).body.partial,true);
 assert.equal(api('POST',a,{action:'profile',details:true}).body.xp,5100);
 now+=86400000;
 assert.equal(sync(110000).body.partial,undefined);
 assert.equal(api('POST',a,{action:'profile',details:true}).body.xp,5600);
});
test('fast surrender farming through a second opponent preserves history without increasing rank or XP',async t=>{
 const db=new DatabaseSync(':memory:');t.after(()=>db.close());let now=100000;
 const api=createRoomService(db,()=>now),wallet=createWallet(db);
 for(let i=0;i<2;i++){
  const rival=b+i;
  const code=api('POST',a,{action:'create',ranked:true}).body.code;
  api('POST',rival,{action:'join',code});now+=6000;
  const room=JSON.parse(db.prepare('SELECT data FROM rooms WHERE code=?').get(code).data);
  room.players[0].game.score=5;
  db.prepare('UPDATE rooms SET data=? WHERE code=?').run(JSON.stringify(room),code);
  api('POST',rival,{action:'resign',code});
  assert.equal(!!api('GET',a,{code}).body.unrewarded,i===1);
 }
 const profile=api('POST',a,{action:'profile',details:true}).body;
 assert.equal(profile.rating,1015);assert.equal(profile.rankedWins,1);
 assert.equal(profile.xp,25);assert.equal(await balance(a,wallet),15);
 assert.equal(api('POST',a,{action:'history'}).body.totals.matches,2);
});
test('changing accounts does not bypass daily referral allowance on one network',async t=>{
 const db=new DatabaseSync(':memory:');t.after(()=>db.close());createRoomService(db);
 const wallet=createWallet(db);
 const code=(await wallet.api(a,{action:'referrals'})).body.code;
 for(let i=0;i<4;i++){
  const res=await wallet.api(b+i,{action:'redeem-referral',code},'network-test');
  assert.equal(res.status,i<3?200:400);
 }
 assert.equal(await balance(a,wallet),120);
});

import {moveAccuracy,prizes} from '../server/accuracy.ts';
test('accuracy values equivalent moves equally and distinguishes a missed full clear',()=>{
 const g={...fresh(1),pieces:[0,null,null]};
 const run=x=>moveAccuracy(g,{slot:0,x,y:0});
 assert.equal(run(0),run(7));
 g.board.fill(1,0,7);
 assert.equal(run(7),100);
 assert.ok(moveAccuracy(g,{slot:0,x:1,y:3})<20);
});
test('ranked adjustment uses historical means, strict threshold and Elo ceiling',()=>{
 const p={sum:100,moves:4,prior:65};
 const unknown={sum:80,moves:4,prior:null};
 assert.deepEqual(prizes(0,p,{...p,prior:80}),{adjustment:20,elo:30,coins:30});
 assert.equal(prizes(15,p,{...p,prior:80}).elo,50);
 assert.equal(prizes(0,p,p).adjustment,0);
 assert.equal(prizes(0,p,unknown).adjustment,0);
 assert.equal(prizes(0,unknown,p).adjustment,0);
 assert.equal(prizes(0,p,{...unknown,sum:79}).adjustment,-40);
 assert.deepEqual(prizes(0,p,{...unknown,moves:2}),{adjustment:-40,elo:15,coins:15});
});
test('ranked analysis stays private until finish, snapshots averages, pays once and resets on rematch',async t=>{
 const db=new DatabaseSync(':memory:');t.after(()=>db.close());
 let now=10000,api=createRoomService(db,()=>now);
 const add=db.prepare('INSERT INTO ranked_accuracy VALUES(?,?,1,?,?)');
 add.run(a,'past1',40,25);add.run(a,'past2',60,5);add.run(b,'past1',70,12);
 const code=api('POST',a,{action:'create',ranked:true}).body.code;
 const post=(id,action,payload={})=>api('POST',id,{code,action,...payload});
 post(b,'join');now+=5100;
 add.run(b,'concurrent',10,9);
 const room=JSON.parse(db.prepare('SELECT data FROM rooms WHERE code=?').get(code).data);
 for(const p of room.players)p.game.pieces=[0,0,0];
 db.prepare('UPDATE rooms SET data=? WHERE code=?').run(JSON.stringify(room),code);
 for(const id of [a,b]){
  for(let i=0;i<3;i++){
   const move=post(id,'move',{slot:i,x:i,y:0,score:i,accuracy:0});
   assert.equal(move.status,200);
   for(const p of move.body.players){assert.equal(p.aim,undefined);assert.equal(p.accuracy,undefined)}
  }
 }
 const last=JSON.parse(db.prepare('SELECT data FROM rooms WHERE code=?').get(code).data);
 last.players[0].game.pieces=[0,0,0];last.players[0].game.score=999;
 db.prepare('UPDATE rooms SET data=? WHERE code=?').run(JSON.stringify(last),code);
 const res=post(a,'move',{slot:0,x:3,y:0,score:999}).body;
 assert.deepEqual(res.players.map(p=>p.accuracyBefore),[50,70]);
 assert.equal(res.accuracyBonus,20);assert.equal(res.winCoins,30);
 assert.deepEqual(res.ratingDeltas,[30,-25]);
 assert.deepEqual(res.players.map(p=>p.accuracyMoves),[4,3]);
 assert.ok(res.players[0].accuracy>0);
 const acc=res.players[0].accuracy;
 api=createRoomService(db,()=>now);
 assert.equal(api('GET',a,{code}).body.players[0].accuracy,acc);
 assert.equal(post(a,'history').body.history[0].accuracy,acc);
 const profile=post(a,'profile',{details:true}).body;
 assert.equal(profile.accuracyMatches,3);
 assert.equal(profile.averageAccuracy,Math.round((100+acc)*10/3)/10);
 assert.equal(await balance(a,createWallet(db)),30);
 post(a,'rematch',{round:1,ready:true});
 const next=post(b,'rematch',{round:1,ready:true}).body;
 assert.equal(next.round,2);assert.equal(next.accuracyBonus,undefined);
 assert.equal(next.players[0].accuracy,undefined);
 now+=5100;
 const finish=post(b,'resign',{round:2}).body;
 assert.equal(finish.players[0].accuracyMoves,0);
 assert.equal(finish.players[0].accuracyBefore,profile.averageAccuracy);
});

import {chooseBotMove} from '../src/bot.ts';
import {buildSequence} from '../src/game.ts';
test('calibration: strong play on a fixed ranked tray sequence scores at least 90%',()=>{
 const seed=22,sequence=buildSequence(seed,1000);
 let game=fresh(seed,false,sequence),sum=0;
 for(let i=0;i<35;i++){
  const move=chooseBotMove(game,seed,sequence,'hard');
  assert.ok(move);
  const value=moveAccuracy(game,move);
  assert.ok(value>=0&&value<=100);
  sum+=value;
  game=resolvePlacement(game,seed,move.slot,move.x,move.y,sequence).game;
 }
 assert.ok(sum/35>=90);
});

test('previous login awards stay unchanged and legacy week ends at 35',async t=>{
 const db=new DatabaseSync(':memory:');t.after(()=>db.close());createRoomService(db);
 const seed=db.prepare('INSERT INTO coin_events(owner,event,amount) VALUES(?,?,?)');
 seed.run(a,'login:2026-03-01',35);
 seed.run(b,'login:2026-03-01',5);
 const wallet=createWallet(db,undefined,()=>Date.UTC(2026,2,2));
 const claim=async id=>(await wallet.api(id,{action:'claim-login'})).body;
 assert.deepEqual((await claim(a)).login.paid,[10]);
 assert.equal((await claim(a)).balance,45);
 assert.deepEqual((await claim(b)).login.paid,[5,10]);
 assert.equal((await claim(b)).balance,15);
});

test('free pass counts activity, ignores purchases and bonuses and pays each tier once',async t=>{
 const db=new DatabaseSync(':memory:');t.after(()=>db.close());createRoomService(db);
 const w=createWallet(db),claim={action:'claim-pass',level:30,points:9999};
 const add=db.prepare('INSERT INTO coin_events(owner,event,amount) VALUES(?,?,1)');
 for(const event of ['quest:d:0','quest:d:3','weekly:w:3','login:d','level:2','shop:jelly','bot:d:easy'])add.run(a,event);
 const locked=(await w.api(a,claim)).body;
 assert.deepEqual(locked.pass,{level:0,points:2,claimed:0});
 for(const event of ['daily:d','win:1:1','badge:2','weekly:w:1'])add.run(a,event);
 const before=await balance(a,w);
 const results=await Promise.all([w.api(a,claim),w.api(a,claim)]);
 for(const {body} of results){
  assert.equal(body.balance,before+30);
  assert.deepEqual(body.pass,{level:2,points:8,claimed:2});
 }
 assert.equal((await w.api(b,claim)).body.balance,0);
 for(let i=0;i<150;i++)add.run(a,'win:other:'+i);
 const all=(await w.api(a,claim)).body;
 assert.deepEqual(all.pass,{level:50,points:150,claimed:50});
 assert.equal(all.balance,before+150+2500);
 assert.ok(all.owned.includes('lagoon')&&all.owned.includes('pulsar'));
 assert.equal((await w.api(a,{action:'buy',item:'pulsar'})).status,400);
 assert.equal((await w.api(a,{action:'buy',item:'lagoon'})).body.balance,all.balance);
 assert.equal((await createWallet(db).api(a,claim)).body.balance,all.balance);
 const api=createRoomService(db);
 const show=id=>api('POST',id,{action:'showcase',showcase:{title:10,pins:[]}});
 assert.equal(show(a).status,200);
 assert.equal(show(b).status,400);
 add.run(b,'shop:lagoon');
 for(let i=0;i<105;i++)add.run(b,'win:gift:'+i);
 const gift=await w.api(b,claim);
 assert.equal(gift.body.balance,106+1185+4*45+75+50);
 assert.equal((await w.api(b,claim)).body.balance,gift.body.balance);
 assert.ok(!gift.body.owned.includes('pulsar'));
});

test('hint purchases cost 20, retry safely, respect balance and cap at two per run',async t=>{
 const db=new DatabaseSync(':memory:');t.after(()=>db.close());createRoomService(db);
 const w=createWallet(db);
 const pay=(index,run='solo-34')=>w.api(a,{action:'hint',index,run,price:0});
 assert.equal((await pay(0)).status,409);
 db.prepare("INSERT INTO coin_events(owner,event,amount) VALUES(?,'test',80)").run(a);
 assert.equal((await pay(0)).body.balance,60);assert.equal((await pay(0)).body.balance,60);
 assert.equal((await pay(4)).body.balance,40);
 assert.equal((await pay(5)).status,409);
 assert.equal((await pay(0,'review-2')).body.balance,20);
 assert.equal((await pay(1,'review-2')).body.balance,0);
 assert.equal((await pay(-1)).status,400);
});
