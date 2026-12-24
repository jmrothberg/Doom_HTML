import { cover, bounds, clamp, dist, supplies, guns } from './constants.js'

const rand = (a, b) => a + (b - a) * Math.random()
let seq = 0
function id() {
  return (++seq).toString(36) + '-' + Math.random().toString(36).slice(2, 7)
}
function blocked(x, z, r) {
  return (
    Math.abs(x) > bounds.x - r ||
    Math.abs(z) > bounds.z - r ||
    cover.some((b) => Math.abs(x - b.x) < b.w * 0.5 + r && Math.abs(z - b.z) < b.d * 0.5 + r)
  )
}
function move(a, dx, dz, r) {
  if (!blocked(a.x + dx, a.z, r)) a.x += dx
  if (!blocked(a.x, a.z + dz, r)) a.z += dz
}

// Slab intersections use the same dimensions for movement, sight and weapons.
function entry(p, v, b, pad) {
  let near = 0,
    far = Infinity
  for (const k of ['x', 'y', 'z']) {
    const c = k === 'y' ? b.h / 2 : b[k],
      half = (k === 'x' ? b.w : k === 'y' ? b.h : b.d) / 2 + pad
    const offset = c - p[k]
    if (Math.abs(v[k]) < 1e-7) {
      if (Math.abs(offset) > half) return Infinity
    } else {
      const a = (offset - half) / v[k],
        z = (offset + half) / v[k]
      near = Math.max(near, Math.min(a, z))
      far = Math.min(far, Math.max(a, z))
      if (near > far) return Infinity
    }
  }
  return near
}
export function trace(p, v, pad = 0) {
  let d = Infinity
  for (const k of ['x', 'y', 'z']) {
    if (Math.abs(v[k]) < 1e-7) continue
    const wall = k === 'y' ? (v.y > 0 ? bounds.height : 0) : Math.sign(v[k]) * bounds[k]
    d = Math.min(d, (wall - p[k]) / v[k])
  }
  for (const b of cover) d = Math.min(d, entry(p, v, b, pad))
  return d
}
function clear(a, b, r = 0) {
  const v = { x: b.x - a.x, y: (b.y || 1.6) - (a.y || 1.6), z: b.z - a.z }
  return trace({ ...a, y: a.y || 1.6 }, v, r) >= 0.999
}

// A shared navigation graph lets hunters chase around stacks instead of
// sliding indefinitely along a wall. Only replan when sight is blocked.
const nodes = []
for (let x = -13; x <= 13; x += 2)
  for (let z = -19; z <= 19; z += 2) {
    if (!blocked(x, z, 0.72)) nodes.push({ x, z, y: 1.4 })
  }
for (const n of nodes)
  n.edges = nodes.filter((t) => dist(n, t) < 4.6 && t !== n && clear(n, t, 0.68))
function route(a, b) {
  const closest = (p) => {
    let best = null,
      d = Infinity
    for (const n of nodes) {
      const gap = dist(p, n)
      if (gap < d && clear(p, n, p === a ? 0.63 : 0.4)) {
        best = n
        d = gap
      }
    }
    return best || nodes.reduce((best, n) => (dist(p, n) < dist(p, best) ? n : best))
  }
  const start = closest(a),
    end = closest(b)
  const queue = [start],
    prev = new Map([[start, null]])
  for (const n of queue) {
    if (n === end) {
      let step = n
      while (prev.get(step) && !clear(a, step, 0.65)) step = prev.get(step)
      return { x: step.x, z: step.z }
    }
    for (const next of n.edges)
      if (!prev.has(next)) {
        prev.set(next, n)
        queue.push(next)
      }
  }
  return { x: start.x, z: start.z }
}
function raySphere(p, v, m, r) {
  const x = m.x - p.x,
    y = m.y - p.y,
    z = m.z - p.z
  const proj = x * v.x + y * v.y + z * v.z
  const h = r * r - (x * x + y * y + z * z - proj * proj)
  if (h < 0 || proj < 0) return Infinity
  return Math.max(0, proj - Math.sqrt(h))
}

