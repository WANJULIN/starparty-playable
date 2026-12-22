import {kinds,blocker,gateSetting,tool,move,unlock} from './game.mjs';
import {createSession} from './session.mjs';
import {geometry,journey,splitTrip,slotX,slotY,tilt,along} from './motion.mjs';
import {createAudio} from './audio.mjs';
import {effectAssets,playEffect} from './effects.mjs';

const el=id=>document.getElementById(id);
const file=name=>new URL(name+'.webp',import.meta.url).href;
const q=new URLSearchParams(location.search),dry=q.get('sp_track')==='dry';
const framed=window.parent!==window, autoNext=framed && q.get('gate')==='0';
const names={pig:'粉紅豬',brown:'棕色豬',bush:'草叢',bird:'紅雞',cow:'乳牛',sheep:'綿羊',goat:'山羊',duck:'綠鴨'};
const directions={N:'上',E:'右',S:'下',W:'左'};
const activeEffects=new Set();
const buttons=[...document.querySelectorAll('[data-tool]')];
const audio=createAudio();
let loaded=false,busy=false,round=0,nextTimer,hintTimer,winTimer,combo=0,lastPair=0,taught=0;
const running=new Set(),departures=new Set();
const animalNodes=new WeakMap();
let tail=Promise.resolve(),releaseGate;
function projected(s){
 for(const id of departures) s=move(s,id);
 return s;
}
function emit(event,data={}) {
 if(dry) console.log('[sp-play]',event,data);
 if(framed) window.parent.postMessage({sp:'playable',game:'farmjam',event,...data},'*');
 if(event==='clear'){
   audio.play('success');
   if(data.level===1 && autoNext) nextTimer=setTimeout(advance,1600);
 }
}
const session=createSession({emit,gate:gateSetting(q.get('gate')),framed,changed:render});
function resize(){el('game').style.transform='scale('+Math.min(innerWidth/540,innerHeight/964)+')';}
resize();window.addEventListener('resize',resize);
function setMute(value){
 audio.mute(value);
 el('sound').setAttribute('aria-pressed',String(value));
 el('sound').setAttribute('aria-label',value?'開啟音樂與音效':'關閉音樂與音效');
}
setMute(false);
el('sound').onclick=()=>{setMute(!audio.muted);audio.gesture();audio.play('click');};
el('game').addEventListener('click',e=>{if(!el('sound').contains(e.target)) audio.gesture();},true);
function picture(name,cls=''){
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
 b.onpointerup=e=>{
   if(!start || start.id!==e.pointerId) return;
   const dx=e.clientX-start.x,dy=e.clientY-start.y;
   start=null;
   if(Math.hypot(dx,dy)<10) return;
   swiped=true;
   if(along(a.dir,dx,dy)){audio.gesture();tap(a,b);}
 };
 // 指標放開後通常仍會派發click，反向滑動也必須吃掉這次click。
 b.onclick=e=>{
   if(swiped && e?.detail!==0){swiped=false;return;}
   return tap(a,b);
 };
}
function hideIntro(){
 el('intro').hidden=true;el('hand')?.remove();el('pulse')?.remove();
}
function drawBoard(s){
 const field=el('animals');
 // 其他動物入欄時保留原按鈕，避免正在滑動的指標失去捕捉。
 if(s.animals.every(a=>animalNodes.has(a))){
   const kept=new Set(s.animals.map(a=>animalNodes.get(a)));
   for(const node of [...field.children]) if(node.dataset.id!=null && !kept.has(node)) node.remove();
   return;
 }
 field.replaceChildren();
 el('bush').hidden=!s.obstacles.length;
 el('intro').hidden=true;
 for(const a of s.animals){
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
   // 影片21.7秒，右中豬先面向草叢，點下後轉頭往右跑。
   const turn=a.tutorial && a.x===3 && a.y===2 && a.kind==='pig';
   sprite.style.setProperty('--angle',(g.angle-tilt+(turn?180:0))+'deg');
   if(turn) b.setAttribute('aria-label',names[a.kind]+'，點擊後向右轉身');
   animalNodes.set(a,b);
   b.append(sprite);bindAnimal(b,a);field.append(b);
 }
 clearTimeout(hintTimer);el('hint').textContent='';
 if(s.level===1 && !taught && s.status==='playing'){
   const target=s.animals.find(a=>a.id===3);
   if(!target) return;
   el('intro').hidden=false;
   const g=geometry(s,target),hand=picture('hand');hand.id='hand';
   const pulse=document.createElement('i');pulse.id='pulse';pulse.className='pulse';
   place(pulse,g.x-32,g.y-32,64,64);field.append(pulse);
   hand.style.left=(g.x-12)+'px';hand.style.top=(g.y-8)+'px';field.append(hand);
 }
}
function drawTools(s){
 el('game').dataset.effect=String(busy);
 if(!busy) el('game').dataset.spraying='false';
 for(const b of buttons){
   const key=b.dataset.tool,locked=s.level<unlock[key];
   b.disabled=locked || busy || running.size>0 || !s.uses[key] || s.locked || s.status!=='playing' || (key==='shuffle' && s.animals.length<2);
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
   b.setAttribute('aria-label',b.title+'，'+(locked?label+'解鎖':'剩'+s.uses[key]+'次'));
 }
}
function render(){
 const s=session.read();
 el('level').textContent=s.level;
 drawBoard(s);drawPen(s.pen,s.capacity);drawTools(s);
 if(s.locked) audio.stop('walk');
 if(!s.locked && releaseGate){releaseGate();releaseGate=null;}
 const show=!s.locked && s.status!=='playing';
 el('shade').hidden=!show;
 el('victory').hidden=true;el('resultArt').hidden=false;
 if(!show) return;
 const fail=s.status==='fail',final=s.level===3;
 if(fail) audio.play('failure');
 el('shade').className=fail?'fail':'win';
 if(!fail) winTimer=setTimeout(()=>{
   el('shade').className='win gold';el('resultArt').hidden=true;el('victory').hidden=false;
 },960);
 el('resultArt').src=file(fail?'fail':'win');
 el('resultArt').alt=fail?'':'恭喜過關';
 el('outcome').textContent=fail?'快成功了':final?'三關全過！':'恭喜過關';
 el('summary').textContent=fail?'獸欄滿了，先配對相同動物':'';
 el('next').hidden=!fail && s.level===1 && autoNext;
 el('next').textContent=fail?'再試一次':final?'重新試玩':'下一關';
 if(!el('next').hidden) el('next').focus({preventScroll:true});
}
function reset(){
 round++;clearTimeout(nextTimer);clearTimeout(hintTimer);clearTimeout(winTimer);
 for(const animation of activeEffects) animation.cancel();
 for(const sound of ['item_hint','item_refresh','item_skunk','item_space']) audio.stop(sound);
 running.clear();departures.clear();tail=Promise.resolve();
 if(releaseGate){releaseGate();releaseGate=null;}
 for(const node of el('motion').children) for(const anim of node.getAnimations()) anim.cancel();
 el('motion').replaceChildren();audio.stop('walk');busy=false;combo=0;lastPair=0;taught=0;
}
function advance(){
 if(busy || session.read().locked) return;
 reset();session.advance();audio.enter();
}
function replay(){reset();session.replay();audio.enter();}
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
async function tap(a,b){
 const s=projected(session.read());
 if(!canPlay(s)||running.has(a.id)||!s.animals.includes(a)) return;
 const token=round,hit=blocker(s.animals,a),g=geometry(s,a),slot=s.pen.length;
 running.add(a.id);drawTools(s);
 // 各自跑到木門，只有最後入巢與消除要依序執行。撞回的動物仍占原格。
 const previous=tail;
 let release;
 if(!hit){
   departures.add(a.id);taught++;hideIntro();
   clearTimeout(hintTimer);el('hint').textContent='';
   fx('glow',g.x,g.y,76,[{transform:centered(0,0,.4),opacity:.95},
     {transform:centered(0,0,1.25),opacity:0}],270);
   tail=new Promise(resolve=>{release=resolve;});
 }
 const ghost=picture(a.kind,'ghost');
 place(ghost,-g.width/2,-g.height/2,g.width,g.height);
 b.style.visibility='hidden';el('motion').append(ghost);
 const trip=journey(s,a,hit,slot),{duration,impact}=trip;
 audio.play(a.kind==='bird'?'chicken':a.kind==='brown'?'pig':a.kind);
 if(running.size===1) audio.play('walk');
 const crash=hit && setTimeout(()=>{
   if(token!==round) return;
   if(running.size===1) audio.stop('walk');
   audio.play('crash');
   const [x,y]=impact;
   fx('orbit',x,y-34,88,[{opacity:1},{opacity:1,offset:.65},{opacity:0}],430);
   for(let k=0;k<3;k++){
     const orbit=Array.from({length:13},(_,j)=>{
       const phase=(j/6+k*2/3)*Math.PI;
       return {transform:centered(34*Math.cos(phase),12*Math.sin(phase),1,j*25),opacity:j===12?0:1};
     });
     fx('star',x,y-34,17,orbit,430);
   }
 },duration*.38);
 const run=part=>ghost.animate(part.frames,{duration:part.duration,fill:'forwards'}).finished;
 try{
   if(hit){
     await run(trip);
     if(token!==round) return;
     const node=el('animals').querySelector('[data-id="'+a.id+'"]');
     if(node) node.style.visibility='';
     clearTimeout(hintTimer);
     el('hint').textContent='前面被擋住了，先移開'+names[hit.kind];
     hintTimer=setTimeout(()=>el('hint').textContent='',1450);return;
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
   session.tap(a.id);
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
   }
 }
}
function seeded(seed){
 return ()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};
}
async function use(key){
 const s=session.read();if(!canPlay(s)||running.size||!s.uses[key]||s.level<unlock[key]) return;
 const token=round,seed=Math.floor(Math.random()*4294967296);
 const next=tool(s,key,seeded(seed));
 if(next===s) return;
 busy=true;drawTools(s);audio.play('click');
 if(key==='restart'){
   reset();session.use(key);audio.enter();return;
 }
 taught=2;hideIntro();el('hint').textContent='';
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
   const g=geometry(s,a),hit=blocker(pending.animals,a);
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
 await Promise.all([audio.ready,...images.map(img=>img.decode().catch(()=>{}))]);
 loaded=true;emit('ready');replay();
 el('game').inert=false;el('loading').hidden=true;
}catch(error){
 el('loading').className='error';el('loadText').textContent='載入失敗，請重新整理';
 throw error;
}
