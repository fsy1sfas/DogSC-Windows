const { execFileSync } = require('node:child_process'),
  assert = require('node:assert/strict')
module.exports = async (js) => {
  const report = await js('(' + fixture.toString() + ')().catch(e=>({error:e.message,stack:e.stack}))')
  if (report.error) throw Error(report.error + ' ' + report.stack)
  assert.equal(report.unchanged, true)
  assert.equal(report.tracks, 3)
  assert.equal(report.restored, true)
  const streams = JSON.parse(
    execFileSync('ffprobe', ['-v', 'error', '-show_streams', '-of', 'json', report.file]),
  ).streams
  assert.equal(streams.length, 2)
  const pcm = execFileSync('ffmpeg', [
    '-v',
    'error',
    '-i',
    report.file,
    '-ar',
    '16000',
    '-ac',
    '1',
    '-f',
    'f32le',
    'pipe:1',
  ])
  const x = new Float32Array(pcm.buffer, pcm.byteOffset, pcm.length / 4)
  assert(x.some((n) => Math.abs(n) > 0.005))
  console.log(
    'CHECK SUB-08 合成助手指令生成独立的标题动画、Swift 音效和 Windows 旁白，实际导出带声，整组撤销。未调用外部模型',
  )
}
async function fixture() {
  const { review } = await import('./assistant.mjs')
  const s = qa.state,
    p = s.p,
    old = JSON.stringify(p.overlays)
  const reply = {
    summary: '本地合成测试',
    actions: [
      { type: '包装', start: 0.1, end: 1.9, text: '时间线测试', narration: '这是一段测试。', sound: 'ding' },
    ],
  }
  review(s, reply)
  const unchanged = JSON.stringify(p.overlays) === old
  document.querySelector('#apply').click()
  for (let i = 0; i < 100 && p.overlays.length < 3; i++) await new Promise((r) => setTimeout(r, 80))
  if (p.overlays.length !== 3) throw Error(document.querySelector('#toast').textContent || 'no tracks')
  const tracks = p.overlays.length
  if (p.overlays[1].role !== '配音' || p.overlays[2].role !== '提示音')
    throw Error('missing independent sound lanes')
  p.settings.resolution = '720p'
  const file = await qa.exportFilm(
    p,
    qa.media,
    () => {},
    () => false,
  )
  document.querySelector('#undo').click()
  return { unchanged, tracks, file, restored: JSON.stringify(s.p.overlays) === old }
}
