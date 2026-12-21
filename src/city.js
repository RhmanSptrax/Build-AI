// Recheck copies after any manual edit. A changed block must never be
// represented as an identical copy of its former master.
export function copyGroups(parts) {
  const groups = new Map(),
    copies = new Map()
  for (const p of parts)
    if (p.module) {
      if (!groups.has(p.module)) groups.set(p.module, [])
      groups.get(p.module).push(p)
    }
  for (const group of groups.values()) {
    const p = group[0],
      base = parts[p.copyOf - 1]
    if (!base || groups.get(base.module)?.length !== group.length) continue
    const delta = p.pos.map((v, k) => v - base.pos[k])
    if (
      group.every((r, i) => {
        const b = parts[base.id - 1 + i]
        return (
          b &&
          !r.locked &&
          r.copyOf === base.id &&
          r.pos.every((v, k) => Math.abs(v - b.pos[k] - delta[k]) < 1e-6) &&
          [
            'diy',
            'scale',
            'rot',
            'color',
            'textureSlug',
            'tilingMode',
            'tilingValue',
            'tilingX',
            'tilingY',
            'offsetX',
            'offsetY',
          ].every((k) => String(r[k]) === String(b[k]))
        )
      })
    )
      copies.set(p.id, { base: base.id, end: p.id + group.length - 1, delta })
  }
  return copies
}
