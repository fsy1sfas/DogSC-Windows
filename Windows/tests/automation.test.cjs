const { before, test } = require('node:test'),
  assert = require('node:assert/strict')
const { tools } = require('../mcp.cjs'),
  { spawnSync } = require('node:child_process')
const fs = require('node:fs'),
  path = require('node:path'),
  os = require('node:os')
let m, applyOp, describe, proposal, p, ctx
before(async () => {
  m = await import('../ui/model.mjs')
  ;({ applyOp, describe, proposal } = await import('../ui/operations.mjs'))
  const fixture = () => {
    const q = m.project()
    q.assets = [
      {
        name: 'v.mp4',
        duration: 6,
        kind: 'video',
        events: [
          [0.5, 0.3, 0.7, 1],
          [1, 0.6, 0.4, 2],
        ],
      },
      { name: 'f.png', kind: 'image' },
      { name: 'a.wav', kind: 'music', duration: 4 },
    ]
    q.clips = [m.newClip(q.assets[0])]
    q.captions = [{ id: m.uid(), type: '字幕', text: '原文', start: 1, end: 3 }]
    return q
  }
  p = fixture()
  ctx = { p, revision: 'test', t: 1.25 }
})
test('Every advertised schema originates from the actual Swift catalog', () => {
  const r = spawnSync('bin/DogUtilities.exe', ['catalog'])
  assert.equal(r.status, 0)
  const original = JSON.parse(r.stdout)
  assert.equal(original.length, 36)
  for (const t of tools) assert.deepEqual(t.inputSchema, original.find((s) => s.name === t.name).inputSchema)
})
test('MCP-01 read title, duration, playhead, and counts', () => {
  const r = describe(ctx, 'project_summary', {})
  assert.equal(r.duration, 6)
  assert.equal(r.time, 1.25)
  assert.equal(r.title, p.title)
  assert.equal(r.clips, 1)
  assert.equal(r.captions, 1)
})
test('MCP-06 attach project audio with authored volume and start', () => {
  const next = proposal(ctx, 'timeline_add_audio', { path: 'a.wav', start: 1, volume: 0.5 })
  const o = next.overlays[0]
  assert.deepEqual([o.asset, o.start, o.end, o.volume], ['a.wav', 1, 5, 0.5])
  assert.throws(() => proposal(ctx, 'timeline_add_audio', { path: 'unknown.wav', start: 0 }))
})
test('MCP-07 attach a masked video above camera at a normalized position', () => {
  const o = proposal(ctx, 'timeline_add_video', {
    path: 'v.mp4',
    start: 1,
    x: 0.1,
    y: 0.9,
    maskShape: '圆形',
    cameraMode: 'videoInFront',
  }).overlays[0]
  assert.deepEqual(
    [o.type, o.start, o.end, o.x, o.y, o.mask, o.layer],
    ['画中画', 1, 6, 0.1, 0.9, '圆形', '视频在上'],
  )
})
test('MCP-08 read bilingual cue text, ID and timing', () => {
  const q = structuredClone(p)
  q.captions[0].text = '原文\nTranslation'
  assert.deepEqual(describe({ ...ctx, p: q }, 'subtitles_get', {}).cues, q.captions)
})
test('MCP-09 apply text only, retain timing, reject stale updates', () => {
  const id = p.captions[0].id
  const a = { revision: 'test', cues: [{ id, text: '修订', secondary: 'Revised' }] }
  assert.deepEqual(proposal(ctx, 'subtitles_update_text', a).captions[0], {
    ...p.captions[0],
    text: '修订\nRevised',
  })
  assert.throws(() => proposal(ctx, 'subtitles_update_text', { ...a, revision: 'old' }))
})
test('MCP-10 replacement is atomic and invalid intervals are rejected', () => {
  const orig = JSON.stringify(p)
  const cues = [
    { start: 0, end: 1, text: '一' },
    { start: 1, end: 3, text: '二' },
  ]
  assert.equal(proposal(ctx, 'subtitles_set', { cues }).captions.length, 2)
  assert.throws(() => proposal(ctx, 'subtitles_set', { cues: [...cues, { start: 2, end: 9, text: '三' }] }))
  assert.equal(JSON.stringify(p), orig)
})
test('MCP-16 real Swift sound engine writes deterministic 48kHz stereo PCM', (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'dog-audio-'))
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }))
  const render = (k) => {
    const f = path.join(dir, k + '.wav')
    const r = spawnSync('bin/DogUtilities.exe', ['sound', f], {
      input: JSON.stringify([
        { type: 'ding', at: 0, duration: 0.25 },
        { type: 'pop', at: 0.3, duration: 0.15 },
      ]),
    })
    assert.equal(r.status, 0)
    return fs.readFileSync(f)
  }
  const b = render(1)
  assert.equal(b.readUInt32LE(24), 48000)
  assert.equal(b.readUInt16LE(22), 2)
  assert.deepEqual(b, render(2))
  assert(b.subarray(44).some((v) => v > 0))
  assert(b.length >= 86440)
})
test('MCP-18 inspect all timeline IDs, markers and output positions', () => {
  const q = structuredClone(p)
  m.split(q, 2)
  q.markers = [1.6]
  const r = describe({ ...ctx, p: q }, 'timeline_get', {})
  assert.equal(r.main[1].start, 2)
  assert.equal(r.main[1].c.id, q.clips[1].id)
  assert.deepEqual(r.markers, [1.6])
})
test('MCP-19 inspect two objects and filter unknown IDs', () => {
  const ids = [p.clips[0].id, p.captions[0].id]
  assert.deepEqual(
    describe(ctx, 'timeline_inspect', { ids: ids.concat('bad') }).objects.map((o) => o.id),
    ids,
  )
  assert.equal(describe(ctx, 'timeline_inspect', { ids: ['bad'] }).objects.length, 0)
})
test('MCP-20 multi-object proposal is isolated and invalid fields fail', () => {
  const changes = [
    { id: p.clips[0].id, patch: { volume: 0.2 } },
    { id: p.captions[0].id, patch: { text: '第二版' } },
  ]
  const q = proposal(ctx, 'timeline_update', { changes })
  assert.equal(q.clips[0].volume, 0.2)
  assert.equal(q.captions[0].text, '第二版')
  assert.throws(() =>
    proposal(ctx, 'timeline_update', { changes: [...changes, { id: p.clips[0].id, patch: { volume: 30 } }] }),
  )
  assert.equal(p.clips[0].volume, 1)
})
test('MCP-21 insert a project sticker, bounds and opacity preserved', () => {
  const o = proposal(ctx, 'timeline_add_sticker', {
    path: 'f.png',
    x: 0.7,
    y: 0.4,
    start: 1,
    end: 3,
    opacity: 0.4,
  }).overlays[0]
  assert.deepEqual([o.asset, o.x, o.y, o.opacity, o.start, o.end], ['f.png', 0.7, 0.4, 0.4, 1, 3])
})
test('MCP-23 remove specific object only and reject an unknown ID', () => {
  const q = proposal(ctx, 'timeline_remove', { ids: [p.captions[0].id] })
  assert.equal(q.captions.length, 0)
  assert.deepEqual(q.clips, p.clips)
  assert.throws(() => proposal(ctx, 'timeline_remove', { ids: ['bad'] }))
})
test('MCP-24 pointer interval uses the output timeline and event filters', () => {
  assert.deepEqual(describe(ctx, 'pointer_events', { from: 0.7, to: 2, kinds: ['rightClick'] }), [
    { time: 1, x: 0.6, y: 0.4, kind: 'rightClick' },
  ])
})
test('MCP-28 read project capture and render settings', () => {
  const s = describe(ctx, 'settings_get', {})
  assert.deepEqual(s, p.settings)
  s.padding = 0
  assert.equal(p.settings.padding, 6)
})
test('MCP-29 reject invalid ranges and do not partially apply', () => {
  const s = proposal(ctx, 'settings_set', { patch: { scale: 2, shadow: 50 } }).settings
  assert.equal(s.scale, 2)
  assert.equal(s.shadow, 50)
  assert.throws(() => proposal(ctx, 'settings_set', { patch: { scale: 3, shadow: 101 } }))
  assert.equal(p.settings.scale, 1.6)
})
test('MCP-30 provide real Windows keyboard actions', () => {
  const result = describe(ctx, 'app_help', {})
  assert(result.includes('Ctrl+S') && result.includes('Ctrl+E') && result.includes('Ctrl+/'))
})
test('MCP-34 group timed words and reject stale analyses', () => {
  const analysis = {
    id: 'session-1',
    revision: 'test',
    words: [
      { text: '你', start: 0.2, end: 0.4 },
      { text: '好', start: 0.45, end: 0.67 },
    ],
  }
  const args = { analysisId: analysis.id, cues: [{ from: 0, to: 1 }] }
  const q = proposal({ ...ctx, analysis }, 'subtitles_set_from_words', args)
  assert.deepEqual([q.captions[0].text, q.captions[0].start, q.captions[0].end], ['你好', 0.2, 0.67])
  assert.throws(() => proposal(ctx, 'subtitles_set_from_words', args))
})
test('MCP-35 align to speech without replacing corrected text', () => {
  const analysis = { revision: 'test', cues: [{ text: '错误', start: 2, end: 4 }] }
  const q = proposal({ ...ctx, analysis }, 'subtitles_align_to_speech', {})
  assert.deepEqual(q.captions[0], { ...p.captions[0], start: 2, end: 4 })
})
