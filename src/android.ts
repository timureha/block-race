type Native={
 gameReady?():void;checkGame?():void;gameStatus?():string;applyGame?():void;
 version():number; haptics():boolean; pulse(pattern:number):void;
 permitted():boolean; ask():void; daily(on:boolean):void;
 notifyGame(key:string,text:string):void; download():void;
};
export const android=(window as Window & {BlockRaceNative?:Native}).BlockRaceNative;
export async function permission(){
 if(!android)return false;
 if(android.permitted())return true;
 await new Promise<void>(resolve=>{
  function finish(){clearTimeout(timer);window.removeEventListener('android-permission',finish);resolve()}
  const timer=setTimeout(finish,30000);
  window.addEventListener('android-permission',finish);
  android!.ask();
 });
 return android.permitted();
}
