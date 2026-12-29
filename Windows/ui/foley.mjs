import { projectedEvents, clamp } from './model.mjs'
const families = [
  [
    'typing',
    '打字声',
    0.45,
    [
      ['Walnut', '胡桃木', 4],
      ['FeltKeys', '毛毡', 8],
      ['Laptop', '笔记本', 3],
      ['Typewriter', '打字机', 3],
    ],
  ],
  [
    'click',
    '点击声',
    0.4,
    [
      ['QuietSwitch', '轻柔', 2],
      ['CrispSwitch', '清脆', 2],
      ['Trackpad', '触控板', 2],
    ],
  ],
  [
    'motion',
    '运镜音效',
    0.55,
    [
      ['BassPush', '低频', 1, 12363],
      ['push.soft', '原声', 1, 5880],
    ],
  ],
]
const banks = new Map(),
  options = new Map(families.flatMap((f) => f[3]).map((d) => [d[0], d]))
options.set('BassReturn', ['BassReturn', '返回', 1, 6688])
options.set('slide.soft', ['slide.soft', '滑动', 1, 2880])
export async function samples(name) {
  if (!options.has(name)) throw Error('未找到音色')
  if (!banks.has(name))
    banks.set(
      name,
      host
        .call('interactionBank', name)
        .then((raw) => {
          const pcm = new Int16Array(new Uint8Array(raw).buffer),
            ch = name === 'FeltKeys' ? 1 : 2
          const [, , count, lead] = options.get(name),
            length = pcm.length / ch / count
          if (!Number.isInteger(length) || !length) throw Error('音色文件损坏')
          return Array.from({ length: count }, (_, i) => {
            let peak = 0,
              max = 0
            const l = new Float32Array(length),
              r = new Float32Array(length)
            for (let j = 0; j < length; j++) {
              const k = (i * length + j) * ch
              l[j] = pcm[k] / 32768
              r[j] = pcm[k + ch - 1] / 32768
              const a = Math.max(Math.abs(l[j]), Math.abs(r[j]))
              if (a > max) {
                max = a
                peak = j
              }
            }
            return { l, r, lead: lead ?? peak }
          })
        })
        .catch((err) => {
          banks.delete(name)
          throw err
        }),
    )
  return banks.get(name)
}
export async function cues(p, plan) {
  const s = p.settings,
    events = []
  for (const [family, , volume, voices] of families) {
    const name = s[family + 'Voice']
    if (!voices.some((v) => v[0] === name)) continue
    const bank = await samples(name),
      gain = s[family + 'Volume'] ?? volume
    function add(time, level = 1, source = bank) {
      const phase = Math.round(time * 1000) * 0.61803398875
      const take = source[Math.floor((phase % 1) * source.length)]
      const start = (Math.round(time * 24000) - take.lead) / 24000
      events.push({ ...take, start, end: start + take.l.length / 24000, gain: gain * level })
    }
    if (family === 'click') {
      let prev = -10
      for (const [t, , , kind] of projectedEvents(p))
        if (kind === 1 || kind === 2) {
          add(t, t - prev < 0.18 ? 0.3 / 0.52 : 1)
          prev = t
        }
    } else if (family === 'typing') {
      for (const o of p.overlays)
        if (o.type === '按键' && o.typing && !o.muted)
          for (const tick of o.ticks || [0])
            if (tick >= 0 && o.start + tick < o.end)
              add(
                o.start + tick,
                name === 'FeltKeys'
                  ? 0.69
                  : 0.87 + 0.26 * ((Math.round((o.start + tick) * 1000) * 0.41421356237) % 1),
              )
    } else {
      const back = await samples(name === 'BassPush' ? 'BassReturn' : 'slide.soft')
      const zones = [
        ...(plan?.zones || []),
        ...p.overlays.filter((o) => ['屏幕 3D', '推进'].includes(o.type)).map((o) => [o.start, o.end, 0]),
      ]
      for (const [a, b, tail] of zones) {
        const shift = Math.min(0.28, (b - a) / 3)
        add(a + shift)
        add(b + (tail ? tail / 2 : -shift), 1, back)
      }
    }
  }
  return events.sort((x, y) => x.start - y.start)
}
export function mixCues(events, l, r, t, sr = 48000) {
  for (const cue of events || []) {
    if (cue.end <= t || cue.start >= t + l.length / sr) continue
    const offset = Math.round((cue.start - t) * sr)
    const end = Math.min(l.length, offset + Math.round((cue.l.length * sr) / 24000))
    for (let i = Math.max(0, offset); i < end; i++) {
      const x = ((i - offset) * 24000) / sr,
        j = Math.floor(x),
        b = Math.min(j + 1, cue.l.length - 1),
        f = x - j
      l[i] += cue.gain * (cue.l[j] * (1 - f) + cue.l[b] * f)
      r[i] += cue.gain * (cue.r[j] * (1 - f) + cue.r[b] * f)
    }
  }
}
let ac,
  live = [],
  ticket = 0,
  audition
