export const kinds=['pig','bird','cow','sheep','goat','duck','brown'];
export const vectors={N:[0,-1],E:[1,0],S:[0,1],W:[-1,0]};
// 試玩只有三關，影片中兩個擴欄格都未開放。
export const unlock={ufo:2,tornado:2,skunk:2,add:Infinity,shuffle:1};
// 每隻動物記錄左上角和朝向。--是同一隻動物的另一半，兩格都會擋路。
const layouts=[
 ['6N .. 6N .. 0N',
  '-- .. -- .. --',
  '0W -- ## 0E --',
  '.. .. 0S .. ..',
  '6E -- -- 6E --'],
 ['0N 2N 0E -- 2N 4N 4N',
  '-- -- 4E -- -- -- --',
  '5W 3W -- 1N 2S 0S 3N',
  '2E -- 5S 0N -- -- --',
  '1W 0E -- -- 1E 0E --',
  '3W -- 4E -- 3E -- 1N'],
 ['0N 2S 3W -- 4W -- 1W 5S',
  '-- -- 0N 2S 3N 0N 4N 2S',
  '3W -- -- -- -- -- -- --',
  '1W 0W -- 2E -- 3E -- 5E',
  '4N 3S 0S 2S 0W -- 1N 5E',
  '-- -- -- -- 4W -- 0E --',
  '5W 2W -- 1W 3W -- 0E --']
];
export function shape(a) {
 if(a.kind==='bush') return [1,1];
 const long=a.kind!=='bird' && a.kind!=='duck';
 return [long && vectors[a.dir][0]?2:1,long && vectors[a.dir][1]?2:1];
}
export function fresh(level) {
 const animals=[],rows=layouts[level-1];
 rows.forEach((row,y)=>row.split(' ').forEach((cell,x)=>{
   if(/^\d/.test(cell)) animals.push({id:animals.length,x,y,kind:kinds[+cell[0]],dir:cell[1],tutorial:level===1});
 }));
 return {level,cols:rows[0].split(' ').length,rows:rows.length,animals,pen:[],pairs:0,
   obstacles:level===1?[bush]:[],
   capacity:5,uses:{...Object.fromEntries(Object.entries(unlock).map(([k,n])=>[k,level>=n?(k==='shuffle'?3:1):0])),restart:0},status:'playing'};
}
export function gap(a,b) {
 const [w,h]=shape(a),[v,u]=shape(b);
 if(vectors[a.dir][0]){
   if(a.y<b.y || a.y>=b.y+u) return Infinity;
   return a.dir==='E'?b.x-a.x-w:a.x-b.x-v;
 }
 if(a.x<b.x || a.x>=b.x+v) return Infinity;
 return a.dir==='S'?b.y-a.y-h:a.y-b.y-u;
}
const bush=Object.freeze({id:'bush',kind:'bush',x:2,y:2});
export function blocker(animals,animal) {
 let best=Infinity,hit=null;
 for(const b of animal.tutorial?[...animals,bush]:animals){
   const distance=gap(animal,b);
   if(distance>=0 && distance<best){best=distance;hit=b;}
 }
 return hit;
}
function update(state,animals,pen,pairs){
 const status=pen.length>=state.capacity?'fail':!animals.length && !pen.length?'clear':'playing';
 return {...state,animals,pen,pairs,status};
}
export function move(state,id) {
 const animal=state.animals.find(a=>a.id===id);
 if(!animal || state.status!=='playing' || blocker(state.animals,animal)) return state;
 const paired=state.pen.includes(animal.kind);
 const pen=paired?state.pen.filter(k=>k!==animal.kind):[...state.pen,animal.kind];
 return update(state,state.animals.filter(a=>a.id!==id),pen,state.pairs+Number(paired));
}
function randomize(array,rng){
 for(let i=array.length-1;i>0;i--){
   const j=Math.floor(rng()*(i+1));
   [array[i],array[j]]=[array[j],array[i]];
 }
 return array;
}
// 優先保留長短與方向分布。只接受能沿這個出場順序清完的排列。
const lengthOf=a=>shape(a)[0]*shape(a)[1];
function shuffle(state,rng){
 const remaining=state.animals.slice(),places=[];
 while(remaining.length){
   const available=remaining.filter(a=>!blocker(remaining,a));
   if(!available.length) return state;
   const a=available[Math.floor(rng()*available.length)];
   places.push(a);
   remaining.splice(remaining.indexOf(a),1);
 }
 const pool=randomize(state.animals.slice(),rng),animals=[],pen=new Set(state.pen);
 for(const p of places){
   const options=pool.filter(a=>lengthOf(a)===lengthOf(p));
   const a=options.find(a=>pen.has(a.kind))||options[0];
   pool.splice(pool.indexOf(a),1);
   if(pen.has(a.kind)) pen.delete(a.kind);else pen.add(a.kind);
   if(pen.size>=state.capacity) break;
   animals.push({...p,id:a.id,kind:a.kind});
 }
 // 教學關固定保留中央草叢與八個可用位置，不走一般關卡的重新分列。
 if(state.level===1){
   if(animals.every((p,i)=>p.kind===places[i].kind)){
     const different=animals.findIndex(p=>p.kind!==animals[0].kind);
     if(different>0){
       const a=animals[0],b=animals[different];
       [a.id,b.id]=[b.id,a.id];[a.kind,b.kind]=[b.kind,a.kind];
     }else return {...state,animals:animals.map(a=>({...a,dir:a.dir==='E' && a.x===0?'W':a.dir}))};
   }
   return {...state,animals};
 }
 if(animals.length===places.length && animals.some((p,i)=>p.kind!==places[i].kind))
   return {...state,animals};
 // 剩下的路線無法配對時，沿偶數邊排。長短動物各從一端退出，先配巢內再兩兩出場。
 const vertical=state.cols%2!==0,span=vertical?state.rows:state.cols;
 const lines=randomize(Array.from({length:vertical?state.cols:state.rows},(_,i)=>i),rng);
 const packed=[];
 for(const len of [2,1]){
   const queue=randomize(state.animals.filter(a=>lengthOf(a)===len),rng);
   const order=randomize([...new Set(queue.map(a=>a.kind))],rng);
   order.sort((a,b)=>Number(state.pen.includes(b))-Number(state.pen.includes(a)));
   let pos=0;
   for(const kind of order){
     for(const a of queue.filter(a=>a.kind===kind)){
       const line=lines[len===2?Math.floor(pos/span):lines.length-1-Math.floor(pos/span)];
       const offset=len===2?pos%span:span-1-pos%span;
       packed.push({...a,x:vertical?line:offset,y:vertical?offset:line,
         dir:vertical?(len===2?'N':'S'):(len===2?'W':'E')});
       pos+=len;
     }
   }
 }
 return {...state,animals:packed};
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
