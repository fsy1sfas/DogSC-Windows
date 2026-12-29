// Local, non-interactive smoke test. No desktop capture, permissions or external media.
import {
  Output,
  WebMOutputFormat,
  CanvasSource,
  BufferTarget,
} from '../node_modules/mediabunny/dist/bundles/mediabunny.min.mjs'
import { uid, newClip, split } from './model.mjs'
export async function run() {
  const s = window.qa.state
  qa.show('island')
  qa.roll(0)
  if (!s.$('wheel').textContent.includes('屏幕')) throw Error('录制条不可用')
  qa.show('home')
  const canvas = document.createElement('canvas')
  canvas.width = 640
  canvas.height = 360
  const g = canvas.getContext('2d')
  const target = new BufferTarget(),
    mux = new Output({ format: new WebMOutputFormat(), target })
  const video = new CanvasSource(canvas, { codec: 'vp9', bitrate: 1500000 })
  mux.addVideoTrack(video, { frameRate: 30 })
  await mux.start()
  for (let i = 0; i < 89; i++) {
    g.fillStyle = '#17284c'
    g.fillRect(0, 0, 640, 360)
    g.fillStyle = '#58dacb'
    g.fillRect(20 + 6 * i, 110, 73, 110)
    g.fillStyle = '#fff'
    g.font = '24px Segoe UI'
    g.fillText('DogSC  /  ' + i, 24, 54)
    await video.add(i / 30, 1 / 30)
  }
  video.close()
  await mux.finalize()
  const f = await s.call('cam', new Uint8Array(target.buffer))
  const a = await s.addFile(f, 'video', {
    duration: 89 / 30,
    events: [
      [0, 0.2, 0.3, 0],
      [0.5, 0.4, 0.3, 1],
      [1.5, 0.8, 0.7, 1],
    ],
  })
  s.p.clips = [newClip(a)]
  split(s.p, 1.1)
  s.p.notes = [{ id: uid(), name: 'Test', start: 0.4, end: 1.4 }]
  s.p.markers = [1.25]
  s.p.captions = [{ id: uid(), type: '字幕', start: 0.6, end: 1.3, text: 'DogSC 0.4.3' }]
  Object.assign(s.p.settings, {
    resolution: '1080p',
    fps: 30,
    clickVoice: 'CrispSwitch',
    clickVolume: 0.4,
    codec: 'avc',
  })
  await s.save(false)
  const recent = await s.call('recent')
  await qa.loadProject(await s.call('recentOpen', recent[0]))
  if (
    s.p.notes[0].name !== 'Test' ||
    s.p.markers[0] !== 1.25 ||
    s.p.clips.length !== 2 ||
    !s.plan?.zones.length
  )
    throw Error('工程状态不匹配')
  const output = await qa.exportFilm(
    s.p,
    qa.media,
    () => {},
    () => false,
  )
  return { valid: true, clips: s.p.clips.length, markers: s.p.markers.length, output }
}
