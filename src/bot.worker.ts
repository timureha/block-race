import {buildSequence} from './game';
import {chooseBotMove} from './bot';
self.onmessage=({data})=>{try{const result=data.type==='create'?buildSequence(data.seed,data.target):chooseBotMove(data.game,data.seed,data.sequence,data.level,Math.random,data.star);self.postMessage({result});}catch(e){self.postMessage({error:e instanceof Error?e.message:'Ошибка бота'});}};
