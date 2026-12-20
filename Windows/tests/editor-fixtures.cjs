const assert=require('node:assert/strict')
module.exports=async js=>{
 const readback=await js("JSON.stringify({d:qa.state.p.clips[0].length,count:qa.state.p.clips.length,markers:qa.state.p.markers})")
 const {rpc}=require('../mcp.cjs')
 const config=await js("host.call('mcpOpen')")
 const [,session]=config.mcpServers['dogsc-windows'].args
 const query={method:'tools/call',id:1,params:{name:'project_summary'}}
 const answer=await rpc(session,query)
 assert.equal(answer.result.isError,false)
 assert.equal(JSON.parse(answer.result.content[0].text).duration,JSON.parse(readback).d)
 await js("host.call('mcpClose')")
 assert((await rpc(session,query)).result.isError)
 console.log('CHECK SUB-10 本地命名管道真实读取当前工程时长，关闭后拒绝查询')
 const trimResult=await js('('+review.toString()+')()')
 assert(trimResult.cancel&&trimResult.restored)
 assert.equal(trimResult.result.length,2)
 assert(Math.abs(trimResult.result[0][1]-1.2)<1e-6&&Math.abs(trimResult.result[1][0]-1.6)<1e-6)
 console.log('CHECK SUB-04 输入两个测试停顿区间，取消不变，只删第二处，撤销还原全部轨道')
}
async function review(){
 const {reviewCuts}=await import('./speech.mjs')
 const ctx=qa.state,first=JSON.stringify(ctx.p),gaps=[[.2,.6],[1.2,1.6]]
 reviewCuts(ctx,gaps);document.getElementById('no').click()
 const cancel=first===JSON.stringify(ctx.p)
 reviewCuts(ctx,gaps);document.querySelector('.cut').checked=false;document.getElementById('yes').click()
 const result=ctx.p.clips.map(c=>[c.start,c.length])
 document.getElementById('undo').click()
 return {cancel,result,restored:first===JSON.stringify(ctx.p)}
}
