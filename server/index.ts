import {publicId} from './publicId.ts';
import {experience} from './experience.ts';
import {progress} from '../src/levels.ts';
import {createWallet} from './wallet.ts';
import {makePush} from './push.ts';
import {createServer} from 'node:http';
import {readFile,mkdir,stat} from 'node:fs/promises';
import {createReadStream} from 'node:fs';
import {resolve,extname,sep} from 'node:path';
import {fileURLToPath} from 'node:url';
import {networkInterfaces} from 'node:os';
import {openStore} from './storage.ts';
import {connectRedis} from './redis.ts';
import {accounts} from './accounts.ts';
import {createRoomService} from './rooms.ts';
import {createLobbyService} from './lobby.ts';
const root=fileURLToPath(new URL('../',import.meta.url));
const dataDir=resolve(process.env.DATA_DIR||resolve(root,'data'));
await mkdir(dataDir,{recursive:true});
const remote=connectRedis();
if(process.env.RENDER&&!remote)throw Error('Configure Upstash before starting on Render');
const {db,save}=await openStore(resolve(dataDir,'rooms.sqlite'),remote,process.env.RENDER?'upgrade':false);
const account=accounts(db,save);
let push:Awaited<ReturnType<typeof makePush>>|undefined;
async function connectPush(){
 try{push=await makePush(db)}
 catch{console.warn('Push unavailable. Check Upstash configuration.');setTimeout(connectPush,60000).unref()}
}
await connectPush();
db.exec('CREATE TABLE IF NOT EXISTS avatars (profile TEXT PRIMARY KEY, image BLOB, changed INTEGER)');
const frames=new Map<string,string>();
function cacheFrame(key:string,frame:string){
 if(frames.size>=4000)frames.delete(frames.keys().next().value!);
 frames.set(key,frame);
}
db.exec('CREATE TABLE IF NOT EXISTS banners (profile TEXT PRIMARY KEY, image BLOB, changed INTEGER)');
const banner=db.prepare('SELECT image,changed FROM banners WHERE profile=?');
const avatar=db.prepare('SELECT image,changed FROM avatars WHERE profile=?');
const send:import('./push.ts').Sender=(...args)=>push?.send(...args);
const roomApi=createRoomService(db,Date.now,send);
const wallet=createWallet(db,process.env.UPSTASH_REDIS_REST_URL||process.env.UPSTASH_REDIS_REST_TOKEN?async(...args)=>{
 if(!push?.redis)throw Error('Storage offline');
 return push.redis(...args);
}:undefined);
setInterval(()=>void wallet.flush().catch(()=>console.warn('Coin sync delayed')),10000).unref();
const lobbyApi=createLobbyService(roomApi,Date.now,db,send,id=>!!push?.has(id,'invite'));
await save();
let healthy=true;
const timer=setInterval(()=>void save().then(()=>{healthy=true}).catch(()=>{healthy=false;console.error('Database backup delayed')}),30000);
const remind=()=>push?.daily().catch(()=>console.warn('Daily push unavailable'));
void remind();setInterval(remind,60000).unref();
const dev=process.argv.includes('--dev');
const vite=dev?await (await import('vite')).createServer({root,server:{middlewareMode:true},appType:'spa'}):null;
const webRoot=resolve(root,'dist');
if(!dev){try{await stat(resolve(webRoot,'index.html'))}catch{console.error('Сначала выполните npm run build');process.exit(1)}}
const mime:Record<string,string>={'.txt':'text/plain; charset=utf-8','.apk':'application/vnd.android.package-archive','.webmanifest':'application/manifest+json','.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.svg':'image/svg+xml','.json':'application/json','.woff2':'font/woff2','.png':'image/png','.ico':'image/x-icon','.mp3':'audio/mpeg'};
const server=createServer(async(req,res)=>{
 try{
  const url=new URL(req.url||'/','http://localhost');
  const cover=url.pathname==='/api/banner';
  if(cover||url.pathname==='/api/avatar'){
   const auth=req.headers.authorization?.replace(/^Bearer /,'')||'';
   const mine=/^[-a-zA-Z0-9]{20,80}$/.test(auth)&&account.allowed(auth,req.headers.cookie||'');
   const key=mine?publicId(auth):url.searchParams.get('player')||'';
   res.setHeader('Cache-Control','no-store');
   res.setHeader('X-Content-Type-Options','nosniff');
   if(!/^[a-f0-9]{64}$/.test(key)){res.writeHead(401).end();return}
   const previous=(cover?banner:avatar).get(key);
   if(req.method==='GET'){
    const owner=!cover&&db.prepare('SELECT id FROM public_profiles WHERE publicId=?').get(key);
    if(owner)res.setHeader('X-Level',String(progress(experience(db,String(owner.id))).level));
    if(owner&&!mine){
     let frame=frames.get(key);
     if(!frame)try{frame=await wallet.frame(key);cacheFrame(key,frame)}catch{}
     res.setHeader('X-Frame',frame||'none');
    }
    if(!previous){res.writeHead(204).end();return}
    res.writeHead(200,{'Content-Type':'image/jpeg'}).end(previous.image as Uint8Array);return;
   }
   if(!mine||req.method!=='POST'){res.writeHead(403).end();return}
   if(Date.now()-Number(previous?.changed??0)<2000){res.writeHead(429).end();return}
   const chunks:Buffer[]=[];let size=0;
   for await(const part of req){size+=part.length;if(size>(cover?98304:49152)){res.writeHead(413).end();return}chunks.push(part)}
   const jpeg=Buffer.concat(chunks);
   if(req.headers['content-type']!=='image/jpeg'||jpeg.length<100||jpeg.readUInt16BE()!==0xffd8||jpeg.readUInt16BE(size-2)!==0xffd9){res.writeHead(400).end();return}
   db.prepare(cover?'INSERT OR REPLACE INTO banners VALUES(?,?,?)':'INSERT OR REPLACE INTO avatars VALUES(?,?,?)').run(key,jpeg,Date.now());
   await save();res.writeHead(204).end();return;
  }
  const isAccount=url.pathname==='/api/account';
  if(isAccount||url.pathname==='/api/wallet'||url.pathname==='/api/push'||url.pathname==='/api/room'||url.pathname==='/api/lobby'){
   res.setHeader('Cache-Control','no-store');res.setHeader('Content-Type','application/json; charset=utf-8');
   let input:Record<string,unknown>={code:url.searchParams.get('code')};
   if(req.method==='POST'){
    if(!req.headers['content-type']?.includes('application/json')){res.writeHead(415).end(JSON.stringify({error:'Ожидается JSON'}));return;}
    const chunks:Buffer[]=[];let size=0;
    for await(const chunk of req){size+=chunk.length;if(size>(isAccount?2097152:4096)){res.writeHead(413).end(JSON.stringify({error:'Слишком большой запрос'}));return;}chunks.push(chunk)}
    try{input=JSON.parse(Buffer.concat(chunks).toString());if(!input||typeof input!=='object'||Array.isArray(input))throw Error()}catch{res.writeHead(400).end(JSON.stringify({error:'Неверный JSON'}));return;}
   }
   const auth=req.headers.authorization?.replace(/^Bearer /,'')||'';
   const cookie=req.headers.cookie||'';
   const network=process.env.RENDER?String(req.headers['x-forwarded-for']||'').split(',').pop()!.trim():req.socket.remoteAddress||'';
   if(isAccount){
    if(req.method!=='POST'||req.headers['sec-fetch-site']==='cross-site'){res.writeHead(403).end('{}');return}
    const ip=network;
    try{
     const reply=await account.api(auth,cookie,input,ip);
     if('cookie' in reply&&reply.cookie)res.setHeader('Set-Cookie',reply.cookie);
     res.writeHead(reply.status).end(JSON.stringify(reply.body));
    }catch{res.writeHead(503).end(JSON.stringify({error:'Не удалось подтвердить сохранение. Попробуй войти позже.'}))}
    return;
   }
   if(!account.allowed(auth,cookie)){res.writeHead(401).end(JSON.stringify({error:'Войди в аккаунт заново'}));return}
   if(url.pathname==='/api/lobby'&&req.method==='POST')push?.visibility(auth,input.tab,input.visible);
   const result=url.pathname==='/api/wallet'?await wallet.api(auth,input,network):url.pathname==='/api/push'?(await push?.api(auth,input)??{status:503,body:{}}):(url.pathname==='/api/lobby'?lobbyApi:roomApi)(req.method||'GET',auth,input);
   if(url.pathname==='/api/wallet'&&result.status===200&&(('created' in result&&result.created)||input.action==='redeem-referral'||input.action==='claim-login')){
    try{await save()}catch{res.writeHead(503).end(JSON.stringify({error:'Не удалось подтвердить сохранение. Открой приглашения ещё раз.'}));return}
   }
   if(url.pathname==='/api/room'&&(input.action==='showcase'||input.action==='message-send')&&result.status===200){
    try{await save()}catch{res.writeHead(503).end(JSON.stringify({error:'Не удалось подтвердить сохранение. Попробуйте ещё раз.'}));return}
   }
   if(url.pathname==='/api/wallet'&&'frame' in result.body&&typeof result.body.frame==='string')cacheFrame(publicId(auth),result.body.frame);
   if(url.pathname==='/api/room'&&input.action==='public-profile'&&result.status===200){
    const frame=await wallet.frame(String(input.publicId)).catch(()=>'none');
    Object.assign(result.body,{frame});
   }
   res.writeHead(result.status).end(JSON.stringify(result.body));return;
  }
  if(url.pathname==='/health'){res.setHeader('Content-Type','application/json');res.end(JSON.stringify({ok:healthy,storage:remote?'redis-v1':'local'}));return;}
  if(vite){vite.middlewares(req,res);return;}
  if(req.method!=='GET'&&req.method!=='HEAD'){res.writeHead(405).end();return;}
  const relative=decodeURIComponent(url.pathname).replace(/^[/\\]+/,'');
  let path=resolve(webRoot,relative||'index.html');
  if(path!==webRoot&&!path.startsWith(webRoot+sep)){res.writeHead(403).end();return;}
  try{const info=await stat(path);if(!info.isFile())throw Error()}catch{if(extname(relative)){res.writeHead(404).end();return;}path=resolve(webRoot,'index.html');}
  res.setHeader('Content-Type',mime[extname(path)]||'application/octet-stream');
  res.setHeader('X-Content-Type-Options','nosniff');
  res.setHeader('Cache-Control',path.includes(sep+'assets'+sep)?'public,max-age=31536000,immutable':'no-cache');
  if(req.method==='HEAD'){res.end();return;}createReadStream(path).pipe(res);
 }catch(e){console.error(e);if(!res.headersSent)res.writeHead(500);res.end('Ошибка сервера');}
});
const port=Number(process.env.PORT||3000),host=process.env.HOST||'0.0.0.0';
server.listen(port,host,()=>{
 console.log(`Block Race: http://localhost:${port}`);
 if(host==='0.0.0.0')for(const entries of Object.values(networkInterfaces()))for(const ip of entries||[])if(ip.family==='IPv4'&&!ip.internal)console.log(`В локальной сети: http://${ip.address}:${port}`);
});
async function close(){clearInterval(timer);await new Promise<void>(resolve=>server.close(()=>resolve()));await vite?.close();await wallet.flush().catch(()=>{});await save();db.close();process.exit(0)}
process.on('SIGINT',close);process.on('SIGTERM',close);
