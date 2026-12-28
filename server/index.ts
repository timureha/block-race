import {createWallet} from './wallet.ts';
import {makePush} from './push.ts';
import {createServer} from 'node:http';
import {readFile,mkdir,stat} from 'node:fs/promises';
import {createReadStream} from 'node:fs';
import {resolve,extname,sep} from 'node:path';
import {fileURLToPath} from 'node:url';
import {networkInterfaces} from 'node:os';
import {DatabaseSync} from 'node:sqlite';
import {createRoomService} from './rooms.ts';
import {createLobbyService} from './lobby.ts';
const root=fileURLToPath(new URL('../',import.meta.url));
const dataDir=resolve(process.env.DATA_DIR||resolve(root,'data'));
await mkdir(dataDir,{recursive:true});
const db=new DatabaseSync(resolve(dataDir,'rooms.sqlite'));
let push:Awaited<ReturnType<typeof makePush>>|undefined;
async function connectPush(){
 try{push=await makePush(db)}
 catch{console.warn('Push unavailable. Check Upstash configuration.');setTimeout(connectPush,60000).unref()}
}
await connectPush();
const send:import('./push.ts').Sender=(...args)=>push?.send(...args);
const roomApi=createRoomService(db,Date.now,send);
const wallet=createWallet(db,process.env.UPSTASH_REDIS_REST_URL||process.env.UPSTASH_REDIS_REST_TOKEN?async(...args)=>{
 if(!push?.redis)throw Error('Storage offline');
 return push.redis(...args);
}:undefined);
setInterval(()=>void wallet.flush().catch(()=>console.warn('Coin sync delayed')),10000).unref();
const lobbyApi=createLobbyService(roomApi,Date.now,db,send,id=>!!push?.has(id,'invite'));
const remind=()=>push?.daily().catch(()=>console.warn('Daily push unavailable'));
void remind();setInterval(remind,60000).unref();
const dev=process.argv.includes('--dev');
const vite=dev?await (await import('vite')).createServer({root,server:{middlewareMode:true},appType:'spa'}):null;
const webRoot=resolve(root,'dist');
if(!dev){try{await stat(resolve(webRoot,'index.html'))}catch{console.error('Сначала выполните npm run build');process.exit(1)}}
const mime:Record<string,string>={'.webmanifest':'application/manifest+json','.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.svg':'image/svg+xml','.json':'application/json','.woff2':'font/woff2','.png':'image/png','.ico':'image/x-icon','.mp3':'audio/mpeg'};
const server=createServer(async(req,res)=>{
 try{
  const url=new URL(req.url||'/','http://localhost');
  if(url.pathname==='/api/wallet'||url.pathname==='/api/push'||url.pathname==='/api/room'||url.pathname==='/api/lobby'){
   res.setHeader('Cache-Control','no-store');res.setHeader('Content-Type','application/json; charset=utf-8');
   let input:Record<string,unknown>={code:url.searchParams.get('code')};
   if(req.method==='POST'){
    if(!req.headers['content-type']?.includes('application/json')){res.writeHead(415).end(JSON.stringify({error:'Ожидается JSON'}));return;}
    const chunks:Buffer[]=[];let size=0;
    for await(const chunk of req){size+=chunk.length;if(size>4096){res.writeHead(413).end(JSON.stringify({error:'Слишком большой запрос'}));return;}chunks.push(chunk)}
    try{input=JSON.parse(Buffer.concat(chunks).toString());if(!input||typeof input!=='object'||Array.isArray(input))throw Error()}catch{res.writeHead(400).end(JSON.stringify({error:'Неверный JSON'}));return;}
   }
   const auth=req.headers.authorization?.replace(/^Bearer /,'')||'';
   const result=url.pathname==='/api/wallet'?await wallet.api(auth,input):url.pathname==='/api/push'?(await push?.api(auth,input)??{status:503,body:{}}):(url.pathname==='/api/lobby'?lobbyApi:roomApi)(req.method||'GET',auth,input);
   if(url.pathname==='/api/room'&&input.action==='public-profile'&&result.status===200){
    const frame=await wallet.frame(String(input.publicId)).catch(()=>'none');
    Object.assign(result.body,{frame});
   }
   res.writeHead(result.status).end(JSON.stringify(result.body));return;
  }
  if(url.pathname==='/health'){res.setHeader('Content-Type','application/json');res.end(JSON.stringify({ok:true}));return;}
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
async function close(){server.close();await vite?.close();db.close();process.exit(0)}
process.on('SIGINT',close);process.on('SIGTERM',close);
