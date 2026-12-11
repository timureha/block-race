import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readRecords,updateRecord} from '../src/records.ts';

test('records tolerate missing, invalid and corrupt local storage',()=>{
 const empty={endless:0,timed:{30:0,60:0,120:0}};
 for(const raw of [null,'null','broken','{}','[]'])assert.deepEqual(readRecords(raw),empty);
 assert.deepEqual(readRecords('{"endless":-3,"timed":{"30":10,"60":"bad","120":1.5}}'),{endless:0,timed:{30:10,60:0,120:0}});
});
test('endless and each timed duration keep independent best scores after reload',()=>{
 let records=readRecords(null);
 records=updateRecord(records,'endless',60,250);
 records=updateRecord(records,'time',30,100);records=updateRecord(records,'time',60,200);records=updateRecord(records,'time',120,350);
 const before=structuredClone(records);assert.equal(updateRecord(records,'time',30,80),records);assert.equal(updateRecord(records,'endless',60,200),records);
 const improved=updateRecord(records,'time',60,300);assert.deepEqual(records,before);
 assert.deepEqual(readRecords(JSON.stringify(improved)),{endless:250,timed:{30:100,60:300,120:350}});
 assert.equal(updateRecord(records,'score',60,999),records);assert.equal(updateRecord(records,'time',90,999),records);assert.equal(updateRecord(records,'endless',60,NaN),records);
});
