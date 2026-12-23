import { setupInvite } from './invite.js?v=playnow'
import { makeView } from './view.js'
import { Game } from './simulation.js'
import { NetworkManager } from './networking.js?v=playnow'
import { AudioBus } from './audio.js'
import { $, hud } from './hud.js'

const canvas = $('game'),
  touch = matchMedia('(pointer:coarse)').matches
function setup(view) {
  const sound = new AudioBus(),
    net = new NetworkManager(),
    game = new Game(view, sound, net)
  net.game = game
  setupInvite(net, game)
  let drag = false
  function play(reset = false) {
    if (game.mode === 'play' || net.joining) return
    if (reset) {
      if (game.mode === 'paused') net.disconnect()
      game.reset()
    }
    if (!net.room) net.clearInvite()
    drag = false
    document.activeElement?.blur()
    game.mode = 'play'
    game.clearInput()
    $('start').hidden = $('menu').hidden = true
    $('hud').classList.add('playing')
    sound.start()
    if (!touch) canvas.requestPointerLock?.()?.catch(() => game.note('DRAG TO LOOK'))
    net.connect(game)
  }
  function menu(mode) {
    const paused = mode === 'paused',
      ready = game.mode === 'ready'
    game.mode = mode
    game.clearInput()
    if (paused && net.room) net.send({ type: 'ready', playing: false })
    else net.disconnect()
    if (document.pointerLockElement) document.exitPointerLock()
    sound.ctx?.suspend()
    $('hud').classList.remove('playing')
    $('menu').hidden = false
    $('heading').textContent = paused
      ? ready
        ? 'CONTROLS'
        : 'PAUSED'
      : mode === 'won'
        ? 'SECTOR CLEAR'
        : 'SIGNAL LOST'
    $('result').textContent = ready
      ? ''
      : 'WAVE 0' +
        game.wave +
        '   /   ' +
        game.player.score +
        ' PTS   /   ' +
        game.kills +
        (game.kills === 1 ? ' KILL' : ' KILLS')
    $('resume').textContent = paused ? (ready ? 'ENGAGE' : 'RESUME') : 'PLAY AGAIN'
    // Reuse the same controls and current invite when opening the pause menu.
    $('pauseInvite').append($('roomInfo'), $('invite'))
    $('restart').hidden = !paused || ready
  }
  game.finish = (won) => menu(won ? 'won' : 'lost')
  function pause() {
    if (['play', 'ready'].includes(game.mode)) menu('paused')
  }
  function resume() {
    play(game.mode !== 'paused' && game.mode !== 'ready')
  }
  function mute() {
    sound.mute()
    $('sound').classList.toggle('muted', !!sound.muted)
  }
  $('sound').onclick = mute
  $('pause').onclick = pause
  $('engage').onclick = () => play()
  $('resume').onclick = resume
  $('restart').onclick = () => play(true)
  if (touch) $('engage').querySelector('span').textContent = 'TAP TO ENGAGE'
  document.addEventListener('pointerlockchange', () => {
    if (!document.pointerLockElement && game.mode === 'play') pause()
  })
  addEventListener('blur', () => {
    if (game.mode === 'play') pause()
  })
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && game.mode === 'play') pause()
  })
  addEventListener('contextmenu', (e) => e.preventDefault())
  addEventListener('keydown', (e) => {
    if (e.target === $('roomLink')) return
    if (e.key === 'Enter' && e.target.tagName === 'BUTTON') return
    if (e.metaKey || e.ctrlKey || e.altKey) return
    const code = e.code
    if (code === 'Space' || code.startsWith('Arrow')) e.preventDefault()
    if (e.repeat) return
    if (code === 'KeyM') {
      mute()
      return
    }
    if (code === 'KeyP' || code === 'Escape') {
      if (game.mode === 'paused' && code === 'KeyP') resume()
      else pause()
      return
    }
    if (game.mode === 'ready' && /^(Enter|Space|Key[WASD]|Arrow.*)$/.test(code)) play()
    if (game.mode !== 'play') {
      if (code === 'Enter' || code === 'KeyR') resume()
      return
    }
    if (code === 'KeyR') game.load()
    if (code === 'KeyQ') game.change((game.slot + 1) % 3)
    if (/^Digit[123]$/.test(code)) game.change(Number(code.slice(-1)) - 1)
    if (code === 'Space') game.shotPending = true
    game.keys.add(code)
  })
  addEventListener('keyup', (e) => game.keys.delete(e.code))
  canvas.addEventListener('mousedown', (e) => {
    if (touch) return
    if (game.mode === 'ready') {
      play()
      return
    }
    if (game.mode !== 'play') return
    drag = true
    if (e.button === 0) game.firing = game.shotPending = true
    if (e.button === 2) game.aiming = true
    if (e.button === 1) game.change((game.slot + 1) % 3)
  })
  addEventListener('mouseup', (e) => {
    drag = false
    if (e.button === 0) game.firing = false
    if (e.button === 2) game.aiming = false
  })
  addEventListener('mousemove', (e) => {
    if (game.mode === 'play' && (document.pointerLockElement || drag))
      game.turn(e.movementX, e.movementY)
  })
  addEventListener('wheel', (e) => {
    if (game.mode === 'play' && !game.swap) game.change((game.slot + Math.sign(e.deltaY) + 3) % 3)
  })
  function control(el, down, move, up) {
    let active = null
    el.addEventListener('pointerdown', (e) => {
      if (e.pointerType === 'mouse' || active !== null || game.mode !== 'play') return
      active = e.pointerId
      el.setPointerCapture(active)
      down(e)
    })
    el.addEventListener('pointermove', (e) => {
      if (active === e.pointerId) move?.(e)
    })
    el.addEventListener('lostpointercapture', (e) => {
      if (active === e.pointerId) {
        active = null
        up?.()
      }
    })
  }
  let sx, sy
  control(
    canvas,
    (e) => {
      sx = e.clientX
      sy = e.clientY
    },
    (e) => {
      game.turn((e.clientX - sx) * 2.5, (e.clientY - sy) * 2.5)
      sx = e.clientX
      sy = e.clientY
    },
  )
  const stick = $('stick')
  function joystick(e) {
    const rect = stick.getBoundingClientRect()
    const x = e.clientX - rect.x - rect.width / 2,
      y = e.clientY - rect.y - rect.height / 2
    const mag = Math.max(36, Math.hypot(x, y))
    game.joyX = x / mag
    game.joyY = -y / mag
    stick.firstElementChild.style.transform =
      'translate(' + game.joyX * 32 + 'px,' + -game.joyY * 32 + 'px)'
  }
  control(stick, joystick, joystick, () => {
    game.joyX = game.joyY = 0
    stick.firstElementChild.style.transform = ''
  })
  control(
    $('fire'),
    () => (game.firing = game.shotPending = true),
    null,
    () => (game.firing = false),
  )
  control($('zoom'), () => (game.aiming = !game.aiming))
  control($('cycle'), () => game.change((game.slot + 1) % 3))
  control($('load'), () => game.load())
  let last = performance.now()
  function frame(now) {
    const elapsed = Math.min(0.1, Math.max(0, (now - last) / 1000))
    last = now
    if (game.mode === 'play' || game.mode === 'ready') {
      let dt = elapsed
      while (dt > 0.000001) {
        const step = Math.min(dt, 1 / 90)
        if (!net.waiting || game.mode === 'ready') game.update(step)
        dt -= step
      }
      view.draw(game, elapsed)
      hud(game)
    }
    requestAnimationFrame(frame)
  }
  $('loading').hidden = true
  $('hud').hidden = false
  frame(last)
}
makeView(canvas)
  .then(setup)
  .catch((error) => {
    console.error(error)
    $('loading').querySelector('small').textContent =
      'Unable to load. Check WebGL 2 and the game server.'
  })
