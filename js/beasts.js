import * as T from './vendor/three.module.min.js'

// Each Blender vertex carries a joint number. Pivot transforms operate on
// rest-space positions, so even the full wing fan takes a single draw call.
const euler = new T.Euler()
const inverse = new T.Matrix4()
const point = new T.Vector3()
const clamp = T.MathUtils.clamp
const { sin, cos, PI } = Math

export function beast(view, m) {
  const flying = m.kind === 5
  const bones = Array.from({ length: 16 }, () => new T.Matrix4())
  const material = view.mat.beast(bones)
  const body = new T.Mesh(view.models[flying ? 'hollowwing' : 'riftmaw'], material)
  const shadow = new T.Mesh(
    new T.PlaneGeometry(4.2, 2.85),
    new T.MeshBasicMaterial({ color: 0, map: view.glowMap, transparent: true, depthWrite: false }),
  )
  shadow.rotation.x = -PI / 2
  body.shadow = shadow
  const aura = view.glow(0, 0, 0, flying ? 0x8eff17 : 0xff3506, 1.04, 0.46, 0.72, body)
  view.world.add(body, shadow)
  function joint(i, parent, x, y, z, rx, ry = 0, rz = 0) {
    const pose = bones[i].makeRotationFromEuler(euler.set(rx, ry, rz, 'YXZ'))
    pose.setPosition(x, y, z).multiply(inverse.makeTranslation(-x, -y, -z))
    pose.premultiply(bones[parent])
  }
  let lastCall = false
  body.pose = (enemy, game, death = 0) => {
    const { phase: t, x, y, z, face, kind } = enemy
    const wind = enemy.wind || 0
    const swingIn = wind ? 1 - T.MathUtils.smoothstep(wind, 0, 0.117) : 0
    const load = wind ? sin(PI * 0.5 * (1 - wind / (flying ? 0.77 : 0.57))) * (1 - swingIn) : 0
    const strike = swingIn + T.MathUtils.smoothstep(enemy.strike || 0, 0, 0.38)
    const pain = (enemy.hit || 0) / 0.135
    const stride = enemy.stride || 0
    const moving = enemy.running ? 1 : 0
    const fall = clamp(death * 1.56, 0, 1)
    const ease = fall * fall * (3 - 2 * fall)
    const breath = sin(3.7 * t)
    const bounce = moving * 0.055 * (1 - cos(stride * 2)) * 0.5
    const fold = clamp((death - 0.7) / 0.3, 0, 1)
    const up = flying ? y - 1.73 : 0
    body.position.set(x, up * (1 - ease) + 0.35 * ease - 0.92 * fold, z)
    body.rotation.set(ease * 1.58, face, death ? 0.18 * ease : 0, 'YXZ')
    body.scale.setScalar(1 - 0.84 * fold)
    shadow.position.set(x, 0.017, z)
    shadow.material.opacity = (flying ? 0.54 : 0.98) * (1 - fold)
    if (wind && !lastCall && game.mode === 'play')
      game.audio.play(flying ? 'hiss' : 'snarl', enemy, game.player)
    lastCall = !!wind
    const drop = bounce - 0.061 * load
    bones[0].makeTranslation(0, drop, 0)
    joint(
      1,
      0,
      0,
      0.99,
      0,
      0.037 * breath + 0.09 * moving - 0.23 * load + 0.31 * strike - 0.26 * pain,
      moving * 0.145 * sin(stride) + 0.32 * load - 0.25 * strike,
      0.055 * cos(t * 2.6) + pain * 0.14,
    )
    joint(
      2,
      1,
      0,
      1.86,
      0.14,
      -0.047 * breath - 0.04 * load + 0.052 * strike + 0.18 * death,
      -0.11 * sin(t * 2.25),
      0.086 * sin(1.9 * t),
    )
    joint(
      3,
      2,
      0,
      1.79,
      0.31,
      0.093 + 0.084 * breath + 0.52 * load + 0.34 * strike + 0.2 * pain + 0.36 * fall,
    )
    for (const s of [-1, 1]) {
      const j = s < 0 ? 4 : 10
      if (kind === 5) {
        const flap = sin(t * 7.6)
        joint(
          j,
          1,
          s * 0.326,
          1.722,
          -0.139,
          0.105 * flap,
          0.14 * s,
          s * (0.488 * flap + 0.34 * load - 0.8 * ease),
        )
        joint(
          j + 1,
          j,
          s * 1.014,
          2.396,
          -0.241,
          0.04 * flap,
          s * (0.21 * cos(t * 7.6) + 0.35 * ease),
        )
        joint(
          j + 3,
          1,
          s * 0.251,
          1.446,
          0.008,
          -0.19 * breath - 0.74 * strike,
          0,
          -s * 0.25 * load,
        )
        joint(j + 4, j + 3, s * 0.59, 1.093, 0.437, 0.32 * sin(t * 4.9 + s) - 0.35 * strike)
        joint(j + 5, 1, s * 0.142, 1.21, -0.089, 0.31 * sin(t * 3 + s), 0, s * 0.12 * breath)
      } else {
        // Opposed shoulder swing, elbow flex and a forward raking slash.
        const swing = s * cos(stride) * moving
        joint(
          j,
          1,
          s * 0.665,
          1.782,
          0,
          0.47 * swing - 0.11 - 0.29 * load - 1.55 * strike,
          -0.61 * s * strike,
          s * (0.073 + 0.94 * load + 0.24 * fall),
        )
        joint(
          j + 1,
          j,
          s * 0.99,
          1.226,
          -0.152,
          -0.24 - 0.13 * breath - 0.36 * load + 0.59 * strike,
        )
        joint(
          j + 2,
          j + 1,
          s * 1.032,
          0.836,
          0.359,
          0.1 + 0.26 * sin(t * 3.3 + s) - 0.75 * strike,
          0,
          -0.22 * s * load,
        )
        // Solve the thigh and shin for alternating planted and lifted feet.
        const lift = 0.204 * Math.max(0, -sin(stride) * s) * moving
        const reach = 0.29 * swing - 0.029
        const height = 0.814 + drop - lift
        const bend = Math.acos(
          clamp(
            (height * height + reach * reach - 0.438 ** 2 - 0.46 ** 2) / (2 * 0.438 * 0.46),
            -1,
            1,
          ),
        )
        const hip =
          0.411 - Math.atan2(reach, height) - Math.atan2(0.46 * sin(bend), 0.438 + 0.46 * cos(bend))
        const knee = bend - 0.865
        joint(j + 3, 0, s * 0.21, 0.935, 0, hip)
        joint(j + 4, j + 3, s * 0.493, 0.533, 0.175, knee)
        joint(j + 5, j + 4, s * 0.484, 0.121, -0.029, -hip - knee + 0.58 * lift)
      }
    }
    aura.position.copy(point.set(0, 2.047, 0.716).applyMatrix4(bones[2]))
    aura.material.opacity = (0.49 + 0.72 * load + 0.12 * breath) * (1 - ease)
  }
  return body
}
