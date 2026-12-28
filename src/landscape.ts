import * as T from 'three'
import { blossom, shrub, terrain, falls, water, flowTime, noise } from './nature'
import { Batches, ball, pebble, box, canvasMap } from './art'
import {
  V,
  frame,
  range,
  random,
  choose,
  tau,
  sin,
  cos,
  finish,
  loopStart,
  branches,
  flights,
  flightLength,
  smoothstep,
} from './course'

const foliage = ['#91c62f', '#9dd41f', '#bfdc28', '#69b629', '#73bf42']
const leaf = new T.PlaneGeometry(2, 2)
const crown = new T.IcosahedronGeometry(1, 1)
const petalShades = ['#bf84c0', '#f8d4ef', '#fffbf9']
function cherry(b: Batches, p: T.Vector3, h: number, detail: boolean) {
  const tilt = range(-0.16, 0.16),
    elbow = p.clone().add(new V(-tilt * 0.4, 0.2, 0.05).multiplyScalar(h))
  const fork = p.clone().add(new V(tilt, 0.39, 0).multiplyScalar(h))
  b.beam(p, elbow, h * 0.064, '#462536')
  b.beam(elbow, fork, h * 0.053, '#5c3142')
  for (let i = 0; i < 6; i++) {
    const a = i * 2.4,
      r = i === 5 ? 0 : range(0.34, 0.57)
    const tip = p
      .clone()
      .add(new V(cos(a) * r, i === 5 ? 1 : range(0.61, 0.94), sin(a) * r).multiplyScalar(h))
    const joint = fork.clone().lerp(tip, 0.68)
    joint.y -= h * 0.08
    b.beam(fork, joint, h * 0.034, '#692e43')
    b.beam(joint, tip, h * 0.022, '#974156')
    const s = h * range(0.24, 0.38)
    b.add(crown, tip, [s * 0.77, s * 0.51, s * 0.77], '#e85591', a)
    for (let j = 0; j < (detail ? 17 : 5); j++) {
      const t = j * 2.4,
        y = range(-0.35, 0.73),
        radius = s * range(0.56, 0.93)
      const pos = tip.clone().add(new V(radius * cos(t), s * y, radius * sin(t)))
      const angle = new T.Quaternion().setFromEuler(
        new T.Euler(-y * 0.92, tau / 4 - t, range(-0.5, 0.5), 'YXZ'),
      )
      b.add(leaf, pos, [s * 0.78, s * 0.72, 1], petalShades[y < -0.12 ? 0 : y > 0.21 ? 2 : 1], angle, blossom)
    }
  }
}
function island(b: Batches, p: T.Vector3, r: number, detail: boolean, wet: boolean) {
  if (p.z > -275 && p.z < 0 && Math.abs(p.x) < 43) p.y = Math.min(p.y, 3)
  const height = range(50, 112),
    tone = choose(['#af5153', '#c4594d', '#be5455', '#ad4850'])
  const base = p.clone()
  base.y -= height * 0.56
  b.add(pebble, base, [r * 0.94, height * 0.76, r * 0.95], '#603668', random(), terrain)
  for (let j = 0; j < 12; j++) {
    const a = (tau * j) / 12,
      x = r * 0.62 * cos(a),
      z = r * 0.62 * sin(a),
      size = range(0.33, 0.54) * r
    const h = range(-r * 0.1, 0),
      col = p.clone().add(new V(x, h, z))
    const depth = height * range(0.45, 0.88)
    b.add(ball, col.clone().add(new V(0, -depth * 0.6, 0)), [size, depth * 0.65, size], '#863d54', a, terrain)
    for (let k = 0; k < 3; k++) {
      const pos = col.clone().add(new V(0, -size * (k * 0.68 + 0.64), 0))
      b.add(
        ball,
        pos,
        [size * 1.06, size * 0.87, size],
        k === 0 ? tone : k === 1 ? '#a14249' : '#93384f',
        a + k * 0.16,
        terrain,
      )
    }
    b.add(ball, col, [size * 1.06, size * 0.25, size * 1.12], choose(foliage), a, terrain)
  }
  b.add(ball, p, [r * 0.94, 0.15 * r, r * 0.94], '#97ca2c', 0, terrain)
  for (let j = 0; j < (detail ? 4 : 2); j++) {
    const t = j * 2.4,
      pos = p.clone().add(new V(r * 0.55 * cos(t), r * 0.087, r * 0.55 * sin(t)))
    cherry(b, pos, range(0.24, 0.53) * Math.min(24, r), detail && j === 0)
  }
  if (wet) {
    const a = p.x > frameAtZ(p.z) ? -0.73 : 0.73
    const lip = p.clone().add(new V(sin(a) * r * 1.19, 0.128 * r, cos(a) * r * 1.19))
    b.add(falls, lip.add(new V(0, -55, 0)), [r * 0.74, 110, r], '#ffffff', a, water)
  }
}
const spine: T.Vector3[] = []
for (let d = -20; d < finish + 80; d += 5) spine.push(frame(d).p)
function frameAtZ(z: number) {
  return spine.reduce((a, p) => (Math.abs(a.z - z) < Math.abs(p.z - z) ? a : p)).x
}
export const trees: { d: number; sign: number; h: number }[] = []
function bank(b: Batches, d: number, sign: number) {
  const f = frame(d),
    q = f.at(sign * 11, -1.18)
  b.add(ball, f.at(sign * 12, -5.9), [6.9, 7.2, 9.3], '#be5947', f.q, terrain)
  b.add(ball, f.at(sign * 12, -17), [6.8, 18, 8.9], '#91455c', f.q, terrain)
  b.add(ball, q, [6.6, 2.25, 9.4], choose(foliage), f.q, terrain)
  if (random() < 0.68 || d === 12) {
    const pos = f.at(sign * range(Math.abs(d - finish) < 12 ? 13 : 9.7, 13.8), 0.34),
      h = range(4.6, 7.7)
    cherry(b, pos, h, true)
    trees.push({ d, sign, h })
  }
  for (let j = 0; j < 26; j++) {
    const x = range(6, 8.2),
      fr = frame(d + range(-5, 5)),
      h = (x - 6) * 0.4
    const radius = range(0.45, 0.79)
    b.add(pebble, fr.at(sign * x, h), [0.65, radius, 0.66], '#397722', random() * tau)
    for (let k = 0; k < 3; k++) {
      const pos = fr.at(sign * (x + range(-0.32, 0.24)), h + radius * range(0.28, 0.75))
      const rotation = fr.q
        .clone()
        .multiply(
          new T.Quaternion().setFromEuler(
            new T.Euler(-range(0.3, 1.2), -sign * k * 0.65, range(-0.6, 0.6), 'YXZ'),
          ),
        )
      b.add(leaf, pos, [radius * 1.13, radius, 1], '#ffffff', rotation, shrub)
    }
  }
}
function cliffs(b: Batches) {
  const layers = ['#ac4443', '#883050', '#532755', '#292357', '#152353']
  // Vertical cliffs stay upright as the track tips down into the gorge.
  function cliff(d: number, side: number, top: number, radius: number, cascade: number, gap: number) {
    const f = frame(d)
    const out = f.x.setY(0).normalize().multiplyScalar(side)
    const ledge = f.p.setY(top).addScaledVector(out, gap)
    const center = ledge.clone().addScaledVector(out, radius)
    const depth = top + 138
    b.add(
      pebble,
      center.clone().setY(top - depth * 0.65),
      [radius * 1.13, depth * 0.69, radius * 1.14],
      '#282354',
      0,
      terrain,
    )
    for (let i = 0; i < 9; i++) {
      const a = (i * tau) / 9
      const column = center.clone().add(new V(cos(a), 0, sin(a)).multiplyScalar(radius * 0.64))
      column.y -= range(0, 3)
      const r = radius * range(0.38, 0.5)
      for (const [j, color] of layers.entries()) {
        const layer = column.clone().setY(column.y - ((j + 0.72) * depth) / layers.length)
        b.add(ball, layer, [r, depth * 0.15, r * 1.12], color, a + j * 0.32, terrain)
      }
      b.add(ball, column.clone().setY(column.y - 3.6), [r * 1.08, 4.6, r * 1.09], '#bb5142', a, terrain)
      b.add(ball, column, [r * 1.13, 1.62, r * 1.1], choose(foliage), a, terrain)
      if (i % 3 === 0) cherry(b, column.clone().setY(column.y + 0.8), range(4, 7), true)
    }
    b.add(ball, center, [radius, 1.4, radius], '#92cb36', 0, terrain)
    if (cascade) {
      const lip = ledge.clone().addScaledVector(out, -1.9)
      const angle = Math.atan2(-out.x, -out.z)
      b.add(falls, lip.setY(top + 0.8 - depth / 2), [cascade, depth, 12], '#ffffff', angle, water)
    } else {
      for (let j = 0; j < 2; j++) {
        const shelf = ledge
          .clone()
          .addScaledVector(out, -1.5)
          .setY(top - 17 - j * 31)
        b.add(ball, shelf, [6, 7, 6], '#b34547', j, terrain)
        b.add(ball, shelf.setY(shelf.y + 5), [6, 1.7, 6], choose(foliage), j, terrain)
        cherry(b, shelf.setY(shelf.y + 1), 4.5, true)
      }
    }
  }
  for (const [offset, side, top, radius, cascade] of [
    [-6, -1, 39, 14, 0],
    [12, 1, 32, 12, 0],
    [32, -1, 48, 18, 13],
    [51, 1, 25, 13, 0],
    [70, -1, 8, 15, 0],
    [88, 1, 31, 17, 9],
    [112, -1, 23, 22, 16],
    [117, 1, -27, 12, 0],
    [145, 1, -10, 19, 0],
    [153, -1, -21, 16, 0],
    [182, 1, 20, 20, 12],
  ])
    cliff(flights[0] + offset, side, top, radius, cascade, offset < 100 ? 14 : 19)

  const soar = flights[1]
  cliff(soar + 26, -1, 29, 22, 14, 24)
  cliff(soar + 39, 1, 24, 20, 12, 26)
  cliff(soar + 102, -1, 19, 14, 10, 12)
  cliff(soar + 117, 1, 24, 18, 0, 12)
  for (let d = soar + 100; d <= soar + 150; d += 10) bank(b, d, 1)
  cliff(branches[0] + 48, 1, 22, 15, 0, 24)
  cliff(branches[0] + 91, 1, 3, 18, 11, 22)
  cliff(branches[1] + 62, 1, 33, 18, 13, 24)
  cliff(branches[2] + 52, 1, 8, 17, 0, 26)
}
function pier(b: Batches, point: (offset: number) => T.Vector3) {
  const top = point(0)
  b.beam(top.clone().setY(-110), top, 1.36, '#d6cce3')
  for (const side of [-1, 1]) {
    let prev = top.clone().sub(new V(0, 15, 0))
    for (let i = 1; i <= 7; i++) {
      const a = (i * tau) / 28
      const next = point(side * 13 * (1 - cos(a)))
      next.y -= 15 * (1 - sin(a))
      b.beam(prev, next, 1.05 - i * 0.06, '#eee6f5')
      prev = next
    }
  }
}
function gorge(scene: T.Scene) {
  const start = flights[0]
  const mist = new T.Mesh(
    new T.PlaneGeometry(260, 260),
    new T.ShaderMaterial({
      uniforms: { grain: { value: noise }, time: flowTime },
      transparent: true,
      depthWrite: false,
      vertexShader: `varying vec2 vUv;
      void main(){
        vUv=uv;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
      fragmentShader: `uniform sampler2D grain; uniform float time; varying vec2 vUv;
      void main(){
        vec2 drift=vec2(.008,-.012)*time;
        float haze=texture2D(grain,vUv*2.+drift).r+.28*texture2D(grain,vUv*5.-drift).g;
        vec3 tint=mix(vec3(.004,.011,.065),vec3(.018,.106,.32),smoothstep(.36,.94,haze));
        gl_FragColor=vec4(tint,1.-smoothstep(.29,.5,length(vUv-.5)));
        #include <colorspace_fragment>
      }`,
    }),
  )
  mist.rotation.x = -Math.PI / 2
  mist.position.copy(frame(start + flightLength).p).setY(-100)
  mist.renderOrder = -1
  scene.add(mist)
  const spectrum = canvasMap(768, 256, (ctx) => {
    const g = ctx.createRadialGradient(384, 526, 355, 384, 526, 413)
    for (const [stop, color] of [
      '#803aff00',
      '#8247ff',
      '#348aff',
      '#44e9bf',
      '#fff04d',
      '#ff9d33',
      '#ff4669',
      '#ff384a00',
    ].entries())
      g.addColorStop(stop / 7, color)
    ctx.fillStyle = g
    ctx.fillRect(0, 0, 768, 256)
    ctx.globalCompositeOperation = 'destination-in'
    const fade = ctx.createLinearGradient(0, 165, 0, 256)
    fade.addColorStop(0, 'white')
    fade.addColorStop(1, '#ffffff00')
    ctx.fillStyle = fade
    ctx.fillRect(0, 0, 768, 256)
  })
  const bow = new T.Mesh(
    new T.PlaneGeometry(60, 20),
    new T.MeshBasicMaterial({
      map: spectrum,
      transparent: true,
      depthWrite: false,
      blending: T.AdditiveBlending,
    }),
  )
  const crossing = frame(start + 58)
  bow.position.copy(crossing.at(0, -0.6))
  bow.quaternion.copy(crossing.q)
  scene.add(bow)
  return (distance: number) => {
    const d = distance - start
    bow.material.opacity = 0.47 * smoothstep(d, -8, 18) * (1 - smoothstep(d, 38, 56))
    bow.visible = bow.material.opacity > 0
  }
}

export function landscape(scene: T.Scene) {
  const b = new Batches()
  // Keep rock faces outside the playable corridor, including the bypass rails.
  for (let z = 90; z > -2060; z -= 43) {
    for (const sign of [-1, 1])
      for (let k = 0; k < 2; k++) {
        const r = range(13, 32),
          x = frameAtZ(z) + sign * (k === 0 ? range(42, 84) : range(100, 202))
        const p = new V(x, range(-37, k ? 86 : 29), z + range(-15, 15))
        if (spine.every((q) => Math.hypot(p.x - q.x, p.z - q.z) > r * 1.22 + 18))
          island(b, p, r, k === 0, random() < 0.48)
      }
  }
  for (const [x, y, z, r] of [
    [-53, 17, -61, 22],
    [58, 6, -51, 19],
    [-92, 36, -126, 31],
    [-22, 3, -157, 28],
    [136, 36, -175, 32],
  ])
    island(b, new V(x, y, z), r, true, true)
  for (let d = -8; d < finish + 25; d += 10) {
    if (d < 46) {
      bank(b, d, -1)
      if (d < 18) bank(b, d, 1)
      continue
    }
    if ((d > loopStart - 50 && d < loopStart + 276) || flights.some((s) => d > s && d < s + flightLength))
      continue
    if (d % 370 < 76 || d % 370 > 286) bank(b, d, -1)
    if (d % 280 < 98 && !branches.some((s) => d > s - 15 && d < s + 140)) bank(b, d, 1)
  }
  for (const start of branches)
    for (let i = -14; i <= 168; i += 26) pier(b, (offset) => frame(start + i + offset).at(0, -0.53))
  // Elevated viaducts across the valley.
  for (const [z, y] of [
    [-143, 22],
    [-575, 31],
    [-1008, 42],
    [-1585, 38],
  ]) {
    const point = (i: number) => new V(i, y + 5 * sin(i * 0.019), z + 26 * cos(i * 0.019))
    for (let i = -240; i < 250; i += 5) {
      const a = point(i),
        c = point(i + 5)
      b.beam(a, c, 2.4, '#efe3eb', box)
      b.beam(a.clone().add(new V(0, 1, 0)), c.clone().add(new V(0, 1, 0)), 1.2, '#ff864e', box)
      if (i % 30 === 0 && spine.every((q) => Math.hypot(q.x - a.x, q.z - a.z) > 20))
        pier(b, (offset) => point(i + offset))
    }
  }
  cliffs(b)
  const updateGorge = gorge(scene)
  b.build(scene)
  return (time: number, distance: number) => {
    flowTime.value = time
    updateGorge(distance)
  }
}
