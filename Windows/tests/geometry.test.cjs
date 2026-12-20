const { test } = require('node:test'),
  assert = require('node:assert/strict')
test('VIS-11 3D forward/inverse corners after cropping and zooming', async () => {
  const { projection } = await import('../ui/geometry.mjs')
  for (const ax of [-24, 0, 24])
    for (const ay of [-34, 0, 34])
      for (const az of [-15, 0, 15]) {
        const map = projection({
          w: 1920,
          h: 1080,
          ax,
          ay,
          az,
          lens: 1.1,
          sx: -140,
          sy: 80,
          sw: 2112,
          sh: 1040,
          cw: 0.64,
          ch: 0.8,
          cropX: 0.2,
          cropY: 0.1,
          inScale: 0.92,
          vertical: 36,
        })
        for (let i = 0; i <= 8; i++)
          for (let j = 0; j <= 8; j++) {
            const x = 0.2 + (0.64 * i) / 8,
              y = 0.1 + (0.8 * j) / 8
            const [u, v] = map.invert(...map.at(x, y))
            assert(Math.abs(x - u) < 1e-8 && Math.abs(y - v) < 1e-8)
          }
      }
})
test('VIS-19 snap centers, equal gaps, Alt bypass, guides stay on a separate DOM surface', async () => {
  const { snap, createGuides } = await import('../ui/geometry.mjs')
  const target = { x: 0.4, w: 0.1, y: 0.5, h: 0.1 }
  assert.equal(snap(target, [], 'x', 0.503, 0.01).value, 0.5)
  const left = { x: 0.13, w: 0.16 },
    right = { x: 0.77, w: 0.16 }
  const equal = snap(target, [left, right], 'x', 0.452, 0.01)
  assert(Math.abs(equal.value - 0.45) < 0.001)
  assert.equal(equal.guides.length, 4)
  const parent = {
    append() {},
    getBoundingClientRect() {
      return { left: 0, top: 0, width: 800, height: 450 }
    },
  }
  global.document = {
    createElementNS() {
      return { style: {}, setAttribute() {} }
    },
  }
  try {
    const g = createGuides({
      $: () => parent,
      p: { settings: { snap: true }, overlays: [] },
      t: 0,
      media: new Map(),
    })
    const drag = { o: target, offset: [0, 0] }
    g.drag(drag, { clientX: 403, clientY: 225, altKey: false })
    assert.equal(target.x, 0.5)
    g.drag(drag, { clientX: 403, clientY: 225, altKey: true })
    assert.equal(target.x, 403 / 800)
  } finally {
    delete global.document
  }
})
test('EDIT-14 snapping respects disabled mode, chooses nearest edge and uses six screen pixels', async () => {
  const { magneticTime } = await import('../ui/model.mjs')
  const marks = [3, 5, 5.04, 7]
  assert.equal(magneticTime(5.035, marks, 100, true), 5.04)
  assert.equal(magneticTime(5.035, marks, 100, false), 5.035)
  assert.equal(magneticTime(3.058, marks, 100, true), 3)
  assert.equal(magneticTime(3.065, marks, 100, true), 3.065)
  assert.equal(magneticTime(3.065, marks, 40, true), 3)
})
