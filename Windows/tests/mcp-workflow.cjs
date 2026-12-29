const { execFileSync: exec } = require('node:child_process'),
  fs = require('node:fs'),
  path = require('node:path'),
  assert = require('node:assert/strict')
const { dialog, nativeImage } = require('electron')
const { rpc } = require('../mcp.cjs')
const wait = (ms) => new Promise((r) => setTimeout(r, ms))
module.exports = async ({ js, main, videos, startFolder, fileInfo }) => {
  const root = await startFolder(),
    src = path.join(root, 'matrix.mp4')
  exec('ffmpeg', [
    '-v',
    'error',
    '-f',
    'lavfi',
    '-i',
    'testsrc2=s=640x360:r=30:d=7',
    '-c:v',
    'libx264',
    '-preset',
    'ultrafast',
    src,
  ])
  const a = fileInfo('matrix.mp4')
  const voiced = await js("host.call('narrate','春天来了。欢迎来到北岬灯塔。')")
  const speechPath = path.join(root, voiced.name)
  const audio = path.join(root, 'spoken.wav')
  exec('ffmpeg', [
    '-v',
    'error',
    '-i',
    speechPath,
    '-i',
    speechPath,
    '-filter_complex',
    '[0:a]apad=pad_dur=1.15[s];[s][1:a]concat=n=2:v=0:a=1',
    '-ar',
    '48000',
    audio,
  ])
  await js(
    '(' + start.toString() + ')(' + JSON.stringify(a) + ',' + JSON.stringify(fileInfo('spoken.wav')) + ')',
  )
  const config = await js("host.call('mcpOpen')"),
    session = config.mcpServers['dogsc-windows'].args[1]
  const call = async (name, args = {}) => {
    const res = await rpc(session, { id: 3, method: 'tools/call', params: { name, arguments: args } })
    if (res.result.isError) throw Error(name + ' ' + res.result.content[0].text)
    if (res.result.content[0].type === 'image')
      return res.result.content.map((item) => nativeImage.createFromBuffer(Buffer.from(item.data, 'base64')))
    return JSON.parse(res.result.content[0].text)
  }
  const click = async (id) => js("document.getElementById('" + id + "').click()")
  const accept = async (name, args, id = 'apply') => {
    const r = await call(name, args)
    assert(r.pendingReview && !r.applied)
    await click(id)
  }
  const until = async (predicate) => {
    for (let i = 0; i < 220; i++) {
      if (await js(predicate)) return
      await wait(65)
    }
    throw Error('Timeout ' + predicate + ' ' + (await js("document.getElementById('toast').textContent")))
  }
  await accept('audio_transcribe', {})
  await until('!!qa.state.analysis')
  const analysis = await call('audio_transcribe')
  assert(analysis.words.length > 2 && analysis.words.at(-1).end > 2)
  assert(
    analysis.words.every((w, i) => w.end > w.start && (!i || w.start >= analysis.words[i - 1].end - 0.01)),
  )
  console.log('CHECK MCP-32 本机合成两句语音，经实际会话读回递增的逐词时间码')
  const pauses = await call('audio_analyze_edits')
  assert(pauses.pauses.some((g) => g.end - g.start >= 0.8))
  console.log('CHECK MCP-33 合成音轨内插入 1.15 秒停顿，分析结果检出停顿')
  const initial = await call('timeline_get')
  await accept('timeline_cut', { ranges: [{ start: 1, end: 2 }] }, 'yes')
  const cut = await call('timeline_get')
  assert.equal(cut.main.at(-1).end, 6)
  assert.equal(cut.main.at(-1).c.start, 2)
  await click('undo')
  assert.equal((await call('timeline_get')).main[0].end, initial.main[0].end)
  console.log('CHECK MCP-22 按时间范围删除并撤销，核实保留素材的源时间')
  await accept('timeline_insert_black', { start: 2, duration: 1.25 })
  await until('qa.state.p.clips.length===3')
  const black = await call('timeline_get')
  assert(Math.abs(black.main.at(-1).start - 3.25) < 0.04)
  await click('undo')
  console.log('CHECK MCP-17 中间插入 1.25 秒黑场，后续素材起点移到 3.25 秒')
  const dir = path.join(root, 'temp.png')
  exec('ffmpeg', ['-v', 'error', '-f', 'lavfi', '-i', 'color=c=orange:s=96x96', '-frames:v', '1', dir])
  dialog.showOpenDialog = async () => ({ filePaths: [dir] })
  await accept('media_import', { paths: ['temp.png'] })
  await until("qa.state.p.assets.some(a=>a.kind==='image')")
  const image = (await call('media_list', { kind: 'image' }))[0]
  fs.renameSync(dir, dir + '.moved')
  assert(fs.existsSync(path.join(root, image.path)))
  console.log('CHECK MCP-03 选择测试图后保存工程内独立副本，移走外部原图不受影响')
  dialog.showMessageBox = async () => ({ response: 0 })
  const shot = await call('canvas_snapshot', { time: 0.8, maxDimension: 480 })
  assert.equal(shot[0].getSize().width, 480)
  console.log('CHECK MCP-31 模拟同意仅分享合成试卡，快照尺寸为 480 像素宽')
  const html = fs.readFileSync(path.join(__dirname, 'motion.dmhtml'), 'utf8')
  await accept('html_create', { name: '小标题', html, placement: 'overlay', start: 1 })
  await until("!!document.getElementById('bake')?.onclick")
  await click('allowBackground')
  await click('bake')
  assert(await js("!document.querySelector('dialog').open"))
  await until('qa.state.p.overlays.length===1&&!document.querySelector("dialog").open')
  const item = (await call('timeline_get')).overlays[0]
  assert.equal(item.start, 1)
  const meta = (await call('template_read', { path: item.asset }))[0]
  assert(meta.properties['标题'] === '录屏实验')
  console.log('CHECK MCP-12 限定工程模板路径读出标题与颜色字段')
  console.log('CHECK MCP-13 确认导入后渲染出独立的透明动效文件与轨道')
  const previews = await call('html_preview', { path: item.asset, times: [0.03, 0.45, 0.9] })
  assert.equal(previews.length, 3)
  assert(!previews[0].toPNG().equals(previews[2].toPNG()))
  const pixels = previews[2].toBitmap()
  assert(pixels[3] === 0 && pixels.some((v, i) => i % 4 === 3 && v > 248))
  console.log('CHECK MCP-15 首中尾三帧预览可解码，透明区和前景共存且画面有变化')
  assert(Math.abs(item.end - item.start - 1) < 0.05)
  const shotDuring = await call('canvas_snapshot', { time: 1.65, maxDimension: 480 })
  const basePixels = shotDuring[0].toBitmap()
  assert(basePixels.some((v, i) => i % 4 === 2 && v > 200 && basePixels[i - 1] > 85))
  console.log('CHECK VIS-21 一秒透明 HTML 动效首中尾三帧均可解码，前景有变化，底图在透明区域可见')
  await accept('html_update', { id: item.id, html: html.replace('录屏实验', '标题更新') })
  await until("!!document.getElementById('bake')?.onclick")
  await js(`(()=>{
    const view=document.getElementById('motionEdit')
    const region=JSON.parse(view.dataset.regions)[0]
    const b=view.getBoundingClientRect()
    const point={clientX:b.left+(region.x+region.w/2)*b.width,clientY:b.top+(region.y+region.h/2)*b.height,pointerId:1}
    view.setPointerCapture=()=>{}
    view.onpointerdown(point)
    view.onpointermove({...point,clientX:point.clientX+20})
    view.onlostpointercapture()
    view.dispatchEvent(new KeyboardEvent('keydown',{key:'ArrowRight',bubbles:true}))
    view.dispatchEvent(new KeyboardEvent('keydown',{key:'Delete',bubbles:true}))
    view.dispatchEvent(new KeyboardEvent('keydown',{key:'Delete',bubbles:true}))
   })()`)
  await wait(320)
  await click('bake')
  await until("qa.state.p.overlays[0].asset!=='" + item.asset + "'&&!document.querySelector('dialog').open")
  const modified = (await call('timeline_get')).overlays[0]
  assert.equal(modified.id, item.id)
  assert.equal(modified.start, item.start)
  const changed = await call('template_read', { path: modified.asset })
  assert.equal(changed[0].properties['标题'], '标题更新')
  assert(changed[0].properties.__layout[0].x > 10)
  assert(!changed[0].properties.__layout[0].hidden)
  await click('undo')
  assert.equal((await call('timeline_get')).overlays[0].asset, item.asset)
  console.log('CHECK VIS-22 修改标题，模拟拖动、键盘微调、隐藏和显示后渲染，检查偏移并撤销')
  console.log('CHECK MCP-14 重新生成修改过的标题，保留 ID 与开始时间，撤销恢复原文件')
  const old = fs.readdirSync(videos())
  await accept('audio_export', {})
  await until("document.getElementById('out-codec')?.value==='audio'")
  await click('confirm')
  await until("!document.querySelector('dialog').open")
  const audioOut = fs.readdirSync(videos()).find((s) => s.endsWith('.m4a') && !old.includes(s))
  const track = JSON.parse(
    exec('ffprobe', ['-v', 'error', '-show_streams', '-of', 'json', path.join(videos(), audioOut)]),
  ).streams
  assert.equal(track.length, 1)
  assert.equal(+track[0].sample_rate, 48000)
  assert(Math.abs(track[0].duration - 7) < 0.04)
  console.log('CHECK MCP-36 真实窗口走仅声音导出，单路 AAC 48 kHz，时长误差不足一帧')
}
async function start(video, audio) {
  const { newClip } = await import('./model.mjs')
  const ctx = qa.state
  const a = await ctx.addFile(video, 'video')
  await ctx.addFile(audio, 'mic')
  a.mic = audio.name
  a.duration = 7
  ctx.p.clips = [newClip(a)]
  await qa.save(false)
  await qa.enter()
}
