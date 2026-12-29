import * as T from 'three'
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js'
import { V, PI, cos, sin, frame, wetSections, wetLength } from './course'

export function raceEffects(renderer: T.WebGLRenderer, scene: T.Scene) {
  const buffer = new T.WebGLRenderTarget(1, 1, { samples: 2, colorSpace: T.SRGBColorSpace })
  const size = new T.Vector2()
  const speed = { value: 0 }
  const blur = new FullScreenQuad(new T.ShaderMaterial({
    uniforms: { image: { value: buffer.texture }, speed },
    depthTest: false,
    depthWrite: false,
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = vec4(position.xy,0.,1.);
      }`,
    fragmentShader: `
      uniform sampler2D image;
      uniform float speed;
      varying vec2 vUv;
      void main() {
        vec2 ray = vUv - vec2(.5,.52);
        float edge = smoothstep(.28,.59,length(ray));
        vec3 c = texture2D(image,vUv).rgb;
        if(edge>0.) {
          vec2 delta = ray * (.012*speed*edge);
          for(int i=1;i<=5;i++) c += texture2D(image,vUv-delta*float(i)).rgb;
          c /= 6.;
        }
        gl_FragColor = vec4(c,1.);
        #include <colorspace_fragment>
      }`,
  }))

  const ripples = new T.InstancedMesh(
    new T.RingGeometry(0.91, 1, 32).rotateX(-PI / 2),
    new T.MeshBasicMaterial({ color: 0xd4ffff, transparent: true, opacity: 0.68, depthWrite: false }),
    12,
  )
  const spray = new T.InstancedMesh(new T.OctahedronGeometry(), new T.MeshBasicMaterial(), 144)
  const petals = new T.InstancedMesh(new T.OctahedronGeometry(), new T.MeshBasicMaterial(), 200)
  for (let i = 0; i < petals.count; i++)
    petals.setColorAt(i, new T.Color([0xff4996, 0xffb2d9, 0xffe570, 0xfff3fb][i % 4]))
  for (let i = 0; i < spray.count; i++)
    spray.setColorAt(i, new T.Color(i % 3 ? 0xf3ffff : 0x7deaff))
  for (const mesh of [ripples, spray, petals]) {
    mesh.frustumCulled = false
    scene.add(mesh)
  }
  const particle = new T.Object3D()
  const wake = Array.from({ length: 12 }, () => ({
    at: -1, p: new V(), q: new T.Quaternion(), impact: false,
  }))
  let next = 0
  let last = -1
  function contact(t: number, d: number, x: number, height: number, impact: boolean) {
    if (height > 0 || (!impact && t - last < 0.035)) return
    if (!wetSections.some((s) => d >= s && d < s + wetLength - 4)) return
    const f = frame(d)
    const spot = wake[next]
    spot.at = last = t
    spot.impact = impact
    spot.p.copy(f.at(x, 0.04))
    spot.q.copy(f.q)
    next = (next + 1) % wake.length
  }
  function animate(t: number, finale: number, f: ReturnType<typeof frame>, x: number) {
    let rings = 0, drops = 0
    for (const spot of wake) {
      const age = (t - spot.at) / 0.38
      if (age >= 1) continue
      const power = spot.impact ? 1.65 : 1
      const r = (0.56 + age * 2.6) * power
      particle.position.copy(spot.p)
      particle.quaternion.copy(spot.q)
      particle.scale.set(r, 1, r * 0.66)
      particle.updateMatrix()
      ripples.setMatrixAt(rings++, particle.matrix)
      for (let i = 0; i < 12; i++) {
        const side = i % 2 ? 1 : -1
        const a = spot.at * 93 + i * 7.1
        const lift = (4.2 + 1.8 * sin(a)) * power
        particle.position.set(
          side * (0.82 + age * (3.3 + cos(a)) * power),
          age * (1 - age) * lift,
          -age * (5.5 + sin(a)) - 0.44,
        ).applyQuaternion(spot.q).add(spot.p)
        particle.rotation.set(a, 0, -side * (0.4 + age * 2))
        particle.quaternion.premultiply(spot.q)
        const width = (1 - age) * 0.046 * power
        particle.scale.set(width, width * 3.6, width)
        particle.updateMatrix()
        spray.setMatrixAt(drops++, particle.matrix)
      }
    }
    ripples.count = rings
    spray.count = drops
    if (rings) ripples.instanceMatrix.needsUpdate = spray.instanceMatrix.needsUpdate = true

    petals.visible = finale > 0
    if (!petals.visible) return
    petals.position.copy(f.at(x, 1))
    petals.quaternion.copy(f.q)
    for (let i = 0; i < petals.count; i++) {
      const a = i * 2.4
      const age = finale - (i % 17) * 0.042
      const radius = 1.3 + (1 - Math.exp(-age * 3)) * (1 + i % 8 * 0.48)
      particle.position.set(cos(a) * radius, age * (3 + i % 7 * 0.6 - 2.5 * age), sin(a) * radius)
      particle.rotation.set(a + age * 5, age * 6 + i, a + age)
      particle.scale.set(0.056, 0.112, 0.018).multiplyScalar(age < 0 ? 0 : 1)
      particle.updateMatrix()
      petals.setMatrixAt(i, particle.matrix)
    }
    petals.instanceMatrix.needsUpdate = true
  }
  return {
    contact,
    animate,
    reset() {
      last = -1
      for (const spot of wake) spot.at = -1
    },
    resize() {
      renderer.getDrawingBufferSize(size)
      buffer.setSize(size.x, size.y)
    },
    draw(camera: T.Camera, turbo: number) {
      if (turbo < 0.02) return renderer.render(scene, camera)
      speed.value = turbo
      renderer.setRenderTarget(buffer)
      renderer.render(scene, camera)
      renderer.setRenderTarget(null)
      blur.render(renderer)
    },
  }
}