export class Game {
  constructor(view, audio, net) {
    this.view = view
    this.audio = audio
    this.net = net
    this.peers = new Map()
    this.keys = new Set()
    this.time = 0
    this.mode = 'ready'
    this.reset()
  }
  reset() {
    this.roundId = (this.roundId || 0) + 1
    this.player = {
      id: this.net.id,
      x: 0,
      y: 1.68,
      z: 13.5,
      hp: 100,
      pitch: 0.02,
      face: 0,
      score: 0,
    }
    this.slot = 0
    this.ammo = guns.map((w) => w.mag)
    this.reserve = guns.map((w) => w.supply)
    this.wave = 1
    this.intermission = 0
    this.bolts = []
    this.kills = 0
    this.pickups = supplies.map(([x, z, kind]) => ({ x, z, kind, id: id(), cd: 0 }))
    this.monsters = []
    this.spawn()
    this.recoil =
      this.shake =
      this.swap =
      this.reload =
      this.flash =
      this.damage =
      this.cool =
      this.hit =
      this.focus =
      this.run =
      this.speed =
      this.strafe =
        0
    this.vx = this.vz = this.step = this.messageTime = 0
    this.shotPending = false
    this.clearInput()
  }
  clearInput() {
    this.keys.clear()
    this.firing = this.aiming = this.shotPending = false
    this.joyX = this.joyY = 0
  }
  spawn() {
    const positions = [
      [-1.85, 7.67, 1.79],
      [2.62, 4.16, 2.57],
      [0, -5.2, 2.03],
      [-10, -9, 1.53],
      [10.1, 8.6, 2.1],
      [-10, 16, 2],
      [4, -14, 1.89],
      [9, -17, 2.11],
      [-4.14, 10, 1.97],
      [10.4, -2, 1.51],
      [-10, -4, 1.93],
      [2, 17, 1.83],
      [0.2, -9, 1.6],
    ]
    const players = [this.player, ...this.peers.values()]
    if (this.wave > 1)
      for (let i = positions.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1))
        ;[positions[i], positions[j]] = [positions[j], positions[i]]
      }
    const count = 3 + this.wave * 2
    for (let i = 0; i < count; i++) {
      let [x, z, y] = positions[i]
      if (blocked(x, z, 0.76) || (this.wave > 1 && players.some((p) => dist(p, { x, z }) < 5))) {
        const n = nodes.filter(
          (n) =>
            players.every((p) => dist(p, n) > 7) && this.monsters.every((m) => dist(m, n) > 2.7),
        )
        if (n.length) ({ x, z } = n[Math.floor(Math.random() * n.length)])
      }
      const boss = this.wave === 5 && i === 0
      const kind = boss ? 3 : [4, 5, 1, 4, 2, 1, 5, 4, 2][i % 9]
      if (kind === 4) y = 1.53
      if (kind === 5) y = Math.max(y, 2.56)
      const hp = boss
        ? 880
        : kind === 4
          ? 93 + this.wave * 5
          : kind === 5
            ? 74 + this.wave * 4
            : kind === 2
              ? 126 + this.wave * 8
              : 56 + this.wave * 5
      const size = boss ? 1.66 : kind === 4 ? 0.82 : kind === 5 ? 0.81 : kind === 2 ? 1.12 : 0.91
      this.monsters.push({
        x,
        y,
        z,
        home: y,
        id: id(),
        kind,
        size,
        hp,
        max: hp,
        face: Math.atan2(this.player.x - x, this.player.z - z),
        phase: i * 1.83,
        cd: 1.82 + i * 0.62,
        repath: 0,
      })
    }
  }
  note(text, seconds = 1.2) {
    this.message = text
    this.messageTime = seconds
  }
  change(i) {
    if (this.mode !== 'play' || i === this.slot) return
    this.slot = i
    this.reload = 0
    this.swap = 1
    this.cool = 0.24
    this.audio.play('switch')
  }
  load() {
    if (this.reload || !this.reserve[this.slot] || this.ammo[this.slot] >= guns[this.slot].mag)
      return
    this.reload = guns[this.slot].reload
    this.audio.play('reload')
  }
  turn(dx, dy) {
    const k = 0.0021 * (1 - 0.41 * this.focus)
    this.player.face -= dx * k
    this.player.pitch = clamp(this.player.pitch - dy * k, -1.23, 1.23)
  }
  move(dt) {
    const key = (k) => Number(this.keys.has(k))
    const p = this.player
    p.face += (key('ArrowLeft') - key('ArrowRight')) * dt * 2.09
    p.pitch = clamp(p.pitch + (key('KeyI') - key('KeyK')) * dt * 1.4, -1.23, 1.23)
    let f = key('KeyW') + key('ArrowUp') - key('KeyS') - key('ArrowDown') + this.joyY
    let s = key('KeyD') - key('KeyA') + this.joyX
    const mag = Math.max(1, Math.hypot(s, f))
    s /= mag
    f /= mag
    const aim = this.aiming && !this.reload && !this.swap
    this.focus += (Number(aim) - this.focus) * (1 - Math.exp(-dt * 17))
    const sprint = !!(
      f > 0.15 &&
      (key('ShiftLeft') || key('ShiftRight') || this.joyY > 0.92) &&
      !aim &&
      !this.firing
    )
    this.run += (Number(sprint) - this.run) * (1 - Math.exp(-dt * 8))
    const speed = 5.6 + this.run * 3.4 - this.focus * 2.44,
      k = 1 - Math.exp(-dt * 16)
    const a = p.face
    this.vx += ((s * Math.cos(a) - f * Math.sin(a)) * speed - this.vx) * k
    this.vz += ((-s * Math.sin(a) - f * Math.cos(a)) * speed - this.vz) * k
    const x = p.x,
      z = p.z
    move(p, this.vx * dt, this.vz * dt, 0.41)
    this.speed = Math.hypot(p.x - x, p.z - z) / (dt * 5.6)
    this.strafe = s
    this.step += this.speed * dt
    if (this.step > 0.35) {
      this.step = 0
      this.audio.play('step')
    }
  }
  shoot() {
    const slot = this.slot,
      gun = guns[slot],
      p = this.player
    if (this.reload || this.cool > 0 || this.swap > 0) return
    if (!this.ammo[slot]) {
      if (this.reserve[slot]) this.load()
      else this.change(1)
      return
    }
    this.ammo[slot]--
    this.cool = gun.delay
    const spread = gun.spread * (0.24 + this.speed + 0.58 * this.recoil) * (1 - this.focus * 0.88)
    const yaw = p.face + rand(-spread, spread),
      pitch = p.pitch + rand(-spread, spread) + this.recoil * 0.016
    const v = {
      x: -Math.sin(yaw) * Math.cos(pitch),
      y: Math.sin(pitch),
      z: -Math.cos(yaw) * Math.cos(pitch),
    }
    this.flash = 1
    this.shake = 0.004 * gun.kick
    this.recoil = gun.kick
    this.audio.play(gun.mesh)
    let d = trace(p, v),
      target,
      critical = false
    for (const m of [...this.monsters, ...this.peers.values()]) {
      if (m.hp <= 0 || m.idle) continue
      const size = m.size || 0.83
      const organic = m.kind === 4 || m.kind === 5
      const skull = organic
        ? raySphere(
            p,
            v,
            {
              x: m.x + 0.38 * Math.sin(m.face),
              y: m.y + (m.kind === 4 ? 0.44 : 0.24),
              z: m.z + 0.38 * Math.cos(m.face),
            },
            0.364,
          )
        : Infinity
      const legs = m.kind === 4 ? raySphere(p, v, { x: m.x, y: 0.69, z: m.z }, 0.521) : Infinity
      const body = Math.min(raySphere(p, v, m, size * 0.78), skull, legs)
      if (body >= d) continue
      d = body
      target = m
      critical = organic ? isFinite(skull) : !!m.kind && isFinite(raySphere(p, v, m, size * 0.29))
    }
    const point = {
      x: p.x + v.x * (d - 0.04),
      y: p.y + v.y * (d - 0.04),
      z: p.z + v.z * (d - 0.04),
    }
    const damage = gun.damage * (critical ? 2 : 1)
    if (target) {
      this.hit = 0.15
      this.critical = critical
      this.audio.play('hit')
      if (!target.kind) this.net.send({ type: 'damage', target: target.id, damage, source: p.id })
    }
    const shot = { type: 'shot', source: p.id, slot, point, target: target?.id, damage }
    this.view.shot(p, point, slot, true)
    this.net.send(shot)
    if (this.net.host) this.resolve(shot)
    if (!this.ammo[slot] && this.reserve[slot]) this.load()
  }
  resolve(shot) {
    for (const m of [...this.monsters]) {
      const range = Math.hypot(m.x - shot.point.x, m.y - shot.point.y, m.z - shot.point.z)
      let damage = m.id === shot.target ? shot.damage : 0
      if (!damage && shot.slot === 2 && range < 4 && clear(shot.point, m))
        damage = Math.ceil(81 * (1 - range / 4))
      if (!damage) continue
      m.hp -= damage
      m.hit = 0.135
      if (m.hp <= 0) {
        this.monsters.splice(this.monsters.indexOf(m), 1)
        const event = {
          type: 'kill',
          source: shot.source,
          point: { x: m.x, y: m.y, z: m.z },
          score: m.kind >= 4 ? 150 : m.kind * 100,
          beast: m.kind >= 4,
        }
        this.reward(event)
        this.net.send(event)
      }
    }
  }
  reward(event) {
    this.view.impact(event.point, !event.beast)
    this.audio.play(event.beast ? 'death' : 'boom', event.point, this.player)
    if (event.source === this.player.id) {
      this.player.score += event.score
      this.kills++
      this.note(
        '+' +
          event.score +
          '   /   ' +
          (event.pvp ? 'RIVAL DOWN' : event.beast ? 'BEAST DOWN' : 'DRONE DOWN'),
        0.76,
      )
    }
  }
  hurt(n, source, angle) {
    if (this.mode !== 'play') return
    const p = this.player
    const attacker = this.peers.get(source)
    this.incoming = attacker ? Math.atan2(p.x - attacker.x, p.z - attacker.z) : angle
    p.hp = Math.max(0, p.hp - n)
    this.damage = 0.55
    this.shake = 0.029
    this.audio.play('hurt')
    if (!p.hp) {
      if (source)
        this.net.send({
          type: 'kill',
          source,
          point: { x: p.x, y: p.y, z: p.z },
          score: 300,
          pvp: true,
        })
      this.finish(false)
    }
  }
  enemies(dt) {
    const players = [this.player, ...this.peers.values()].filter((p) => p.hp > 0 && !p.idle)
    if (!players.length) return
    for (const m of this.monsters) {
      m.phase += dt
      m.hit = Math.max(0, (m.hit || 0) - dt)
      const p = players.reduce((a, b) => (dist(m, a) < dist(m, b) ? a : b))
      const d = dist(p, m),
        visible = clear(m, p)
      const melee = m.kind === 4,
        flying = m.kind === 5
      if (!melee) m.y = m.home + (flying ? 0.34 : 0.18) * Math.sin(m.phase * 2.25)
      m.cd -= dt
      m.repath -= dt
      if (visible) m.path = null
      else if (!m.path || m.repath <= 0 || dist(m, m.path) < 0.12) {
        m.path = route(m, p)
        m.repath = 0.48
      }
      const goal = m.path || p
      const a = Math.atan2(goal.x - m.x, goal.z - m.z)
      if (melee || flying) {
        m.strike = Math.max(0, (m.strike || 0) - dt)
        m.running = false
        if (m.wind > 0) {
          // Commit to this direction. Stepping aside or getting behind cover
          // during the windup avoids a swipe or the incoming glob.
          if (melee && m.wind < 0.117 && d > 1.32)
            move(m, Math.sin(m.face) * dt * 3.35, Math.cos(m.face) * dt * 3.35, 0.65)
          m.wind = Math.max(0, m.wind - dt)
          if (!m.wind) {
            m.strike = 0.38
            m.cd = melee ? 1.12 : rand(1.92, 2.65)
            const sx = Math.sin(m.face),
              sz = Math.cos(m.face)
            if (melee) {
              for (const victim of players) {
                const range = dist(m, victim)
                if (
                  range > 2.22 ||
                  !clear(m, victim) ||
                  sx * (victim.x - m.x) + sz * (victim.z - m.z) < range * 0.49
                )
                  continue
                const damage = 13 + this.wave
                if (victim === this.player) this.hurt(damage, null, m.face)
                else this.net.send({ type: 'damage', target: victim.id, damage, angle: m.face })
              }
            } else {
              const velocity = 7.4 + this.wave * 0.66
              this.bolts.push({
                id: id(),
                x: m.x,
                y: m.y,
                z: m.z,
                acid: true,
                vx: sx * velocity,
                vz: sz * velocity,
                vy: m.slope * velocity,
                damage: 12,
              })
            }
          }
          continue
        }
        if (m.strike > 0.15) continue
        m.face = a
        if (visible && m.cd <= 0 && d < (melee ? 2.18 : 22)) {
          m.wind = melee ? 0.57 : 0.77
          if (flying) m.slope = (p.y - m.y) / Math.max(1, d)
          continue
        }
      }
      m.face = a
      const boss = m.kind === 3
      const forward = melee
        ? !visible || d > 1.69
          ? 1
          : d < 1.25
            ? -0.75
            : 0
        : !visible || d > 8
          ? 1
          : d < 4.1
            ? -0.89
            : 0.09
      const side = visible && !melee ? Math.sin(m.phase * 1.55) * 0.74 : 0
      const speed = (melee ? 3.07 : flying ? 2.65 : m.kind === 1 ? 2.27 : 1.65) + 0.23 * this.wave
      let dx = (Math.sin(a) * forward + Math.cos(a) * side) * speed
      let dz = (Math.cos(a) * forward - Math.sin(a) * side) * speed
      for (const other of this.monsters) {
        if (other === m) continue
        const gap = Math.max(0.01, dist(m, other)),
          repel = (Math.max(0, (m.size + other.size) * 1.3 - gap) * 2.8) / gap
        dx += (m.x - other.x) * repel
        dz += (m.z - other.z) * repel
      }
      const beforeX = m.x,
        beforeZ = m.z
      move(m, dx * dt, dz * dt, 0.65)
      if (melee) {
        const traveled = Math.hypot(m.x - beforeX, m.z - beforeZ)
        m.running = traveled > dt * 0.31
        m.stride = ((m.stride || 0) + traveled * 4.85) % (2 * Math.PI)
      }
      if (melee || flying) continue
      if (visible && m.cd <= 0 && d < 23) {
        m.cd = rand(2.35, 3.7) - this.wave * 0.16 - (boss ? 0.95 : 0)
        const speed = 6.55 + this.wave * 0.87
        for (const offset of boss ? [-0.22, 0, 0.22] : m.kind === 2 ? [-0.067, 0.067] : [0]) {
          this.bolts.push({
            id: id(),
            x: m.x,
            y: m.y,
            z: m.z,
            vx: Math.sin(a + offset) * speed,
            vz: Math.cos(a + offset) * speed,
            vy: ((p.y - m.y) * speed) / Math.max(1, d),
            damage: m.kind === 1 ? 9 : 13,
          })
        }
        this.audio.play('enemy', m, this.player)
      }
    }
    this.bolts = this.bolts.filter((b) => {
      const v = { x: b.vx * dt, y: b.vy * dt, z: b.vz * dt }
      if (trace(b, v) < 1) {
        this.view.impact(b)
        return false
      }
      b.x += v.x
      b.y += v.y
      b.z += v.z
      for (const p of players)
        if (dist(b, p) < 0.49 && Math.abs(b.y - p.y) < 0.83) {
          const angle = Math.atan2(b.vx, b.vz)
          if (p === this.player) this.hurt(b.damage, null, angle)
          else this.net.send({ type: 'damage', target: p.id, damage: b.damage, angle })
          return false
        }
      return true
    })
    if (this.mode !== 'play') return
    for (const drop of this.pickups) {
      if (drop.cd > 0) {
        drop.cd -= dt
        continue
      }
      for (const p of players) {
        if (dist(p, drop) > 1.18 || (drop.kind === 'health' && p.hp >= 100)) continue
        drop.cd = 16
        if (p === this.player) this.collect(drop.kind)
        else this.net.send({ type: 'supply', target: p.id, kind: drop.kind })
        break
      }
    }
    if (!this.monsters.length) {
      if (!this.intermission) {
        this.intermission = 4.5
        this.bolts = []
        if (this.wave === 5) {
          this.net.send({ type: 'victory' })
          this.finish(true)
        }
      } else if ((this.intermission -= dt) <= 0) {
        this.intermission = 0
        this.wave++
        this.spawn()
        this.net.send({ type: 'wave' })
        this.restock()
      }
    }
  }
  collect(kind) {
    if (kind === 'health') this.player.hp = Math.min(100, this.player.hp + 35)
    else {
      this.reserve[0] += 64
      this.reserve[2] += 8
    }
    this.audio.play('pickup')
    this.note(kind === 'health' ? 'HEALTH RESTORED' : 'AMMO RESTOCKED')
  }
  restock() {
    this.reserve[0] += 32
    this.reserve[2] += 4
    this.player.hp = Math.min(100, this.player.hp + 18)
    this.audio.play('pickup')
    this.note(this.wave === 5 ? 'FINAL WAVE   /   SIEGE' : 'WAVE 0' + this.wave)
  }
  update(dt) {
    if (this.mode === 'ready') {
      this.time += dt
      for (const m of this.monsters) {
        if (m.kind >= 4) m.phase += dt
        if (m.kind !== 4) m.y = m.home + Math.sin(this.time * 1.85 + m.phase) * 0.116
      }
      return
    }
    if (this.mode !== 'play') return
    this.time += dt
    for (const key of ['cool', 'damage', 'hit', 'messageTime'])
      this[key] = Math.max(0, this[key] - dt)
    this.swap = Math.max(0, this.swap - dt * 4.7)
    this.recoil *= Math.exp(-dt * 14)
    this.flash *= Math.exp(-dt * 33)
    this.shake *= Math.exp(-dt * 10)
    if (this.reload > 0) {
      this.reload = Math.max(0, this.reload - dt)
      if (!this.reload) {
        const i = this.slot,
          n = Math.min(guns[i].mag - this.ammo[i], this.reserve[i])
        this.ammo[i] += n
        this.reserve[i] -= n
        this.audio.play('switch')
      }
    }
    this.move(dt)
    if (this.firing || this.keys.has('Space') || this.shotPending) {
      this.shoot()
      this.shotPending = false
    }
    if (this.net.host) this.enemies(dt)
    else this.net.interpolate(dt)
    this.net.tick(dt)
  }
}
