import {kinds,plan,gateSetting,tool,resolveMove,unlock} from './game.mjs';
import {createSession} from './session.mjs';
import {geometry,journey,splitTrip,slotX,slotY,tilt,swipeDirection} from './motion.mjs';
import {createAudio} from './audio.mjs';
import {effectAssets,playEffect} from './effects.mjs';
import {createGuidance} from './guidance.mjs';

const el=id=>document.getElementById(id);
const file=name=>new URL(name+'.webp',import.meta.url).href;
const q=new URLSearchParams(location.search),dry=q.get('sp_track')==='dry';
const framed=window.parent!==window, autoNext=framed && q.get('gate')==='0';
const names={pig:'粉紅豬',brown:'棕色豬',bush:'草叢',bird:'紅雞',cow:'乳牛',sheep:'綿羊',goat:'山羊',duck:'綠鴨'};
const directions={N:'上',E:'右',S:'下',W:'左'};
const activeEffects=new Set();
const buttons=[...document.querySelectorAll('[data-tool]')];
const audio=createAudio();
let loaded=false,busy=false,round=0,nextTimer,winTimer,combo=0,lastPair=0;
const running=new Set(),departures=new Map();
const animalNodes=new WeakMap();
let tail=Promise.resolve(),releaseGate;
function projected(s){
 for(const action of departures.values()) s=resolveMove(s,action);
 return s;
}
function emit(event,data={}) {
 if(dry) console.log('[sp-play]',event,data);
 if(framed) window.parent.postMessage({sp:'playable',game:'farmjam',event,...data},'*');
 if(event==='clear'){
   audio.play('success');
   if(data.level===1 && autoNext) nextTimer=setTimeout(advance,1600);
   // 試玩只開到第2關：過關畫面出現後通知外層頁面顯示結束卡(導去網頁版)。
   if(data.level===2) nextTimer=setTimeout(()=>emit('finish',{level:2}),1600);
 }
}
const session=createSession({emit,gate:gateSetting(q.get('gate')),framed,changed:render});
const guidance=createGuidance({el,buttons,picture,place,animalNodes,names,read:session.read,
 ready:()=>loaded && !running.size && canPlay(session.read())});
