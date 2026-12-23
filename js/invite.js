// One guest per invitation. Discovery runs only after the player opts in.
// Keep the host's room alive across guest disconnects and mid-wave joins.
import { $ } from './hud.js'

const roomFromURL = () => location.hash.match(/^#match=([a-f0-9]{32})$/)?.[1]
function newId() {
  return Array.from(crypto.getRandomValues(new Uint8Array(16)), (n) =>
    n.toString(16).padStart(2, '0'),
  ).join('')
}

export function setupInvite(net, game) {
  const button = $('invite'),
    field = $('roomLink'),
    fresh = $('newInvite')
  const initial = button.innerHTML
  let guestRoom = roomFromURL(),
    generation = 0,
    heartbeat,
    timeout
  const offline = location.protocol === 'file:'
  button.hidden = offline
  function show(text = '', link = '', canReplace = false) {
    $('roomInfo').hidden = offline || !text
    $('roomStatus').textContent = text
    field.value = link
    field.hidden = !link
    fresh.hidden = !canReplace
    fresh.textContent = guestRoom ? 'HOST INSTEAD' : 'NEW LINK'
  }
  function label(text = '') {
    if (text) button.textContent = text
    else button.innerHTML = initial
    button.title = text || 'Invite a friend to join this match'
    button.dataset.action = text === 'LEAVE MATCH' ? 'leave' : text ? 'link' : 'invite'
    button.disabled = false
  }
  function reset() {
    generation++
    clearInterval(heartbeat)
    clearTimeout(timeout)
    label(guestRoom ? 'JOIN FRIEND' : '')
    show()
  }
  net.clearInvite = reset
  reset()
  if (location.hash.startsWith('#join='))
    show('This link is from an older version. Ask the host for a new link.')
  addEventListener('pagehide', () => {
    if (net.room) net.disconnect()
  })
  addEventListener('hashchange', () => {
    // Opening another invite in the same tab must not reuse the old room ID.
    if (roomFromURL() !== guestRoom) location.reload()
  })

  async function copy() {
    const link = field.value
    if (!link) return
    try {
      await navigator.clipboard.writeText(link)
      if (field.value === link) show('Link copied. Your friend can join mid-wave.', link, true)
    } catch {
      if (field.value !== link) return
      show('Copy this link. Your friend can join mid-wave.', link, true)
      field.focus()
      field.select()
    }
  }

  async function openRoom() {
    const ticket = ++generation
    const current = () => ticket === generation
    const guest = Boolean(guestRoom)
    const id = guestRoom || newId()
    const shareURL = new URL(location.href)
    shareURL.search = '?v=playnow'
    shareURL.hash = 'match=' + id
    const url = shareURL.href
    net.joining = true
    label('CANCEL')
    show(guest ? 'Finding your friend…' : 'Creating your link…')
    function fail(text) {
      if (!current()) return
      net.disconnect()
      show(text, '', guest)
    }
    timeout = setTimeout(
      () =>
        fail(
          guest
            ? 'Host unreachable. Retry or ask for a fresh link.'
            : 'Invite setup timed out. Check your connection and retry.',
        ),
      22000,
    )
    try {
      const { joinRoom } = await import('./vendor/trystero.min.js')
      if (!current()) return
      const room = (net.room = joinRoom({ appId: 'jmrothberg-Doom_HTML', identity: 'none' }, id))
      const action = room.makeAction('game')
      const sendTo = (target, data) => action.send(data, { target }).catch(() => {})
      let partner,
        hasPlayed = false,
        lastSeen = 0
      function release() {
        if (!current()) return
        clearInterval(heartbeat)
        net.releasePlayer()
        partner = null
        hasPlayed = false
        if (guest) {
          net.disconnect()
          show('Host left. Retry if the room is still open.', '', true)
        } else {
          label('COPY LINK')
          show('Friend left. Reuse this link or create a new one.', url, true)
        }
        game.note('FRIEND LEFT   /   SOLO MODE')
      }
      function connected(peerId) {
        clearTimeout(timeout)
        partner = peerId
        net.link = { send: (data) => sendTo(peerId, data) }
        net.host = !guest
        net.connected = true
        net.joining = false
        net.waiting = guest
        net.clock = 1
        if (guest) net.place(game, 1)
        label('LEAVE MATCH')
        show('Friend connected. Press Engage when ready.')
        net.send({ type: 'ready', playing: game.mode === 'play' })
        lastSeen = performance.now()
        heartbeat = setInterval(() => {
          if (performance.now() - lastSeen > 20000) return release()
          net.send({ type: 'ping' })
        }, 2500)
      }
      room.onPeerJoin(({ peerId }) => {
        if (current() && guest) sendTo(peerId, { type: 'knock' })
      })
      room.onPeerLeave(({ peerId }) => {
        if (current() && peerId === partner) release()
      })
      room.onError(({ code }) => {
        if (current() && !partner && guest && code === 'peer-connect-failed')
          fail('Direct connection blocked. Try another network or a fresh invite.')
      })
      action.onMessage((event, { peerId }) => {
        if (!current() || !event || typeof event !== 'object') return
        if (!guest && event.type === 'knock') {
          if (partner) {
            sendTo(peerId, { type: 'full' })
            return
          }
          sendTo(peerId, { type: 'welcome' })
          connected(peerId)
          return
        }
        if (guest && !partner) {
          if (event.type === 'full')
            fail('This match already has two players. Try again after one leaves.')
          if (event.type === 'welcome') connected(peerId)
          return
        }
        if (peerId !== partner) return
        lastSeen = performance.now()
        if (event.type === 'bye') return release()
        if (event.type === 'ping') return
        if (event.type === 'ready') {
          // A guest on the start screen is a spectator until they engage.
          // After joining, either player can pause the shared simulation.
          hasPlayed ||= event.playing
          net.waiting = !event.playing && (guest || hasPlayed)
          if (net.waiting) game.clearInput()
          if (!guest && event.playing && game.mode === 'play') net.tick(1)
          show(
            event.playing
              ? 'Friend ready. Join the fight!'
              : 'Friend connected. Press Engage when ready.',
          )
          return
        }
        if (['welcome', 'left', 'join', 'knock', 'full'].includes(event.type)) return
        if (!guest && !hasPlayed) return
        net.receive(event)
      })
      if (!guest) {
        clearTimeout(timeout)
        net.joining = false
        label('COPY LINK')
        show('Share this link. Your friend can join mid-wave.', url, true)
        copy()
      }
    } catch {
      fail('Could not start multiplayer. Check your connection and retry.')
    }
  }
  button.onclick = () => {
    if (net.link || net.joining) {
      net.disconnect()
      return
    }
    if (!field.hidden) copy()
    else openRoom()
  }
  fresh.onclick = () => {
    net.disconnect()
    guestRoom = undefined
    history.replaceState(null, '', location.href.split('#')[0])
    openRoom()
  }
}
