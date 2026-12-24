import { test } from 'node:test'
import assert from 'node:assert/strict'
import { NetworkManager } from '../js/networking.js'
import { InviteHost } from '../js/party.js'
import { Game } from '../js/simulation.js'

function player(host) {
  const net = new NetworkManager()
  const game = new Game({ impact() {}, shot() {} }, { play() {} }, net)
  net.game = game
  net.host = host
  net.room = { async leave() {} }
  game.mode = 'play'
  game.finish = (won) => {
    game.mode = won ? 'won' : 'lost'
    net.stopPlaying(game.mode)
  }
  return net
}

function room() {
  const host = player(true)
  const clients = new Map()
  const party = new InviteHost(
    host,
    (peerId, message) => {
      const guest = clients.get(peerId)
      const event = structuredClone(message)
      if (event.type === 'welcome') {
        guest.spot = event.spot
        guest.place(guest.game, event.spot)
        guest.connected = true
      } else if (event.type === 'ready') guest.hostReady(event)
      else if (event.type === 'roster') guest.count = event.count
      else guest.receive(event)
    },
    () => {},
  )
  function join(peerId) {
    const guest = player(false)
    clients.set(peerId, guest)
    guest.link = { send: (message) => party.receive(peerId, structuredClone(message), 0) }
    guest.send({ type: 'knock', id: guest.id })
    if (guest.connected) {
      guest.connect(guest.game)
      guest.tick(1)
    }
    return guest
  }
  return { host, party, join }
}

function pair() {
  const { host, join } = room()
  return { host, guest: join('first') }
}

function restart(net) {
  net.resetRound(net.game)
  net.game.mode = 'play'
  net.connect(net.game, true)
}

test('an invite with no guest survives a death, a win and a manual restart', () => {
  const host = player(true)
  const room = host.room
  for (const mode of ['lost', 'won', 'paused']) {
    host.stopPlaying(mode)
    restart(host)
    assert.equal(host.room, room)
    assert.equal(host.game.player.hp, 100)
  }
  host.disconnect()
  assert.equal(host.room, null)
})

test('a host rematch resets both players and syncs a fresh wave on the same channel', () => {
  const { host, guest } = pair()
  const room = host.room
  const link = host.link
  guest.game.player.hp = 40
  guest.game.player.score = 50
  guest.game.ammo[0] = 0
  guest.game.keys.add('KeyW')
  host.game.hurt(100)
  assert.equal(guest.waiting, true)
  assert.equal(guest.game.keys.size, 0)
  restart(host)
  assert.equal(host.room, room)
  assert.equal(host.link, link)
  assert.equal(guest.waiting, false)
  assert.equal(guest.game.mode, 'play')
  assert.equal(guest.game.player.hp, 100)
  assert.equal(guest.game.player.score, 0)
  assert.equal(guest.game.ammo[0], 32)
  assert.equal(guest.game.player.z, -14)
  assert.deepEqual(guest.game.monsters, host.game.monsters)
  guest.tick(1)
  assert.equal(host.game.peers.get(guest.id).hp, 100)
})

test('guest death lets the host continue and the guest rejoin the current wave', () => {
  const { host, guest } = pair()
  host.game.wave = 3
  guest.game.hurt(100)
  assert.equal(host.waiting, false)
  assert.equal(host.game.peers.size, 0)
  assert.equal(host.connected, true)
  restart(guest)
  guest.tick(1)
  assert.equal(guest.game.wave, 3)
  assert.equal(host.game.peers.size, 1)
  assert.equal(host.game.peers.get(guest.id).hp, 100)
})

test('six unique seats survive rematches and the seventh guest can retry when one leaves', () => {
  const { host, party, join } = room()
  const guests = Array.from({ length: 5 }, (_, i) => join(i))
  const waiting = join(5)
  assert.equal(waiting.connected, false)
  assert.equal(party.guests.size, 5)
  assert.equal(new Set(guests.map((g) => g.spot)).size, 5)
  host.tick(1)
  for (const g of guests) {
    assert.equal(g.count, 6)
    assert.equal(g.game.peers.size, 5)
    assert.equal(g.game.peers.has(g.id), false)
  }
  const spawns = guests.map((g) => [g.game.player.x, g.game.player.z])
  restart(host)
  assert.deepEqual(
    guests.map((g) => [g.game.player.x, g.game.player.z]),
    spawns,
  )
  for (const g of guests) g.tick(1)
  guests[2].disconnect()
  assert.equal(host.game.peers.size, 4)
  assert.equal(guests[0].count, 5)
  waiting.send({ type: 'knock', id: waiting.id })
  assert.equal(waiting.connected, true)
  assert.equal(waiting.spot, 3)
  assert.equal(guests[0].count, 6)
})

test('pausing, dying or timing out affects only the corresponding guest', () => {
  const { host, party, join } = room()
  const a = join('a'),
    b = join('b')
  a.stopPlaying('paused')
  assert.ok(!host.waiting)
  assert.deepEqual([...host.game.peers.keys()], [b.id])
  a.connect(a.game)
  a.tick(1)
  b.game.hurt(100)
  assert.deepEqual([...host.game.peers.keys()], [a.id])
  party.receive('a', { type: 'ping' }, 18000)
  party.heartbeat(21000)
  assert.equal(party.guests.size, 1)
  assert.equal(host.game.peers.size, 1)
  assert.equal(a.count, 2)
  a.disconnect()
  assert.equal(host.link, null)
  assert.ok(host.room)
})

test('guest shots are relayed once and only damage their target', () => {
  const { host, join } = room()
  const a = join('a'),
    b = join('b'),
    c = join('c')
  const shots = []
  for (const p of [host, a, b, c]) p.game.view.shot = () => shots.push(p)
  const shot = { source: a.id, target: b.id, damage: 24 }
  a.send({ ...shot, type: 'damage' })
  a.send({ ...shot, type: 'shot', point: { x: 0, y: 1, z: -10 }, slot: 0 })
  assert.equal(b.game.player.hp, 76)
  assert.equal(host.game.player.hp, 100)
  assert.equal(c.game.player.hp, 100)
  assert.equal(shots.length, 3)
  assert.equal(shots.includes(a), false)
})

test('starting solo needs no location, WebSocket or LAN server', () => {
  const net = new NetworkManager()
  const game = new Game({ impact() {}, shot() {} }, { play() {} }, net)
  game.mode = 'play'
  net.connect(game)
  game.update(1 / 90)
  assert.equal(net.connected, false)
  assert.equal(net.host, true)
  assert.equal(game.peers.size, 0)
  assert.ok(game.time > 0)
})
