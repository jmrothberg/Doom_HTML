import * as T from './vendor/three.module.min.js'
import { cover } from './constants.js'
import { paint } from './surfaces.js'

const PI = Math.PI,
  tau = PI * 2
const coal = 0x181f26,
  iron = 0x37424c,
  gray = 0x667079,
  pale = 0x9aabae,
  rust = 0xa33816,
  caution = 0xf79a24
const amber = 0xff7213,
  ice = 0xadfaff,
  white = 0xffedb8

// Batch the fixed architecture into one draw. Dynamic units stay independent.
function builder() {
  const pos = [],
    norm = [],
    tint = [],
    index = []
  const cube = new T.BoxGeometry(),
    cylinder = new T.CylinderGeometry(1, 1, 1, 16)
  const vec = new T.Vector3(),
    rot = new T.Quaternion(),
    scale = new T.Vector3(),
    offset = new T.Vector3()
  function add(x, y, z, w, h, d, color, rz = 0, rx = 0, ry = 0, shape = cube) {
    rot.setFromEuler(new T.Euler(rx, ry, rz, 'YXZ'))
    scale.set(w, h, d)
    offset.set(x, y, z)
    const start = pos.length / 3
    const a = shape.attributes
    for (let i = 0; i < a.position.count; i++) {
      vec.fromBufferAttribute(a.position, i).multiply(scale).applyQuaternion(rot).add(offset)
      pos.push(vec.x, vec.y, vec.z)
      vec.fromBufferAttribute(a.normal, i).divide(scale).applyQuaternion(rot).normalize()
      norm.push(vec.x, vec.y, vec.z)
      if (a.tint) tint.push(a.tint.getX(i), a.tint.getY(i), a.tint.getZ(i), a.tint.getW(i))
      else
        tint.push(
          (color >> 16) / 255,
          ((color >> 8) & 255) / 255,
          (color & 255) / 255,
          [amber, ice, white].includes(color) ? 1 : 0.94,
        )
    }
    for (const i of shape.index.array) index.push(i + start)
  }
  function finish() {
    const g = new T.BufferGeometry()
    g.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
    g.setAttribute('normal', new T.Float32BufferAttribute(norm, 3))
    g.setAttribute('tint', new T.Float32BufferAttribute(tint, 4))
    g.setIndex(index)
    return g
  }
  return {
    add,
    finish,
    tube: (x, y, z, r, h, c, rx = 0, rz = 0) => add(x, y, z, r, h, r, c, rz, rx, 0, cylinder),
  }
}

