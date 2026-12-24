import { guns } from './constants.js'

export const capacity = 6
const position = (p) => p && [p.x, p.y, p.z].every(Number.isFinite)

// The host owns the seats. A connected guest keeps their seat through a pause
// or death, but only active players appear in the arena and take damage.
export class InviteHost {
  constructor(net, sendTo, onCount) {
    this.net = net
    this.sendTo = sendTo
    this.onCount = onCount
    this.guests = new Map()
  }

  send(event, except) {
    for (const [peerId, guest] of this.guests) {
      if (peerId === except) continue
      if (['damage', 'supply'].includes(event.type) && event.target !== guest.id) continue
      this.sendTo(peerId, event)
    }
  }

  roster() {
    const count = 1 + this.guests.size
    this.send({ type: 'roster', count })
    this.onCount(count)
  }

  admit(peerId, id, now) {
    if (this.guests.has(peerId)) return
    if (this.guests.size >= capacity - 1) {
      this.sendTo(peerId, { type: 'full' })
      return
    }
    const guests = [...this.guests.values()]
    if (
      typeof id !== 'string' ||
      !/^[a-z0-9]{1,32}$/.test(id) ||
      id === this.net.id ||
      guests.some((g) => g.id === id)
    )
      return
    let spot = 1
    while (guests.some((g) => g.spot === spot)) spot++
    this.guests.set(peerId, { id, spot, playing: false, lastSeen: now })
    this.net.link = this
    this.net.connected = true
    this.sendTo(peerId, { type: 'welcome', spot })
    this.sendTo(peerId, { type: 'ready', playing: this.net.game.mode === 'play' })
    this.roster()
    if (this.net.game.mode === 'play') this.net.tick(1)
  }

  remove(peerId) {
    const guest = this.guests.get(peerId)
    if (!guest) return
    this.guests.delete(peerId)
    this.net.game.peers.delete(guest.id)
    if (!this.guests.size) this.net.releasePlayer()
    this.roster()
    this.net.game.note(this.guests.size ? 'PLAYER LEFT' : 'PLAYER LEFT   /   SOLO MODE')
  }

  heartbeat(now) {
    for (const [peerId, guest] of this.guests) {
      if (now - guest.lastSeen > 20000) this.remove(peerId)
      else this.sendTo(peerId, { type: 'ping' })
    }
  }

  receive(peerId, event, now) {
    if (event.type === 'knock') return this.admit(peerId, event.id, now)
    const guest = this.guests.get(peerId)
    if (!guest) return
    guest.lastSeen = now
    const { game } = this.net
    if (event.type === 'bye') return this.remove(peerId)
    if (event.type === 'ready') {
      guest.playing = event.playing === true
      if (!guest.playing) game.peers.delete(guest.id)
      if (game.mode === 'play') this.net.tick(1)
      return
    }
    if (!guest.playing || game.mode !== 'play') return
    // Bind player identity to the admitted channel. Only the host publishes
    // world state. Relay player fire to the other guests once, without echo.
    const source = guest.id
    if (event.type === 'player') {
      const p = event.player
      if (!position(p) || ![p.face, p.pitch, p.hp].every(Number.isFinite)) return
      const { x, y, z, face, pitch, hp } = p
      game.peers.set(source, { id: source, x, y, z, face, pitch, hp })
    } else if (event.type === 'shot' && position(event.point) && Number.isInteger(event.slot)) {
      const { point, slot, target } = event
      const gun = guns[slot]
      if (!gun) return
      const pvp = target === this.net.id || game.peers.has(target)
      const damage = !pvp && event.damage === 2 * gun.damage ? 2 * gun.damage : gun.damage
      const shot = { type: 'shot', source, point, slot, target, damage }
      this.send(shot, peerId)
      this.net.receive(shot)
      // A guest's shot already carries its target. Ignore standalone guest
      // damage packets so a PvP hit can only be delivered once.
      if (pvp && target !== source) {
        const hit = { type: 'damage', source, target, damage }
        if (target === this.net.id) this.net.receive(hit)
        else this.send(hit)
      }
    } else if (event.type === 'kill' && event.pvp && position(event.point)) {
      const kill = { type: 'kill', pvp: true, source: event.source, point: event.point, score: 300 }
      this.send(kill, peerId)
      this.net.receive(kill)
    }
  }
}
