import * as T from 'three'
import { trees } from './landscape'
import {
  frame,
  finish,
  checkpoints,
  flights,
  flightLength,
  wetSections,
  wetLength,
  airGates,
  launchPad,
  pads,
  walls,
  branches,
  rail,
  railLength,
  arc,
  PI,
  tau,
  cos,
  sin,
  V,
  range,
  smoothstep,
} from './course'
import { Batches, box, canvasMap, solid } from './art'
import type { riderProjection } from './projection'

type RiderUniforms = ReturnType<typeof riderProjection>['uniforms']

const asphalt = canvasMap(1024, 1024, (c) => {
  const g = c.createLinearGradient(0, 0, 1024, 0)
  for (const [x, color] of [
    [0, '#7f7790'],
    [0.07, '#c2c9d7'],
    [0.33, '#f7f7f9'],
    [0.5, '#e7edf6'],
    [0.67, '#f7f7f9'],
    [0.93, '#c2c9d7'],
    [1, '#7f7790'],
  ] as const)
    g.addColorStop(x, color)
  c.fillStyle = g
  c.fillRect(0, 0, 1024, 1024)
  const img = c.getImageData(0, 0, 1024, 1024),
    px = img.data
  for (let i = 0; i < 36000; i++) {
    const dark = i % 2 === 1,
      x0 = Math.floor(range(0, 1024)),
      y0 = Math.floor(range(0, 1024)),
      w = Math.ceil(range(0.8, 3)),
      h = Math.ceil(range(0.8, 5)),
      x1 = Math.min(1024, x0 + w),
      y1 = Math.min(1024, y0 + h)
    for (let y = y0; y < y1; y++) {
      let idx = (y * 1024 + x0) * 4
      for (let x = x0; x < x1; x++, idx += 4) {
        if (dark) {
          px[idx] = (px[idx] * 245 + 33 * 10) >> 8
          px[idx + 1] = (px[idx + 1] * 245 + 41 * 10) >> 8
          px[idx + 2] = (px[idx + 2] * 245 + 93 * 10) >> 8
        } else {
          px[idx] = (px[idx] * 208 + 255 * 48) >> 8
          px[idx + 1] = (px[idx + 1] * 208 + 255 * 48) >> 8
          px[idx + 2] = (px[idx + 2] * 208 + 255 * 48) >> 8
        }
      }
    }
  }
  c.putImageData(img, 0, 0)
  for (const x of [185, 341, 683, 839]) {
    c.fillStyle = '#8994a85a'
    c.fillRect(x, 0, 2, 1024)
    c.fillStyle = '#ffffff77'
    c.fillRect(x + 2, 0, 2, 1024)
  }
  for (const y of [0, 512]) {
    c.fillStyle = '#8591a677'
    c.fillRect(0, y, 1024, 3)
    c.fillStyle = '#fff'
    c.fillRect(0, y + 3, 1024, 2)
  }
  for (const side of [0, 1]) {
    c.save()
    if (side) {
      c.translate(1024, 0)
      c.scale(-1, 1)
    }
    c.fillStyle = '#ff6c1d'
    c.fillRect(0, 0, 44, 1024)
    c.fillStyle = '#fff'
    c.fillRect(44, 0, 9, 1024)
    c.fillRect(61, 0, 3, 1024)
    for (let j = 0; j < 8; j++) {
      c.fillStyle = '#ffffffcc'
      c.beginPath()
      c.moveTo(0, j * 128)
      c.lineTo(44, j * 128 + 44)
      c.lineTo(44, j * 128 + 95)
      c.lineTo(0, j * 128 + 51)
      c.fill()
    }
    for (const y of [42, 554]) {
      c.fillStyle = '#fff'
      c.fillRect(78, y, 11, 150)
    }
    c.restore()
  }
})
asphalt.wrapT = T.RepeatWrapping
asphalt.anisotropy = 8
export const roadEye = new V()
export const ringHeight = 1.12
export const roadRings = Array.from({ length: 6 }, () => new T.Vector2())
// Use the same front artwork for the solid arch and its reflection on the road.
function timingArch(scene: T.Scene, distance: number, index: number) {
  const last = distance === finish
  const side = [
    [4.3, 8.1],
    [7, 5.35],
    [6.85, 1.25],
    [7.15, 1],
    [7.15, -0.32],
    [5.48, -0.32],
    [5.48, 1.15],
    [5.72, 1.42],
    [5.84, 4.87],
    [4.05, 6.65],
  ]
  const outline = [...side, ...side.map(([x, y]) => [-x, y]).reverse()]
  const map = canvasMap(1024, 640, (c) => {
    c.translate(512, 576)
    c.scale(64, -64)
    c.beginPath()
    for (const [x, y] of outline) c.lineTo(x, y)
    c.closePath()
    const paint = c.createLinearGradient(0, 0, 0, 8)
    paint.addColorStop(0, '#ee4426')
    paint.addColorStop(0.52, '#8e1831')
    paint.addColorStop(1, '#ff5324')
    c.fillStyle = paint
    c.fill()
    c.lineWidth = 0.12
    c.strokeStyle = '#ffbd45'
    c.stroke()
    c.fillStyle = '#0b1b37'
    c.fillRect(-4.27, 6.72, 8.54, 1.31)
    for (const k of [-1, 1]) {
      c.save()
      c.scale(k, 1)
      c.fillStyle = '#111934'
      c.fillRect(5.56, 0.14, 1.5, 0.66)
      c.beginPath()
      c.moveTo(6.21, 1.25)
      c.lineTo(6.36, 5.18)
      c.lineWidth = 0.78
      c.strokeStyle = '#101937'
      c.stroke()
      c.lineWidth = 0.23
      c.strokeStyle = c.fillStyle = '#7effff'
      c.shadowBlur = 14
      c.shadowColor = '#00ecff'
      c.stroke()
      c.fillRect(5.73, 0.35, 1.16, 0.22)
      for (let i = 0; i < 3; i++) c.fillRect(3.56 + i * 0.17, 6.96, 0.09, 0.85)
      c.fillStyle = '#ffdd6a'
      for (let i = 0; i < 3; i++) c.fillRect(4.69 + i * 0.46, 6.98 - i * 0.46, 0.49, 0.19)
      c.restore()
    }
    c.scale(1 / 64, -1 / 64)
    c.fillStyle = last ? '#ffe867' : '#ffffff'
    c.font = 'italic 900 66px "Arial Black", sans-serif'
    c.textAlign = 'center'
    c.textBaseline = 'middle'
    c.fillText(last ? 'FINISH' : `SPLIT 0${index + 1}`, 0, -469)
  })
  const shape = new T.Shape(outline.map(([x, y]) => new T.Vector2(x, y)))
  const geo = new T.ExtrudeGeometry(shape, {
    depth: 1.28,
    bevelSize: 0.08,
    bevelThickness: 0.1,
    bevelSegments: 2,
  })
  const { position, uv } = geo.attributes
  for (let i = 0; i < position.count; i++)
    uv.setXY(i, position.getX(i) / 16 + 0.5, (position.getY(i) + 1) / 10)
  const arch = new T.Mesh(geo, [
    new T.MeshBasicMaterial({ map }),
    new T.MeshPhongMaterial({ color: '#962938', specular: '#ffbd76' }),
  ])
  const f = frame(distance)
  arch.position.copy(f.p)
  arch.quaternion.copy(f.q)
  arch.translateZ(-0.64)
  arch.castShadow = true
  scene.add(arch)
  return map
}
function roadPaint(clouds: T.CubeTexture, arches: T.Texture[], rider: RiderUniforms) {
  const waterTime = { value: 0 }
  const gate = { value: checkpoints[0] },
    sign = { value: arches[0] }
  const road = new T.MeshPhongMaterial({
    map: asphalt,
    specular: 0x939bd4,
    shininess: 24,
    side: T.DoubleSide,
  })
  // The cloud reflection uses a world-space ray. Tree silhouettes follow the road's two sides.
  const skyline = canvasMap(4096, 256, (c) => {
    for (const { sign, h, d } of trees) {
      c.save()
      c.translate(((d + 40) * 4096) / 2500, sign > 0 ? 128 : 256)
      c.scale(4096 / 2500, -10)
      c.fillStyle = '#705055'
      c.fillRect(-0.35, 0, 0.7, h)
      for (let i = 0; i < 24; i++) {
        const r = h * range(0.13, 0.42)
        c.fillStyle = i > 12 ? '#ff98cb' : '#e3498d'
        c.beginPath()
        c.arc(range(-0.5, 0.5) * h, range(0.68, 1.05) * h, r, 0, tau)
        c.fill()
      }
      c.fillStyle = '#7db139'
      c.fillRect(-5, 0, 10, 1.4)
      c.restore()
    }
  })
  road.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, rider)
    shader.uniforms.clouds = { value: clouds }
    shader.uniforms.skyline = { value: skyline }
    shader.uniforms.eye = { value: roadEye }
    shader.uniforms.rings = { value: roadRings }
    shader.uniforms.gate = gate
    shader.uniforms.gateFace = sign
    shader.uniforms.waterTime = waterTime
    shader.fragmentShader =
      `uniform vec3 eye;uniform sampler2D skyline;uniform samplerCube clouds;
       uniform float gate, waterTime;uniform sampler2D gateFace;
       uniform vec2 rings[${roadRings.length}];
       uniform vec4 rider;
       uniform sampler2D mirrorMap, shadeMap;
       uniform mat4 mirrorView, shadeView;
       vec4 projectRider(sampler2D image, vec4 clip, float blur) {
         if (max(abs(clip.x),abs(clip.y)) >= clip.w) return vec4(0.);
         return textureLod(image, .5+.5*clip.xy/clip.w, blur);
       }\n` +
      shader.fragmentShader.replace(
        '#include <opaque_fragment>',
        `
    float d = vMapUv.y*11.;
    float x = (vMapUv.x-.5)*11.;
    float side = sign(x-eye.x);
    float ray = (9.-x*side)/max(abs(x-eye.x),.01);
    float h = ray*eye.y;
    float along = d+ray*(d-eye.z);
    vec4 trees = texture2D(skyline,vec2((along+40.)/2500.,clamp(h/25.6,.001,.49)+.5*step(0.,side)),1.2);
    vec3 view = normalize(vViewPosition);
    vec3 reflected = inverseTransformDirection(reflect(-view, normal), viewMatrix);
    float waterD = d - (d < ${wetSections[1]}. ? ${wetSections[0]}. : ${wetSections[1]}.);
    float wet = step(0.,waterD)*(1.-smoothstep(${wetLength - 8}.,${wetLength}.,waterD));
    if (wet>0.) {
      vec2 waves = sin(vec2(4.7*x+waterD*3.,waterD*8.-x*1.6)+waterTime*vec2(2.1,-3.3));
      reflected.xz += .045*waves*wet;
      outgoingLight = mix(outgoingLight,vec3(.08,.52,.75),.46*wet);
      outgoingLight += .24*wet*smoothstep(1.6,2.,waves.x+waves.y);
    }
    vec3 sky = textureCube(clouds, reflected, 1.35).rgb;
    vec3 reflection = mix(sky, trees.rgb, trees.a*(1.-smoothstep(8.,12.,h)));
    // Intersect the reflected sight line with each nearby pickup's plane.
    float ahead = d-eye.z;
    if (ahead>0. && d<gate && gate-eye.z<100.) {
      float t = (gate-eye.z)/ahead;
      vec2 uv = vec2(.5+(eye.x+t*(x-eye.x))/16.,(.1+(t-1.)*eye.y*.1));
      vec4 panel = texture2D(gateFace,uv,1.8);
      reflection = mix(reflection,panel.rgb,panel.a*(1.-smoothstep(65.,100.,gate-eye.z)));
    }
    if (ahead>0. && ahead<40.) {
      float gold = 0.;
      for(int i=0; i<${roadRings.length}; i++){
        float t = (rings[i].y-eye.z)/ahead;
        if(t<1.) continue;
        vec2 p = abs(vec2(eye.x+t*(x-eye.x)-rings[i].x, (t-1.)*eye.y-${ringHeight}));
        float edge = max(p.y,dot(p,vec2(.866,.5)));
        gold = max(gold, 1.-smoothstep(.04,.32,abs(edge-.46)));
      }
      reflection = mix(reflection,vec3(1.,.45,.016),gold*.75*(1.-smoothstep(18.,40.,ahead)));
    }
    float gloss = .22 + .33*pow(1.-clamp(dot(normal,view),0.,1.),3.);
    float weight = (1.-smoothstep(21.,68.,d-eye.z))*(1.-smoothstep(4.56,5.,abs(x)));
    // Roll off bright sun glints so the lane seams survive on downhill stretches.
    vec3 highlight = max(outgoingLight-.72,0.);
    outgoingLight = min(outgoingLight,.72)+highlight/(1.+3.*highlight);
    outgoingLight=mix(outgoingLight,reflection,weight*(gloss+.28*wet));
    if (rider.w >= 0. && abs(d-rider.z)<12.) {
      // Unwrap the curved road in the rider's local frame. Negative local Z points forward.
      vec4 local = vec4(x-rider.x, -rider.y, rider.z-d, 1.);
      float lift = rider.y;
      float contact = exp(-dot(local.xz,local.xz*vec2(1.1,2.3))-lift*2.);
      float shadow = projectRider(shadeMap, shadeView*local, 0.65+lift*.65).a*rider.w;
      outgoingLight *= 1.-vec3(.58,.51,.38)*max(shadow,contact);
      float blur = .8+.55*abs(local.z)+lift*.38;
      vec4 paint = projectRider(mirrorMap, mirrorView*local, blur);
      outgoingLight = mix(outgoingLight,paint.rgb,.56*paint.a*weight/(1.+lift));
    }
    #include <opaque_fragment>`,
      )
  }
  return {
    road,
    update(distance: number, now: number) {
      waterTime.value = now
      const i = checkpoints.findIndex((d) => d >= distance)
      gate.value = checkpoints[i]
      sign.value = arches[i]
    },
  }
}
const strip = new T.MeshLambertMaterial({ side: T.DoubleSide, vertexColors: true })
const sign = new T.MeshBasicMaterial({
  map: canvasMap(64, 128, (c) => {
    c.fillStyle = '#221934'
    c.fillRect(0, 0, 64, 128)
    c.fillStyle = '#ff4835'
    for (let i = -1; i <= 0; i++) {
      c.beginPath()
      c.moveTo(i * 64, 0)
      c.lineTo(i * 64 + 33, 0)
      c.lineTo(i * 64 + 91, 128)
      c.lineTo(i * 64 + 58, 128)
      c.fill()
    }
  }),
})
const boost = new T.MeshBasicMaterial({
  map: canvasMap(256, 512, (c) => {
    c.fillStyle = '#12324e'
    c.fillRect(0, 0, 256, 512)
    c.fillStyle = '#15cdff'
    c.fillRect(7, 0, 242, 512)
    c.fillStyle = '#15638a'
    c.fillRect(13, 0, 230, 512)
    c.shadowBlur = 19
    c.shadowColor = '#00ffff'
    c.lineWidth = 39
    c.strokeStyle = '#aaffff'
    for (let i = 0; i < 3; i++) {
      c.beginPath()
      c.moveTo(21, 150 + i * 156)
      c.lineTo(128, 53 + i * 156)
      c.lineTo(235, 150 + i * 156)
      c.stroke()
    }
  }),
})
const launch = new T.MeshBasicMaterial({
  map: canvasMap(512, 1024, (c) => {
    const g = c.createLinearGradient(0, 0, 512, 0)
    for (const [i, color] of ['#a61154', '#ff3589', '#ff83b2', '#ff3589', '#a61154'].entries())
      g.addColorStop(i / 4, color)
    c.fillStyle = g
    c.fillRect(0, 0, 512, 1024)
    c.shadowColor = '#fff0da'
    c.shadowBlur = 18
    c.fillStyle = '#fff4c2'
    for (const x of [10, 490]) c.fillRect(x, 0, 12, 1024)
    for (let i = 0; i < 5; i++) {
      const y = 19 + 196 * i
      c.beginPath()
      c.moveTo(45, y + 109)
      c.lineTo(256, y)
      c.lineTo(467, y + 109)
      c.lineTo(467, y + 171)
      c.lineTo(256, y + 83)
      c.lineTo(45, y + 171)
      c.fill()
    }
  }),
})
function ribbon(
  scene: T.Scene,
  start: number,
  end: number,
  section: number[][],
  mat: T.Material,
  colors: string[] = [],
  onRail = false,
) {
  const pos: number[] = [],
    uv: number[] = [],
    indices: number[] = [],
    rgb: number[] = []
  const n = section.length
  for (let d = start; d <= end; d++) {
    const f = frame(d),
      o = onRail ? rail(d - start) : { x: 0, y: 0 }
    section.forEach(([x, y], j) => {
      pos.push(...f.at(o.x + x, o.y + y).toArray())
      uv.push(j / (n - 1), mat === launch ? (d - start) / (end - start) : d / 11)
      if (colors.length) rgb.push(...new T.Color(colors[j]).toArray())
      const i = (d - start) * n + j
      if (j > 0 && d > start) indices.push(i - n - 1, i - n, i, i - n - 1, i, i - 1)
    })
  }
  const geo = new T.BufferGeometry()
  geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
  geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  if (colors.length) geo.setAttribute('color', new T.Float32BufferAttribute(rgb, 3))
  geo.setIndex(indices)
  geo.computeVertexNormals()
  const surface = new T.Mesh(geo, mat)
  surface.receiveShadow = true
  surface.castShadow = onRail
  scene.add(surface)
}
const ring = new T.TorusGeometry(1, 0.057, 8, 60)
const ray = new T.ConeGeometry(1, 1, 4)
const metal = new T.MeshPhongMaterial({ shininess: 35, specular: '#fbac37' })
// Revolve a stepped cross-section so the grooves catch the light at grazing angles.
const profile: [number, number, string][] = [
  [0.88, -0.045, '#863308'],
  [1.2, -0.045, '#a1340b'],
  [1.2, 0.033, '#fd931e'],
  [1.179, 0.055, '#ffdb71'],
  [1.155, 0.055, '#ff9d14'],
  [1.145, 0.029, '#6d210b'],
  [1.13, 0.029, '#5d1522'],
  [1.122, 0.047, '#fff093'],
  [1.106, 0.047, '#ffb63b'],
  [1.085, 0.021, '#a54019'],
  [0.985, 0.021, '#661b12'],
  [0.967, 0.052, '#ffab31'],
  [0.953, 0.052, '#ffe06c'],
  [0.945, 0.038, '#4e1a2b'],
  [0.932, 0.038, '#783018'],
  [0.924, 0.061, '#ffb225'],
  [0.9, 0.061, '#fff294'],
  [0.88, 0.04, '#f4941e'],
  [0.88, -0.045, '#863308'],
]
const crown = new T.LatheGeometry(
  profile.map(([x, y]) => new T.Vector2(x, y)),
  100,
).rotateX(PI / 2)
const bands = profile.flatMap(([, , color]) => new T.Color(color).toArray())
crown.setAttribute(
  'color',
  new T.Float32BufferAttribute(
    Array(crown.parameters.segments + 1)
      .fill(bands)
      .flat(),
    3,
  ),
)
const bronze = metal.clone()
bronze.vertexColors = true
function hoop(b: Batches, d: number, x: number) {
  const gold = metal.clone()
  gold.transparent = true
  const light = new T.MeshBasicMaterial({ transparent: true })
  const f = frame(d),
    r = 4,
    h = arc(d) + 1.1
  const p = f.at(x, h)
  b.add(ring, p, [r, r, r * 0.46], '#ffbd32', f.q, gold)
  b.add(ring, p, [r * 0.93, r * 0.93, r * 0.31], '#8affff', f.q, light)
  for (let i = 0; i < 12; i++) {
    const a = (i * tau) / 12
    const q = f.q.clone().multiply(new T.Quaternion().setFromAxisAngle(new V(0, 0, 1), a))
    b.add(box, f.at(x - sin(a) * r, h + cos(a) * r), [0.45, 0.51, 0.34], '#fff7ab', q, light)
  }
  return { d, materials: [gold, light] }
}
function sunGate(b: Batches, d: number, r: number) {
  const f = frame(d),
    lift = arc(d)
  const p = f.at(0, lift ? lift + 1.1 : 0)
  b.add(crown, p, [r, r, r], '#ffffff', f.q, bronze)
  for (let i = 0; i < 20; i++) {
    const a = (i * tau) / 20,
      q = f.q.clone().multiply(new T.Quaternion().setFromAxisAngle(new V(0, 0, 1), a))
    const at = (radius: number, z = 0) => p.clone().add(new V(0, radius * r, z * r).applyQuaternion(q))
    if (lift || cos(a) > -0.03) {
      const size = i % 2 ? 0.21 : 0.43
      b.add(
        ray,
        at(1.17 + size / 2),
        [r * 0.115, r * size, r * 0.089],
        i % 2 ? '#ff8e17' : '#ffbf37',
        q,
        metal,
      )
    }
    if (i % 2) {
      b.add(box, at(1.04, 0.033), [r * 0.035, r * 0.12, r * 0.035], '#ffc034', q, metal)
      continue
    }
    b.add(box, at(1.04), [r * 0.145, r * 0.34, r * 0.13], '#ffbd39', q, metal)
    b.add(box, at(1.04, 0.07), [r * 0.12, r * 0.24, r * 0.021], '#482045', q, metal)
    b.add(box, at(1.04, 0.083), [r * 0.092, r * 0.19, r * 0.014], '#ff9f2c', q, metal)
    b.add(box, at(1.04, 0.094), [r * 0.067, r * 0.146, r * 0.009], '#77ffff', q, solid)
  }
}
export function track(scene: T.Scene, clouds: T.CubeTexture, rider: RiderUniforms) {
  const b = new Batches()
  const paint = roadPaint(
    clouds,
    checkpoints.map((d, i) => timingArch(scene, d, i)),
    rider,
  )
  for (const [a, z] of [
    [-28, flights[0]],
    [flights[0] + flightLength, flights[1]],
    [flights[1] + flightLength, finish + 80],
  ]) {
    for (let start = a; start < z; start += 120) {
      const end = Math.min(z, start + 120)
      ribbon(
        scene,
        start,
        end,
        [
          [-5.5, 0],
          [5.5, 0],
        ],
        paint.road,
      )
      for (const k of [-1, 1]) {
        ribbon(
          scene,
          start,
          end,
          [
            [5.48, 0],
            [5.48, 0.28],
            [5.81, 0.28],
            [5.81, -0.36],
            [5.4, -0.58],
            [0, -0.58],
          ].map(([x, y]) => [k * x, y]),
          strip,
          ['#723451', '#ff6318', '#ffae30', '#fa3f15', '#595375', '#58658c'],
        )
        ribbon(
          scene,
          start,
          end,
          [
            [5.18 * k, 0.05],
            [5.25 * k, 0.05],
          ],
          strip,
          ['#fc6315', '#ff8c22'],
        )
      }
    }
    for (let d = a; d <= z; d += 7) {
      const f = frame(d)
      for (const k of [-1, 1]) {
        b.add(box, f.at(k * 5.63, 0.32), [0.35, 0.09, 1.45], '#fff5e7', f.q, solid)
      }
    }
  }
  for (const d of pads) {
    if (d === launchPad) {
      ribbon(
        scene,
        d - 3,
        flights[1],
        [
          [-2.5, 0.04],
          [2.5, 0.04],
        ],
        launch,
      )
      continue
    }
    const f = frame(d)
    b.add(box, f.at(0, 0.093), [4, 0.12, 7], 'white', f.q, boost)
  }
  const obstacles = new T.Group()
  scene.add(obstacles)
  const barriers = new Map<number, T.InstancedMesh>()
  const piece = new T.Object3D()
  function scatter(d: number, age: number, impact: number) {
    const bar = barriers.get(d)!
    bar.visible = age < 0.48
    if (!bar.visible) return
    for (let i = 0; i < 8; i++) {
      const x = i - 3.5,
        side = x < impact ? -1 : 1
      const spread = age * (32 - 24 * age)
      piece.position.set(x + side * spread, 0.72 + age * (6 + (i % 3) * 2 - 23 * age), -age * (1 + (i % 3)))
      piece.rotation.set(age * (i - 3) * 4, age * side * 6, age * side * 9)
      piece.scale.set(1, 1.18, 0.36).multiplyScalar(1 - age * 1.9)
      piece.updateMatrix()
      bar.setMatrixAt(i, piece.matrix)
    }
    bar.instanceMatrix.needsUpdate = true
  }
  for (const [d, x] of walls) {
    const f = frame(d),
      w = x === 0 ? 6.2 : 6
    const bar = new T.InstancedMesh(box, sign, 8)
    bar.position.copy(f.at(x))
    bar.quaternion.copy(f.q)
    bar.scale.x = w / 8
    bar.boundingSphere = new T.Sphere(new V(), 12)
    obstacles.add(bar)
    barriers.set(d, bar)
    scatter(d, 0, 0)
    for (const k of [-1, 1]) {
      b.add(box, f.at(x + (k * w) / 2, 0.76), [0.28, 1.52, 0.68], '#273953', f.q)
      b.add(box, f.at(x + (k * w) / 2, 1.58), [0.26, 0.16, 0.58], '#ffef66', f.q, solid)
    }
    for (let j = 1; j <= 3; j++)
      b.add(box, frame(d - j * 2).at(x, 0.03), [w, 0.04, 0.35], '#ff4331', f.q, solid)
  }
  const railMetal = new T.MeshPhongMaterial({
    vertexColors: true,
    side: T.DoubleSide,
    specular: '#fff7be',
    shininess: 26,
  })
  for (const s of branches) {
    for (let j = 1; j <= 3; j++) {
      const d = s - j * 4
      for (const side of [-1, 1]) {
        const a = frame(d - 1).at(rail(0).x + side * 1.12, 0.045)
        const tip = frame(d).at(rail(0).x, 0.045)
        b.beam(a, tip, 0.28, '#ffbd22', box, solid)
      }
    }
    ribbon(
      scene,
      s,
      s + railLength,
      [
        [-0.36, -0.48],
        [-0.47, -0.31],
        [-0.47, 0],
        [-0.4, 0.085],
        [-0.33, 0.085],
        [-0.29, 0.035],
        [0, 0.049],
        [0.29, 0.035],
        [0.33, 0.085],
        [0.4, 0.085],
        [0.47, 0],
        [0.47, -0.31],
        [0.36, -0.48],
      ],
      railMetal,
      [
        '#53294a',
        '#b65512',
        '#ff9200',
        '#fffac7',
        '#ffcd33',
        '#a55006',
        '#ffc627',
        '#a55006',
        '#ffcd33',
        '#fffac7',
        '#ff9200',
        '#b65512',
        '#53294a',
      ],
      true,
    )
    for (let i = 4; i < railLength; i += 4) {
      const launchZone = i >= railLength - 40
      if (!launchZone && i % 8 !== 4) continue
      const f = frame(s + i),
        o = rail(i)
      const q = f.q
        .clone()
        .multiply(
          new T.Quaternion().setFromEuler(
            new T.Euler(Math.atan(o.slope * 0.5), -Math.atan(o.slope), 0, 'YXZ'),
          ),
        )
      b.add(
        box,
        f.at(o.x, o.y + 0.058),
        launchZone ? [0.16, 0.02, 1.9] : [0.094, 0.012, 1.45],
        launchZone ? '#66ffff' : '#fffcc4',
        q,
        solid,
      )
      if (launchZone) {
        for (const side of [-1, 1]) {
          b.add(box, f.at(o.x + side * 0.52, o.y + 0.1), [0.08, 0.05, 1.75], '#39f6ff', q, solid)
        }
      }
      if (i % 16 === 12) {
        b.add(box, f.at(o.x, o.y - 0.26), [1.07, 0.43, 0.62], '#a84214', q)
        b.beam(f.at(5, -0.5), f.at(o.x, o.y - 0.27), 0.3, '#ffc363')
      }
    }
  }
  const hoops = airGates.map(({ d, x }) => hoop(b, d, x))
  sunGate(b, 83, 7.5)
  sunGate(b, flights[1] + 52, 11.5)
  const flag = new T.MeshBasicMaterial({
    map: canvasMap(512, 128, (c) => {
      for (let x = 0; x < 16; x++)
        for (let y = 0; y < 4; y++) {
          c.fillStyle = (x + y) % 2 ? '#fff' : '#13182a'
          c.fillRect(x * 32, y * 32, 32, 32)
        }
    }),
  })
  const end = frame(finish)
  b.add(box, end.at(0, 0.04), [11, 0.07, 2.8], 'white', end.q, flag)
  for (const side of [-1, 1]) {
    for (const offset of [14, 28, 42]) {
      const f = frame(finish - offset)
      const base = f.at(side * 5.84, 0.18)
      const tip = f.at(side * 6.34, 4.6)
      b.beam(base, tip, 0.72, '#b72b32', box)
      b.beam(f.at(side * 5.53, 0.24), f.at(side * 6.03, 4.55), 0.48, '#11213a', box)
      const front = new V(0, 0, 0.24).applyQuaternion(f.q)
      b.beam(
        f.at(side * 5.45, 0.63).add(front),
        f.at(side * 5.86, 4.18).add(front),
        0.16,
        '#64ffff',
        box,
        solid,
      )
      b.add(box, tip, [0.9, 0.42, 0.8], '#ffbd25', f.q)
    }
  }
  b.build(scene)
  let collision: { d: number; at: number; impact: number } | undefined
  return {
    hit(d: number, at: number, x: number) {
      collision = { d, at, impact: x / barriers.get(d)!.scale.x }
    },
    update(now: number, distance: number) {
      paint.update(distance, now)
      // Let the camera pass through the rim when the rider misses the centre.
      for (const hoop of hoops) {
        const opacity = 1 - smoothstep(distance - hoop.d, 0, 5)
        for (const material of hoop.materials) {
          material.opacity = opacity
          material.visible = opacity > 0
        }
      }
      if (!collision) return
      const { d, at, impact } = collision
      scatter(d, now - at, impact)
      if (!barriers.get(d)!.visible) collision = undefined
    },
    reset() {
      collision = undefined
      for (const d of barriers.keys()) scatter(d, 0, 0)
    },
  }
}
