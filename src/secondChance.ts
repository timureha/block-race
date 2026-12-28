import {assistedDeal,type Game} from './game.ts';

export function secondChance(game:Game,seed:number){
 if(!game.adaptive||!game.over||game.revived)return null;
 const board=game.board.map((cell,i)=>i%8>=2&&i%8<=5&&i>=16&&i<48?0:cell);
 const turn=game.turn+1,pieces=assistedDeal(board,seed,turn).pieces;
 if(pieces.length!==3)return null;
 return {...game,board,turn,pieces,over:false,revived:true,streak:0,protection:0,protectedMove:false};
}
