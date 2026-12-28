import * as T from 'three'
import { V, smoothstep } from './course'

// Only the animated rider needs a fresh image each frame. Scenery keeps its cached shadow map.
export function riderProjection(
  renderer: T.WebGLRenderer,
  scene: T.Scene,
  rider: T.Group,
  body: T.Group,
  sunlight: T.Vector3,
) {
  const mirror = new T.PerspectiveCamera(45, 1, 0.1, 30)
  const light = new T.OrthographicCamera(-3.5, 3.5, 3.5, -3.5, 0.1, 20)
  mirror.layers.set(1)
  light.layers.set(1)
  body.traverse((o) => {
    if (o instanceof T.Mesh) o.layers.enable(1)
  })
  for (const o of scene.children) if (o instanceof T.Light) o.layers.enable(1)
  const target = (size: number) =>
    new T.WebGLRenderTarget(size, size, {
      generateMipmaps: true,
      minFilter: T.LinearMipmapLinearFilter,
    })
  const color = target(256)
  const shade = target(128)
  const sun = sunlight.clone().normalize()
  const center = new V()
  const uniforms = {
    rider: { value: new T.Vector4() },
    mirrorMap: { value: color.texture },
    mirrorView: { value: new T.Matrix4() },
    shadeMap: { value: shade.texture },
    shadeView: { value: new T.Matrix4() },
  }
  function capture(camera: T.Camera, map: T.WebGLRenderTarget, matrix: T.Matrix4) {
    camera.lookAt(center)
    renderer.setRenderTarget(map)
    renderer.render(scene, camera)
    matrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse).multiply(rider.matrixWorld)
  }
  return {
    uniforms,
    update(eye: T.Vector3, up: T.Vector3, x: number, height: number, d: number, onRoad: boolean) {
      const incidence = up.dot(sun)
      uniforms.rider.value.set(x, height, d, onRoad ? smoothstep(incidence, 0.12, 0.42) : -1)
      if (!onRoad) return
      center.copy(rider.position).addScaledVector(up, 1)
      // Reflect the camera through the local road tangent, including on banked and inverted sections.
      mirror.position.copy(eye).addScaledVector(up, -2 * (eye.dot(up) - rider.position.dot(up) + height))
      mirror.up.copy(up)
      mirror.zoom = (2 * mirror.position.distanceTo(center) * Math.tan(Math.PI / 8)) / 6.8
      mirror.updateProjectionMatrix()
      capture(mirror, color, uniforms.mirrorView.value)
      if (incidence > 0.12) {
        light.position.copy(center).addScaledVector(sun, 10)
        capture(light, shade, uniforms.shadeView.value)
      }
      renderer.setRenderTarget(null)
    },
  }
}
