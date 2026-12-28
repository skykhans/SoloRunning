import * as T from 'three'
import { V, PI, cos, sin, range, smoothstep } from './course'
import { canvasMap, halo } from './art'

const red = new T.MeshPhongMaterial({ color: 0xf51d28, specular: 0xff9988, shininess: 42 })
const white = new T.MeshPhongMaterial({ color: 0xfff5e5, specular: 0xffffff })
const dark = new T.MeshPhongMaterial({ color: 0x162540, specular: 0xabcfff, shininess: 62 })
const trim = new T.MeshPhongMaterial({ color: 0xffa51e })
const plasma = new T.MeshBasicMaterial({ color: 0x66ffff })
const core = new T.MeshBasicMaterial({ color: 0xffffff })
const nozzle = new T.CylinderGeometry(1, 1.1, 1, 32).rotateX(PI / 2)
const orb = new T.SphereGeometry(1, 32, 18)
const band = new T.TorusGeometry(1, 0.105, 8, 40)

// Store both nozzle positions in world space so steering bends the wake, even in the loop.
function jetTrails(scene: T.Scene, outlets: T.Mesh[]) {
  const history = Array.from({ length: 32 }, () => ({
    time: 0,
    age: 0,
    jets: outlets.map(() => ({ center: new V(), back: new V(), point: new V() })),
  }))
  const geo = new T.BufferGeometry()
  const pos = new T.BufferAttribute(new Float32Array(history.length * 12), 3).setUsage(T.DynamicDrawUsage)
  const uv = new T.BufferAttribute(new Float32Array(history.length * 8), 2).setUsage(T.DynamicDrawUsage)
  const indices = []
  for (let i = 4; i < pos.count; i += 2) indices.push(i - 4, i - 3, i, i, i - 3, i + 1)
  geo.setAttribute('position', pos)
  geo.setAttribute('uv', uv)
  geo.setIndex(indices)
  const mat = new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: T.DoubleSide,
    vertexShader: `
      varying vec2 trail;
      void main(){
        trail=uv;
        gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);
      }`,
    fragmentShader: `
      varying vec2 trail;
      void main(){
        float x=abs(trail.x);
        float core=1.-smoothstep(.08,.32,x);
        float glow=1.-smoothstep(.22,1.,x);
        vec3 c=mix(vec3(.0,.46,1.),vec3(.1,1.,1.),glow);
        c=mix(c,vec3(1.),core);
        gl_FragColor=vec4(c,(.48*glow*glow+.52*core)*(1.-smoothstep(.18,1.,trail.y)));
      }`,
  })
  mat.forceSinglePass = true
  const trails = new T.Mesh(geo, mat)
  trails.frustumCulled = false
  scene.add(trails)
  const p = new V(),
    side = new V(),
    tangent = new V()
  let head = 0,
    count = 0
  const sampleAt = (i: number) => history[(head - i + history.length) % history.length]
  function update(t: number, speed: number, eye: T.Vector3) {
    head = (head + 1) % history.length
    count = Math.min(count + 1, history.length)
    const sample = history[head]
    sample.time = t
    outlets.forEach((outlet, i) => {
      const jet = sample.jets[i]
      jet.center.setFromMatrixPosition(outlet.matrixWorld)
      jet.back.setFromMatrixColumn(outlet.matrixWorld, 2).normalize()
    })
    const lifetime = 0.08 + speed * 0.05
    const plume = 0.88 + 0.1 * sin(t * 40)
    for (let i = 0; i < count; i++) {
      const h = sampleAt(i)
      h.age = Math.min(1, (t - h.time) / lifetime)
      for (const jet of h.jets) jet.point.copy(jet.center).addScaledVector(jet.back, h.age * plume)
      if (h.age === 1) count = i + 1
    }
    // Face the camera along each ribbon's own tangent, including during a barrel roll.
    let n = 0
    for (let i = 0; i < count; i++) {
      const { jets, age } = sampleAt(i)
      const older = sampleAt(Math.min(i + 1, count - 1))
      const newer = sampleAt(Math.max(i - 1, 0))
      const width = (0.29 + speed * 0.15) * (1 - age * 0.86)
      for (let j = 0; j < jets.length; j++) {
        const center = jets[j].point
        tangent.subVectors(older.jets[j].point, newer.jets[j].point)
        side.subVectors(eye, center).cross(tangent).normalize()
        p.copy(center).addScaledVector(side, -width)
        pos.setXYZ(n, p.x, p.y, p.z)
        uv.setXY(n++, -1, age)
        p.addScaledVector(side, 2 * width)
        pos.setXYZ(n, p.x, p.y, p.z)
        uv.setXY(n++, 1, age)
      }
    }
    geo.setDrawRange(0, (n / 4 - 1) * 12)
    pos.needsUpdate = uv.needsUpdate = true
  }
  return {
    update,
    reset() {
      count = 0
    },
  }
}

