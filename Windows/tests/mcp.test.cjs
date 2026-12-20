const { test } = require('node:test'),
  assert = require('node:assert/strict')
const { bridge, rpc } = require('../mcp.cjs')
test('MCP is explicit, handles requests, then disconnects', async () => {
  const b = bridge((kind, { key, name }) => b.answer(key, { name }))
  const cfg = await b.open()
  const id = cfg.mcpServers['dogsc-windows'].args[1]
  try {
    const { result } = await rpc(id, { method: 'tools/list', id: 1 })
    assert(result.tools.some((t) => t.name === 'timeline_cut'))
    const r = await rpc(id, { method: 'tools/call', id: 2, params: { name: 'project_summary' } })
    assert.equal(r.result.isError, false)
    assert.equal(JSON.parse(r.result.content[0].text).name, 'project_summary')
  } finally {
    b.close()
  }
  const closed = await rpc(id, { method: 'tools/call', id: 3, params: { name: 'project_summary' } })
  assert.equal(closed.result.isError, true)
})
test('rejects stale subtitles, invalid intervals and mixed cut proposals', async () => {
  const { validateActions } = await import('../ui/assistant.mjs')
  const p = { clips: [{ length: 4, rate: 1 }], captions: [] }
  assert.throws(() => validateActions(p, [{ type: '字幕', index: 0, text: 'no' }]))
  assert.throws(() => validateActions(p, [{ type: '剪掉', start: 2, end: 6 }]))
  assert.throws(() =>
    validateActions(p, [
      { type: '剪掉', start: 1, end: 2 },
      { type: '文字', start: 1, end: 2, text: 'test' },
    ]),
  )
  assert.equal(validateActions(p, [{ type: '缩放', start: 0.5, end: 2, x: 0.4, y: 0.2, scale: 2 }])[0].scale, 2)
})
