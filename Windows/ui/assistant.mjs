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
      !['缩放', '文字', '剪掉'].includes(o.type) ||
      ![o.start, o.end].every(Number.isFinite) ||
      o.start < 0 ||
      o.end > end + 0.001 ||
      o.end - o.start < 0.04
    )
      throw Error('编辑范围或类型无效')
    const a = { id: uid(), type: o.type, start: o.start, end: Math.min(o.end, end), x: 0.5, y: 0.5 }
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
  const lines = ops.map((o) =>
    o.type === '字幕'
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
  $('apply').onclick = () => {
    hide()
    edit(() => {
      for (const o of ops)
        if (o.type === '字幕') p.captions[o.index].text = o.text
        else p.overlays.push(o)
    })
  }
}
let draft = '',
  provider = 'codex',
  waiting = false
export function assistant(ctx, stack) {
  const { p, $, guard, call, stop, toast } = ctx
  stack.innerHTML =
    '<h3>AI 剪辑</h3><select id="provider"><option value="codex">Codex CLI</option><option value="claude">Claude Code</option><option value="agy">Antigravity CLI</option></select><input id="aiModel" type="text" maxlength="91" placeholder="模型名称，留空使用默认模型"><p class="muted">使用已登录的本机 CLI。发送后，指令、字幕文字、切点和标记将交给所选服务，可能产生费用。请先核对隐私。修改前会让你预览。</p><textarea id="prompt" rows="6" placeholder="例如，把字幕翻译成英文，保留中文原文。"></textarea><button id="propose" class="accent">发送并生成建议</button>'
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
    const snapshot = JSON.stringify(p)
    try {
      const reply = await call(
        'propose',
        provider,
        {
          instruction: draft,
          duration: duration(p),
          markers: p.markers,
          captions: p.captions.map(({ start, end, text }) => ({ start, end, text })),
          segments: p.clips.map(({ start, length, rate, freeze }) => ({ start, length, rate, freeze })),
        },
        $('aiModel').value.trim(),
      )
      if (snapshot !== JSON.stringify(ctx.p)) return toast('工程已变化，请重新生成建议')
      review(ctx, reply)
    } finally {
      waiting = false
      if ($('propose')) $('propose').disabled = false
    }
  })
}
