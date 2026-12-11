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
