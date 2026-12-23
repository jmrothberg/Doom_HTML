import { test } from 'node:test'
import assert from 'node:assert/strict'
import { NetworkManager } from '../js/networking.js'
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

function pair() {
  const host = player(true)
  const guest = player(false)
  for (const [local, remote] of [
    [host, guest],
    [guest, host],
  ]) {
    local.connected = true
    local.link = {
      send(message) {
        const event = structuredClone(message)
        if (event.type === 'ready') remote.peerReady(event)
        else remote.receive(event)
      },
    }
  }
  guest.connect(guest.game)
  guest.tick(1)
  return { host, guest }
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

test('a guest leaving while paused releases the host without closing the room', () => {
  const { host, guest } = pair()
  const room = host.room
  guest.stopPlaying('paused')
  assert.equal(host.waiting, true)
  host.releasePlayer()
  assert.equal(host.waiting, false)
  assert.equal(host.room, room)
  assert.equal(host.game.peers.size, 0)
  assert.equal(host.link, null)
})
