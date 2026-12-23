import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Game, trace } from '../js/simulation.js'
import { dist, cover } from '../js/constants.js'

const step = 1 / 90
function game() {
  const g = new Game(
    { impact() {}, shot() {} },
    { play() {} },
    { id: 'tester', host: true, send() {}, tick() {} },
  )
  g.finish = (won) => {
    g.mode = won ? 'won' : 'lost'
  }
  g.mode = 'play'
  return g
}
function tick(g, n) {
  for (let i = 0; i < n; i++) g.update(step)
}

test('ready screen holds fire and damage until engagement', () => {
  const g = game()
  g.mode = 'ready'
  tick(g, 1800)
  assert.equal(g.player.hp, 100)
  assert.equal(g.bolts.length, 0)
  assert.equal(g.monsters.length, 5)
})

test('covered targets take no damage, and the same crate stops movement', () => {
  const g = game()
  const m = g.monsters[0]
  Object.assign(g.player, { x: 4.6, z: 9, pitch: 0 })
  g.monsters = [m]
  Object.assign(m, { x: 4.6, z: 3, y: 1.68 })
  assert.ok(Math.abs(trace(g.player, { x: 0, y: 0, z: -1 }) - 2.4) < 1e-6)
  g.shoot()
  assert.equal(m.hp, m.max)
  g.keys.add('KeyW')
  for (let i = 0; i < 90; i++) g.move(step)
  assert.ok(g.player.z > 7 && g.player.z < 7.1)
})

test('core hits deal double damage and reloads conserve rounds', () => {
  const g = game()
  const m = g.monsters[2]
  g.shoot()
  assert.equal(m.max - m.hp, 48)
  g.load()
  tick(g, 130)
  assert.equal(g.ammo[0], 32)
  assert.equal(g.reserve[0], 159)
  g.change(1)
  g.ammo[1] = 0
  g.load()
  tick(g, 92)
  assert.equal(g.ammo[1], 14)
  assert.equal(g.reserve[1], Infinity)
})

test('an idle player can die and restart with a clean arena', () => {
  const g = game()
  tick(g, 90 * 70)
  assert.equal(g.mode, 'lost')
  g.reset()
  assert.equal(g.player.hp, 100)
  assert.equal(g.bolts.length, 0)
  assert.equal(g.wave, 1)
})

test('all five waves can reach a stationary marksman and end in victory', () => {
  const original = Math.random
  let seed = 710
  Math.random = () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296
  try {
    const g = game(),
      p = g.player
    let wave = 0
    for (let i = 0; i < 90 * 110 && g.mode === 'play'; i++) {
      if (g.wave !== wave) {
        wave = g.wave
        for (const m of g.monsters)
          for (const b of cover) {
            assert.ok(
              Math.abs(m.x - b.x) >= b.w / 2 + 0.65 || Math.abs(m.z - b.z) >= b.d / 2 + 0.65,
            )
          }
      }
      const m = g.monsters
        .filter((m) => trace(p, { x: m.x - p.x, y: m.y - p.y, z: m.z - p.z }) >= 1)
        .sort((a, b) => dist(a, p) - dist(b, p))[0]
      g.firing = !!m
      if (m) {
        p.face = Math.atan2(p.x - m.x, p.z - m.z)
        p.pitch = Math.atan2(m.y - p.y, dist(m, p))
      }
      g.update(step)
    }
    assert.equal(g.mode, 'won')
    assert.equal(g.kills, 45)
    assert.equal(wave, 5)
  } finally {
    Math.random = original
  }
})

test('Riftmaw commits to its swipe and a sidestep avoids the hit', () => {
  for (const dodge of [true, false]) {
    const g = game()
    const m = g.monsters.find((m) => m.kind === 4)
    g.monsters = [m]
    Object.assign(m, { x: 0, z: g.player.z - 1.8, cd: 0 })
    tick(g, 1)
    assert.ok(m.wind > 0.5)
    if (dodge) g.keys.add('KeyA')
    tick(g, 49)
    assert.equal(g.player.hp, 100)
    tick(g, 5)
    assert.ok(m.strike > 0)
    assert.equal(g.player.hp, dodge ? 100 : 86)
    assert.equal(g.bolts.length, 0)
  }
})

test('Hollowwing telegraphs acid fire and the projectile hits a stationary player', () => {
  const g = game()
  const m = g.monsters.find((m) => m.kind === 5)
  g.monsters = [m]
  Object.assign(m, { x: 0, z: g.player.z - 7, cd: 0 })
  tick(g, 60)
  assert.ok(m.wind > 0)
  assert.equal(g.bolts.length, 0)
  tick(g, 13)
  assert.equal(g.bolts.length, 1)
  assert.ok(g.bolts[0].acid)
  tick(g, 90)
  assert.equal(g.player.hp, 88)
})

test('monsters take critical headshots and normal torso damage', () => {
  const g = game()
  const m = g.monsters.find((m) => m.kind === 4)
  g.monsters = [m]
  Object.assign(m, { x: 0, z: g.player.z - 5, face: 0 })
  g.player.pitch = Math.atan2(m.y + 0.44 - g.player.y, 5 - 0.38)
  g.shoot()
  assert.equal(m.max - m.hp, 48)
  g.cool = 0
  g.recoil = 0
  g.player.pitch = Math.atan2(m.y - g.player.y, 5)
  g.shoot()
  assert.equal(m.max - m.hp, 72)
})
