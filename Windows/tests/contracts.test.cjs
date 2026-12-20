const { test } = require('node:test')
const assert = require('node:assert/strict'),
  fs = require('node:fs'),
  path = require('node:path'),
  os = require('node:os')
const { Readable } = require('node:stream'),
  { EventEmitter } = require('node:events')
const { execFileSync: exec } = require('node:child_process'),
  { swift } = require('../exchange.cjs')
const { download } = require('../downloads.cjs')
for (const [id, kind] of [
  ['MCP-04', 'image'],
  ['MCP-05', 'sound'],
]) {
  test(id + ' synthetic HTTPS response, public URL, provenance, format and byte checks', async (t) => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'dog-media-'))
    t.after(() => fs.rmSync(dir, { recursive: true, force: true }))
    const args = {
      sourceURL: 'https://source.example/item',
      url: 'https://download.example/file',
      name: 'sample',
      licenseURL: 'https://source.example/license',
    }
    const wav = path.join(dir, 'ding.wav')
    if (kind === 'sound')
      exec(path.join(__dirname, '../bin/DogUtilities.exe'), ['sound', wav], {
        input: JSON.stringify([{ type: 'ding', duration: 1 }]),
      })
    const data =
      kind === 'image'
        ? fs.readFileSync(path.join(__dirname, '../../docs/images/windows-editor.png'))
        : fs.readFileSync(wav)
    // Only substitute the transport. All validation, file creation and
    // provenance handling use the production import path.
    const dns = require('node:dns').promises,
      https = require('node:https')
    t.mock.method(dns, 'lookup', async () => [{ address: '93.184.216.34' }])
    let body = data
    t.mock.method(https, 'get', (url, opts, handler) => {
      const r = Readable.from([body])
      r.statusCode = 200
      setImmediate(() => handler(r))
      return new EventEmitter()
    })
    const file = await download(dir, kind, args)
    assert.deepEqual(fs.readFileSync(path.join(dir, file.name)), data)
    assert.equal(file.source, args.sourceURL)
    if (kind === 'sound') assert.equal(file.license, args.licenseURL)
    exec('ffmpeg', ['-v', 'error', '-xerror', '-i', path.join(dir, file.name), '-f', 'null', '-'])
    body = Buffer.from('not a supported resource')
    await assert.rejects(download(dir, kind, args))
    await assert.rejects(download(dir, kind, { ...args, url: 'http://localhost/' }))
  })
}
test('PUB-02 synthetic source parity: direct Swift timeline and independent editor clocks, annotated differences', async () => {
  const m = await import('../ui/model.mjs'),
    ed = await import('../ui/native-edit.mjs')
  const p = m.project(),
    a = {
      name: 'source.mp4',
      w: 1280,
      h: 720,
      duration: 12,
      kind: 'video',
      events: [
        [1, 0.5, 0.5, 1],
        [7, 0.2, 0.24, 1],
      ],
    }
  const c = m.newClip(a)
  p.assets = [a]
  p.clips = [c]
  p.markers = [1, 6, 7]
  p.captions = [{ type: '字幕', id: m.uid(), start: 4, end: 6, text: '测试' }]
  p.overlays = [
    { type: '柔化', id: m.uid(), start: 4, end: 6, x: 0.43, y: 0.35, w: 0.21, h: 0.33, strength: 14 },
  ]
  const right = m.uid()
  const ops = [
    { kind: 'in', id: c.id, value: 2 },
    { kind: 'out', id: c.id, value: 9 },
    { kind: 'split', id: right, value: 6 },
  ]
  const r = ed.fromReply(p, await swift('--timeline', ed.asRequest(p, ops)), ops)
  m.trim(p, c.id, 'in', 2)
  m.trim(p, c.id, 'out', 11)
  m.split(p, 6)
  for (const key of ['overlays', 'captions', 'markers']) assert.deepEqual(r[key], p[key])
  assert.equal(r.clips.length, 2)
  for (let i = 0; i < 270; i++) {
    const t = i / 30
    assert(Math.abs(m.position(p, t).source - m.position(r, t).source) < 1e-9)
  }
  const check = m.planInput(p, 30)
  assert.equal(check.events.filter((e) => e[3] === 1).length, 1)
  // Visual evidence in EDIT-05, EDIT-07, VIS-03 and VIS-05 exercises the actual
  // Windows encoder. This test does not claim a Mac hardware comparison.
})
test('AV-09 source sync endpoints and interpolation after a recording trim', async () => {
  const m = await import('../ui/model.mjs'),
    a = await import('../ui/audio.mjs')
  const p = m.project(),
    source = { kind: 'video', name: 'test.mp4', duration: 12 }
  p.assets = [source]
  p.clips.push(m.newClip(source))
  a.anchor(source, 2, -0.08)
  a.anchor(source, 10, 0.22)
  m.trim(p, p.clips[0].id, 'in', 1)
  for (const [t, expected] of [
    [1, 1.92],
    [5, 6.07],
    [9, 10.22],
  ])
    assert(Math.abs(a.cameraTime(source, m.position(p, t).source) - expected) < 1e-8)
})
