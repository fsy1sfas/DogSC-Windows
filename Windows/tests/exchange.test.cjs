const { test } = require('node:test'),
  assert = require('node:assert/strict'),
  path = require('path'),
  fs = require('fs/promises'),
  os = require('os')
const { readMac, toMac, intoWindows, swift } = require('../exchange.cjs')
test('schema 28 Swift validation and round trip of cuts, subtitle, marker, pointer and zoom', async () => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'dogsc-mac-')),
    model = await import('../ui/model.mjs')
  const p = model.project()
  const a = { kind: 'video', name: 'screen.mp4', duration: 4, w: 960, h: 540, events: [[1, 0.4, 0.6, 1]] }
  p.assets.push(a)
  p.clips.push(model.newClip(a))
  model.split(p, 1.5)
  p.markers.push(2.2)
  p.notes.push({ id: model.uid(), start: 0.25, end: 2.75, name: '标题' })
  p.settings.optics = { focusOn: true, depth: 0.45, texture: '棱镜', vignetteOn: true, vignette: 0.22 }
  Object.assign(p.settings, {
    chrome: '深色浏览器',
    frameScale: 1.3,
    toolbarScale: 0.78,
    frameTitle: '标题',
    browserAddress: 'example.test',
    outerRadius: 19,
    contentRadius: 5,
  })
  p.settings.clickVoice = 'Trackpad'
  p.settings.clickVolume = 0.75
  p.overlays.push({ id: model.uid(), type: '缩放', start: 0.4, end: 1.6, x: 0.25, y: 0.33, scale: 1.8 })
  p.captions.push({ id: model.uid(), type: '字幕', text: '测试\nTest', start: 1, end: 2 })
  await fs.writeFile(path.join(dir, 'screen.mp4'), 'media reference fixture')
  const dest = await toMac(p, dir, path.join(dir, 'Demo.dogscproject'))
  const { mac, assets } = await readMac(path.join(dest, 'project.json'), dir)
  const fresh = model.project()
  fresh.assets.push({ ...a, name: assets[0].screen })
  const result = intoWindows(mac, assets, fresh)
  assert.equal(result.clips.length, 2)
  assert.equal(model.duration(result), 4)
  assert.equal(result.captions[0].text, '测试\nTest')
  assert.deepEqual(result.markers, p.markers)
  assert.deepEqual(
    result.notes.map((n) => [n.start, n.end, n.name]),
    [[0.25, 2.75, '标题']],
  )
  assert.equal(result.settings.optics.texture, '棱镜')
  assert.equal(result.settings.optics.depth, 0.45)
  for (const k of [
    'chrome',
    'frameScale',
    'toolbarScale',
    'frameTitle',
    'browserAddress',
    'outerRadius',
    'contentRadius',
  ])
    assert.equal(result.settings[k], p.settings[k])
  assert.equal(result.settings.clickVoice, 'Trackpad')
  assert.equal(result.settings.clickVolume, 0.75)
  assert.equal(result.overlays[0].scale, 1.8)
  assert.deepEqual(assets[0].events, a.events)
  await assert.rejects(swift('--validate', { ...mac, version: 999 }))
  await assert.rejects(toMac(p, dir, dest))
})
