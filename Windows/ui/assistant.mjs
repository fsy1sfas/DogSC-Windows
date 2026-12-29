import { progress } from './review.mjs'
import { uid, duration, clamp } from './model.mjs'
import { reviewCuts } from './speech.mjs'
export function validateActions(p, actions) {
  if (!Array.isArray(actions) || actions.length > 2000) throw Error('操作数量超限')
  const cuts = actions.filter((x) => x.type === '剪掉')
  if (cuts.length && cuts.length !== actions.length) throw Error('剪切与其他操作需要分开审阅')
  const end = duration(p)
  const result = actions.map((o) => {
    if (o.type === '字幕') {
      if (
        !Number.isInteger(o.index) ||
        !p.captions[o.index] ||
        typeof o.text !== 'string' ||
        o.text.length > 4096
      )
        throw Error('字幕序号或文本无效')
      return { type: '字幕', index: o.index, text: o.text }
    }
    if (
      !['缩放', '文字', '剪掉', '包装'].includes(o.type) ||
      ![o.start, o.end].every(Number.isFinite) ||
      o.start < 0 ||
      o.end > end + 0.001 ||
      o.end - o.start < 0.04
    )
      throw Error('编辑范围或类型无效')
    const a = { id: uid(), type: o.type, start: o.start, end: Math.min(o.end, end), x: 0.5, y: 0.5 }
    if (o.type === '包装') {
      if (
        typeof o.text !== 'string' ||
        o.text.length > 80 ||
        typeof o.narration !== 'string' ||
        !o.narration.trim() ||
        o.narration.length > 1600 ||
        !['chime', 'ding', 'pop', 'whoosh', 'hit', 'tick'].includes(o.sound)
      )
        throw Error('标题、配音或音效参数无效')
      Object.assign(a, { text: o.text, narration: o.narration, sound: o.sound })
    }
    if (o.type === '文字') {
      if (typeof o.text !== 'string' || o.text.length > 300) throw Error('文字过长')
      Object.assign(a, { text: o.text, size: 5, color: '#ffffff' })
    }
    if (o.type === '缩放') {
      if (![o.x, o.y, o.scale].every(Number.isFinite)) throw Error('镜头参数无效')
      Object.assign(a, { x: clamp(o.x), y: clamp(o.y), scale: clamp(o.scale, 1, 4) })
    }
    return a
  })
  if (cuts.length) {
    result.sort((a, b) => a.start - b.start)
    if (result.some((o, i) => i > 0 && o.start < result[i - 1].end)) throw Error('剪切区间不可重叠')
  }
  return result
}
export function review(ctx, reply) {
  const { $, p, esc, popup, hide, edit, toast } = ctx
  const ops = validateActions(p, reply.actions)
  if (!ops.length) {
    toast(reply.summary)
    return
  }
  if (ops[0].type === '剪掉')
    return reviewCuts(
      ctx,
      ops.map((o) => [o.start, o.end]),
    )
  if (ops.filter((o) => o.type === '包装').length > 8) throw Error('每次最多 8 个包装片段')
  const revision = ctx.revision
  const lines = ops.map((o) =>
    o.type === '包装'
      ? '标题动效 · ' + o.text + ' / 提示音 · ' + o.sound + ' / 本机配音 · ' + o.narration
      : o.type === '字幕'
        ? '第 ' + (o.index + 1) + ' 条字幕 → ' + o.text
        : o.type + ' ' + o.start + ' – ' + o.end + ' 秒　' + (o.text || o.scale + '×'),
  )
  popup(
    '<h2>检查剪辑建议</h2><p>' +
      esc(reply.summary) +
      '</p><div style="max-height:260px;overflow:auto">' +
      lines.map((x) => '<p>' + esc(x) + '</p>').join('') +
      '</div><div class="row"><button id="reject">放弃</button><button id="apply" class="accent">应用 ' +
      ops.length +
      ' 处</button></div>',
  )
  $('reject').onclick = hide
  $('apply').onclick = ctx.guard(async () => {
    $('apply').disabled = true
    const bundles = []
    try {
      for (const o of ops.filter((o) => o.type === '包装')) {
        const narration = await ctx.call('narrate', o.narration)
        const effect = await ctx.call('synth', [{ type: o.sound, volume: 0.23 }])
        if (revision !== ctx.revision || !$('modal').open) throw Error('工程已变化，未应用')
        const speech = await ctx.addFile(narration, 'music'),
          sfx = await ctx.addFile({ ...effect, label: o.sound }, 'music')
        const track = (asset, role, gain) => ({
          type: '声音',
          role,
          asset: asset.name,
          id: uid(),
          volume: gain,
          start: o.start,
          end: Math.min(duration(p), o.start + asset.duration),
          fade: false,
          rate: 1,
          offset: 0,
        })
        bundles.push(
          { ...o, type: '文字', animate: true, color: '#ffffff', size: 5.2, y: 0.72 },
          track(speech, '配音', 1),
          track(sfx, '提示音', 0.7),
        )
      }
    } finally {
      if ($('modal').open) hide()
    }
    if (revision !== ctx.revision) throw Error('工程已变化，建议未应用')
    edit(() => {
      p.overlays.push(...bundles)
      for (const o of ops)
        if (o.type === '字幕') p.captions[o.index].text = o.text
        else if (o.type !== '包装') p.overlays.push(o)
    })
  })
}
let messages = []
export function resetAssistant() {
  messages = []
  draft = ''
}
function historyPanel(ctx, stack) {
  const { $, guard, icon, esc, call, p } = ctx
  const panel = document.createElement('div')
  panel.id = 'chatHistory'
  stack.prepend(panel)
  for (const { who, text } of messages.slice(-14)) {
    const row = document.createElement('article')
    row.className = who === '你' ? 'question' : 'answer'
    const title = document.createElement('strong')
    title.textContent = who
    row.append(title)
    row.append(document.createTextNode(text))
    if (who !== '你') {
      for (const a of p.assets) {
        if (!text.includes(a.name) && (!a.label || !text.includes(a.label))) continue
        const b = document.createElement('button')
        b.textContent = a.label || a.name
        b.title = '单击打开，右键显示位置或复制路径'
        b.onclick = guard(() => call('projectFile', a.name, 'open'))
        b.oncontextmenu = (e) => {
          e.preventDefault()
          ctx.popup(
            '<h2>' +
              esc(a.label || a.name) +
              '</h2><button id="showInFolder">在资源管理器显示</button> <button id="copyFilePath">复制文件路径</button>',
          )
          for (const [id, action] of [
            ['showInFolder', 'show'],
            ['copyFilePath', 'copy'],
          ])
            $(id).onclick = guard(async () => {
              await call('projectFile', a.name, action)
              ctx.hide()
            })
        }
        row.append(b)
      }
    }
    panel.append(row)
  }
  if (messages.length) {
    const b = document.createElement('button')
    b.textContent = '清空本次对话'
    b.onclick = () => {
      messages = []
      panel.remove()
    }
    panel.append(b)
    panel.scrollTop = panel.scrollHeight
  }
}
let draft = '',
  provider = 'codex',
  waiting = false
