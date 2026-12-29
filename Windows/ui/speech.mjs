import { progress } from './review.mjs'
import { uid, clamp, duration, split, layout, ripple } from './model.mjs'
import { tracks, mix } from './media.mjs'
export async function speech(ctx, kind) {
  const { p, media, popup, hide, $, call, edit, toast, esc } = ctx
  ctx.stop()
  const stems = tracks(p, media)
  if (!stems.length) throw Error('请先导入带声音的视频，或录制声音')
  const total = duration(p)
  let cancelled = false,
    parts = [],
    words = [],
    runs = [],
    silence = null
  popup(
    '<h2>在本机分析声音</h2><progress id="progress" max="1" value="0"></progress><button id="cancelLocal">停止</button>',
  )
  $('cancelLocal').onclick = () => {
    cancelled = true
    hide()
  }
  try {
    for (let t = 0; t < total - 0.0001; t += 45) {
      progress(ctx, t, '正在分析声音')
      const d = Math.min(45, total - t),
        b = await mix(stems, p.settings, t, d)
      if (cancelled || !$('modal').open) return
      const l = b.getChannelData(0),
        r = b.getChannelData(1),
        pcm = new Int16Array(Math.floor(l.length / 3))
      for (let j = 0, i = 0; j < pcm.length; j++, i += 3)
        pcm[j] = Math.round(
          clamp((l[i] + l[i + 1] + l[i + 2] + r[i] + r[i + 1] + r[i + 2]) / 6, -1, 1) * 32767,
        )
      if (kind === 'gaps') {
        for (let j = 0; j < pcm.length; j += 320) {
          let sum = 0
          for (let k = j; k < Math.min(j + 320, pcm.length); k++) sum += pcm[k] * pcm[k]
          const at = t + j / 16000
          if (Math.sqrt(sum / 320) < 260) {
            if (silence == null) silence = at
          } else if (silence != null) {
            if (at - silence > 0.72) runs.push([silence + 0.12, at - 0.13])
            silence = null
          }
        }
      } else {
        const result = await call('speech', new Uint8Array(pcm.buffer))
        for (const c of result)
          for (const w of c.words || [])
            words.push({ ...w, start: t + w.start, end: Math.min(total, t + w.end) })
        for (const c of result)
          if (c.text && c.end > c.start)
            parts.push({
              id: uid(),
              type: '字幕',
              start: t + c.start,
              end: Math.min(total, t + c.end),
              text: c.text,
            })
      }
      $('progress').value = (t + d) / total
    }
  } finally {
    hide()
  }
  if (cancelled) return
  if (kind === 'analysis') {
    const pauses = []
    for (let i = 1; i < words.length; i++)
      if (words[i].start - words[i - 1].end > 0.42)
        pauses.push({ start: words[i - 1].end, end: words[i].start })
    return { cues: parts, words, pauses }
  }
  if (kind === 'gaps') {
    if (silence != null && total - silence > 0.72) runs.push([silence + 0.12, total - 0.13])
    return reviewCuts(ctx, runs)
  }
  if (!parts.length) throw Error('没有识别到语音，请检查 Windows 语音语言包和音量')
  popup(
    '<h2>识别出 ' +
      parts.length +
      ' 条字幕</h2><div style="max-height:240px;overflow:auto">' +
      parts
        .slice(0, 100)
        .map((c) => '<p>' + esc(c.text) + '</p>')
        .join('') +
      '</div><p class="muted">Windows 本机听写结果，请校对。已有字幕将替换，可撤销。</p><div class="row"><button id="no">取消</button><button id="yes" class="accent">使用字幕</button></div>',
  )
  $('no').onclick = hide
  $('yes').onclick = () => {
    hide()
    edit(() => (p.captions = parts), false)
    toast('字幕已添加')
  }
}
export function reviewCuts(ctx, runs) {
  const { p, popup, hide, $, edit, seek } = ctx
  if (!runs.length) throw Error('未发现可剪的停顿')
  popup(
    '<h2>检查待剪区间</h2><div style="max-height:300px;overflow:auto">' +
      runs
        .map(
          ([a, b], i) =>
            '<label class="row"><input type="checkbox" class="cut" checked value="' +
            i +
            '">' +
            a.toFixed(2) +
            ' – ' +
            b.toFixed(2) +
            ' 秒</label>',
        )
        .join('') +
      '</div><div class="row"><button id="no">取消</button><button id="yes" class="accent">波纹删除</button></div>',
  )
  $('no').onclick = hide
  $('yes').onclick = () => {
    const cuts = [...document.querySelectorAll('.cut:checked')].map((e) => runs[+e.value])
    hide()
    edit(() => {
      for (const [a, b] of cuts.reverse()) {
        if (b - a < 0.05 || b - a >= duration(p) - 0.08) continue
        split(p, b)
        split(p, a)
        const kept = layout(p).filter((seg) => seg.start < a - 0.001 || seg.end > b + 0.001)
        if (!kept.length) continue
        const removed = duration(p) - kept.reduce((total, seg) => total + seg.end - seg.start, 0)
        p.clips = kept.map((seg) => seg.c)
        ripple(p, a, a + removed, 0)
      }
    })
    seek(0)
  }
}
