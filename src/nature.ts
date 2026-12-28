import * as T from 'three'
import { canvasMap } from './art'
import { tau, sin, cos, lerp, range, random } from './course'

// Tileable value noise. Separate frequencies can be sampled together in a single lookup.
function field() {
  const n = 256,
    values = new Uint8Array(n * n * 4)
  const levels = [4, 8, 16, 32, 64, 128].map((size) => {
    const grid = Float32Array.from({ length: size * size }, () => random())
    const sample = (x: number, y: number) => grid[(y % size) * size + (x % size)]
    const fade = (t: number) => t * t * (3 - 2 * t)
    return (px: number, py: number) => {
      const x = (px * size) / n,
        y = (py * size) / n,
        i = Math.floor(x),
        j = Math.floor(y)
      return lerp(
        lerp(sample(i, j), sample(i + 1, j), fade(x - i)),
        lerp(sample(i, j + 1), sample(i + 1, j + 1), fade(x - i)),
        fade(y - j),
      )
    }
  })
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      const [a, b, c, d, e, f] = levels.map((fn) => fn(x, y)),
        i = 4 * (y * n + x)
      values[i] = 255 * (a * 0.43 + b * 0.25 + c * 0.16 + d * 0.09 + e * 0.05 + f * 0.02)
      values[i + 1] = 255 * (c * 0.5 + d * 0.28 + e * 0.14 + f * 0.08)
      values[i + 2] = 255 * (e * 0.65 + f * 0.35)
      values[i + 3] = 255 * random()
    }
  const tex = new T.DataTexture(values, n, n)
  tex.wrapS = tex.wrapT = T.RepeatWrapping
  tex.generateMipmaps = true
  tex.magFilter = T.LinearFilter
  tex.minFilter = T.LinearMipmapLinearFilter
  tex.needsUpdate = true
  return tex
}
export const noise = field()
// Use world coordinates so the stone strata continue across neighbouring formations.
export const terrain = new T.MeshLambertMaterial()
terrain.onBeforeCompile = (shader) => {
  shader.uniforms.grain = { value: noise }
  shader.vertexShader =
    'varying vec3 ground;varying float relief;\n' +
    shader.vertexShader.replace(
      '#include <begin_vertex>',
      `
    #include <begin_vertex>
    ground=(instanceMatrix*vec4(position,1.)).xyz;
    relief=position.y;
  `,
    )
  shader.fragmentShader =
    'uniform sampler2D grain;varying vec3 ground;varying float relief;\n' +
    shader.fragmentShader.replace(
      '#include <color_fragment>',
      `
    #include <color_fragment>
    vec3 p=ground;
    vec3 turf=texture2D(grain,(p.xz+p.y*vec2(.32,-.67))*.087).rgb;
    vec3 grit=texture2D(grain,(p.xz+vec2(p.y*.31,p.y*.6))*.39).gba;
    if(diffuseColor.g>diffuseColor.r){
      float mask=smoothstep(.15,.85,turf.r+.36*(grit.r-.5));
      diffuseColor.rgb=mix(vec3(.035,.23,.025),diffuseColor.rgb*vec3(1.06,1.07,.77),mask);
      diffuseColor.rgb*=.55+.42*grit.b+.44*turf.b+.41*relief;
      diffuseColor.rgb+=vec3(.22,.27,.05)*smoothstep(.66,.93,grit.g)*mask;
    }else{
      vec2 coord=vec2((p.x+p.z*.85)*.034,p.y*.073);
      vec3 rock=texture2D(grain,coord).rgb;
      float strata=p.y*.43+rock.r*.64+.21*turf.g+.14*grit.r;
      float crack=smoothstep(.71,.99,cos(strata*6.283));
      vec3 shade=mix(vec3(.43,.56,.82),vec3(1.3,1.02,.86),smoothstep(-.85,.76,relief));
      diffuseColor.rgb*=shade*(.45+.9*rock.r+.55*rock.b+.48*(grit.g-.5)-.18*crack);
      diffuseColor.rgb+=vec3(.08,.032,.011)*smoothstep(.52,.86,rock.g)*max(relief,0.);
    }
  `,
    )
}

