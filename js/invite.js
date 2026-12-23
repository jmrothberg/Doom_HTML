// Only the two browsers in an invited match exchange game state.
// The PeerJS signaling service is contacted on an explicit invite or join.
import { $ } from './hud.js'

const invite = location.hash.match(/^#join=(jmr-[a-f0-9]{32})$/)?.[1]
function peerId() {
  return (
    'jmr-' +
    Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, '0')).join(
      '',
    )
  )
}

export function setupInvite(net, game) {
  const button = $('invite'),
    field = $('roomLink'),
    status = $('roomStatus')
  if (location.protocol === 'file:') button.hidden = true
  let heartbeat
  addEventListener('pagehide', () => {
    if (net.peer) net.disconnect()
  })
  function show(text) {
    status.textContent = text
  }
  const label = invite ? 'JOIN FRIEND' : 'INVITE FRIEND'
  button.textContent = label
  let attempt = 0
  function reset(message = '') {
    clearInterval(heartbeat)
    attempt++
    field.hidden = true
    button.textContent = label
    button.disabled = false
    show(message)
  }
  net.clearInvite = reset
  async function copy() {
    try {
      await navigator.clipboard.writeText(field.value)
      show('Link copied. Send it to one friend.')
    } catch {
      field.focus()
      field.select()
      show('Copy the link and send it to one friend.')
    }
  }
  button.onclick = async () => {
    if (net.link?.open) {
      net.disconnect()
      return
    }
    if (!field.hidden) return copy()
    const ticket = ++attempt
    const id = peerId()
    button.disabled = true
    show('Connecting…')
    const fail = () => {
      if (ticket !== attempt) return
      net.disconnect()
      show('Could not connect. Retry or play solo.')
    }
    const timeout = setTimeout(fail, 15000)
    try {
      await import('./vendor/peerjs.min.js')
      if (ticket !== attempt) return
      const peer = (net.peer = new window.Peer(id, { secure: true }))
      const attach = (link) => {
        if (net.link || ticket !== attempt) {
          link.close()
          return
        }
        net.link = link
        let lastSeen = performance.now()
        function leave() {
          if (ticket !== attempt) return
          net.disconnect()
          show('Friend disconnected. You can play solo.')
          game.note('FRIEND LEFT   /   SOLO MODE')
        }
        link.on('open', () => {
          if (ticket !== attempt) return
          clearTimeout(timeout)
          lastSeen = performance.now()
          heartbeat = setInterval(() => {
            if (performance.now() - lastSeen > 10000) return leave()
            net.send({ type: 'ping' })
          }, 1500)
          net.host = !invite
          if (invite) net.place(game, 1)
          net.connected = true
          net.waiting = true
          net.clock = 1
          button.disabled = false
          field.hidden = true
          button.textContent = 'LEAVE MATCH'
          show('Friend connected. Both players press Engage.')
          net.send({ type: 'ready', playing: game.mode === 'play' })
        })
        link.on('data', (event) => {
          if (ticket !== attempt || !event || typeof event !== 'object') return
          lastSeen = performance.now()
          if (event.type === 'bye') return leave()
          if (event.type === 'ping') return
          if (event.type === 'ready') {
            net.waiting = !event.playing
            show(event.playing ? 'Friend ready. Press Engage.' : 'Waiting for your friend to engage.')
            game.clearInput()
          } else if (!['welcome', 'left', 'join'].includes(event.type)) {
            net.receive(event)
          }
        })
        link.on('close', leave)
        link.on('error', fail)
      }
      peer.on('error', fail)
      peer.on('open', () => {
        if (ticket !== attempt) return
        if (invite) {
          attach(peer.connect(invite, { serialization: 'json', reliable: true }))
        } else {
          clearTimeout(timeout)
          field.value = location.href.split('#')[0] + '#join=' + id
          field.hidden = false
          button.disabled = false
          button.textContent = 'COPY LINK'
          copy()
        }
      })
      peer.on('connection', (link) => {
        if (invite) link.close()
        else attach(link)
      })
    } catch {
      fail()
    }
  }
}
