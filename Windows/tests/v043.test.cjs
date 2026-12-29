const { test } = require('node:test'),
  assert = require('node:assert/strict')
const fs = require('node:fs/promises'),
  path = require('node:path'),
  os = require('node:os')
async function testProject() {
  const m = await import('../ui/model.mjs'),
    a = { name: 'test.mp4', duration: 8, kind: 'video' },
    p = m.project()
  p.assets = [a]
  p.clips = [m.newClip(a)]
  return { p, m, a }
}
test('MCP-38 marker_add validates, never mutates on proposal, survives trim and retiming', async () => {
  const { p, m } = await testProject(),
    { proposal } = await import('../ui/operations.mjs')
  const ctx = { p, revision: 'abc' },
    q = proposal(ctx, 'marker_add', { name: 'look here', start: 1, end: 4 })
  assert.equal(p.notes.length, 0)
  assert.throws(() => proposal(ctx, 'marker_add', { start: -1 }))
  assert.throws(() => proposal(ctx, 'marker_add', { start: 1, end: 9 }))
  assert.throws(() => proposal(ctx, 'marker_add', { start: 1, revision: 'bad' }))
  m.trim(q, q.clips[0].id, 'in', 2)
  assert.deepEqual(
    q.notes.map((n) => [n.start, n.end]),
    [[0, 2]],
  )
  m.speed(q, q.clips[0].id, 2)
  assert.deepEqual(
    q.notes.map((n) => [n.start, n.end]),
    [[0, 1]],
  )
  const r = proposal(ctx, 'marker_add', { start: 7 })
  m.split(r, 4)
  m.moveClips(r, [r.clips[1].id], 0)
  assert.equal(r.notes[0].start, 3)
})
test('MCP-37 analysis survives visual edits, blocked partial words, gap size and timing correct', async () => {
  const { p } = await testProject(),
    { previewCuts, audioSignature } = await import('../ui/review.mjs')
  const analysis = {
    id: 'a',
    signature: audioSignature(p),
    words: [
      { start: 0.5, end: 1, text: 'first' },
      { start: 2, end: 3, text: 'um' },
      { start: 4, end: 5, text: 'end' },
    ],
    pauses: [{ start: 1, end: 2, id: 0 }],
  }
  p.settings.padding = 10
  p.captions.push({ start: 1, end: 2, text: 'new' })
  const args = { analysisId: 'a', wordRanges: [{ from: 1, to: 1 }], pauses: [{ id: 0, keep: 0.5 }] }
  const a = previewCuts(p, analysis, args)
  assert.equal(a.estimatedDuration, 6.5)
  assert.equal(a.remainingWords[1].id, 2)
  assert.equal(a.blockedCuts.length, 0)
  assert.equal(
    previewCuts(p, analysis, { analysisId: 'a', ranges: [{ start: 0.7, end: 1.1 }] }).blockedCuts.length,
    1,
  )
  p.clips[0].rate = 2
  assert.throws(() => previewCuts(p, analysis, args))
})
test('V43-01 copy only chosen fields to the same class, preserve sources and times', async () => {
  const { p, m } = await testProject(),
    { applyAttributes } = await import('../ui/annotations.mjs')
  m.split(p, 4)
  m.split(p, 6)
  const [a, b, c] = p.clips
  a.volume = 0.25
  a.optics = { depth: 0.77 }
  applyAttributes(p, a, [b.id, c.id], ['id', 'start', 'length', 'volume', 'optics'])
  assert.deepEqual([b.start, b.length, c.start, c.length], [4, 2, 6, 2])
  assert.equal(b.volume, 0.25)
  assert.equal(c.volume, 0.25)
  assert.notEqual(b.id, c.id)
  b.optics.depth = 0.42
  assert.equal(c.optics.depth, 0.77)
  const { rangeProject } = await import('../ui/commands.mjs')
  assert.equal(m.duration(rangeProject(p, b.id, new Set([b.id, c.id]))), 4)
  assert.throws(() => rangeProject(p, a.id, new Set([a.id, c.id])))
})
test('V43-02 crop range insertion respects source clock and dependent tracks', async () => {
  const { p, m, a } = await testProject()
  p.notes = [{ start: 1, end: 5 }]
  const ins = m.insertClip(p, { ...a, inPoint: 2, outPoint: 4 }, 3)
  assert.equal(ins.start, 2)
  assert.equal(ins.length, 2)
  assert.equal(m.duration(p), 10)
  assert.deepEqual(p.notes, [{ start: 1, end: 7 }])
})
test('V43-03 vault handles concurrent reads, corrupt data, traversal, project-specific cleanup', async () => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'dogsc-vault-'))
  let id = 'a'
  const v = require('../vault.cjs')(dir, () => id),
    key = 'a'.repeat(64)
  await assert.rejects(v.cacheGet('../a'))
  assert.equal(await v.cachePut(key, Buffer.from('A'), 1), true)
  id = 'b'
  assert.equal(await v.cacheGet(key), null)
  await v.cachePut(key, Buffer.from('B'), 1)
  assert.equal((await v.cacheInfo()).other, 65)
  await v.cacheInfo('others')
  assert.equal((await v.cacheGet(key)).toString(), 'B')
  id = 'a'
  assert.equal(await v.cacheGet(key), null)
  id = 'b'
  const sub = path.join(dir, 'PreparedVideo-v043'),
    file = path.join(sub, (await fs.readdir(sub))[0])
  await fs.writeFile(file, 'X'.repeat(65))
  assert.equal(await v.cacheGet(key), null)
  await v.cacheInfo('all')
  await fs.rmdir(sub)
  await fs.rmdir(dir)
})
test('V43-04 only newer Windows releases with matching file name and digest', () => {
  const { choose, compare } = require('../updater.cjs'),
    asset = { name: 'DogSC-Windows-0.4.3-beta.1-x64.zip', size: 200, digest: 'sha256:' + 'a'.repeat(64) }
  const r = { tag_name: 'windows-0.4.3-beta.1', assets: [asset] }
  assert(compare('0.4.3', '0.4.3-beta.2') > 0)
  assert(compare('0.4.3-beta.11', '0.4.3-beta.9') > 0)
  assert.equal(choose([r], '0.1.0-beta.2').name, asset.name)
  assert.equal(choose([{ ...r, draft: true }], '0.1.0-beta.2'), null)
  assert.equal(choose([r], '0.4.3-beta.1'), null)
  assert.equal(choose([{ ...r, assets: [{ ...asset, digest: '' }] }], '0.1.0-beta.2'), null)
})
test('V43-05 all nine source sound banks and both original motion samples decode and mix', async () => {
  const { p } = await testProject(),
    { samples, cues, mixCues } = await import('../ui/foley.mjs')
  global.host = {
    call: async (op, name) =>
      name.endsWith('.soft')
        ? require('node:child_process').execFileSync('bin/DogUtilities.exe', ['sample', name])
        : fs.readFile(
            path.join(
              '../Resources/Support/Soundtrack',
              name === 'FeltKeys' ? '' : 'Interaction',
              name + '.pcm',
            ),
          ),
  }
  for (const name of [
    'Walnut',
    'FeltKeys',
    'Laptop',
    'Typewriter',
    'QuietSwitch',
    'CrispSwitch',
    'Trackpad',
    'BassPush',
    'BassReturn',
    'push.soft',
    'slide.soft',
  ]) {
    const bank = await samples(name)
    assert(bank[0].l.some((x) => x !== 0))
    assert(bank[0].lead < bank[0].l.length)
  }
  p.assets[0].events = [[1, 0.3, 0.2, 1]]
  p.overlays = [{ id: 'id', type: '按键', typing: true, ticks: [0, 0.2], start: 2, end: 3 }]
  Object.assign(p.settings, { clickVoice: 'QuietSwitch', motionVoice: 'BassPush', typingVoice: 'Laptop' })
  const list = await cues(p, { zones: [[3, 4, 0.25]] })
  assert.equal(list.length, 5)
  const l = new Float32Array(5 * 48000),
    r = new Float32Array(l.length)
  mixCues(list, l, r, 0)
  assert(l.some((x) => x > 0.01) && r.some((x) => x > 0.01))
  p.overlays[0].muted = true
  assert.equal((await cues(p)).length, 1)
})
test('V43-06 lens scope and segment, selection and shot precedence', async () => {
  const { opticsAt } = await import('../ui/optics.mjs')
  const s = { optics: { vignetteOn: true, scope: '仅运镜' } }
  assert.equal(opticsAt(s, {}, [], 1), null)
  assert(opticsAt(s, {}, [], 1.5).vignetteOn)
  assert.equal(
    opticsAt(
      s,
      { optics: { texture: '胶片' } },
      [
        { type: '画面效果', optics: { texture: '录像带' } },
        { type: '屏幕 3D', optics: { texture: '微距' } },
      ],
      1,
    ).texture,
    '微距',
  )
})

