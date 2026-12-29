import { previewCuts, contactSheet, audioSignature, progress } from './review.mjs'
import { duration, insertClip, uid, position, clamp } from './model.mjs'
import { review } from './assistant.mjs'
import { describe, proposal } from './operations.mjs'
import { speech } from './speech.mjs'
import { makeRenderer } from './render.mjs'
import {
  Output,
  WebMOutputFormat,
  CanvasSource,
  BufferTarget,
} from '../node_modules/mediabunny/dist/bundles/mediabunny.min.mjs'
function confirm(ctx, name, args, action) {
  const { popup, $, esc, guard, hide, revision } = ctx
  const shown = JSON.stringify(args, null, 2)
  popup(
    '<h2>检查外部编辑请求</h2><p>' +
      esc(name) +
      '</p><pre style="max-width:430px;max-height:44vh;overflow:auto;white-space:pre-wrap;overflow-wrap:anywhere">' +
      esc(shown.slice(0, 16000)) +
      '</pre><div class="row"><button id="reject">取消</button><button id="apply" class="accent">允许本次操作</button></div>',
  )
  $('reject').onclick = hide
  $('apply').onclick = guard(async () => {
    hide()
    if (ctx.revision !== revision) throw Error('工程已经变化，未应用过期建议')
    await action()
  })
  return { pendingReview: true, applied: false }
}
async function black(ctx, a) {
  const d = clamp(+a.duration || 1, 0.1, 3600),
    c = document.createElement('canvas')
  c.width = 640
  c.height = 360
  c.getContext('2d').fillRect(0, 0, 640, 360)
  const o = new Output({ format: new WebMOutputFormat(), target: new BufferTarget() }),
    v = new CanvasSource(c, { codec: 'vp9', bitrate: 1200000 })
  o.addVideoTrack(v)
  await o.start()
  await v.add(0, d)
  v.close()
  await o.finalize()
  const f = await ctx.call('cam', new Uint8Array(o.target.buffer))
  const asset = await ctx.addFile({ ...f, label: '黑场' }, 'video')
  ctx.edit(() => insertClip(ctx.p, asset, a.start))
}
export async function tool(ctx, name, args = {}) {
  const { p, $, call } = ctx
  if (!$('editor') || $('editor').hidden) throw Error('当前没有打开的工程')
  const result = describe(ctx, name, args)
  if (result !== undefined) return result
  if ($('modal').open || ctx.busy) throw Error('请先完成或取消编辑器当前的操作')
  const audioOK = ctx.analysis && ctx.analysis.signature === audioSignature(p)
  if (audioOK) ctx.analysis.revision = ctx.revision
  if (
    args.revision &&
    args.revision !== ctx.revision &&
    !(audioOK && args.analysisId === ctx.analysis.id && ['timeline_cut', 'audio_preview_cuts'].includes(name))
  )
    throw Error('工程已经修改，请重新读取')
  if (name === 'canvas_review') return contactSheet(ctx, args)
  if (name === 'audio_preview_cuts') return previewCuts(p, ctx.analysis, args)
  const at = args.time ?? args.start ?? args.ranges?.[0]?.start
  if (Number.isFinite(at)) progress(ctx, at, '正在检查')

  if (name === 'timeline_cut') {
    const estimate = args.analysisId ? previewCuts(p, ctx.analysis, args) : null
    if (estimate?.blockedCuts.length) throw Error('剪切会截断单词或整段内容，请先检查 audio_preview_cuts')
    const ranges = estimate?.ranges || args.ranges || []
    if (!ranges.length) throw Error('需要指定剪切区间')
    review(ctx, {
      summary: '来自 MCP 客户端的修改建议',
      actions: ranges.map((r) => ({ type: '剪掉', start: r.start, end: r.end })),
    })
    return { pendingReview: true, applied: false }
  }
  if (name === 'canvas_snapshot') {
    const revision = ctx.revision
    if (!(await call('snapshotConsent'))) throw Error('本次画布共享已取消')
    if (ctx.revision !== revision) throw Error('工程已变化')
    const t = clamp(args.time ?? ctx.t, 0, duration(p)),
      orig = ctx.$('view')
    ctx.stop()
    ctx.seek(t)
    await Promise.all(
      [...ctx.media.values()]
        .filter((m) => m.el?.seeking)
        .map(
          (m) =>
            new Promise((resolve) => {
              m.el.addEventListener('seeked', resolve, { once: true })
              setTimeout(resolve, 1800)
            }),
        ),
    )
    if (ctx.revision !== revision || ctx.t !== t) throw Error('播放头已变化')
    ctx.draw()
    const c = document.createElement('canvas'),
      s = clamp(args.maxDimension || 900, 96, 1280) / Math.max(orig.width, orig.height)
    c.width = Math.round(s * orig.width)
    c.height = Math.round(s * orig.height)
    c.getContext('2d').drawImage(orig, 0, 0, c.width, c.height)
    return {
      preview: c.toDataURL('image/jpeg', 0.86).split(',')[1],
      width: c.width,
      height: c.height,
      time: t,
    }
  }
  if (name === 'audio_transcribe' || name === 'audio_analyze_edits') {
    if (audioOK && !args.refresh) {
      const { signature, ...publicAnalysis } = ctx.analysis
      return publicAnalysis
    }
    return confirm(ctx, '在本机识别语音并向本次 MCP 会话提供结果', args, async () => {
      const revision = ctx.revision
      const analysis = await speech(ctx, 'analysis')
      if (!analysis || revision !== ctx.revision) return
      const pauses = analysis.pauses.map((x, id) => ({ ...x, id }))
      const pauseGroups = []
      for (const gap of pauses) {
        const prev = pauseGroups.at(-1)
        if (prev && gap.start - prev.end <= 0.02) prev.end = gap.end
        else pauseGroups.push({ ...gap, id: pauseGroups.length })
      }
      ctx.analysis = {
        ...analysis,
        id: uid(),
        revision,
        signature: audioSignature(p),
        words: analysis.words.map((x, id) => ({ ...x, id })),
        pauses,
        pauseGroups,
      }
      ctx.analysis.analysisId = ctx.analysis.id
      ctx.toast('识别完成，再次读取即可获得时间码')
    })
  }
  if (name === 'sound_create') {
    return confirm(ctx, '用 DogSC 原版合成器创建声音', args, async () => {
      const f = await call('synth', args.events)
      const asset = await ctx.addFile({ ...f, label: String(args.name || '效果声') }, 'music')
      if (args.start != null) {
        ctx.seek(args.start)
        ctx.addEffect('声音', asset)
      } else {
        ctx.dirty()
        ctx.refresh()
      }
    })
  }
  if (name === 'timeline_insert_black') return confirm(ctx, '插入黑场', args, () => black(ctx, args))
  if (name === 'audio_export')
    return confirm(ctx, '打开仅音频导出，由你选择位置', args, () => ctx.audioExport())
  if (name === 'media_import')
    return confirm(ctx, '选择要导入的素材，外部路径仅作参考', args, () => ctx.pickAssets())
  if (name === 'html_create' || name === 'html_update') {
    if (typeof args.html !== 'string' || !args.html.trim()) throw Error('请提供完整的离线模板代码')
    return confirm(ctx, '在独立离线窗口中打开模板并预览参数', args, async () => {
      if (ctx.baking) throw Error('正在准备另一段动效')
      const config = await call('motionPrepare', args.html)
      const current =
        name === 'html_update' &&
        ctx.p.overlays.find(
          (o) =>
            ((args.id && o.id === args.id) || (args.path && o.asset === args.path)) &&
            ctx.p.assets.some((a) => a.name === o.asset && a.motion),
        )
      if (name === 'html_update' && !current) throw Error('未找到要更新的动效')
      await ctx.motion({
        ...config,
        source: args.html,
        name: args.name || 'HTML 动效',
        duration: args.duration ?? config.duration,
        replace: current?.id,
        start: args.start,
        placement: args.placement,
      })
    })
  }
  if (name === 'template_read')
    return p.assets
      .filter((a) => a.motion && (!args.path || args.path === a.name || args.path === a.label))
      .map((a) => ({ name: a.label, path: a.name, properties: a.motion.params, duration: a.duration }))
  if (name === 'html_preview') {
    const asset = p.assets.find((a) => a.name === args.path && a.motion)
    if (!asset) throw Error('请指定已渲染的 HTML 动效')
    if (!(await call('snapshotConsent'))) throw Error('预览未共享')
    const frames = []
    for (const time of args.times.slice(0, 6)) {
      const f = await ctx.media.get(asset.name).sink.getCanvas(clamp(time, 0, asset.duration - 0.001))
      if (!f) continue
      const c = document.createElement('canvas')
      c.width = 480
      c.height = 270
      c.getContext('2d').drawImage(f.canvas, 0, 0, 480, 270)
      frames.push(c.toDataURL('image/png').split(',')[1])
    }
    return { frames }
  }
  if (['image_download', 'sound_download'].includes(name)) {
    return confirm(ctx, '下载外部素材到当前工程，请先核对直链、来源和使用许可', args, async () => {
      const kind = name === 'image_download' ? 'image' : 'sound',
        f = await call('fetchAsset', kind, args)
      await ctx.addFile(f, kind === 'image' ? 'image' : 'music', { source: f.source, license: f.license })
      ctx.dirty()
      ctx.refresh()
    })
  }
  const next = proposal(ctx, name, args)
  return confirm(ctx, name, args, () =>
    ctx.edit(() => {
      Object.assign(ctx.p, next)
      ctx.selectQuiet(null)
    }),
  )
}
