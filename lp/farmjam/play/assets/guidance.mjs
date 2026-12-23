import {plan,move} from './game.mjs';
import {geometry,stage,tilt} from './motion.mjs';

const descriptions={
 ufo:'隨機消除一組動物',tornado:'重新排列動物位置',
 skunk:'隨機消除一種動物',add:'增加一個空位'
};
const toolNames={ufo:'外星人',tornado:'龍捲風',skunk:'臭鼬',add:'＋',shuffle:'右下綠鈕'};
const order=['ufo','tornado','skunk','add'];

// 與實際移動共用碰撞判定。優先提示已能與獸欄配對的動物。
export function suggestion(s){
 const exits=s.animals.filter(a=>!plan(s,a).hit);
 const animal=exits.find(a=>s.pen.includes(a.kind))||exits[0];
 if(animal) return {animal};
 const key=[...order,'shuffle'].find(k=>s.uses[k] && (k!=='shuffle'||s.animals.length>=2));
 return key?{key}:null;
}

export function createGuidance({el,buttons,picture,place,animalNodes,names,read,ready}){
 const hint=el('hint'),stable=el('stable'),field=el('animals'),intro=el('intro');
 const controls=Object.fromEntries(buttons.map(b=>[b.dataset.tool,b]));
 const seen=new Set();
 const card=el('reverse');
 let step=0,targets=[],route;
 function locked(){return step!==0;}
 function permits(a,action){
   return !step || (step>0 && targets[step-1]===a && action.animal.dir!==a.dir && !action.hit);
 }
 function interaction(){
   const target=targets[step-1];
   for(const a of read().animals) animalNodes.get(a).disabled=!!step && a!==target;
   if(target) animalNodes.get(target).focus({preventScroll:true});
 }
 function teach(){
   clearPoint();interaction();
   const s=read(),a=targets[step-1],g=geometry(s,a);
   const sign=a.dir==='E'?-1:1;
   const points=[[g.x,g.y],stage(sign*202,g.v),stage(sign*202,185),stage(0,185),stage(0,222)];
   point(g.x,g.y,a.id);
   route=document.createElement('div');route.id='route';route.setAttribute('aria-hidden','true');
   for(let i=1;i<points.length;i++){
     const [x,y]=points[i-1],dx=points[i][0]-x,dy=points[i][1]-y;
     const line=document.createElement('i');
     place(line,x,y-3,Math.hypot(dx,dy),6);
     line.style.transform='rotate('+Math.atan2(dy,dx)+'rad)';route.append(line);
   }
   field.append(route);
   if(step===2){
     const arrow=document.createElement('b'),angle=tilt+(sign<0?180:0);
     const [x,y]=stage(g.u+sign*66,g.v);
     place(arrow,x-28,y-5,56,10);arrow.style.transform='rotate('+angle+'deg)';route.append(arrow);
     hand.className='swipe';hand.style.setProperty('--dx',(x-g.x)+'px');hand.style.setProperty('--dy',(y-g.y)+'px');
   }
 }
 function beginReverse(s){
   // 線上第7段依y、x、id排序，第二步取擋住第一隻的動物。
   const ordered=[...s.animals].sort((a,b)=>a.y-b.y||a.x-b.x||a.id-b.id);
   for(const a of ordered){
     const action=plan(s,a),other=plan(s,a,'forward').hit;
     if(action.hit||action.animal.dir===a.dir||!s.animals.includes(other)) continue;
     const after=move(s,a.id);
     if(plan(after,other,'back').hit) continue;
     targets=[a,other];step=-1;interaction();card.hidden=false;el('understood').focus({preventScroll:true});return;
   }
 }
 el('understood').onclick=()=>{
   if(step!==-1) return;
   card.hidden=true;step=1;teach();
 };
 function departing(){
   if(step===1){step=2;teach();}
   else if(step===2){step=0;targets=[];clearPoint();interaction();}
 }
 let idleTimer,hideTimer,openingTimer,flashTimer,lit,hand,pulse;
 let pairShown=false,collisions=0,openingShown=false,beginning=true;

 function clearPoint(){
   route?.remove();route=null;
   hand?.remove();pulse?.remove();hand=pulse=null;
 }
 function clearFlash(){
   clearTimeout(flashTimer);
   if(lit) lit.dataset.obstacle='off';
   lit=null;
 }
 function dismiss(keepIdle=false){
   clearTimeout(hideTimer);clearTimeout(openingTimer);
   if(!keepIdle) clearTimeout(idleTimer);
   clearPoint();clearFlash();intro.hidden=true;
   stable.dataset.warning='off';
   hint.textContent='';hint.dataset.kind='';
   for(const key of order) controls[key].dataset.teach='off';
 }
 function show(kind,text,ms){
   clearTimeout(hideTimer);
   hint.dataset.kind=kind;hint.textContent=text;
   if(ms) hideTimer=setTimeout(()=>dismiss(true),ms);
 }
 function point(x,y,target){
   clearPoint();
   hand=picture('hand');hand.id='hand';hand.dataset.target=String(target);
   pulse=document.createElement('i');pulse.id='pulse';pulse.className='pulse';
   for(const n of [hand,pulse]) n.setAttribute('aria-hidden','true');
   place(pulse,x-32,y-32,64,64);
   hand.style.left=(x-12)+'px';hand.style.top=(y-8)+'px';
   field.append(pulse,hand);
 }
 function pointAnimal(s,a){
   const g=geometry(s,a);
   point(g.x,g.y,a.id);
 }
 function idle(){
   if(step||!ready()) return;
   const s=read(),choice=suggestion(s);
   if(!choice || !intro.hidden) return;
   dismiss();
   if(choice.animal){
     const a=choice.animal,g=geometry(s,a);
     const side=g.x<215?'左':g.x>325?'右':'';
     const where=g.y<335?side+'上方':g.y>440?side+'下方':side?side+'邊':'中間';
     show('idle','試試點'+where+'的'+names[a.kind]);
     pointAnimal(s,a);
   }else{
     const key=choice.key;
     const center={ufo:[75,865],tornado:[205,865],skunk:[335,865],shuffle:[465,865],add:[390,767]};
     show('idle','試試按'+toolNames[key]);
     point(...center[key],key);
   }
 }
 function arm(){
   clearTimeout(idleTimer);
   if(step||!ready()) return;
   const s=read();
   idleTimer=setTimeout(idle,s.level===1 && s.animals.length===7?4000:6000);
 }
 function activity(){
   if(step) return;
   dismiss();arm();
 }
 function opening(){
   if(step||!ready()||read().level!==2) return;
   // 同源落地頁在clear(1)後與第2關同時開登入卡，不讓提示在卡片背後播完。
   let covered=false;
   try{covered=window.parent!==window && window.parent.document?.getElementById('gate')?.open;}
   catch{ /* 跨來源嵌入時只依試玩自身狀態。 */ }
   if(covered){openingTimer=setTimeout(opening,250);return;}
   openingShown=true;
   show('tools','道具打開了！\n卡住就用，每種免費1次',3900);
   for(const key of order) controls[key].dataset.teach='on';
   arm();
 }
 function changed(s){
   if(s.locked || s.status!=='playing'){dismiss();return;}
   if(beginning){
     beginning=false;
     if(s.level===1){
       intro.hidden=false;
       pointAnimal(s,s.animals.find(a=>a.id===3));
     }
     if(s.level===2 && !openingShown){
       beginReverse(s);
       return;
     }
   }
   if(ready()) settled();
 }
 function settled(){
   if(step||!ready()) return;
   const s=read();
   if(s.level===2&&!openingShown){opening();return;}
   if(hint.dataset.kind==='tool') dismiss();
   if(s.pen.length===s.capacity-1 && !hint.textContent){
     stable.dataset.warning='on';
     show('warning','快滿了，先湊成一對',3100);
   }
   arm();
 }
 function pair(){
   if(pairShown||read().level!==1||!ready()) return;
   pairShown=true;
   show('pair','兩隻一樣就消除',2100);
 }
 function blocked(hit,id){
   if(step||!ready()) return;
   const node=hit.kind==='bush'?el('bush'):animalNodes.get(hit);
   if(!node || (hit.kind!=='bush' && !read().animals.includes(hit))) return;
   clearFlash();lit=node;lit.dataset.obstacle='on';
   flashTimer=setTimeout(clearFlash,640);
   const s=read(),a=s.animals.find(b=>b.id===id);
   if(++collisions<=2) show('blocked',a&&!plan(s,a).hit?'已經掉頭了，再點一次就能走':'撞到了！先讓外側的動物走',2100);
 }
 function explain(key){
   if(!descriptions[key]||seen.has(key)||controls[key].disabled||!ready()) return;
   seen.add(key);dismiss();
   show('tool',toolNames[key]+'｜'+descriptions[key],2350);
   arm();
 }
 for(const key of order){
   const b=controls[key];
   b.onpointerenter=e=>{if(e.pointerType!=='touch') explain(key);};
   b.onfocus=()=>{if(b.matches?.(':focus-visible')) explain(key);};
 }
 function reset(restart){
   step=0;targets=[];card.hidden=true;dismiss();beginning=true;
   if(restart){seen.clear();collisions=0;pairShown=false;openingShown=false;}
 }
 return {activity,changed,settled,pair,blocked,explain,reset,locked,permits,departing};
}
