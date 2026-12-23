import * as T from './vendor/three.module.min.js'
import { guns } from './constants.js'
import { surfaces, haloMap, paint } from './surfaces.js?v=beasts'
import { atmosphere } from './atmosphere.js'
import { arena } from './arena.js'
import { loadMeshes } from './assetLoader.js?v=beasts'
import { beast } from './beasts.js?v=beasts'

const temp = new T.Vector3()
const lerp = T.MathUtils.lerp
export async function makeView(canvas) {
  await Promise.all(
    ['700 32px Barlow', '700 74px Rajdhani', '500 21px Plex'].map((f) => document.fonts.load(f)),
  )
  return new View(canvas, await loadMeshes())
}

class View {
  constructor(canvas, models) {
    this.renderer = new T.WebGLRenderer({
      canvas,
      antialias: true,
      alpha: false,
      powerPreference: 'high-performance',
    })
    this.world = new T.Scene()
    this.world.background = new T.Color(0x24333d)
    this.camera = new T.PerspectiveCamera(68, 1, 0.035, 90)
    this.reflection = this.camera.clone()
    this.mirror = new T.WebGLRenderTarget(512, 288)
    this.mat = surfaces(this.mirror.texture)
    this.models = models
    this.glowMap = haloMap()
    this.ground = arena(this.world, this.mat, models, this.glow.bind(this))
    atmosphere(this.world, this.mat.uniforms)
    this.units = new Map()
    this.fx = []
    this.wreckage = new T.DodecahedronGeometry(0.5)
    this.scorch = new T.MeshBasicMaterial({ color: 0x242a31 })
    this.rings = new T.TorusGeometry(1, 0.024, 4, 42)
    this.sparks = new T.BoxGeometry(1, 1, 1)
    this.orb = new T.IcosahedronGeometry(0.56, 1)
    this.lightMaterials = new Map()
    this.dust()
    this.hand = new T.Scene()
    this.handCam = new T.PerspectiveCamera(56, 1, 0.04, 20)
    this.weapon = new T.Group()
    this.hand.add(this.weapon)
    this.body = new T.Mesh(models.rifle, this.mat.gun)
    this.weapon.add(this.body)
    this.display = paint(128, 64, () => {})
    const screen = new T.Mesh(
      new T.PlaneGeometry(0.54, 0.27),
      new T.MeshBasicMaterial({ map: this.display, transparent: true }),
    )
    screen.position.set(0, -0.213, 0.335)
    this.weapon.add(screen)
    this.flare = this.glow(0, 0, -4.86, 0xffbb48, 3, 3, 0, this.weapon)
    this.burst = this.glow(0, 0, -4.92, 0xfff6cf, 1.56, 1.56, 0, this.weapon)
    this.ads = 0
    this.roll = 0
    this.bob = 0
    this.walk = 0
    this.scale = 1
    this.stats = { frames: 0, elapsed: 0 }
    this.resize()
    addEventListener('resize', () => this.resize())
    this.renderer.autoClear = false
  }
  resize() {
    const w = innerWidth,
      h = innerHeight
    this.renderer.setPixelRatio(
      Math.min(devicePixelRatio, 1.65, Math.sqrt(2600000 / (w * h))) * this.scale,
    )
    this.renderer.setSize(w, h, false)
    this.renderer.getDrawingBufferSize(this.mat.uniforms.resolution.value)
    this.mirror.setSize(Math.max(160, Math.round(w * 0.43)), Math.max(120, Math.round(h * 0.43)))
    for (const cam of [this.camera, this.handCam]) {
      cam.aspect = w / h
      cam.updateProjectionMatrix()
    }
  }
  glow(x, y, z, color, w, h, opacity = 1, parent = this.world) {
    const obj = new T.Sprite(
      new T.SpriteMaterial({
        map: this.glowMap,
        color,
        transparent: true,
        blending: T.AdditiveBlending,
        depthWrite: false,
        opacity,
      }),
    )
    obj.position.set(x, y, z)
    obj.scale.set(w, h, 1)
    parent.add(obj)
    return obj
  }
  lit(color) {
    if (!this.lightMaterials.has(color))
      this.lightMaterials.set(color, new T.MeshBasicMaterial({ color }))
    return this.lightMaterials.get(color)
  }
  dust() {
    const data = []
    for (let i = 0; i < 750; i++)
      data.push(Math.random() * 28 - 14, Math.random() * 10, Math.random() * 40 - 20)
    const g = new T.BufferGeometry()
    g.setAttribute('position', new T.Float32BufferAttribute(data, 3))
    this.motes = new T.Points(
      g,
      new T.PointsMaterial({
        size: 0.048,
        map: this.glowMap,
        opacity: 0.66,
        transparent: true,
        color: 0xffe2ae,
        depthWrite: false,
        blending: T.AdditiveBlending,
      }),
    )
    this.world.add(this.motes)
  }
  drone(m, player) {
    const group = new T.Group(),
      mat = this.mat.actor
    const body = new T.Mesh(this.models[m.kind === 1 ? 'hunter' : 'siege'], mat)
    group.add(body)
    group.eye = this.glow(0, 0, 0.701, player ? 0x08dafe : 0xff1605, 1.85, 1.44, 0.94, group)
    group.line = this.glow(0, 0, 0.718, player ? 0x26ccff : 0xff3920, 2.71, 0.12, 1, group)
    for (const x of [-0.805, 0.805]) {
      this.glow(x, -0.649, -0.04, 0xff4008, 0.56, 0.89, 0.88, group)
      this.glow(x, -0.63, -0.04, 0xffbd78, 0.188, 0.52, 0.99, group)
    }
    if (player) {
      const marker = new T.Mesh(new T.OctahedronGeometry(0.143), this.lit(0x33eeff))
      marker.position.y = 1.23
      group.add(marker)
    }
    group.shadow = new T.Mesh(
      new T.PlaneGeometry(4.96, 3.27),
      new T.MeshBasicMaterial({
        color: 0,
        map: this.glowMap,
        transparent: true,
        opacity: 0.97,
        depthWrite: false,
      }),
    )
    group.shadow.rotation.x = -Math.PI / 2
    this.world.add(group, group.shadow)
    return group
  }
  pickup(kind) {
    const g = new T.Group(),
      health = kind === 'health',
      color = health ? 0x4bffb9 : 0xffc244
    g.add(new T.Mesh(this.models[kind], this.mat.actor))
    this.glow(0, 0, 0, color, 2.55, 2.16, 0.54, g)
    g.shadow = new T.Mesh(
      new T.PlaneGeometry(2.15, 1.73),
      new T.MeshBasicMaterial({
        color: 0,
        map: this.glowMap,
        transparent: true,
        opacity: 0.95,
        depthWrite: false,
      }),
    )
    g.shadow.rotation.x = -Math.PI / 2
    this.world.add(g.shadow)
    this.world.add(g)
    return g
  }
  sync(game, t) {
    const seen = new Set()
    const touch = (id, create) => {
      seen.add(id)
      if (!this.units.has(id)) this.units.set(id, create())
      return this.units.get(id)
    }
    for (const m of [...game.monsters, ...game.peers.values()]) {
      if (m.hp <= 0 || m.idle) continue
      if (m.kind === 4 || m.kind === 5) {
        const actor = touch(m.id, () => beast(this, m))
        actor.roundId = game.roundId
        actor.enemy = m
        actor.pose(m, game)
        continue
      }
      const player = !m.kind
      const g = touch(m.id, () => this.drone(m, player))
      g.position.set(m.x, m.y, m.z)
      g.rotation.set(0.035 * Math.cos(t * 2 + m.x), m.face, 0.086 * Math.sin(t * 2.13 + m.z), 'YXZ')
      g.scale.setScalar(m.size || 0.68)
      g.shadow.position.set(m.x, 0.014, m.z)
      g.shadow.scale.setScalar(m.size || 0.68)
      g.eye.material.opacity = m.cd < 0.58 ? 2.15 : 1.1
      g.line.scale.x = m.cd < 0.58 ? 4.48 : 3.1
      if (m.hit > 0) {
        g.rotation.x -= m.hit * 1.65
        g.eye.material.opacity += m.hit * 14
        g.position.x -= Math.sin(m.face) * m.hit
        g.position.z -= Math.cos(m.face) * m.hit
      }
      if (player) g.rotation.y += Math.PI
    }
    for (const m of game.pickups) {
      if (m.cd > 0) continue
      const g = touch(m.id, () => this.pickup(m.kind))
      g.position.set(m.x, 0.64 + Math.sin(t * 2 + m.x) * 0.085, m.z)
      g.rotation.y =
        0.48 * Math.sin(t * 1.45 + m.z) + Math.atan2(game.player.x - m.x, game.player.z - m.z)
      g.shadow.position.set(m.x, 0.012, m.z)
    }
    for (const m of game.bolts) {
      const g = touch(m.id, () => {
        const core = new T.Mesh(this.orb, this.lit(m.acid ? 0xc8ff79 : 0xffef93))
        core.scale.set(0.17, 0.17, 0.17)
        this.glow(0, 0, 0, m.acid ? 0x84ff0d : 0xff3307, 13, 13, 1.6, core)
        this.world.add(core)
        return core
      })
      g.position.set(m.x, m.y, m.z)
      g.rotation.set(t * 5, t * 3, 0)
    }
    for (const [id, g] of this.units)
      if (!seen.has(id)) {
        if (g.pose) {
          // Retain the last pose for the death animation, even on guests
          // where the host has already removed this enemy from snapshots.
          g.fellAt ??= t
          const death = (t - g.fellAt) / 1.12
          if (death >= 0 && death < 1 && g.roundId === game.roundId && game.mode === 'play') {
            g.pose(g.enemy, game, death)
            continue
          }
          g.material.dispose()
        }
        this.world.remove(g)
        if (g.shadow) {
          this.world.remove(g.shadow)
          g.shadow.geometry.dispose()
          g.shadow.material.dispose()
        }
        g.traverse((child) => {
          if (child.isSprite) child.material.dispose()
          if (child.geometry?.type === 'OctahedronGeometry') child.geometry.dispose()
        })
        this.units.delete(id)
      }
  }
  shot(origin, point, slot, local = false) {
    const arc = slot === 2
    this.impact(point, false, arc)
    if (!origin) return
    // Offset the tracer from the eye towards the projected muzzle.
    const a = origin.face
    const start = new T.Vector3(origin.x, origin.y, origin.z)
    if (local) {
      const right = 0.2 * (1 - this.ads)
      start.x += right * Math.cos(a)
      start.z -= right * Math.sin(a)
      start.y -= 0.205 - this.ads * 0.11
    }
    const length = start.distanceTo(point)
    if (length < 1.25) return
    const obj = new T.Mesh(this.sparks, this.lit(arc ? 0x7affff : 0xffd590))
    obj.position.copy(start).lerp(point, 0.57)
    obj.lookAt(point.x, point.y, point.z)
    obj.scale.set(arc ? 0.038 : 0.009, arc ? 0.038 : 0.009, length * 0.8)
    this.world.add(obj)
    this.fx.push({ obj, life: arc ? 0.082 : 0.034, line: true })
  }
  impact(p, big = false, arc = false) {
    const col = arc ? 0x32eaff : 0xff891b
    if (big || arc) {
      const ring = new T.Mesh(
        this.rings,
        new T.MeshBasicMaterial({
          color: col,
          transparent: true,
          blending: T.AdditiveBlending,
          depthWrite: false,
        }),
      )
      ring.position.copy(p)
      ring.rotation.x = 1.32
      this.world.add(ring)
      this.fx.push({ obj: ring, life: 0.28, max: 0.28, ring: true })
    }
    if (big)
      for (let i = 0; i < 9; i++) {
        const obj = new T.Mesh(this.wreckage, this.scorch)
        obj.position.copy(p)
        obj.scale.set(0.096 + Math.random() * 0.23, 0.12, 0.23)
        const v = new T.Vector3().randomDirection().multiplyScalar(3 + Math.random() * 4)
        v.y += 2.2
        this.world.add(obj)
        this.fx.push({ obj, v, life: 1.23, solid: true })
      }
    const light = this.glow(p.x, p.y, p.z, col, big ? 7 : 1.77, big ? 7 : 1.77, 1.36)
    this.fx.push({ obj: light, life: big ? 0.35 : 0.11, max: big ? 0.35 : 0.11 })
    const u = this.mat.uniforms
    u.blast.value.copy(p)
    u.blastColor.value
      .set(...(arc ? [0.2, 0.86, 1] : [1, 0.32, 0.05]))
      .multiplyScalar(big ? 2 : 0.6)
    for (let i = 0; i < (big ? 41 : 8); i++) {
      const obj = new T.Mesh(this.sparks, this.lit(i % 3 ? col : 0xffedb1))
      const v = new T.Vector3().randomDirection().multiplyScalar(1 + Math.random() * (big ? 8 : 5))
      v.y += big ? 3 : 1
      obj.position.copy(p)
      obj.lookAt(temp.copy(p).add(v))
      obj.scale.setScalar(big ? 0.057 : 0.025)
      obj.scale.z *= 2 + Math.random() * 5
      this.world.add(obj)
      this.fx.push({ obj, v, life: Math.random() * (big ? 0.69 : 0.31) + 0.075 })
    }
  }
  effects(dt, t) {
    this.motes.position.set(Math.sin(t * 0.4), Math.sin(t * 0.39) * 0.74, 0)
    this.mat.uniforms.blastColor.value.multiplyScalar(Math.exp(-dt * 10))
    for (let i = this.fx.length - 1; i >= 0; i--) {
      const f = this.fx[i]
      f.life -= dt
      if (f.life <= 0) {
        this.world.remove(f.obj)
        if (f.obj.isSprite || f.ring) f.obj.material.dispose()
        this.fx.splice(i, 1)
      } else if (f.line) {
        f.obj.scale.x *= 0.84
        f.obj.scale.y *= 0.84
      } else if (f.ring) {
        f.obj.scale.setScalar(0.08 + 3.31 * (1 - f.life / f.max))
        f.obj.material.opacity = f.life / f.max
      } else if (f.v) {
        if (f.solid) {
          f.obj.rotation.x += f.v.x * dt * 3
          f.obj.rotation.z += f.v.z * dt * 2
        }
        f.v.y -= dt * 14
        f.obj.position.addScaledVector(f.v, dt)
        if (f.obj.position.y < 0) {
          f.obj.position.y = 0
          f.v.y *= -0.48
        }
      } else f.obj.material.opacity = (f.life / f.max) * 1.5
    }
  }
  weaponPose(g, t) {
    const { weapon: w, handCam: cam } = this
    const kick = g.recoil,
      aim = g.focus,
      def = guns[g.slot],
      ammo = g.ammo[g.slot]
    this.body.geometry = this.models[def.mesh]
    this.ads = aim
    const drop = Math.sin((Math.PI * g.reload) / def.reload) + g.swap
    const narrow = Math.min(1, cam.aspect / 1.34)
    const sway = Math.cos(this.bob * 0.5) * this.walk * 0.067
    w.position.set(
      lerp(1.24 * narrow, 0, aim) + sway,
      lerp(-1.34, -0.709, aim) +
        0.019 * Math.sin(t * 2.5) +
        Math.sin(this.bob) * this.walk * 0.052 -
        drop * 0.89,
      -3.03 + kick * 0.29 + aim * 0.72 - drop * 0.097,
    )
    w.rotation.set(
      0.046 * (1 - aim) + kick * lerp(0.091, 0.035, aim) - drop * 0.26,
      lerp(0.152 * narrow, 0, aim) + sway * 0.32,
      -0.048 * (1 - aim) + drop * 0.56 + this.roll,
    )
    this.flare.position.z = this.burst.position.z = g.slot === 1 ? -2.96 : -4.86
    this.flare.material.color.set(g.slot === 2 ? 0x3cdfff : 0xff9f2f)
    this.flare.material.opacity = g.flash * 1.99
    this.burst.material.opacity = g.flash * 3
    if (this.lastAmmo !== ammo) {
      this.lastAmmo = ammo
      const c = this.display.image.getContext('2d')
      c.clearRect(0, 0, 128, 64)
      c.font = '700 74px Rajdhani'
      c.fillStyle = ammo < 6 ? '#ff6731' : '#82faff'
      c.textAlign = 'center'
      c.fillText(String(ammo).padStart(2, '0'), 64, 57)
      this.display.needsUpdate = true
    }
  }
  draw(g, dt) {
    const { world, camera: cam, reflection: ref, renderer: r } = this,
      p = g.player,
      t = g.time
    // Keep the HUD native resolution and scale only the 3D pass on slow devices.
    if (g.mode === 'play') {
      this.stats.frames++
      this.stats.elapsed += dt
      if (this.stats.elapsed > 2) {
        const fps = this.stats.frames / this.stats.elapsed
        if (fps < 38 && this.scale > 0.65) {
          this.scale = Math.max(0.65, this.scale - 0.12)
          this.resize()
        }
        this.stats = { frames: 0, elapsed: 0 }
      }
    }
    this.walk = lerp(this.walk, g.speed, 1 - Math.exp(-dt * 10))
    this.bob += dt * this.walk * 14
    this.roll = lerp(this.roll, -g.strafe * 0.036, 1 - Math.exp(-dt * 9))
    cam.fov = 68 + g.run * 6 - g.focus * 19 + Math.max(0, 1.1 - cam.aspect) * 20
    cam.updateProjectionMatrix()
    cam.position.set(
      p.x,
      p.y + 0.032 * this.walk * Math.sin(this.bob) + 0.012 * Math.sin(t * 2.5),
      p.z,
    )
    cam.rotation.set(
      p.pitch + g.recoil * 0.016,
      p.face,
      this.roll * 0.39 + g.shake * Math.sin(t * 55),
      'YXZ',
    )
    const u = this.mat.uniforms
    u.time.value = t
    u.flash.value = g.flash
    u.muzzle.value.copy(cam.position)
    this.sync(g, t)
    this.effects(dt, t)
    this.weaponPose(g, t)
    ref.copy(cam)
    ref.position.y *= -1
    ref.rotation.x *= -1
    ref.rotation.z *= -1
    this.ground.visible = false
    r.setRenderTarget(this.mirror)
    r.clear()
    r.render(world, ref)
    this.ground.visible = true
    r.setRenderTarget(null)
    r.clear()
    r.render(world, cam)
    r.clearDepth()
    r.render(this.hand, this.handCam)
  }
}
