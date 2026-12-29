'use strict'
// Based on DogSCMCP/main.swift and DogSCAgentProtocol. An explicit, single-
// project, user-initiated connection via a per-session named pipe (no TCP).
const net = require('node:net'),
  readline = require('node:readline'),
  { randomUUID } = require('node:crypto')
const number = { type: 'number' },
  string = { type: 'string' },
  list = (items) => ({ type: 'array', items })
const obj = (properties = {}, required = []) => ({
  type: 'object',
  properties,
  required,
  additionalProperties: false,
})
const spec = (name, description, inputSchema = obj()) => ({ name, description, inputSchema })
const range = { start: number, end: number }
const implemented = [
  spec('project_summary', 'Read title, duration, playhead and object counts.'),
  spec('timeline_get', 'Read clips, motion, overlays and markers in output seconds.'),
  spec(
    'timeline_inspect',
    'Read native values, optionally filtered by object ids.',
    obj({ ids: list(string) }),
  ),
  spec('media_list', 'Read names and dimensions of assets in this project only.'),
  spec('settings_get', 'Read the current Windows export, audio and layout settings.'),
  spec('subtitles_get', 'Read subtitle text, IDs and intervals.'),
  spec('pointer_events', 'Read up to 500 pointer clicks in an output-time range.', obj(range)),
  spec(
    'zoom_add',
    'Propose a recording zoom. Coordinates are normalized. The user reviews it before applying.',
    obj({ ...range, x: number, y: number, scale: number }, ['start', 'end', 'x', 'y']),
  ),
  spec(
    'subtitles_update_text',
    'Propose revised text or a second-language line by subtitle ID. Requires review.',
    obj({ cues: list(obj({ id: string, text: string, secondary: string }, ['id'])) }, ['cues']),
  ),
  spec(
    'timeline_cut',
    'Propose removal of non-overlapping output intervals. Requires review.',
    obj({ ranges: list(obj(range, ['start', 'end'])) }, ['ranges']),
  ),
  spec('app_help', 'Read supported Windows workflows and shortcuts.'),
]
const catalog = require('./mcp-tools.json')
const descriptions = {
  image_download:
    'Propose importing a public HTTPS image with a source URL. No redirects. User reviews before downloading.',
  sound_download:
    'Propose importing a sound with source and license URLs. No redirects. User reviews before downloading.',
  template_read:
    'Read metadata of rendered templates in this project, optionally filtering by name. Source text is not exposed.',
  media_import: 'Propose importing selected media. The user selects files, supplied paths are hints only.',
  timeline_add_audio: 'Propose adding an existing project sound by its project path, at an output time.',
  timeline_add_video: 'Propose a picture-in-picture video from the project media list.',
  subtitles_set: 'Propose replacing the subtitle track. Invalid or overlapping cue times are rejected.',
  subtitles_style: 'Propose font size, baseline, background and bilingual caption visibility.',
  html_create: 'Propose an offline HTML motion for import. Review and render in the editor. Supply html.',
  html_update: 'Propose a replacement for an existing motion by ID, with a new complete HTML document.',
  html_preview: 'With explicit consent return up to six frames from a rendered motion in the project.',
  sound_create: 'Synthesize an effect with the original DogSC sound engine. Output is stereo WAV.',
  timeline_insert_black: 'Propose a black segment at an output time.',
  timeline_update: 'Propose supported interval and style changes, including main source.speed.',
  timeline_add_sticker: 'Propose an image from the project bin as a sticker.',
  timeline_remove: 'Propose removing specific objects after checking revision.',
  motion3d_add: 'Propose a screen tilt by time and X/Y/Z rotation angles.',
  highlight_add: 'Propose a blur or spotlight on a normalized region.',
  settings_set: 'Propose a patch to supported scalar fields returned by settings_get.',
  marker_add: 'Propose a point or named range on the timeline. Read notes with timeline_get.',
  canvas_review:
    'Review 2 to 9 original frames as a numbered contact sheet, with explicit consent. No masks or effects.',
  audio_preview_cuts: 'Preview proposed cuts against local analysis without modifying the project.',
  canvas_snapshot: 'With per-request consent, read a frame of the current timeline.',
  audio_transcribe:
    'Ask for on-device recognition. After the user approves it, read the analysis with a second request.',
  audio_analyze_edits: 'Analyze local speech and pauses, after approval. Returns word timings.',
  subtitles_set_from_words: 'Propose subtitles using indices in the current speech analysis.',
  subtitles_align_to_speech: 'Match existing subtitles to the same number of recognized phrases.',
  audio_export: 'Open the audio export dialog. The user chooses where to save.',
}
const tools = catalog.flatMap((t) => {
  const active = implemented.find((o) => o.name === t.name)
  const description = active?.description || descriptions[t.name]
  return description
    ? [
        {
          ...t,
          description:
            description +
            ' Time is in seconds. Write requests require editor review and return pendingReview until accepted.',
        },
      ]
    : []
})
const pipe = (id) => '\\\\.\\pipe\\dogsc-win-' + id
function bridge(send) {
  let server,
    id,
    connections = new Set(),
    waiting = new Map()
  function close() {
    for (const c of connections) c.destroy()
    connections.clear()
    for (const fn of waiting.values()) fn({ error: 'Session closed' })
    waiting.clear()
    server?.close()
    server = null
    id = null
  }
  function answer(key, data) {
    waiting.get(key)?.(data)
  }
  async function open() {
    close()
    id = randomUUID()
    server = net.createServer((c) => {
      connections.add(c)
      c.on('close', () => connections.delete(c))
      c.on('error', () => {})
      c.setTimeout(135000, () => c.destroy())
      c.setEncoding('utf8')
      let input = '',
        done = false
      c.on('data', (chunk) => {
        if (done) return
        input += chunk
        if (input.length > 1048576) return c.destroy()
        if (!input.includes('\n')) return
        done = true
        try {
          const { name, args } = JSON.parse(input)
          if (!tools.find((t) => t.name === name)) throw Error('Unknown tool')
          const key = randomUUID()
          const timer = setTimeout(() => answer(key, { error: 'Editor unavailable' }), 120000)
          waiting.set(key, (data) => {
            clearTimeout(timer)
            waiting.delete(key)
            if (!c.destroyed) c.end(JSON.stringify(data) + '\n')
          })
          send('mcp', { name, args, key })
        } catch (e) {
          c.destroy()
        }
      })
    })
    await new Promise((resolve, reject) => {
      server.once('error', reject)
      server.listen(pipe(id), resolve)
    })
    return {
      mcpServers: {
        'dogsc-windows': {
          command: process.execPath,
          args: [__filename, id],
          env: { ELECTRON_RUN_AS_NODE: '1' },
        },
      },
    }
  }
  return { open, close, answer }
}
function ask(id, name, args) {
  return new Promise((resolve, reject) => {
    const c = net.connect(pipe(id))
    let s = ''
    c.setEncoding('utf8')
    c.on('connect', () => c.write(JSON.stringify({ name, args }) + '\n'))
    c.on('data', (x) => (s += x))
    c.on('error', () => reject(Error('Open the editor and enable this project session.')))
    c.on('end', () => {
      try {
        resolve(JSON.parse(s))
      } catch {
        reject(Error('No response'))
      }
    })
  })
}
async function rpc(id, msg) {
  const { method, params = {}, id: requestId } = msg
  if (requestId == null) return
  let result
  if (method === 'initialize')
    result = {
      protocolVersion: params.protocolVersion || '2024-11-05',
      capabilities: { tools: {} },
      serverInfo: { name: 'dogsc-windows', version: '0.1.0' },
    }
  else if (method === 'ping') result = {}
  else if (method === 'tools/list') result = { tools }
  else if (method === 'tools/call') {
    let data
    try {
      data = await ask(id, params.name, params.arguments || {})
    } catch (e) {
      data = { error: e.message }
    }
    if (data.preview) result = { content: [{ type: 'image', data: data.preview, mimeType: 'image/jpeg' }] }
    else if (data.frames)
      result = {
        content: data.frames.map((frame) => ({ type: 'image', data: frame, mimeType: 'image/png' })),
      }
    else result = { isError: !!data.error, content: [{ type: 'text', text: JSON.stringify(data) }] }
  } else return { jsonrpc: '2.0', id: requestId, error: { code: -32601, message: 'Unknown method' } }
  return { jsonrpc: '2.0', id: requestId, result }
}
if (require.main === module) {
  const id = process.argv[2]
  if (!/^[0-9a-f-]{36}$/i.test(id)) process.exit(2)
  const input = readline.createInterface({ input: process.stdin })
  input.on('line', async (line) => {
    try {
      const r = await rpc(id, JSON.parse(line))
      if (r) process.stdout.write(JSON.stringify(r) + '\n')
    } catch {}
  })
}
module.exports = { bridge, rpc, tools }
