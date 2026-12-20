import {
  Output,
  BufferTarget,
  WebMOutputFormat,
  CanvasSource,
} from '../node_modules/mediabunny/dist/bundles/mediabunny.min.mjs'
export async function motion(ctx, attach, qa) {
  const { call, stop, popup, hide, $, esc, guard } = ctx
  stop()
  const config = qa || (await call('motionOpen'))
  if (!config) return
  const fields = Object.entries(config.params || {})
    .filter(([k, v]) => ['string', 'number'].includes(typeof v))
    .slice(0, 20)
  popup(
    '<h2>HTML 动效</h2><p>' +
      esc(config.name) +
      '</p><div class="stack" style="max-height:300px;overflow:auto">' +
      fields
        .map(
          ([k, v], i) =>
            '<label class="row"><span>' +
            esc(k) +
            '</span><input id="param' +
            i +
            '" type="text" value="' +
            esc(v) +
            '"></label>',
        )
        .join('') +
      '</div><div class="row"><span>时长（秒）</span><input id="motionLength" type="number" min=".1" max="60" value="' +
      Number(config.duration) +
      '"></div><div class="row"><button id="dismiss">取消</button><button class="accent" id="bake">渲染为透明视频</button></div>',
  )
  $('dismiss').onclick = () => {
    hide()
    call('motionClose')
  }
  $('bake').onclick = guard(async () => {
    let cancelled = false
    const params = Object.fromEntries(
      fields.map(([k, v], i) => [
        k,
        typeof v === 'number' ? Number($('param' + i).value) : $('param' + i).value,
      ]),
    )
    const fps = 30,
      n = Math.ceil(Math.min(60, Math.max(0.1, Number($('motionLength').value) || 1)) * fps)
    popup(
      '<h2>正在逐帧渲染</h2><progress id="progress" max="' +
        n +
        '" value="0"></progress><div class="row"><button id="cancelMotion">取消</button></div>',
    )
    $('cancelMotion').onclick = () => {
      cancelled = true
      hide()
    }
    const c = document.createElement('canvas')
    c.width = 1280
    c.height = 720
    const g = c.getContext('2d')
    const out = new Output({ format: new WebMOutputFormat(), target: new BufferTarget() })
    const video = new CanvasSource(c, { codec: 'vp9', alpha: 'keep', bitrate: 5500000 })
    out.addVideoTrack(video, { frameRate: fps })
    try {
      await out.start()
      for (let i = 0; i < n; i++) {
        if (cancelled || !$('modal').open) {
          await out.cancel()
          return
        }
        const png = await call('motionFrame', i / fps, params)
        const img = await createImageBitmap(new Blob([png], { type: 'image/png' }))
        g.clearRect(0, 0, c.width, c.height)
        g.drawImage(img, 0, 0)
        img.close()
        await video.add(i / fps, 1 / fps)
        $('progress').value = i + 1
      }
      video.close()
      await out.finalize()
      const file = await call('cam', new Uint8Array(out.target.buffer))
      await attach({
        ...file,
        label: config.name,
        motion: config.source ? { source: config.source, params, duration: n / fps, name: config.name } : null,
      })
    } finally {
      hide()
      await call('motionClose')
    }
  })
}
