import {
  layout,
  position,
  duration,
  clamp,
  split,
  trim,
  uid,
  mediaTime,
  timedMedia,
  ripple,
  remove,
} from './model.mjs'
const object = (ctx) => [...ctx.p.captions, ...ctx.p.overlays].find((o) => o.id === ctx.selected)
export async function cut(ctx, op, t = ctx.t, primary = false) {
  const p = ctx.p,
    o = !primary && object(ctx),
    seg = position(p, t)
  if (o) {
    if (t <= o.start + 0.003 || t >= o.end - 0.003) return
    ctx.edit(() => {
      const bucket = o.type === '字幕' ? p.captions : p.overlays
      if (op === 'split') {
        const right = { ...o, start: t, id: uid() }
        if (timedMedia(o)) {
          right.offset = mediaTime(o, t)
          right.noFadeIn = true
          o.noFadeOut = true
        }
        o.end = t
        bucket.splice(bucket.indexOf(o) + 1, 0, right)
        ctx.selectQuiet(right.id)
      } else if (op === 'in') {
        if (timedMedia(o)) o.offset = mediaTime(o, t)
        o.start = t
      } else o.end = t
    })
    return
  }
  if (!seg || t - seg.start < 0.04 || seg.end - t < 0.04) return
  const c = seg.c,
    id = op === 'split' ? uid() : c.id
  await ctx.runEdit(
    [{ kind: op, id, value: t }],
    () => {
      if (op === 'split') {
        ctx.selectQuiet(split(p, t)?.id)
        return
      }
      if (c.freeze) {
        const [a, b] = op === 'in' ? [seg.start, t] : [t, seg.end]
        c.freeze -= b - a
        ripple(p, a, b, 0)
      } else trim(p, c.id, op, seg.source)
      ctx.selectQuiet(id)
    },
    id,
  )
  if (op === 'in') ctx.seek(seg.start)
}
export async function join(ctx, index) {
  const [a, b] = ctx.p.clips.slice(index, index + 2)
  if (
    !a ||
    !b ||
    a.asset !== b.asset ||
    a.freeze ||
    b.freeze ||
    a.rate !== b.rate ||
    a.volume !== b.volume ||
    Math.abs(a.start + a.length - b.start) > 1e-5
  )
    throw Error('仅可合并同一素材中起止相连、速度和音量相同的片段')
  await ctx.runEdit(
    [{ kind: 'merge', id: a.id, other: b.id }],
    () => {
      a.length += b.length
      ctx.p.clips.splice(index + 1, 1)
      ctx.selectQuiet(a.id)
    },
    a.id,
  )
}
export function rangeProject(p, id) {
  const region = layout(p).find((s) => s.c.id === id)
  if (!region) throw Error('请先选择要导出的主轨片段')
  const copy = structuredClone(p)
  if (region.end < duration(p)) ripple(copy, region.end, duration(p), 0)
  if (region.start > 0) ripple(copy, 0, region.start, 0)
  copy.clips = [{ ...region.c }]
  return copy
}
export function paste(ctx, source, attributes = false) {
  const o = object(ctx)
  if (!source) return false
  if (attributes) {
    if (!o || source.type !== o.type) throw Error('请选中同类片段再粘贴属性')
    ctx.edit(() => {
      const preserve = [
        'id',
        'asset',
        'type',
        'start',
        'end',
        'text',
        'offset',
        'x',
        'y',
        'layer',
        'noFadeIn',
        'noFadeOut',
      ]
      for (const [k, v] of Object.entries(source)) if (!preserve.includes(k)) o[k] = structuredClone(v)
    })
    return true
  }
  const t = ctx.hoverTime ?? ctx.t,
    end = Math.min(duration(ctx.p), t + source.end - source.start)
  if (end - t < 0.01) return false
  ctx.edit(() => {
    const clone = { ...structuredClone(source), id: uid(), start: t, end }
    ;(clone.type === '字幕' ? ctx.p.captions : ctx.p.overlays).push(clone)
    ctx.selectQuiet(clone.id)
  })
  return true
}
export function hotkeys(ctx, h) {
  const { $, guard, stop, seek, edit } = ctx
  let copied
  window.addEventListener(
    'keydown',
    guard(async (e) => {
      if (e.defaultPrevented || e.isComposing || e.target.isContentEditable || ctx.busy) return
      if ($('modal').open || /INPUT|TEXTAREA|SELECT/.test(e.target.tagName)) return
      const ctrl = e.ctrlKey || e.metaKey,
        key = e.key.toLowerCase()
      if (ctrl && key === 'o' && !$('home').hidden) {
        e.preventDefault()
        $('open').click()
        return
      }
      if ($('editor').hidden) return
      if (ctrl) {
        const action = { s: 'save', z: e.shiftKey ? 'redo' : 'undo', y: 'redo', e: 'export', b: 'split' }[key]
        if (action) {
          e.preventDefault()
          $(action).click()
          return
        }
        switch (key) {
          case 'c':
            if (object(ctx)) {
              e.preventDefault()
              copied = structuredClone(object(ctx))
            }
            break
          case 'v':
            e.preventDefault()
            if (e.shiftKey || copied) paste(ctx, copied, e.shiftKey)
            else await h.pasteImage()
            break
          case '/':
            e.preventDefault()
            h.help()
            break
          case '[':
            e.preventDefault()
            ctx.select(null)
            break
          case 'k':
            e.preventDefault()
            h.panel('AI')
            $('prompt')?.focus()
            break
          case 'o':
            e.preventDefault()
            await h.open()
            break
          case 'l':
            if (e.altKey) {
              e.preventDefault()
              h.toggle('library')
            }
            break
          case 'i':
            if (e.altKey) {
              e.preventDefault()
              await h.importProject()
            }
            break
          case ',':
            e.preventDefault()
            h.settings()
            break
        }
        return
      }
      if (e.altKey && key === 'x') {
        e.preventDefault()
        h.exportSelected()
        return
      }
      if (e.altKey || (e.repeat && !key.startsWith('arrow'))) return
      const a = { s: 'split', q: 'in', w: 'out' }[key]
      if (a) {
        e.preventDefault()
        await cut(ctx, a)
        return
      }
      if (key === 'arrowleft' || key === 'arrowright') {
        e.preventDefault()
        stop()
        seek(ctx.t + ((key === 'arrowright' ? 1 : -1) * (e.shiftKey ? 5 : 1)) / ctx.p.settings.fps)
        return
      }
      const button = { ' ': 'play', delete: 'delete', backspace: 'delete', d: 'delete', m: 'add' }[key]
      if (button) {
        e.preventDefault()
        $(button).click()
      }
      if (key === 'escape') {
        e.preventDefault()
        h.cancel()
        ctx.cancelDrag?.()
      }
    }),
  )
}
export function shortcutSheet(ctx) {
  const actions = [
    ['空格', '播放、暂停'],
    ['← / →', '移动一帧'],
    ['Shift + ← / →', '移动五帧'],
    ['S', '分割选中的效果或主轨'],
    ['Q / W', '裁掉片段前半或后半'],
    ['D / Delete', '删除所选片段'],
    ['Alt + 点击', '在点击位置分割主轨'],
    ['Ctrl + C / V', '复制、粘贴效果'],
    ['Ctrl + Shift + V', '只粘贴同类属性'],
    ['Ctrl + Z / Shift + Z', '撤销、重做'],
    ['Ctrl + O / S', '打开、保存'],
    ['Ctrl + E / Alt + X', '导出全片、导出选中主轨'],
    ['Ctrl + K', 'AI 面板'],
    ['Ctrl + Alt + L', '显示或隐藏素材栏'],
    ['Ctrl + [', '返回全片设置'],
    ['Ctrl + /', '快捷键速查'],
    ['Esc', '取消拖动或关闭弹窗'],
  ]
  ctx.popup(
    '<h2>快捷键速查</h2><div style="max-height:60vh;overflow:auto">' +
      actions
        .map(([key, text]) => '<div class="row"><kbd>' + key + '</kbd><span>' + text + '</span></div>')
        .join('') +
      '</div><button id="dismissKeys">关闭</button>',
  )
  ctx.$('dismissKeys').onclick = ctx.hide
}
