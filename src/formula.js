import { validateParts } from '../lib/build-core.js'

// Local chassis for simple F1 briefs. Custom briefs still use generation.
export function formula(prompt, quality) {
  const match = prompt
    .trim()
    .toLowerCase()
    .match(
      /^(?:(?:buatkan|buat|bikin) )?(?:mobil )?(?:f1|formula 1)(?: (?:warna )?(merah|biru|hitam|kuning|hijau|putih))?(?: (?:detail|ultra|cepat))?[.!]?$/,
    )
  if (!match) return null
  const paint =
    { biru: '#225ce0', hitam: '#343743', kuning: '#ffca1b', hijau: '#00846c', putih: '#eff3ff' }[match[1]] ||
    '#df263b'
  const dark = '#222634',
    tire = '#171921',
    grey = '#798695',
    white = '#fff4dc',
    gold = '#ffbe32'
  const parts = []
  const stages = [
    'Ban dan pelek',
    'Sasis dan suspensi',
    'Bodi aerodinamis',
    'Kokpit dan pelindung',
    'Sayap depan',
    'Sayap belakang',
    'Aksen balap',
  ]
  function add(step, label, pos, scale, color, diy = 'Cube', rot = [0, 0, 0]) {
    parts.push({ step, stepName: stages[step - 1], label, pos, scale, color, diy, rot })
  }
  const detail = quality !== 'Cepat'
  const ultra = quality === 'Ultra'
  for (const side of [-1, 1]) {
    const dir = side < 0 ? 'kiri' : 'kanan'
    for (const back of [false, true]) {
      const name = (back ? 'belakang ' : 'depan ') + dir
      const z = back ? -1.68 : 1.6
      const w = back ? 0.46 : 0.35
      const wheel = (label, offset, r, thick, color) =>
        add(
          1,
          label + ' ' + name,
          [side * (0.88 + offset), 0.4, z],
          [r, thick, r],
          color,
          'Cylinder',
          [0, 0, 90],
        )
      wheel('Ban', 0, 0.8, w, tire)
      wheel('Pelek', w / 2, 0.49, 0.06, grey)
      if (detail) {
        wheel('Cakram', w / 2 + 0.033, 0.38, 0.05, dark)
        wheel('Mur', w / 2 + 0.061, 0.13, 0.06, gold)
        wheel('Garis ban', w * 0.24, 0.806, 0.05, gold)
        if (ultra)
          for (let i = 0; i < 5; i++)
            add(
              1,
              'Jari pelek ' + name,
              [side * (0.88 + w / 2 + 0.054), 0.4, z],
              [0.05, 0.39, 0.05],
              grey,
              'Cube',
              [36 * i, 0, 0],
            )
      }
      add(2, 'Poros ' + name, [side * 0.52, 0.39, z], [0.88, 0.1, 0.1], dark)
      if (detail)
        for (const sign of [-1, 1])
          add(2, 'Lengan ' + name, [side * 0.49, 0.43, z + sign * 0.14], [0.81, 0.065, 0.065], grey, 'Cube', [
            0,
            side * sign * 23,
            0,
          ])
    }
    add(3, 'Pontoon ' + dir, [side * 0.49, 0.48, -0.36], [0.43, 0.4, 1.65], paint)
    if (detail) {
      add(3, 'Intake ' + dir, [side * 0.49, 0.51, 0.48], [0.35, 0.26, 0.07], dark)
      add(3, 'Sirip ' + dir, [side * 0.51, 0.68, -0.42], [0.34, 0.06, 1.36], white)
      add(4, 'Penyangga spion ' + dir, [side * 0.382, 0.83, 0.38], [0.24, 0.07, 0.07], dark)
      add(4, 'Spion ' + dir, [side * 0.52, 0.85, 0.38], [0.19, 0.12, 0.12], paint)
      add(4, 'Halo ' + dir, [side * 0.245, 0.955, 0.16], [0.07, 0.07, 0.75], dark)
      add(4, 'Tiang halo ' + dir, [side * 0.245, 0.838, -0.19], [0.07, 0.28, 0.08], dark)
    }
    add(5, 'Endplate depan ' + dir, [side * 0.99, 0.24, 2.4], [0.085, 0.32, 0.6], paint)
    add(6, 'Tiang sayap ' + dir, [side * 0.18, 0.75, -2.12], [0.09, 0.98, 0.17], dark)
    add(6, 'Endplate belakang ' + dir, [side * 0.72, 1.1, -2.12], [0.09, 0.48, 0.54], paint)
    if (ultra)
      for (let i = 0; i < 7; i++)
        add(7, 'Kisi pendingin ' + dir, [side * 0.55, 0.728, -0.24 - i * 0.11], [0.18, 0.05, 0.052], dark)
  }
  add(2, 'Lantai karbon', [0, 0.21, -0.24], [1.51, 0.12, 2.33], dark)
  add(2, 'Tulang sasis', [0, 0.36, 0], [0.49, 0.27, 4.4], dark)
  add(3, 'Monokok', [0, 0.57, -0.42], [0.66, 0.45, 2.32], paint)
  add(3, 'Hidung', [0, 0.49, 1.55], [0.37, 0.27, 1.77], paint)
  add(3, 'Ujung hidung', [0, 0.35, 2.38], [0.31, 0.31, 0.27], paint)
  add(3, 'Kap mesin', [0, 0.52, -1.59], [0.5, 0.46, 1.18], paint)
  add(4, 'Kokpit', [0, 0.795, 0.16], [0.51, 0.08, 0.76], dark)
  add(4, 'Helm', [0, 0.936, 0.08], [0.36, 0.36, 0.36], gold, 'Sphere')
  add(4, 'Visor', [0, 0.97, 0.223], [0.32, 0.115, 0.12], dark)
  add(4, 'Airbox', [0, 0.93, -0.47], [0.36, 0.42, 0.46], paint)
  add(5, 'Sayap depan', [0, 0.16, 2.4], [2, 0.1, 0.55], dark)
  add(6, 'Sayap belakang', [0, 1.19, -2.12], [1.45, 0.13, 0.47], dark)
  if (detail) {
    add(4, 'Halo depan', [0, 0.955, 0.53], [0.53, 0.07, 0.08], dark)
    add(4, 'Pilar tengah', [0, 0.858, 0.53], [0.065, 0.2, 0.07], dark)
    add(4, 'Lubang udara', [0, 1.02, -0.24], [0.24, 0.16, 0.05], dark)
    add(5, 'Flap depan', [0, 0.24, 2.26], [1.95, 0.065, 0.21], paint, 'Cube', [12, 0, 0])
    add(6, 'Flap belakang', [0, 1, -2.12], [1.43, 0.09, 0.39], paint)
    add(7, 'Strip hidung', [0, 0.64, 1.52], [0.115, 0.05, 1.62], white)
    add(7, 'Lampu hujan', [0, 0.41, -2.21], [0.13, 0.14, 0.08], '#ff431c')
  }
  return { parts: validateParts(parts), title: 'Formula 1', source: 'formula' }
}
