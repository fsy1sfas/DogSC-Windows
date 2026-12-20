import {clamp,time,layout,seconds,duration,speed,ripple,position,trim} from './model.mjs'
import {palettes} from './render.mjs'
export function library(ctx){
 const {$,p,media,esc,icon,page,edit,guard,addAsset,addEffect,seek,select}=ctx
 for(const b of document.querySelectorAll('[data-page]'))b.classList.toggle('active',b.dataset.page===page)
 const list=$('items');list.replaceChildren()
 const stack=document.createElement('div');stack.className='stack';list.append(stack)
 const button=(box,name,fn,ico)=>{const b=document.createElement('button');b.innerHTML=(ico?icon(ico):'')+esc(name);b.onclick=guard(fn);box.append(b);return b}
 const row=(box,cls='row')=>{const el=document.createElement('div');el.className=cls;box.append(el);return el}
 if(page==='素材'){
  const top=row(stack)
  for(const [kind,name] of [['video','视频'],['image','图片'],['music','声音']])button(top,name,()=>addAsset(kind),'plus')
  button(stack,'导入 HTML 动效',()=>ctx.motion(),'sparkles')
  for(const a of p.assets){
   const m=media.get(a.name);if(!m||a.kind==='camera')continue
   const card=row(stack,'card')
   if(m.thumb){const img=document.createElement('img');img.src=m.thumb;card.append(img)}
   const title=row(card);title.textContent=a.label||a.name
   const tools=row(card)
   if(a.kind==='image'){
    button(tools,'贴图',()=>addEffect('贴图',a),'plus');button(tools,'设为背景',()=>addEffect('背景',a))
   }else if(a.kind==='video'){
    button(tools,'追加',()=>addEffect('追加',a),'list-end');button(tools,'画中画',()=>addEffect('画中画',a),'picture-in-picture-2')
   }else button(tools,'加入音轨',()=>addEffect('声音',a),'plus')
  }
 }else if(page==='字幕'){
  const controls=row(stack)
  button(controls,'添加',()=>addEffect('字幕'),'plus');button(controls,'导入',ctx.importSrt);button(controls,'导出',ctx.exportSrt)
  button(stack,'本机语音识别',ctx.transcribe,'audio-lines');button(stack,'检测停顿',ctx.trimGaps,'scissors')
  for(const c of [...p.captions].sort((a,b)=>a.start-b.start)){
   const card=row(stack,'card')
   button(card,time(c.start)+' – '+time(c.end),()=>{seek(c.start);select(c.id)})
   const txt=document.createElement('textarea');txt.value=c.text;card.append(txt)
   txt.onfocus=()=>{ctx.stop();ctx.checkpoint();seek(c.start)}
   txt.oninput=()=>{c.text=txt.value;ctx.draw();timeline(ctx)}
  }
 }else if(page==='AI'){ctx.assistant?.(stack)}
 else{
  button(stack,'在当前帧添加标记',()=>addEffect('标记'),'flag')
  p.markers.forEach((t,i)=>{
   const controls=row(stack);button(controls,time(t),()=>seek(t),'flag');button(controls,'',()=>edit(()=>p.markers.splice(i,1),false),'x')
  })
 }
}
export function inspector(ctx){
 const {p,$,selected,icon,esc,guard,edit,draw,refresh,checkpoint,updatePlan}=ctx,s=p.settings,box=$('inspector')
 const opened=new Set([...box.querySelectorAll('details[open]')].map(e=>e.id))
 const pos=box.scrollTop
 box.replaceChildren()
 const el=(tag,root,cls,text)=>{const n=document.createElement(tag);root.append(n);n.className=cls||'';if(text!=null)n.textContent=text;return n}
 const section=(key,name,ico)=>{
  const det=el('details',box);det.id=key;det.open=opened.has(key)
  el('summary',det).innerHTML=icon(ico)+esc(name)
  return el('div',det,'stack')
 }
 const plans=['scale','transition','auto','cursor','hideIdle','x','y','start','end']
 function field(parent,obj,k,name,options,a,b,step=.01){
  const row=el('label',parent,'row');el('span',row,'',name)
  const val=obj[k],list=Array.isArray(options),type=options||'range'
  const node=el(list?'select':type==='textarea'?'textarea':'input',row)
  if(list)for(const value of options){const opt=el('option',node,'',value);opt.value=value}
  else if(type!=='textarea')node.type=type
  if(a!=null){node.min=a;node.max=b;node.step=step}
  if(type==='checkbox')node.checked=!!val
  else node.value=val
  let label,started=false
  if(type==='range')label=el('output',row,'',(+val).toFixed(step>=1?0:2))
  node.oninput=()=>{
   if(!started){ctx.stop();checkpoint();started=true}
   obj[k]=type==='checkbox'?node.checked:['range','number'].includes(type)?clamp(+node.value,+a,+b):node.value
   if(label)label.textContent=(+obj[k]).toFixed(step>=1?0:2)
   draw()
  }
  node.onchange=guard(async()=>{started=false;refresh();if(plans.includes(k))await updatePlan()})
  return node
 }
 const range=(box,k,n,a,b,d=1)=>field(box,s,k,n,'range',a,b,d)
 const choice=(box,k,n,vs)=>field(box,s,k,n,vs)
 const check=(box,k,n)=>field(box,s,k,n,'checkbox')
 const seg=layout(p).find(x=>x.c.id===selected)
 const o=[...p.overlays,...p.captions].find(o=>o.id===selected)
 if(seg||o){
  const heading=el('div',box,'row');el('h2',heading,'',seg?'主轨片段':o.type)
  const close=el('button',heading,'','全片设置');close.onclick=()=>ctx.select(null)
  const controls=el('div',box,'stack')
  if(seg){
   const c=seg.c
   el('p',controls,'muted',time(seg.start)+' – '+time(seg.end))
   if(!c.freeze){
    const row=el('label',controls,'row','播放速度')
    const input=el('input',row);input.type='number';input.min=1;input.max=100;input.step=.25;input.value=c.rate
    input.onchange=guard(()=>ctx.runEdit([{kind:'speed',id:c.id,value:clamp(+input.value,1,100)}],()=>speed(p,c.id,+input.value),c.id))
    const a=p.assets.find(a=>a.name===c.asset)
    for(const [name,key,value] of [['素材入点','in',c.start],['素材出点','out',c.start+c.length]]){
     const row=el('label',controls,'row',name),val=el('input',row)
     val.type='number';val.min=0;val.max=a.duration;val.step=.01;val.value=value.toFixed(3)
     val.onchange=guard(()=>{
      const target=clamp(+val.value,key==='in'?0:c.start+.02,key==='in'?c.start+c.length-.02:a.duration)
      if(!ctx.runEdit)return edit(()=>trim(p,c.id,key,target))
      return ctx.runEdit([{kind:key,id:c.id,value:seg.start+(target-c.start)/c.rate}],()=>trim(p,c.id,key,target),c.id)
     })
    }
    field(controls,c,'volume','音量','range',0,2,.05)
   }else{
    const row=el('label',controls,'row','定格秒数'),input=el('input',row);input.type='number';input.step=.1;input.value=c.freeze
    input.onchange=guard(()=>edit(()=>{c.freeze=clamp(+input.value,.1,120);ripple(p,seg.start,seg.end,c.freeze)}))
   }
  }else{
   field(controls,o,'start','开始','number',0,o.end-.01)
   field(controls,o,'end','结束','number',o.start+.01,duration(p))
   if(['字幕','文字'].includes(o.type))field(controls,o,'text','内容','textarea')
   if(!['字幕','声音','屏幕 3D','推进'].includes(o.type)){
    field(controls,o,'x','水平位置','range',0,1);field(controls,o,'y','垂直位置','range',0,1)
   }
   if(['缩放','推进'].includes(o.type))field(controls,o,'scale','倍率','range',1,4,.05)
   if(['柔化','聚光','马赛克','画中画','贴图'].includes(o.type))field(controls,o,'w','宽度','range',.02,1)
   if(['柔化','聚光','马赛克'].includes(o.type))field(controls,o,'h','高度','range',.02,1)
   if(['柔化','马赛克'].includes(o.type))field(controls,o,'strength','强度','range',5,80,1)
   if(o.type==='文字'){field(controls,o,'size','字号','range',1,20,.1);field(controls,o,'color','颜色','color')}
   if(['声音','画中画'].includes(o.type))field(controls,o,'volume','音量','range',0,2,.01)
   if(['声音','画中画','贴图'].includes(o.type))field(controls,o,'fade','淡入淡出','checkbox')
   if(['贴图','画中画'].includes(o.type)){field(controls,o,'radius','圆角','range',0,120,1);field(controls,o,'rz','旋转','range',-180,180,1)}
   if(o.type==='屏幕 3D')for(const [k,n] of [['rx','俯仰'],['ry','偏转'],['rz','旋转']])field(controls,o,k,n,'range',-60,60,1)
  }
  const del=el('button',controls,'','删除片段');del.onclick=guard(ctx.removeSelection)
  el('div',box,'muted','');el('h3',box,'','全片设置')
 }else{
  el('h2',box,'','全片设置');el('p',box,'muted','应用于所有主轨片段')
 }
 const bg=section('bg','背景','image')
 const colors=el('div',bg,'swatches')
 palettes.forEach((pal,i)=>{const b=el('button',colors,!s.background&&s.preset===i?'active':'');b.title='渐变 '+(i+1);b.style.background='linear-gradient(135deg,'+pal.join(',')+')';b.onclick=()=>edit(()=>{s.preset=i;delete s.background},false)})
 const col=field(bg,s,'color','纯色','color')
 const update=col.oninput;col.oninput=()=>{s.preset=-1;delete s.background;update()}
 check(bg,'animated','动态渐变')
 const design=section('layoutSettings','布局','panels-top-left')
 choice(design,'aspect','画布比例',['适应','16:9','4:3','9:16','1:1','3:4','2.39:1','1:2.39'])
 range(design,'padding','边距',0,30);range(design,'radius','圆角',0,90);range(design,'shadow','阴影',0,100)
 choice(design,'chrome','样机',['无','浅色窗口','深色窗口','浅色浏览器','深色浏览器','设备边框'])
 const crop=section('crop','裁切','crop')
 for(const [k,n,b] of [['cropX','左侧',95],['cropY','上方',95],['cropW','宽度',100-s.cropX],['cropH','高度',100-s.cropY]])range(crop,k,n,k==='cropX'||k==='cropY'?0:1,b)
 el('button',crop,'','重置').onclick=()=>edit(()=>Object.assign(s,{cropX:0,cropY:0,cropW:100,cropH:100}),false)
 const mouse=section('mouse','光标','mouse-pointer-2')
 choice(mouse,'cursorType','样式',['箭头','白色箭头','十字准星','圆点','隐藏']);choice(mouse,'cursor','平滑',['平滑','适中','快速','无'])
 range(mouse,'cursorSize','大小',.5,4,.05);choice(mouse,'click','点击',['涟漪扩散','柔和光晕','弹性双环','聚焦微闪','无'])
 field(mouse,s,'clickColor','点击颜色','color');check(mouse,'hideIdle','静止隐藏')
 if(p.assets.some(a=>a.camera)){
  const cam=section('cam','摄像头','video')
  choice(cam,'shape','形状',['圆形','方形','横向','纵向','原始比例'])
  range(cam,'cameraSize','大小',0,80);range(cam,'cameraX','水平',0,100);range(cam,'cameraY','垂直',0,100);range(cam,'beauty','提亮',0,100)
 }
 const audio=section('sound','声音','volume-2')
 for(const [key,name] of [['gain','素材'],['system','系统声'],['mic','麦克风']])range(audio,key,name,0,2,.05)
 check(audio,'duck','导出时人声压低背景音')
 const motion=section('motion','开场与运镜','move-3d')
 choice(motion,'opening','开场',['无','上浮','渐入']);check(motion,'auto','自动聚焦点击')
 range(motion,'scale','放大',1,4,.05);range(motion,'transition','过渡秒数',0,2,.05)
 const tilt=section('tilt','屏幕 3D','box')
 for(const [k,n] of [['tiltX','俯仰'],['tiltY','偏转'],['tiltZ','旋转']])range(tilt,k,n,-50,50)
 range(tilt,'perspective','透视',0,2,.05)
 const sub=section('subs','字幕','captions')
 range(sub,'capSize','字号',2,12,.1);range(sub,'capHeight','位置',5,95);range(sub,'capBG','底色',0,100)
 field(sub,s,'capColor','颜色','color')
 box.scrollTop=pos
}
export function timeline(ctx){
 const {p,$,esc,icon,media,plan,seek,select,stop,checkpoint,refresh,guard,updatePlan}=ctx
 const box=$('lanes'),d=duration(p)
 if(!d)return
 box.replaceChildren();box.style.width=(+$('zoom').value*100)+'%'
 const width=box.clientWidth-112, k=width/d, boundaries=[0,d,...p.markers,...layout(p).map(o=>o.start)]
 function lane(title,ico,extra=''){
  const row=document.createElement('div');row.className='lane '+extra
  row.innerHTML='<div class="laneTitle">'+(ico?icon(ico):'')+esc(title)+'</div><div class="rail"></div>';box.append(row)
  return row.lastElementChild
 }
 const ruler=lane('','', 'ruler'),tick=[.1,.25,.5,1,2,5,10,15,30,60,120,300,600,1200,3600].find(x=>x*k>67)||7200
 for(let v=0;v<d;v+=tick){
  const mark=document.createElement('span');mark.className='tick';mark.style.left=v*k+'px';mark.textContent=time(v).slice(0,tick<1?8:5);ruler.append(mark)
 }
 for(const m of p.markers){const flag=document.createElement('span');flag.className='flag';flag.innerHTML=icon('flag');flag.style.left=m*k-5+'px';ruler.append(flag)}
 function block(rail,start,end,id,cls,name,obj){
  const el=document.createElement('div');el.className='clip '+cls+(id&&ctx.selected===id?' selected':'')
  const paint=(a,b)=>{el.style.left=a/d*100+'%';el.style.width='calc('+((b-a)/d*100)+'% - 1px)'}
  paint(start,end);el.title=name;el.textContent=name;rail.append(el)
  if(!id){el.style.pointerEvents='none';return el}
  if(end-start>17/k)for(const edge of ['left','right']){const grip=document.createElement('div');grip.className='handle '+edge;el.append(grip)}
  el.onpointerdown=e=>{
   e.stopPropagation();stop()
   const edge=e.target.classList.contains('handle')?e.target.classList[1]:'move'
   const held=e.clientX
   let next=start,last=end,moved=false
   const snap=v=>p.settings.snap&&!e.altKey?(boundaries.find(t=>Math.abs(t-v)*k<6)??v):v
   el.setPointerCapture(e.pointerId)
   el.onpointermove=evt=>{
    const delta=(evt.clientX-held)/k
    if(!moved&&Math.abs(delta)*k<4)return
    moved=true
    if(edge==='left')next=clamp(snap(start+delta),0,end-.04)
    else if(edge==='right')last=clamp(snap(end+delta),start+.04,d)
    else {next=clamp(snap(start+delta),0,d-(end-start));last=next+end-start}
    paint(next,last)
   }
   el.onpointerup=guard(async evt=>{
    el.onpointermove=null;el.onpointerup=null
    if(!moved){seek(clamp((evt.clientX-rail.getBoundingClientRect().x)/k,start,Math.max(start,end-.001)));select(id);return}
    if(cls==='video'&&ctx.runEdit&&!p.clips.some(c=>c.freeze)&&p.overlays.every(o=>['柔化','聚光','缩放'].includes(o.type))){
     const op=edge==='move'?{kind:'move',id,value:position(p,clamp(next+(end-start)/2,0,d)).i}
       :edge==='left'?{kind:'in',id,value:Math.max(start,next)}:{kind:'out',id,value:Math.min(end,last)}
     try{await ctx.runEdit([op],null,id);seek(Math.min(next,duration(p)))}finally{refresh()}
     return
    }
    checkpoint()
    if(cls==='video'){
     const seg=layout(p).find(o=>o.c.id===id),c=seg.c
     if(edge==='move'){
      const target=position(p,clamp(next+(end-start)/2,0,d)).i
      p.clips.splice(seg.i,1);p.clips.splice(target,0,c)
     }else{
      next=Math.max(start,next);last=Math.min(end,last)
      if(c.freeze){
       c.freeze=last-next
       if(next>start)ripple(p,start,next,0)
       else ripple(p,last,end,0)
      }else if(edge==='left')trim(p,id,'in',c.start+(next-start)*c.rate)
      else trim(p,id,'out',c.start+(last-start)*c.rate)
     }
    }else{obj.start=next;obj.end=last}
    select(id);seek(Math.min(next,duration(p)));await updatePlan()
   })
   el.onpointercancel=refresh
  }
  return el
 }
 if(p.captions.length){
  const rail=lane('字幕','captions')
  for(const c of p.captions)block(rail,c.start,c.end,c.id,'',c.text,c)
 }
 const main=lane('主轨','film')
 main.style.height=(p.settings.showThumb?55:29)+(p.settings.showWave?22:0)+'px'
 for(const {c,start,end} of layout(p)){
  const a=p.assets.find(a=>a.name===c.asset),rec=media.get(c.asset)
  const item=block(main,start,end,c.id,'video','',c)
  const l=document.createElement('b');l.textContent=c.freeze?'定格':c.rate+'×  '+(end-start).toFixed(1)+'s'
  if(p.settings.showThumb&&rec){
   const pic=document.createElement('div')
   pic.style.height=p.settings.showWave?'calc(100% - 22px)':'100%'
   pic.style.backgroundImage='url("'+(rec.strip||rec.thumb)+'")'
   pic.style.backgroundSize=rec.strip?Math.min(12000,100*a.duration/Math.max(.04,c.length))+'% 100%':'auto 100%'
   pic.style.backgroundPosition=(c.start/Math.max(.001,a.duration-c.length)*100)+'% 0'
   item.append(pic)
  }
  item.append(l)
  const wave=rec?.wave||media.get(a.mic)?.wave||media.get(a.system)?.wave
  if(p.settings.showWave&&wave){
   const canvas=document.createElement('canvas');canvas.width=clamp((end-start)*k,2,4096);canvas.height=24
   const g=canvas.getContext('2d');g.fillStyle='#8b8984'
   for(let i=0;i<canvas.width;i+=2){const v=wave[Math.floor((c.start+c.length*i/canvas.width)/a.duration*wave.length)]||0;g.fillRect(i,12-11*v,1.6,1+22*v)}
   item.append(canvas)
  }
 }
 if(plan?.zones.length){
  const zoom=lane('缩放','zoom-in')
  for(const [a,b,tail,,,z] of plan.zones)block(zoom,a,Math.min(d,b+tail),null,'zoom',z.toFixed(1)+'×')
 }
 for(const type of new Set(p.overlays.map(o=>o.type))){
  const rail=lane(type,type==='声音'?'music':'layers')
  for(const o of p.overlays.filter(o=>o.type===type))block(rail,o.start,o.end,o.id,type==='声音'?'sound':'fx',o.type==='文字'?o.text:o.type,o)
 }
 const head=document.createElement('div');head.id='head';head.className='playhead';head.style.left=94+k*ctx.t+'px';box.append(head)
 box.onpointerdown=e=>{
  if(e.target.closest('.laneTitle'))return
  stop()
  box.setPointerCapture(e.pointerId)
  const move=e=>seek((e.clientX-box.getBoundingClientRect().x-94)/k)
  move(e);box.onpointermove=move;box.onlostpointercapture=()=>box.onpointermove=null
 }
 ctx.icons()
}
