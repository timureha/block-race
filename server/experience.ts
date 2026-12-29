import type {DatabaseSync} from 'node:sqlite';
 // Derive XP from durable, unique results, including games before levels launched.
export function experience(db:DatabaseSync,id:string){
  const games=db.prepare(`SELECT SUM(10 + MIN(100,CAST(score/50 AS INTEGER)) +
   CASE WHEN result='win' THEN 15 ELSE 0 END) AS xp
   FROM match_history WHERE id=? AND score>0`).get(id);
  const stats=db.prepare('SELECT endlessBest,badges FROM public_profiles WHERE id=?').get(id);
  const unlocked=Number(stats?.badges??0).toString(2).split('1').length-1;
  return Number(games?.xp??0)+50*unlocked+Math.floor(Number(stats?.endlessBest??0)/20);
 }
