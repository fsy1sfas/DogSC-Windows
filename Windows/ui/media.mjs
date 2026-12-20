import {Input,CustomSource,ALL_FORMATS,CanvasSink,AudioBufferSink,Output,Mp4OutputFormat,CanvasSource,AudioBufferSource,StreamTarget} from '../node_modules/mediabunny/dist/bundles/mediabunny.min.mjs'
import {clamp,layout,duration,position,dimensions,planInput} from './model.mjs'
import {makeRenderer} from './render.mjs'
const call=(...args)=>host.call(...args)
const wait=(el,event,ms=15000)=>new Promise((resolve,reject)=>{
 const timer=setTimeout(()=>bad('素材载入超时'),ms)
 function dispose(){clearTimeout(timer);el.removeEventListener(event,ok);el.removeEventListener('error',bad)}
 function ok(){dispose();resolve()}
 function bad(e){dispose();reject(Error(typeof e==='string'?e:'无法解码该素材，请检查视频格式'))}
 el.addEventListener(event,ok);el.addEventListener('error',bad)
})
export async function loadMedia(file){
 const tag=/\.(png|jpg|jpeg|gif|webp)$/i.test(file.name)?'img':/\.(m4a|wav|ogg|mp3|flac)$/i.test(file.name)?'audio':'video'
 const el=document.createElement(tag),obj={el,file,tag}
 if(tag==='img'){
  el.src=file.url;await el.decode();obj.thumb=el.src
  return {...obj,w:el.naturalWidth,h:el.naturalHeight}
 }
 el.preload='auto';el.muted=true
 const loaded=wait(el,'loadeddata');el.src=file.url;await loaded
 const input=obj.input=new Input({source:new CustomSource({getSize:()=>file.bytes,read:(a,b)=>call('read',file.id,a,b),prefetchProfile:'fileSystem'}),formats:ALL_FORMATS})
 obj.duration=Number.isFinite(el.duration)?el.duration:await input.computeDuration()
 if(!Number.isFinite(obj.duration)||obj.duration<=0)throw Error('素材时长无效')
 if(tag==='video'){
  obj.w=el.videoWidth;obj.h=el.videoHeight
  const track=await input.getPrimaryVideoTrack()
  if(!track||!await track.canDecode())throw Error('当前系统不支持这个视频的解码器')
  obj.track=track;obj.sink=new CanvasSink(track,{poolSize:3,alpha:true})
  const c=document.createElement('canvas');c.width=352;c.height=198
  c.getContext('2d').drawImage(el,0,0,c.width,c.height)
  obj.thumb=c.toDataURL('image/jpeg',.8)
 }
 const audio=await input.getPrimaryAudioTrack()
 if(audio){obj.audio=new AudioBufferSink(audio);obj.audioTrack=audio}
 return obj
}
export async function filmstrip(rec){
 if(!rec.track)return
 const n=clamp(Math.ceil(rec.duration/1.5),4,48)
 const c=document.createElement('canvas');c.width=n*104;c.height=58
 const sink=new CanvasSink(rec.track,{width:104,height:58,fit:'cover',poolSize:2})
 let i=0
 for await(const f of sink.canvasesAtTimestamps(Array.from({length:n},(_,k)=>(k+.3)*rec.duration/n))){
  if(f)c.getContext('2d').drawImage(f.canvas,i*104,0,104,58)
  i++
 }
 rec.strip=c.toDataURL('image/jpeg',.75)
}
export async function waveform(rec){
 if(!rec.audio)return
 const bins=rec.wave=new Float32Array(1200)
 const limit=Math.min(600,rec.duration)
 for await(const item of rec.audio.buffers(0,limit)){
  const b=item.buffer, c=b.getChannelData(0)
  for(let i=0;i<c.length;i+=24){
   const ix=Math.floor((item.timestamp+i/b.sampleRate)/rec.duration*bins.length)
   if(ix>=0&&ix<bins.length)bins[ix]=Math.max(bins[ix],Math.abs(c[i]))
  }
 }
}
export function disposeMedia(media){
 for(const m of media.values()){m.el.pause?.();m.el.removeAttribute('src');m.el.load?.();m.input?.dispose()}
 media.clear()
}
export async function getPlan(p,fps=60){
 const req=planInput(p,fps), plan=await call('plan',req)
 let visible=false,j=0;plan.visible=new Uint8Array(plan.count)
 for(let i=0;i<plan.count;i++){
  while(j<req.events.length&&req.events[j][0]<=i/fps)visible=req.events[j++][3]!==3
  plan.visible[i]=+visible
 }
 return plan
}
function companions(p,t){
 const {c,source}=position(p,t),a=p.assets.find(a=>a.name===c.asset),s=p.settings
 const list=[[a.name,source,c.freeze?0:c.rate,c.volume*s.gain]]
 if(a.camera)list.push([a.camera,source,c.freeze?0:c.rate,0])
 if(a.system)list.push([a.system,source,c.freeze?0:c.rate,s.system*c.volume])
 if(a.mic)list.push([a.mic,source,c.freeze?0:c.rate,s.mic*c.volume])
 for(const o of p.overlays)if(o.asset&&o.start<=t&&t<o.end&&['声音','画中画'].includes(o.type))
  list.push([o.asset,t-o.start+(o.offset||0),1,o.volume??1])
 return list
}
export function sync(p,media,t,playing,force=false){
 const live=new Set()
 for(const [key,offset,rate,gain] of companions(p,t)){
  const rec=media.get(key);if(!rec)continue
  const el=rec.el
  if(offset>=rec.duration&&rec.tag==='audio')continue
  live.add(key)
  el.volume=clamp(gain);el.muted=!gain||!rate||rate>16
  el.playbackRate=clamp(rate,1,16)
  const target=clamp(offset,0,Math.max(0,rec.duration-.003))
  if(force||Math.abs(el.currentTime-target)>(playing&&rate<=16?.115:.005))el.currentTime=target
  if(playing&&rate>0&&rate<=16&&offset<rec.duration){if(el.paused)el.play().catch(()=>{})}
  else if(!el.paused)el.pause()
 }
 for(const [name,m] of media)if(!live.has(name)&&m.el.pause&&!m.el.paused)m.el.pause()
}
export function tracks(p,media){
 const items=[]
 for(const {c,start,end} of layout(p)){
  if(c.freeze)continue
  const a=p.assets.find(a=>a.name===c.asset),s=p.settings
  for(const [key,gain,voice] of [[a.name,s.gain,false],[a.mic,s.mic,true],[a.system,s.system,false]]){
   const rec=media.get(key)
   if(rec?.audio&&c.volume*gain>0)items.push({start,end,offset:c.start,rate:c.rate,gain:c.volume*gain,rec,voice})
  }
 }
 for(const o of p.overlays){
  const rec=media.get(o.asset)
  if(rec?.audio&&o.volume>0)items.push({start:o.start,end:o.end,offset:o.offset||0,rate:1,gain:o.volume,rec,fade:o.fade})
 }
 return items
}
const sr=48000
export async function mix(items,s,t,dt){
 const n=Math.round(dt*sr),buf=new AudioBuffer({length:n,sampleRate:sr,numberOfChannels:2})
 const l=buf.getChannelData(0),r=buf.getChannelData(1),voice=new Float32Array(n)
 for(const a of items.filter(x=>x.start<t+dt&&x.end>t).sort((a,b)=>Number(!!b.voice)-Number(!!a.voice))){
  const from=Math.max(t,a.start),to=Math.min(t+dt,a.end)
  const srcStart=a.offset+(from-a.start)*a.rate,srcEnd=a.offset+(to-a.start)*a.rate
  if(srcStart>=a.rec.duration)continue
  for await(const b of a.rec.audio.buffers(Math.max(0,srcStart-.05),Math.min(a.rec.duration,srcEnd+.01))){
   const x=b.buffer.getChannelData(0), y=b.buffer.numberOfChannels>1?b.buffer.getChannelData(1):x,rate=b.buffer.sampleRate
   const first=Math.max(0,Math.round((from-t)*sr),Math.ceil((a.start+(b.timestamp-a.offset)/a.rate-t)*sr-1e-5))
   const last=Math.min(n,Math.round((to-t)*sr),Math.ceil((a.start+(b.timestamp+x.length/rate-a.offset)/a.rate-t)*sr-1e-5))
   for(let i=first;i<last;i++){
    const at=t+i/sr, off=clamp((a.offset+(at-a.start)*a.rate-b.timestamp)*rate,0,x.length-1)
    const k=Math.floor(off),f=off-k,k2=Math.min(x.length-1,k+1)
    const g=a.gain*(a.fade?clamp(Math.min(at-a.start,a.end-at)*5):1)
    const left=g*(x[k]*(1-f)+x[k2]*f),right=g*(y[k]*(1-f)+y[k2]*f)
    if(a.voice)voice[i]=Math.max(voice[i],Math.abs(left),Math.abs(right))
    const drop=!a.voice&&s.duck&&voice[i]>.02?.32:1
    l[i]+=left*drop;r[i]+=right*drop
   }
  }
  if(a.voice&&s.duck)for(let i=1;i<n;i++)voice[i]=Math.max(voice[i],voice[i-1]*.9997)
 }
 for(let i=0;i<n;i++){l[i]=clamp(l[i],-1,1);r[i]=clamp(r[i],-1,1)}
 return buf
}
export async function exportFilm(p,media,onProgress,abort){
 const s=p.settings,only=s.codec==='audio',fps=s.fps,total=duration(p),stems=tracks(p,media)
 if(only&&!stems.length)throw Error('当前没有可导出的声音')
 if(!await call('beginOutput',only?'m4a':'mp4'))return
 let mux
 try{
  const target=new StreamTarget(new WritableStream({write:({position,data})=>call('write',position,data)}),{chunked:true,chunkSize:2**20})
  mux=new Output({format:new Mp4OutputFormat({fastStart:false}),target})
  let video,audio,plan,canvas=document.createElement('canvas')
  const render=makeRenderer()
  if(!only){
   plan=await getPlan(p,fps)
   ;[canvas.width,canvas.height]=dimensions(p,s.resolution)
   const bitrate=Math.round(clamp(canvas.width*canvas.height*fps*[.065,.14,.27][s.quality],1200000,120000000))
   video=new CanvasSource(canvas,{codec:s.codec,bitrate,keyFrameInterval:2})
   mux.addVideoTrack(video,{frameRate:fps})
  }
  if(stems.length){
   audio=new AudioBufferSource({codec:'aac',bitrate:192000})
   mux.addAudioTrack(audio)
  }
  await mux.start()
  const n=plan?.count??Math.ceil(total*fps)
  let nextAudio=0
  async function feed(t){
   if(audio&&t>=nextAudio-1e-6&&total-nextAudio>1/sr){
    const d=Math.min(1,total-nextAudio)
    await audio.add(await mix(stems,s,nextAudio,d));nextAudio+=d
   }
  }
  if(only){
   while(nextAudio<total-1/sr){if(abort())throw Error('已取消导出');await feed(nextAudio);onProgress(nextAudio/total)}
  }else{
   for(const {c,start,end} of layout(p)){
    const rec=media.get(c.asset),lo=Math.ceil(start*fps-1e-7),hi=Math.min(n,Math.ceil(end*fps-1e-7))
    if(hi<=lo)continue
    const stamps=function*(duration){for(let j=lo;j<hi;j++)yield clamp(c.start+(c.freeze?0:(j/fps-start)*c.rate),0,Math.max(0,duration-.001))}
    const cams=new Map()
    const camera=p.assets.find(a=>a.name===c.asset).camera
    const aux=p.overlays.filter(o=>o.type==='画中画'&&o.end>start&&o.start<end)
    const frameMedia=new Map(media)
    if(camera){
     const cm=media.get(camera)
     cams.set(camera,cm.sink.canvasesAtTimestamps(stamps(cm.duration)))
    }
    for(const o of aux){
     const cm=media.get(o.asset)
     const stamps=function*(){for(let j=lo;j<hi;j++)yield clamp(j/fps-o.start+(o.offset||0),0,Math.max(0,cm.duration-.001))}
     cams.set(o.asset,cm.sink.canvasesAtTimestamps(stamps()))
    }
    let j=lo
    try{
     for await(const f of rec.sink.canvasesAtTimestamps(stamps(rec.duration))){
      if(abort())throw Error('已取消导出')
      const t=j/fps
      await feed(t)
      for(const [key,it] of cams){const frame=(await it.next()).value;if(frame)frameMedia.set(key,{el:frame.canvas})}
      const frame=f||await rec.sink.getCanvas(Math.min(rec.duration-.001,.1))
      if(!frame)throw Error('无法解码主轨第 '+j+' 帧')
      render(canvas,p,t,frameMedia,plan,frame.canvas)
      await video.add(t,Math.min(1/fps,total-t))
      if(j%5===0)onProgress(j/n)
      j++
     }
    }finally{for(const it of cams.values())await it.return()}
    if(j!==hi)throw Error('视频帧数不完整')
   }
  }
  video?.close();audio?.close();await mux.finalize()
  onProgress(1)
  return await call('finishOutput',true)
 }catch(e){if(mux)await mux.cancel().catch(()=>{});await call('finishOutput',false);throw e}
}
