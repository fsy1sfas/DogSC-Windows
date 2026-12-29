'use strict'
// Only integration contracts are exercised. No CLI runs, no tokens, no network.
const assert = require('node:assert/strict')
const { prepareRequest, parseProposal } = require('../assistant.cjs')
module.exports = async ({ js, main, evaluate, calls, until }) => {
  const original = calls.propose
  const replies = {
    codex: ['开始录制\nStart recording', '编辑时间线\nEdit the timeline'],
    claude: ['开始录制。', '编辑时间线。'],
    agy: ['开始录屏', '剪辑时间线'],
  }
  let invalid = false,
    received = 0
  calls.propose = (provider, request, model) => {
    const { args, input } = prepareRequest(provider, request, model)
    assert.equal(args[args.indexOf('--model') + 1], provider + '-local-fixture')
    const prompt = provider === 'agy' ? JSON.parse(input).message.content : input
    const q = JSON.parse(prompt.slice(prompt.indexOf('\n') + 1))
    assert.equal(q.captions.length, 2)
    assert.equal(q.notes[0].name, '校对字幕')
    received++
    const payload = JSON.stringify({
      summary: '本地协议测试',
      actions: replies[provider].map((text, index) => ({ type: '字幕', index, text })),
    })
    const raw = invalid
      ? 'broken'
      : provider === 'agy'
        ? JSON.stringify({ event: 'result', result: { status: 'SUCCESS', response: payload } })
        : payload
    return parseProposal(provider, raw)
  }
  try {
    await evaluate(setup)
    const before = await js('JSON.stringify(qa.state.p)')
    for (const [name, expected] of Object.entries(replies)) {
      const configure = '(' + request.toString() + ')(' + JSON.stringify(name) + ')'
      await js(configure)
      await until("document.getElementById('modal').open&&!!document.getElementById('apply')")
      assert.equal(await js('JSON.stringify(qa.state.p)'), before)
      await js("document.getElementById('reject').click()")
      assert.equal(await js('JSON.stringify(qa.state.p)'), before)
      await js(configure)
      await until("document.getElementById('modal').open&&!!document.getElementById('apply')")
      await js("document.getElementById('apply').click()")
      await until("!document.getElementById('modal').open")
      const after = JSON.parse(await js('JSON.stringify(qa.state.p)'))
      assert.deepEqual(
        after.captions.map((x) => x.text),
        expected,
      )
      assert.deepEqual(
        after.captions.map((x) => [x.start, x.end]),
        [
          [0.04, 0.45],
          [0.61, 1.2],
        ],
      )
      await js("document.getElementById('undo').click()")
      assert.equal(await js('JSON.stringify(qa.state.p)'), before)
      invalid = true
      const prev = received
      await js(configure)
      await until("!document.getElementById('propose').disabled")
      assert.equal(received, prev + 1)
      assert.equal(await js('JSON.stringify(qa.state.p)'), before)
      invalid = false
      console.log(
        'SIM ' +
          { codex: 'SUB-05', claude: 'SUB-06', agy: 'SUB-07' }[name] +
          ' ' +
          name +
          ' protocol, model, reject, apply, precise timing, undo and malformed result tested offline',
      )
    }
  } finally {
    calls.propose = original
    await js("for(const key of ['codex','agy','claude'])localStorage.removeItem('model-'+key)")
    assert(!main.isVisible())
  }
}
async function setup() {
  const { uid } = await import('./model.mjs'),
    s = qa.state
  s.p.captions = [
    { id: uid(), type: '字幕', start: 0.04, end: 0.45, text: '开使录制' },
    { id: uid(), type: '字幕', start: 0.61, end: 1.2, text: '编极时间线' },
  ]
  s.p.notes = [{ id: uid(), start: 0.04, end: 1.2, name: '校对字幕' }]
  s.refresh()
  document.querySelector('[data-page=AI]').click()
}
function request(name) {
  const $ = qa.state.$
  $('provider').value = name
  $('provider').dispatchEvent(new Event('change'))
  $('aiModel').value = name + '-local-fixture'
  $('prompt').value = '核对两条字幕'
  $('prompt').dispatchEvent(new Event('input'))
  $('propose').click()
}
