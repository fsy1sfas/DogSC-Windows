import {layout,duration,projectedEvents} from './model.mjs'
import {review} from './assistant.mjs'
export function tool(ctx,name,args={}){
 const {p,$}=ctx
 if(!$('editor')||$('editor').hidden)throw Error('当前没有打开的工程')
 if(name==='project_summary')return {title:p.title,duration:duration(p),time:ctx.t,clips:p.clips.length,overlays:p.overlays.length,captions:p.captions.length}
 if(name==='media_list')return p.assets.map(({name,label,duration,w,h,kind})=>({name,label,duration,w,h,kind}))
 if(name==='timeline_get')return {main:layout(p),overlays:p.overlays,markers:p.markers,zoom:ctx.plan?.zones}
 if(name==='timeline_inspect')return [...p.clips,...p.overlays,...p.captions].filter(o=>!args.ids||args.ids.includes(o.id))
 if(name==='settings_get')return p.settings
 if(name==='subtitles_get')return p.captions
 if(name==='pointer_events')return projectedEvents(p).filter(ev=>[1,2].includes(ev[3])&&ev[0]>=(args.start??0)&&ev[0]<=(args.end??Infinity)).slice(0,500)
 if(name==='app_help')return 'Ctrl+B split, Ctrl+S save, Ctrl+Z undo. All requests use output seconds. Proposed edits require review in the editor.'
 if($('modal').open)throw Error('请先完成或取消编辑器当前的操作')
 let actions=[]
 if(name==='zoom_add')actions=[{type:'缩放',x:args.x,y:args.y,start:args.start,end:args.end,scale:args.scale??p.settings.scale}]
 if(name==='subtitles_update_text')actions=args.cues.map(c=>{const index=p.captions.findIndex(x=>x.id===c.id)
  return {type:'字幕',index,text:[c.text??p.captions[index]?.text,c.secondary].filter(Boolean).join('\n')}})
 if(name==='timeline_cut')actions=args.ranges.map(r=>({type:'剪掉',start:r.start,end:r.end}))
 if(!actions.length)throw Error('无可用操作')
 review(ctx,{summary:'来自 MCP 客户端的修改建议',actions})
 return {pendingReview:true,applied:false}
}
