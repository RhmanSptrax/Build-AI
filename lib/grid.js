// A map may repeat a complete AI-designed tile. No geometry is supplied here.
export function gridSpec(raw) {
  if (!Array.isArray(raw) || raw.length !== 4) return
  const [nx, nz, dx, dz] = raw
  if (![nx, nz].every((n) => Number.isInteger(n) && n > 0 && n <= 20) || nx * nz < 2) return
  if (![dx, dz].every((n) => Number.isFinite(n) && n >= 0.1 && n <= 120)) return
  if ((nx - 1) * dx > 120 || (nz - 1) * dz > 120) return
  return raw
}
export function expandMap(tile, spec) {
  const grid = gridSpec(spec)
  if (!grid || !tile.length || tile.length > 300) return
  const [nx, nz, dx, dz] = grid
  if (nx * nz * tile.length > 10000) return
  for (const [axis, n, spacing] of [
    [0, nx, dx],
    [2, nz, dz],
  ]) {
    const coords = tile.map((p) => p.pos[axis])
    if (Math.max(...coords.map(Math.abs)) + ((n - 1) * spacing) / 2 > 60) return
    if (n > 1 && Math.max(...coords) - Math.min(...coords) >= spacing) return
  }
  const parts = []
  for (let z = 0; z < nz; z++)
    for (let x = 0; x < nx; x++) {
      const module = 'Blok ' + (z * nx + x + 1)
      for (const p of tile) {
        const [a, b, c] = p.pos
        parts.push({
          ...p,
          module,
          id: parts.length + 1,
          pos: [a + (x - (nx - 1) / 2) * dx, b, c + (z - (nz - 1) / 2) * dz],
          ...(x || z ? { copyOf: 1 } : {}),
        })
      }
    }
  return parts
}
