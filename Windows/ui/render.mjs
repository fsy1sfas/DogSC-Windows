import { projection } from './geometry.mjs'
import { clamp, position, duration } from './model.mjs'
export const palettes = [
  ['#151923', '#1c3854', '#57ccd1'],
  ['#060e21', '#213f72', '#43bcca'],
  ['#351730', '#b34e63', '#ffc287'],
  ['#192322', '#467366', '#b6ceb0'],
  ['#402d66', '#956dd4', '#f7d5e3'],
  ['#1c1d23', '#4e5465', '#a2afbf'],
  ['#eacda8', '#fff3dd', '#c2a69b'],
  ['#efeff1', '#c8d7e3', '#a3b6ce'],
  ['#132935', '#046c7a', '#fea87b'],
  ['#120e27', '#303465', '#ff7865'],
  ['#000000', '#000000', '#000000'],
  ['#ffffff', '#ffffff', '#ffffff'],
]
const canvas = () => document.createElement('canvas')
function resize(c, w, h) {
  if (c.width !== w || c.height !== h) {
    c.width = w
    c.height = h
  }
  return c
}
function round(g, x, y, w, h, r) {
  g.beginPath()
  g.roundRect(x, y, Math.max(1, w), Math.max(1, h), Math.max(0, r))
}
function fit(sw, sh, w, h) {
  const k = Math.min(w / sw, h / sh)
  return [sw * k, sh * k]
}
const srcSize = (i) => [
  i.videoWidth || i.naturalWidth || i.width,
  i.videoHeight || i.naturalHeight || i.height,
]
function cover(g, img, x, y, w, h) {
  const [iw, ih] = srcSize(img),
    k = Math.max(w / iw, h / ih),
    a = w / k,
    b = h / k
  g.drawImage(img, (iw - a) / 2, (ih - b) / 2, a, b, x, y, w, h)
}
const ease = (x) => {
  x = clamp(x)
  return x * x * (3 - 2 * x)
}
const radians = (x) => (x * Math.PI) / 180
function pointer(g, x, y, u, s, progress, rot, press) {
  g.save()
  g.translate(x, y)
  g.rotate(rot)
  g.scale(u, u)
  const color = s.clickColor
  if (progress >= 0 && progress <= 1 && s.click !== '无') {
    g.save()
    g.globalAlpha = 1 - progress
    g.strokeStyle = color
    g.fillStyle = color
    g.lineWidth = 3
    const r = 10 + 35 * Math.sqrt(progress)
    if (s.click === '聚焦微闪') {
      for (let j = 0; j < 8; j++) {
        g.rotate(Math.PI / 4)
        g.beginPath()
        g.moveTo(r, 0)
        g.lineTo(r + 9, 0)
        g.stroke()
      }
    } else if (s.click === '柔和光晕') {
      const glow = g.createRadialGradient(0, 0, 0, 0, 0, r * 1.5)
      glow.addColorStop(0, color)
      glow.addColorStop(1, color + '00')
      g.fillStyle = glow
      g.fillRect(-2 * r, -2 * r, 4 * r, 4 * r)
    } else {
      g.beginPath()
      g.arc(0, 0, r, 0, Math.PI * 2)
      g.stroke()
      if (s.click === '弹性双环') {
        g.beginPath()
        g.arc(0, 0, r * 0.7, 0, Math.PI * 2)
        g.stroke()
      }
    }
    g.restore()
  }
  g.scale(press * s.cursorSize, press * s.cursorSize)
  g.shadowColor = '#0007'
  g.shadowBlur = 4 * u
  g.shadowOffsetY = 2 * u
  g.fillStyle = s.cursorType === '白色箭头' ? '#fff' : '#151619'
  g.strokeStyle = s.cursorType === '白色箭头' ? '#141515' : '#fff'
  g.lineJoin = 'round'
  g.lineWidth = 1.9
  if (s.cursorType === '十字准星') {
    g.strokeStyle = color
    g.stroke(new Path2D('M-14 0H14M0 -14V14'))
  } else if (s.cursorType === '圆点') {
    g.fillStyle = color
    g.beginPath()
    g.arc(0, 0, 7, 0, Math.PI * 2)
    g.fill()
    g.stroke()
  } else if (s.cursorType !== '隐藏') {
    const p = new Path2D('M0 0 L1.8 24 L7.8 18.4 L12 27 L16.2 25 L12.1 16.5 L20.7 16 Z')
    g.fill(p)
    g.shadowColor = 'transparent'
    g.stroke(p)
  }
  g.restore()
}
// Match RecorderCore.ScreenProjection's X/Y/Z rotation order and camera distance.
// Perspective-correct interpolation is performed by the rasterizer.
import { lensShader, opticsAt, textures } from './optics.mjs'
class Tilt {
  constructor() {
    this.c = canvas()
    const gl = (this.gl = this.c.getContext('webgl2', {
      alpha: true,
      premultipliedAlpha: true,
      antialias: true,
    }))
    if (!gl) throw Error('当前显卡无法使用屏幕 3D')
    const program = gl.createProgram()
    for (const [type, src] of [
      [
        gl.VERTEX_SHADER,
        '#version 300 es\nin vec2 p;uniform vec3 r;uniform vec2 size;uniform float lens;out vec2 uv;void main(){uv=p;vec3 a=vec3((p-.5)*size,0.);vec3 c=cos(r),s=sin(r);a.yz=mat2(c.x,s.x,-s.x,c.x)*a.yz;a.xz=mat2(c.y,-s.y,s.y,c.y)*a.xz;a.xy=mat2(c.z,s.z,-s.z,c.z)*a.xy;gl_Position=vec4(a.xy/size*vec2(2.,-2.),0.,max(.12,1.-a.z*lens));}',
      ],
      [gl.FRAGMENT_SHADER, lensShader],
    ]) {
      const shader = gl.createShader(type)
      gl.shaderSource(shader, src)
      gl.compileShader(shader)
      if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(shader))
      gl.attachShader(program, shader)
    }
    gl.linkProgram(program)
    gl.useProgram(program)
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer())
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), gl.STATIC_DRAW)
    const p = gl.getAttribLocation(program, 'p')
    gl.enableVertexAttribArray(p)
    gl.vertexAttribPointer(p, 2, gl.FLOAT, false, 0, 0)
    gl.bindTexture(gl.TEXTURE_2D, gl.createTexture())
    for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T])
      gl.texParameteri(gl.TEXTURE_2D, k, gl.CLAMP_TO_EDGE)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR)
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true)
    this.loc = (k) => gl.getUniformLocation(program, k)
  }
  render(src, rx, ry, rz, lens, fx, at) {
    const gl = this.gl,
      w = src.width,
      h = src.height
    resize(this.c, w, h)
    gl.viewport(0, 0, w, h)
    gl.clear(gl.COLOR_BUFFER_BIT)
    gl.uniform3f(this.loc('r'), radians(rx), radians(ry), radians(rz))
    gl.uniform2f(this.loc('size'), w, h)
    gl.uniform1f(this.loc('lens'), lens / (2 * Math.max(w, h)))
    const angle = radians(fx?.focusAngle ?? -18)
    gl.uniform4f(this.loc('lensFx'), fx?.focusOn ? fx.depth : 0, fx?.vignetteOn ? fx.vignette : 0, 0, at)
    gl.uniform4f(this.loc('focusFx'), fx?.focusX ?? 0.5, fx?.focusY ?? 0.5, -Math.sin(angle), Math.cos(angle))
    gl.uniform3f(
      this.loc('textureFx'),
      fx ? textures.indexOf(fx.texture) : 0,
      fx?.textureStrength ?? 0,
      fx?.scanline ?? 0,
    )
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, src)
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4)
    return this.c
  }
}
function caption(g, text, w, h, x, y, size, color, opacity, font = 'PuHui', bold = true) {
  const lines = []
  g.font = (bold ? '600 ' : '400 ') + size + 'px ' + font + ', Microsoft YaHei UI, sans-serif'
  g.textAlign = 'center'
  g.textBaseline = 'middle'
  for (const part of text.split(/\r?\n/)) {
    let line = ''
    for (const c of part) {
      if (g.measureText(line + c).width > w * 0.89) {
        lines.push(line)
        line = ''
      }
      line += c
    }
    lines.push(line)
  }
  const span = Math.max(...lines.map((l) => g.measureText(l).width)),
    height = lines.length * size * 1.32
  y = clamp(y, height / 2 + 6, h - height / 2 - 6)
  x = clamp(x, span / 2 + size * 0.4, w - span / 2 - size * 0.4)
  g.fillStyle = 'rgba(0,0,0,' + opacity + ')'
  round(
    g,
    x - span / 2 - size * 0.38,
    y - height / 2 - size * 0.09,
    span + size * 0.76,
    height + size * 0.18,
    size * 0.25,
  )
  g.fill()
  g.fillStyle = color
  g.shadowColor = '#0008'
  g.shadowBlur = size * 0.09
  lines.forEach((l, i) => g.fillText(l, x, y + (i - (lines.length - 1) / 2) * size * 1.32))
  g.shadowColor = 'transparent'
}
export function makeRenderer() {
  const layer = canvas(),
    tmp = canvas()
  let tilt = null
  return function render(out, p, t, media, plan, override = null) {
    const g = out.getContext('2d', { alpha: false }),
      w = out.width,
      h = out.height,
      u = Math.min(w, h) / 1080
    const seq = position(p, t),
      s = seq.c.crop || seq.c.scene ? { ...p.settings, ...seq.c.scene, ...seq.c.crop } : p.settings,
      a = p.assets.find((x) => x.name === seq.c.asset)
    const active = p.overlays.filter((o) => t >= o.start && t < o.end)
    const src = override || media.get(a.name)?.el
    const bg = (media.get('@wallpaper') || media.get(s.background))?.el
    g.save()
    g.fillStyle = s.color
    g.fillRect(0, 0, w, h)
    if (bg) cover(g, bg, 0, 0, w, h)
    else if (s.preset >= 0) {
      const pal = palettes[s.preset],
        d = s.animated ? Math.sin(t * 0.55) * 0.25 : 0
      const grad = g.createLinearGradient(w * (0.09 + d), 0, w * (0.85 + d), h)
      grad.addColorStop(0, pal[0])
      grad.addColorStop(0.56, pal[1])
      grad.addColorStop(1, pal[2])
      g.fillStyle = grad
      g.fillRect(0, 0, w, h)
      const r = g.createRadialGradient(w * (0.25 + d), h * 1.18, 0, w * 0.28, h * 1.07, w * 0.68)
      r.addColorStop(0, pal[2] + 'b0')
      r.addColorStop(1, pal[0] + '00')
      g.fillStyle = r
      g.fillRect(0, 0, w, h)
    }
    if (s.pattern && s.pattern !== '无') {
      g.save()
      g.globalAlpha = s.gridOpacity / 100
      g.strokeStyle = g.fillStyle = '#fff'
      g.lineWidth = Math.max(0.5, u)
      const step = Math.max(4, u * s.gridSize)
      g.beginPath()
      if (s.pattern === '网格') {
        for (let x = (w / 2) % step; x < w; x += step) {
          g.moveTo(x, 0)
          g.lineTo(x, h)
        }
        for (let y = (h / 2) % step; y < h; y += step) {
          g.moveTo(0, y)
          g.lineTo(w, y)
        }
        g.stroke()
      } else {
        for (let x = (w / 2) % step; x < w; x += step)
          for (let y = (h / 2) % step; y < h; y += step) {
            g.moveTo(x, y)
            g.arc(x, y, Math.max(1, u * 2), 0, 2 * Math.PI)
          }
        g.fill()
      }
      g.restore()
    }
    const l = resize(layer, w, h).getContext('2d')
    l.clearRect(0, 0, w, h)
    l.save()
    const i = plan ? clamp(Math.floor(t * plan.fps), 0, plan.count - 1) * 8 : 0,
      r = plan?.rows
    let z = r?.[i] || 1,
      dx = r?.[i + 1] || 0,
      dy = r?.[i + 2] || 0
    const push = active.find((o) => o.type === '推进')
    if (push) z *= 1 + (push.scale - 1) * ease((t - push.start) / (push.end - push.start))
    const co = s.chrome,
      device = co.includes('设备'),
      bar = co === '无' || device ? 0 : (co.includes('浏览器') ? 58 : 36) * u
    const margin = s.padding * 0.01 * Math.min(w, h)
    const cw = clamp(s.cropW, 1, 100 - s.cropX) / 100,
      ch = clamp(s.cropH, 1, 100 - s.cropY) / 100
    const [bw, bh] = fit(a.w * cw, a.h * ch, w - margin * 2, h - margin * 2 - bar)
    const sw = bw * z,
      sh = bh * z,
      rad = (device ? (co.includes('平板') ? 24 : 40) : s.radius) * u,
      top = bar * z
    const sx = (w - sw) / 2 + dx * bw,
      sy = (h - sh + top) / 2 + dy * bh
    const intro = (who) =>
      s.opening === '无' ? 1 : ease((t - (s.introOrder === who ? s.introDelay : 0)) / (s.introTime || 0.85))
    const opening = intro('相机优先')
    l.translate(w / 2, h / 2 + (s.opening === '上浮' ? (1 - opening) * h * 0.14 : 0))
    l.scale(0.88 + 0.12 * opening, 0.88 + 0.12 * opening)
    l.translate(-w / 2, -h / 2)
    l.globalAlpha = opening
    const border = (device ? (co.includes('平板') ? 24 : 15) : s.border || 0) * u
    round(l, sx - border, sy - top - border, sw + border * 2, sh + top + border * 2, rad + border)
    l.fillStyle = !device && s.border ? s.borderColor : device || co.includes('深色') ? '#17191b' : '#f6f6f6'
    l.shadowColor = 'rgba(0,0,0,' + s.shadow / 100 + ')'
    l.shadowBlur = 46 * u
    l.shadowOffsetY = 18 * u
    l.fill()
    l.shadowColor = 'transparent'
    round(l, sx, sy - top, sw, sh + top, rad)
    l.clip()
    if (bar) {
      l.fillStyle = co.includes('深色') ? '#17191b' : '#f6f6f6'
      l.fillRect(sx, sy - top, sw, top)
      for (const [j, col] of ['#fd6459', '#f5bc42', '#36c84c'].entries()) {
        l.fillStyle = col
        l.beginPath()
        l.arc(sx + (21 + j * 21) * z * u, sy - top / 2, 6 * z * u, 0, Math.PI * 2)
        l.fill()
      }
      if (co.includes('浏览器')) {
        round(l, sx + sw * 0.21, sy - top * 0.79, sw * 0.58, top * 0.58, 9 * u)
        l.fillStyle = '#8882'
        l.fill()
      }
    }
    if (src && (src.readyState == null || src.readyState >= 2)) {
      const [iw, ih] = srcSize(src)
      l.drawImage(src, (iw * s.cropX) / 100, (ih * s.cropY) / 100, iw * cw, ih * ch, sx, sy, sw, sh)
    }
    const px = (x) => sx + (sw * (x - s.cropX / 100)) / cw,
      py = (y) => sy + (sh * (y - s.cropY / 100)) / ch
    for (const o of active.filter((o) => ['柔化', '马赛克', '聚光'].includes(o.type))) {
      const W = (o.w * sw) / cw,
        H = (o.h * sh) / ch,
        X = px(o.x) - W / 2,
        Y = py(o.y) - H / 2
      l.save()
      if (o.type === '聚光') {
        l.beginPath()
        l.rect(0, 0, w, h)
        l.roundRect(X, Y, W, H, 14 * u)
        l.fillStyle = 'rgba(0,0,0,' + clamp((o.strength || 20) / 40, 0.1, 0.96) + ')'
        l.fill('evenodd')
      } else {
        const div = o.type === '柔化' ? 4 : Math.max(3, o.strength * u)
        const b = resize(tmp, Math.max(1, Math.round(W / div)), Math.max(1, Math.round(H / div))).getContext(
          '2d',
        )
        b.clearRect(0, 0, tmp.width, tmp.height)
        b.drawImage(layer, X, Y, W, H, 0, 0, tmp.width, tmp.height)
        l.beginPath()
        l.rect(X, Y, W, H)
        l.clip()
        if (o.type === '柔化') l.filter = 'blur(' + o.strength * u + 'px)'
        else l.imageSmoothingEnabled = false
        l.drawImage(tmp, X - 1, Y - 1, W + 2, H + 2)
      }
      l.restore()
    }
    if (r && r[i + 3] >= 0 && s.cursorType !== '隐藏' && plan.visible?.[i / 8] !== 0)
      pointer(l, px(r[i + 3]), py(r[i + 4]), u * Math.min(1.5, z), s, r[i + 5], r[i + 6], r[i + 7])
    l.restore()
    const spin = active.find((o) => o.type === '屏幕 3D'),
      strength = spin ? Math.min(ease((t - spin.start) / 0.55), ease((spin.end - t) / 0.55)) : 0
    const ax = s.tiltX + (spin?.rx || 0) * strength,
      ay = s.tiltY + (spin?.ry || 0) * strength,
      az = s.tiltZ + (spin?.rz || 0) * strength
    const fx = opticsAt(s, seq.c, active, z)
    g.drawImage(
      ax || ay || az || fx ? (tilt ??= new Tilt()).render(layer, ax, ay, az, s.perspective, fx, t) : layer,
      0,
      0,
    )
    if (co.includes('手机') || co.includes('平板')) {
      l.save()
      l.fillStyle = '#080909'
      if (co.includes('手机')) {
        round(l, w / 2 - 46 * u, sy + 8 * u, 92 * u, 22 * u, 11 * u)
        l.fill()
      } else {
        l.beginPath()
        l.arc(w / 2, sy - 12 * u, 4 * u, 0, Math.PI * 2)
        l.fill()
      }
      l.restore()
    }
    const cam = media.get(a.camera)?.el
    function camera() {
      if (cam && (cam.readyState == null || cam.readyState >= 2) && s.cameraSize > 0) {
        const W = (Math.min(w, h) * s.cameraSize) / 100,
          H = W * ({ 横向: 0.63, 纵向: 1.4, 原始比例: srcSize(cam)[1] / srcSize(cam)[0] }[s.shape] || 1)
        g.save()
        const x = ((w - W) * s.cameraX) / 100,
          y = ((h - H) * s.cameraY) / 100
        g.globalAlpha = intro('屏幕优先')
        round(g, x, y, W, H, s.shape === '圆形' ? W / 2 : 16 * u)
        if (s.camStroke) {
          g.strokeStyle = s.camColor
          g.lineWidth = s.camStroke * u * 2
          g.stroke()
        }
        g.clip()
        if (s.mirror) {
          g.translate(2 * x + W, 0)
          g.scale(-1, 1)
        }
        if (s.beauty)
          g.filter = 'brightness(' + (1 + s.beauty * 0.002) + ') saturate(' + (1 + s.beauty * 0.001) + ')'
        cover(g, cam, x, y, W, H)
        if (s.soften) {
          g.globalAlpha *= s.soften * 0.006
          g.filter = 'blur(' + Math.max(0.4, 3 * u) + 'px)'
          cover(g, cam, x, y, W, H)
        }
        g.restore()
      }
    }
    let cameraOnTop = false
    for (const o of active) if (o.type === '画中画') cameraOnTop = o.layer === '摄像头在上'
    if (!cameraOnTop) camera()
    const targeted = active.filter((o) => o.type === '画中画').at(-1)
    const overlayZoom = active.find((o) => o.type === '缩放' && o.target === '叠加视频')
    for (const o of active) {
      const X = o.x * w,
        Y = o.y * h
      if (o.type === '文字') {
        g.save()
        if (o.animate) {
          const easeIn = ease((t - o.start) / 0.35),
            opacity = Math.min(easeIn, ease((o.end - t) / 0.28))
          g.translate(0, (1 - easeIn) * 0.08 * h)
          g.globalAlpha = opacity
          g.fillStyle = '#fb744b'
          g.fillRect(X - 0.09 * w, Y + o.size * 0.01 * h, 0.18 * w * easeIn, 4 * u)
        }
        caption(g, o.text, w, h, X, Y, h * o.size * 0.01, o.color, 0.32)
        g.restore()
      }
      if (['贴图', '画中画'].includes(o.type)) {
        const img = (media.get(o.id) || media.get(o.asset))?.el
        if (!img || img.readyState < 2) continue
        const [iw, ih] = srcSize(img),
          W = w * o.w,
          H = (W * ih) / iw
        g.save()
        g.translate(X, Y)
        g.rotate(radians(o.rz))
        g.globalAlpha = o.fade
          ? Math.min(o.noFadeIn ? 1 : ease((t - o.start) / 0.25), o.noFadeOut ? 1 : ease((o.end - t) / 0.25))
          : 1
        g.globalAlpha *= o.opacity ?? 1
        if (o.mask === '圆形') {
          g.beginPath()
          g.arc(0, 0, Math.min(W, H) / 2, 0, Math.PI * 2)
        } else round(g, -W / 2, -H / 2, W, H, o.mask === '矩形' ? 0 : o.radius * u)
        g.clip()
        if (o === targeted && overlayZoom) {
          const { start, end, x, y, scale } = overlayZoom
          const z = 1 + (scale - 1) * ease(Math.min(t - start, end - t) / Math.max(0.001, s.transition))
          g.drawImage(
            img,
            clamp(x - 0.5 / z, 0, 1 - 1 / z) * iw,
            clamp(y - 0.5 / z, 0, 1 - 1 / z) * ih,
            iw / z,
            ih / z,
            -W / 2,
            -H / 2,
            W,
            H,
          )
        } else g.drawImage(img, -W / 2, -H / 2, W, H)
        g.restore()
      }
    }
    if (cameraOnTop) camera()
    for (const hint of active.filter((o) => o.type === '按键' && !o.hidden)) {
      g.save()
      g.globalAlpha = clamp((hint.opacity ?? 1) * Math.min(1, (hint.end - t) * 7, (t - hint.start) * 12))
      caption(g, hint.text, w, h, hint.x * w, hint.y * h, Math.min(w, h) * 0.01 * hint.size, '#ffffff', 0.81)
      g.restore()
    }
    const lines = p.captions
      .filter((c) => c.start <= t && t < c.end)
      .map((c) => (s.showSecondary === false ? c.text.split('\n')[0] : c.text))
    if (lines.length) {
      const current = p.captions.find((c) => c.start <= t && t < c.end)
      const amount = clamp((t - current.start) / 0.25)
      const mode = s.captionAnimation
      g.save()
      if (mode === '淡入' || mode === '上浮') g.globalAlpha = amount
      if (mode === '上浮') g.translate(0, 18 * u * (1 - amount))
      if (mode === '弹出') {
        const q = 1 - (1 - amount) * 0.24 * Math.cos(amount * 5)
        g.translate(w / 2, (h * s.capHeight) / 100)
        g.scale(q, q)
        g.translate(-w / 2, (-h * s.capHeight) / 100)
      }
      if (mode === '打字')
        lines[0] = Array.from(lines[0])
          .slice(0, Math.ceil((t - current.start) * 18))
          .join('')
      caption(
        g,
        lines.join('\n'),
        w,
        h,
        w / 2,
        (h * s.capHeight) / 100,
        (Math.min(w, h) * s.capSize) / 100,
        s.capColor,
        s.capBG / 100,
        s.font,
        s.captionBold !== false,
      )
      g.restore()
    }
    g.restore()
    if (out.id === 'view')
      return projection({
        w,
        h,
        ax,
        ay,
        az,
        lens: s.perspective,
        sx,
        sy,
        sw,
        sh,
        cw,
        ch,
        cropX: s.cropX / 100,
        cropY: s.cropY / 100,
        inScale: 0.88 + 0.12 * opening,
        vertical: s.opening === '上浮' ? (1 - opening) * h * 0.14 : 0,
      })
  }
}
