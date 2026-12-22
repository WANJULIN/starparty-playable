import {geometry,slotX,slotY,tilt} from './motion.mjs';

const series=(name,count)=>Array.from({length:count},(_,i)=>name+i);
const poses=series('pose',6),clouds=series('vapour',5),wind=series('gust',8);
export const effectAssets=['saucer','slot_expansion_frame','tornado_entry_arcs','ufo_lock_arrow',
 'ufo_ground_circle','ufo_ground_capsule','ufo_capture_beam','ufo_target_long','ufo_target_round',
 'skunk_target_long','skunk_target_round',...poses,...clouds,...wind];

const point=(x,y,scale=1,angle=0,opacity=1)=>({
 transform:'translate('+x+'px,'+y+'px) rotate('+angle+'deg) scale('+scale+')',opacity
});
const at=(ms,frame)=>({...frame,ms});
const clamp=(x,min,max)=>Math.max(min,Math.min(max,x));

// 一次道具使用共享同一條時間軸。延遲音效和畫面一起取消，重玩不留舊回呼。
export function playEffect(key,s,next,{layer,picture,place,animalNodes,slots,stable,audio,active}){
 const jobs=[];
 function play(node,frames,delay=0,remove=false,then){
   const duration=frames.at(-1).ms;
   const animation=node.animate(frames.map(({ms,...f})=>({...f,offset:ms/duration})),
     {duration,delay,fill:'both'});
   active.add(animation);
   const job=animation.finished.then(()=>then?.(),()=>{}).finally(()=>{
     active.delete(animation);
     if(remove) node.remove();
   });
   jobs.push(job);
 }
 function draw(name,w,h,frames,delay=0){
   const node=picture(name,'prop');
   place(node,-w/2,-h/2,w,h);layer.append(node);
   play(node,frames,delay,true);
 }
 function cue(ms,fn){
   const node=document.createElement('i');layer.append(node);
   play(node,[at(0,{opacity:0}),at(ms,{opacity:0})],0,true,fn);
 }
 function flash(name,x,y,size,delay,duration=290){
   draw(name,size,size,[at(0,point(x,y,.26,0,0)),at(duration*.32,point(x,y)),
     at(duration,point(x,y,1.36,0,0))],delay);
 }
 // 只在指定時段顯示該去背格，透明頭尾避免延遲中的畫格提前露出。
 function frame(name,w,h,start,end,from,to,fade=14){
   const d=end-start,f=Math.min(fade,d*.38);
   draw(name,w,h,[at(0,{...from,opacity:0}),at(f,from),at(d-f,to),at(d,{...to,opacity:0})],start);
 }
 const targets=s.animals.filter(a=>!next.animals.some(n=>n.id===a.id));
 const penIndex=s.pen.findIndex(k=>!next.pen.includes(k));
 const targetShape=g=>g.height>g.width*1.3?'long':'round';
 const angle=g=>g.angle-90;
 const moveAnimal=(a,frames)=>play(animalNodes.get(a),frames);
 const still=point(0,0,1,tilt);

 function expand(){
   audio.play('item_space');
   const x=slotX(5);
   const label=document.createElement('span');
   label.className='slot-gain';label.textContent='+1格';
   place(label,x-54,slotY-88,108,42);layer.append(label);
   play(label,[at(0,point(0,15,.48,-9,0)),at(140,point(0,0,1.08,-9)),
     at(390,point(0,-2,1,-9)),at(550,point(0,-14,.95,-9,0))],0,true);
   draw('slot_expansion_frame',89,89,[at(0,point(x,slotY,.63,0,0)),
     at(140,point(x,slotY,1.15)),at(315,point(x,slotY,.91)),at(550,point(x,slotY,1.07,0,0))]);
   flash('glow',x,slotY,118,50,460);
   for(let i=0;i<6;i++){
     const r=i*Math.PI/3;
     draw('star',23,23,[at(0,point(x,slotY,.2,0,0)),at(125,point(x+32*Math.cos(r),slotY+32*Math.sin(r))),
       at(385,point(x+54*Math.cos(r),slotY+54*Math.sin(r),.45,125,0))],110);
   }
 }

 function capture(){
   // 春7關3.7～5.5秒。一對都在場上時依秋25關1.5～3.9秒連抓兩次。
   const route=[];
   targets.forEach((a,i)=>{
     const g=geometry(s,a),long=targetShape(g)==='long',x=g.x,y=g.y;
     const top=Math.max(98,y-136),t=535+i*950;
     const width=long?g.height*1.18:g.width*1.25;
     draw('ufo_lock_arrow',32,24,[at(0,point(x,y-66,.2,0,0)),at(120,point(x,y-56)),
       at(t-80,point(x,y-68)),at(t,point(x,y-52,.9,0,0))]);
     draw('ufo_target_'+targetShape(g),long?width*1.14:width,width,[at(0,point(x,y,.6,angle(g),0)),
       at(120,point(x,y,1,angle(g))),at(t,point(x,y,1,angle(g),0))]);
     if(!i) route.push(at(120,point(646,top-54,.38,-52,0)),at(285,point(x+(540-x)*.58,top-30,.62,-25)));
     route.push(at(t-45,point(x,top,1,25+i*95)),at(t+500,point(x,top,1,90+i*95)));
     draw(long?'ufo_ground_capsule':'ufo_ground_circle',width,long?width/2:width,
       [at(0,point(x,y,.55,angle(g),0)),at(65,point(x,y,1,angle(g))),
        at(400,point(x,y,1,angle(g))),at(510,point(x,y,1.12,angle(g),0))],t);
     draw('ufo_capture_beam',width+13,y-top+6,[at(0,point(x,(y+top)/2,.82,0,0)),
       at(65,point(x,(y+top)/2,1,0,.87)),at(395,point(x,(y+top)/2,1,0,.84)),
       at(515,point(x,(y+top)/2,1,0,0))],t);
     moveAnimal(a,[at(0,still),at(t,still),at(t+125,point(0,-9,.87,tilt+8)),
       at(t+355,point(0,(top-y)*.74,.45,tilt+25,.7)),at(t+450,point(0,top-y,.12,tilt+55,0))]);
     const index=s.pen.length+i,dx=slotX(index);
     draw('head-'+a.kind,62,62,[at(0,point(x,top,.2,-28,0)),at(85,point(x,top+17,.96,-14)),
       at(170,point(x+(dx-x)*.28,top+64,1.04,-7)),at(420,point(dx,slotY-8,1.09)),
       at(475,point(dx,slotY)),at(460+(targets.length-i-1)*950+115,point(dx,slotY)),
       at(460+(targets.length-i-1)*950+270,point(slotX(mergeIndex),slotY,.22,0,0))],t+490);
     if(i===targets.length-1){
       route.push(at(t+635,point(x*.74,top-22,.84,125+i*95)),at(t+820,point(-103,top-92,.32,165+i*95,0)));
       if(penIndex>=0) play(slots.children[penIndex].firstElementChild,[
         at(0,point(0,0)),at(t+1065,point(0,0)),at(t+1220,point(slotX(mergeIndex)-slotX(penIndex),0,.2,0,0))]);
     }
   });
   draw('saucer',146,138,route);
   cue(530,()=>audio.play('item_hint'));
 }

 function spray(){
   // 夏30關4.1～6.2秒，先退出獸欄、跳出、閉眼，再噴氣。
   play(stable,[at(0,point(0,0)),at(240,point(0,153)),at(1640,point(0,153)),at(2050,point(0,0))]);
   for(let i=0;i<8;i++){
     const a=i*Math.PI/4;
     draw('glow',99,99,[at(0,point(131,755,.45,0,0)),at(85,point(131+52*Math.cos(a),726+46*Math.sin(a))),
       at(285,point(131+97*Math.cos(a),709+73*Math.sin(a),.62,0,0))]);
   }
   const cuts=[50,345,535,754,928,1075,1820];
   for(let i=0;i<poses.length;i++){
     const start=cuts[i],end=cuts[i+1];
     frame(poses[i],192,370,start,end+32,point(135,i===0?808:697,1,i===0?-9:0),
       point(135,i===0?695:i===5?724:701,1,i===5?5:0),32);
   }
   cue(1200,()=>audio.play('item_skunk'));
   for(let i=0;i<clouds.length;i++){
     frame(clouds[i],456,626,1090+34*i,1150+34*i,point(235,402-i*12,1),point(235,395-i*12,1),25);
   }
   for(let i=0;i<12;i++){
     const x=68+(i*167)%410,y=226+i*31;
     draw('skunk_target_round',156,156,[at(0,point(141,656,.25,0,0)),
       at(150,point(x,y,1,0,.76)),at(380,point(x+25,y-68,1.53,0,.46)),
       at(610,point(x+56,y-152,1.92,0,0))],1120+i*11);
   }
   targets.forEach((a,i)=>{
     const g=geometry(s,a),t=1270+i*14;
     const x=g.x,y=g.y,dx=(x-125)*.68+55;
     draw('skunk_target_'+targetShape(g),g.height*1.45,g.height*1.45,[
       at(0,point(x,y,.7,angle(g),0)),at(105,point(x,y,1,angle(g))),
       at(770,point(x,y,1.14,angle(g),0))],425);
     draw('emoji4',42,42,[at(0,point(x,y-38,.1,0,0)),at(125,point(x,y-49)),
       at(610,point(x,y-52)),at(750,point(x,y-53,.6,0,0))],425);
     flash('star',x,y,36,t);
     moveAnimal(a,[at(0,still),at(t,still),at(t+95,point(12,-38,1.04,tilt+38)),
       at(t+355,point(dx*.67,-y*.67,.88,tilt+246)),at(t+680,point(dx,-y-104,.58,tilt+428,0))]);
   });
   if(penIndex>=0) play(slots.children[penIndex].firstElementChild,
     [at(0,point(0,0)),at(1260,point(0,0)),at(1500,point(0,-36,.2,35,0))]);
 }

 function sweep(){
   audio.play('item_refresh');
   // 秋25關4.55～6.35秒。風眼沿右上到左下移動，入風、落地依格位錯開。
   const eye=t=>[270-(t-899)*.61,363+(t-899)*.49];
   for(let i=0;i<3;i++){
     draw('tornado_entry_arcs',490,170,[at(0,point(640,105+i*56,.8,-12,0)),
       at(175,point(345,128+i*68,1,5)),at(450,point(66,163+i*83,1.16,16,0))],i*43);
   }
   for(const a of s.animals){
     const dest=next.animals.find(n=>n.id===a.id);
     const g=geometry(s,a),goal=geometry(next,dest);
     const t=clamp(618+(g.y-g.x-100)*.81,275,985);
     const end=Math.max(t+485,clamp(1520+(goal.y-goal.x-100)*.73,1260,1830));
     const frames=[at(0,still),at(t,still)];
     for(let i=0;i<10;i++){
       const time=t+100+(end-t-445)*i/9;
       const [x,y]=eye(time),r=a.id*2.4+i*.84;
       frames.push(at(time,point(x-g.x+79*Math.cos(r),y-g.y+54*Math.sin(r),
         .61+.14*Math.sin(r),tilt+i*43)));
     }
     const x=goal.x-g.x,y=goal.y-g.y,rot=tilt+goal.angle-g.angle+360;
     frames.push(at(end-112,point(x,y-26,1.06,rot-14)),at(end-61,point(x,y+3,.94,rot)),at(end,point(x,y,1,rot)));
     moveAnimal(a,frames);
   }
   for(let i=0;i<25;i++){
     const t=224+i*50;
     frame(wind[i%wind.length],666,666,t,t+94,
       point(...eye(t),1,-4),point(...eye(t+94),1,5),42);
   }
 }

 const mergeIndex=penIndex<0?s.pen.length+.5:(penIndex+s.pen.length)/2;
 if(key==='add') expand();
 else if(key==='ufo') capture();
 else if(key==='skunk') spray();
 else sweep();
 return Promise.all(jobs).then(()=>mergeIndex);
}
