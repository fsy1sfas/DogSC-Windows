import { clamp, uid } from './model.mjs'
// Measure local RMS in half-second windows. The ceiling bounds boost to 12 dB,
// keeps silence quiet and leaves a 1 dB sample-peak margin before mixing.
export function envelope(levels) {
  const target = Math.pow(10, -19 / 20),
    ceiling = Math.pow(10, -1 / 20)
  const out = levels.map(({ squares, count, peak }) => {
    const rms = Math.sqrt(squares / Math.max(1, count))
    return {
      level: rms,
      cap: ceiling / Math.max(0.0001, peak),
      gain: rms < 0.002 ? 1 : clamp(target / rms, 0.1, 4),
    }
  })
  return out.map((b, i) => ({
    level: b.level,
    gain: Math.min(b.gain, b.cap),
    cap: b.cap,
  }))
}
export async function analyze(rec) {
  if (!rec?.audio) return
  if (rec.measured) return rec.measured
  rec.measured = (async () => {
    const levels = Array.from({ length: Math.ceil(rec.duration * 2) + 1 }, () => ({
      squares: 0,
      count: 0,
      peak: 0,
    }))
    const bins = (rec.wave = new Float32Array(1200))
    for await (const { buffer: b, timestamp: t } of rec.audio.buffers()) {
      for (let ch = 0; ch < b.numberOfChannels; ch++) {
        const x = b.getChannelData(ch)
        for (let i = 0; i < x.length; i++) {
          const pos = t + i / b.sampleRate,
            bucket = levels[Math.floor(pos * 2)]
          if (!bucket) continue
          bucket.squares += x[i] ** 2
          bucket.count++
          bucket.peak = Math.max(bucket.peak, Math.abs(x[i]))
          const k = Math.floor((pos / rec.duration) * bins.length)
          if (k >= 0 && k < bins.length) bins[k] = Math.max(bins[k], Math.abs(x[i]))
        }
      }
    }
    rec.envelope = envelope(levels)
  })().catch((e) => {
    rec.measured = null
    throw e
  })
  return rec.measured
}
export function gainAt(rec, t) {
  const env = rec?.envelope
  if (!env) return 1
  const i = Math.floor(t * 2),
    b = env[i]
  if (!b) return 1
  const u = t * 2 - i
  const a = u < 0.5 ? env[i - 1] : env[i + 1],
    k = Math.max(0, Math.abs(u - 0.5) - 0.3) * 2.5
  return Math.min(b.cap, b.gain * (1 - k) + (a?.gain ?? b.gain) * k)
}
export function duckAt(rec, t) {
  const env = rec?.envelope
  if (!env) return 1
  const z = t * 2,
    i = Math.floor(z),
    x = z - i
  if (env[i]?.level > 0.012) return 0.32
  if (env[i - 1]?.level > 0.012 && x < 0.6) return 0.32 + (0.68 * x) / 0.6
  if (env[i + 1]?.level > 0.012 && x > 0.84) return 1 - (0.68 * (x - 0.84)) / 0.16
  return 1
}
export function detach(p, o) {
  if (o.type !== '画中画' || o.link) throw Error('此处没有可分离的画中画声音')
  const id = uid()
  p.overlays.push({ ...o, id, type: '声音', parent: o.id, volume: o.volume ?? 1 })
  o.link = id
  o.volume = 0
}
export function relink(p, o) {
  const clip = p.overlays.find((c) => c.id === o.link && c.parent === o.id)
  if (!clip) throw Error('对应的音频片段已经移除')
  o.volume = clip.volume
  o.fade = clip.fade
  p.overlays = p.overlays.filter((c) => c !== clip)
  delete o.link
}
export function cameraTime(asset, t, offset = 0) {
  const anchors = asset.sync || []
  if (!anchors.length) return t + offset
  const next = anchors.findIndex((a) => a.time >= t)
  if (next === 0) return t + offset + anchors[0].offset
  if (next < 0) return t + offset + anchors.at(-1).offset
  const left = anchors[next - 1],
    right = anchors[next],
    u = (t - left.time) / (right.time - left.time)
  return t + offset + left.offset * (1 - u) + right.offset * u
}
export function anchor(asset, t, offset) {
  asset.sync = [
    ...(asset.sync || []).filter((a) => Math.abs(t - a.time) > 0.01),
    { time: t, offset: clamp(offset, -10, 10) },
  ].sort((a, b) => a.time - b.time)
}
let context
export function previewGain(rec, value) {
  const el = rec.el
  if (!rec.gainNode && value > 1 && typeof AudioContext !== 'undefined') {
    try {
      context ??= new AudioContext()
      const gain = context.createGain(),
        source = context.createMediaElementSource(el)
      source.connect(gain).connect(context.destination)
      rec.gainNode = gain
      rec.sourceNode = source
    } catch {}
  }
  if (rec.gainNode) {
    if (context.state === 'suspended') context.resume().catch(() => {})
    el.volume = 1
    rec.gainNode.gain.setTargetAtTime(value, context.currentTime, 0.01)
  } else el.volume = clamp(value)
}