export function arena(scene, material, models, glow) {
  const { add: box, tube, finish } = builder()
  const floor = builder()
  floor.add(0, -0.1, 0, 28, 0.2, 40, 0x465056)
  const ground = new T.Mesh(floor.finish(), material.ground)
  scene.add(ground)
  const labels = new Map()
  function label(x, y, z, w, h, text, color = '#eee6cf', angle = 0) {
    const key = text + color
    if (!labels.has(key)) {
      const map = paint(512, 256, (c) => {
        c.fillStyle = color
        c.textAlign = 'center'
        c.textBaseline = 'middle'
        c.font = '700 232px Barlow'
        c.fillText(text, 256, 102, 490)
        c.globalCompositeOperation = 'destination-out'
        for (let i = 0; i < 4200; i++)
          c.fillRect(Math.random() * 512, Math.random() * 256, Math.random() * 4, Math.random() * 2)
      })
      labels.set(
        key,
        new T.MeshBasicMaterial({ map, transparent: true, depthWrite: false, opacity: 0.86 }),
      )
    }
    const sign = new T.Mesh(new T.PlaneGeometry(w, h), labels.get(key))
    sign.position.set(x, y, z)
    sign.rotation.y = angle
    scene.add(sign)
  }
  for (const item of cover) {
    const { x, z, h, kind } = item
    if (kind === 'crate') {
      for (let i = 1; i < h; i += 2) box(x, i, z, 1, 1, 1, 0, 0, 0, 0, models.crate)
    }
    if (kind === 'tank') {
      tube(x, 4, z, 1.49, 8, iron)
      for (const y of [0.38, 1, 4, 4.3, 6, 7.62]) tube(x, y, z, 1.57, 0.22, y === 4 ? caution : gray)
      for (const t of [-1, 1]) tube(x - Math.sign(x) * 1.32, 4, z + t * 0.838, 0.127, 8, rust)
    }
    if (kind !== 'pillar') continue
    const s = Math.sign(x)
    box(x, 6, z, 3.2, 12, 3.2, iron)
    for (const t of [-1, 1]) {
      const f = z + t * 1.61
      box(x, 3.55, f, 2.86, 5.74, 0.115, gray)
      box(x, 4.09, f + t * 0.077, 2.78, 3.9, 0.08, rust)
      box(x, 2.29, f + t * 0.128, 2.78, 0.09, 0.02, caution)
      label(
        x,
        4.13,
        f + t * 0.134,
        3.69,
        2.61,
        z === 2 ? '07' : z < 0 ? '08' : '06',
        '#ffeacf',
        t > 0 ? 0 : PI,
      )
      label(x, 5.48, f + t * 0.135, 1.84, 0.341, 'SECTOR', '#fff5de', t > 0 ? 0 : PI)
      for (const u of [-1, 1]) {
        box(x + u * 1.44, 6, f, 0.32, 12, 0.49, coal)
        box(x + u * 1.44, 4.54, f + t * 0.241, 0.129, 5.53, 0.09, gray)
        box(x + u * 1.44, 1.44, f + t * 0.296, 0.113, 2.43, 0.09, amber)
      }
      box(x, 6.36, f + t * 0.25, 2.68, 0.28, 0.71, coal)
      box(x, 6.231, f + t * 0.586, 2.33, 0.08, 0.09, ice)
      box(x, 0.57, f + t * 0.15, 2.91, 1.14, 0.4, coal)
      for (let j = -3; j <= 3; j++)
        box(x + j * 0.343, 0.61, f + t * 0.385, 0.166, 0.79, 0.069, iron, -0.24)
      if (t > 0) {
        glow(x, 6.13, f + 0.7, 0x65dfff, 5, 1.28, 0.36)
        glow(x - s * 1.54, 1.45, f + 0.49, 0xff6413, 2.62, 4.25, 0.5)
      }
    }
    for (let j = -1; j <= 1; j++) {
      tube(x - s * 1.61, 4, z + j * 0.58, 0.255, 8, j === 0 ? rust : gray)
      for (const y of [0.6, 2.13, 5.5, 7.2]) tube(x - s * 1.61, y, z + j * 0.58, 0.3, 0.156, coal)
    }
    for (const y of [0.34, 6.83, 7.57, 9.64]) box(x, y, z, 3.88, 0.48, 3.84, coal)
    box(x - s * 2.5, 8.65, z, 0.63, 5.31, 1.26, iron, s * 0.71)
    box(x - s * 2.5, 8.65, z + 0.66, 0.23, 5.28, 0.17, gray, s * 0.71)
    box(s * 4.45, 6.89, z, 0.84, 0.45, 4.52, coal)
    box(s * 4.45, 6.64, z, 0.5, 0.063, 4.25, ice)
    glow(s * 4.45, 6.58, z, 0x64dfff, 5.53, 2.11, 0.39)
  }
  // Service galleries and suspension trusses
  for (const s of [-1, 1]) {
    box(s * 14.15, 6, 0, 0.3, 12, 40, iron)
    box(0, 6, s * 20.19, 28, 12, 0.38, iron)
    box(s * 11.64, 5.87, 0, 5, 0.45, 40, coal)
    for (let i = -19; i < 20; i += 2) {
      box(s * 13.88, 3, i, 0.22, 5.29, 1.83, gray)
      box(s * 13.7, 3, i + 0.955, 0.32, 5.83, 0.15, coal)
      box(s * 9.18, 6.74, i, 0.083, 1.4, 0.085, caution)
      box(s * 9.14, 5.81, i, 0.18, 0.55, 1.8, gray)
      if (i % 4 === 1 || i % 4 === -3) {
        box(s * 13.39, 4.82, i, 0.39, 0.157, 2.8, ice)
        box(s * 13.5, 8.36, i, 0.8, 2.34, 3.85, coal)
        box(s * 13.04, 8.36, i, 0.085, 1.91, 3.42, 0x4c8c9a)
        for (const u of [-1, 0, 1]) box(s * 12.97, 8.36, i + u, 0.114, 2.16, 0.074, coal)
        box(s * 13, 9.42, i, 0.22, 0.129, 3.58, ice)
      }
    }
    for (const h of [6.55, 7.27]) tube(s * 9.18, h, 0, 0.062, 40, caution, PI / 2)
    for (let j = 0; j < 4; j++) {
      tube(s * (6.64 + j * 0.86), 10.26, 0, 0.397, 40, j === 1 ? rust : gray, PI / 2)
      tube(s * (2.82 + j * 0.45), 11.4, 0, 0.2, 40, iron, PI / 2)
    }
    for (let x = -12; x <= 12; x += 3) {
      box(x, 5, s * 19.89, 2.88, 10, 0.22, gray)
      box(x, 4.2, s * 19.74, 2.64, 5.39, 0.13, iron)
      for (const h of [0.24, 7, 7.5]) box(x, h, s * 19.59, 2.9, 0.33, 0.34, coal)
      box(x, 7.23, s * 19.51, 2.54, 0.11, 0.18, ice)
      for (let i = 0; i < 7; i++) box(x, 2 + i * 0.59, s * 19.62, 2.52, 0.093, 0.21, coal)
    }
  }
  box(0, 12.1, 0, 28, 0.2, 40, coal)
  for (let z = -18; z < 20; z += 4) {
    box(0, 10.84, z, 28, 0.42, 0.41, iron)
    box(0, 9.52, z, 28, 0.29, 0.48, gray)
    for (let j = -7; j < 7; j++) box(j * 2 + 1, 10.17, z, 0.16, 2.42, 0.17, iron, j % 2 ? 0.99 : -0.99)
    for (const x of [-1.07, 1.07]) {
      box(x, 11.53, z, 1.39, 0.26, 3.73, 0x5f929b)
      box(x, 11.39, z, 0.39, 0.08, 3.47, ice)
    }
  }
  for (const s of [-1, 1]) {
    for (let i = 0; i < 4; i++) {
      tube(s * (6.5 + i * 0.65), 4, -19, 0.3, 8, gray)
      for (const h of [1, 4, 7]) tube(s * (6.5 + i * 0.65), h, -19, 0.36, 0.26, rust)
    }
    for (let z = -18; z < 20; z += 6) {
      box(s * 5, 0.036, z, 0.29, 0.072, 1.44, coal)
      box(s * 5, 0.078, z, 0.151, 0.029, 1.28, amber)
    }
  }
  // Reactor airlock
  const cy = 4.25
  tube(0, cy, -19.11, 5.82, 1.28, coal, PI / 2)
  for (const [r, z, col] of [
    [5.36, -18.42, gray],
    [5.16, -18.37, coal],
    [4.67, -18.32, rust],
    [4.51, -18.24, amber],
    [4.34, -18.19, coal],
    [3.75, -18.12, iron],
    [3.54, -18.07, amber],
    [3.45, -18.01, coal],
    [2.02, -17.95, rust],
    [1.91, -17.88, amber],
    [1.75, -17.81, iron],
    [1.36, -17.76, coal],
    [0.88, -17.71, amber],
    [0.61, -17.66, white],
  ]) {
    const g = new T.CylinderGeometry(1, 1, 1, 80)
    box(0, cy, z, r, 0.09, r, col, 0, PI / 2, 0, g)
  }
  for (let i = 0; i < 40; i++) {
    const a = (tau * i) / 40
    function ring(r, z, w, h, d, c, b = 0) {
      box(r * Math.sin(a), cy + r * Math.cos(a), z, w, h, d, c, b - a)
    }
    ring(5.11, -18.11, 0.55, 1.21, 0.49, i % 5 === 0 ? rust : iron)
    ring(4.9, -17.85, 0.34, 0.18, 0.12, i % 5 === 0 ? white : gray)
    ring(3.97, -17.91, 0.41, 0.29, 0.41, gray)
    ring(2.72, -17.96, 0.23, 1.48, 0.128, iron, 0.36)
    if (i % 5 === 0) glow(4.43 * Math.sin(a), cy + 4.43 * Math.cos(a), -17.42, 0xff560c, 4, 4, 0.69)
  }
  glow(0, cy, -17.25, 0xff5100, 21, 21, 0.8)
  glow(0, cy, -17.21, 0xff7815, 11, 0.87, 0.95)
  scene.add(new T.Mesh(finish(), material.world))
  return ground
}
