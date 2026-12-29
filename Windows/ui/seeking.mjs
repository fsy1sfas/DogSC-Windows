// Serialise decoder seeks per element. A paused gesture may advance through
// dozens of pointer events while the decoder is still restoring a long GOP.
// Keep one pending destination, never a queue of intermediate timestamps.
const states = new WeakMap()
const precision = 0.0005
export function cancelSeek(el) {
  const state = states.get(el)
  if (!state) return
  for (const event of ['seeked', 'loadeddata', 'canplay', 'error', 'emptied'])
    el.removeEventListener(event, state.settled)
  states.delete(el)
}
export function waitingForFrame(el) {
  return !!el && !!(el.seeking || el.readyState < 2 || el.error || states.get(el)?.pending != null)
}
function stateFor(el) {
  let state = states.get(el)
  if (state) return state
  state = { pending: null, lastWrite: -Infinity, lastSettled: -Infinity }
  state.settled = (e) => {
    if (e.type === 'error' || e.type === 'emptied') {
      cancelSeek(el)
      return
    }
    if (el.seeking || el.readyState < 1) return
    const pending = state.pending
    state.pending = null
    if (e.type === 'seeked') state.lastSettled = performance.now()
    if (pending != null && Math.abs(pending - el.currentTime) > precision) write(el, state, pending)
    else if (pending != null && e.type !== 'seeked' && el.readyState >= 2) el.onseeked?.()
  }
  for (const event of ['seeked', 'loadeddata', 'canplay', 'error', 'emptied'])
    el.addEventListener(event, state.settled)
  states.set(el, state)
  return state
}
function write(el, state, target) {
  state.lastWrite = performance.now()
  el.currentTime = target
}
export function seekMedia(el, target, playing, force = false, rate = 1, now = performance.now()) {
  if (!Number.isFinite(target) || el.error) return
  const state = stateFor(el)
  const distance = Math.abs(el.currentTime - target)
  const exact = force || !playing || rate === 0 || rate > 16
  if (el.seeking || el.readyState < 1) {
    // The playback clock must not schedule more seeks until decoding catches up.
    // A user seek, loop reset or source cut still takes priority.
    if (exact) state.pending = distance > precision || el.readyState < 1 ? target : null
    return
  }
  state.pending = null
  if (distance <= precision) return
  if (!exact) {
    if (el.readyState < 2 || distance <= 0.115 * Math.max(rate, 1)) return
    // Give the newly decoded frame a chance to reach the compositor. Do
    // not keep jumping to a moving target while playing a slow recording.
    if (now - state.lastSettled < 350 || now - state.lastWrite < 650) return
  }
  write(el, state, target)
}
export async function ensureFrame(el, timeout = 5500) {
  if (!waitingForFrame(el)) return
  await new Promise((resolve, reject) => {
    const events = ['seeked', 'loadeddata', 'canplay', 'error', 'emptied']
    function done(error) {
      clearTimeout(timer)
      for (const type of events) el.removeEventListener(type, check)
      if (error) reject(Error('目标画面尚未准备好，未共享旧帧。请稍后重试。'))
      else resolve()
    }
    function check(event) {
      if (event.type === 'error' || event.type === 'emptied') done(true)
      else if (!waitingForFrame(el)) done(false)
    }
    const timer = setTimeout(() => done(true), timeout)
    for (const type of events) el.addEventListener(type, check)
    if (el.error) done(true)
    else if (!waitingForFrame(el)) done(false)
  })
}
