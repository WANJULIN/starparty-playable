import {boards} from './boards.mjs';
export const kinds=['pig','bird','cow','sheep','goat','duck','brown'];
export const vectors={N:[0,-1],E:[1,0],S:[0,1],W:[-1,0]};
// 第二個擴欄格為付費格，試玩只開放一格。
export const unlock={ufo:2,tornado:2,skunk:2,add:2,shuffle:1};
// 保留未開放的第3關配置，舊座標以3個線上格為一單位。
const legacy=['0N 2S 3W -- 4W -- 1W 5S',
  '-- -- 0N 2S 3N 0N 4N 2S',
  '3W -- -- -- -- -- -- --',
  '1W 0W -- 2E -- 3E -- 5E',
  '4N 3S 0S 2S 0W -- 1N 5E',
  '-- -- -- -- 4W -- 0E --',
  '5W 2W -- 1W 3W -- 0E --'];
const sizes={bird:[3,3],duck:[3,3],cow:[6,3],cat:[4,3],bush:[3,3],rock:[2,2],trough:[5,3]};
export function shape(a){
 const [w,h]=a.kind==='fence'?[a.length,1]:sizes[a.kind]||[5,3];
 return vectors[a.dir][0]?[w,h]:[h,w];
}
function third(){
 const animals=[];
 legacy.forEach((row,y)=>row.split(' ').forEach((cell,x)=>{
   if(/^\d/.test(cell)) animals.push({x:3*x,y:3*y,kind:kinds[+cell[0]],dir:cell[1]});
 }));
 return {cols:24,rows:21,animals,obstacles:[]};
}
export function fresh(level){
 const board=level===3?third():boards[level-1];
 return {level,cols:board.cols,rows:board.rows,animals:board.animals.map((a,id)=>({...a,id})),
   obstacles:board.obstacles.map((a,i)=>({...a,id:a.kind==='bush'?'bush':'wall'+i})),pen:[],pairs:0,
   capacity:5,uses:{...Object.fromEntries(Object.entries(unlock).map(([k,n])=>[k,level>=n?(k==='shuffle'?3:1):0])),restart:0},status:'playing'};
}
// 比對整個迎面截面，含只有一列重疊的動物。
export function gap(a,b){
 const [w,h]=shape(a),[v,u]=shape(b);
 if(vectors[a.dir][0]){
   if(a.y+h<=b.y || a.y>=b.y+u) return Infinity;
   return a.dir==='E'?b.x-a.x-w:a.x-b.x-v;
 }
 if(a.x+w<=b.x || a.x>=b.x+v) return Infinity;
 return a.dir==='S'?b.y-a.y-h:a.y-b.y-u;
}
const opposite={N:'S',S:'N',E:'W',W:'E'};
const reverse=a=>({...a,dir:opposite[a.dir]});
function ray(s,a){
 let count=Infinity,hit=null;
 for(const b of [...s.animals,...s.obstacles]){
   if(b.id===a.id) continue;
   const distance=gap(a,b);
   if(distance>=0 && distance<count){count=distance;hit=b;}
 }
 // 前兩關四邊都接外圈道路，沒有內部岔路。只有面前沒有阻擋時才可直接接路。
 return {animal:a,hit,count,canStart:count>=2 || !hit};
}
export function plan(s,a,input='tap'){
 const front=ray(s,a);
 if(input==='forward'||(input==='tap'&&front.canStart)) return front;
 const back=ray(s,reverse(a));
 return input==='back'||back.canStart?back:front;
}
export function stopped({animal,hit,count}){
 if(!hit) return null;
 const [dx,dy]=vectors[animal.dir];
 return {...reverse(animal),x:animal.x+count*dx,y:animal.y+count*dy};
}
function update(state,animals,pen,pairs){
 const status=pen.length>=state.capacity?'fail':!animals.length && !pen.length?'clear':'playing';
 return {...state,animals,pen,pairs,status};
}
// 依出發時的判定結算，避免並行入欄後重算方向或碰撞點。
export function resolveMove(state,action){
 const {animal,hit}=action;
 if(hit) return {...state,animals:state.animals.map(a=>a.id===animal.id?stopped(action):a)};
 const paired=state.pen.includes(animal.kind);
 const pen=paired?state.pen.filter(k=>k!==animal.kind):[...state.pen,animal.kind];
 return update(state,state.animals.filter(a=>a.id!==animal.id),pen,state.pairs+Number(paired));
}
export function move(state,id,input='tap'){
 const a=state.animals.find(a=>a.id===id);
 return !a||state.status!=='playing'?state:resolveMove(state,plan(state,a,input));
}
function randomize(array,rng){
 for(let i=array.length-1;i>0;i--){
   const j=Math.floor(rng()*(i+1));
   [array[i],array[j]]=[array[j],array[i]];
 }
 return array;
}
// 先找可逐隻離場的位置，再分配同尺寸動物。每一步以真實欄位重播，滿欄即丟棄該排列。
const area=a=>shape(a).reduce((w,h)=>w*h);
function shuffle(state,rng){
 for(let attempt=0;attempt<12;attempt++){
   const pool=randomize(state.animals.slice(),rng),animals=[];
   let trial=state;
   while(pool.length){
     const exits=trial.animals.filter(a=>!plan(trial,a).hit);
     if(!exits.length) break;
     const spot=exits[Math.floor(rng()*exits.length)];
     const options=pool.filter(a=>area(a)===area(spot));
     const picked=options.find(a=>trial.pen.includes(a.kind))||options[0];
     pool.splice(pool.indexOf(picked),1);
     const placed={...spot,id:picked.id,kind:picked.kind};
     animals.push(placed);
     trial=resolveMove(trial,{animal:{...placed,id:spot.id}});
     if(trial.status!=='playing') break;
   }
   if(trial.status==='clear' && animals.some(a=>{
     const old=state.animals.find(b=>b.id===a.id);
     return old.x!==a.x||old.y!==a.y;
   })) return {...state,animals};
 }
 // 前兩關最多四種，不可能填滿五格。只剩一隻或亂數重複時保留已可解的盤面。
 if(state.level!==3) return {...state,animals:state.animals.map(a=>({...a}))};
 // 舊第3關備援，先配獸欄，長短動物分置左右並由外往內離場。
 const animals=[];
 for(const long of [true,false]){
   const group=state.animals.filter(a=>(area(a)>9)===long);
   const kinds=randomize([...new Set(group.map(a=>a.kind))],rng);
   kinds.sort((a,b)=>Number(state.pen.includes(b))-Number(state.pen.includes(a)));
   let pos=0;
   for(const kind of kinds) for(const a of group.filter(a=>a.kind===kind)){
     const step=long?6:3;
     animals.push({...a,x:long?pos%24:21-pos%24,y:long?3*Math.floor(pos/24):18-3*Math.floor(pos/24),dir:long?'W':'E'});
     pos+=step;
   }
 }
 return {...state,animals};
}
export function tool(state,key,rng=Math.random){
 if(state.status!=='playing'||!state.uses[key]||state.level<unlock[key]) return state;
 const uses={...state.uses,[key]:state.uses[key]-1};
 if(key==='restart') return {...fresh(state.level),capacity:state.capacity,uses};
 if(key==='add') return {...state,capacity:6,uses};
 if(key==='shuffle'||key==='tornado') return {...shuffle(state,rng),uses};
 const kind=key==='ufo' && state.pen.length ? state.pen[0]:
   state.animals[Math.floor(rng()*state.animals.length)].kind;
 const pen=state.pen.filter(k=>k!==kind);
 let removed=state.pen.length-pen.length;
 const animals=state.animals.filter(a=>{
   if(a.kind!==kind || (key==='ufo' && removed===2)) return true;
   removed++;return false;
 });
 return {...update(state,animals,pen,state.pairs+removed/2),uses};
}
export function gateSetting(value) {
 if(value==='0') return null;
 const match=/^(\d+)-(\d+)$/.exec(value||'');
 return match?{level:+match[1],pairs:+match[2]}:{level:2,pairs:2};
}
