import {test} from 'node:test';import assert from 'node:assert/strict';
import {chooseBotMove,botOutcome,BOT_LEVELS} from '../src/bot.ts';
import {fresh,buildSequence,move,fits} from '../src/game.ts';
const sequence=buildSequence(719,1000);
test('each difficulty makes legal moves using the shared sequence and real scoring',()=>{for(const level of ['easy','medium','hard']){let g=fresh(719,false,sequence);for(let n=0;n<12&&!g.over;n++){const before=structuredClone(g),action=chooseBotMove(g,719,sequence,level,()=>.2);assert.deepEqual(g,before);assert.ok(action);assert.ok(fits(g.board,g.pieces[action.slot],action.x,action.y));g=move(g,719,action.slot,action.x,action.y,sequence);assert.ok(g.score>before.score);if(g.turn>before.turn)assert.deepEqual(g.pieces,sequence[g.turn]);}}});
test('bot returns no action on blocked board',()=>{const g=fresh(1);g.board.fill(1);for(const level of ['easy','medium','hard'])assert.equal(chooseBotMove(g,1,sequence,level),null)});
test('medium and hard prefer available line clear',()=>{const g=fresh(1);g.board.fill(0);for(let i=0;i<7;i++)g.board[i]=1;g.pieces=[0,null,null];for(const level of ['medium','hard']){const action=chooseBotMove(g,1,sequence,level);assert.deepEqual(action,{slot:0,x:7,y:0});assert.equal(move(g,1,0,7,0,sequence).score,651)}});
test('outcome handles target, blocked boards, draw and continued opponent play',()=>{const a=fresh(1),b=fresh(1);assert.deepEqual(botOutcome({...a,score:1000},b,1000),{finished:true,winner:'you'});assert.deepEqual(botOutcome(a,{...b,score:1000},1000),{finished:true,winner:'opponent'});assert.equal(botOutcome({...a,over:true},b,1000).finished,false);assert.deepEqual(botOutcome({...a,over:true},{...b,over:true},1000),{finished:true,winner:null});assert.equal(botOutcome({...a,over:true,score:10},{...b,over:true},1000).winner,'you');assert.ok(BOT_LEVELS.easy.delay>BOT_LEVELS.medium.delay&&BOT_LEVELS.medium.delay>BOT_LEVELS.hard.delay)});

test('timed bot match ignores score target and compares scores only at expiry',()=>{const a={...fresh(1),score:2000},b={...fresh(1),score:3000};assert.deepEqual(botOutcome(a,b,1000,true),{finished:false,winner:null});assert.deepEqual(botOutcome(a,b,1000,true,true),{finished:true,winner:'opponent'});assert.deepEqual(botOutcome(a,{...b,score:2000},1000,true,true),{finished:true,winner:null})});

test('bot duel finishes as soon as the player without moves is behind',()=>{const a=fresh(1),b=fresh(2);assert.deepEqual(botOutcome({...a,over:true,score:12},{...b,score:13},1000,true),{finished:true,winner:'opponent'});assert.deepEqual(botOutcome({...a,score:13},{...b,over:true,score:12},1000,true),{finished:true,winner:'you'});assert.equal(botOutcome({...a,over:true,score:13},{...b,score:12},1000,true).finished,false);assert.equal(botOutcome({...a,over:true,score:12},{...b,score:12},1000,true).finished,false)});

import {resolvePlacement,freezeRival} from '../src/game.ts';
import {goldAt} from '../src/gold.ts';
test('bot chooses the golden row and receives no bonus if the star expires during drag',()=>{
 const g=fresh(11);
 g.pieces=[0,null,null];
 g.board.fill(1,0,7);g.board.fill(1,56,63);
 const room={start:0,seed:56<<8,gold:true,finished:false};
 const star=goldAt(room,9900);
 assert.equal(star.cell,56);
 for(const level of ['easy','medium','hard']){
  const action=chooseBotMove(g,11,sequence,level,()=>.9,star);
  assert.deepEqual(action,{slot:0,x:7,y:7});
  const play=at=>resolvePlacement(g,11,0,7,7,sequence,false,goldAt(room,at));
  assert.equal(play(9999).goldBonus,200);
  assert.equal(play(10000).goldBonus,0);
 }
});
test('a counter-clear freezes the other side and uses the reduced bonus',()=>{
 const game=fresh(11);game.pieces=[0,0,0];game.board.fill(1,0,7);game.board[17]=1;
 const strike=resolvePlacement(game,11,0,7,0);
 const frozen=freezeRival(game,strike);
 assert.equal(frozen.frozen,3);
 assert.equal(game.frozen,undefined);
 const counter=resolvePlacement(frozen,11,0,7,0,sequence,false,{cell:0,wave:0,seconds:4});
 assert.equal(counter.game.frozen,2);
 assert.equal(counter.goldBonus,100);
 assert.equal(counter.gained,176);
 assert.equal(freezeRival(strike.game,counter).frozen,3);
 assert.equal(freezeRival(frozen,counter).frozen,5);
});
