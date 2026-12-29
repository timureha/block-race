import type {DatabaseSync} from 'node:sqlite';

type Input={publicId?:unknown;text?:unknown;nonce?:unknown;seen?:unknown;after?:unknown};
export function directMessages(db:DatabaseSync,now:()=>number){
 db.exec(`CREATE TABLE IF NOT EXISTS direct_messages(
 seq INTEGER PRIMARY KEY AUTOINCREMENT,sender TEXT NOT NULL,recipient TEXT NOT NULL,
 nonce TEXT NOT NULL,body TEXT NOT NULL,at INTEGER NOT NULL,seen INTEGER DEFAULT 0,UNIQUE(sender,nonce));
 CREATE INDEX IF NOT EXISTS message_pair ON direct_messages(sender,recipient,seq);
 CREATE INDEX IF NOT EXISTS unread_messages ON direct_messages(recipient,sender,seen,seq);
 CREATE INDEX IF NOT EXISTS message_time ON direct_messages(sender,at)`);
 const mutual=db.prepare(`SELECT p.id FROM public_profiles p
  JOIN follows a ON a.peer=p.id AND a.owner=?
  JOIN follows b ON b.owner=p.id AND b.peer=a.owner WHERE p.publicId=?`);
 const pair='((sender=? AND recipient=?) OR (sender=? AND recipient=?))';
 const read=db.prepare('SELECT seq,sender=? AS mine,body AS text,at FROM direct_messages WHERE '+pair+' AND seq>? ORDER BY seq LIMIT 200');
 const trim=db.prepare('DELETE FROM direct_messages WHERE seq IN (SELECT seq FROM direct_messages WHERE '+pair+' ORDER BY seq DESC LIMIT -1 OFFSET 200)');
 const fail=(error:string,status=400)=>({status,body:{error}});
 return (id:string,input:Input,send:boolean,ack=false)=>{
  const peer=typeof input.publicId==='string'?mutual.get(id,input.publicId)?.id:null;
  if(typeof peer!=='string'||peer===id)return fail('Переписка доступна только взаимным друзьям.',403);
  const {seen=0,after=0}=input;
  if(typeof after!=='number'||!Number.isSafeInteger(after)||after<0||typeof seen!=='number'||!Number.isSafeInteger(seen)||seen<0||seen>after)return fail('Обновите диалог.');
  if(send){
   const text=typeof input.text==='string'?input.text.replace(/[\x00-\x1f\x7f]/g,' ').trim():'';
   const nonce=input.nonce;
   if(!text||text.length>500)return fail('Сообщение должно содержать от 1 до 500 символов.');
   if(typeof nonce!=='string'||!/^[-a-zA-Z0-9_]{12,64}$/.test(nonce))return fail('Проверьте сообщение.');
   const previous=db.prepare('SELECT recipient,body FROM direct_messages WHERE sender=? AND nonce=?').get(id,nonce);
   if(previous&&(previous.recipient!==peer||previous.body!==text))return fail('Повторный запрос с другим сообщением.',409);
   if(!previous){
    const at=now();
    if(Number(db.prepare('SELECT COUNT(*) AS n FROM direct_messages WHERE sender=? AND at>?').get(id,at-5000)?.n)>=8)return fail('Слишком много сообщений. Подождите несколько секунд.',429);
    db.prepare('INSERT INTO direct_messages(sender,recipient,nonce,body,at) VALUES(?,?,?,?,?)').run(id,peer,nonce,text,at);
    trim.run(id,peer,peer,id);
   }
  }
  if(seen)db.prepare('UPDATE direct_messages SET seen=1 WHERE sender=? AND recipient=? AND seen=0 AND seq<=?').run(peer,id,seen);
  if(ack)return {status:200,body:{ok:true}};
  return {status:200,body:{messages:read.all(id,id,peer,peer,id,after).map(row=>({...row,mine:!!row.mine}))}};
 };
}
