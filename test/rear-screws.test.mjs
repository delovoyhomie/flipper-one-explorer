import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import { Box3, MeshBasicMaterial, Vector3 } from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'meshoptimizer/decoder'

// Read the same compressed assembly the browser uses, without loading its textures.
async function assembly() {
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
  loader.register(() => ({
    name: 'geometryOnly',
    loadMaterial: async () => new MeshBasicMaterial(),
  }))
  const file = await readFile(new URL('../docs/assets/one.glb', import.meta.url))
  const { scene } = await loader.parseAsync(
    file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength),
    '',
  )
  scene.updateMatrixWorld(true)
  return scene
}

function vertices(part) {
  const points = []
  part.traverse((mesh) => {
    if (!mesh.isMesh) return
    const position = mesh.geometry.getAttribute('position')
    for (let i = 0; i < position.count; i++)
      points.push(new Vector3().fromBufferAttribute(position, i).applyMatrix4(mesh.matrixWorld))
  })
  return points
}

test('the six rear screws sit flush and concentric with their B.1 mounting holes', async () => {
  const scene = await assembly()
  const screws = scene.children.filter((node) => node.name.startsWith('screw'))
  const occupied = new Set()
  const tolerance = 0.003 // Millimetres, allowing for GLB vertex quantization.
  assert.equal(screws.length, 6)

  for (const [part, count] of [
    ['plate', 4],
    ['rail', 2],
  ]) {
    const points = vertices(scene.getObjectByName(part))
    const mounted = screws.filter((screw) => screw.userData.mount === part)
    assert.equal(mounted.length, count)
    for (const screw of mounted) {
      const bounds = new Box3().setFromObject(screw, true)
      const { x, y } = bounds.getCenter(new Vector3())
      const z = bounds.min.z
      occupied.add([x.toFixed(2), y.toFixed(2)].join(','))
      // Both the countersink rim and the through-hole must surround the screw axis.
      for (const radius of [2.4, 1.5]) {
        const octants = new Set()
        for (const p of points) {
          const depth = p.z - z
          if (radius === 2.4 ? Math.abs(depth) > tolerance : depth <= 0 || depth >= 4) continue
          const dx = p.x - x,
            dy = p.y - y
          if (Math.abs(Math.hypot(dx, dy) - radius) < tolerance)
            octants.add(Math.floor((Math.atan2(dy, dx) * 4) / Math.PI) & 7)
        }
        assert.equal(octants.size, 8, screw.name + ' at radius ' + radius + ' mm on ' + part)
      }
    }
  }
  assert.equal(occupied.size, 6)
})
