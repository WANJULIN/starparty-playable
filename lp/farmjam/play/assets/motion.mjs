import {vectors,shape,gap} from './game.mjs';
export const angles={S:0,W:90,N:180,E:-90};
export const slotX=i=>90+60*i, slotY=767;
export const tilt=14;
const rad=tilt*Math.PI/180,c=Math.cos(rad),sn=Math.sin(rad);
const rotate=(x,y)=>[c*x-sn*y,sn*x+c*y];
export function stage(x,y){
 const [u,v]=rotate(x,y);
 return [270+u,386+v];
}
export function swipeDirection(dir,dx,dy,unit){
 const [u,v]=rotate(...vectors[dir]),projection=dx*u+dy*v;
 if(Math.abs(projection)<=Math.max(8,unit*.17)) return null;
 return projection>0?'forward':'back';
}
export function geometry(s,a){
 const dx=348/s.cols,dy=322/s.rows,[w,h]=shape(a);
 const sideways=!!vectors[a.dir][0];
 const u=(a.x+w/2-s.cols/2)*dx,v=(a.y+h/2-s.rows/2)*dy;
 const [x,y]=stage(u,v);
 const width=(sideways?h*dy:w*dx)*.96,height=(sideways?w*dx:h*dy)*.96;
 // 白羊的SVG裁切遮罩需與取圖框等比例，按鈕仍用整個格位。
 const spriteWidth=a.kind==='sheep'?Math.min(width,height*113/196):width;
 return {x,y,u,v,w:sideways?height:width,h:sideways?width:height,width:spriteWidth,height,
   unit:sideways?dx:dy,angle:angles[a.dir]+tilt};
}
const pose=(x,y,angle,scale=1)=>'translate('+x+'px,'+y+'px) rotate('+angle+'deg) scale('+scale+')';
// 轉身併入同一條動畫時間軸，入欄排隊與重播取消仍由原流程處理。
export function journey(state,original,action,slot){
 const {animal:a,hit}=action;
 const trip=travel(state,a,hit,slot);
 if(original.dir===a.dir) return trip;
 const {x,y,angle}=geometry(state,a);
 const turn=205,duration=trip.duration+turn;
 for(const list of [trip.frames,trip.track||[]]){
   for(const f of list) f.offset=(turn+f.offset*trip.duration)/duration;
 }
 trip.frames.unshift({transform:pose(x,y,angle-180),offset:0},
   {transform:pose(x,y-3,angle-90,.82),offset:turn*.5/duration});
 if(trip.track){
   trip.track.unshift({x,y,offset:0},{x,y:y-3,offset:turn*.5/duration});
   trip.roadIndex+=2;
 }else trip.impactTime+=turn;
 return {...trip,duration};
}
function travel(state,a,hit,slot){
 const {x,y,u,v,angle,height}=geometry(state,a),[dx,dy]=vectors[a.dir];
 if(hit){
   const dist=gap(a,hit)*(dx?348/state.cols:322/state.rows);
   const [tx,ty]=stage(u+dx*dist,v+dy*dist);
   const [ix,iy]=stage(u+dx*(dist+5),v+dy*(dist+5));
   const impactTime=125+dist*1.5,duration=impactTime+430;
   return {duration,impactTime,impact:[tx,ty],frames:[{transform:pose(x,y,angle),offset:0},
     {transform:pose(ix,iy,angle,.94),offset:impactTime/duration},
     {transform:pose(tx,ty-4,angle+6),offset:(impactTime+92)/duration},
     {transform:pose(tx,ty,angle+90,.83),offset:(impactTime+260)/duration},
     {transform:pose(tx,ty,angle+180),offset:1}]};
 }
 const side=dx<0?-202:dx>0?202:u<=0?-202:202;
 const points=[[x,y,1]];
 const small=state.level===1?.96:Math.min(.96,76/height);
 if(dy<0) points.push([...stage(u,-190),small],[...stage(side,-190),small]);
 if(dx) points.push([...stage(side,v),small]);
 points.push([...stage(dy>0?u:side,185),small],[...stage(0,185),small],
   [...stage(0,222),small],[...stage(0,324),small],[slotX(slot),slotY,Math.min(.95,60/height)]);
 const frames=[{transform:pose(x,y,angle),offset:0}],track=[{x,y,offset:0}];
 let time=0,heading=angle,roadIndex;
 for(let j=1;j<points.length;j++){
   if(j===points.length-1) roadIndex=frames.length-1;
   const [px,py,ps]=points[j-1],[nx,ny,ns]=points[j];
   const distance=Math.hypot(nx-px,ny-py);
   if(distance<.01) continue;
   const target=Math.atan2(py-ny,px-nx)*180/Math.PI+90;
   const turn=((target-heading+540)%360+360)%360-180;
   if(Math.abs(turn)>1){
     heading+=turn;time+=32;
     frames.push({transform:pose(px,py,heading,ps),offset:time});
     track.push({x:px,y:py,offset:time});
   }
   const steps=Math.max(2,2*Math.round(distance/100));
   for(let n=1;n<=steps;n++){
     const f=n/steps,bounce=n%2;
     time+=distance/steps;
     const ax=px+(nx-px)*f,ay=py+(ny-py)*f-bounce*4;
     frames.push({transform:pose(ax,ay,heading+bounce*2,(ps+(ns-ps)*f)*(1+bounce*.035)),offset:time});
     track.push({x:ax,y:ay,offset:time});
   }
 }
 // 直式20.4至22.0秒的左豬、21.4至22.4秒的下豬，依路長插值。
 const roadTime=frames[roadIndex].offset;
 const duration=Math.round(state.level===1?640+roadTime*1.37:Math.min(900,560+time*.255));
 for(const frame of [...frames,...track]){
   const t=frame.offset;
   frame.offset=state.level!==1?t/time:t<=roadTime
     ?t/roadTime*(duration-145)/duration
     :1-(time-t)/(time-roadTime)*145/duration;
 }
 return {frames,track,roadIndex,duration};
}

// 在土路末端銜接獸欄。前一對仍在消除時可在此等待，不讓動物停在別人的巢上。
export function splitTrip({frames,track,roadIndex,duration}){
 const split=frames[roadIndex].offset;
 const part=(items,first)=>items.slice(first?0:roadIndex,first?roadIndex+1:undefined)
   .map(pt=>({...pt,offset:first?pt.offset/split:(pt.offset-split)/(1-split)}));
 return [true,false].map(first=>({frames:part(frames,first),track:part(track,first),
   duration:duration*(first?split:1-split)}));
}
