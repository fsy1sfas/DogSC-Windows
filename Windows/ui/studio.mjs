import { audioDeviceConstraints } from './devices.mjs'
import { duration, uid, time, clamp, layout } from './model.mjs'
import { cropStudio } from './crop.mjs'
import { prefs } from './settings.mjs'

export function quickControls(ctx, home, back) {
  const { $, call, icon, guard } = ctx
  const root = document.createElement('section')
  root.id = 'quick'
  document.body.append(root)
  const s = prefs()
  function store(k, v) {
    localStorage.defaults = JSON.stringify({ ...prefs(), [k]: v })
  }
  const toggle = (id, label, on) =>
    '<label class="row">' +
    label +
    '<input type="checkbox" id="' +
    id +
    '" ' +
    (on ? 'checked' : '') +
    '></label>'
  const segmented = (id, label, options, current) =>
    '<div class="row"><strong>' +
    label +
    '</strong><div class="segments">' +
    options
      .map(
        ([v, n]) =>
          '<button data-' +
          id +
          '="' +
          v +
          '" class="' +
          (v === current ? 'active' : '') +
          '">' +
          n +
          '</button>',
      )
      .join('') +
    '</div></div>'
  root.innerHTML =
    '<div class="row"><h2>录制设置</h2><button id="qClose" title="关闭录制设置">' +
    icon('x') +
    '</button></div><button id="qFile">' +
    icon('folder') +
    '文件与画质<span class="spacer"></span>' +
    $('format').value +
    icon('chevron-right') +
    '</button><button id="qNote">' +
    icon('notebook-text') +
    '提词器<span class="spacer"></span>' +
    icon('chevron-right') +
    '</button><hr>' +
    segmented(
      'count',
      '倒计时',
      [
        [0, '关闭'],
        [3, '3 秒'],
        [5, '5 秒'],
      ],
      $('countdown').checked ? +s.countSeconds : 0,
    ) +
    segmented(
      'fps',
      '帧率',
      [
        ['30', '30 fps'],
        ['60', '60 fps'],
      ],
      $('rate').value,
    ) +
    toggle('qPointer', '显示鼠标与点击', s.pointer !== false) +
    toggle('qDirect', '录完直接进入剪辑台', !s.card) +
    '<hr><div class="row"><button id="qTheme" title="切换外观">' +
    icon('sun') +
    '</button><button id="qHome">' +
    icon('chevron-left') +
    '主页</button><button id="qMore" title="设置">' +
    icon('ellipsis') +
    '</button><button id="qExit">' +
    icon('power') +
    '退出 DogSC</button></div>'
  ctx.icons()
  const close = (fn) =>
    guard(async () => {
      root.remove()
      await fn()
    })
  $('qClose').onclick = close(back)
  $('qFile').onclick = $('qHome').onclick = close(() => home(false))
  $('qMore').onclick = close(async () => {
    await home(false)
    $('optionsEditor').click()
  })
  $('qNote').onclick = () => call('note')
  $('qTheme').onclick = () => $('theme').click()
  $('qExit').onclick = () => call('close')
  $('qPointer').onchange = (e) => store('pointer', e.target.checked)
  $('qDirect').onchange = (e) => store('card', !e.target.checked)
  for (const name of ['count', 'fps'])
    for (const button of root.querySelectorAll('[data-' + name + ']'))
      button.onclick = () => {
        const value = button.dataset[name]
        for (const x of button.parentElement.children) x.classList.toggle('active', x === button)
        if (name === 'fps') {
          $('rate').value = value
          store('rate', value)
        } else {
          $('countdown').checked = !!+value
          store('countdown', !!+value)
          if (+value) store('countSeconds', +value)
        }
      }
}
export function installTools(ctx, play, panel, toggle) {
  const { $, call, guard, icon, icons, stop, seek, edit, toast } = ctx
  const tools = { selectTool: 'select', bladeTool: 'blade', handTool: 'hand' }
  for (const [id, tool] of Object.entries(tools))
    $(id).onclick = () => {
      ctx.tool = tool
      for (const other of Object.keys(tools)) $(other).classList.toggle('active', id === other)
      $('timeline').dataset.tool = tool
      if (tool === 'select') ctx.select(null)
    }
  $('lanes').addEventListener(
    'pointerdown',
    (e) => {
      if (ctx.tool !== 'hand' || e.button !== 0) return
      e.preventDefault()
      e.stopImmediatePropagation()
      const scroller = $('timeline'),
        x = e.clientX + scroller.scrollLeft,
        y = e.clientY + scroller.scrollTop
      scroller.setPointerCapture(e.pointerId)
      scroller.onpointermove = (ev) => {
        scroller.scrollLeft = x - ev.clientX
        scroller.scrollTop = y - ev.clientY
      }
      scroller.onlostpointercapture = () => (scroller.onpointermove = null)
    },
    true,
  )
  $('cropTool').onclick = guard(() =>
    cropStudio(
      ctx,
      ctx.p.clips.find((c) => c.id === ctx.selected),
    ),
  )
  $('plusEffect').onclick = () => $('add').click()
  $('markNow').onclick = () => {
    const p = ctx.p,
      i = p.markers.findIndex((t) => Math.abs(t - ctx.t) < 0.5 / p.settings.fps)
    if (i >= 0) edit(() => p.markers.splice(i, 1), false)
    else ctx.addEffect('标记')
    panel('标记')
  }
  $('aiEdit').onclick = () => panel('AI')
  $('layerPanel').onclick = () => {
    ctx.select(null)
    if (document.querySelector('.work.no-right')) toggle('inspector')
  }
  $('scenes').onclick = () => {
    $('layerPanel').click()
    $('preset').open = true
    $('preset').scrollIntoView()
  }
  $('title').onkeydown = (e) => {
    if (e.key === 'Enter' || e.key === 'F2') {
      e.preventDefault()
      $('title').ondblclick()
    }
  }
  $('title').ondblclick = () => {
    if ($('editor').hidden) return
    ctx.popup(
      '<h2>重命名项目</h2><input id="newTitle" type="text" maxlength="120" value="' +
        ctx.esc(ctx.p.title) +
        '"><button class="accent" id="renameTitle">完成</button>',
    )
    $('renameTitle').onclick = () => {
      const value = $('newTitle').value.trim()
      if (value) {
        ctx.hide()
        edit(() => (ctx.p.title = value), false)
      }
    }
    $('newTitle').onkeydown = (e) => {
      if (!e.isComposing && e.key === 'Enter') $('renameTitle').click()
    }
    $('newTitle').select()
  }
  $('loop').onclick = () => {
    $('loop').classList.toggle('active')
  }
  $('tempo').onclick = () => {
    const speeds = [1, 1.25, 1.5, 2, 0.5, 0.75],
      was = ctx.playing
    stop()
    ctx.tempo = speeds[(speeds.indexOf(ctx.tempo || 1) + 1) % speeds.length]
    $('tempo').textContent = ctx.tempo + '×'
    if (was) play()
  }
  $('monitor').onclick = () => {
    const e = $('monitorLevel')
    e.value = +e.value ? 0 : 1
    e.oninput()
  }
  $('monitorLevel').oninput = () => {
    $('monitor').innerHTML = icon(+$('monitorLevel').value ? 'volume-2' : 'volume-x')
    icons()
  }
  $('overviewScroll').oninput = (e) => {
    const el = $('timeline')
    el.scrollLeft = ((el.scrollWidth - el.clientWidth) * +e.target.value) / 1000
    stop()
    seek((duration(ctx.p) * +e.target.value) / 1000)
  }
  $('timeline').addEventListener('scroll', () => {
    const el = $('timeline')
    $('overviewScroll').value = (1000 * el.scrollLeft) / Math.max(1, el.scrollWidth - el.clientWidth)
  })
  let take,
    arming = false
  const end = () => {
    if (take?.state === 'recording') take.stop()
  }
  ctx.endVoice = end
  $('dub').onclick = guard(async () => {
    if (take) {
      stop()
      end()
      return
    }
    if (arming || ctx.busy) return
    stop()
    arming = true
    const p = ctx.p,
      at = ctx.t >= duration(p) - 0.1 ? 0 : ctx.t
    let stream
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        video: false,
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          ...(await audioDeviceConstraints($('micDevice'))),
        },
      })
      if (ctx.p !== p || ctx.busy || $('editor').hidden) {
        stream.getTracks().forEach((t) => t.stop())
        return
      }
      const chunks = [],
        rec = (take = new MediaRecorder(stream, { mimeType: 'audio/webm;codecs=opus' }))
      rec.ondataavailable = (e) => {
        if (e.data.size) chunks.push(e.data)
      }
      rec.onstop = guard(async () => {
        take = null
        stream.getTracks().forEach((t) => t.stop())
        $('dub').classList.remove('live')
        $('dub').innerHTML = icon('mic')
        icons()
        if (ctx.p !== p || !chunks.length) return
        const bytes = new Uint8Array(await new Blob(chunks).arrayBuffer())
        const f = await call('voiceTake', bytes)
        if (p !== ctx.p) return
        const a = await ctx.addFile({ ...f, label: '旁白 ' + time(at) }, 'music')
        if (ctx.p !== p) return
        edit(() => {
          const o = {
            id: uid(),
            type: '声音',
            role: '配音',
            asset: a.name,
            volume: 1,
            rate: 1,
            start: at,
            end: Math.min(duration(p), at + a.duration),
            offset: 0,
          }
          p.overlays.push(o)
          ctx.selectQuiet(o.id)
        })
        seek(at)
        toast('旁白已加入时间线')
      })
      seek(at)
      ctx.tempo = 1
      $('tempo').textContent = '1×'
      rec.start(400)
      $('dub').classList.add('live')
      $('dub').innerHTML = icon('square') + ' 停止旁白'
      icons()
      play()
    } catch (e) {
      stream?.getTracks().forEach((t) => t.stop())
      take = null
      throw e
    } finally {
      arming = false
    }
  })
}
export function sourcePicker(ctx, a, card, button) {
  if (!['video', 'music'].includes(a.kind)) return
  const { $, esc, hide, guard } = ctx
  const inOut = button(
    card,
    '选取范围',
    () => {
      const tag = a.kind === 'video' ? 'video' : 'audio'
      ctx.popup(
        '<h2>' +
          esc(a.label || a.name) +
          '</h2><' +
          tag +
          ' id="sourcePlayer" controls style="width:100%;max-height:32vh"></' +
          tag +
          '><div class="row"><button id="srcIn">设为入点</button><input type="number" step=".01" min="0" id="srcA"><button id="srcOut">设为出点</button><input type="number" step=".01" min="0" id="srcB"></div><button id="srcConfirm" class="accent">确认范围</button>',
      )
      const player = $('sourcePlayer'),
        start = $('srcA'),
        end = $('srcB')
      player.src = ctx.media.get(a.name).file.url
      $('modal').addEventListener(
        'close',
        () => {
          player.pause()
          player.removeAttribute('src')
          player.load()
        },
        { once: true },
      )
      start.value = a.inPoint ?? 0
      end.value = a.outPoint ?? a.duration
      $('srcIn').onclick = () => (start.value = player.currentTime.toFixed(3))
      $('srcOut').onclick = () => (end.value = player.currentTime.toFixed(3))
      $('srcConfirm').onclick = guard(() => {
        const from = start.valueAsNumber,
          to = end.valueAsNumber
        if (!(from >= 0 && to <= a.duration + 0.001 && to - from >= 0.02)) throw Error('请检查入点与出点')
        hide()
        ctx.edit(() => {
          a.inPoint = from
          a.outPoint = Math.min(to, a.duration)
        }, false)
      })
    },
    'scan',
  )
  if (a.outPoint) inOut.textContent = time(a.inPoint) + ' – ' + time(a.outPoint)
}
