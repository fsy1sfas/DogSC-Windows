const defaults = {
  rate: '30',
  format: 'H.264',
  countdown: false,
  countSeconds: 3,
  pointer: true,
  keyHints: false,
  camera: false,
  system: false,
  mic: false,
  preview: '预览',
  resolution: '1080p',
  snap: true,
  normal: false,
  autoUpdates: false,
  notify: false,
  card: true,
  reduce: false,
  camDevice: '',
  systemDevice: '',
  micDevice: '',
  language: 'zh',
  quality: '1',
  saveSpace: false,
  softwareAVC: false,
  cacheEnabled: true,
  cacheGB: '0',
}
export function prefs() {
  try {
    return { ...defaults, ...JSON.parse(localStorage.defaults || '{}') }
  } catch {
    return { ...defaults }
  }
}
export function newDefaults(p) {
  const s = prefs()
  if (localStorage.lastCursor) p.settings.cursorType = localStorage.lastCursor
  Object.assign(p.settings, { resolution: s.resolution, snap: s.snap, normal: s.normal })
  return p
}
export function setup(ctx) {
  const { $, call, toast, guard, popup, hide, esc, icon } = ctx
  function apply() {
    const s = prefs()
    for (const key of ['mic', 'camera', 'system', 'countdown', 'saveSpace']) $(key).checked = !!s[key]
    for (const key of ['format', 'rate', 'quality']) $(key).value = s[key]
    document.documentElement.classList.toggle('reduce', s.reduce)
  }
  apply()
  async function settings() {
    const s = prefs(),
      locations = await call('paths')
    const list = (label, k, items) =>
      '<label class="row"><span>' +
      label +
      '</span><select id="set-' +
      k +
      '">' +
      items
        .map(
          ([v, n]) =>
            '<option value="' + esc(v) + '" ' + (s[k] === v ? 'selected' : '') + '>' + esc(n) + '</option>',
        )
        .join('') +
      '</select></label>'
    const check = (label, k) =>
      '<label class="row"><span>' +
      label +
      '</span><input type="checkbox" id="set-' +
      k +
      '" ' +
      (s[k] ? 'checked' : '') +
      '></label>'
    const pathRow = (label, k) =>
      '<div class="row path"><span>' +
      label +
      '</span><button id="dir-' +
      k +
      '" title="' +
      esc(locations[k]) +
      '">' +
      esc(locations[k]) +
      '</button><button id="reset-' +
      k +
      '">默认</button></div>'
    popup(
      '<div class="row"><h2>设置</h2><button id="tour">使用引导</button></div><div class="settingsForm">' +
        '<h3>通用</h3>' +
        list('界面语言', 'language', [
          ['zh', '简体中文'],
          ['en', 'English'],
        ]) +
        check('减少动态效果', 'reduce') +
        pathRow('工程目录', 'projects') +
        pathRow('收藏目录', 'library') +
        pathRow('导出目录', 'exports') +
        '<label class="row">自动命名前缀<input id="prefix" type="text" value="' +
        esc(locations.prefix) +
        '" maxlength="40"></label>' +
        '<h3>新录制</h3>' +
        list('帧率', 'rate', [
          ['30', '30 FPS'],
          ['60', '60 FPS'],
        ]) +
        list('编码格式', 'format', [
          ['H.264', 'H.264'],
          ['HEVC', 'HEVC'],
          ['ProRes 422', 'ProRes 422'],
        ]) +
        list('画质', 'quality', [
          ['0', '紧凑'],
          ['1', '标准'],
          ['2', '高画质'],
        ]) +
        check('HEVC 单窗口节省空间', 'saveSpace') +
        check('H.264 兼容模式（软件编码）', 'softwareAVC') +
        '<p class="muted">若录屏文件异常大或拖动预览困难，可启用兼容模式后试录。此模式会增加 CPU 负载，建议先用 30 FPS。</p>' +
        check('开录前倒计时', 'countdown') +
        check('记录键盘提示（不保存输入文字）', 'keyHints') +
        check('显示鼠标与点击', 'pointer') +
        check('录完后显示完成卡', 'card') +
        check('默认录制系统声音', 'system') +
        check('默认录制麦克风', 'mic') +
        check('默认录制摄像头', 'camera') +
        '<p class="muted">键盘提示默认关闭。开启后，仅依据选中窗口或区域内的输入光标活动推断“正在输入”，另识别 Ctrl 配合 C、V、A、X、Z、S。可能漏报或误报，不记录实际文字。</p>' +
        '<button id="deviceSave">记住当前选择的设备</button><h3>编辑与导出</h3>' +
        check('导出缓存 · H.264', 'cacheEnabled') +
        '<label class="row">容量上限（GB，0 自动）<input type="number" min="0" max="65536" id="set-cacheGB" value="' +
        (+s.cacheGB || 0) +
        '"></label>' +
        '<div class="row"><small id="cacheInfo"></small><button id="cacheOthers">清理其他项目</button><button id="cacheAll">全部清理</button></div>' +
        check('磁吸对齐', 'snap') +
        check('音频响度均衡', 'normal') +
        check('完成后提示音', 'notify') +
        list('预览画质', 'preview', [
          ['960', '流畅'],
          ['预览', '平衡'],
          ['1080p', '清晰'],
        ]) +
        list(
          '默认分辨率',
          'resolution',
          ['原始素材', '720p', '1080p', '1440p', '4K'].map((k) => [k, k]),
        ) +
        '<h3>关于 DogSC</h3>' +
        check('启动时和每天检查更新', 'autoUpdates') +
        '<button id="manualUpdate">立即检查</button><p id="updateResult"></p>' +
        '<h3>权限与助手</h3><p>Windows 会在使用设备时检查权限。请在系统设置中管理麦克风和摄像头。仅主动发送 AI 建议时才调用相应服务。</p><div class="row"><button id="checkTools">查看本机 CLI</button><button id="checkVersion">上游与版本</button></div><p id="toolInfo"></p></div>' +
        '<div class="row"><span class="muted">目录选择立即保存</span><button id="exitSettings">取消</button><button class="accent" id="saveSettings">保存设置</button></div>',
    )
    async function usage(clear) {
      const info = await call('cacheInfo', clear)
      if (clear === 'all') ctx.preview?.reset()
      if ($('cacheInfo'))
        $('cacheInfo').textContent =
          '当前 ' + (info.current / 1e6).toFixed(1) + ' MB / 其他 ' + (info.other / 1e6).toFixed(1) + ' MB'
    }
    $('cacheOthers').onclick = guard(() => usage('others'))
    $('cacheAll').onclick = guard(() => usage('all'))
    guard(() => usage(false))()
    $('tour').onclick = () => tour()
    $('checkTools').onclick = guard(async () => {
      const programs = await call('cliStatus')
      const names = ['codex', 'claude', 'agy']
      $('toolInfo').textContent = programs
        .map((label, i) => label + ' / ' + (localStorage['model-' + names[i]] || '默认模型'))
        .join(' · ')
    })
    $('manualUpdate').onclick = guard(async () => {
      const button = $('manualUpdate'),
        message = $('updateResult')
      button.disabled = true
      message.textContent = '正在检查 GitHub…'
      try {
        message.textContent = await call('checkUpdates', true)
      } catch (e) {
        message.textContent = '检查失败，请稍后重试。' + e.message
      } finally {
        button.disabled = false
      }
    })
    $('checkVersion').onclick = () => {
      $('toolInfo').textContent =
        'DogSC Windows · 非官方移植 0.4.3-beta.3。神烦老狗原作 v0.4.3 (28)。下载更新包后需要解压。'
    }
    for (const k of ['projects', 'library', 'exports'])
      for (const op of ['dir', 'reset'])
        $(op + '-' + k).onclick = guard(async () => {
          const r = await call('changePath', k, op === 'reset')
          $('dir-' + k).textContent = $('dir-' + k).title = r[k]
        })
    $('deviceSave').onclick = () => {
      for (const k of ['micDevice', 'systemDevice', 'camDevice']) s[k] = $(k).value
      $('deviceSave').textContent = '已选择，保存设置后生效'
    }
    $('exitSettings').onclick = hide
    $('saveSettings').onclick = guard(async () => {
      for (const k of Object.keys(s)) {
        const el = $('set-' + k)
        if (el) s[k] = el.type === 'checkbox' ? el.checked : el.value
      }
      if (!Number.isInteger(+s.cacheGB) || +s.cacheGB < 0 || +s.cacheGB > 65536) {
        $('set-cacheGB').reportValidity()
        return
      }
      await call('prefix', $('prefix').value)
      const changed = s.language !== prefs().language
      localStorage.defaults = JSON.stringify(s)
      apply()
      hide()
      if (changed) {
        const editing = !$('editor').hidden
        if (editing) {
          await ctx.save(false)
          sessionStorage.reopen = '1'
        }
        await call('refreshLocale', editing)
        return
      }
      ctx.changed()
      toast('已保存新工程的默认设置')
    })
  }
  function tour() {
    popup(
      '<h2>第一次使用</h2><div class="stack"><div class="card"><h3>1　选择要录的内容</h3><p>在录制条上滚动切换屏幕、窗口、区域或摄像头。点击蓝色圆环后确认来源。</p></div><div class="card"><h3>2　选择哪些声音入镜</h3><p>麦克风和相机可跳过。系统声音包含其他应用，录制前检查通知和隐私。</p></div><div class="card"><h3>3　剪辑和导出</h3><p>按 Ctrl + Alt + S 停止，按 S 分割，Ctrl + S 保存，Ctrl + E 导出。项目保留在本机。</p></div><button id="endTour" class="accent">知道了</button></div>',
    )
    $('endTour').onclick = () => {
      localStorage.toured = 'yes'
      hide()
    }
  }
  $('optionsEditor').onclick = guard(settings)
  $('guide').onclick = tour
  return { tour, settings }
}
