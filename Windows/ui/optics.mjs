export const textures = ['无', '显像管', '录像带', '鱼眼', '胶片', '微距', '棱镜']
export const defaults = {
  focusOn: false,
  depth: 0.55,
  focusAngle: -18,
  vignetteOn: false,
  vignette: 0.3,
  texture: '无',
  textureStrength: 0.55,
  scanline: 0.5,
  focusX: 0.5,
  focusY: 0.5,
  scope: '全片',
}
export function opticsAt(s, c, active, z) {
  const base = { ...defaults, ...s.optics }
  const shot = active.findLast((o) => o.type === '缩放' || o.type === '屏幕 3D' || o.type === '推进')
  const segment = active.findLast((o) => o.type === '画面效果')
  const global = base.scope === '仅运镜' && !shot && z <= 1.001 ? defaults : base
  const cfg = { ...global, ...c.optics, ...segment?.optics, ...shot?.optics }
  if (!cfg.focusOn && !cfg.vignetteOn && cfg.texture === '无') return null
  return cfg
}
export function lensControls(ctx, root, target, el, field) {
  const { p, edit } = ctx
  const isGlobal = target === p.settings
  const inherited = { ...defaults, ...p.settings.optics }
  const controls = el('div', root, 'stack lens')
  if (!isGlobal && !target.optics) {
    const enable = el('button', controls, '', '单独设置画面效果')
    enable.onclick = () =>
      edit(() => {
        for (const x of [
          target,
          ...[...p.clips, ...p.overlays].filter((x) => x.type === target.type && ctx.multi?.has(x.id)),
        ])
          x.optics = { ...inherited }
      }, false)
    return
  }
  const current = { ...inherited, ...target.optics }
  const add = (key, name, type, lo, hi, step) => {
    const node = field(controls, current, key, name, type, lo, hi, step)
    const input = node.oninput
    node.oninput = () => {
      input()
      const values = { ...current }
      target.optics = values
      if (!isGlobal && ctx.multi?.size > 1)
        for (const x of [...p.clips, ...p.overlays])
          if (x.type === target.type && ctx.multi.has(x.id)) x.optics = { ...values }
      if (['缩放', '屏幕 3D'].includes(target.type))
        localStorage['optics-' + target.type] = JSON.stringify(values)
      ctx.draw()
    }
  }
  if (isGlobal) add('scope', '范围', ['全片', '仅运镜'])
  add('focusOn', '景深', 'checkbox')
  if (current.focusOn) {
    add('depth', '深度', 'range', 0, 1, 0.01)
    add('focusAngle', '焦平面角度', 'range', -90, 90, 1)
    add('focusX', '焦点 X', 'range', 0, 1, 0.01)
    add('focusY', '焦点 Y', 'range', 0, 1, 0.01)
  }
  add('vignetteOn', '暗角', 'checkbox')
  if (current.vignetteOn) add('vignette', '强度', 'range', 0, 1, 0.01)
  add('texture', '镜头质感', textures)
  if (current.texture !== '无') add('textureStrength', '质感强度', 'range', 0, 1, 0.01)
  if (['显像管', '录像带'].includes(current.texture)) add('scanline', '扫描线', 'range', 0, 1, 0.01)
  el('button', controls, '', isGlobal ? '恢复默认' : '跟随全片').onclick = () =>
    edit(() => {
      delete target.optics
    }, false)
  if (isGlobal) {
    const create = el('button', controls, '', '为范围标记创建效果')
    create.onclick = ctx.guard(() => {
      const ranges = (p.notes || []).filter((n) => n.end > n.start)
      const range = ranges.find((n) => ctx.t >= n.start && ctx.t < n.end) || ranges.at(-1)
      if (!range) throw Error('按住 Alt 在时间尺拖出范围，再设置效果')
      ctx.seek(range.start)
      ctx.addEffect('画面效果', null, range.end - range.start)
    })
  }
}
export const lensShader = `#version 300 es
precision highp float;
uniform sampler2D tex;
uniform vec2 size;
uniform vec4 lensFx;
uniform vec4 focusFx;
uniform vec3 textureFx;
in vec2 uv;
out vec4 frag;
float grain(vec2 p){return fract(52.982*fract(dot(p,vec2(.06711056,.00583715))));}
void main(){
  vec2 a=uv-.5,p=uv;
  float radius=dot(a,a),phase=floor(lensFx.w*24.),intensity=textureFx.y;
  int style=int(textureFx.x);
  if(style==3)p=.5+a*(1.-intensity*.49*(1.-smoothstep(0.,.45,radius)));
  if(style==5)p=.5+a*(1.-intensity*.36*exp(-radius*13.));
  if(style==2)p.x+=intensity*.0025*(grain(vec2(floor(uv.y*160.),phase))-.5);
  vec4 c=texture(tex,p);
  float distanceToLine=abs(dot((p-focusFx.xy)*size/min(size.x,size.y),focusFx.zw));
  float blur=lensFx.x*smoothstep(.055,.46,distanceToLine);
  if(blur>.002){
    vec4 sum=c;
    for(int i=1;i<=16;i++){
      float q=float(i)*2.39996323;
      vec2 offset=vec2(cos(q),sin(q))*sqrt(float(i))*.0034*blur*min(size.x,size.y)/size;
      sum+=texture(tex,p+offset);
    }
    c=sum/17.;
  }
  float noise=grain(floor(p*size)+phase)-.5;
  if(style==1||style==2){
    float line=.5+.5*sin(p.y*size.y*2.094);
    c.rgb*=1.-line*.36*textureFx.z*intensity;
    c.rgb+=c.a*noise*intensity*.052;
  }
  if(style==4)c.rgb=mix(c.rgb,c.rgb*vec3(1.04,.98,.89)+c.a*(vec3(.026,.018,.035)+noise*.115),intensity);
  if(style==6||style==2){
    vec2 shift=style==6?a*(.009+radius*.042):vec2(.002,0);
    c.r=mix(c.r,texture(tex,p-shift*intensity).r*c.a,intensity);
    c.b=mix(c.b,texture(tex,p+shift*intensity).b*c.a,intensity);
  }
  c.rgb*=1.-smoothstep(.035,.48,radius)*lensFx.y;
  frag=c;
}`
