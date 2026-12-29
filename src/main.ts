import * as T from 'three'
import {
  V,
  arc,
  frame,
  finish,
  checkpoints,
  branches,
  walls,
  pads,
  rail,
  railLength,
  loopStart,
  sin,
  cos,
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
import { pilot, ghostCraft, petals, slipstream } from './pilot'
import { riderProjection } from './projection'
import { raceEffects } from './effects'
import { createAudio } from './audio'

const el = (id: string) => document.getElementById(id)!
const scene = new T.Scene(),
  camera = new T.PerspectiveCamera(64, 1, 0.09, 680)
const renderer = new T.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' })
const effects = raceEffects(renderer, scene)
renderer.setClearColor(0, 0)
document.body.prepend(renderer.domElement)
function resize() {
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.6, Math.sqrt(2900000 / (innerWidth * innerHeight))))
  renderer.setSize(innerWidth, innerHeight)
  effects.resize()
  camera.aspect = innerWidth / innerHeight
  camera.updateProjectionMatrix()
}
resize()
window.addEventListener('resize', () => {
  resize()
  if (mode === 'paused' || mode === 'done') effects.draw(camera, 0)
})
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
// Static scenery uses one shadow map for several metres of travel.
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
  ghost = ghostCraft(scene),
  drift = petals(scene)
const projection = riderProjection(renderer, scene, player.root, player.craft, sunlight)
const barriers = track(scene, skyMap.texture, projection.uniforms)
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

const sfx = createAudio()
const ghostStep = 0.1
type GhostData = { time: number; samples: number[] }
const bestKey = 'solo-running-valley-best'
const ghostKey = `${bestKey}-ghost`

let bestGhost: GhostData | null = JSON.parse(localStorage.getItem(ghostKey) ?? 'null')
const ghostToggle = el('ghost')
const gap = ghostToggle.querySelector('span')!
let showGhost = true
function showGhostTime() {
  ghostToggle.hidden = !bestGhost
  if (bestGhost) gap.textContent = showGhost ? `影车 ${format(bestGhost.time)}` : '影车已关'
}
ghostToggle.onclick = () => {
  showGhost = !showGhost
  ghostToggle.ariaPressed = String(showGhost)
  showGhostTime()
}
let recording: number[] = []
let nextSampleAt = 0

const step = 1 / 120
const beat = Math.round(0.75 / step)
const landingLead = 0.74
const landingWindow = 0.23
const blank = () => ({
  countdown: 3 * beat,
  perfectStart: false,
  tricks: 0,
  landings: 0,
  gates: 0,
  launches: 0,
  trickAt: -1,
  trickDirection: 0,
  landingArmed: false,
  lastPickup: 0,
  d: 0,
  x: 0,
  height: 0,
  jump: 0,
  jumpBuffer: 0,
  velocity: 0,
  speed: 0,
  steer: 0,
  followX: 0,
  landing: 0,
  shake: 0,
  clock: 0,
  splits: [] as number[],
  charge: 1,
  turboing: false,
  boost: 0,
  hit: 0,
  hits: 0,
  count: 0,
  streak: 0,
  maxStreak: 0,
  rail: -1,
  entryOffset: 0,
  launch: false,
  flash: '',
  until: 0,
})
let run = blank(),
  time = 0,
  accumulated = 0,
  finale = 0,
  readyMix = 1,
  mode: 'ready' | 'running' | 'paused' | 'finishing' | 'done' = 'ready'
