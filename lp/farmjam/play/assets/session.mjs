import {fresh,move,tool,resolveMove} from './game.mjs';
export function createSession({emit,gate,framed,changed,schedule=setTimeout,cancel=clearTimeout}) {
 let state,locked=false,gateSeen=false,timer,idleTimer;
 const notified=new Set();
 function stuck(reason) {
   if(notified.has(state.level)) return;
   notified.add(state.level);
   emit('stuck',{level:state.level,reason});
 }
 function idle() {
   cancel(idleTimer);
   if(state.level>=2 && state.status==='playing' && !locked && !notified.has(state.level))
     idleTimer=schedule(()=>stuck('idle'),45000);
 }
 function begin(level) {
   cancel(timer); timer=undefined;
   state=fresh(level); locked=false;
   idle(); changed();
 }
 function replay() {
   begin(1); emit('start',{level:1});
 }
 function settle() {
   if(state.status==='clear') {
     emit('clear',{level:state.level});
     if(state.level===3) emit('finish',{level:3});
   }
   if(state.status==='fail') stuck('fail');
   idle(); changed();
 }
 function resume() {
   if(!locked || timer!==undefined) return;
   locked=false; settle();
 }
 function apply(next) {
   if(locked) return false;
   if(next===state) return false;
   const trigger=!gateSeen && gate && gate.level===next.level && state.pairs<gate.pairs && next.pairs>=gate.pairs;
   state=next;
   if(trigger) {
     gateSeen=true; locked=true; idle();
     timer=schedule(()=>{
       timer=undefined;
       emit('gate',{level:state.level,remaining:state.animals.length});
       if(!framed) resume();
     },450);
     changed();
   } else settle();
   return true;
 }
 function advance() {
   if(locked) return;
   if(state.status==='fail') begin(state.level);
   else if(state.status==='clear' && state.level<3) begin(state.level+1);
   else if(state.status==='clear') replay();
 }
 function use(key,rng){
   const used=apply(tool(state,key,rng));
   if(used && key==='restart' && state.level===1) emit('start',{level:1});
   return used;
 }
 function commit(action){
   if(!state.animals.some(a=>a.id===action.animal.id)||state.status!=='playing') return false;
   return apply(resolveMove(state,action));
 }
 return {replay,tap:(id,input)=>apply(move(state,id,input)),commit,use,
   resume,advance,read:()=>({...state,locked})};
}
