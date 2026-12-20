const { test } = require('node:test'),
  assert = require('node:assert/strict')
const { swift } = require('../exchange.cjs')
const { randomUUID } = require('crypto')
const source = '00000000-0000-0000-0000-000000000001'
const run = (timeline, operations) => swift('--timeline', { timeline, durations: { [source]: 20 }, operations })
test('Swift batch executes original split / trim / remove / merge / move / speed / insert', async () => {
  const a = randomUUID(),
    b = randomUUID(),
    c = randomUUID()
  const timeline = {
    sourceSequence: {
      kind: 'edited',
      segments: [{ id: a, sourceStart: 0, sourceDuration: 10, playbackRate: 1 }],
    },
  }
  const commands = [
    { kind: 'split', id: b, value: 6 },
    { kind: 'merge', id: a, other: b },
    { kind: 'in', id: a, value: 2 },
    { kind: 'out', id: a, value: 7 },
    { kind: 'speed', id: a, value: 2 },
    {
      kind: 'insert',
      id: c,
      value: 3.5,
      segments: [{ id: c, sourceStart: 11, sourceDuration: 3, playbackRate: 1 }],
    },
    { kind: 'move', id: c, value: 0 },
    { kind: 'remove', id: a },
  ]
  const result = await run(timeline, commands)
  const segments = result.sourceSequence.segments
  assert.equal(segments.length, 1)
  assert.equal(segments[0].id.toLowerCase(), c)
  assert.equal(segments[0].sourceStart, 11)
  assert.equal(segments[0].sourceDuration, 3)
  await assert.rejects(run(result, [{ kind: 'remove', id: c }]))
})
test('Swift oracle for EDIT-01 confirms exact post-trim mask and subtitle times', async () => {
  const template = await swift('--template')
  const t = template.timeline,
    c = t.sourceSequence.segments[0]
  c.sourceDuration = 10
  t.zoomClips = []
  for (const o of [...t.mosaicClips, ...t.subtitleCues]) o.timing = { startTime: 4, duration: 2 }
  const result = await run(t, [{ kind: 'in', id: c.id, value: 2 }])
  for (const o of [...result.mosaicClips, ...result.subtitleCues]) {
    assert.equal(o.timing.startTime, 2)
    assert.equal(o.timing.duration, 2)
  }
})