test('V43-07 zoom envelope cannot use the next recording at a cut', async () => {
  const { p, m, a } = await testProject()
  a.duration = 3
  a.events = [
    [0.2, 0.3, 0.4, 0],
    [2.85, 0.3, 0.4, 1],
  ]
  const b = { ...a, name: 'other.mp4', events: [[0.03, 0.78, 0.4, 1]] }
  p.assets.push(b)
  p.clips = [m.newClip(a), m.newClip(b)]
  const data = m.planInput(p)
  assert.deepEqual(data.recordingCuts, [3])
  const buf = require('node:child_process').execFileSync('bin/DogPlanner.exe', [], {
    input: JSON.stringify(data),
    windowsHide: true,
  })
  const plan = JSON.parse(buf.subarray(0, buf.indexOf(10)).toString())
  assert.equal(plan.zones.length, 2)
  assert(plan.zones[0][1] + plan.zones[0][2] <= 3.00001)
  assert(plan.zones[1][0] >= 3)
})

test('FILE-06 truncated final fragmented MP4, recovery keeps complete video and marker without changing source', async () => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'dogsc-checkpoint-'))
  const src = path.join(root, 'in.dogscwin'),
    dest = path.join(root, 'out.dogscwin')
  const media = path.join(src, 'screen.mp4')
  const exec = (bin, args) => require('node:child_process').execFileSync(bin, args, { windowsHide: true })
  await fs.mkdir(src)
  await fs.mkdir(dest)
  try {
    exec('ffmpeg', [
      '-nostdin',
      '-v',
      'error',
      '-f',
      'lavfi',
      '-i',
      'testsrc2=size=320x180:rate=30:duration=4',
      '-c:v',
      'libx264',
      '-g',
      '30',
      '-movflags',
      'frag_keyframe+empty_moov',
      '-an',
      media,
    ])
    const buf = await fs.readFile(media),
      end = buf.lastIndexOf(Buffer.from('mdat')) + 128
    assert(end > 3000 && end < buf.length)
    await fs.truncate(media, end)
    await fs.writeFile(path.join(src, 'recording.json'), JSON.stringify({ v: 1, fps: 30 }))
    await fs.writeFile(path.join(src, 'events.csv'), '1.05,0,0,4\n')
    const recovery = require('../recovery.cjs')
    const rows = await recovery.pending(root)
    assert.deepEqual(
      rows.map((r) => r.name),
      ['in.dogscwin'],
    )
    const result = await recovery.recover(src, dest)
    assert.deepEqual(result.events, [[1.05, 0, 0, 4]])
    assert.deepEqual(await fs.readFile(media), buf.subarray(0, end))
    const restored = path.join(dest, 'screen.mp4')
    exec('ffmpeg', ['-nostdin', '-v', 'error', '-xerror', '-i', restored, '-f', 'null', '-'])
    const frames = JSON.parse(
      exec('ffprobe', ['-v', 'error', '-show_streams', '-count_frames', '-of', 'json', restored]),
    ).streams[0].nb_read_frames
    assert.equal(+frames, 90)
  } finally {
    for (const name of ['screen.mp4', 'events.csv', 'recording.json'])
      await fs.unlink(path.join(src, name)).catch(() => {})
    await fs.unlink(path.join(dest, 'screen.mp4')).catch(() => {})
    for (const dir of [src, dest, root]) await fs.rmdir(dir).catch(() => {})
  }
})

