// Level costs start at 100 XP and increase by 25 each time.
export function Level({xp}:{xp:number}){
 let level=1,remaining=xp,cost=100;
 while(remaining>=cost){remaining-=cost;cost+=25;level++}
 return <details className="account-level">
  <summary>
   <span><strong>Уровень {level}</strong><small>{remaining} / {cost} XP</small></span>
   <progress aria-label="Опыт до следующего уровня" value={remaining} max={cost}/>
   <span><small>До уровня {level+1} ещё {cost-remaining} XP</small><small>Как получить?</small></span>
  </summary>
  <p>Всего {xp.toLocaleString('ru')} XP. За сетевую партию или ежедневное испытание с ненулевым счётом получаешь 10 XP, ещё 1 за каждые 50 очков (до 100 дополнительно) и 15 за победу.</p>
  <p>Каждое достижение даёт 50 XP. В бесконечной тренировке каждые 20 очков личного рекорда дают 1 XP.</p>
 </details>
}
