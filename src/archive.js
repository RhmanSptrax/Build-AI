// Store one copy of each repeated part definition, including its exact
// material settings. Positions and IDs stay independent across revisions.
export function serialize(item) {
  const defs = [],
    known = new Map()
  const messages = item.messages.map((m) => {
    if (!m.result || m.result.parts.length <= 300) return m
    const packed = m.result.parts.map(({ pos, id, module, copyOf, uid, ...spec }) => {
      const key = JSON.stringify(spec)
      if (!known.has(key)) {
        known.set(key, defs.length)
        defs.push(spec)
      }
      return [known.get(key), pos, module, copyOf, uid]
    })
    return { ...m, result: { ...m.result, parts: undefined, packed } }
  })
  return JSON.stringify({ ...item, messages, defs })
}
export function deserialize(text) {
  const item = JSON.parse(text)
  if (!item.defs) return item
  for (const m of item.messages) {
    if (!m.result?.packed) continue
    if (m.result.packed.length > 20000) throw Error('Peta terlalu besar')
    m.result.parts = m.result.packed.map(([key, pos, module, copyOf, uid], i) => ({
      ...item.defs[key],
      id: i + 1,
      pos,
      module,
      copyOf,
      uid,
    }))
    delete m.result.packed
  }
  delete item.defs
  return item
}

// A recovery checkpoint may be persisted, but it is never a selectable
// version, a playable guide, or the active model on history restore.
export function completedModels(messages) {
  return messages.flatMap(({result}) => result && result.source !== 'draft' ? [result] : [])
}
