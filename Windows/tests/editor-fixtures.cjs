const assert = require('node:assert/strict')
module.exports = async (js) => {
  const readback = await js(
    'JSON.stringify({d:qa.state.p.clips[0].length,count:qa.state.p.clips.length,markers:qa.state.p.markers})',
  )
  const { rpc } = require('../mcp.cjs')
  const config = await js("host.call('mcpOpen')")
  const [, session] = config.mcpServers['dogsc-windows'].args
  const query = { method: 'tools/call', id: 1, params: { name: 'project_summary' } }
  const answer = await rpc(session, query)
  assert.equal(answer.result.isError, false)
  assert.equal(JSON.parse(answer.result.content[0].text).duration, JSON.parse(readback).d)
  const call = async (name, args = {}) => {
    const answer = await rpc(session, { method: 'tools/call', id: 3, params: { name, arguments: args } })
    if (answer.result?.isError) throw Error(answer.result.content[0].text)
    return JSON.parse(answer.result.content[0].text)
  }
  const list = await call('media_list', { scope: 'project', kind: 'video' })
  assert(list.length === 1 && list[0].path === 'screen.mp4')
  assert.deepEqual(await call('media_list', { kind: 'image' }), [])
  console.log('CHECK MCP-02 通过本地会话分别筛选视频与图片，核对名称及数量')
  const rev = await call('timeline_get')
  async function change(name, args) {
    const before = await js('JSON.stringify(qa.state.p)')
    const ack = await call(name, args)
    assert(ack.pendingReview && !ack.applied)
    assert.equal(await js('JSON.stringify(qa.state.p)'), before)
    await js("document.getElementById('apply').click()")
    await new Promise((r) => setTimeout(r, 140))
    const info = await call('timeline_get')
    assert.notEqual(info.revision, rev.revision)
    return info
  }
  let r = await change('zoom_add', { start: 0.25, end: 1.75, x: 0.4, y: 0.68, scale: 2 })
  assert.equal(r.overlays[0].x, 0.4)
  assert.equal(r.overlays[0].y, 0.68)
  assert(r.zoom.some((z) => z[5] === 2))
  console.log('CHECK MCP-25 确认前工程未变，确认后真实 Swift 规划器生成两倍缩放')
  r = await change('motion3d_add', { start: 0.5, end: 1.5, rotationX: 5, rotationY: -12, rotationZ: 3 })
  assert.deepEqual([r.overlays.at(-1).rx, r.overlays.at(-1).ry, r.overlays.at(-1).rz], [5, -12, 3])
  console.log('CHECK MCP-26 真实编辑器接收区间和三轴角度，画面变化另有合成测试')
  r = await change('highlight_add', {
    start: 0.1,
    end: 0.9,
    style: 'blur',
    x: 0.5,
    y: 0.5,
    width: 0.3,
    height: 0.2,
  })
  assert.equal(r.overlays.at(-1).type, '柔化')
  console.log('CHECK MCP-27 真实会话写入柔化区域，遮挡边界由 EDIT-05 和 EDIT-07 验证')
  await change('subtitles_style', { fontScale: 0.07, bottomMargin: 0.2, backgroundOpacity: 0.3 })
  const settings = await call('settings_get')
  assert(Math.abs(settings.capSize - 7) < 0.00001 && settings.capBG === 30 && settings.capHeight === 80)
  console.log('CHECK MCP-11 校验字幕字号、底距、透明度到 Windows 预览设置的映射')
  await js("for(let i=0;i<4;i++)document.getElementById('undo').click()")
  await js("host.call('mcpClose')")
  assert((await rpc(session, query)).result.isError)
  console.log('CHECK SUB-10 本地命名管道真实读取当前工程时长，关闭后拒绝查询')
  const trimResult = await js('(' + review.toString() + ')()')
  assert(trimResult.cancel && trimResult.restored)
  assert.equal(trimResult.result.length, 2)
  assert(Math.abs(trimResult.result[0][1] - 1.2) < 1e-6 && Math.abs(trimResult.result[1][0] - 1.6) < 1e-6)
  console.log('CHECK SUB-04 输入两个测试停顿区间，取消不变，只删第二处，撤销还原全部轨道')
}
async function review() {
  const { reviewCuts } = await import('./speech.mjs')
  const ctx = qa.state,
    first = JSON.stringify(ctx.p),
    gaps = [
      [0.2, 0.6],
      [1.2, 1.6],
    ]
  reviewCuts(ctx, gaps)
  document.getElementById('no').click()
  const cancel = first === JSON.stringify(ctx.p)
  reviewCuts(ctx, gaps)
  document.querySelector('.cut').checked = false
  document.getElementById('yes').click()
  const result = ctx.p.clips.map((c) => [c.start, c.length])
  document.getElementById('undo').click()
  return { cancel, result, restored: first === JSON.stringify(ctx.p) }
}
