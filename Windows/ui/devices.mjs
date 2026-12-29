// Keep explicit endpoint choices across unplug/replug events. An empty
// device ID is an intentional system default, never an implicit fallback.
export function replaceOptions(select, rows, initial) {
  const chosen = select.dataset.initialized === '1' ? select.value : initial || ''
  select.dataset.initialized = '1'
  while (select.options.length > 1) select.remove(1)
  for (const [, id, label] of rows) select.add(new Option(label, id))
  if (chosen && !rows.some((row) => row[1] === chosen)) {
    const missing = new Option('未连接，请重新选择', chosen)
    missing.dataset.unavailable = '1'
    select.add(missing)
  }
  select.value = chosen
  select.setAttribute('aria-invalid', String(!!select.selectedOptions[0]?.dataset.unavailable))
}
export function checkDevice(select) {
  const selected = select.selectedOptions[0]
  if (!selected || selected.dataset.unavailable)
    throw Error(select.title + '未连接。请重新选择，未切换到其他设备。')
}
export async function audioDeviceConstraints(select) {
  checkDevice(select)
  if (!select.value) return true
  // Win32 endpoints and Chromium IDs are different namespaces. Map by the
  // OS label only when unique. Never take audio from an unselected mic.
  const items = await navigator.mediaDevices.enumerateDevices()
  const clean = (x) =>
    x
      .replace(/\s*\([0-9a-f]{4}:[0-9a-f]{4}\)$/i, '')
      .trim()
      .toLowerCase()
  const label = clean(select.selectedOptions[0].textContent)
  const candidates = items.filter(
    (x) =>
      x.kind === 'audioinput' &&
      x.deviceId &&
      x.deviceId !== 'default' &&
      x.deviceId !== 'communications' &&
      clean(x.label) === label,
  )
  if (candidates.length !== 1) throw Error('无法对应指定麦克风。请核对应用权限和设备，或手动选择系统默认。')
  return { deviceId: { exact: candidates[0].deviceId } }
}
