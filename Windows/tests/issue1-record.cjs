'use strict'
const { take, workspace } = require('./silent-capture.cjs')
const { inspect } = require('./h264-inspect.cjs')
const { checkAVC } = require('../recording-health.cjs')
const assert = require('node:assert/strict'),
  fs = require('node:fs'),
  path = require('node:path'),
  cp = require('node:child_process')
const ff = (...args) =>
  cp.execFileSync('ffmpeg', ['-nostdin', '-v', 'error', '-xerror', ...args], {
    windowsHide: true,
    timeout: 120000,
    maxBuffer: 16 * 1024 * 1024,
  })
async function run() {
  const folder = workspace()
  const evidence = []
  for (const [name, opts] of [
    [
      'desktop60',
      { fps: 60, scenario: 'issue1-4k', delay: process.argv.includes('--extended') ? 38670 : 7200 },
    ],
    ['desktop30', { fps: 30, scenario: 'issue1-4k', delay: 5800 }],
    ['software30', { fps: 30, software: true, delay: 5300 }],
  ]) {
    const capture = await take(folder, name, opts)
    console.log(name, capture.log, capture.elapsed)
    const result = inspect(capture.src)
    console.log(JSON.stringify(result))
    assert(result.frames > opts.fps * 4)
    if (opts.scenario) assert.deepEqual([result.width, result.height], [3840, 2088])
    assert.equal(result.fps, opts.fps + '/1')
    assert(
      Math.abs(result.duration - capture.elapsed) < 0.25,
      'lost wall time ' + capture.elapsed + ' vs ' + result.duration,
    )
    assert.equal(result.idr[0], 0)
    assert.deepEqual(result.idr, result.keys)
    assert(result.maxGap <= 2.01, 'long GOP')
    assert(result.moof >= 2 && result.mdat >= 2)
    assert(result.fillerPercent < 1, 'excessive filler')
    assert(!capture.log.includes('overloaded'))
    const policy = capture.log
      .split(/\r?\n/)
      .find((s) => s.startsWith('avc '))
      .split(' ')
      .slice(1)
      .map(Number)
    assert.equal(await checkAVC(capture.src, result.duration, policy[4]), null)
    const frames = ff('-i', capture.src, '-vf', 'scale=192:108', '-an', '-f', 'framemd5', '-')
      .toString()
      .split(/\r?\n/)
      .filter((x) => x.startsWith('0,'))
      .map((line) => line.split(',').pop())
    const unique = new Set(frames).size
    assert.equal(frames.length, result.frames)
    assert(unique > result.frames * 0.25, 'missing motion')
    evidence.push({
      name,
      ...result,
      elapsed: +capture.elapsed.toFixed(3),
      unique,
      negotiated: { gop: policy[0], mode: policy[1], mean: policy[2], force: !!policy[3], target: policy[4] },
    })
  }
  const recovery = require('../recovery.cjs')
  const src = path.join(folder, 'desktop60.dogscwin'),
    dest = path.join(folder, 'restored.dogscwin')
  const video = path.join(src, 'screen.mp4')
  const n = fs.statSync(video).size
  fs.writeFileSync(path.join(src, 'recording.json'), JSON.stringify({ v: 1, fps: 60 }))
  fs.mkdirSync(dest)
  // Truncate only this disposable fixture, never a user project.
  const data = fs.readFileSync(video)
  const at = data.lastIndexOf(Buffer.from('mdat'))
  assert(at > 0 && at + 20 < n)
  fs.truncateSync(video, at + 20)
  await recovery.recover(src, dest)
  const restored = path.join(dest, 'screen.mp4')
  const info = inspect(restored)
  ff('-i', restored, '-f', 'null', '-')
  console.log('recovered after missing final fragment', info.frames, info.duration)
  assert(info.frames > 0 && info.frames < evidence[0].frames)
  assert.equal(fs.statSync(video).size, at + 20)
  const report = {
    recordings: evidence,
    recoveredFrames: info.frames,
    source:
      'Private Windows composition visual, WGC, D3D11 and Media Foundation. The local machine is not an RX 9070.',
  }
  fs.writeFileSync(
    path.resolve(__dirname, '../qa/issue1-encoded.json'),
    JSON.stringify(report, null, 2) + '\n',
  )
}
run().catch((e) => {
  console.error(e)
  process.exitCode = 1
})
