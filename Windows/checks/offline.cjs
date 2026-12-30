'use strict'
const fs = require('node:fs'),
  path = require('node:path'),
  cp = require('node:child_process'),
  assert = require('node:assert/strict')
module.exports = ({ inspect, run, collect, electron, root }) => {
  const runHidden = (name, params, expect = []) => {
    const r = run(params)
    const log = inspect(name, r)
    if (r.status === 0) collect(log, expect)
    return log
  }
  const artifacts = {}
  for (const name of ['visual-fixture.exe', 'audio-test.exe', 'clock-test.exe']) {
    const binary = path.join(root, 'build', name)
    if (!fs.existsSync(binary)) throw Error('请先编译测试程序：' + name)
    artifacts[name] = require('node:crypto')
      .createHash('sha256')
      .update(fs.readFileSync(binary))
      .digest('hex')
  }
  const traces = []
  const zoom = runHidden('auto-zoom', [electron, '.', '--qa', '--mute-audio', '--auto-zoom'])
  const summary = zoom.split(/\r?\n/).find((line) => line.startsWith('Auto zoom OK '))
  assert(summary, '自动聚焦开关回归未完成')
  const autoZoom = JSON.parse(summary.slice('Auto zoom OK '.length))
  const issuePreview=runHidden('seek-replay',[electron,'.','--qa','--mute-audio','--issue1-preview'])
  assert(issuePreview.includes('ISSUE-1:'),'单关键帧预览测试未完成')
  function consoleRun(name, binary, cwd) {
    const r = cp.spawnSync(path.join(root, 'build', binary), [], {
      cwd,
      windowsHide: true,
      encoding: 'utf8',
      timeout: 90000,
    })
    const text = inspect(name, r)
    assert.equal(r.status, 0, name)
    return text
  }
  traces.push(consoleRun('clocks-new', 'clock-test.exe', root))
  const folder = fs.mkdtempSync(path.join(root, 'qa', 'pcm-check-'))
  try {
    const log = consoleRun('endpoint-simulation', 'audio-test.exe', folder)
    traces.push(log)
    assert(log.includes('SIM AV-03'))
  } finally {
    for (const file of ['system.wav', 'mic.wav']) {
      const absolute = path.join(folder, file)
      if (fs.existsSync(absolute)) fs.unlinkSync(absolute)
    }
    fs.rmdirSync(folder)
  }
  traces.push(
    runHidden(
      'silent-native',
      ['tests/silent-capture.cjs'],
      ['REC-03', 'REC-05', 'REC-10', 'REC-11', 'REC-12', 'REC-13', 'REC-14', 'REC-22'],
    ),
  )
  traces.push(runHidden('silent-sources', ['tests/silent-sources.cjs']))
  traces.push(
    runHidden(
      'parity-ui',
      [electron, '.', '--qa', '--mute-audio', '--parity', '--assistant-fixtures', '--audit-ui'],
      [
        'REC-09',
        'REC-21',
        'REC-24',
        'VIS-13',
        'UI-03',
        'UI-08',
        'KEY-37',
        'KEY-40',
        'KEY-46',
        'KEY-56',
        'KEY-57',
        'KEY-58',
        'KEY-59',
        'KEY-60',
      ],
    ),
  )
  for (const [caseName, expected] of [
    ['desktop', ['KEY-01', 'KEY-25', 'KEY-27', 'KEY-31']],
    ['preferences', ['UI-02', 'UI-05', 'REC-23', 'VIS-20']],
    ['camera', ['REC-20', 'AV-06', 'REC-17']],
    ['interaction-extra', ['EDIT-12', 'EDIT-13', 'EDIT-16', 'KEY-18', 'UI-04', 'UI-06', 'UI-07', 'UI-09']],
  ])
    runHidden('hidden-' + caseName, ['tests/' + caseName + '.cjs', '--silent'], expected)
  const lines = traces
    .join('\n')
    .split(/\r?\n/)
    .filter((s) =>
      /^(SIM |sync [\d.]+ s:|PCM:|(?:input|output) endpoints checked|CHECK cache |CHECK 2x to 1x |9 jitter)/.test(
        s,
      ),
    )
  const cases = new Set(lines.map((s) => s.match(/^SIM ([A-Z]+-\d+) /)?.[1]))
  for (const id of [
    'REC-02',
    'REC-04',
    'REC-06',
    'REC-08',
    'REC-16',
    'REC-19',
    'AV-01',
    'AV-02',
    'AV-03',
    'AV-04',
    'AV-05',
    'AV-14',
    'SUB-05',
    'SUB-06',
    'SUB-07',
  ]) {
    assert(cases.has(id), '缺少辅助证据 ' + id)
  }
  return { artifacts, lines, autoZoom }
}
