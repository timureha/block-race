import {DatabaseSync,backup} from 'node:sqlite';
import {mkdtemp,readFile,writeFile,unlink} from 'node:fs/promises';
import {existsSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createHash} from 'node:crypto';
import {deflateRaw,inflateRawSync} from 'node:zlib';
import {promisify} from 'node:util';
import type {Redis} from './redis.ts';

const compress=promisify(deflateRaw);
const key='br:sqlite:v1',size=256*1024;
const hash=(data:Buffer)=>createHash('sha256').update(data).digest('hex');
const commit=`
local head=redis.call('HGET',KEYS[1],'head') or ''
if head==ARGV[2] then return 1 end
if head~=ARGV[1] then return 0 end
if #ARGV>2 then redis.call('HSET',KEYS[1],'head',ARGV[2],unpack(ARGV,3)) else redis.call('HSET',KEYS[1],'head',ARGV[2]) end
return 1`;

export async function openStore(path:string,redis?:Redis,allowNew:boolean|'upgrade'=true){
 if(!redis)return {db:new DatabaseSync(path),save:async()=>{}};
 const dir=await mkdtemp(join(tmpdir(),'block-race-'));
 const live=join(dir,'live.sqlite'),file=join(dir,'copy.sqlite');
 let head=await redis('HGET',key,'head')??'';
 if(!head&&allowNew==='upgrade'){
  // Upgrade only a configured legacy Block Race store, never an empty Redis or a partial snapshot.
  if(await redis('EXISTS',key)||!await redis('HEXISTS','br:push','keys'))throw Error('Missing legacy store or damaged snapshot');
 }
 if(!head&&!allowNew)throw Error('Missing Redis snapshot. Import the original database before first startup.');
 let hashes:string[]=head?JSON.parse(head):[];
 if(head){
  if(!Array.isArray(hashes)||!hashes.length)throw Error('Invalid database manifest');
  for(let i=0;i<hashes.length;i+=16){
   const parts=await redis('HMGET',key,...hashes.slice(i,i+16).map((_,j)=>String(i+j)));
   for(let j=0;j<Math.min(16,hashes.length-i);j++){
    const bytes=inflateRawSync(Buffer.from(parts[j],'base64'),{maxOutputLength:size});
    if(hash(bytes)!==hashes[i+j])throw Error('Incomplete database backup');
    await writeFile(live,bytes,{flag:'a'});
   }
  }
 }else if(allowNew!=='upgrade'&&existsSync(path)){
  const source=new DatabaseSync(path,{readOnly:true});
  try{await backup(source,live)}finally{source.close()}
 }
 const db=new DatabaseSync(live);
 if(db.prepare('PRAGMA quick_check').get()?.quick_check!=='ok')throw Error('Invalid SQLite backup');
 const changes=()=>String(db.prepare('SELECT total_changes() n').get()!.n);
 let saved='',tail=Promise.resolve();
 async function snapshot(){
  const stamp=changes();
  if(stamp===saved)return;
  await backup(db,file);
  const bytes=await readFile(file);
  await unlink(file);
  const next:string[]=[],args:string[]=[];
  for(let start=0;start<bytes.length;start+=size){
   const part=bytes.subarray(start,start+size),i=next.length;
   next.push(hash(part));
   if(next[i]!==hashes[i])args.push(String(i),(await compress(part)).toString('base64'));
  }
  const manifest=JSON.stringify(next);
  if(manifest!==head){
   if(JSON.stringify(args).length+head.length+manifest.length>9000000||args.length>6000)throw Error('Backup exceeds single request limit');
   if(!await redis!('EVAL',commit,'1',key,head,manifest,...args))throw Error('Another server changed the database');
   head=manifest;hashes=next;
  }
  saved=stamp;
 }
 function save(){const job=tail.then(snapshot);tail=job.catch(()=>{});return job}
 return {db,save};
}
