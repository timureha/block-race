export const SHAPES = [[[0,0]],[[0,0],[1,0]],[[0,0],[1,0],[2,0]],[[0,0],[0,1],[0,2]],[[0,0],[1,0],[0,1],[1,1]],[[0,0],[0,1],[0,2],[1,2]],[[0,0],[1,0],[2,0],[1,1]],[[0,0],[1,0],[2,0],[3,0]],[[1,0],[2,0],[0,1],[1,1]],[[0,0],[1,0],[2,0],[0,1],[1,1],[2,1]]];
export type Game = { board:number[]; pieces:(number|null)[]; score:number; turn:number; over:boolean };
export function deal(seed:number, turn:number) { return [0,1,2].map(i=>{let x=(seed+turn*997+i*7919)|0;x=Math.imul(x^(x>>>16),0x45d9f3b);x=Math.imul(x^(x>>>16),0x45d9f3b);return ((x^(x>>>16))>>>0)%SHAPES.length;}); }
export function fresh(seed:number):Game {return {board:Array(64).fill(0),pieces:deal(seed,0),score:0,turn:0,over:false};}
export function fits(board:number[], shape:number, x:number,y:number) {return SHAPES[shape].every(([dx,dy])=>x+dx>=0&&x+dx<8&&y+dy>=0&&y+dy<8&&!board[(y+dy)*8+x+dx]);}
export function resolvePlacement(game:Game,seed:number,slot:number,x:number,y:number) {
 const shape=game.pieces[slot]; if(game.over||shape==null||!fits(game.board,shape,x,y))throw Error('Фигура не помещается');
 const board=[...game.board];SHAPES[shape].forEach(([dx,dy])=>board[(y+dy)*8+x+dx]=shape%5+1);
 const rows=[],cols=[];for(let n=0;n<8;n++){if(board.slice(n*8,n*8+8).every(Boolean))rows.push(n);if(Array.from({length:8},(_,r)=>board[r*8+n]).every(Boolean))cols.push(n);}
 const beforeClear=[...board],cleared:number[]=[];
 const placed=SHAPES[shape].map(([dx,dy])=>(y+dy)*8+x+dx);
 for(let i=0;i<64;i++)if(rows.includes(Math.floor(i/8))||cols.includes(i%8)){cleared.push(i);board[i]=0;}
 let pieces=[...game.pieces];pieces[slot]=null;let turn=game.turn;if(pieces.every(p=>p===null))pieces=deal(seed,++turn);
 const over=!pieces.some(p=>p!==null&&board.some((_,i)=>fits(board,p,i%8,Math.floor(i/8))));
 const gained=SHAPES[shape].length*10+(rows.length+cols.length)*100+(rows.length+cols.length>1?50*(rows.length+cols.length):0);
 return {game:{board,pieces,turn,over,score:game.score+gained},beforeClear,cleared,rows,cols,placed,gained};
}
export type Placement = ReturnType<typeof resolvePlacement>;
export function move(game:Game,seed:number,slot:number,x:number,y:number):Game {return resolvePlacement(game,seed,slot,x,y).game;}
