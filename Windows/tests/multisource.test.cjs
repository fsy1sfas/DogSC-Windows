const { test } = require('node:test'),
  assert = require('node:assert/strict')
const { swift } = require('../exchange.cjs')
async function setup() {
  const m = await import('../ui/model.mjs'),
    edit = await import('../ui/native-edit.mjs')
  const p = m.project(),
    asset = (n, x) => ({
      name: n + '.mp4',
      w: 1280,
      h: 720,
      kind: 'video',
      duration: 6,
      events: [
        [0.25, x, 0.4, 0],
        [1, x, 0.3, 1],
      ],
      system: n + '.wav',
      mic: n + '-voice.wav',
    })
  p.assets = [asset('a', 0.2), asset('b', 0.8)]
  p.clips = p.assets.map(m.newClip)
  p.markers = [1.2, 8.1]
  return { m, p, edit }
}
test('EDIT-08 native 1x, 2x and 100x round-trip vs Windows source clocks', async () => {
  const { m, p, edit } = await setup()
  p.clips.pop()
  const b = m.split(p, 2),
    c = m.split(p, 4)
  const send = async (op) =>
    Object.assign(p, edit.fromReply(p, await swift('--timeline', edit.asRequest(p, [op])), [op]))
  await send({ kind: 'speed', id: b.id, value: 2 })
  await send({ kind: 'speed', id: c.id, value: 100 })
  const again = JSON.parse(JSON.stringify(p))
  assert.deepEqual(
    again.clips.map((c) => c.rate),
    [1, 2, 100],
  )
  assert.equal(m.duration(again), 3.02)
  for (const [t, src] of [
    [0.5, 0.5],
    [2.6, 3.2],
    [3.01, 5],
  ])
    assert(Math.abs(m.position(again, t).source - src) < 1e-7)
})
test('EDIT-11 source order, audio association, click tracks and markers survive a two-source move', async () => {
  const { m, p, edit } = await setup()
  const op = { kind: 'move', id: p.clips[1].id, value: 0 }
  const original = structuredClone(p)
  Object.assign(p, edit.fromReply(p, await swift('--timeline', edit.asRequest(p, [op])), [op]))
  assert.equal(m.position(p, 0.2).c.asset, 'b.mp4')
  assert.deepEqual(
    p.clips.map((c) => p.assets.find((a) => a.name === c.asset).system),
    ['b.wav', 'a.wav'],
  )
  assert.deepEqual(
    m
      .projectedEvents(p)
      .filter((e) => e[3] === 1)
      .map((e) => e[1]),
    [0.8, 0.2],
  )
  original.overlays = [
    { id: m.uid(), type: '声音', asset: 'independent', start: 4, end: 9, offset: 1, rate: 1 },
  ]
  m.moveClips(original, [op.id], 0)
  assert.deepEqual(
    p.markers.map((t) => +t.toFixed(3)),
    [2.1, 7.2],
  )
  assert.deepEqual(p.markers, original.markers)
  assert.deepEqual(
    original.overlays.map((o) => [o.start, o.end, o.offset]),
    [
      [10, 12, 1],
      [0, 3, 3],
    ],
  )
})
test('VIS-06 a source with later pointer data never briefly renders the previous cursor', async () => {
  const { m, p } = await setup()
  const input = m.planInput(p)
  const evs = input.events
  assert(evs.some((e) => e[0] === 6 && e[3] === 3))
  assert(evs.some((e) => e[0] === 6.25 && e[1] === 0.8))
  assert(!evs.some((e) => e[0] < 6 && e[1] === 0.8))
})
test('SUB-11 stale model edit cannot overwrite a manual change', async () => {
  const { p } = await setup(),
    { proposal } = await import('../ui/operations.mjs')
  const old = structuredClone(p)
  assert.throws(() =>
    proposal({ p, revision: 'after' }, 'settings_set', { revision: 'before', patch: { padding: 7 } }),
  )
  assert.deepEqual(p, old)
})
test('Windows Antigravity request/result schema from the original protocol, no remote model', () => {
  const { payload, response } = require('../assistant.cjs')
  assert.equal(JSON.parse(payload('agy', '示例')).message.content, '示例')
  assert.equal(response('agy', '{"event":"result","result":{"status":"SUCCESS","response":"OK"}}\n'), 'OK')
  assert.throws(() => response('agy', '{"event":"result","result":{"status":"ERROR"}}\n'))
})