function playSample(cue, delay, offset, rate = 1) {
  ac ??= new AudioContext()
  if (ac.state === 'suspended') ac.resume()
  const buf = ac.createBuffer(2, cue.l.length, 24000)
  buf.copyToChannel(cue.l, 0)
  buf.copyToChannel(cue.r, 1)
  const src = ac.createBufferSource(),
    gain = ac.createGain()
  src.buffer = buf
  src.playbackRate.value = rate
  gain.gain.value = cue.gain
  src.connect(gain).connect(ac.destination)
  src.start(ac.currentTime + Math.max(0, delay), offset)
  return src
}
export function stopCues() {
  ticket++
  for (const s of live) s.stop()
  live = []
}
export async function playCues(ctx) {
  stopCues()
  const token = ticket,
    events = await cues(ctx.p, ctx.plan)
  if (ticket !== token || !ctx.playing) return
  let i = 0
  function schedule() {
    if (ticket !== token || !ctx.playing) return
    const rate = ctx.tempo || 1,
      at = ctx.t
    while (i < events.length && events[i].start < at + 0.18 * rate) {
      const cue = events[i++]
      if (cue.end <= at) continue
      const src = playSample(
        { ...cue, gain: cue.gain * Number(ctx.$('monitorLevel').value) },
        (cue.start - at) / rate,
        Math.max(0, at - cue.start),
        rate,
      )
      live.push(src)
      src.onended = () => (live = live.filter((x) => x !== src))
    }
    if (i < events.length) setTimeout(schedule, 70)
  }
  schedule()
}
export function soundControls(ctx, root, el, field) {
  const s = ctx.p.settings
  for (const [family, label, volume, voices] of families) {
    const key = family + 'Voice',
      vol = family + 'Volume'
    const toggle = el('button', root, 'soundToggle', label + (s[key] ? ' · 已开启' : ' · 关闭'))
    toggle.onclick = () =>
      ctx.edit(() => {
        s[key] = s[key] ? '' : voices[0][0]
        s[vol] ??= volume
      }, false)
    const panel = el('div', root, 'sounds')
    for (const [name, text] of voices) {
      const b = el('button', panel, s[key] === name ? 'active' : '')
      const wave = el('canvas', b)
      wave.width = 144
      wave.height = 32
      el('span', b, '', text)
      b.onclick = () =>
        ctx.edit(() => {
          s[key] = name
          s[vol] ??= volume
        }, false)
      let hover = false,
        sound
      const paint = (a, x = 0) => {
        const g = wave.getContext('2d')
        g.clearRect(0, 0, 144, 32)
        for (let i = 0; i < 48; i++) {
          const from = Math.floor((i * a.length) / 48),
            to = Math.floor(((i + 1) * a.length) / 48)
          let peak = 0
          for (let j = from; j < to; j++) peak = Math.max(peak, Math.abs(a[j]))
          g.fillStyle = i < 48 * x ? '#2876ee' : '#8893a7'
          const h = clamp(peak * 32, 1, 15)
          g.fillRect(3 * i, 16 - h, 2, 2 * h)
        }
      }
      const details = root.closest('details')
      const fill = () => {
        if (details.open && b.isConnected)
          samples(name)
            .then((a) => paint(a[0].l))
            .catch(() => {})
      }
      if (details) {
        details.addEventListener('toggle', fill)
        fill()
      }
      b.onmouseenter = ctx.guard(async () => {
        hover = true
        const [take] = await samples(name)
        if (!hover || !b.isConnected) return
        audition?.stop()
        sound = audition = playSample({ ...take, gain: s[vol] ?? volume }, 0, 0)
        const start = performance.now()
        function tick() {
          const q = ((performance.now() - start) * 24) / take.l.length
          if (q >= 1 || !hover || !b.isConnected) {
            paint(take.l)
            return
          }
          paint(take.l, q)
          requestAnimationFrame(tick)
        }
        tick()
      })
      b.onmouseleave = () => {
        hover = false
        sound?.stop()
      }
    }
    if (s[key]) field(root, s, vol, '音量', 'range', 0, 1, 0.01)
  }
}