function resize(){el('game').style.transform='scale('+Math.min(innerWidth/540,innerHeight/964)+')';}
resize();window.addEventListener('resize',resize);
function setMute(value){
 audio.mute(value);
 el('sound').setAttribute('aria-pressed',String(value));
 el('sound').setAttribute('aria-label',value?'開啟音樂與音效':'關閉音樂與音效');
}
setMute(false);
el('sound').onclick=()=>{setMute(!audio.muted);audio.gesture();audio.play('click');};
el('game').addEventListener('pointerdown',()=>guidance.activity(),true);
el('game').addEventListener('click',e=>{
 guidance.activity();
 if(!el('sound').contains(e.target)) audio.gesture();
},true);
// 直接引用研發C10的圖塊。座標為原圖像素，羊頭轉朝下以共用既有動畫。
const atlas={
 fence:[721,1321,402,68,-14,'0,8 10,0 34,0 40,15 362,15 366,0 392,0 402,8 402,58 396,67 365,67 361,50 41,50 37,67 6,67 0,58'],
 rock:[525,1450,61,72,-14,'5,23 18,12 37,13 38,3 47,0 52,9 50,18 56,28 60,55 47,67 22,70 4,60 0,48'],
 trough:[900,1624,103,183,-14,'7,8 23,1 80,1 96,8 96,25 102,30 102,150 96,155 96,176 83,182 18,182 7,176 7,156 1,150 1,30 7,25'],
 sheep:[738,1563,113,196,76,'46,1 76,4 98,18 109,40 108,87 112,111 101,148 89,157 86,179 76,192 49,195 31,184 27,163 11,155 1,124 4,88 1,52 14,17']
};
function cutout(name,cls){
 const [x,y,w,h,angle,polygon]=atlas[name];
 const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
 svg.setAttribute('class',cls);svg.setAttribute('viewBox','0 0 '+w+' '+h);
 svg.setAttribute('aria-hidden','true');
 if(name!=='sheep') svg.setAttribute('preserveAspectRatio','none');
 svg.style.clipPath='polygon('+polygon.split(' ').map(p=>{
   const [u,v]=p.split(',');return u/w*100+'% '+v/h*100+'%';
 }).join(',')+')';
 const img=document.createElementNS('http://www.w3.org/2000/svg','image');
 img.setAttribute('href',new URL('reverse.jpg',import.meta.url).href);
 img.setAttribute('width',1290);img.setAttribute('height',2796);
 img.setAttribute('transform','translate('+w/2+' '+h/2+') rotate('+angle+') translate('+(-x)+' '+(-y)+')');
 svg.append(img);return svg;
}
function picture(name,cls=''){
 if(atlas[name] && cls) return cutout(name,cls);
 if(name==='head-sheep'){
   const img=new Image();img.src=new URL('head-white.png',import.meta.url).href;img.alt='';return img;
 }
 const img=new Image();img.src=file(name);img.alt='';img.className=cls;return img;
}
function place(node,x,y,w,h){
 Object.assign(node.style,{left:x+'px',top:y+'px',width:w+'px',height:h+'px'});
}
function drawPen(pen,capacity){
 el('slots').replaceChildren();
 for(let i=0;i<capacity;i++){
   const slot=document.createElement('div');slot.className='slot';
   if(pen[i]){
     const img=picture('head-'+pen[i]);img.alt=names[pen[i]];slot.append(img);
   }
   el('slots').append(slot);
 }
}
function bindAnimal(b,a){
 let start=null,swiped=false;
 b.onpointerdown=e=>{
   if(e.button!==0 || !e.isPrimary) return;
   start={id:e.pointerId,x:e.clientX,y:e.clientY};swiped=false;
   b.setPointerCapture(e.pointerId);
 };
 b.onpointercancel=()=>{start=null;swiped=true;};
 function drag(e){
   if(!start || start.id!==e.pointerId) return;
   const dx=e.clientX-start.x,dy=e.clientY-start.y;
   const unit=geometry(session.read(),a).unit*el('game').getBoundingClientRect().width/540;
   const input=swipeDirection(a.dir,dx,dy,unit);
   if(input){
     start=null;swiped=true;audio.gesture();return tap(a,b,input);
   }
 }
 b.onpointermove=drag;
 b.onpointerup=e=>{
   if(!start || start.id!==e.pointerId) return;
   const distance=Math.hypot(e.clientX-start.x,e.clientY-start.y);
   drag(e);
   if(start && distance>8) swiped=true;
   start=null;
 };
 // 指標放開後通常仍會派發click，反向滑動也必須吃掉這次click。
 b.onclick=e=>{
   if(swiped && e?.detail!==0){swiped=false;return;}
   return tap(a,b);
 };
}
function drawBoard(s){
 const field=el('animals');
 // 撞擊更新單隻位置，保留其他按鈕的指標捕捉與待機相位。
 const kept=new Set(s.animals.map(a=>animalNodes.get(a)));
 for(const node of [...field.children]) if(node.dataset.id!=null && !kept.has(node)) node.remove();
 const bush=s.obstacles.find(a=>a.kind==='bush');
 el('bush').hidden=!bush;
 if(bush) animalNodes.set(bush,el('bush'));
 const walls=el('walls');
 if(s.obstacles.some(a=>!animalNodes.has(a))||!s.obstacles.length||bush){
   walls.replaceChildren();
   for(const a of s.obstacles){
     if(a===bush) continue;
     const g=geometry(s,a),node=picture(a.kind,'wall '+a.kind);
     place(node,g.x-g.w/2,g.y-g.h/2,g.w,g.h);
     animalNodes.set(a,node);walls.append(node);
   }
 }
 for(const a of s.animals){
   if(animalNodes.has(a)) continue;
   const b=document.createElement('button'),g=geometry(s,a);
   b.className='animal';b.dataset.id=a.id;
   if(running.has(a.id)) b.style.visibility='hidden';
   b.setAttribute('aria-label',names[a.kind]+'，朝'+directions[a.dir]);
   place(b,g.x-g.w/2,g.y-g.h/2,g.w,g.h);
   const sprite=picture(a.kind,'sprite');
   // 固定每隻的相位，入欄重繪不會讓整群動物重新起拍。
   sprite.style.setProperty('--period',(1880+a.id*137%290)+'ms');
   sprite.style.setProperty('--phase',-(a.id*743%2010)+'ms');
   sprite.style.width=g.width+'px';sprite.style.height=g.height+'px';
   sprite.style.setProperty('--angle',(g.angle-tilt)+'deg');
   animalNodes.set(a,b);
   b.append(sprite);bindAnimal(b,a);field.append(b);
 }
}
function drawTools(s){
 el('game').dataset.effect=String(busy);
 if(!busy) el('game').dataset.spraying='false';
 for(const b of buttons){
   const key=b.dataset.tool,locked=s.level<unlock[key];
   b.disabled=guidance.locked() || locked || busy || running.size>0 || !s.uses[key] || s.locked || s.status!=='playing' || (key==='shuffle' && s.animals.length<2);
   if(key==='add'){
     b.hidden=s.capacity>5;
     b.className=locked?'locked':'';
     b.setAttribute('aria-label',locked?'增加一格，關卡2解鎖':'免費增加一格，本關限用一次');
     continue;
   }
   b.className=locked?'locked':'';
   b.dataset.spent=String(!locked && !s.uses[key]);
   const bg=locked?'locked-tool':key==='shuffle'?'restart':key;
   const icon=locked?'lock':key==='shuffle'?'turn':key+'-icon';
   if(b.dataset.art!==bg){
     b.dataset.art=bg;b.style.backgroundImage='url("'+file(bg)+'")';
     b.replaceChildren();b.append(picture(icon),document.createElement('span'));
   }
   const label='關卡'+unlock[key];
   b.lastElementChild.textContent=locked?label:key==='shuffle'?'2000':s.uses[key];
   b.setAttribute('aria-label',(b.dataset.name||b.title)+'，'+(locked?label+'解鎖':'剩'+s.uses[key]+'次'));
 }
}
function render(){
 const s=session.read();
 el('level').textContent=s.level;
 drawBoard(s);drawPen(s.pen,s.capacity);
 guidance.changed(s);drawTools(s);
 if(s.locked) audio.stop('walk');
 if(!s.locked && releaseGate){releaseGate();releaseGate=null;}
 const show=!s.locked && s.status!=='playing';
 el('shade').hidden=!show;
 el('victory').hidden=true;el('resultArt').hidden=false;
 if(!show) return;
 const fail=s.status==='fail',final=s.level>=2;
 if(fail) audio.play('failure');
 el('shade').className=fail?'fail':'win';
 if(!fail) winTimer=setTimeout(()=>{
   el('shade').className='win gold';el('resultArt').hidden=true;el('victory').hidden=false;
 },960);
 el('resultArt').src=file(fail?'fail':'win');
 el('resultArt').alt=fail?'':'恭喜過關';
 el('outcome').textContent=fail?'獸欄滿了':'恭喜過關';
 el('summary').textContent=fail?'先讓一樣的動物配對':'';
 el('next').hidden=!fail && s.level===1 && autoNext;
 el('next').textContent=fail?'再試一次':final?'重新試玩':'下一關';
 if(!el('next').hidden) el('next').focus({preventScroll:true});
}
function reset(restart=false){
 round++;clearTimeout(nextTimer);clearTimeout(winTimer);guidance.reset(restart);
 for(const animation of activeEffects) animation.cancel();
 for(const sound of ['item_hint','item_refresh','item_skunk','item_space']) audio.stop(sound);
 running.clear();departures.clear();tail=Promise.resolve();
 if(releaseGate){releaseGate();releaseGate=null;}
 for(const node of el('motion').children) for(const anim of node.getAnimations()) anim.cancel();
 el('motion').replaceChildren();audio.stop('walk');busy=false;combo=0;lastPair=0;
}
function advance(){
 if(busy || session.read().locked) return;
 if(session.read().level>=2 && session.read().status==='clear') return replay();
 reset();session.advance();audio.enter();
}
function replay(){reset(true);session.replay();audio.enter();}
el('next').onclick=()=>{audio.play('click');advance();};
function fx(name,x,y,size,frames,duration,delay=0){
 const img=picture(name,'fx');place(img,x,y,size,size);el('motion').append(img);
 const animation=img.animate(frames,{duration,delay,fill:'both',easing:'ease-out'});
 const finished=animation.finished.then(()=>img.remove(),()=>img.remove());
 return finished;
}
const centered=(x,y,scale,deg=0)=>'translate(-50%,-50%) translate('+x+'px,'+y+'px) rotate('+deg+'deg) scale('+scale+')';
function burst(x,y){
 const ring=document.createElement('i');ring.className='halo';
 place(ring,x-50,y-50,100,100);el('motion').append(ring);
 ring.animate([{transform:'scale(.26)'},{transform:'scale(1)',opacity:1,offset:.58},
   {transform:'scale(1.35)',opacity:0}],{duration:480}).finished.then(()=>ring.remove(),()=>ring.remove());
 fx('glow',x,y,124,[{opacity:0},{opacity:1},{opacity:0}],450);
 for(let i=0;i<9;i++){
   const angle=2*Math.PI*i/9;
   fx(['star','hay','heart'][i%3],x,y,28,[
     {transform:centered(0,0,.4)},{transform:centered(42*Math.cos(angle),39*Math.sin(angle)-16,1,i*20),opacity:1},
     {transform:centered(72*Math.cos(angle),67*Math.sin(angle)-12,.6,i*33),opacity:0}],480+i*15);
 }
}
function merge(index){
 const now=performance.now();
 combo=Math.min(8,(now-lastPair<4500?combo:0)+1);lastPair=now;
 audio.play('merge');audio.play('merge_'+Math.min(combo,5));
 burst(slotX(index),slotY);
 if(session.read().level!==1 && combo===1) return;
 const praise=session.read().level===1?Math.min(7,combo+3):combo-1;
 const width=[0,112,112,204,204,166,189,276][praise];
 fx('combo'+praise,270,662,width,[{transform:centered(0,14,.4),opacity:0},
   {transform:centered(0,-5,1.05),opacity:1,offset:.29},{transform:centered(0,-16,1),opacity:1,offset:.7},
   {transform:centered(0,-38,.95),opacity:0}],930);
}
function trail(track,duration){
 const layer=el('motion');
 const bubble=picture('emoji'+(session.read().level===1?2:1+Math.floor(Math.random()*5)),'bubble');
 place(bubble,-24,-24,48,48);layer.append(bubble);
 const frames=track.map(({x,y,offset})=>({
   offset,transform:'translate('+Math.max(26,Math.min(514,x+9))+'px,'+(y-51)+'px)',
   opacity:Math.min(1,offset*12,(1-offset)*8)
 }));
 bubble.animate(frames,{duration}).finished.then(()=>bubble.remove(),()=>bubble.remove());
 let last=-1;
 for(const {x,y,offset} of track){
   if(offset-last<.04 || offset>.89) continue;
   last=offset;
   const dust=document.createElement('i'),size=10+Math.random()*12;
   dust.className='dust';place(dust,x-size/2,y-size/2,size,size);layer.append(dust);
   dust.animate([{transform:'scale(.4)',opacity:0},{transform:'scale(1)',opacity:.95,offset:.2},
     {transform:'translate('+(Math.random()*28-14)+'px,-15px) scale(1.4)',opacity:0}],
     {duration:320,delay:duration*offset,fill:'both'}).finished.then(()=>dust.remove(),()=>dust.remove());
 }
}
function canPlay(s){return loaded && !busy && !s.locked && s.status==='playing';}
async function tap(a,b,input='tap'){
 const s=projected(session.read());
 if(!canPlay(s)||running.has(a.id)||!s.animals.includes(a)) return;
 const action=plan(s,a,input),{hit}=action;
 if(!guidance.permits(a,action)) return;
 const token=round,g=geometry(s,a),slot=s.pen.length;
 running.add(a.id);guidance.activity();drawTools(s);
 // 各自跑到木門，只有最後入巢與消除要依序執行。碰撞先預留停格，動畫中禁止再次操作。
 const previous=tail;
 let release;
 if(!hit){
   departures.set(a.id,action);guidance.departing();
   fx('glow',g.x,g.y,76,[{transform:centered(0,0,.4),opacity:.95},
     {transform:centered(0,0,1.25),opacity:0}],270);
   tail=new Promise(resolve=>{release=resolve;});
 }
 const ghost=picture(a.kind,'ghost');
 place(ghost,-g.width/2,-g.height/2,g.width,g.height);
 b.style.visibility='hidden';el('motion').append(ghost);
 const trip=journey(s,a,action,slot),{impact}=trip;
 audio.play(a.kind==='bird'?'chicken':a.kind==='brown'?'pig':a.kind);
 if(running.size===1) audio.play('walk');
 const crash=hit && setTimeout(()=>{
   if(token!==round) return;
   if(running.size===1) audio.stop('walk');
   audio.play('crash');
   const [x,y]=impact;
   if(typeof hit.id==='number' && !running.has(hit.id) && session.read().animals.includes(hit)){
     const target=geometry(s,hit);
     fx('emoji3',target.x,target.y-34,54,[{opacity:0},{opacity:1,offset:.12},{opacity:1,offset:.8},{opacity:0}],620);
   }
   fx('orbit',x,y-34,88,[{opacity:1},{opacity:1,offset:.65},{opacity:0}],430);
   for(let k=0;k<3;k++){
     const orbit=Array.from({length:13},(_,j)=>{
       const phase=(j/6+k*2/3)*Math.PI;
       return {transform:centered(34*Math.cos(phase),12*Math.sin(phase),1,j*25),opacity:j===12?0:1};
     });
     fx('star',x,y-34,17,orbit,430);
   }
 },trip.impactTime);
 const run=part=>ghost.animate(part.frames,{duration:part.duration,fill:'forwards'}).finished;
 try{
   if(hit){
     session.commit(action);
     await run(trip);
     if(token!==round) return;
     const node=el('animals').querySelector('[data-id="'+a.id+'"]');
     if(node) node.style.visibility='';
     return;
   }
   const [road,entry]=splitTrip(trip);
   trail(road.track,road.duration);
   await Promise.all([run(road),previous]);
   if(token!==round) return;
   if(session.read().locked){
     await new Promise(resolve=>{releaseGate=resolve;});
     if(token===round) audio.play('walk');
   }
   if(token!==round) return;
   await run(entry);
   if(token!==round) return;
   ghost.remove();
   const current=session.read();
   const pair=current.pen.indexOf(a.kind);
   if(pair>=0){
     drawPen([...current.pen,a.kind],current.capacity);
     const nodes=el('slots').children;
     const delta=(slotX(slot)-slotX(pair))/2;
     const jobs=[pair,slot].map((index,j)=>nodes[index].firstElementChild.animate([
       {transform:j?'scale(.18)':'scale(1)'},{transform:'scale(1.08)',offset:.30},
       {transform:'translate('+(j?-delta:delta)+'px,-8px) scale(1.04)',offset:.82},
       {transform:'translate('+(j?-delta:delta)+'px,0) scale(.1)',opacity:0}],{duration:350,fill:'forwards'}).finished);
     await Promise.allSettled(jobs);if(token!==round) return;
     merge((pair+slot)/2);
   }
   departures.delete(a.id);
   session.commit(action);
   if(pair<0) el('slots').children[slot].firstElementChild.animate([
     {transform:'scale(.15)'},{transform:'scale(1.16)',offset:.52},{transform:'scale(1)'}],{duration:210});
 }catch(error){
   if(token===round) throw error;
 }finally{
   if(crash) clearTimeout(crash);
   ghost.remove();release?.();
   if(token===round){
     running.delete(a.id);
     if(!running.size) audio.stop('walk');
     drawTools(session.read());
     if(hit) guidance.blocked(hit,a.id);
     else if(session.read().pairs) guidance.pair();
     guidance.settled();
   }
 }
}
function seeded(seed){
 return ()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};
}
async function use(key){
 const s=session.read();if(guidance.locked()||!canPlay(s)||running.size||!s.uses[key]||s.level<unlock[key]) return;
 const token=round,seed=Math.floor(Math.random()*4294967296);
 const next=tool(s,key,seeded(seed));
 if(next===s) return;
 guidance.explain(key);
 busy=true;drawTools(s);audio.play('click');
 if(key==='restart'){
   reset();session.use(key);audio.enter();return;
 }
 if(key==='shuffle'){
   // 本次實機未按右下綠鈕，保留原有洗牌與短演出。
   audio.play('item_refresh');
   const tasks=[fx('tornado-icon',270,407,154,[{transform:centered(0,-60,.1)},
     {transform:centered(0,0,1.3,360)},{transform:centered(0,30,0,720)}],660)];
   for(const a of s.animals){
     const g=geometry(s,a),goal=geometry(next,next.animals.find(n=>n.id===a.id));
     const middle='translate('+(270-g.x)+'px,'+(405-g.y)+'px) rotate(135deg) scale(.35)';
     const end='translate('+(goal.x-g.x)+'px,'+(goal.y-g.y)+'px) rotate('+(goal.angle-g.angle)+'deg)';
     tasks.push(animalNodes.get(a).animate([{transform:'none'},{transform:middle},{transform:end}],
       {duration:600,fill:'forwards',easing:'ease-in-out'}).finished);
   }
   await Promise.allSettled(tasks);
   if(token!==round) return;
 }else{
   if(key==='add') el('add').hidden=true;
   if(key==='skunk') el('game').dataset.spraying='true';
   const index=await playEffect(key,s,next,{layer:el('motion'),picture,place,animalNodes,
     slots:el('slots'),stable:el('stable'),audio,active:activeEffects});
   if(token!==round) return;
   if(key==='ufo') merge(index);
 }
 busy=false;session.use(key,seeded(seed));
}
for(const b of buttons){
 const key=b.dataset.tool;
 b.onclick=()=>use(key);
}
window.addEventListener('message',e=>{
 if(e.source!==window.parent || e.data?.sp!=='lp') return;
 switch(e.data.cmd){
   case 'mute':setMute(true);break;
   case 'unmute':setMute(false);break;
   case 'resume':if(loaded) session.resume();break;
   case 'replay':if(loaded) replay();break;
   case 'start':audio.gesture();break;
 }
});
window.spStart=()=>{if(loaded) replay();audio.gesture();};
if(dry) window.__state=()=>{
 if(!loaded) return {status:'loading'};
 const s=session.read(),box=el('game').getBoundingClientRect();
 const pending=projected(s);
 const animals=s.animals.map(a=>{
   const g=geometry(s,a),{hit}=plan(pending,a);
   return {...a,blockedBy:hit?.id??null,canExit:!hit&&!running.has(a.id)&&pending.status==='playing',selector:'.animal[data-id="'+a.id+'"]',
     stageX:g.x,stageY:g.y,clientX:box.left+g.x*box.width/540,clientY:box.top+g.y*box.height/964};
 });
 return structuredClone({...s,animals,muted:audio.muted,animating:busy||running.size>0});
};
const assets=[...effectAssets,...kinds,...kinds.map(k=>'head-'+k),'win','fail','hand','meadow','nest','barn','sign','button',
 'add','badge','life','beam','glow','heart','hay','star',...['ufo','shuffle','restart','skunk'].flatMap(k=>[k,k+'-icon']),
 'bush','farmer','dialogue','arrow','orbit',...[1,2,3,4,5].map(i=>'emoji'+i),
 'lock','locked-tool','turn','coin','victory','tornado','tornado-icon',...[1,2,3,4,5,6,7].map(i=>'combo'+i)];
try{
 const images=assets.map(name=>picture(name));
 for(const name of ['reverse.jpg','tip-title.png','tip-farmer.png','tip-ground.png','tip-ok.png']){
   const img=new Image();img.src=new URL(name,import.meta.url).href;images.push(img);
 }
 await Promise.all([audio.ready,...images.map(img=>img.decode().catch(()=>{}))]);
 loaded=true;emit('ready');replay();
 el('game').inert=false;el('loading').hidden=true;
}catch(error){
 el('loading').className='error';el('loadText').textContent='載入失敗，請重新整理';
 throw error;
}
