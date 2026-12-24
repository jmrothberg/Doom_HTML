export const guns = [
  {
    name: 'Kestrel AR',
    mesh: 'rifle',
    mag: 32,
    supply: 160,
    damage: 24,
    delay: 0.095,
    reload: 1.38,
    kick: 1,
    spread: 0.011,
  },
  {
    name: 'Viper 9',
    mesh: 'sidearm',
    mag: 14,
    supply: Infinity,
    damage: 46,
    delay: 0.24,
    reload: 0.93,
    kick: 1.45,
    spread: 0.004,
  },
  {
    name: 'Arc Cannon',
    mesh: 'arc',
    mag: 8,
    supply: 32,
    damage: 97,
    delay: 0.57,
    reload: 2,
    kick: 2.2,
    spread: 0.001,
  },
]
export const bounds = { x: 14, z: 20, height: 12 }
export const cover = []
function solid(x, z, w, d, h, kind) {
  cover.push({ x, z, w, d, h, kind })
}
for (const s of [-1, 1]) {
  for (const z of [-10, 2, 16]) solid(s * 6.9, z, 3.2, 3.2, 12, 'pillar')
  for (const z of [-15, -4, 9]) solid(s * 12.8, z, 2.4, 3, 8, 'tank')
  solid(s * 4.6, 5.6, 2, 2, 2, 'crate')
  solid(s * 9.8, -7, 2, 2, 2, 'crate')
  solid(s * 2.8, -12, 2, 2, 2, 'crate')
  solid(s * 10.6, 13, 2, 2, 2, 'crate')
}
solid(-6.63, 5.6, 2, 2, 4, 'crate')
solid(-3.1, -3.3, 2, 2, 2, 'crate')
solid(4, -5.2, 2, 2, 4, 'crate')
solid(6.03, -5.2, 2, 2, 2, 'crate')
solid(0, -19.3, 12, 2, 12, 'reactor')
export const supplies = [
  [-9.6, 3, 'health'],
  [9.6, -12, 'health'],
  [0, -6.8, 'health'],
  [-2, 17, 'ammo'],
  [9, 8, 'ammo'],
  [-9, -14, 'ammo'],
]
export const clamp = (x, a, b) => Math.max(a, Math.min(b, x))
export const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z)
