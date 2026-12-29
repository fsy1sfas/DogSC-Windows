import { uid, duration, clamp, time, layout, speed } from './model.mjs'

export function marker(p, start, end = start, name = '') {
  if (
    !Number.isFinite(start) ||
    !Number.isFinite(end) ||
    start < 0 ||
    end < start ||
    end > duration(p) + 1e-6 ||
    typeof name !== 'string' ||
    name.length > 256
  )
    throw Error('标记超出时间线或名称过长')
  const note = { id: uid(), start, end, name: name.trim() }
  ;(p.notes ??= []).push(note)
  return note
}
export const targets = (ctx) =>
  [...ctx.p.clips, ...ctx.p.captions, ...ctx.p.overlays].filter((o) =>
    ctx.multi?.size ? ctx.multi.has(o.id) : o.id === ctx.selected,
  )
const groups = {
  画布: ['scene'],
  裁切: ['crop'],
  速度: ['rate'],
  音量与淡入淡出: ['volume', 'fadeIn', 'fadeOut', 'muted'],
  画面效果: ['depth', 'vignette', 'grain', 'effectX', 'effectY', 'exposure', 'optics'],
  位置与尺寸: ['x', 'y', 'w', 'h', 'scale', 'angle', 'rotation', 'radius', 'opacity'],
  颜色与样式: [
    'color',
    'size',
    'font',
    'strength',
    'style',
    'shape',
    'bg',
    'bold',
    'animation',
    'animate',
    'fade',
    'stroke',
    'align',
    'mirror',
  ],
  运镜: [
    'rx',
    'ry',
    'rz',
    'tiltX',
    'tiltY',
    'tiltZ',
    'perspective',
    'transition',
    'ease',
    'blur',
    'zoom',
    'pitch',
    'yaw',
    'roll',
  ],
}
export function attributes(source) {
  return Object.entries(groups)
    .map(([name, keys]) => [
      name,
      keys.filter((k) => Object.hasOwn(source, k) && !(k === 'rate' && (source.freeze || source.type))),
    ])
    .filter(([, keys]) => keys.length)
}
export function applyAttributes(p, source, ids, keys) {
  const allowed = new Set(attributes(source).flatMap((x) => x[1]))
  const list = [...p.clips, ...p.overlays, ...p.captions].filter(
    (x) => ids.includes(x.id) && x.type === source.type,
  )
  if (!list.length) throw Error('请先选中同类片段')
  for (const o of list) {
    for (const key of keys) if (allowed.has(key) && key !== 'rate') o[key] = structuredClone(source[key])
  }
  if (keys.includes('rate') && allowed.has('rate'))
    for (const c of list.reverse()) if (!c.freeze && c.rate !== source.rate) speed(p, c.id, source.rate)
}
export function pastePicker(ctx, source) {
  const { $, p, guard, hide, edit, esc } = ctx
  if (!source) throw Error('先用 Ctrl+C 复制片段')
  const ids = targets(ctx)
    .filter((o) => o.type === source.type)
    .map((o) => o.id)
  if (!ids.length) throw Error('请选中同类片段再粘贴属性')
  const choices = attributes(source)
  if (!choices.length) throw Error('此片段暂无可复制的样式')
  ctx.popup(
    '<h2>粘贴属性</h2><p>应用到 ' +
      ids.length +
      ' 个同类片段</p>' +
      choices
        .map(
          ([n], i) =>
            '<label class="row"><input type="checkbox" data-prop="' + i + '" checked>' + esc(n) + '</label>',
        )
        .join('') +
      '<div class="row"><button id="cancelAttrs">取消</button><button class="accent" id="pasteAttrs">粘贴</button></div>',
  )
  $('cancelAttrs').onclick = hide
  $('pasteAttrs').onclick = guard(() => {
    const keys = [...document.querySelectorAll('[data-prop]:checked')].flatMap(
      (e) => choices[+e.dataset.prop][1],
    )
    if (!keys.length) return
    hide()
    edit(() => applyAttributes(p, source, ids, keys))
  })
}
export function noteDialog(ctx, note, legacy = -1) {
  const { $, p, esc, hide, edit, guard } = ctx
  const d = duration(p)
  ctx.popup(
    '<h2>编辑标记</h2><input id="markName" maxlength="256" placeholder="标记名称或画面要求" value="' +
      esc(note.name) +
      '"><div class="row">' +
      ['start', 'end']
        .map(
          (k, i) =>
            '<label>' +
            (i ? '结束' : '开始') +
            ' <input style="width:100px" type="number" min="0" step=".01" max="' +
            d +
            '" id="note-' +
            k +
            '" value="' +
            note[k] +
            '"></label>',
        )
        .join('') +
      '</div><div class="row"><button id="markDelete">删除</button><span class="spacer"></span><button id="markCancel">取消</button><button class="accent" id="markSave">完成</button></div>',
  )
  const discard = () => {
    if (legacy >= 0) p.markers.splice(legacy, 1)
    else p.notes = p.notes.filter((n) => n.id !== note.id)
  }
  $('markCancel').onclick = hide
  $('markDelete').onclick = () => {
    hide()
    edit(discard, false)
  }
  $('markSave').onclick = guard(() => {
    const start = $('note-start').valueAsNumber,
      end = $('note-end').valueAsNumber
    const tmp = { clips: p.clips }
    const updated = marker(tmp, start, end, $('markName').value)
    hide()
    edit(() => {
      discard()
      ;(p.notes ??= []).push({ ...updated, id: note.id || updated.id })
    }, false)
  })
  $('markName').onkeydown = (e) => {
    if (e.key === 'Enter' && !e.isComposing) $('markSave').click()
  }
  $('markName').select()
}
export function timelineMenu(ctx, { note, legacy = -1, id, ruler = false }) {
  const { $, p, hide, edit, guard } = ctx
  if (id && !ctx.multi.has(id)) ctx.select(id)
  const ranges = note
    ? [note]
    : [...layout(p).map((x) => ({ ...x, id: x.c.id })), ...p.overlays, ...p.captions].filter(
        (x) => x.id === ctx.selected || ctx.multi.has(x.id),
      )
  const actions = []
  if (note) actions.push(['编辑标记', () => noteDialog(ctx, note, legacy)])
  if (!note && ruler) actions.push(['在播放头添加标记', () => edit(() => marker(p, ctx.t), false)])
  if (!ruler && ranges.some((r) => r.end > r.start))
    actions.push(['预渲染所选范围', () => ctx.prepare(ranges)])
  if (ruler || note)
    actions.push([
      '清除所有标记',
      () =>
        edit(() => {
          p.markers = []
          p.notes = []
        }, false),
    ])
  if (id) {
    actions.push([
      '复制属性',
      () => {
        ctx.copiedGroup = null
        ctx.copied = structuredClone(targets(ctx).find((o) => o.id === id))
      },
    ])
    if (ctx.copied) actions.push(['粘贴属性…', () => pastePicker(ctx, ctx.copied)])
    actions.push(['删除所选片段', ctx.removeSelection])
  }
  ctx.popup(
    '<div class="stack">' +
      actions.map(([n], i) => '<button data-act="' + i + '">' + n + '</button>').join('') +
      '<button id="cancelMenu">取消</button></div>',
  )
  $('cancelMenu').onclick = hide
  for (const el of document.querySelectorAll('[data-act]'))
    el.onclick = guard(() => {
      hide()
      return actions[+el.dataset.act][1]()
    })
}
export function decorateRuler(ctx, ruler, k, atPointer) {
  const { p, stop, seek, edit, icon, refresh, multi } = ctx
  function draw(n, i = -1) {
    const el = document.createElement('button')
    el.className = 'time-note' + (n.end > n.start ? ' interval' : '')
    el.style.left = n.start * k + 'px'
    if (n.end > n.start) el.style.width = (n.end - n.start) * k + 'px'
    el.innerHTML = icon('bookmark')
    el.append(n.name || '')
    el.title =
      (n.name || '标记') + '  ' + time(n.start) + (n.end > n.start ? ' – ' + time(n.end) : '') + ' · 双击编辑'
    el.onpointerdown = (e) => {
      e.stopPropagation()
      if (e.button !== 0 || !e.altKey) return
      stop()
      const at = n.start
      el.setPointerCapture(e.pointerId)
      el.onpointermove = (ev) => {
        const to = atPointer(ev)
        el.style.left = Math.min(at, to) * k + 'px'
        el.style.width = Math.abs(at - to) * k + 'px'
        el.classList.add('interval')
      }
      ctx.cancelDrag = () => {
        el.onpointerup = el.onpointermove = ctx.cancelDrag = null
        refresh()
      }
      el.onpointerup = (ev) => {
        const to = atPointer(ev)
        el.onpointerup = el.onpointermove = ctx.cancelDrag = null
        edit(() => {
          if (i >= 0) p.markers.splice(i, 1)
          else p.notes = p.notes.filter((v) => v.id !== n.id)
          marker(
            p,
            Math.min(at, to),
            Math.abs(at - to) < 0.02 ? Math.min(duration(p), at + 1) : Math.max(at, to),
            n.name,
          )
        }, false)
      }
    }
    el.onclick = () => {
      stop()
      seek(n.start)
    }
    el.onkeydown = (e) => {
      if (e.key === 'F2') {
        e.preventDefault()
        noteDialog(ctx, n, i)
      }
    }
    el.ondblclick = (e) => {
      e.stopPropagation()
      noteDialog(ctx, n, i)
    }
    el.oncontextmenu = (e) => {
      e.preventDefault()
      e.stopPropagation()
      timelineMenu(ctx, { note: n, legacy: i })
    }
    ruler.append(el)
  }
  p.markers.forEach((t, i) => draw({ start: t, end: t, name: '' }, i))
  for (const n of p.notes || []) draw(n)
  ruler.ondblclick = (e) => {
    if (e.button === 0 && !e.altKey) edit(() => marker(p, atPointer(e)), false)
  }
  ruler.oncontextmenu = (e) => {
    e.preventDefault()
    timelineMenu(ctx, { ruler: true })
  }
  ruler.onpointerdown = (e) => {
    e.stopPropagation()
    if (e.button !== 0) return
    stop()
    const first = atPointer(e),
      x = e.clientX,
      y = e.clientY,
      box = ctx.$('lanes'),
      bounds = box.getBoundingClientRect()
    const ghost = document.createElement('div')
    ghost.className = 'marquee'
    box.append(ghost)
    ruler.setPointerCapture(e.pointerId)
    let mode = e.altKey ? 'range' : 'seek'
    const cleanup = () => {
      ruler.onlostpointercapture = ruler.onpointerup = ruler.onpointermove = null
      ghost.remove()
      ctx.cancelDrag = null
    }
    ruler.onlostpointercapture = ctx.cancelDrag = cleanup
    ruler.onpointermove = (ev) => {
      if (mode === 'seek' && ev.clientY > y + 9) mode = 'box'
      if (mode === 'seek') {
        seek(atPointer(ev))
        return
      }
      Object.assign(ghost.style, {
        left: Math.min(x, ev.clientX) - bounds.left + 'px',
        top: y - bounds.top + 'px',
        width: Math.abs(ev.clientX - x) + 'px',
        height: mode === 'range' ? '18px' : Math.max(1, ev.clientY - y) + 'px',
      })
    }
    ruler.onpointerup = (ev) => {
      cleanup()
      const end = atPointer(ev)
      if (mode === 'range' && Math.abs(end - first) > 0.01)
        edit(() => marker(p, Math.min(first, end), Math.max(first, end)), false)
      else if (mode === 'box') {
        if (!e.ctrlKey) multi.clear()
        for (const el of box.querySelectorAll('.clip[data-clip]')) {
          const b = el.getBoundingClientRect()
          if (
            b.bottom >= y &&
            b.top <= ev.clientY &&
            b.right >= Math.min(x, ev.clientX) &&
            b.left <= Math.max(x, ev.clientX)
          )
            multi.add(el.dataset.clip)
        }
        ctx.selectQuiet([...multi].at(-1) || null)
        refresh()
      } else seek(end)
    }
  }
}
