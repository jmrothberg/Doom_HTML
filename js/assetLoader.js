import * as T from './vendor/three.module.min.js'

// Indexed Blender meshes. Each vertex holds position, signed normal, joint index,
// then sRGB and an ambient occlusion byte. 255 marks an emissive surface.
async function readMesh(name) {
  const response = await fetch(window.embeddedMeshes?.[name] ?? 'assets/models/' + name + '.mesh')
  if (!response.ok) throw Error('Could not load ' + name)
  const data = await response.arrayBuffer(),
    n = new DataView(data).getUint32(0, true)
  const positions = new Float32Array(n * 3),
    normals = new Int8Array(n * 3),
    joints = new Uint8Array(n),
    colors = new Uint8Array(n * 4)
  const floats = new Float32Array(data, 4, n * 5),
    bytes = new Uint8Array(data, 4)
  for (let i = 0; i < n; i++) {
    positions.set(floats.subarray(i * 5, i * 5 + 3), i * 3)
    normals.set(bytes.subarray(i * 20 + 12, i * 20 + 15), i * 3)
    joints[i] = bytes[i * 20 + 15]
    colors.set(bytes.subarray(i * 20 + 16, i * 20 + 20), i * 4)
  }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.BufferAttribute(positions, 3))
  g.setAttribute('normal', new T.BufferAttribute(normals, 3, true))
  g.setAttribute('joint', new T.BufferAttribute(joints, 1))
  g.setAttribute('tint', new T.BufferAttribute(colors, 4, true))
  g.setIndex(new T.BufferAttribute(new Uint16Array(data, 4 + 20 * n), 1))
  return [name, g]
}
export async function loadMeshes() {
  return Object.fromEntries(
    await Promise.all(
      [
        'rifle',
        'sidearm',
        'arc',
        'hunter',
        'siege',
        'riftmaw',
        'hollowwing',
        'crate',
        'health',
        'ammo',
      ].map(readMesh),
    ),
  )
}
