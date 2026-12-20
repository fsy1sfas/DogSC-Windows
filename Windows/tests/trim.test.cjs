const { test, before } = require('node:test'),
  assert = require('node:assert/strict')
let m
before(async () => (m = await import('../ui/model.mjs')))
function setup() {
  const p = m.project(),
    asset = { name: 'a.mp4', duration: 10 },
    c = m.newClip(asset)
  p.assets = [asset]
  p.clips = [c]
  p.markers = [1, 5, 9]
  p.captions = [{ start: 4, end: 6, text: 'only' }]
  p.overlays = [{ start: 4, end: 6, type: '柔化' }]
  return { p, c }
}
function spans(p, from, to) {
  for (const o of [p.captions[0], p.overlays[0]]) assert.deepEqual([o.start, o.end], [from, to])
}
test('EDIT-01 removing the head moves all annotation clocks', () => {
  const { p, c } = setup()
  m.trim(p, c.id, 'in', 2)
  spans(p, 2, 4)
  assert.deepEqual(p.markers, [3, 7])
  assert.equal(m.duration(p), 8)
})
test('EDIT-02 removing the tail retains earlier annotation clocks', () => {
  const { p, c } = setup()
  m.trim(p, c.id, 'out', 7)
  spans(p, 4, 6)
  assert.deepEqual(p.markers, [1, 5])
  assert.equal(m.duration(p), 7)
})
test('EDIT-03 edits on a 2x segment use source seconds and move subsequent clips', () => {
  const { p, c } = setup()
  p.clips.push(m.newClip(p.assets[0]))
  p.markers.push(11)
  m.speed(p, c.id, 2)
  m.trim(p, c.id, 'in', 2)
  spans(p, 1, 2)
  assert.deepEqual(p.markers, [1.5, 3.5, 5])
  assert.equal(m.layout(p)[1].start, 4)
  m.trim(p, c.id, 'in', 0)
  spans(p, 2, 3)
  assert.deepEqual(p.markers, [2.5, 4.5, 6])
  assert.equal(m.layout(p)[1].start, 5)
})
test('EDIT-04 partly removed masks start on the first retained frame', () => {
  const { p, c } = setup()
  m.trim(p, c.id, 'in', 5)
  spans(p, 0, 1)
  assert.deepEqual(p.markers, [0, 4])
  const active = (t) => p.overlays.some((o) => t >= o.start && t < o.end)
  assert(active(0))
  assert(active(29 / 30))
  assert(!active(1))
})
test('trimming a second clip never moves an annotation ending at the seam', () => {
  const { p, c } = setup(),
    second = m.split(p, 6)
  m.trim(p, second.id, 'in', 8)
  m.trim(p, second.id, 'in', 6)
  spans(p, 4, 6)
  assert.equal(m.trim(p, c.id, 'in', NaN), false)
})
test('compare 300 deterministic trim sequences against source positions', () => {
  for (let i = 0; i < 300; i++) {
    const { p, c } = setup(),
      a = (i % 35) / 10,
      b = 6.1 + ((i * 13) % 37) / 10,
      r = 1 + (i % 12)
    m.speed(p, c.id, r)
    m.trim(p, c.id, 'in', a)
    m.trim(p, c.id, 'out', b)
    for (const o of [p.captions[0], p.overlays[0]]) {
      assert(Math.abs(m.position(p, o.start).source - 4) < 1e-6)
      assert(Math.abs(m.position(p, o.end).source - 6) < 1e-6)
    }
  }
})
