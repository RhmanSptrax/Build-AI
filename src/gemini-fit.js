// Deterministic repairs learned from the Gemini-fixed robot JSON
// (code.json) versus the raw DeepSeek export (Build-AI.json):
// wheels were Cube, the bumper floated isolated in front of the legs,
// the chest screen was buried behind its panel, and the back fan faced
// up instead of out. Gemini fixed exactly those four things and added
// paired attached details. The detail additions live in the prompt;
// these four geometry fixes are deterministic here so they happen even
// when the model repeats the mistake.
import { physicalSize, diyScale, halfExtents } from '../lib/recipe.js'

const round = (v) => Math.round(v * 1e6) / 1e6
const bounds = (p) => {
  const half = halfExtents(p)
  return {
    min: p.pos.map((v, i) => v - half[i]),
    max: p.pos.map((v, i) => v + half[i]),
    half,
  }
}
const overlaps = (a, b, pad = 0) =>
  [0, 1, 2].every((i) => a.min[i] <= b.max[i] + pad && b.min[i] <= a.max[i] + pad)
const volume = (p) => physicalSize(p).reduce((a, b) => a * b, 1)

function fixWheel(p) {
  if (!/\b(roda|ban|wheel|tyre|tire)\b/i.test(p.label)) return p
  if (!['Cube', 'Square board'].includes(p.diy)) return p
  const size = physicalSize(p)
  const diameter = Math.max(size[1], size[2])
  const thickness = Math.max(0.04, Math.min(size[0], diameter * 0.6))
  const pos = [...p.pos]
  // Side wheels sit just outside the leg/body they attach to.
  if (Math.abs(pos[0]) > 0.05) pos[0] = round(pos[0] + Math.sign(pos[0]) * 0.04)
  if (pos[1] <= diameter) pos[1] = round(diameter / 2)
  return {
    ...p,
    diy: 'Cylinder',
    pos,
    scale: diyScale('Cylinder', [diameter, thickness, diameter]),
    rot: [0, 0, 90],
  }
}

function fixFan(p) {
  if (!/\b(kipas|fan)\b/i.test(p.label)) return p
  if (!['Cylinder', 'Tube', 'Ring', 'Thin Ring', 'Thick Ring'].includes(p.diy)) return p
  if (p.rot.some(Boolean)) return p
  const size = physicalSize(p)
  const diameter = Math.max(size[0], size[2])
  const thickness = Math.max(0.03, Math.min(size[1], diameter * 0.5))
  return {
    ...p,
    scale: diyScale(p.diy, [diameter, thickness, diameter]),
    rot: [90, 0, 0],
  }
}

function fixScreen(p, parts) {
  if (!/\b(layar|screen|display|monitor)\b/i.test(p.label)) return p
  const own = bounds(p)
  // Parent = outermost front face the screen overlaps: the chest panel
  // sits ahead of the torso, and the screen was buried behind the panel.
  const parent = parts
    .filter((q) => q !== p && volume(q) > volume(p) && overlaps(own, bounds(q), 0.02))
    .filter((q) => bounds(q).max[2] > p.pos[2] && own.max[2] <= bounds(q).max[2] + 0.01)
    .sort((a, b) => bounds(b).max[2] - bounds(a).max[2])[0]
  if (!parent) return p
  const front = bounds(parent).max[2]
  const pos = [...p.pos]
  pos[2] = round(front + own.half[2] - 0.01)
  return pos[2] === p.pos[2] ? p : { ...p, pos }
}

function fixBumper(p, parts) {
  if (!/\bbumper\b/i.test(p.label)) return p
  const own = bounds(p)
  // A front bumper belongs on the pelvis/belt when the model has one,
  // otherwise on the largest front-facing body part it overlaps in X.
  // The robot bumper was flush with the legs yet isolated; a bumper
  // hanging below the pelvis still moves up to it.
  const pelvis = parts.find((q) => /\b(panggul|pelvis)\b/i.test(q.label))
  const touching = parts.some((q) => q !== p && overlaps(own, bounds(q), 0.005))
  if (touching && !(pelvis && own.max[1] < bounds(pelvis).min[1] - 0.05)) return p
  const parent =
    pelvis ||
    parts
      .filter((q) => q !== p && volume(q) > volume(p))
      .filter((q) => bounds(q).min[0] <= own.max[0] && bounds(q).max[0] >= own.min[0])
      .sort((a, b) => volume(b) - volume(a))[0]
  if (!parent) return p
  const box = bounds(parent)
  const pos = [...p.pos]
  pos[1] = round(Math.min(box.max[1], Math.max(box.min[1], parent.pos[1])))
  pos[2] = round(box.max[2] + own.half[2] - 0.015)
  const rot =
    p.diy === 'Thin Hollow Cylinder' || p.diy === 'Thick Hollow Cylinder' || p.diy === 'Tube'
      ? [0, 0, 90]
      : p.rot
  return { ...p, pos, rot, label: /panggul|pelvis/i.test(parent.label) && !/panggul/i.test(p.label) ? p.label + ' panggul' : p.label }
}

export function fitGeminiLessons(parts) {
  if (!parts?.length || parts.length > 300) return parts
  let changed = false
  const out = parts.map((p) => {
    if (p.locked) return p
    let next = fixWheel(p)
    next = fixFan(next)
    next = fixScreen(next, parts)
    next = fixBumper(next, parts)
    if (next !== p) changed = true
    return next
  })
  return changed ? out : parts
}
