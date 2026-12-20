export const uid=()=>crypto.randomUUID()
export const clamp=(x,a=0,b=1)=>Math.max(a,Math.min(b,x))
export const time=t=>{let n=Math.round(Math.max(0,t)*100);return [Math.floor(n/6000),Math.floor(n/100)%60,n%100].map(x=>('0'+x).slice(-2)).join(':').replace(/:(\d\d)$/,'.$1')}
export function project(){
 return {title:'未命名录屏',assets:[],clips:[],overlays:[],markers:[],captions:[],settings:{
  aspect:'适应',padding:6,radius:18,shadow:35,preset:1,chrome:'无',opening:'无',color:'#263647',
  cursor:'平滑',cursorType:'箭头',click:'涟漪扩散',clickColor:'#ff8455',cursorSize:1.25,hideIdle:true,
  auto:true,scale:1.6,transition:.7,system:1,mic:1,cameraSize:22,cameraX:85,cameraY:77,shape:'圆形',beauty:0,
  gain:1,duck:false,normal:false,capSize:5,capColor:'#ffffff',capHeight:88,capBG:62,
  cropX:0,cropY:0,cropW:100,cropH:100,fps:30,quality:1,codec:'avc',resolution:'1080p',tiltX:0,tiltY:0,tiltZ:0,perspective:1,
  snap:true,showWave:true,showThumb:true
 }}
}
export function newClip(asset){return {id:uid(),asset:asset.name,start:0,length:asset.duration,rate:1,volume:1}}
export const seconds=c=>c.freeze??c.length/c.rate
export function layout(p){
 let end=0
 return p.clips.map((c,i)=>{const start=end;end+=seconds(c);return {c,i,start,end}})
}
export const duration=p=>p.clips.reduce((t,c)=>t+seconds(c),0)
export function position(p,t){
 const a=layout(p),seg=a.find(s=>s.end>t)||a.at(-1)
 if(!seg)return null
 const {c,start}=seg
 return {...seg,source:c.start+(c.freeze?0:clamp((t-start)*c.rate,0,Math.max(0,c.length-.00001)))}
}
export function split(p,t){
 const {c,i,start,end}=position(p,t)
 if(t-start<.04||end-t<.04)return
 let next={...c,id:uid()}
 if(c.freeze){c.freeze=t-start;next.freeze=end-t}
 else{c.length=(t-start)*c.rate;next.start+=c.length;next.length=(end-t)*c.rate}
 p.clips.splice(i+1,0,next);return next
}
export function ripple(p,start,end,to){
 const delta=to-(end-start)
 const warp=t=>t<start?t:t>=end?t+delta:start+(t-start)*to/(end-start)
 for(const k of ['overlays','captions']){
  p[k]=p[k].map(o=>({...o,start:warp(o.start),end:warp(o.end)})).filter(o=>o.end-o.start>.015)
 }
 p.markers=p.markers.filter(t=>to||t<start||t>=end).map(warp)
}
// Inspector endpoints are in source seconds. A cut removes time at one edge.
// Speed changes stretch the entire interval and must remain a separate operation.
export function trim(p,id,edge,value){
 const seg=layout(p).find(seg=>seg.c.id===id)
 if(!seg||seg.c.freeze||!['in','out'].includes(edge)||!Number.isFinite(value))return false
 const {c,start,end}=seg,asset=p.assets.find(a=>a.name===c.asset)
 const oldIn=c.start,oldOut=c.start+c.length,min=Math.min(.02,c.length)
 const nextIn=edge==='in'?clamp(value,0,oldOut-min):oldIn
 const nextOut=edge==='out'?clamp(value,oldIn+min,asset.duration):oldOut
 const change=(edge==='in'?oldIn-nextIn:nextOut-oldOut)/c.rate
 if(Math.abs(change)<1e-8)return false
 c.start=nextIn;c.length=nextOut-nextIn
 if(change<0){
  if(edge==='in')ripple(p,start,start-change,0)
  else ripple(p,end+change,end,0)
 }else{
  const at=edge==='in'?start:end
  // Half-open intervals ending exactly at the insertion stay on the left.
  for(const o of [...p.captions,...p.overlays]){
   if(o.start>=at)o.start+=change
   if(o.end>at)o.end+=change
  }
  p.markers=p.markers.map(t=>t>=at?t+change:t)
 }
 return true
}
export function remove(p,id){
 const seg=layout(p).find(x=>x.c.id===id)
 if(seg){
  if(p.clips.length===1)throw Error('至少保留一个主轨片段')
  ripple(p,seg.start,seg.end,0);p.clips.splice(seg.i,1)
 }else for(const key of ['overlays','captions'])p[key]=p[key].filter(x=>x.id!==id)
}
export function speed(p,id,rate){
 const seg=layout(p).find(x=>x.c.id===id)
 if(!seg||seg.c.freeze)return
 seg.c.rate=clamp(rate,1,100)
 ripple(p,seg.start,seg.end,seconds(seg.c))
}
export function freeze(p,t,hold=1){
 const {c,i,source,end}=position(p,t)
 const splitOff=split(p,t)
 const index=splitOff?i+1:end-t<.04?i+1:i
 const still={...c,id:uid(),start:source,length:0,freeze:hold}
 ripple(p,splitOff?t:index===i+1?end:layout(p)[i].start,splitOff?t:index===i+1?end:layout(p)[i].start,hold)
 p.clips.splice(index,0,still);return still
}
export function projectedEvents(p){
 const all=[]
 for(const {start,c} of layout(p)){
  const track=p.assets.find(a=>a.name===c.asset)?.events||[]
  let seed=null
  for(const ev of track){
   if(ev[3]===4)continue
   if(ev[0]<c.start){seed=ev;continue}
   if(ev[0]>=c.start+c.length)break
   if(seed){all.push([start,seed[1],seed[2],seed[3]===3?3:0]);seed=null}
   all.push([start+(ev[0]-c.start)/c.rate,...ev.slice(1)])
  }
  if(seed)all.push([start,seed[1],seed[2],seed[3]===3?3:0])
  if(!track.length)all.push([start,0,0,3])
 }
 return all
}
export function planInput(p,fps=60){
 const s=p.settings
 return {duration:duration(p),events:projectedEvents(p),fps,scale:s.scale,transition:s.transition,hideIdle:s.hideIdle,
  auto:s.auto,cursor:s.cursor,manual:p.overlays.filter(o=>o.type==='缩放').map(o=>({start:o.start,end:o.end,x:o.x,y:o.y,scale:o.scale}))}
}
export function srt(items){
 function stamp(t){const n=Math.round(t*1000);return [Math.floor(n/3600000),Math.floor(n/60000)%60,Math.floor(n/1000)%60].map(x=>String(x).padStart(2,'0')).join(':')+','+String(n%1000).padStart(3,'0')}
 return items.slice().sort((a,b)=>a.start-b.start).map((c,i)=>[i+1,stamp(c.start)+' --> '+stamp(c.end),c.text,''].join('\n')).join('\n')
}
export function parseSrt(text,limit){
 const stamp=s=>s.split(/[:,.]/).reduce((sum,v,i)=>sum+Number(v)*[3600,60,1,.001][i],0)
 return text.replace(/^\uFEFF/,'').trim().split(/\r?\n\s*\r?\n/).flatMap(s=>{
  const m=s.match(/(\d+:\d{1,2}:\d{1,2}[.,]\d{3})\s*-->\s*(\d+:\d{1,2}:\d{1,2}[.,]\d{3})[^\n]*\n([\s\S]+)/)
  if(!m)return []
  const start=stamp(m[1]),end=Math.min(limit,stamp(m[2]))
  return end>start?[{id:uid(),type:'字幕',start,end,text:m[3].trim()}]:[]
 })
}
export function dimensions(p,res){
 const a=p.assets.find(a=>a.name===p.clips[0].asset),s=p.settings
 const [x,y]=s.aspect.split(':').map(Number),ratio=x&&y?x/y:(a.w*s.cropW)/(a.h*s.cropH)
 const major={'720p':1280,'1080p':1920,'1440p':2560,'4K':3840,'预览':1280}[res]||Math.max(a.w,a.h)
 return [Math.max(2,2*Math.round(major*Math.min(1,ratio)/2)),Math.max(2,2*Math.round(major/Math.max(1,ratio)/2))]
}
