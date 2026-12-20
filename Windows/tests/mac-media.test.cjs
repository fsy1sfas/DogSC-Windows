'use strict'
const { test } = require('node:test'),
  assert = require('node:assert/strict'),
  fs = require('node:fs/promises'),
  os = require('node:os'),
  path = require('node:path')
const { execFileSync: exec } = require('node:child_process')
const { toMac, readMac, intoWindows, swift } = require('../exchange.cjs')
const ff = (...args) => exec('ffmpeg', ['-nostdin', '-v', 'error', '-xerror', ...args])
test('FILE-10 Mac v28 synthetic MOV + AAC + pointer JSONL + two sources pass the original Swift decoder', async (t) => {
  const m = await import('../ui/model.mjs')
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'DogSC-Swift-reference-'))
  t.after(() => fs.rm(root, { force: true, recursive: true }))
  const p = m.project()
  for (const [n, color, hz] of [
    ['one.mov', 'red', 440],
    ['two.mov', 'blue', 880],
  ]) {
    ff(
      '-f',
      'lavfi',
      '-i',
      'color=c=' + color + ':s=320x180:r=30:d=2',
      '-f',
      'lavfi',
      '-i',
      'sine=r=48000:d=2:f=' + hz,
      '-c:v',
      'libx264',
      '-c:a',
      'aac',
      path.join(root, n),
    )
    const asset = {
      kind: 'video',
      name: n,
      duration: 2,
      w: 320,
      h: 180,
      events: [
        [0.2, 0.7, 0.8, 0],
        [0.5, 0.7, 0.8, 1],
      ],
    }
    p.assets.push(asset)
    p.clips.push(m.newClip(asset))
  }
  p.markers = [0.7, 2.45]
  p.captions = [
    { id: m.uid(), type: '字幕', text: '素材一\nFirst', start: 0.2, end: 1.8 },
    { id: m.uid(), type: '字幕', text: '素材二\nSecond', start: 2, end: 3.96 },
  ]
  p.overlays = [
    { id: m.uid(), type: '缩放', start: 0.4, end: 1.6, scale: 1.6, x: 0.5, y: 0.45 },
    { id: m.uid(), type: '柔化', start: 2.2, end: 3.7, x: 0.55, y: 0.54, w: 0.28, h: 0.12, strength: 22 },
  ]
  const pkg = await toMac(p, root, path.join(root, 'mixed.dogscproject'))
  const dest = path.join(root, 'win.dogscwin')
  await fs.mkdir(dest)
  const imported = await readMac(path.join(pkg, 'project.json'), dest)
  const native = await swift('--validate', imported.mac)
  assert.equal(native.version, 28)
  assert.equal(native.additionalSources.length, 1)
  const q = m.project()
  for (const a of imported.assets) {
    const source = path.join(dest, a.screen)
    const media = JSON.parse(exec('ffprobe', ['-v', 'error', '-show_streams', '-of', 'json', source])).streams
    assert.equal(media[0].codec_name, 'h264')
    assert.equal(media[1].codec_name, 'aac')
    ff('-i', source, '-f', 'null', '-')
    q.assets.push({ name: a.screen, kind: 'video', duration: 2, w: 320, h: 180, events: a.events })
  }
  intoWindows(imported.mac, imported.assets, q)
  assert.equal(m.duration(q), 4)
  assert.deepEqual(q.markers, p.markers)
  assert.deepEqual(m.projectedEvents(q), m.projectedEvents(p))
  assert.equal(q.overlays.length, 2)
  for (let i = 0; i < 2; i++) {
    assert.deepEqual(
      await fs.readFile(path.join(root, p.clips[i].asset)),
      await fs.readFile(path.join(dest, q.clips[i].asset)),
    )
    assert.equal(p.captions[i].text, q.captions[i].text)
  }
  const copy = await toMac(q, dest, path.join(root, 'roundtrip.dogscproject'))
  assert.equal(
    (await swift('--validate', JSON.parse(await fs.readFile(path.join(copy, 'project.json'))))).timeline
      .subtitleCues.length,
    2,
  )
})
