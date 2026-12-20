const { test, before } = require('node:test'),
  assert = require('node:assert/strict')
let m
before(async () => (m = await import('../ui/model.mjs')))
function data() {
  const p = m.project()
  const a = { name: 'test.mp4', duration: 10 }
  p.assets = [a]
  p.clips = [m.newClip(a)]
  p.overlays = ['声音', '画中画'].map((type) => ({
    id: m.uid(),
    type,
    asset: 'overlay',
    start: 1,
    end: 9,
    offset: 2,
    rate: 1,
    fade: false,
  }))
  return p
}
test('overlay media after a middle ripple cannot replay deleted content', () => {
  const p = data()
  const drop = m.split(p, 3)
  m.split(p, 6)
  m.remove(p, drop.id)
  for (const k of ['声音', '画中画']) {
    const a = p.overlays.filter((o) => o.type === k)
    assert.deepEqual(
      a.map((o) => [o.start, o.end, o.offset]),
      [
        [1, 3, 2],
        [3, 6, 7],
      ],
    )
    assert.notEqual(a[0].id, a[1].id)
  }
})
test('cut through start of a double-rate video advances the source offset', () => {
  const p = data()
  p.overlays[1].rate = 2
  m.trim(p, p.clips[0].id, 'in', 3)
  assert.equal(p.overlays[1].offset, 6)
  assert.equal(p.overlays[1].start, 0)
})
test('retime changes the rate of the retained middle part only', () => {
  const p = data(),
    c = m.split(p, 3)
  m.split(p, 7)
  m.speed(p, c.id, 2)
  const a = p.overlays.filter((o) => o.type === '画中画')
  assert.deepEqual(
    a.map((o) => [o.start, o.end, o.offset, o.rate]),
    [
      [1, 3, 2, 1],
      [3, 5, 4, 2],
      [5, 7, 8, 1],
    ],
  )
})
test('freeze at exact mask start protects held frame; freeze at end leaves next frame clear', () => {
  const p = data()
  p.overlays = [{ type: '柔化', start: 2, end: 4 }]
  m.freeze(p, 2, 1)
  assert.deepEqual([p.overlays[0].start, p.overlays[0].end], [2, 5])
  m.freeze(p, 5, 1)
  assert.equal(p.overlays[0].end, 5)
})