// Water follows a rounded lip, then fans out and dissolves into spray below the islands.
export const falls = new T.PlaneGeometry(1, 1, 8, 32)
const verts = falls.attributes.position
for (let i = 0; i < verts.count; i++) {
  const x = verts.getX(i),
    v = 1 - falls.attributes.uv.getY(i),
    t = v * v
  verts.setXYZ(
    i,
    x * (1 + t * 0.24),
    0.5 - t,
    Math.min(0, Math.sqrt(t) * 2.6 - 0.28) + 0.036 * cos(x * 6) + 0.18 * t,
  )
}
export const flowTime = { value: 0 }
export const water = new T.MeshBasicMaterial({
  transparent: true,
  depthWrite: false,
  side: T.DoubleSide,
  forceSinglePass: true,
})
water.onBeforeCompile = (shader) => {
  shader.uniforms.grain = { value: noise }
  shader.uniforms.time = flowTime
  shader.vertexShader =
    'varying vec2 fallsUv;\n' +
    shader.vertexShader.replace(
      '#include <begin_vertex>',
      `
    #include <begin_vertex>
    fallsUv=vec2(uv.x,.5-position.y);
  `,
    )
  shader.fragmentShader =
    'varying vec2 fallsUv;uniform sampler2D grain; uniform float time;\n' +
    shader.fragmentShader.replace(
      '#include <color_fragment>',
      `
    vec2 uv=fallsUv;
    float t=sqrt(max(uv.y,0.));
    vec3 drops=texture2D(grain,vec2(uv.x*.72,t*1.3-time*.39)).rgb;
    float u=uv.x+.075*(drops.r-.5);
    float edge=min(u,1.-u);
    vec3 foam=texture2D(grain,vec2(u*1.36,t*.48-time*.17)).rgb;
    float stream=smoothstep(.42,.83,foam.g+.34*(drops.b-.5));
    float froth=1.-smoothstep(.01,.16,t)+.53*stream+.27*(1.-smoothstep(.0,.17,edge));
    vec3 base=mix(vec3(.006,.28,.52),vec3(.12,.92,.95),foam.r+.31*drops.g);
    diffuseColor.rgb=mix(base,vec3(.83,1.,1.),clamp(froth,0.,1.));
    diffuseColor.a=smoothstep(-.03,.075,edge)*(.7+.3*stream)*(1.-smoothstep(.46,.97,uv.y+.14*drops.g));
  `,
    )
}

// Paint clusters as one cutout per twig, retaining the small petals at the silhouette.
function foliageMap(rose: boolean) {
  return canvasMap(256, 256, (c) => {
    for (let i = 0; i < 630; i++) {
      const a = range(0, tau),
        r = 110 * Math.sqrt(1 - i / 630),
        x = 128 + r * cos(a),
        y = 128 + r * sin(a)
      const light = (1 - y / 256) * 0.5 + (1 - r / 110) * 0.3 + range(-0.09, 0.18)
      c.fillStyle = rose
        ? `hsl(${range(322, 344)} 82% ${45 + light * 56}%)`
        : `hsl(${range(71, 118)} 76% ${15 + light * 41}%)`
      c.beginPath()
      c.ellipse(x, y, range(6, 17), range(3, 9), a + range(-1, 1), 0, tau)
      c.fill()
    }
    for (let i = 0; i < (rose ? 136 : 39); i++) {
      const a = range(0, tau),
        r = range(30, 116),
        x = 128 + r * cos(a),
        y = 122 + r * sin(a),
        s = range(2.2, rose ? 4 : 8)
      c.fillStyle = rose
        ? `hsl(${range(324, 350)} 95% ${range(68, 98) - y * 0.03}%)`
        : `hsl(${range(310, 370)} 100% ${range(55, 96)}%)`
      for (let j = 0; j < 5; j++) {
        const b = a + (j * tau) / 5
        c.beginPath()
        c.ellipse(x + s * cos(b), y + s * sin(b), s, s * 0.65, b, 0, tau)
        c.fill()
      }
      c.fillStyle = '#ffe59a'
      c.beginPath()
      c.arc(x, y, s * 0.45, 0, tau)
      c.fill()
    }
  })
}
export const blossom = new T.MeshBasicMaterial({ map: foliageMap(true), side: T.DoubleSide, alphaTest: 0.46 })
export const shrub = new T.MeshLambertMaterial({
  map: foliageMap(false),
  side: T.DoubleSide,
  alphaTest: 0.42,
})
// Bias patch lighting upwards so crossing cards read as a bed of flowers.
shrub.onBeforeCompile = (shader) => {
  shader.fragmentShader = shader.fragmentShader.replace(
    '#include <normal_fragment_begin>',
    `
    #include <normal_fragment_begin>
    normal=normalize((viewMatrix*vec4(0.,1.,0.,0.)).xyz+.24*normal);
  `,
  )
}
