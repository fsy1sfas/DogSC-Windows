// Use the production inspector and its input change handler in Chromium.
const assert = require('node:assert/strict')
module.exports = async function checkTrim(js) {
  const observed = await js('(async()=>{' + fixture.toString() + ';return await fixture()})()')
  console.log('EDIT-01 trim 0..2 from 10s', JSON.stringify(observed))
  assert.deepEqual(observed, { length: 8, caption: [2, 4], mask: [2, 4], marks: [3] })
}
async function fixture() {
  const { inspector } = await import('./editor.mjs')
  const m = await import('./model.mjs')
  const p = m.project()
  const a = { kind: 'video', name: 'sample.mp4', duration: 10, w: 1920, h: 1080 }
  const c = m.newClip(a)
  p.assets.push(a)
  p.clips.push(c)
  p.markers = [1, 5]
  p.captions = [{ id: m.uid(), start: 4, end: 6, text: 'camera' }]
  p.overlays = [{ id: m.uid(), start: 4, end: 6, type: '柔化', x: 0.5, y: 0.5, w: 0.3, h: 0.2 }]
  const box = document.createElement('aside')
  const { nativeEdit } = await import('./native-edit.mjs')
  const ctx = {
    p,
    $: () => box,
    selected: c.id,
    icon: () => '',
    esc: String,
    guard: (f) => f,
    edit: (fn) => fn(),
    call: host.call,
    stop() {},
    selectQuiet() {},
  }
  ctx.runEdit = (...args) => nativeEdit(ctx, ...args)
  inspector(ctx)
  const input = [...box.querySelectorAll('input')].find((el) =>
    el.parentElement.textContent.includes('素材入点'),
  )
  if (!input) throw Error('Inspector input missing')
  input.value = '2'
  await input.onchange()
  const range = (o) => [o.start, o.end]
  return { length: m.duration(p), caption: range(p.captions[0]), mask: range(p.overlays[0]), marks: p.markers }
}
