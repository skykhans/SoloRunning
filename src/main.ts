import * as T from 'three'
import {
  V,
  arc,
  frame,
  finish,
  branches,
  walls,
  pads,
  rail,
  railLength,
  loopStart,
  sin,
  PI,
  lerp,
  clamp,
  smoothstep,
  flights,
  flightLength,
  airGates,
  flightLine,
  launchPad,
} from './course'
import { sky } from './art'
import { noise } from './nature'
import { landscape } from './landscape'
import { track, roadEye, roadRings, ringHeight } from './track'
import { pilot, petals, slipstream } from './pilot'

const el = (id: string) => document.getElementById(id)!
const scene = new T.Scene(),
  camera = new T.PerspectiveCamera(64, 1, 0.09, 680)
const renderer = new T.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' })
renderer.setClearColor(0x96dcff)
document.body.prepend(renderer.domElement)
function resize() {
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.6, Math.sqrt(2900000 / (innerWidth * innerHeight))))
  renderer.setSize(innerWidth, innerHeight)
  camera.aspect = innerWidth / innerHeight
  camera.updateProjectionMatrix()
}
resize()
window.addEventListener('resize', resize)
scene.fog = new T.FogExp2(0xbddfff, 0.00495)
const sun = new T.DirectionalLight(0xfff2dc, 2.09)
const sunlight = new V(-85, 93, -42)
renderer.shadowMap.enabled = true
renderer.shadowMap.type = T.PCFSoftShadowMap
renderer.shadowMap.autoUpdate = false
sun.castShadow = true
sun.shadow.mapSize.set(1536, 1536)
Object.assign(sun.shadow.camera, { left: -45, right: 45, top: 45, bottom: -45, near: 20, far: 245 })
sun.shadow.camera.updateProjectionMatrix()
sun.shadow.normalBias = 0.056
sun.shadow.bias = -0.00023
scene.add(sun.target)
// Only static objects cast onto the road, so a single map covers several metres of travel.
let shadowSection = -1
function updateShadows(d: number) {
  const section = Math.floor(d / 12)
  if (section === shadowSection) return
  shadowSection = section
  // Snap the light-space centre to whole shadow texels to avoid shimmering.
  const center = frame(section * 12 + 23).p
  const texel = 90 / sun.shadow.mapSize.x
  const horizontal = new V(0, 1, 0).cross(sunlight).normalize()
  const vertical = sunlight.clone().cross(horizontal).normalize()
  for (const axis of [horizontal, vertical]) {
    const offset = center.dot(axis)
    center.addScaledVector(axis, Math.round(offset / texel) * texel - offset)
  }
  sun.target.position.copy(center)
  sun.position.copy(sun.target.position).add(sunlight)
  renderer.shadowMap.needsUpdate = true
}
scene.add(new T.HemisphereLight(0xfffaff, 0xcfcafa, 1.74), sun)
const dome = sky(scene, noise)
// Capture the cloud banks once, before the terrain and moving objects are added.
const skyMap = new T.WebGLCubeRenderTarget(384, {
  depthBuffer: false,
  generateMipmaps: true,
  minFilter: T.LinearMipmapLinearFilter,
})
new T.CubeCamera(1, 680, skyMap).update(renderer, scene)
const updateLandscape = landscape(scene),
  player = pilot(scene),
  drift = petals(scene)
const barriers = track(scene, skyMap.texture)
scene.add(camera)
const streaks = slipstream(camera)
const scenery = scene.children.filter(
  (m): m is T.InstancedMesh => m instanceof T.InstancedMesh && m.frustumCulled,
)
for (const mesh of scenery) mesh.matrixAutoUpdate = false