export function assistant(ctx, stack) {
  const { p, $, guard, call, stop, toast } = ctx
  stack.innerHTML =
    '<h3>AI 剪辑</h3><small id="assistantProgress" role="status"></small><select id="provider" aria-label="助手服务"><option value="codex">Codex CLI</option><option value="claude">Claude Code</option><option value="agy">Antigravity CLI</option></select><input id="aiModel" type="text" maxlength="91" placeholder="模型名称，留空使用默认模型"><p class="muted">使用已登录的本机 CLI。发送后，指令、字幕文字、切点和标记将交给所选服务，可能产生费用。请先核对隐私。修改前会让你预览。</p><textarea id="prompt" rows="6" placeholder="例如，把字幕翻译成英文，保留中文原文。"></textarea><button id="propose" class="accent">发送并生成建议</button>'
  historyPanel(ctx, stack)
  const local = document.createElement('button')
  local.textContent = '本机制作标题和配音'
  local.onclick = guard(() => {
    stop()
    const left = duration(p) - ctx.t
    if (left < 0.1) throw Error('请先将播放头移到片段内')
    ctx.popup(
      '<h2>标题动效与本机配音</h2><div class="stack"><input type="text" maxlength="80" id="packTitle" placeholder="画面标题"><textarea rows="3" id="packText" maxlength="1600" placeholder="使用 Windows 本机语音朗读"></textarea><label class="row">提示音<select id="packSound">' +
        ['chime', 'ding', 'pop', 'whoosh', 'hit', 'tick'].map((x) => '<option>' + x + '</option>').join('') +
        '</select></label><p>生成三个独立片段，可分别移动、调音量和删除。旁白超出片尾的部分不会导出。</p><button class="accent" id="packReview">检查方案</button></div>',
    )
    $('packReview').onclick = guard(() =>
      review(ctx, {
        summary: '将在播放头处添加三个独立片段。',
        actions: [
          {
            type: '包装',
            start: ctx.t,
            end: ctx.t + Math.min(3, left),
            text: $('packTitle').value,
            narration: $('packText').value,
            sound: $('packSound').value,
          },
        ],
      }),
    )
  })
  stack.append(local)
  const control = document.createElement('button')
  control.textContent = 'MCP 客户端连接'
  stack.append(control)
  control.onclick = guard(async () => {
    ctx.popup(
      '<h2>共享当前工程</h2><p>允许本机持有本次连接配置的客户端读取当前工程名、时间线、字幕文字、点击位置和设置。修改需在编辑器内审阅。返回录制或退出会断开。</p><div class="row"><button id="disable">断开</button><button id="enableMcp" class="accent">生成连接配置</button></div>',
    )
    $('disable').onclick = () => {
      call('mcpClose')
      ctx.hide()
      toast('已断开')
    }
    $('enableMcp').onclick = guard(async () => {
      const settings = await call('mcpOpen')
      ctx.popup(
        '<h2>本次连接配置</h2><p>仅粘贴到你信任的本机客户端。请勿公开此内容。</p><textarea readonly id="connection" rows="9"></textarea><div class="row"><button id="disable">断开</button><button id="ok">完成</button></div>',
      )
      $('connection').value = JSON.stringify(settings, null, 2)
      $('disable').onclick = () => {
        call('mcpClose')
        ctx.hide()
      }
      $('ok').onclick = ctx.hide
    })
  })
  const update = () => {
    $('aiModel').value = localStorage['model-' + provider] || ''
  }
  $('provider').value = provider
  update()
  $('provider').onchange = (e) => {
    provider = e.target.value
    update()
  }
  $('aiModel').onchange = (e) => {
    localStorage['model-' + provider] = e.target.value.trim()
  }
  $('prompt').value = draft
  $('prompt').oninput = (e) => (draft = e.target.value)
  $('propose').disabled = waiting
  $('propose').onclick = guard(async () => {
    if (!draft.trim() || waiting) return
    stop()
    waiting = true
    $('propose').disabled = true
    const thread = messages
    thread.push({ who: '你', text: draft })
    $('chatHistory')?.remove()
    historyPanel(ctx, stack)
    progress(ctx, ctx.t, '正在整理时间线')
    const snapshot = JSON.stringify(p)
    try {
      const reply = await call(
        'propose',
        provider,
        {
          instruction: draft,
          duration: duration(p),
          markers: p.markers,
          notes: p.notes || [],
          captions: p.captions.map(({ start, end, text }) => ({ start, end, text })),
          segments: p.clips.map(({ start, length, rate, freeze }) => ({ start, length, rate, freeze })),
        },
        $('aiModel').value.trim(),
      )
      if (thread !== messages) return
      thread.push({ who: provider, text: String(reply.summary || '已收到建议') })
      if ($('chatHistory')) {
        const root = $('chatHistory').parentElement
        $('chatHistory').remove()
        historyPanel(ctx, root)
      }
      if (snapshot !== JSON.stringify(ctx.p)) return toast('工程已变化，请重新生成建议')
      if (reply.actions?.length) progress(ctx, reply.actions[0].start ?? ctx.t, '建议位置')
      review(ctx, reply)
    } finally {
      waiting = false
      if ($('propose')) $('propose').disabled = false
    }
  })
}
