import {progress,levelCoins,maxLevel,trophies} from './levels';
export function Level({xp}:{xp:number}){
 const {level,remaining,cost}=progress(xp);
 const next=trophies[Math.floor(level/5)];

 return <details className="account-level">
  <summary>
   <span><strong>Уровень {level}</strong><small>{level===maxLevel?'Максимум':remaining+' / '+cost+' XP'}</small></span>
   <progress aria-label="Опыт до следующего уровня" value={remaining} max={cost}/>
   <span><small>{level===maxLevel?'Все награды открыты':'До уровня '+(level+1)+' ещё '+(cost-remaining)+' XP'}</small><small>Как получить?</small></span>
  </summary>
  {next&&<small>Рамка «{next.name}» · уровень {next.id.slice(6)}</small>}
  <p>За каждый новый уровень — {levelCoins} монет. Каждые 5 уровней открывается особая рамка. Выбрать её можно в профиле.</p>
  <p>Всего {xp.toLocaleString('ru')} XP. За сетевую партию или ежедневное испытание с ненулевым счётом получаешь 10 XP, ещё 1 за каждые 50 очков (до 100 дополнительно) и 15 за победу.</p>
  <p>Каждое достижение даёт 50 XP. В бесконечной тренировке каждые 20 очков личного рекорда дают 1 XP.</p>
 </details>
}
