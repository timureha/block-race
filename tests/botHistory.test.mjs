import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readBotHistory,addBotHistory} from '../src/botHistory.ts';

test('bot match history rejects corrupt data and stores each completed duel once',()=>{
 assert.deepEqual(readBotHistory('oops'),[]);
 const match={key:'round-1',ended:1000,difficulty:'hard',score:420,botScore:300,result:'win'};
 const first=addBotHistory([],match);
 assert.equal(addBotHistory(first,match),first);
 assert.deepEqual(readBotHistory(JSON.stringify([match,{key:'bad'}])),[match]);
});

import {botStats} from '../src/botHistory.ts';
test('difficulty summaries include modified matches and keep levels separate',()=>{
 const games=[{score:20,result:'win',difficulty:'easy'},{score:70,result:'loss',difficulty:'hard'},{score:50,result:'draw',difficulty:'easy',attack:true,gold:true}];
 assert.deepEqual(botStats(games,'easy'),{matches:2,wins:1,best:50});
 assert.deepEqual(botStats(games,'medium'),{matches:0,wins:0,best:0});
});
