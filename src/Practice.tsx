import {useState,useRef,useContext} from 'react';
import {createPortal} from 'react-dom';
import {randomSeed,resolvePlacement,SHAPES,fits,type Game} from './game';
import {useDrag} from './useDrag';
import {readDragSettings,DRAG_STORAGE_KEY} from './drag';
import {HintWallet,useHints} from './useHints';

export function Practice({initial,known,back}:{initial:Game;known:boolean;back:()=>void}){
 const [game,setGame]=useState(initial);
 const seed=useRef(randomSeed());
 const [selected,select]=useState<number|null>(null),[hover,aim]=useState<number|null>(null);
 const hints=useHints(useContext(HintWallet),'review-'+seed.current,game),hint=hints.move;
 const [settings]=useState(()=>readDragSettings(localStorage.getItem(DRAG_STORAGE_KEY)));
 function place(i:number,slot:number){
  const shape=game.pieces[slot];
  if(game.over||shape==null||!fits(game.board,shape,i%8,i>>3))return;
  setGame(resolvePlacement(game,seed.current,slot,i%8,i>>3).game);
  select(null);aim(null);
 }
 const {boardRef,begin,update,end,cancel,drag}=useDrag(game,!game.over&&!hints.pending,place,select,aim,undefined,settings);
 const cells=drag&&hover!==null&&fits(game.board,drag.shape,hover%8,hover>>3)?
  SHAPES[drag.shape].map(([x,y])=>hover+y*8+x):!drag?hint?.cells:[];
 return <section className="practice">
  <button data-nav-back className="text-button" onClick={back}>← К разбору</button>
  <div className="review-caption">Тренировка <b>{game.score} очков</b></div>
  <div className="review-board" ref={boardRef}>{game.board.map((c,i)=>
   <button key={i} aria-label={'Строка '+((i>>3)+1)+', столбец '+(i%8+1)} className={'cell c'+c+(cells?.includes(i)?' advice':'')} onClick={()=>{if(selected!==null)place(i,selected)}}/>)}</div>
  <div className="practice-tray">{game.pieces.map((shape,i)=>
   <button key={i} aria-label={'Фигура '+(i+1)} disabled={shape===null||game.over}
    className={hint?.slot===i||selected===i?'advised':''}
    onPointerDown={e=>begin(e,i)} onPointerMove={update} onPointerUp={end} onPointerCancel={cancel}
    onClick={e=>{if(!e.detail)select(i)}}>
    {shape!==null&&<span className="shape" style={{gridTemplateColumns:'repeat('+(1+Math.max(...SHAPES[shape].map(p=>p[0])))+',12px)',gridAutoRows:'12px'}}>
     {SHAPES[shape].map(([x,y],j)=><i key={j} className={'c'+(shape%5+1)} style={{gridColumn:x+1,gridRow:y+1}}/>)}
    </span>}
   </button>)}</div>
  {drag&&createPortal(<div className="drag-piece" style={{zIndex:11000,left:drag.left,top:drag.top,gridTemplateColumns:'repeat('+drag.width+','+drag.board.cell+'px)',gridAutoRows:drag.board.cell,gap:drag.board.step-drag.board.cell}}>
   {SHAPES[drag.shape].map(([x,y],j)=><i key={j} className={'c'+(drag.shape%5+1)} style={{gridColumn:x+1,gridRow:y+1}}/>)}
  </div>,document.body)}
  {game.over&&<p>Закончилось место на поле</p>}
  <div className="review-tools"><button disabled={game.over||hints.disabled} onClick={hints.ask}>{hints.label}</button>
   <button onClick={()=>{cancel();setGame({...initial})}}>Заново</button></div>
  {hints.error&&<p role="status">{hints.error}</p>}<p>{!known?'В старой записи известна только сыгранная фигура. ':''}Новые наборы подбираются для тренировки. Без новых атак, золотых клеток, наград и изменения рекордов.</p>
 </section>
}
