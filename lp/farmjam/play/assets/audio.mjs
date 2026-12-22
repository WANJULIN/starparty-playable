// 先載入本機MP3，播放仍由首個手勢同步啟動。每份音檔只建一次，換關及重玩共用。
export function createAudio(){
 const pendingFiles=[];
 function clip(name){
   const sound=new Audio();
   sound.preload='auto';
   pendingFiles.push(fetch(new URL(name+'.mp3',import.meta.url)).then(async response=>{
     if(!response.ok) throw Error('讀不到音檔 '+name);
     sound.src=URL.createObjectURL(await response.blob());
   }).catch(()=>{}));   // 單一音檔沒載到就少那個聲音，遊戲照樣開始
   return sound;
 }
 const bgm=clip('bgm_level_normal');
 bgm.loop=true;
 const sounds=new Map(), voices=new Set();
 let touched=false, muted=false, pending=true;
 function get(name){
   if(!sounds.has(name)) sounds.set(name,clip('sound_'+name));
   return sounds.get(name);
 }
 for(const name of ['enter','pig','walk','merge','click','crash','success','failure',
   'cow','chicken','sheep','goat','duck','item_hint','item_refresh','item_skunk','item_space',
   'merge_1','merge_2','merge_3','merge_4','merge_5']) get(name);
 get('walk').loop=true;
 function play(name){
   if(!touched || muted || document.hidden) return;
   const sound=get(name);
   sound.currentTime=0;
   if(name.startsWith('merge_')){
     voices.add(sound);bgm.volume=.7;
     sound.onended=()=>{voices.delete(sound);if(!voices.size) bgm.volume=1;};
   }
   sound.play().catch(()=>sound.onended?.());
 }
 function stop(name){
   const sound=sounds.get(name);
   if(sound){sound.pause();sound.onended?.();}
 }
 function sync(){
   if(!touched || muted || document.hidden){
     bgm.pause();
     for(const k of sounds.keys()) stop(k);
   }else{
     if(bgm.paused) bgm.play().catch(()=>{});
     if(pending){pending=false;play('enter');}
   }
 }
 function gesture(){
   if(!touched || bgm.paused){touched=true;sync();}
 }
 function enter(){pending=true;sync();}
 function mute(value){muted=value;sync();}
 document.addEventListener('visibilitychange',sync);
 return {ready:Promise.all(pendingFiles),play,stop,enter,gesture,mute,get muted(){return muted;}};
}
