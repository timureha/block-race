import {stat} from 'node:fs/promises';
import {resolve} from 'node:path';
import {DatabaseSync} from 'node:sqlite';
import {connectRedis} from './redis.ts';
import {openStore} from './storage.ts';

const source=process.argv[2];
if(!source||process.env.RENDER)throw Error('Run locally with a path to the original SQLite backup');
const path=resolve(source);
if(!(await stat(path)).size)throw Error('Empty file');
const original=new DatabaseSync(path,{readOnly:true});
try{
 for(const name of ['ratings','match_history','follows']){
  console.log(name,original.prepare('SELECT count(*) n FROM '+name).get()?.n);
 }
}finally{original.close()}
const remote=connectRedis();
if(!remote)throw Error('Upstash settings missing');
if(await remote('HGET','br:sqlite:v1','head'))throw Error('A snapshot already exists. Import cancelled.');
const {db,save}=await openStore(path,remote);
try{await save()}finally{db.close()}
const check=await openStore(':memory:',remote,false);
check.db.close();
console.log('Snapshot restored and verified');
