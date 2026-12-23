// The first active client simulates the encounter. The relay elects the next
// active client on pause or disconnect. Offline play uses the same simulation.
export class NetworkManager {
  constructor() {
    this.id = Math.random().toString(36).slice(2, 10)
    this.host = true
    this.connected = false
    this.clock = 0
  }
  // A round is transient. The invite, data channel and peer IDs belong to
  // the room and survive game over, Play Again and an explicit Restart.
  stopPlaying(mode) {
    if (!this.room) {
      this.disconnect()
      return
    }
    this.send({ type: 'ready', playing: false, ended: mode === 'lost' || mode === 'won' })
  }
  resetRound(game) {
    game.peers.clear()
    game.reset()
    if (this.room && !this.host) this.place(game, 1)
    this.clock = 1
  }
  connect(game, restart = false) {
    this.game = game
    if (this.room) {
      this.send({ type: 'ready', playing: true, restart: restart && this.host })
      if (restart && this.host) this.tick(1)
      return
    }
    // The optional Python LAN server serves HTTP on 8000. A static
    // GitHub Pages visit has no relay and plays solo by default.
    if (location.protocol !== 'http:' || location.port !== '8000') return
    const url = 'ws://' + location.hostname + ':8765'
    let socket
    try {
      socket = new WebSocket(url)
    } catch {
      return
    }
    this.socket = socket
    socket.onopen = () => this.send({ type: 'join', id: this.id })
    socket.onmessage = (e) => {
      if (socket !== this.socket) return
      const event = JSON.parse(e.data)
      this.receive(event)
    }
    socket.onclose = () => {
      if (socket !== this.socket) return
      this.disconnect()
      game.note('LINK LOST   /   SOLO MODE')
    }
  }
  peerReady(event) {
    const game = this.game
    if (this.host) {
      // A guest may sit out a round without holding up the host.
      if (event.ended) {
        game.peers.clear()
        this.guestPlaying = false
      } else if (event.playing) this.guestPlaying = true
      this.waiting = Boolean(this.guestPlaying && !event.playing)
      if (event.playing && game.mode === 'play') this.tick(1)
    } else {
      this.waiting = !event.playing
      if (event.restart && event.playing) this.resetRound(game)
    }
    if (this.waiting) game.clearInput()
  }
  receive(event) {
    const game = this.game
    switch (event.type) {
      case 'welcome':
        this.connected = true
        this.host = event.host === this.id
        if (!this.host) {
          if (event.state) this.apply(event.state)
          this.place(game, event.spot)
        }
        this.clock = 1
        break
      case 'left':
        game.peers.delete(event.id)
        this.host = event.host === this.id
        break
      case 'player':
        game.peers.set(event.player.id, event.player)
        break
      case 'state':
        if (!this.host) this.apply(event)
        break
      case 'shot':
        game.view.shot(game.peers.get(event.source), event.point, event.slot)
        game.audio.play(
          ['rifle', 'sidearm', 'arc'][event.slot],
          game.peers.get(event.source),
          game.player,
        )
        if (this.host) game.resolve(event)
        break
      case 'damage':
        if (event.target === this.id) game.hurt(event.damage, event.source, event.angle)
        break
      case 'kill':
        game.reward(event)
        break
      case 'supply':
        if (event.target === this.id) game.collect(event.kind)
        break
      case 'wave':
        game.restock()
        break
      case 'victory':
        game.finish(true)
        break
    }
  }
  place(game, n) {
    const [x, z] = [
      [0, 13.5],
      [0, -14],
      [-10, 9],
      [10, -3],
      [-9, -11],
      [10, 16],
    ][n % 6]
    Object.assign(game.player, { x, z, face: Math.atan2(x, z), pitch: 0 })
  }
  disconnect() {
    if (this.link) this.send({ type: 'bye' })
    const room = this.room
    this.room = null
    this.releasePlayer()
    this.clearInvite?.()
    room?.leave().catch(() => {})
    const old = this.socket
    this.socket = null
    old?.close()
  }
  releasePlayer() {
    this.link = null
    this.guestPlaying = false
    this.connected = false
    this.joining = false
    this.host = true
    this.waiting = false
    this.game?.peers.clear()
  }
  send(event) {
    if (this.link) {
      this.link.send(event)
      return
    }
    if (this.socket && this.socket.readyState === WebSocket.OPEN)
      this.socket.send(JSON.stringify(event))
  }
  tick(dt) {
    this.clock += dt
    if (!this.connected || this.clock < 0.049) return
    this.clock = 0
    const { player, monsters, bolts, pickups, wave, intermission } = this.game
    this.send({ type: 'player', player })
    if (this.host) this.send({ type: 'state', monsters, bolts, pickups, wave, intermission })
  }
  apply({ monsters, bolts, pickups, wave, intermission }) {
    const game = this.game
    const old = new Map([...game.monsters, ...game.bolts].map((m) => [m.id, m]))
    for (const obj of [...monsters, ...bolts]) {
      const last = old.get(obj.id)
      if (!last) continue
      obj.tx = obj.x
      obj.ty = obj.y
      obj.tz = obj.z
      obj.x = last.x
      obj.y = last.y
      obj.z = last.z
    }
    Object.assign(game, { monsters, bolts, pickups, wave, intermission })
  }
  interpolate(dt) {
    for (const m of [...this.game.monsters, ...this.game.bolts]) {
      if (m.tx === undefined) continue
      const k = 1 - Math.exp(-dt * 33)
      m.x += (m.tx - m.x) * k
      m.y += (m.ty - m.y) * k
      m.z += (m.tz - m.z) * k
    }
  }
}