const coinGeo = new T.TorusGeometry(0.53, 0.136, 6, 6)
const coins = new T.InstancedMesh(
  coinGeo,
  new T.MeshPhongMaterial({ color: 0xffbc0a, emissive: 0x9e4900, specular: 0xfff8bb, shininess: 18 }),
  640,
)
const trim = new T.InstancedMesh(
  new T.TorusGeometry(0.54, 0.035, 5, 6),
  new T.MeshBasicMaterial({ color: 0xfff3a3 }),
  640,
)
coins.frustumCulled = trim.frustumCulled = false
scene.add(coins, trim)
const jewels: { d: number; x: number; y: number; p: T.Vector3; q: T.Quaternion; taken: boolean }[] = []
function jewel(d: number, x: number, y: number) {
  const f = frame(d)
  jewels.push({ d, x, y, p: f.at(x, y), q: f.q, taken: false })
}
for (let d = 8; d < finish; d += 6) {
  const block = walls.find(([s]) => Math.abs(s - d) < 32)
  let x = block ? (block[1] >= 0 ? -3.86 : 3.86) : flightLine(d)
  if (branches.some((s) => d > s - 45 && d < s)) x = 3.55
  jewel(d, x, ringHeight + arc(d))
}
for (const s of branches)
  for (let d = s; d <= s + railLength; d += 4) {
    const o = rail(d - s)
    jewel(d, o.x, o.y + 1.14)
  }
const token = new T.Object3D()
function renderCoins() {
  let i = 0
  let glints = 0
  for (const a of jewels) {
    if (a.taken || a.d < run.d - 5 || a.d > run.d + 185) continue
    if (a.y === ringHeight && glints < roadRings.length) roadRings[glints++].set(a.x, a.d)
    token.position.copy(a.p)
    token.quaternion.copy(a.q)
    token.rotateY(0.64 * sin(time * 3 + a.d * 0.088))
    token.updateMatrix()
    coins.setMatrixAt(i, token.matrix)
    token.translateZ(0.131)
    token.updateMatrix()
    trim.setMatrixAt(i++, token.matrix)
  }
  while (glints < roadRings.length) roadRings[glints++].set(0, -40)
  coins.count = trim.count = i
  coins.instanceMatrix.needsUpdate = trim.instanceMatrix.needsUpdate = true
}
let audio: AudioContext | undefined,
  muted = false
function sound(freq: number, duration = 0.12, end = freq * 1.5) {
  if (muted || !audio) return
  const osc = audio.createOscillator(),
    g = audio.createGain(),
    now = audio.currentTime
  osc.frequency.setValueAtTime(freq, now)
  osc.frequency.exponentialRampToValueAtTime(end, now + duration)
  g.gain.setValueAtTime(0.063, now)
  g.gain.exponentialRampToValueAtTime(0.0001, now + duration)
  osc.connect(g).connect(audio.destination)
  osc.start()
  osc.stop(now + duration)
}
const blank = () => ({
  d: 0,
  x: 0,
  height: 0,
  jump: 0,
  velocity: 0,
  speed: 0,
  steer: 0,
  followX: 0,
  landing: 0,
  clock: 0,
  charge: 1,
  boost: 0,
  hit: 0,
  count: 0,
  streak: 0,
  rail: -1,
  entryOffset: 0,
  launch: false,
  flash: '',
  until: 0,
})
let run = blank(),
  time = 0,
  mode: 'ready' | 'running' | 'paused' | 'done' = 'ready'
