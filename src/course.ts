import * as T from 'three'

export const V = T.Vector3
export const { sin, cos, PI } = Math
export const { clamp, lerp, smoothstep } = T.MathUtils
export const tau = PI * 2
export const random = T.MathUtils.seededRandom
random(314159)
export const range = (a: number, b: number) => lerp(a, b, random())
export const choose = <A>(items: A[]) => items[Math.floor(random() * items.length)]

// Distances are in track units (2 metres). The loop exits one road width to the right.
const knots = [
  [-0.5, 0, 40],
  [0, 0, 0],
  [0, 0, -33],
  [10, 2, -75],
  [52, 7, -132],
  [72, 10, -192],
  [42, 1, -261],
  [-26, -6, -332],
  [-38, 5, -402],
  [-10, 26, -460],
  [24, 3, -516],
  [30, -10, -567],
  [12, -6, -626],
  [0, 2, -674],
]
for (let i = 0; i <= 24; i++) {
  const t = i / 24,
    a = t * tau
  knots.push([24 * smoothstep(t, 0, 1), 2 + 36 * (1 - cos(a)), -720 - 36 * sin(a)])
}
knots.push(
  [24, 2, -770],
  [44, 12, -845],
  [106, 24, -911],
  [110, 15, -989],
  [60, -17, -1060],
  [-25, -18, -1136],
  [-44, -6, -1210],
  [7, 13, -1310],
  [91, 42, -1400],
  [120, 8, -1500],
  [60, 0, -1580],
  [0, 4, -1680],
  [-12, 5, -1840],
)
const path = new T.CatmullRomCurve3(knots.map((p) => new V(...p)))
path.arcLengthDivisions = 8000
const length = path.getLength()
export const finish = Math.floor(length) - 130
export const flights = [440, finish - 588]
export const flightLength = 94
export const wetSections = flights.map((start) => start + flightLength)
export const wetLength = 58
const points = path.getSpacedPoints(Math.round(length * 2))
const peak = points.findIndex((p) => p.y > 73.95)
const crest = peak / 2 - 40
export const loopStart = Math.round(crest - 36 * PI)
export const checkpoints = [flights[0] - 64, loopStart + 246, flights[1] - 47, finish]
// Steepen the first gap by trading horizontal travel for vertical travel.
// Keep the original race distances so the approach, gates and landing stay in sync.
const [dive, soar] = flights
export const launchPad = soar - 10
for (let i = 0; i < points.length; i++) {
  const distance = i / 2 - 40
  // Carry the slope of the takeoff ramp into the flight, then meet the landing tangent.
  const t = (distance - soar + 22) / (flightLength + 22)
  if (t > 0 && t < 1) points[i].y += 11 * sin(PI * t) ** 2
  const d = distance - dive
  if (d <= -110 || d >= 260) continue
  const rise = smoothstep(d, -110, -23)
  const drop = smoothstep(d, -23, 126)
  const exit = smoothstep(d, 126, 260)
  const shift = 17 * (rise - 2 * smoothstep(d, -6, 96) + exit)
  const p = path.getPointAt((i + 2 * shift) / (points.length - 1))
  p.y = lerp(p.y, 50 - 100 * drop, rise - exit)
  points[i] = p
}
const frames: T.Quaternion[] = []
const matrix = new T.Matrix4()
points.forEach((p, i) => {
  const back = points[Math.max(i - 1, 0)]
    .clone()
    .sub(points[Math.min(i + 1, points.length - 1)])
    .normalize()
  const side = new V(0, 1, 0).cross(back).normalize()
  const dist = i / 2 - 40 - crest
  if (Math.abs(dist) < 36 * PI) {
    side.set(1, 0, 0).addScaledVector(back, -back.x).normalize()
  }
  const right = points[Math.min(i + 26, points.length - 1)]
    .clone()
    .add(points[Math.max(i - 26, 0)])
    .addScaledVector(p, -2)
  const bank = clamp(-right.dot(side) * 0.068, -0.25, 0.25)
  side.applyAxisAngle(back, bank)
  frames.push(
    new T.Quaternion().setFromRotationMatrix(matrix.makeBasis(side, new V().crossVectors(back, side), back)),
  )
})
export function frame(d: number) {
  const u = clamp((d + 40) * 2, 0, points.length - 1.001),
    i = Math.floor(u)
  const p = points[i].clone().lerp(points[i + 1], u - i)
  const q = frames[i].clone().slerp(frames[i + 1], u - i)
  const x = new V(1, 0, 0).applyQuaternion(q),
    y = new V(0, 1, 0).applyQuaternion(q)
  const at = (l = 0, h = 0) => p.clone().addScaledVector(x, l).addScaledVector(y, h)
  return { p, q, x, y, at }
}
export const airGates = flights.flatMap((start, i) => {
  const x = i === 0 ? -2.55 : 2.55
  return [
    { d: start + 34, x },
    { d: start + 69, x: -x },
  ]
})
export function flightLine(d: number) {
  for (let i = 0; i < airGates.length; i += 2) {
    const a = airGates[i],
      b = airGates[i + 1]
    if (d < a.d - 26 || d > b.d + 25) continue
    if (d < a.d) return a.x * smoothstep(d, a.d - 26, a.d)
    if (d < b.d) return lerp(a.x, b.x, smoothstep(d, a.d, b.d))
    return b.x * (1 - smoothstep(d, b.d, b.d + 25))
  }
  return 0
}
export const branches = [176, loopStart + 340, finish - 353]
export const railLength = 128
export function rail(distance: number) {
  const a = (PI * distance) / railLength
  const f = sin(a) ** 2
  return { x: 3.55 + f * 10, y: 0.05 + f * 5, slope: ((10 * PI) / railLength) * sin(2 * a) }
}
export const pads = [
  55,
  222,
  430,
  loopStart - 55,
  loopStart + 264,
  loopStart + 427,
  launchPad,
  finish - 315,
  finish - 92,
]
export const walls = [
  [119, 0],
  [253, -2.4],
  [338, 2.35],
  [594, 0],
  [loopStart - 119, -2.4],
  [loopStart + 303, 2.4],
  [loopStart + 411, 0],
  [flights[1] - 78, -2.4],
  [finish - 424, 2.4],
  [finish - 274, 0],
  [finish - 178, 0],
]
export const arc = (d: number) => {
  for (const start of flights) {
    if (d <= start || d >= start + flightLength) continue
    return 3.5 * sin(((d - start) * PI) / flightLength) ** 2
  }
  return 0
}