export function pilot(scene: T.Scene) {
  const root = new T.Group(),
    pivot = new T.Group(),
    craft = new T.Group()
  root.add(pivot)
  pivot.position.y = 0.93
  pivot.add(craft)
  scene.add(root)
  craft.scale.setScalar(0.89)
  function part(geo: T.BufferGeometry, mat: T.Material, p: number[], scale: number[], parent = craft) {
    const m = new T.Mesh(geo, mat)
    m.position.fromArray(p)
    m.scale.fromArray(scale)
    parent.add(m)
    return m
  }
  part(orb, dark, [0, 0.74, -0.04], [0.52, 0.46, 0.63])
  part(orb, white, [0, 1.03, -0.05], [0.68, 0.65, 0.69])
  part(orb, red, [0, 1.19, -0.05], [0.704, 0.637, 0.71])
  part(orb, dark, [0, 1.14, -0.31], [0.7, 0.32, 0.55])
  part(nozzle, red, [0, 1.05, 0.48], [0.41, 0.41, 0.24])
  part(nozzle, white, [0, 1.05, 0.61], [0.371, 0.371, 0.105])
  part(nozzle, dark, [0, 1.05, 0.68], [0.322, 0.322, 0.09])
  part(band, plasma, [0, 1.05, 0.73], [0.252, 0.252, 0.25])
  part(orb, plasma, [0, 1.05, 0.742], [0.138, 0.138, 0.057])
  part(orb, core, [0, 1.05, 0.79], [0.092, 0.092, 0.04])
  halo(craft, new V(0, 1.05, 0.83), 1.06, '#00caff')
  const pods: T.Group[] = [],
    wings: T.Group[] = [],
    outlets: T.Mesh[] = []
  const piping = new T.TorusGeometry(0.545, 0.014, 6, 40, PI)
  const graphite = new T.MeshPhongMaterial({ color: 0x384969, specular: 0xc7d3e9, shininess: 28 })
  const fin = new T.Shape()
  fin.moveTo(0, -0.09)
  fin.lineTo(1.06, -0.24)
  fin.lineTo(0.86, -0.08)
  fin.lineTo(0, 0.09)
  const wing = new T.ExtrudeGeometry(fin, {
    depth: 0.28,
    bevelThickness: 0.05,
    bevelSize: 0.035,
    bevelSegments: 3,
  })
  for (const k of [-1, 1]) {
    const vane = new T.Group(),
      pod = new T.Group()
    wings.push(vane)
    pods.push(pod)
    craft.add(vane, pod)
    vane.position.set(k * 0.57, 1.02, -0.18)
    part(wing, red, [0, 0, -0.14], [k, 1, 1], vane)
    part(orb, white, [k * 0.64, -0.108, 0.04], [0.272, 0.115, 0.193], vane).rotation.z = -k * 0.17
    part(orb, plasma, [k * 0.94, -0.18, 0.14], [0.091, 0.039, 0.08], vane)
    part(piping, white, [k * 0.456, 1.19, -0.05], [1, 0.9, 1]).rotation.y = PI / 2
    part(orb, trim, [k * 0.63, 1.08, -0.09], [0.108, 0.218, 0.235])
    part(orb, dark, [k * 0.67, 1.08, -0.09], [0.108, 0.155, 0.171])
    pod.position.set(k * 0.47, 0.67, 0)
    part(orb, graphite, [k * 0.22, -0.17, 0], [0.36, 0.125, 0.144], pod).rotation.z = -k * 0.65
    part(orb, dark, [k * 0.47, -0.31, 0.04], [0.266, 0.32, 0.63], pod)
    part(orb, graphite, [k * 0.47, -0.18, 0.01], [0.258, 0.245, 0.59], pod)
    part(orb, trim, [k * 0.47, 0.052, 0.07], [0.046, 0.023, 0.27], pod)
    for (let i = 0; i < 3; i++)
      part(nozzle, i === 1 ? graphite : dark, [k * 0.47, -0.329, 0.414 + i * 0.125], [0.24, 0.24, 0.118], pod)
    part(band, trim, [k * 0.47, -0.329, 0.72], [0.2, 0.2, 0.2], pod)
    part(nozzle, plasma, [k * 0.47, -0.329, 0.73], [0.176, 0.176, 0.08], pod)
    outlets.push(part(nozzle, core, [k * 0.47, -0.329, 0.78], [0.11, 0.11, 0.035], pod))
    halo(pod, new V(k * 0.47, -0.329, 0.86), 1.22, '#28f3ff')
  }
  const exhaust = jetTrails(scene, outlets)
  const scarf = new T.PlaneGeometry(1, 1, 32, 6)
  const silk = canvasMap(384, 96, (c) => {
    const gradient = c.createLinearGradient(0, 0, 0, 96)
    gradient.addColorStop(0, '#97ffff')
    gradient.addColorStop(0.18, '#18e8ec')
    gradient.addColorStop(0.75, '#00a7cd')
    gradient.addColorStop(1, '#0b69ad')
    c.fillStyle = gradient
    c.fillRect(0, 0, 384, 96)
    c.fillStyle = '#d8ffff'
    c.fillRect(0, 7, 384, 4)
    c.fillRect(0, 83, 384, 3)
    for (const x of [209, 242]) {
      c.beginPath()
      c.moveTo(x, 19)
      c.lineTo(x + 38, 48)
      c.lineTo(x, 77)
      c.lineTo(x + 17, 48)
      c.fill()
    }
  })
  const cloth = part(
    scarf,
    new T.MeshPhongMaterial({ map: silk, side: T.DoubleSide, emissive: '#005070', specular: 0x558888 }),
    [0.05, 1.5, 0.54],
    [1, 1, 1],
  )
  cloth.frustumCulled = false
  part(orb, plasma, [0.04, 1.5, 0.557], [0.123, 0.088, 0.082])
  const shadow = new T.Mesh(
    new T.PlaneGeometry(3.6, 3.5),
    new T.MeshBasicMaterial({
      transparent: true,
      map: canvasMap(256, 256, (c) => {
        function spot(x: number, y: number, w: number, h: number, color: string) {
          c.save()
          c.translate(x, y)
          c.scale(w, h)
          const g = c.createRadialGradient(0, 0, 0, 0, 0, 1)
          g.addColorStop(0, color)
          g.addColorStop(1, color.slice(0, 7) + '00')
          c.fillStyle = g
          c.fillRect(-1, -1, 2, 2)
          c.restore()
        }
        spot(128, 126, 126, 94, '#141732a8')
        for (const x of [69, 187]) {
          spot(x, 119, 44, 73, '#0a1630f0')
          spot(x, 53, 28, 53, '#23faffcf')
        }
        spot(128, 63, 19, 58, '#6effff99')
      }),
      depthWrite: false,
    }),
  )
  shadow.rotation.x = -PI / 2
  scene.add(shadow)
  const grind = new T.InstancedMesh(new T.OctahedronGeometry(), new T.MeshBasicMaterial(), 30)
  grind.frustumCulled = false
  root.add(grind)
  const contact = halo(root, new V(0, 0.32, 0.41), 1.05, '#ffb428')
  // A small pool of sparks trails the rider, even while the track is inverted.
  const sparks = new T.InstancedMesh(new T.OctahedronGeometry(), new T.MeshBasicMaterial(), 48)
  sparks.frustumCulled = false
  root.add(sparks)
  const flare = new T.Object3D()
  const bursts = Array.from({ length: 4 }, () => ({ start: -1, hit: false }))
  let cursor = 0
  function burst(now: number, hit: boolean) {
    const group = bursts[cursor]
    group.start = now
    group.hit = hit
    cursor = (cursor + 1) % bursts.length
  }
  const gold = new T.Color('#ffb513'),
    lemon = new T.Color('#fff98c'),
    orange = new T.Color('#ff541d')
  for (let i = 0; i < grind.count; i++) grind.setColorAt(i, i % 3 ? lemon : orange)
  function animate(
    t: number,
    eye: T.Vector3,
    motion: {
      speed: number
      steer: number
      air: number
      hit: number
      pitch: number
      slope: number
      grinding: boolean
      roll: number
    },
  ) {
    const { speed, steer, air, hit, pitch, slope, grinding, roll } = motion
    let count = 0
    for (const group of bursts) {
      const age = (t - group.start) / (group.hit ? 0.42 : 0.26)
      if (age >= 1) continue
      for (let i = 0; i < 12; i++) {
        const angle = i * 2.4 + group.start * 3
        const r = (0.58 + age * ((i % 3) * 0.52 + 1.1)) * (group.hit ? 1.4 : 1)
        flare.position.set(
          cos(angle) * r,
          0.96 + sin(angle) * r * 0.73 + age * (1.25 - age),
          0.24 + age * (1.9 + (i % 4) * 0.47),
        )
        flare.rotation.set(-sin(angle) * 0.79, cos(angle) * 0.77, angle)
        const size = (1 - age) * 0.055
        flare.scale.set(size, size * 0.85, size * (group.hit ? 7 : 4))
        flare.updateMatrix()
        sparks.setMatrixAt(count, flare.matrix)
        sparks.setColorAt(count++, group.hit ? orange : i % 2 ? lemon : gold)
      }
    }
    sparks.count = count
    if (count) {
      sparks.instanceMatrix.needsUpdate = true
      sparks.instanceColor!.needsUpdate = true
    }
    grind.visible = contact.visible = grinding
    if (grinding) {
      contact.material.opacity = 0.74 + 0.23 * sin(t * 56)
      for (let i = 0; i < grind.count; i++) {
        const age = (t * (8 + (i % 4)) + i * 0.618) % 1
        const dx = (i % 2 ? 1 : -1) * (0.42 + (i % 7) * 0.25)
        const z = 0.36 + age * 4.35
        flare.position.set(
          dx * age - z * slope,
          0.14 + age * (0.66 + (i % 5) * 0.28 - age * 1.26) - z * slope * 0.5,
          z,
        )
        flare.rotation.set((age * 2.52 - 0.66 - (i % 5) * 0.28) / 4.35 + slope * 0.5, dx / 4.35 - slope, 0)
        const size = 0.029 * (1 - age)
        flare.scale.set(size, size, size * (5 + (i % 4)))
        flare.updateMatrix()
        grind.setMatrixAt(i, flare.matrix)
      }
      grind.instanceMatrix.needsUpdate = true
    }
    const lift = grinding ? 0.4 : smoothstep(air, 0, 2.4)
    const bank = steer * 0.22 + slope * 0.8
    pivot.rotation.z = -roll
    craft.position.y = 0.084 - pivot.position.y + Math.abs(bank) * 0.66 + (grinding ? 0 : 0.035 * sin(t * 4))
    craft.rotation.z = -bank + hit * hit * 0.74 * sin(hit * 34)
    craft.rotation.y = -steer * 0.21 - Math.atan(slope)
    craft.rotation.x = pitch + Math.atan(slope * 0.5) + speed * 0.056 - hit * hit * 0.85
    for (let j = 0; j < 2; j++) {
      const side = j ? 1 : -1
      pods[j].rotation.z = bank * 0.51 - side * lift * 0.23
      pods[j].rotation.x = -pitch * 0.38 - 0.05 + lift * 0.11
      wings[j].rotation.z = side * (0.08 + lift * 0.23 + 0.035 * sin(t * 6)) - bank * 0.4
      wings[j].rotation.y = -side * (0.13 + 0.43 * speed * (1 - lift))
    }
    const pos = scarf.attributes.position
    for (let i = 0; i < pos.count; i++) {
      const v = 1 - scarf.attributes.uv.getY(i),
        s = scarf.attributes.uv.getX(i),
        u = s - Math.max(0, s - 0.84) * (1 - Math.abs(2 * v - 1)),
        wave = 10 * u - t * 8,
        edge = (0.5 - v) * (0.12 + 0.42 * smoothstep(u, 0, 0.65)),
        twist = 0.83 * sin(wave + u * 2.1)
      pos.setXYZ(
        i,
        u * (1.76 + speed * 0.28 - bank * 2.4) + 0.12 * u * sin(wave),
        0.56 * smoothstep(u, 0, 0.52) + u * (0.15 + 0.19 * sin(wave) + bank) + edge * cos(twist),
        u * (0.6 + speed * 1.01) + 0.18 * cos(wave) * u + edge * sin(twist),
      )
    }
    pos.needsUpdate = true
    scarf.computeVertexNormals()
    craft.updateWorldMatrix(true, true)
    exhaust.update(t, speed, eye)
    shadow.material.opacity = 0.96 / (1 + air * 0.5)
  }
  function reset() {
    exhaust.reset()
    for (const group of bursts) group.start = -1
  }
  return { root, shadow, animate, burst, reset }
}
export function petals(scene: T.Scene) {
  const geo = new T.InstancedMesh(new T.OctahedronGeometry(), new T.MeshBasicMaterial(), 170)
  const temp = new T.Object3D()
  const seeds = Array.from({ length: geo.count }, (_, i) => {
    geo.setColorAt(i, new T.Color(i % 2 ? '#ffa8d6' : '#ff629d'))
    return new V(range(-17, 17), range(0, 14), range(-37, 7))
  })
  geo.frustumCulled = false
  scene.add(geo)
  return (p: T.Vector3, t: number) => {
    seeds.forEach((s, i) => {
      temp.position.set(
        p.x + s.x + sin(t + i) * 2,
        ((s.y - t * 1.7 + 14000) % 14) - 3 + p.y,
        p.z - 37 + ((s.z - p.z + 44000) % 44),
      )
      temp.scale.set(0.036, 0.086, 0.015)
      temp.rotation.set(t + i, t * 3 + i * 2, i + sin(t))
      temp.updateMatrix()
      geo.setMatrixAt(i, temp.matrix)
    })
    geo.instanceMatrix.needsUpdate = true
  }
}

// Short streaks stay outside the aiming area and expand outwards with boost.
export function slipstream(camera: T.Camera) {
  const lines = new T.InstancedMesh(
    new T.ConeGeometry(1, 1, 3).rotateX(-PI / 2),
    new T.MeshBasicMaterial({ color: 0xe4ffff, transparent: true, depthWrite: false }),
    72,
  )
  const temp = new T.Object3D()
  lines.frustumCulled = false
  camera.add(lines)
  return (t: number, speed: number) => {
    lines.visible = speed > 40
    if (!lines.visible) return
    lines.material.opacity = (speed - 40) * 0.042
    for (let i = 0; i < lines.count; i++) {
      const a = i * 2.4,
        z = 3 + ((i * 3.61 - t * 27 + 50000) % 8)
      temp.position.set(7.5 * cos(a), 4.9 * sin(a), -z)
      temp.scale.set(0.008, 0.008, 1 + (i % 4) * 0.45)
      temp.updateMatrix()
      lines.setMatrixAt(i, temp.matrix)
    }
    lines.instanceMatrix.needsUpdate = true
  }
}