const keys = new Set<string>()
const format = (t: number) => `${Math.floor(t / 60)}:${(t % 60).toFixed(3).padStart(6, '0')}`
const bestKey = 'solo-running-valley-best'
function state(next: typeof mode) {
  mode = next
  document.body.dataset.mode = mode
  keys.clear()
  if (mode === 'done' || mode === 'paused') {
    const best = Number(localStorage.getItem(bestKey)),
      record = mode === 'done' && (!best || run.clock < best)
    if (record) localStorage.setItem(bestKey, String(run.clock))
    el('heading').textContent = mode === 'paused' ? '比赛暂停' : record ? '新的纪录！' : '冲线成功！'
    el('result').textContent =
      `${format(run.clock)}　·　金环 ${run.count}　·　${Math.floor(run.d * 2)} m` +
      (mode === 'paused'
        ? '\nA / D 转向　空格跳跃　Shift 加速'
        : `\n个人最佳　${format(record ? run.clock : best)}`)
  }
}
function start() {
  audio ??= new AudioContext()
  audio.resume()
  if (mode !== 'paused') {
    run = blank()
    player.reset()
    camera.fov = camera.aspect < 1 ? 76 : 63
    barriers.reset()
    for (const a of jewels) a.taken = false
  }
  state('running')
  sound(330, 0.36, 1280)
}
function pause() {
  if (mode === 'running') state('paused')
  else if (mode === 'paused') start()
}
function notice(text: string, life: number) {
  run.flash = text
  run.until = run.clock + life
}
function canLaunch() {
  return run.rail >= 0 && run.d - run.rail >= railLength - 40
}
function press(key: string) {
  if (key === 'Escape' || key === 'KeyP') {
    pause()
    return
  }
  if (key === 'KeyR') {
    restart()
    return
  }
  if ((key === 'Space' || key === 'Enter') && mode !== 'running') {
    start()
    return
  }
  keys.add(key)
  if (key !== 'Space') return
  if (canLaunch() && !run.launch) {
    run.launch = true
    sound(440, 0.2, 1100)
  } else if (run.jump === 0 && run.rail < 0 && !arc(run.d)) {
    run.velocity = 13
    sound(310, 0.24, 720)
  }
}
el('start').onclick = el('continue').onclick = start
function restart() {
  state('ready')
  start()
}
el('restart').onclick = restart
el('pause').onclick = () => {
  if (mode === 'ready') {
    state('paused')
  } else pause()
}
el('sound').onclick = () => {
  muted = !muted
  el('sound').classList.toggle('muted', muted)
  el('sound').ariaLabel = muted ? '开启音效' : '关闭音效'
  sound(700)
}
window.addEventListener('keydown', (e) => {
  if (e.code === 'Space' || e.code.startsWith('Arrow')) e.preventDefault()
  if (!e.repeat && !(e.code === 'Enter' && e.target instanceof HTMLButtonElement)) press(e.code)
})
window.addEventListener('keyup', (e) => keys.delete(e.code))
window.addEventListener('blur', () => {
  if (mode === 'running') state('paused')
})
for (const button of document.querySelectorAll<HTMLElement>('[data-key]')) {
  button.onpointerdown = (e) => {
    button.setPointerCapture(e.pointerId)
    press(button.dataset.key!)
  }
  button.onlostpointercapture = () => keys.delete(button.dataset.key!)
}
function update(dt: number) {
  const r = run,
    prev = r.d
  r.clock += dt
  r.hit = Math.max(0, r.hit - dt)
  r.boost = Math.max(0, r.boost - dt)
  const holding = keys.has('ShiftLeft') || keys.has('ShiftRight')
  const turbo = holding && r.charge > 0 && r.hit === 0 && !r.boost && r.rail < 0 && !arc(r.d)
  r.charge = clamp(r.charge + (turbo ? -0.32 : holding ? 0 : 0.033) * dt, 0, 1)
  const fast = turbo || r.boost > 0 || r.rail >= 0 || arc(r.d) > 0
  r.speed = lerp(r.speed, r.hit > 0 ? 17 : fast ? 49 : 39, 1 - Math.exp(-3 * dt))
  r.d = Math.min(finish, r.d + r.speed * dt)
  const crossed = (s: number) => prev < s && r.d >= s
  const left = keys.has('KeyA') || keys.has('ArrowLeft'),
    right = keys.has('KeyD') || keys.has('ArrowRight')
  r.steer = lerp(r.steer, r.rail >= 0 ? 0 : +right - +left, 1 - Math.exp(-16 * dt))
  if (r.rail < 0) r.x = clamp(r.x + r.steer * 12 * dt, -4.6, 4.6)
  const jumping = r.jump > 0
  r.velocity -= 31 * dt
  r.jump = Math.max(0, r.jump + dt * r.velocity)
  if (!r.jump) r.velocity = 0
  if (jumping && !r.jump) r.launch = false
  r.landing = Math.max(0, r.landing - dt)
  if ((jumping && !r.jump && !arc(r.d)) || flights.some((s) => crossed(s + flightLength))) r.landing = 0.32
  r.height = r.jump + arc(r.d)
  for (const s of branches) {
    if (crossed(s) && r.x > 2.45) {
      r.rail = s
      r.entryOffset = r.x - rail(0).x
      if (!r.jump) {
        notice('滑轨加速！', 1)
        sound(500, 0.36, 1550)
      }
    }
  }
  if (r.rail >= 0) {
    const distance = r.d - r.rail
    if (distance >= railLength) {
      r.rail = -1
      if (r.launch) {
        r.velocity = 13
        r.jump = r.height = 0.1
        r.boost = 1.45
        player.burst(time, false)
        notice('翻滚加速！', 0.7)
        sound(210, 0.48, 1320)
      }
    } else {
      const o = rail(distance)
      r.x = o.x + r.entryOffset * (1 - smoothstep(distance, 0, 10))
      const surface = o.y + 0.05
      if (r.jump && r.velocity < 0 && r.jump <= surface) {
        r.jump = r.velocity = 0
        r.landing = 0.22
        r.count += 5
        player.burst(time, false)
        notice('跳上滑轨  +5  ·  加速', 1)
        sound(640, 0.36, 1860)
      }
      r.height = Math.max(surface, r.jump)
    }
  }
  r.followX = lerp(r.followX, r.x, 1 - Math.exp(-10 * dt))
  for (const gate of airGates) {
    if (crossed(gate.d) && Math.abs(r.x - gate.x) < 1.55) {
      r.count += 3
      r.boost = 1.8
      player.burst(time, false)
      notice('精准穿环  +3  ·  加速', 0.62)
      sound(620, 0.35, 1860)
    }
  }
  for (const s of pads)
    if (crossed(s) && Math.abs(r.x) < 2.5 && r.height < 0.42) {
      r.boost = 1.38
      notice('OVERDRIVE!', 0.72)
      sound(125, 0.5, 850)
    }
  for (const [d, x] of walls) {
    if (!crossed(d) || Math.abs(x - r.x) >= 3.53) continue
    if (r.height >= 1.26) {
      if (r.jump > 0) notice('漂亮跳跃！', 0.75)
      continue
    }
    r.speed = 14
    r.hit = 0.63
    player.burst(time, true)
    barriers.hit(d, r.clock, r.x - x)
    r.streak = 0
    r.boost = 0
    notice('碰撞减速', 0.65)
    sound(160, 0.34, 31)
  }
  for (const a of jewels) {
    if (
      a.taken ||
      Math.abs(a.d - r.d) > 1.16 ||
      Math.abs(a.x - r.x) > 1.24 ||
      (r.rail < 0 && Math.abs(a.y - r.height - 1) > 1.45)
    )
      continue
    a.taken = true
    player.burst(time, false)
    r.count++
    r.streak++
    r.charge = Math.min(1, r.charge + 0.032)
    sound(740 + 40 * (r.streak % 7))
  }
  if (r.d === finish) {
    sound(440, 0.73, 2200)
    state('done')
  }
}
const forward = new V(0, 0, -1)
let lastCount = 0
function render(dt: number) {
  const r = run,
    f = frame(r.d),
    running = r.speed / 49
  player.root.position.copy(f.at(r.x, r.height))
  player.root.quaternion.copy(f.q)
  player.shadow.position.copy(f.at(r.x, 0.032))
  player.shadow.quaternion.copy(f.q)
  player.shadow.rotateX(-PI / 2)
  player.shadow.visible = !arc(r.d) && r.rail < 0
  const pitch = Math.atan((arc(r.d + 6) - arc(r.d - 6)) / 12) + r.velocity * 0.012
  const slope = r.rail >= 0 ? rail(r.d - r.rail).slope : 0
  const roll = r.launch && r.rail < 0 ? 2 * PI * smoothstep(-r.velocity, -11, 11) : 0

  // Rotate around the rider in the banked road frame, looking past the crest before the descent.
  const dir = forward.clone().applyQuaternion(f.q)
  const turn = frame(r.d + 16)
    .p.sub(f.p)
    .dot(f.x)
  const portrait = camera.aspect < 1
  const turbo = smoothstep(r.speed, 39, 49)
  const descent = r.d - flights[0]
  const dive = smoothstep(descent, -25, 10) * (1 - smoothstep(descent, 64, flightLength))
  const ascent = r.d - flights[1]
  const air = Math.max(dive, smoothstep(ascent, -12, 26) * (1 - smoothstep(ascent, 68, flightLength)))
  const tilt = Math.atan((arc(r.d + 19) - arc(r.d - 7)) / 26) - air * 0.1 + slope * 0.32
  const back = (portrait ? 9.1 : 6.85) + turbo * 0.48 + air * 0.54
  const bounce = r.landing * sin((2 * PI * r.landing) / 0.32)
  const elevation = 2.38 + air * 0.55 - r.jump * 0.26 + bounce
  const pivot = f.at(portrait ? lerp(r.followX, r.x, 0.4) : r.followX * 0.93, r.height + 1.04)
  const view = dir.clone().applyAxisAngle(f.x, tilt)
  const vertical = f.y.clone().applyAxisAngle(f.x, tilt)
  camera.position.copy(pivot).addScaledVector(view, -back).addScaledVector(vertical, elevation)
  camera.up.copy(vertical).applyAxisAngle(view, r.steer * 0.06)
  camera.lookAt(
    pivot
      .addScaledVector(view, 10)
      .addScaledVector(vertical, -0.58 + air * 0.62)
      .addScaledVector(f.x, turn * 0.64 + (r.x - r.followX) * 0.65 + slope * 5),
  )
  const fov = (portrait ? 76 : 63) + running * 7 + clamp(r.speed - 39, 0, 10) * 0.92
  camera.fov = mode === 'ready' ? fov : lerp(camera.fov, fov, 1 - Math.exp(-dt * 6))
  camera.updateProjectionMatrix()
  player.animate(time, camera.position, {
    speed: running,
    steer: r.steer,
    air: r.height,
    hit: r.hit,
    pitch,
    slope,
    grinding: r.rail >= 0 && !r.jump,
    roll,
  })
  const eye = camera.position.clone().sub(f.p)
  roadEye.set(eye.dot(f.x), eye.dot(f.y), r.d + eye.dot(dir))
  dome.position.copy(camera.position)
  updateLandscape(time, r.d)
  drift(f.p, time)
  renderCoins()
  streaks(time, r.speed)
  for (const m of scenery) {
    const s = m.boundingSphere!
    m.visible = s.center.distanceTo(camera.position) < s.radius + 350
  }
  if (r.count !== lastCount) {
    el('count').animate(
      [
        { scale: 1.18, color: '#ffed54' },
        { scale: 1, color: 'white' },
      ],
      150,
    )
    lastCount = r.count
  }
  el('clock').textContent = format(r.clock)
  el('km').textContent = String(Math.round(r.speed * 7.2))
  el('count').textContent = String(r.count)
  el('combo').textContent = r.streak > 2 ? `×${r.streak}` : ''
  el('fuel').style.width = `${100 * r.charge}%`
  el('progress').style.width = `${(100 * r.d) / finish}%`
  el('zone').textContent =
    r.d < flights[0] - 20
      ? '云 樱 峡 谷'
      : descent < 205
        ? '虹 瀑 俯 冲'
        : r.d < loopStart + 257
          ? '日 耀 回 环'
          : ascent < -50
            ? '飞 瀑 天 路'
            : ascent < 140
              ? '穿 日 飞 跃'
              : '逐 风 云 海'
  let hint = ''
  const wall = walls.find(([d, x]) => d > r.d && d - r.d < 49 && Math.abs(r.x - x) < 3.53)
  const approaching = wall && r.rail < 0 && !r.jump
  const jumpNow = approaching && wall[0] - r.d <= r.speed * 0.55
  if (approaching) hint = jumpNow ? '现在跳跃！' : '前方路障 · 准备跳跃'
  if (canLaunch()) hint = r.launch ? '已蓄力 · 即将起跳' : '按跳跃 · 翻滚加速'
  const entry = branches.find((s) => s > r.d && s - r.d < 47)
  if (entry && !approaching && !r.jump) {
    if (r.x <= 2.45) hint = '靠右进入滑轨  »'
    else if (entry - r.d < r.speed * 0.7) hint = '跳上滑轨  +5'
  }
  if (descent > -35 && descent < 1) hint = '对准大环中心 · 穿环加速'
  if (ascent > -48 && r.d < launchPad) hint = '驶上粉色跳台 · 穿越太阳门'
  const message = el('notice')
  message.className = hint ? (jumpNow ? 'hint jump' : 'hint') : ''
  message.textContent = hint || (r.clock < r.until ? r.flash : '')
  barriers.update(r.clock, r.d)
  updateShadows(r.d)
  renderer.render(scene, camera)
}
let last = performance.now()
function tick(now: number) {
  const dt = clamp((now - last) * 0.001, 0, 0.1)
  last = now
  if (mode === 'ready' || mode === 'running') {
    time += dt
    for (let t = dt; t > 0 && mode === 'running'; t -= 1 / 120) update(Math.min(t, 1 / 120))
    render(dt)
  }
  requestAnimationFrame(tick)
}
requestAnimationFrame(tick)
