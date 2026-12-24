import { guns, cover } from './constants.js'

export const $ = (id) => document.getElementById(id)
const two = (n) => String(n).padStart(2, '0')
function set(id, text) {
  const node = $(id)
  if (node.textContent !== String(text)) node.textContent = text
}

const radar = $('radar').getContext('2d'),
  compass = $('compass').getContext('2d')
function ring(c, r, color, width = 2) {
  c.beginPath()
  c.arc(0, 0, r, 0, Math.PI * 2)
  c.lineWidth = width
  c.strokeStyle = color
  c.stroke()
}
function dot(c, x, z, r, col) {
  c.fillStyle = col
  c.beginPath()
  c.arc(x, z, r, 0, Math.PI * 2)
  c.fill()
}
function map(game) {
  const c = radar,
    p = game.player
  c.clearRect(0, 0, 340, 340)
  c.save()
  c.translate(170, 170)
  dot(c, 0, 0, 155, '#060f18cf')
  ring(c, 155, '#d5edf373', 2)
  ring(c, 147, '#ecf6f949', 1)
  for (let i = 0; i < 60; i++) {
    c.rotate(Math.PI / 30)
    c.fillStyle = i % 15 ? '#ffffff66' : 'white'
    c.fillRect(-1.5, 152, 3, i % 15 ? 4 : 10)
  }
  c.save()
  c.beginPath()
  c.arc(0, 0, 146, 0, Math.PI * 2)
  c.clip()
  c.fillStyle = '#d1ecff10'
  c.fillRect(-1, -150, 2, 300)
  c.fillRect(-150, -1, 300, 2)
  ring(c, 77, '#b1d9ff33')
  c.fillStyle = '#ffca4423'
  c.beginPath()
  c.moveTo(0, 0)
  c.arc(0, 0, 149, -2.39, -0.75)
  c.fill()
  c.rotate(p.face)
  const x = (n) => (n - p.x) * 8,
    z = (n) => (n - p.z) * 8
  c.fillStyle = '#b1c9d339'
  for (const b of cover) c.fillRect(x(b.x - b.w / 2), z(b.z - b.d / 2), b.w * 8, b.d * 8)
  c.strokeStyle = '#a9c0cf65'
  c.lineWidth = 5
  c.strokeRect(x(-14), z(-20), 224, 320)
  for (const item of game.pickups)
    if (item.cd <= 0) {
      c.fillStyle = item.kind === 'health' ? '#66ffd3' : '#ffc34c'
      c.fillRect(x(item.x) - 4, z(item.z) - 4, 8, 8)
    }
  for (const m of [...game.monsters, ...game.peers.values()]) {
    const scale = Math.max(1, Math.hypot(x(m.x), z(m.z)) / 136)
    dot(c, x(m.x) / scale, z(m.z) / scale, scale > 1 ? 4.5 : 7, m.kind ? '#ff5040' : '#39dfff')
  }
  c.restore()
  c.fillStyle = '#ffca50'
  c.beginPath()
  c.moveTo(0, -18)
  c.lineTo(12, 12)
  c.lineTo(0, 7)
  c.lineTo(-12, 12)
  c.fill()
  c.restore()
}

function heading(yaw) {
  const c = compass,
    angle = (-yaw * 180) / Math.PI
  c.clearRect(0, 0, 780, 108)
  c.textAlign = 'center'
  for (let n = Math.floor(angle / 5) * 5 - 55; n < angle + 55; n += 5) {
    const x = 390 + (n - angle) * 7
    const degree = ((n % 360) + 360) % 360
    c.globalAlpha = Math.min(1, Math.max(0, (390 - Math.abs(x - 390)) / 185))
    c.fillStyle = '#f9fdff'
    c.fillRect(x - 1, 58, 2, degree % 15 ? 9 : 18)
    if (degree % 15 === 0) {
      c.font = degree % 45 ? '500 21px Plex' : '700 30px Rajdhani'
      c.fillText(degree % 45 ? degree : ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'][degree / 45], x, 43)
    }
  }
  c.globalAlpha = 1
  c.fillStyle = '#ffbe40'
  c.beginPath()
  c.moveTo(390, 76)
  c.lineTo(382, 92)
  c.lineTo(398, 92)
  c.fill()
}

export function hud(g) {
  const p = g.player,
    w = guns[g.slot],
    n = g.ammo[g.slot]
  set('hp', p.hp)
  set('rounds', two(n))
  set('reserve', g.reserve[g.slot] === Infinity ? '∞' : g.reserve[g.slot])
  set('name', w.name.toUpperCase())
  set('wave', two(g.wave))
  set('count', two(g.monsters.length))
  set('score', String(p.score).padStart(6, '0'))
  set(
    'network',
    g.net.waiting
      ? 'WAITING FOR FRIEND'
      : g.peers.size
        ? g.peers.size + 1 + ' PLAYERS   /   PVP LIVE'
        : '',
  )
  $('life').style.width = p.hp + '%'
  $('life').style.background = p.hp < 31 ? '#ff513a' : ''
  $('mag').style.width = (n / w.mag) * 100 + '%'
  $('mag').style.background = n <= w.mag * 0.2 ? '#ff6738' : ''
  $('weapon').querySelector('.track').style.mask =
    'repeating-linear-gradient(to right,#000 0 calc(' +
    100 / w.mag +
    '% - 2px),transparent calc(' +
    100 / w.mag +
    '% - 2px) ' +
    100 / w.mag +
    '%)'
  $('reticle').style.setProperty('--gap', 7 + g.recoil * 6 + g.speed * 3 - g.focus * 4 + 'px')
  $('hitmark').style.opacity = g.hit * 10
  $('hitmark').style.color = g.critical ? '#ffb516' : '#fff'
  $('wound').style.opacity = g.damage
  $('direction').style.opacity = g.damage * 2
  $('direction').style.transform = 'translate(-50%,-50%) rotate(' + (p.face - (g.incoming || 0)) + 'rad)'
  const boss = g.monsters.find((m) => m.kind === 3)
  $('boss').hidden = !boss
  if (boss) $('boss').querySelector('i').style.width = (100 * boss.hp) / boss.max + '%'
  set(
    'notice',
    g.intermission ? 'WAVE CLEAR    /    ' + Math.ceil(g.intermission) : g.messageTime ? g.message : '',
  )
  set(
    'status',
    g.reload ? 'RELOADING' : n === 0 ? 'EMPTY   /   SWITCH WEAPON' : n <= w.mag * 0.2 ? 'LOW AMMO' : '',
  )
  map(g)
  heading(p.face)
}
