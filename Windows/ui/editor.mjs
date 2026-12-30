import { selectFrame, frames } from './chrome.mjs'
import { lensControls } from './optics.mjs'
import { soundControls } from './foley.mjs'
import { cropStudio } from './crop.mjs'
import { sourcePicker } from './studio.mjs'
import { targets, decorateRuler, noteDialog, timelineMenu, pastePicker } from './annotations.mjs'
import {
  magneticTime,
  clamp,
  time,
  layout,
  seconds,
  duration,
  speed,
  ripple,
  position,
  trim,
  moveClips,
} from './model.mjs'
import { anchor, detach, relink } from './audio.mjs'
import { palettes } from './render.mjs'
export function library(ctx) {
  const { $, p, media, esc, icon, page, edit, guard, addAsset, addEffect, seek, select } = ctx
  for (const b of document.querySelectorAll('[data-page]'))
    b.classList.toggle('active', b.dataset.page === page)
  $('shelfTitle').textContent = page === 'AI' ? '助手' : page
  const list = $('items')
  list.replaceChildren()
  const stack = document.createElement('div')
  stack.className = 'stack'
  list.append(stack)
  const button = (box, name, fn, ico) => {
    const b = document.createElement('button')
    b.innerHTML = (ico ? icon(ico) : '') + esc(name)
    b.onclick = guard(fn)
    box.append(b)
    return b
  }
  const row = (box, cls = 'row') => {
    const el = document.createElement('div')
    el.className = cls
    box.append(el)
    return el
  }
  if (page === '标题') {
    button(stack, '在播放头添加标题', () => addEffect('文字'), 'plus')
    button(stack, 'HTML 动效', () => ctx.motion(), 'sparkles')
    for (const o of p.overlays.filter((o) => o.type === '文字'))
      button(stack, time(o.start) + ' ' + o.text, () => {
        seek(o.start)
        select(o.id)
      })
  } else if (page === '配乐') {
    button(stack, '导入音频', () => addAsset('music'), 'plus')
    button(stack, '录制旁白', () => $('dub').click(), 'mic')
    button(
      stack,
      '交互音效',
      () => {
        select(null)
        $('sound').open = true
        $('sound').scrollIntoView()
      },
      'audio-lines',
    )
    for (const a of p.assets.filter((a) => a.kind === 'music')) {
      const card = row(stack, 'card')
      button(card, a.label || a.name, () => addEffect('声音', a), 'plus')
      sourcePicker(ctx, a, card, button)
    }
  } else if (page === '素材') {
    const search = document.createElement('input')
    search.id = 'assetSearch'
    search.type = 'search'
    search.placeholder = '搜索素材　Ctrl F'
    search.oninput = () => {
      for (const c of stack.querySelectorAll('.card'))
        c.hidden = !c.textContent.toLowerCase().includes(search.value.trim().toLowerCase())
    }
    stack.append(search)
    const top = row(stack)
    for (const [kind, name] of [
      ['video', '视频'],
      ['image', '图片'],
      ['music', '声音'],
    ])
      button(top, name, () => addAsset(kind), 'plus')
    const extras = row(stack)
    button(
      stack,
      '生成音效',
      () => {
        ctx.popup(
          '<h2>合成音效</h2><label class="row">音效<select id="soundKind">' +
            [
              'click',
              'pop',
              'ding',
              'chime',
              'shimmer',
              'riser',
              'hit',
              'boom',
              'glitch',
              'whoosh',
              'swoosh_down',
              'tick',
              'tone',
            ]
              .map((t) => '<option>' + t + '</option>')
              .join('') +
            '</select></label><label class="row">音量<input type="range" id="soundGain" min=".05" max="1" value=".35" step=".05"></label><button id="soundApply" class="accent">加入时间线</button>',
        )
        $('soundApply').onclick = guard(async () => {
          const name = $('soundKind').value
          const f = await ctx.call('synth', [{ type: name, volume: +$('soundGain').value }])
          ctx.hide()
          addEffect('声音', await ctx.addFile({ ...f, label: name }, 'music'))
        })
      },
      'audio-lines',
    )
    button(extras, 'HTML 动效', () => ctx.motion(), 'sparkles')
    button(
      extras,
      '收藏',
      async () => {
        const rows = await ctx.call('favorites')
        ctx.popup(
          '<h2>收藏素材</h2><div class="stack" style="max-height:320px;overflow:auto">' +
            (rows.map((n, i) => '<button data-fav="' + i + '">' + esc(n) + '</button>').join('') ||
              '暂无收藏，在素材卡片点星号收藏。') +
            '</div><button id="closeLibrary">关闭</button>',
        )
        $('closeLibrary').onclick = ctx.hide
        for (const b of document.querySelectorAll('[data-fav]'))
          b.onclick = guard(async () => {
            const f = await ctx.call('restoreFavorite', rows[+b.dataset.fav])
            ctx.hide()
            await ctx.importFavorite(f)
          })
      },
      'star',
    )
    for (const a of p.assets) {
      const m = media.get(a.name)
      if (!m || a.kind === 'camera') continue
      const card = row(stack, 'card')
      card.draggable = true
      card.ondragstart = (e) => {
        e.dataTransfer.setData('text/dogsc-asset', a.name)
        e.dataTransfer.effectAllowed = 'copy'
      }
      if (m.thumb) {
        const img = document.createElement('img')
        img.src = m.thumb
        card.append(img)
      }
      const title = row(card)
      title.textContent = a.label || a.name
      const tools = row(card)
      button(
        tools,
        '',
        async () => {
          await ctx.call('favorite', m.file.id, a.label)
          ctx.toast('已复制到收藏库')
        },
        'star',
      ).title = '收藏素材'
      sourcePicker(ctx, a, card, button)
      if (a.kind === 'image') {
        button(tools, '贴图', () => addEffect('贴图', a), 'plus')
        button(tools, '设为背景', () => addEffect('背景', a))
      } else if (a.kind === 'video') {
        button(tools, '追加', () => addEffect('追加', a), 'list-end')
        button(tools, '画中画', () => addEffect('画中画', a), 'picture-in-picture-2')
        button(tools, '背景', () => addEffect('背景', a))
      } else button(tools, '加入音轨', () => addEffect('声音', a), 'plus')
    }
  } else if (page === '字幕') {
    const controls = row(stack)
    button(controls, '在播放头添加', () => addEffect('字幕'), 'plus')
    button(controls, '导入', ctx.importSrt)
    button(controls, '导出', ctx.exportSrt)
    button(stack, '本机语音识别', ctx.transcribe, 'audio-lines')
    button(stack, '检测停顿', ctx.trimGaps, 'scissors')
    for (const c of [...p.captions].sort((a, b) => a.start - b.start)) {
      const card = row(stack, 'cue' + (ctx.selected === c.id ? ' current' : ''))
      button(card, time(c.start), () => {
        seek(c.start)
        select(c.id)
      })
      const txt = document.createElement('textarea')
      txt.value = c.text
      txt.title = c.text
      card.append(txt)
      txt.onfocus = () => {
        ctx.stop()
        ctx.checkpoint()
        seek(c.start)
      }
      txt.oninput = () => {
        c.text = txt.value
        ctx.draw()
        timeline(ctx)
      }
    }
  } else if (page === 'AI') {
    ctx.assistant?.(stack)
  } else {
    button(stack, '在当前帧添加标记', () => addEffect('标记'), 'flag')
    p.markers.forEach((t, i) => {
      const controls = row(stack)
      button(controls, time(t), () => seek(t), 'flag')
      button(controls, '', () => noteDialog(ctx, { start: t, end: t, name: '' }, i), 'pencil')
      button(controls, '', () => edit(() => p.markers.splice(i, 1), false), 'x')
    })
    ;(p.notes || []).forEach((n) => {
      const controls = row(stack)
      button(
        controls,
        (n.name || '标记') + ' ' + time(n.start) + (n.end > n.start ? ' – ' + time(n.end) : ''),
        () => seek(n.start),
        'bookmark',
      )
      button(controls, '', () => noteDialog(ctx, n), 'pencil')
    })
  }
}
export function inspector(ctx) {
  const { p, $, selected, icon, esc, guard, edit, draw, refresh, checkpoint, updatePlan } = ctx,
    s = p.settings,
    box = $('inspector')
  const opened = new Set([...box.querySelectorAll('details[open]')].map((e) => e.id))
  const pos = box.dataset.selection === String(selected) ? box.scrollTop : 0
  box.dataset.selection = String(selected)
  box.replaceChildren()
  const el = (tag, root, cls, text) => {
    const n = document.createElement(tag)
    root.append(n)
    n.className = cls || ''
    if (text != null) n.textContent = text
    return n
  }
  const section = (key, name, ico) => {
    const det = el('details', box)
    det.id = key
    det.open = opened.has(key)
    el('summary', det).innerHTML = icon(ico) + esc(name)
    return el('div', det, 'stack')
  }
  function frameFields(container, obj) {
    field(container, obj, 'chrome', '样机', Object.keys(frames))
    if (!obj.chrome || obj.chrome === '无') return
    field(container, obj, 'frameScale', '外框比例', 'range', 0.6, 1.6, 0.01)
    if (!obj.chrome.includes('设备')) {
      field(container, obj, 'toolbarScale', '工具栏高度', 'range', 0.65, 1.6, 0.01)
      const browser = obj.chrome.includes('浏览器')
      field(
        container,
        obj,
        browser ? 'browserAddress' : 'frameTitle',
        browser ? '地址栏文字' : '窗口标题',
        'text',
      ).maxLength = browser ? 240 : 120
    }
    field(container, obj, 'outerRadius', '外圆角', 'range', 0, 160, 1)
    field(container, obj, 'contentRadius', '内圆角', 'range', 0, 160, 1)
  }
  const plans = ['target', 'scale', 'transition', 'cursor', 'hideIdle', 'x', 'y', 'start', 'end']
  function field(parent, obj, k, name, options, a, b, step = 0.01) {
    const row = el('label', parent, 'row')
    el('span', row, '', name)
    const style = frames[obj.chrome] || frames['无']
    const fallback = {
      frameScale: 1,
      toolbarScale: style[1],
      outerRadius: style[2],
      contentRadius: style[3],
      browserAddress: '',
      frameTitle: '',
    }
    const val = obj[k] ?? fallback[k],
      list = Array.isArray(options),
      type = options || 'range'
    const node = el(list ? 'select' : type === 'textarea' ? 'textarea' : 'input', row)
    if (list)
      for (const value of options) {
        const opt = el('option', node, '', value)
        opt.value = value
      }
    else if (type !== 'textarea') node.type = type
    if (a != null) {
      node.min = a
      node.max = b
      node.step = step
    }
    if (type === 'checkbox') node.checked = !!val
    else node.value = val
    let label,
      started = false
    if (type === 'range') label = el('output', row, '', (+val).toFixed(step >= 1 ? 0 : 2))
    node.oninput = () => {
      if (!started) {
        ctx.stop()
        checkpoint()
        started = true
      }
      obj[k] =
        type === 'checkbox'
          ? node.checked
          : ['range', 'number'].includes(type)
            ? clamp(+node.value, +a, +b)
            : node.value
      if (k === 'chrome') selectFrame(obj, node.value)
      if (ctx.multi?.size > 1 && seg?.c.scene === obj)
        for (const c of p.clips)
          if (ctx.multi.has(c.id) && c.scene) {
            if (k === 'chrome') selectFrame(c.scene, node.value)
            else c.scene[k] = obj[k]
          }
      if (ctx.multi?.size > 1 && obj.id && !['start', 'end', 'text', 'offset', 'asset'].includes(k))
        for (const other of targets(ctx))
          if (other.type === obj.type && other.id !== obj.id) other[k] = obj[k]
      if (label) label.textContent = (+obj[k]).toFixed(step >= 1 ? 0 : 2)
      draw()
    }
    node.onchange = guard(async () => {
      started = false
      if (k === 'cursorType') localStorage.lastCursor = obj[k]
      refresh()
      if (plans.includes(k)) await updatePlan()
    })
    return node
  }
  const range = (box, k, n, a, b, d = 1) => field(box, s, k, n, 'range', a, b, d)
  const choice = (box, k, n, vs) => field(box, s, k, n, vs)
  const check = (box, k, n) => field(box, s, k, n, 'checkbox')
  const seg = layout(p).find((x) => x.c.id === selected)
  const o = [...p.overlays, ...p.captions].find((o) => o.id === selected)
  if (seg || o) {
    const heading = el('div', box, 'row')
    el('h2', heading, '', seg ? '主轨片段' : o.type)
    const close = el('button', heading, '', '全片设置')
    close.onclick = () => ctx.select(null)
    const controls = el('div', box, 'stack')
    if (ctx.multi?.size > 1) {
      el('p', controls, 'muted', '已选择 ' + ctx.multi.size + ' 段 · 同类属性同步修改')
      if (ctx.copied)
        el('button', controls, '', '粘贴属性…').onclick = guard(() => pastePicker(ctx, ctx.copied))
    }
    if (seg || ['缩放', '画面效果', '屏幕 3D', '推进'].includes(o?.type))
      lensControls(ctx, controls, seg?.c || o, el, field)
    if (seg) {
      const c = seg.c
      const editCrop = el('div', controls, 'row')
      el('button', editCrop, '', '裁切片段…').onclick = guard(() => cropStudio(ctx, c))
      if (c.crop)
        el('button', editCrop, '', '跟随全片裁切').onclick = () =>
          edit(() => {
            delete c.crop
          }, false)
      const sceneBlock = el('div', controls, 'row')
      const sceneOptions = el('select', sceneBlock)
      const localStyles = ['跟随全片', '本段独立画布']
      for (const label of localStyles) sceneOptions.add(new Option(label, label))
      sceneOptions.value = localStyles[+!!c.scene]
      sceneOptions.onchange = () =>
        edit(() => {
          for (const item of p.clips)
            if (item === c || ctx.multi?.has(item.id)) {
              if (sceneOptions.selectedIndex)
                item.scene = {
                  padding: s.padding,
                  radius: s.radius,
                  shadow: s.shadow,
                  preset: s.preset,
                  chrome: s.chrome,
                  color: s.color,
                }
              else delete item.scene
            }
        }, false)
      if (c.scene) {
        el('button', sceneBlock, '', '应用至全片').onclick = () =>
          edit(() => {
            Object.assign(s, c.scene)
            for (const item of p.clips) delete item.scene
          }, false)
        for (const [k, n, max] of [
          ['padding', '边距', 30],
          ['radius', '圆角', 90],
          ['shadow', '阴影', 100],
          ['preset', '渐变', palettes.length - 1],
        ])
          field(controls, c.scene, k, n, 'range', 0, max, 1)
        frameFields(controls, c.scene)
      }
      el('p', controls, 'muted', time(seg.start) + ' – ' + time(seg.end))
      if (!c.freeze) {
        const row = el('label', controls, 'row', '播放速度')
        const input = el('input', row)
        input.type = 'number'
        input.min = 1
        input.max = 100
        input.step = 0.25
        input.value = c.rate
        input.onchange = guard(() =>
          ctx.runEdit(
            [{ kind: 'speed', id: c.id, value: clamp(+input.value, 1, 100) }],
            () => speed(p, c.id, +input.value),
            c.id,
          ),
        )
        if (ctx.multi?.size > 1)
          input.onchange = guard(() =>
            edit(() => {
              for (const item of targets(ctx).reverse())
                if (!item.type && !item.freeze) speed(p, item.id, +input.value)
            }),
          )
        const a = p.assets.find((a) => a.name === c.asset)
        for (const [name, key, value] of [
          ['素材入点', 'in', c.start],
          ['素材出点', 'out', c.start + c.length],
        ]) {
          const row = el('label', controls, 'row', name),
            val = el('input', row)
          val.type = 'number'
          val.min = 0
          val.max = a.duration
          val.step = 0.01
          val.value = value.toFixed(3)
          val.onchange = guard(() => {
            const target = clamp(
              +val.value,
              key === 'in' ? 0 : c.start + 0.02,
              key === 'in' ? c.start + c.length - 0.02 : a.duration,
            )
            if (!ctx.runEdit) return edit(() => trim(p, c.id, key, target))
            return ctx.runEdit(
              [{ kind: key, id: c.id, value: seg.start + (target - c.start) / c.rate }],
              () => trim(p, c.id, key, target),
              c.id,
            )
          })
        }
        field(controls, c, 'volume', '音量', 'range', 0, 2, 0.05)
      } else {
        const row = el('label', controls, 'row', '定格秒数'),
          input = el('input', row)
        input.type = 'number'
        input.step = 0.1
        input.value = c.freeze
        input.onchange = guard(() =>
          edit(() => {
            c.freeze = clamp(+input.value, 0.1, 120)
            ripple(p, seg.start, seg.end, c.freeze)
          }),
        )
      }
    } else {
      field(controls, o, 'start', '开始', 'number', 0, o.end - 0.01)
      field(controls, o, 'end', '结束', 'number', o.start + 0.01, duration(p))
      if (['文字', '按键'].includes(o.type)) field(controls, o, 'text', '内容', 'textarea')
      if (o.type === '按键') {
        field(controls, o, 'size', '字号', 'range', 2, 8, 0.1)
        field(controls, o, 'opacity', '不透明度', 'range', 0, 1, 0.01)
        field(controls, o, 'hidden', '隐藏提示', 'checkbox')
        field(controls, o, 'muted', '静音', 'checkbox')
      }
      if (o.type === '字幕') {
        const parts = o.text.split('\n')
        const lines = { text: parts.shift(), second: parts.join('\n') }
        for (const [k, label] of [
          ['text', '文字'],
          ['second', '第二语言'],
        ]) {
          const input = field(controls, lines, k, label, 'textarea')
          const update = input.oninput
          input.oninput = () => {
            update()
            o.text = lines.text + (lines.second ? '\n' + lines.second : '')
            draw()
          }
        }
      }
      if (!['字幕', '声音', '屏幕 3D', '推进', '画面效果'].includes(o.type)) {
        field(controls, o, 'x', '水平位置', 'range', 0, 1)
        field(controls, o, 'y', '垂直位置', 'range', 0, 1)
      }
      if (o.type === '缩放') {
        o.target ??= '录屏'
        field(controls, o, 'target', '缩放对象', ['录屏', '叠加视频'])
      }
      if (o.type === '画中画') {
        const template = p.assets.find((a) => a.name === o.asset)?.motion
        if (template)
          el('button', controls, '', '修改 HTML 动效参数').onclick = guard(async () => {
            if (ctx.baking) throw Error('请先等待当前动效准备完成')
            if (!(await ctx.call('templateConsent'))) return
            const config = await ctx.call('motionPrepare', template.source)
            return ctx.motion({ ...config, ...template, replace: o.id })
          })
        if (ctx.media.get(o.asset)?.audio) {
          if (o.link && !p.overlays.some((c) => c.id === o.link)) delete o.link
          const button = el('button', controls, '', o.link ? '重新关联音频' : '分离音频')
          button.onclick = guard(() => edit(() => (o.link ? relink(p, o) : detach(p, o)), false))
        }
        o.mask ??= '圆角矩形'
        o.layer ??= '视频在上'
        o.rate ??= 1
        field(controls, o, 'mask', '蒙版', ['圆角矩形', '矩形', '圆形'])
        field(controls, o, 'layer', '叠放顺序', ['视频在上', '摄像头在上'])
        const row = el('label', controls, 'row', '播放速度'),
          rate = el('input', row)
        rate.type = 'number'
        rate.value = o.rate
        rate.min = 0.25
        rate.max = 100
        rate.step = 0.25
        rate.onchange = guard(() =>
          edit(() => {
            const n = clamp(+rate.value, 0.25, 100)
            o.end = Math.min(duration(p), o.start + ((o.end - o.start) * o.rate) / n)
            o.rate = n
          }),
        )
      }
      if (['缩放', '推进'].includes(o.type)) field(controls, o, 'scale', '倍率', 'range', 1, 4, 0.05)
      if (['柔化', '聚光', '马赛克', '画中画', '贴图'].includes(o.type))
        field(controls, o, 'w', '宽度', 'range', 0.02, 1)
      if (['柔化', '聚光', '马赛克'].includes(o.type)) field(controls, o, 'h', '高度', 'range', 0.02, 1)
      if (['柔化', '马赛克', '聚光'].includes(o.type))
        field(controls, o, 'strength', '强度', 'range', 5, 80, 1)
      if (o.type === '文字') {
        field(controls, o, 'animate', '标题动效', 'checkbox')
        field(controls, o, 'size', '字号', 'range', 1, 20, 0.1)
        field(controls, o, 'color', '颜色', 'color')
      }
      if (!o.link && ['声音', '画中画'].includes(o.type))
        field(controls, o, 'volume', '音量', 'range', 0, 2, 0.01)
      if (['声音', '画中画', '贴图'].includes(o.type)) field(controls, o, 'fade', '淡入淡出', 'checkbox')
      if (['贴图', '画中画'].includes(o.type)) {
        field(controls, o, 'radius', '圆角', 'range', 0, 120, 1)
        field(controls, o, 'rz', '旋转', 'range', -180, 180, 1)
      }
      if (o.type === '屏幕 3D')
        for (const [k, n] of [
          ['rx', '俯仰'],
          ['ry', '偏转'],
          ['rz', '旋转'],
        ])
          field(controls, o, k, n, 'range', -60, 60, 1)
    }
    const del = el('button', controls, '', '删除片段')
    del.onclick = guard(ctx.removeSelection)
    el('div', box, 'muted', '')
    el('h3', box, '', '全片设置')
  } else {
    el('div', box, 'insTitle', '画布')
  }
  const presets = section('preset', '场景预设', 'layers')
  const styleKeys = [
    'aspect',
    'customW',
    'customH',
    'padding',
    'radius',
    'shadow',
    'chrome',
    'frameScale',
    'toolbarScale',
    'outerRadius',
    'contentRadius',
    'browserAddress',
    'frameTitle',
    'color',
    'preset',
    'animated',
    'pattern',
    'gridSize',
    'gridOpacity',
    'border',
    'borderColor',
    'tiltX',
    'tiltY',
    'tiltZ',
    'perspective',
    'opening',
    'introTime',
    'introDelay',
    'introOrder',
  ]
  const mine = JSON.parse(localStorage.styles || '[]')
  const styles = [
    {
      name: '简洁',
      values: {
        padding: 0,
        radius: 0,
        chrome: '无',
        border: 0,
        shadow: 0,
        pattern: '无',
        tiltX: 0,
        tiltY: 0,
        tiltZ: 0,
      },
    },
    {
      name: '演示',
      values: {
        padding: 8,
        radius: 24,
        chrome: '浅色窗口',
        border: 1,
        shadow: 35,
        preset: 1,
        pattern: '无',
        tiltX: 5,
        tiltY: -9,
        tiltZ: -2,
      },
    },
    ...mine,
  ]
  for (const style of styles) {
    const row = el('div', presets, 'row')
    el('button', row, '', style.name).onclick = () =>
      edit(() => {
        for (const k of styleKeys) if (k in style.values) s[k] = style.values[k]
        delete s.background
      }, false)
    if (mine.includes(style))
      el('button', row, '', '删除').onclick = () => {
        localStorage.styles = JSON.stringify(mine.filter((a) => a !== style))
        refresh()
      }
  }
  const presetName = el('input', presets)
  presetName.type = 'text'
  presetName.placeholder = '预设名称'
  presetName.maxLength = 32
  el('button', presets, '', '保存当前样式').onclick = () => {
    mine.push({
      name: presetName.value.trim() || '场景 ' + (mine.length + 1),
      values: Object.fromEntries(styleKeys.map((k) => [k, s[k]])),
    })
    localStorage.styles = JSON.stringify(mine)
    refresh()
  }
  const bg = section('bg', '背景', 'image')
  const sources = el('div', bg, 'row')
  for (const [kind, title] of [
    ['image', '图片'],
    ['wallpaper', '系统壁纸'],
    ['video', '视频'],
  ]) {
    el('button', sources, '', title).onclick = guard(async () => {
      const owner = ctx.p
      const file = await ctx.call('addMedia', kind)
      if (!file || owner !== ctx.p) return
      const asset = await ctx.addFile(file, kind === 'video' ? 'video' : 'image')
      ctx.addEffect('背景', asset)
      ctx.toast(kind === 'video' ? '视频背景已循环播放' : '背景已应用')
    })
  }
  if (s.background)
    el('button', bg, '', '移除背景素材').onclick = () =>
      edit(() => {
        delete s.background
      }, false)
  const colors = el('div', bg, 'swatches')
  palettes.forEach((pal, i) => {
    const b = el('button', colors, !s.background && s.preset === i ? 'active' : '')
    b.title = '渐变 ' + (i + 1)
    b.style.background = 'linear-gradient(135deg,' + pal.join(',') + ')'
    b.onclick = () =>
      edit(() => {
        s.preset = i
        delete s.background
      }, false)
  })
  const col = field(bg, s, 'color', '纯色', 'color')
  const update = col.oninput
  col.oninput = () => {
    s.preset = -1
    delete s.background
    update()
  }
  check(bg, 'animated', '动态渐变')
  choice(bg, 'pattern', '图案', ['无', '网格', '圆点'])
  range(bg, 'gridSize', '间距', 10, 200)
  range(bg, 'gridOpacity', '不透明度', 1, 100)
  const design = section('layoutSettings', '布局', 'panels-top-left')
  choice(design, 'aspect', '画布比例', [
    '适应',
    '16:9',
    '4:3',
    '9:16',
    '1:1',
    '3:4',
    '2.39:1',
    '1:2.39',
    '自定义',
  ])
  if (s.aspect === '自定义') {
    field(design, s, 'customW', '比例宽', 'number', 1, 10000, 1)
    field(design, s, 'customH', '比例高', 'number', 1, 10000, 1)
  }
  range(design, 'padding', '边距', 0, 30)
  if (s.chrome === '无') range(design, 'radius', '圆角', 0, 90)
  range(design, 'shadow', '阴影', 0, 100)
  range(design, 'border', '描边', 0, 24)
  field(design, s, 'borderColor', '描边颜色', 'color')
  frameFields(design, s)
  const lens = section('lens', '画面效果', 'aperture')
  lensControls(ctx, lens, s, el, field)
  const crop = section('crop', '裁切', 'crop')
  el('button', crop, '', '在画面上裁切…').onclick = guard(() => cropStudio(ctx))
  for (const [k, n, b] of [
    ['cropX', '左侧', 95],
    ['cropY', '上方', 95],
    ['cropW', '宽度', 100 - s.cropX],
    ['cropH', '高度', 100 - s.cropY],
  ])
    range(crop, k, n, k === 'cropX' || k === 'cropY' ? 0 : 1, b)
  el('button', crop, '', '重置').onclick = () =>
    edit(() => Object.assign(s, { cropX: 0, cropY: 0, cropW: 100, cropH: 100 }), false)
  const mouse = section('mouse', '光标', 'mouse-pointer-2')
  choice(mouse, 'cursorType', '样式', ['箭头', '白色箭头', '十字准星', '圆点', '隐藏'])
  choice(mouse, 'cursor', '平滑', ['平滑', '适中', '快速', '无'])
  range(mouse, 'cursorSize', '大小', 0.5, 4, 0.05)
  choice(mouse, 'click', '点击', ['涟漪扩散', '柔和光晕', '弹性双环', '聚焦微闪', '无'])
  field(mouse, s, 'clickColor', '点击颜色', 'color')
  check(mouse, 'hideIdle', '静止隐藏')
  if (p.assets.some((a) => a.camera)) {
    const cam = section('cam', '摄像头', 'video')
    choice(cam, 'shape', '形状', ['圆形', '方形', '横向', '纵向', '原始比例'])
    const cur = position(p, ctx.t)
    const owner = p.assets.find((a) => a.name === cur.c.asset)
    if (owner?.camera) {
      const add = el('button', cam, '', '添加同步点')
      add.onclick = () => edit(() => anchor(owner, cur.source, 0), false)
      for (const point of owner.sync || []) {
        field(cam, point, 'offset', time(point.time), 'number', -10, 10, 0.01)
        el('button', cam, '', '移除此同步点').onclick = () =>
          edit(() => (owner.sync = owner.sync.filter((x) => x !== point)), false)
      }
    }
    check(cam, 'mirror', '镜像')
    range(cam, 'soften', '柔肤', 0, 100)
    range(cam, 'camStroke', '描边', 0, 14)
    field(cam, s, 'camColor', '描边颜色', 'color')
    range(cam, 'camOffset', '同步秒数', -5, 5, 0.01)
    range(cam, 'cameraSize', '大小', 0, 80)
    range(cam, 'cameraX', '水平', 0, 100)
    range(cam, 'cameraY', '垂直', 0, 100)
    range(cam, 'beauty', '提亮', 0, 100)
  }
  const audio = section('sound', '声音', 'volume-2')
  for (const [key, name] of [
    ['gain', '素材'],
    ['system', '系统声'],
    ['mic', '麦克风'],
  ])
    range(audio, key, name, 0, 2, 0.05)
  check(audio, 'normal', '音频响度均衡')
  check(audio, 'duck', '导出时人声压低背景音')
  soundControls(ctx, audio, el, field)
  const motion = section('motion', '开场与运镜', 'move-3d')
  choice(motion, 'opening', '开场', ['无', '上浮', '渐入'])
  const autoRow = el('label', motion, 'row')
  el('span', autoRow, '', '自动聚焦点击')
  const autoToggle = el('input', autoRow)
  autoToggle.type = 'checkbox'
  autoToggle.checked = s.auto
  autoToggle.onchange = guard(() => ctx.setAutoZoom(autoToggle.checked))
  if (s.opening !== '无') {
    choice(motion, 'introOrder', '开场顺序', ['屏幕优先', '相机优先', '同时'])
    range(motion, 'introTime', '持续秒数', 0.4, 8, 0.1)
    range(motion, 'introDelay', '间隔秒数', 0, 1.2, 0.05)
  }
  if (p.exclusions?.length)
    el('button', motion, '', '重建自动缩放').onclick = () =>
      edit(() => {
        p.exclusions = []
        p.overlays = p.overlays.filter((o) => !o.autoOrigin)
      })
  range(motion, 'scale', '放大', 1, 4, 0.05)
  range(motion, 'transition', '过渡秒数', 0, 2, 0.05)
  const tilt = section('tilt', '屏幕 3D', 'box')
  for (const [k, n] of [
    ['tiltX', '俯仰'],
    ['tiltY', '偏转'],
    ['tiltZ', '旋转'],
  ])
    range(tilt, k, n, -50, 50)
  range(tilt, 'perspective', '透视', 0, 2, 0.05)
  const sub = section('subs', o?.type === '字幕' ? '全部字幕的样式' : '字幕', 'captions')
  choice(sub, 'font', '字体', ['PuHui', 'Microsoft YaHei UI', 'SimSun', 'KaiTi', 'Consolas', 'Arial'])
  range(sub, 'capSize', '字号', 2, 12, 0.1)
  range(sub, 'capHeight', '位置', 5, 95)
  range(sub, 'capBG', '底色', 0, 100)
  field(sub, s, 'capColor', '颜色', 'color')
  choice(sub, 'captionAnimation', '动画', ['无', '淡入', '上浮', '弹出', '打字'])
  check(sub, 'showSecondary', '显示第二语言')
  check(sub, 'captionBold', '粗体')
  if (o?.type === '字幕') {
    const details = sub.parentElement
    details.open = true
    box.insertBefore(details, box.querySelector('h3'))
  }
  box.scrollTop = pos
}
export function timeline(ctx) {
  const { p, $, esc, icon, media, plan, seek, select, stop, checkpoint, refresh, guard, updatePlan } = ctx
  const box = $('lanes'),
    d = duration(p)
  if (!d) return
  box.replaceChildren()
  box.style.width = +$('zoom').value * 100 + '%'
  $('overviewScroll').style.setProperty('--coverage', 100 / +$('zoom').value + '%')
  const width = box.clientWidth - 112,
    k = width / d,
    boundaries = [
      0,
      d,
      ...p.markers,
      ...(p.notes || []).flatMap((n) => [n.start, n.end]),
      ...layout(p).map((o) => o.start),
      ...[...p.captions, ...p.overlays].flatMap((o) => [o.start, o.end]),
    ]
  function lane(title, ico, extra = '') {
    const row = document.createElement('div')
    row.className = 'lane ' + extra
    row.innerHTML =
      '<div class="laneTitle">' + (ico ? icon(ico) : '') + esc(title) + '</div><div class="rail"></div>'
    box.append(row)
    return row.lastElementChild
  }
  const atPointer = (e) => clamp((e.clientX - box.getBoundingClientRect().left - 94) / k, 0, d)
  box.onmousemove = (e) => {
    ctx.hoverTime = atPointer(e)
    if (!e.buttons && e.target.closest('.rail')) ctx.peek?.(ctx.hoverTime, e.clientX)
    else ctx.peek?.(null)
  }
  box.onmouseleave = () => {
    ctx.hoverTime = null
    ctx.peek?.(null)
  }
  box.onwheel = (e) => {
    if (!e.ctrlKey && !e.shiftKey) return
    e.preventDefault()
    const fraction = atPointer(e) / d,
      x = e.clientX - $('timeline').getBoundingClientRect().left
    $('zoom').value = clamp(+$('zoom').value * (e.deltaY < 0 ? 1.25 : 0.8), 1, 10)
    timeline(ctx)
    $('timeline').scrollLeft = 94 + fraction * (box.clientWidth - 112) - x
    ctx.draw()
  }
  function emptyLane(rail, type) {
    rail.onpointerdown = (e) => {
      if (e.target !== rail || e.button !== 0) return
      e.stopPropagation()
      stop()
      const first = atPointer(e),
        ghost = document.createElement('div')
      ghost.className = 'clip selected'
      rail.append(ghost)
      rail.setPointerCapture(e.pointerId)
      ctx.cancelDrag = () => {
        rail.onpointermove = rail.onpointerup = null
        ghost.remove()
        ctx.cancelDrag = null
      }
      rail.onpointermove = (ev) => {
        const now = atPointer(ev)
        ghost.style.left = Math.min(first, now) * k + 'px'
        ghost.style.width = Math.abs(first - now) * k + 'px'
      }
      rail.onpointerup = (ev) => {
        const end = atPointer(ev)
        ctx.cancelDrag()
        seek(Math.min(first, end))
        ctx.addEffect(type, null, Math.abs(end - first) < 0.05 ? 3 : Math.abs(end - first))
      }
    }
  }
  const ruler = lane('轨道', 'layers', 'ruler'),
    tick =
      [0.1, 0.25, 0.5, 1, 2, 5, 10, 15, 30, 60, 120, 300, 600, 1200, 3600].find((x) => x * k > 67) || 7200
  for (let v = 0; v < d; v += tick) {
    const mark = document.createElement('span')
    mark.className = 'tick'
    mark.style.left = v * k + 'px'
    mark.textContent = time(v).slice(0, tick < 1 ? 8 : 5)
    ruler.append(mark)
  }
  decorateRuler(ctx, ruler, k, atPointer)
  ctx.preview?.decorate()
  function block(rail, start, end, id, cls, name, obj) {
    const el = document.createElement('div')
    el.className = 'clip ' + cls + (id && (ctx.selected === id || ctx.multi?.has(id)) ? ' selected' : '')
    const paint = (a, b) => {
      el.style.left = (a / d) * 100 + '%'
      el.style.width = 'calc(' + ((b - a) / d) * 100 + '% - 1px)'
    }
    paint(start, end)
    if (id) {
      el.dataset.clip = id
      el.oncontextmenu = (e) => {
        e.preventDefault()
        e.stopPropagation()
        timelineMenu(ctx, { id })
      }
    }
    el.title = name
    el.textContent = name
    el.tabIndex = 0
    el.setAttribute('role', 'button')
    el.setAttribute('aria-label', (name || obj?.type || 'Clip') + '  ' + time(start) + ' – ' + time(end))
    el.setAttribute('aria-pressed', el.classList.contains('selected') ? 'true' : 'false')
    el.onkeydown = (e) => {
      if (e.key !== 'Enter' && e.key !== ' ') return
      e.preventDefault()
      e.stopPropagation()
      if (!id) {
        el.click()
        return
      }
      stop()
      seek(start)
      if (e.ctrlKey || e.shiftKey) ctx.selectMore(id, e.shiftKey)
      else select(id)
      const next = [...box.querySelectorAll('[data-clip]')].find((b) => b.dataset.clip === id)
      if (next) next.focus({ preventScroll: true })
    }
    rail.append(el)
    if (!id) {
      el.style.pointerEvents = 'none'
      return el
    }
    if (end - start > 17 / k)
      for (const edge of ['left', 'right']) {
        const grip = document.createElement('div')
        grip.className = 'handle ' + edge
        el.append(grip)
      }
    el.onpointerdown = (e) => {
      e.stopPropagation()
      stop()
      ctx.peek?.(null)
      if (e.button !== 0) return
      if (ctx.tool === 'blade' && cls !== 'video' && id) {
        ctx.selectQuiet(id)
        guard(() => ctx.blade(atPointer(e)))()
        return
      }
      if (cls === 'video' && (e.altKey || ctx.tool === 'blade')) {
        guard(() => ctx.cut('split', atPointer(e)))()
        return
      }
      if (id && (e.ctrlKey || e.shiftKey)) {
        ctx.selectMore(id, e.shiftKey)
        return
      }
      const edge = e.target.classList.contains('handle') ? e.target.classList[1] : 'move'
      const held = e.clientX
      const prior = el.style.transform
      const tag = document.createElement('span')
      tag.className = 'dragTime'
      const clean = () => {
        tag.remove()
        el.style.transform = prior
        el.classList.remove('dragging')
      }
      el.onlostpointercapture = () => {
        clean()
        if (el.onpointerup) ctx.cancelDrag?.()
      }
      ctx.cancelDrag = () => {
        clean()
        el.onpointermove = null
        el.onpointerup = null
        ctx.cancelDrag = null
        refresh()
      }
      let next = start,
        last = end,
        moved = false
      let suspended = false
      const snap = (v) => magneticTime(v, boundaries, k, p.settings.snap && !suspended)
      el.setPointerCapture(e.pointerId)
      el.onpointermove = (evt) => {
        suspended = evt.altKey || evt.ctrlKey
        const delta = (evt.clientX - held) / k
        if (!moved && Math.abs(delta) * k < 4) return
        moved = true
        el.classList.add('dragging')
        if (edge === 'move') el.style.transform = 'translateY(-5px)'
        if (edge === 'left') next = clamp(snap(start + delta), 0, end - 0.04)
        else if (edge === 'right') last = clamp(snap(end + delta), start + 0.04, d)
        else {
          next = clamp(snap(start + delta), 0, d - (end - start))
          last = next + end - start
        }
        paint(next, last)
        tag.textContent = time(edge === 'right' ? last : next) + ' · ' + (last - next).toFixed(2) + ' s'
        tag.style.left = clamp(evt.clientX + 12, 0, innerWidth - 136) + 'px'
        tag.style.top = Math.max(0, evt.clientY - 36) + 'px'
        if (!tag.isConnected) document.body.append(tag)
      }
      el.onpointerup = guard(async (evt) => {
        clean()
        ctx.cancelDrag = null
        el.onpointermove = null
        el.onpointerup = null
        if (!moved) {
          seek(clamp((evt.clientX - rail.getBoundingClientRect().x) / k, start, Math.max(start, end - 0.001)))
          select(id)
          return
        }
        if (
          cls === 'video' &&
          ctx.runEdit &&
          !(edge === 'move' && ctx.multi?.size > 1) &&
          !p.exclusions?.length &&
          !p.notes?.length &&
          !p.clips.some((c) => c.freeze) &&
          p.overlays.every((o) => ['柔化', '聚光', '缩放'].includes(o.type))
        ) {
          const op =
            edge === 'move'
              ? { kind: 'move', id, value: position(p, clamp(next + (end - start) / 2, 0, d)).i }
              : edge === 'left'
                ? { kind: 'in', id, value: Math.max(start, next) }
                : { kind: 'out', id, value: Math.min(end, last) }
          try {
            await ctx.runEdit([op], null, id)
            seek(Math.min(next, duration(p)))
          } finally {
            refresh()
          }
          return
        }
        checkpoint()
        if (cls === 'video') {
          const seg = layout(p).find((o) => o.c.id === id),
            c = seg.c
          if (edge === 'move') {
            const target = position(p, clamp(next + (end - start) / 2, 0, d)).i
            moveClips(p, ctx.multi?.size > 1 && ctx.multi.has(id) ? [...ctx.multi] : [id], target)
          } else {
            next = Math.max(start, next)
            last = Math.min(end, last)
            if (c.freeze) {
              c.freeze = last - next
              if (next > start) ripple(p, start, next, 0)
              else ripple(p, last, end, 0)
            } else if (edge === 'left') trim(p, id, 'in', c.start + (next - start) * c.rate)
            else trim(p, id, 'out', c.start + (last - start) * c.rate)
          }
        } else {
          if (edge === 'left' && ['声音', '画中画'].includes(obj.type)) {
            const rate = obj.rate ?? 1
            next = Math.max(next, start - (obj.offset || 0) / rate)
            obj.offset = Math.max(0, (obj.offset || 0) + (next - start) * rate)
          }
          obj.start = next
          obj.end = last
        }
        select(id)
        seek(Math.min(next, duration(p)))
        await updatePlan()
      })
      el.onpointercancel = refresh
    }
    return el
  }
  if (p.captions.length || ctx.page === '字幕') {
    const rail = lane('字幕', 'captions')
    emptyLane(rail, '字幕')
    for (const c of p.captions) block(rail, c.start, c.end, c.id, '', c.text, c)
  }
  const main = lane('画面', 'square-play')
  main.ondragover = (e) => {
    if (e.dataTransfer.types.includes('text/dogsc-asset')) e.preventDefault()
  }
  main.ondrop = guard((e) => {
    e.preventDefault()
    const a = p.assets.find((a) => a.name === e.dataTransfer.getData('text/dogsc-asset'))
    if (!a) return
    const v = atPointer(e)
    if (a.kind === 'video') ctx.insert(a, v)
    else {
      seek(v)
      ctx.addEffect(a.kind === 'image' ? '贴图' : '声音', a)
    }
  })
  main.style.height = (p.settings.showThumb ? 55 : 29) + (p.settings.showWave ? 22 : 0) + 'px'
  for (const { c, start, end, i } of layout(p)) {
    const a = p.assets.find((a) => a.name === c.asset),
      rec = media.get(c.asset)
    const item = block(main, start, end, c.id, 'video', a.label || a.name, c)
    item.firstChild?.nodeType === 3 && item.firstChild.remove()
    if (i && p.settings.showCuts !== false) {
      const seam = document.createElement('button')
      seam.className = 'seam'
      seam.title = '合并相邻片段'
      seam.textContent = '↔'
      seam.style.left = start * k + 'px'
      seam.onpointerdown = (e) => e.stopPropagation()
      seam.onclick = guard(() => ctx.join(i - 1))
      main.append(seam)
    }
    const l = document.createElement('b')
    l.textContent = c.freeze ? '定格' : '第 ' + (i + 1) + ' 段' + (c.rate === 1 ? '' : ' ' + c.rate + '×')
    if ((end - start) * k > 104) {
      const badge = document.createElement('b')
      badge.className = 'duration'
      badge.textContent = (end - start).toFixed(1) + 's'
      item.append(badge)
    }
    if (p.settings.showThumb && rec) {
      const pic = document.createElement('div')
      pic.style.height = p.settings.showWave ? 'calc(100% - 22px)' : '100%'
      pic.style.backgroundImage = 'url("' + (rec.strip || rec.thumb) + '")'
      pic.style.backgroundSize = rec.strip
        ? Math.min(12000, (100 * a.duration) / Math.max(0.04, c.length)) + '% 100%'
        : 'auto 100%'
      pic.style.backgroundPosition = (c.start / Math.max(0.001, a.duration - c.length)) * 100 + '% 0'
      item.append(pic)
    }
    item.append(l)
    const wave = rec?.wave || media.get(a.mic)?.wave || media.get(a.system)?.wave
    if (p.settings.showWave && wave) {
      const canvas = document.createElement('canvas')
      canvas.width = clamp((end - start) * k, 2, 4096)
      canvas.height = 24
      const g = canvas.getContext('2d')
      g.fillStyle = '#8b8984'
      for (let i = 0; i < canvas.width; i += 2) {
        const v =
          wave[Math.floor(((c.start + (c.length * i) / canvas.width) / a.duration) * wave.length)] || 0
        g.fillRect(i, 12 - 11 * v, 1.6, 1 + 22 * v)
      }
      item.append(canvas)
    }
  }
  if (p.assets.some((a) => a.camera)) {
    const sync = lane('同步', 'video')
    sync.onpointerdown = (e) => {
      e.stopPropagation()
      stop()
      seek(atPointer(e))
    }
    sync.ondblclick = (e) => {
      const time = atPointer(e),
        cur = position(p, time),
        owner = p.assets.find((a) => a.name === cur.c.asset)
      if (!owner?.camera) return
      seek(time)
      ctx.selectQuiet(null)
      ctx.edit(() => anchor(owner, cur.source, 0), false)
      $('cam').open = true
      $('cam').scrollIntoView()
    }
    for (const { c, start } of layout(p)) {
      const owner = p.assets.find((a) => a.name === c.asset)
      for (const point of owner.sync || []) {
        if (point.time < c.start || point.time > c.start + c.length) continue
        const tick = document.createElement('span')
        tick.className = 'flag'
        tick.textContent = '◆'
        tick.style.left = ((point.time - c.start) / c.rate + start) * k + 'px'
        sync.append(tick)
      }
    }
  }
  if (
    p.settings.auto &&
    plan?.zones.length &&
    p.assets.some((a) => a.events?.some((e) => e[3] === 1 || e[3] === 2))
  ) {
    const zoom = lane('运镜', 'scan-search')
    const autoCount =
      plan.zones.length - p.overlays.filter((o) => o.type === '缩放' && o.target !== '叠加视频').length
    for (const zone of plan.zones.slice(0, Math.max(0, autoCount))) {
      const [a, b, tail, , , z] = zone
      const item = block(zoom, a, Math.min(d, b + tail), null, 'zoom', z.toFixed(1) + '× 自动')
      item.style.pointerEvents = 'auto'
      item.title = '点击独立编辑这段自动缩放'
      item.setAttribute('aria-label', item.title + ' ' + time(a))
      item.onpointerdown = (e) => e.stopPropagation()
      item.onclick = () => ctx.convertAuto(zone)
    }
  }
  for (const type of new Set(['缩放', '屏幕 3D', ...p.overlays.map((o) => o.role || o.type)])) {
    const rail = lane(type, type === '声音' ? 'music' : 'layers')
    if (['缩放', '屏幕 3D'].includes(type)) emptyLane(rail, type)
    for (const o of p.overlays.filter((o) => (o.role || o.type) === type))
      block(
        rail,
        o.start,
        o.end,
        o.id,
        type === '声音' ? 'sound' : 'fx',
        o.type === '文字' ? o.text : o.type,
        o,
      )
  }
  const head = document.createElement('div')
  head.id = 'head'
  head.className = 'playhead'
  head.style.left = 94 + k * ctx.t + 'px'
  box.append(head)
  box.onpointerdown = (e) => {
    if (e.target.closest('.laneTitle')) return
    stop()
    box.setPointerCapture(e.pointerId)
    const initial = ctx.t
    const move = (e) => seek((e.clientX - box.getBoundingClientRect().x - 94) / k)
    ctx.cancelDrag = () => {
      box.onpointermove = null
      ctx.cancelDrag = null
      seek(initial)
    }
    move(e)
    box.onpointermove = move
    box.onlostpointercapture = () => {
      ctx.cancelDrag = null
      box.onpointermove = null
    }
  }
  ctx.icons()
}