const keys = new Set<string>()
const milliseconds = (t: number) => Math.round(t * 1000)
function format(t: number) {
  const ms = milliseconds(t)
  return `${Math.floor(ms / 60000)}:${((ms % 60000) / 1000).toFixed(3).padStart(6, '0')}`
}
showGhostTime()
const split = el('split')
const rows = document.querySelector<HTMLTableSectionElement>('#splits tbody')!
const splitName = (i: number) => (checkpoints[i] === finish ? '终点' : `分段 0${i + 1}`)
for (const d of checkpoints.slice(0, -1)) {
  const mark = document.createElement('i')
  mark.style.left = `${(d / finish) * 100}%`
  el('line').append(mark)
}
let reference: number[] = []
function showDelta(node: Element, i: number) {
  const best = reference[i]
  const ms = best ? milliseconds(run.splits[i]) - milliseconds(best) : 0
  node.textContent = best ? `${ms > 0 ? '+' : ''}${(ms / 1000).toFixed(3)}` : '—'
  node.className = ms < 0 ? 'ahead' : ms > 0 ? 'behind' : ''
}
function recordSplit(t: number) {
  const i = run.splits.length
  run.splits.push(milliseconds(t) / 1000)
  if (checkpoints[i] === finish) return
  split.children[0].textContent = `${splitName(i)}　${format(t)}`
  showDelta(split.children[1], i)
  split.children[1].toggleAttribute('hidden', !reference[i])
  const ahead = !reference[i] || milliseconds(run.splits[i]) <= milliseconds(reference[i])
  sfx.split(ahead)
}
function evaluateRank(skills: number) {
  const score = run.clock - run.count * 0.008 - skills * 0.32 + run.hits * 1.4
  if (!run.hits && milliseconds(run.clock) <= 49000 && skills >= 6) return 'S 级 · 传说疾风'
  if (score <= 50) return 'A 级 · 云樱王牌'
  if (score <= 55) return 'B 级 · 峡谷飞燕'
  return 'C 级 · 初入云海'
}
function finishRace() {
  el('finish-time').textContent = format(run.clock)
  const best = reference[checkpoints.length - 1]
  const record = !best || milliseconds(run.clock) < milliseconds(best)
  sfx.finish(record)
  if (record) {
    localStorage.setItem(bestKey, String(run.clock))
    localStorage.setItem(`${bestKey}-splits`, JSON.stringify(run.splits.slice(0, -1)))
  }
  // A best time from an earlier version may not have a replay.
  if (!bestGhost || milliseconds(run.clock) < milliseconds(bestGhost.time)) {
    recording.push(finish, run.x, run.height)
    bestGhost = { time: run.clock, samples: recording }
    localStorage.setItem(ghostKey, JSON.stringify(bestGhost))
  }
  const skills = +run.perfectStart + run.launches + run.gates + run.tricks + run.landings
  const rank = evaluateRank(skills)
  el('rank').textContent = rank + (run.hits === 0 ? ' · 零失误' : '')
  el('heading').textContent = record ? '新的纪录！' : '冲线成功！'
  el('result').textContent = `${format(run.clock)}　·　个人最佳 ${format(record ? run.clock : best)}
金环 ${run.count}　·　最高连击 ×${run.maxStreak}　·　技巧 ${skills}`
  el('skills').textContent = `起步 ${+run.perfectStart}　离轨 ${run.launches}　穿环 ${run.gates}　特技 ${run.tricks}　落地 ${run.landings}`
  el('goal').textContent = rank.startsWith('S') ? '已达成全部 S 级条件' : 'S 级目标　49 秒内 · 零碰撞 · 6 次技巧'
  rows.replaceChildren()
  run.splits.forEach((t, i) => {
    const row = rows.insertRow()
    row.insertCell().textContent = splitName(i)
    row.insertCell().textContent = format(t - (run.splits[i - 1] ?? 0))
    row.insertCell().textContent = format(t)
    showDelta(row.insertCell(), i)
  })
}
function state(next: typeof mode) {
  mode = next
  document.body.dataset.mode = mode
  keys.clear()
  sfx.setMode(mode)
  if (mode === 'finishing') finishRace()
  if (mode === 'paused') {
    el('rank').textContent = ''
    el('heading').textContent = '比赛暂停'
    const controls = touch.matches
      ? '左侧滑动转向　右侧加速和跳跃'
      : 'A / D 转向　空格跳跃　Shift 加速'
    el('result').textContent = `${format(run.clock)}　·　金环 ${run.count}　·　${Math.floor(run.d * 2)} m
${controls}
大飞跃时按跳跃做特技，落地前点按加速`
  }
}
function start() {
  const fresh = mode !== 'paused' || !recording.length
  if (fresh) {
    run = blank()
    accumulated = finale = 0
    recording = [0, 0, 0]
    nextSampleAt = ghostStep
    showGhostTime()
    reference = JSON.parse(localStorage.getItem(`${bestKey}-splits`) ?? '[]')
    reference[checkpoints.length - 1] = Number(localStorage.getItem(bestKey))
    player.reset()
    effects.reset()
    camera.fov = camera.aspect < 1 ? 76 : 63
    barriers.reset()
    for (const a of jewels) a.taken = false
  }
  state('running')
  if (fresh) sfx.beep()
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
function steerInput() {
  const left = keys.has('KeyA') || keys.has('ArrowLeft')
  const right = keys.has('KeyD') || keys.has('ArrowRight')
  return +right - +left
}
function secondsToLanding() {
  const start = flights.find((s) => run.d > s && run.d < s + flightLength)
  return start === undefined ? 0 : (start + flightLength - run.d) / run.speed
}
function launchStart() {
  run.speed = 39
  run.boost = 1.4
  notice('完美起步！', 1.05)
  sfx.launch()
  player.burst(time, false)
}
function tapBoost() {
  if (!run.perfectStart && run.countdown * step <= 0.15 && run.clock <= 0.18) {
    run.perfectStart = true
    if (!run.countdown) launchStart()
  }
  const remaining = secondsToLanding()
  if (remaining && remaining <= landingWindow && !run.landingArmed) {
    run.landingArmed = true
    sfx.chargeLaunch()
  }
}
function triggerJumpOrLaunch() {
  if (canLaunch() && !run.launch) {
    run.launch = true
    run.jumpBuffer = 0
    sfx.chargeLaunch()
    return true
  }
  if (run.jump === 0 && run.rail < 0 && !arc(run.d)) {
    run.velocity = 13
    run.jumpBuffer = 0
    sfx.jump()
    return true
  }
  return false
}
function press(key: string) {
  if (mode === 'finishing') {
    if (key === 'Space' || key === 'Enter' || key === 'Escape') state('done')
    return
  }
  if (key === 'KeyG' && bestGhost) {
    ghostToggle.click()
    return
  }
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
  if (mode !== 'running') return
  keys.add(key)
  if (key.startsWith('Shift')) {
    tapBoost()
    return
  }
  if (key !== 'Space' || run.countdown) return
  const remaining = secondsToLanding()
  if (remaining) {
    if (run.trickAt < 0 && remaining > landingLead) {
      run.trickAt = run.clock
      run.trickDirection = steerInput()
      sfx.jump()
    }
    return
  }
  run.jumpBuffer = 0.14
  triggerJumpOrLaunch()
}
el('start').onclick = el('continue').onclick = start
function restart() {
  state('ready')
  start()
}
el('restart').onclick = restart
el('pause').onclick = () => mode === 'ready' ? state('paused') : pause()
el('skip').onclick = () => state('done')
el('sound').onclick = () => {
  const isMuted = sfx.toggleMute()
  el('sound').classList.toggle('muted', isMuted)
  el('sound').ariaLabel = isMuted ? '开启音效' : '关闭音效'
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
    button.classList.add('held')
    press(button.dataset.key!)
  }
  button.onlostpointercapture = () => {
    button.classList.remove('held')
    keys.delete(button.dataset.key!)
  }
}
const steerPad = document.getElementById('steer')
if (steerPad) {
  const steerBtns = steerPad.querySelectorAll<HTMLElement>('[data-steer]')
  const applySteer = (clientX: number) => {
    const rect = steerPad.getBoundingClientRect()
    const goRight = clientX >= rect.left + rect.width / 2
    keys.delete(goRight ? 'ArrowLeft' : 'ArrowRight')
    keys.add(goRight ? 'ArrowRight' : 'ArrowLeft')
    steerBtns[0]?.classList.toggle('held', !goRight)
    steerBtns[1]?.classList.toggle('held', goRight)
  }
  steerPad.onpointerdown = (e) => {
    steerPad.setPointerCapture(e.pointerId)
    applySteer(e.clientX)
  }
  steerPad.onpointermove = (e) => {
    if (steerPad.hasPointerCapture(e.pointerId)) applySteer(e.clientX)
  }
  steerPad.onlostpointercapture = () => {
    keys.delete('ArrowLeft')
    keys.delete('ArrowRight')
    steerBtns.forEach((b) => b.classList.remove('held'))
  }
}
function chain() {
  run.lastPickup = run.clock
  run.maxStreak = Math.max(run.maxStreak, ++run.streak)
}
function update() {
  const dt = step
  const r = run,
    prev = r.d,
    prevClock = r.clock,
    prevX = r.x,
    prevHeight = r.height
  if (r.countdown) {
    r.countdown--
    if (!r.countdown) {
      sfx.start()
      if (r.perfectStart) launchStart()
    } else if (r.countdown % beat === 0) sfx.beep()
    return
  }
  r.clock += dt
  if (r.clock - r.lastPickup > 0.65) r.streak = 0
  r.hit = Math.max(0, r.hit - dt)
  r.boost = Math.max(0, r.boost - dt)
  r.shake = Math.max(0, r.shake - dt * 2.4)
  r.jumpBuffer = Math.max(0, r.jumpBuffer - dt)

  const holding = keys.has('ShiftLeft') || keys.has('ShiftRight')
  const canTurbo = r.hit === 0 && r.boost === 0 && r.rail < 0 && !arc(r.d)
  if (holding && canTurbo) {
    r.turboing = r.turboing ? r.charge > 0 : r.charge >= 0.08
  } else {
    r.turboing = false
  }
  const regen = 0.036 + Math.min(r.streak, 40) * 0.0005
  if (r.turboing) {
    r.charge = clamp(r.charge - 0.32 * dt, 0, 1)
  } else if (!holding || !canTurbo) {
    r.charge = clamp(r.charge + regen * dt, 0, 1)
  }

  const fast = r.turboing || r.boost > 0 || r.rail >= 0 || arc(r.d) > 0
  r.speed = lerp(r.speed, r.hit > 0 ? 17 : fast ? 49 : 39, 1 - Math.exp(-3 * dt))
  r.d += r.speed * dt
  const crossed = (s: number) => prev < s && r.d >= s
  const next = checkpoints[r.splits.length]
  if (next !== undefined && crossed(next)) {
    // Interpolate the crossing within this physics step, including the finish.
    const t = r.clock - (r.d - next) / r.speed
    recordSplit(t)
    if (next === finish) {
      r.d = finish
      r.clock = t
    }
  }
  r.steer = lerp(r.steer, r.rail >= 0 ? 0 : steerInput(), 1 - Math.exp(-16 * dt))
  if (r.rail < 0) r.x = clamp(r.x + r.steer * 12 * dt, -4.6, 4.6)
  const jumping = r.jump > 0
  r.velocity -= 31 * dt
  r.jump = Math.max(0, r.jump + dt * r.velocity)
  if (!r.jump) r.velocity = 0
  if (jumping && !r.jump) r.launch = false
  r.landing = Math.max(0, r.landing - dt)
  const flightLanded = flights.some((s) => crossed(s + flightLength))
  if ((jumping && !r.jump && !arc(r.d)) || flightLanded) {
    r.landing = 0.32
    r.shake = Math.max(r.shake, flightLanded ? 0.24 : 0.14)
    sfx.land(flightLanded)
  }
  if (flightLanded) {
    const trick = r.trickAt >= 0
    if (trick) r.tricks++
    if (r.landingArmed) r.landings++
    if (trick || r.landingArmed) {
      r.boost += (trick ? 0.65 : 0) + (r.landingArmed ? 1.15 : 0)
      r.charge = Math.min(1, r.charge + (r.landingArmed ? 0.25 : 0.1))
      player.burst(time, false)
      sfx.launch()
      notice(r.landingArmed ? (trick ? '特技成功 · 完美落地！' : '完美落地！') : '特技加速！', 0.95)
    }
    r.trickAt = -1
    r.landingArmed = false
  }
  r.height = r.jump + arc(r.d)
  if (r.jumpBuffer > 0) triggerJumpOrLaunch()

  for (const s of branches) {
    if (crossed(s) && r.x > 2.45) {
      r.rail = s
      r.entryOffset = r.x - rail(0).x
      if (!r.jump) {
        r.shake = Math.max(r.shake, 0.18)
        notice('滑轨加速！', 1)
        sfx.rail()
      }
    }
  }
  if (r.rail >= 0) {
    const distance = r.d - r.rail
    if (distance >= railLength) {
      r.rail = -1
      if (r.launch) {
        r.launches++
        r.velocity = 13
        r.jump = r.height = 0.1
        r.boost = 1.45
        r.shake = Math.max(r.shake, 0.3)
        player.burst(time, false)
        notice('翻滚加速！', 0.7)
        sfx.launch()
      }
    } else {
      const o = rail(distance)
      r.x = o.x + r.entryOffset * (1 - smoothstep(distance, 0, 10))
      const surface = o.y + 0.05
      if (r.jump && r.velocity < 0 && r.jump <= surface) {
        r.jump = r.velocity = 0
        r.landing = 0.22
        r.shake = Math.max(r.shake, 0.22)
        r.count += 5
        player.burst(time, false)
        notice('跳上滑轨  +5  ·  加速', 1)
        sfx.railHop()
      }
      r.height = Math.max(surface, r.jump)
    }
  }
  r.followX = lerp(r.followX, r.x, 1 - Math.exp(-10 * dt))
  for (const gate of airGates) {
    if (crossed(gate.d) && Math.abs(r.x - gate.x) < 1.55) {
      r.gates++
      r.count += 3
      r.boost = 1.8
      r.charge = Math.min(1, r.charge + 0.15)
      r.shake = Math.max(r.shake, 0.28)
      player.burst(time, false)
      notice('精准穿环  +3  ·  加速', 0.62)
      sfx.gate()
    }
  }
  for (const s of pads)
    if (crossed(s) && Math.abs(r.x) < 2.5 && r.height < 0.42) {
      r.boost = 1.38
      r.shake = Math.max(r.shake, 0.26)
      notice('OVERDRIVE!', 0.72)
      sfx.pad()
    }
  for (const [d, x] of walls) {
    if (!crossed(d)) continue
    const dx = Math.abs(x - r.x)
    if (dx >= 3.53) {
      if (dx < 4.45 && r.height < 1.26) {
        r.charge = Math.min(1, r.charge + 0.1)
        r.count++
        chain()
        r.shake = Math.max(r.shake, 0.1)
        player.burst(time, false)
        notice('极限闪避  +1  ·  充能', 0.7)
        sfx.nearMiss()
      }
      continue
    }
    if (r.height >= 1.26) {
      if (r.jump > 0) {
        if (r.height < 2.35) {
          r.charge = Math.min(1, r.charge + 0.08)
          r.count++
          chain()
          player.burst(time, false)
          notice('漂亮跳跃  +1  ·  充能', 0.75)
          sfx.nearMiss()
        } else {
          notice('漂亮跳跃！', 0.75)
        }
      }
      continue
    }
    r.speed = 14
    r.hit = 0.63
    r.hits++
    r.shake = 0.72
    player.burst(time, true)
    barriers.hit(d, r.clock, r.x - x)
    r.streak = 0
    r.boost = 0
    r.turboing = false
    notice('碰撞减速', 0.65)
    sfx.hit()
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
    chain()
    r.charge = Math.min(1, r.charge + 0.032)
    sfx.coin(r.streak)
  }
  // The last interval ends at the finish line and can be shorter than ghostStep.
  if (r.clock > nextSampleAt) {
    const fraction = (nextSampleAt - prevClock) / (r.clock - prevClock)
    recording.push(
      Math.round(lerp(prev, r.d, fraction) * 100) / 100,
      Math.round(lerp(prevX, r.x, fraction) * 100) / 100,
      Math.round(lerp(prevHeight, r.height, fraction) * 100) / 100,
    )
    nextSampleAt = (recording.length / 3) * ghostStep
  }
  effects.contact(r.clock, r.d, r.x, r.height, flightLanded || (jumping && !r.jump))
  if (r.d === finish) state('finishing')
}
const forward = new V(0, 0, -1)
const cue = el('cue')
const cueText = cue.querySelector('b')!
const cueHint = cue.querySelector('span')!
const touch = matchMedia('(pointer: coarse)')
let lastCount = 0
function render(dt: number) {
  const r = run,
    ending = mode === 'finishing',
    d = r.d + 13 * (1 - Math.exp(-finale * 1.35)),
    f = frame(d),
    celebrate = smoothstep(finale, 0.35, 1.85),
    height = r.height * (1 - smoothstep(finale, 0, 0.65)) + 1.25 * sin(PI * celebrate),
    running = r.speed / 49
  player.root.position.copy(f.at(r.x, height))
  player.root.quaternion.copy(f.q)
  const pitch = Math.atan((arc(r.d + 6) - arc(r.d - 6)) / 12) + r.velocity * 0.012
  const slope = r.rail >= 0 ? rail(r.d - r.rail).slope : 0
  const spin = r.trickAt < 0 ? 0 : 2 * PI * smoothstep(r.clock - r.trickAt, 0, 0.68)
  const roll = r.launch && r.rail < 0 ? 2 * PI * smoothstep(-r.velocity, -11, 11) : spin * r.trickDirection
  const overdrive = r.turboing || r.boost > 0 ? 1 : 0
  readyMix = lerp(readyMix, mode === 'ready' ? 1 : 0, 1 - Math.exp(-dt * 4.5))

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
  const back = (portrait ? 9.1 : 6.85 + running * 0.62) + turbo * 0.48 + air * 0.54 - readyMix * 0.75
  const bounce = r.landing * sin((2 * PI * r.landing) / 0.32)
  const elevation = 2.38 + air * 0.55 - r.jump * 0.26 + bounce + readyMix * (0.28 + 0.22 * cos(time * 0.7))
  const pivot = f.at(portrait ? lerp(r.followX, r.x, 0.4) : r.followX * 0.93, r.height + 1.04)
  const view = dir.clone().applyAxisAngle(f.x, tilt)
  const vertical = f.y.clone().applyAxisAngle(f.x, tilt)
  const trauma = r.shake * r.shake
  camera.position
    .copy(pivot)
    .addScaledVector(view, -back)
    .addScaledVector(vertical, elevation + trauma * 0.22 * cos(time * 53))
    .addScaledVector(f.x, readyMix * 2.15 * sin(time * 0.48) + trauma * 0.28 * sin(time * 67))
  camera.up.copy(vertical).applyAxisAngle(view, r.steer * 0.06 + trauma * 0.03 * sin(time * 47))
  camera.lookAt(
    pivot
      .addScaledVector(view, 10)
      .addScaledVector(vertical, -0.58 + air * 0.62 + readyMix * 0.35 + (portrait ? 0 : running * (1 - air)))
      .addScaledVector(
        f.x,
        turn * 0.64 + (r.x - r.followX) * 0.65 + slope * 5 - readyMix * 0.6 * sin(time * 0.48),
      ),
  )
  if (ending) {
    const orbit = smoothstep(finale, 0, 2.25)
    const angle = (r.x > 0 ? -1 : 1) * orbit * 2.72
    const radius = lerp(back, portrait ? 5.4 : 4.9, orbit)
    const target = f.at(r.x, height + 1.12)
    camera.position.copy(target)
      .addScaledVector(dir, -cos(angle) * radius)
      .addScaledVector(f.x, sin(angle) * radius)
      .addScaledVector(f.y, lerp(elevation, 0.56, orbit))
    camera.up.copy(f.y)
    camera.lookAt(target)
  }
  const fov = ending
    ? (portrait ? 63 : 48)
    : (portrait ? 76 : 63) + running * 7 + clamp(r.speed - 39, 0, 10) * 0.92
  camera.fov = mode === 'ready' ? fov : lerp(camera.fov, fov, 1 - Math.exp(-dt * 6))
  camera.updateProjectionMatrix()
  const motion = {
    speed: running * (1 - celebrate),
    overdrive: Math.max(turbo, overdrive) * (1 - celebrate),
    steer: r.steer * (1 - celebrate),
    air: height,
    hit: r.hit,
    pitch,
    slope,
    grinding: r.rail >= 0 && !r.jump,
    roll,
    spin: (r.trickDirection ? 0 : spin) + 2 * PI * celebrate,
    victory: sin(PI * celebrate),
  }
  player.animate(time, camera.position, motion)
  if (mode === 'running') sfx.update(motion)

  const racingGhost = mode === 'running' && !r.countdown && showGhost && bestGhost
  if (racingGhost && r.clock < racingGhost.time) {
    const s = racingGhost.samples,
      total = s.length / 3 - 1,
      idx = Math.min(Math.floor(r.clock / ghostStep), total - 1),
      start = idx * ghostStep,
      frac = (r.clock - start) / Math.min(ghostStep, racingGhost.time - start),
      base = idx * 3
    const gd = lerp(s[base], s[base + 3], frac),
      gx = lerp(s[base + 1], s[base + 4], frac),
      gh = lerp(s[base + 2], s[base + 5], frac)
    const meters = Math.round((r.d - gd) * 2)
    const label = meters ? `${meters > 0 ? '领先' : '落后'} ${Math.abs(meters)} m` : '与影车并行'
    if (gap.textContent !== label) gap.textContent = label
    const gf = frame(gd)
    ghost.root.position.copy(gf.at(gx, gh))
    ghost.root.quaternion.copy(gf.q)
    const lateral = clamp((s[base + 4] - s[base + 1]) * 0.35, -0.35, 0.35)
    ghost.body.rotation.set(Math.atan((arc(gd + 5) - arc(gd - 5)) / 10), -lateral * 0.8, -lateral)
    const distPlayer = ghost.root.position.distanceTo(player.root.position)
    const distCam = ghost.root.position.distanceTo(camera.position)
    const vis =
      0.81 *
      smoothstep(distPlayer, 1.4, 4.8) *
      smoothstep(distCam, 2.2, 5.5) *
      smoothstep(gd - r.d, -2, 0) *
      (1 - smoothstep(distPlayer, 66, 105)) *
      (1 - smoothstep(gd, finish - 5, finish))
    ghost.root.visible = vis > 0.015
    if (ghost.root.visible) ghost.setOpacity(vis)
  } else {
    ghost.root.visible = false
    if (racingGhost) gap.textContent = '影车已冲线'
  }

  const eye = camera.position.clone().sub(f.p)
  roadEye.set(eye.dot(f.x), eye.dot(f.y), d + eye.dot(dir))
  dome.position.copy(camera.position)
  updateLandscape(time, r.d)
  drift(f.p, time)
  renderCoins()
  streaks(time, ending ? 0 : r.speed)
  effects.animate(r.clock, finale, f, r.x)
  for (const m of scenery) {
    const s = m.boundingSphere!
    m.visible = s.center.distanceTo(camera.position) < s.radius + 485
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
  const holdingShift = keys.has('ShiftLeft') || keys.has('ShiftRight')
  el('tank').dataset.boost = overdrive ? 'on' : holdingShift && r.charge < 0.08 ? 'low' : ''
  el('clock').textContent = format(r.clock)
  el('km').textContent = String(Math.round(r.speed * 7.2))
  el('count').textContent = String(r.count)
  el('combo').textContent = r.streak > 2 ? `×${r.streak}` : ''
  el('fuel').style.width = `${100 * r.charge}%`
  el('progress').style.width = `${(100 * r.d) / finish}%`
  split.hidden = !r.splits.length || r.clock - r.splits[r.splits.length - 1] > 2.2 || ending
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
  const remaining = secondsToLanding()
  const landNow = remaining > 0 && remaining <= landingWindow
  const message = el('notice')
  if (remaining > landingLead && r.trickAt < 0) {
    hint = touch.matches ? '点跳跃做特技 · 可配合转向' : '空格转体 · 方向 + 空格侧翻'
  }
  const approachingLanding = remaining > 0 && remaining <= landingLead
  if (approachingLanding) {
    hint = holdingShift ? '松开加速 · 等待落地' : '准备落地加速'
    if (landNow) hint = r.landingArmed ? '落地加速已就绪' : '现在按加速！'
    const progress = (landingLead - remaining) / (landingLead - landingWindow)
    message.style.setProperty('--charge', String(Math.min(1, progress)))
  }
  const counting = mode === 'running' && r.countdown > 0
  cue.hidden = mode !== 'running' || r.clock >= 0.55
  if (!cue.hidden) {
    const text = counting ? String(Math.ceil(r.countdown / beat)) : 'GO!'
    if (text !== cueText.textContent) {
      cueText.textContent = text
      cueText.animate([{ scale: 1.35, opacity: 0.3 }, { scale: 1, opacity: 1 }], 180)
    }
    cueHint.textContent = counting ? `GO 时点按${touch.matches ? '加速' : ' Shift'} · 完美起步` : ''
  }
  const nearGate = (checkpoints[r.splits.length] ?? Infinity) - r.d < 56 && r.clock < r.until
  message.className = hint || nearGate ? (jumpNow || landNow ? 'hint jump' : 'hint') : ''
  message.classList.toggle('landing', approachingLanding)
  message.textContent = hint || (cue.hidden && r.clock < r.until ? r.flash : '')
  barriers.update(r.clock, r.d)
  projection.update(camera.position, f.y, r.x, height, d, !arc(d) && r.rail < 0)
  updateShadows(d)
  effects.draw(camera, ending ? 0 : turbo)
}
let last = performance.now()
function tick(now: number) {
  const dt = clamp((now - last) * 0.001, 0, 0.1)
  last = now
  if (mode === 'ready' || mode === 'running' || mode === 'finishing') {
    time += mode === 'finishing' ? dt * 0.4 : dt
    if (mode === 'running') {
      accumulated += dt
      while (accumulated >= step && mode === 'running') {
        accumulated -= step
        update()
      }
    } else if (mode === 'finishing') finale += dt
    render(dt)
    if (finale >= 2.35) state('done')
  }
  requestAnimationFrame(tick)
}
requestAnimationFrame(tick)