test('batch clipboard preserves cuts, per-clip styles and linked audio', async () => {
  const { p, m } = await testProject(),
    { copyGroup, pasteGroup } = await import('../ui/clipboard.mjs')
  p.clips[0].scene = { radius: 32 }
  m.split(p, 3)
  m.split(p, 6)
  p.clips[1].scene.radius = 15
  assert.equal(p.clips[0].scene.radius, 32)
  const v = { type: '画中画', id: m.uid(), asset: p.assets[0].name, start: 1, end: 2, volume: 0 }
  const a = { ...v, type: '声音', parent: v.id, id: m.uid(), volume: 0.9 }
  v.link = a.id
  p.overlays = [v, a]
  const group = copyGroup(p, new Set([p.clips[0].id, p.clips[1].id, v.id, a.id]))
  const { project: q, copies } = pasteGroup(p, group, 8)
  assert.equal(m.duration(q), 14)
  assert.equal(q.clips.length, 5)
  assert.equal(copies.length, 4)
  assert.equal(q.clips[3].scene.radius, 32)
  assert.equal(q.clips[4].scene.radius, 15)
  assert.equal(q.overlays[2].start, 9)
  assert.equal(q.overlays[2].link, q.overlays[3].id)
  assert.equal(q.overlays[3].parent, q.overlays[2].id)
  assert.equal(p.clips.length, 3)
  assert.throws(() => pasteGroup(p, copyGroup(p, new Set([v.id, a.id])), 7.9))
  assert.equal(p.overlays.length, 2)
})
