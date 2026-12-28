import * as T from 'three'
import { V, range, random, tau } from './course'

export function canvasMap(w: number, h: number, paint: (ctx: CanvasRenderingContext2D) => void) {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  paint(c.getContext('2d')!)
  const tex = new T.CanvasTexture(c)
  tex.colorSpace = T.SRGBColorSpace
  tex.anisotropy = 4
  return tex
}
export const box = new T.BoxGeometry(),
  ball = new T.DodecahedronGeometry(1),
  pebble = new T.IcosahedronGeometry(1)
export const pole = new T.CylinderGeometry(0.72, 1, 1, 7)
export const flat = new T.MeshLambertMaterial({ flatShading: true })
export const solid = new T.MeshBasicMaterial()
const helper = new T.Object3D(),
  up = new V(0, 1, 0)
// Group static scenery by material, geometry and section for frustum culling.
export class Batches {
  groups = new Map<
    string,
    { geo: T.BufferGeometry; mat: T.Material; transforms: T.Matrix4[]; colors: T.Color[] }
  >()
  add(
    geo: T.BufferGeometry,
    pos: T.Vector3,
    size: number[],
    color: string | T.Color,
    rot?: T.Quaternion | number,
    mat: T.Material = flat,
  ) {
    const key = `${geo.id}/${mat.uuid}/${Math.floor(pos.z / 140)}`
    if (!this.groups.has(key)) this.groups.set(key, { geo, mat, transforms: [], colors: [] })
    const g = this.groups.get(key)!
    helper.position.copy(pos)
    helper.scale.fromArray(size)
    if (rot instanceof T.Quaternion) helper.quaternion.copy(rot)
    else helper.rotation.set(0, rot ?? 0, 0)
    helper.updateMatrix()
    g.transforms.push(helper.matrix.clone())
    g.colors.push(new T.Color(color))
  }
  beam(
    a: T.Vector3,
    b: T.Vector3,
    r: number,
    color: string,
    shape: T.BufferGeometry = pole,
    mat: T.Material = flat,
  ) {
    const dir = b.clone().sub(a)
    this.add(
      shape,
      a.clone().lerp(b, 0.5),
      [r, dir.length(), r],
      color,
      new T.Quaternion().setFromUnitVectors(up, dir.normalize()),
      mat,
    )
  }
  build(scene: T.Scene) {
    for (const g of this.groups.values()) {
      const mesh = new T.InstancedMesh(g.geo, g.mat, g.transforms.length)
      g.transforms.forEach((t, i) => {
        mesh.setMatrixAt(i, t)
        mesh.setColorAt(i, g.colors[i])
      })
      mesh.castShadow = g.mat !== solid && !g.mat.transparent
      mesh.receiveShadow = g.mat instanceof T.MeshLambertMaterial
      mesh.computeBoundingSphere()
      scene.add(mesh)
    }
    this.groups.clear()
  }
}
export const glow = canvasMap(128, 128, (c) => {
  const g = c.createRadialGradient(64, 64, 0, 64, 64, 64)
  g.addColorStop(0, '#fff')
  g.addColorStop(0.25, '#ffffff88')
  g.addColorStop(1, '#ffffff00')
  c.fillStyle = g
  c.fillRect(0, 0, 128, 128)
})
export function halo(parent: T.Object3D, p: T.Vector3, size: number, color: string) {
  const m = new T.Sprite(
    new T.SpriteMaterial({
      map: glow,
      color,
      transparent: true,
      blending: T.AdditiveBlending,
      depthWrite: false,
    }),
  )
  m.position.copy(p)
  m.scale.setScalar(size)
  parent.add(m)
  return m
}
export function sky(scene: T.Scene, grain: T.DataTexture) {
  const dome = new T.Mesh(
    new T.SphereGeometry(600, 48, 24),
    new T.ShaderMaterial({
      uniforms: { grain: { value: grain } },
      side: T.BackSide,
      depthWrite: false,
      vertexShader: `varying vec3 v; void main(){ v=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
      fragmentShader: `uniform sampler2D grain;varying vec3 v;void main(){
      vec3 d=normalize(v);float h=max(d.y,0.);
      vec3 col=mix(vec3(.69,.87,1.),vec3(.012,.27,.98),smoothstep(-.03,.29,h));
      col=mix(col,vec3(.018,.097,.56),smoothstep(.26,.88,h));
      float sun=max(dot(d,normalize(vec3(-.56,.48,-1.))),0.);
      col+=vec3(1.,.89,.65)*(.18*pow(sun,8.)+1.1*pow(sun,260.));
      if(d.y<0.){
        // Two decks slide across each other with the camera's altitude and position.
        vec2 base=cameraPosition.xz/250.;
        vec2 slope=d.xz/max(.03,-d.y)/250.;
        vec3 low=texture2D(grain,base+slope*(cameraPosition.y+147.)).rgb;
        vec3 high=texture2D(grain,base+slope*(cameraPosition.y+94.)).rgb;
        float height=.75*high.r+.19*high.g+.06*high.b;
        vec3 valley=mix(vec3(.035,.08,.35),vec3(.33,.61,.94),smoothstep(.21,.78,low.r));
        vec3 clouds=mix(vec3(.41,.63,.99),vec3(.99,.96,1.),smoothstep(.42,.74,height));
        valley=mix(valley,clouds,smoothstep(.39,.56,height));
        col=mix(col,valley,smoothstep(0.,.36,-d.y));
      }
      gl_FragColor=vec4(col,1.);
      #include <colorspace_fragment>
    }`,
    }),
  )
  dome.renderOrder = -5
  scene.add(dome)
  // Layered, sunlit banks of cumulus clouds.
  for (let k = 0; k < 4; k++) {
    const map = canvasMap(1024, 512, (c) => {
      for (let i = 0; i < 260; i++) {
        const x = range(100, 924),
          t = 1 - Math.abs(x - 512) / 412
        const y = 376 - (0.5 + 0.5 * Math.cos(x * 0.016 + k)) * 115 * t - random() * 145 * t
        const r = range(21, 84) * (0.63 + 0.38 * t)
        const g = c.createRadialGradient(x - r * 0.28, y - r * 0.29, 0, x, y, r)
        g.addColorStop(0, '#ffffff')
        g.addColorStop(0.52, '#fffdfb')
        g.addColorStop(0.74, '#f5faffdd')
        g.addColorStop(0.93, '#eff7ff44')
        g.addColorStop(1, '#c5dfff00')
        c.fillStyle = g
        c.fillRect(x - r, y - r, 2 * r, 2 * r)
      }
      c.globalCompositeOperation = 'source-atop'
      const grad = c.createLinearGradient(0, 135, 0, 464)
      grad.addColorStop(0, '#ffffff11')
      grad.addColorStop(0.62, '#dbe6ff6a')
      grad.addColorStop(1, '#98c6f2fa')
      c.fillStyle = grad
      c.fillRect(0, 0, 1024, 512)
    })
    const mat = new T.MeshBasicMaterial({
      map,
      transparent: true,
      depthWrite: false,
      side: T.DoubleSide,
      fog: false,
    })
    mat.forceSinglePass = true
    mat.onBeforeCompile = (shader) => {
      shader.uniforms.grain = { value: grain }
      shader.fragmentShader =
        'uniform sampler2D grain;\n' +
        shader.fragmentShader.replace(
          '#include <map_fragment>',
          `
        vec3 cloudNoise=texture2D(grain,vMapUv*vec2(3.,1.5)).rgb;
        vec2 warp=(cloudNoise.rg-.5)*vec2(.044,.083);
        vec4 billow=texture2D(map,vMapUv+warp);
        float sunlight=texture2D(map,vMapUv+warp+vec2(-.009,.025)).a;
        billow.rgb*=.88+.23*cloudNoise.r+.08*cloudNoise.g;
        billow.rgb+=vec3(.28,.23,.19)*(1.-sunlight);
        diffuseColor*=billow;
      `,
        )
    }
    for (let i = 0; i < 8; i++) {
      const a = (tau * (i * 4 + k)) / 32,
        height = range(-3, 155)
      const cloud = new T.Mesh(new T.PlaneGeometry(1, 1), mat)
      cloud.position.set(Math.sin(a) * 410, height, -Math.cos(a) * 410)
      cloud.lookAt(0, height, 0)
      cloud.scale.setScalar(range(190, 385))
      cloud.scale.y *= 0.48
      cloud.renderOrder = -4
      dome.add(cloud)
    }
  }
  return dome
}
