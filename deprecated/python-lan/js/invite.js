import { $ } from './hud.js'
import { InviteHost, capacity } from './party.js?v=beasts'

const roomFromURL = () => location.hash.match(/^#match=([a-f0-9]{32})$/)?.[1]
function newId() {
  return Array.from(crypto.getRandomValues(new Uint8Array(16)), (n) =>
    n.toString(16).padStart(2, '0'),
  ).join('')
}

export function setupInvite(net, game) {
  const button = $('invite'),
    field = $('roomLink'),
    share = $('copyLink'),
    fresh = $('newInvite')
  const initial = button.innerHTML
  const engage = $('engage').querySelector('span')
  const engageLabel = engage.textContent
  let guestRoom = roomFromURL(),
    generation = 0,
    retryJoin,
    heartbeat,
    timeout,
    count = 1
  const offline = location.protocol === 'file:'
  button.hidden = offline
  function show(text = '', link = '', canReplace = false) {
    engage.textContent = guestRoom && !net.link ? 'PLAY SOLO' : engageLabel
    $('roomInfo').hidden = offline || !text
    $('roomStatus').textContent = text
    if (guestRoom) link = location.href
    share.hidden = !link || (!guestRoom && !net.link)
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
    retryJoin = null
    count = 1
    clearInterval(heartbeat)
    clearTimeout(timeout)
    label(guestRoom ? 'JOIN FRIEND' : '')
    if (guestRoom) show('Join up to six players. Anyone can share this link.', '', true)
    else show()
  }
  net.clearInvite = reset
  reset()
  if (location.hash.startsWith('#join='))
    show('This link is from an older version. Ask the host for a new link.')
  // The host ID stays in this history entry, never in the host's URL.
  // A reload can reopen the room without putting a new link on the clipboard.
  function rememberHost(id) {
    if (!offline) history.replaceState({ ...history.state, doomHost: id }, '')
  }
  addEventListener('pagehide', () => {
    if (net.room) net.disconnect()
  })
  addEventListener('hashchange', () => {
    // Opening another invite in the same tab must not reuse the old room ID.
    if (roomFromURL() !== guestRoom) location.reload()
  })

  function status(message) {
    const seats = net.link ? count + ' / ' + capacity + '   ·   ' : ''
    $('roomStatus').textContent = seats + message
  }
  async function copy() {
    const link = field.value
    if (!link) return
    try {
      await navigator.clipboard.writeText(link)
      if (field.value === link) status('Link copied. Anyone can share it.')
    } catch {
      if (field.value !== link) return
      status('Copy the selected link to invite friends.')
      field.focus()
      field.select()
    }
  }
  share.onclick = copy

  async function openRoom(restoreId) {
    const ticket = ++generation
    const current = () => ticket === generation
    const guest = Boolean(guestRoom)
    const id = guestRoom || restoreId || newId()
    const shareURL = new URL(location.href)
    shareURL.search = '?v=beasts'
    shareURL.hash = 'match=' + id
    const url = shareURL.href
    net.joining = true
    label('CANCEL')
    show(guest ? 'Finding your friend… You can play solo now.' : 'Creating your link…', '', guest)
    function fail(text) {
      if (!current()) return
      net.disconnect()
      show(text, '', guest)
    }
    function armTimeout() {
      clearTimeout(timeout)
      timeout = setTimeout(
        () =>
          fail(
            guest
              ? 'Host unavailable. Play solo, retry or invite them back.'
              : 'Invite setup timed out. Check your connection and retry.',
          ),
        22000,
      )
    }
    armTimeout()
    try {
      const { joinRoom } = await import('./vendor/trystero.min.js')
      if (!current()) return
      const room = (net.room = joinRoom({ appId: 'jmrothberg-Doom_HTML', identity: 'none' }, id))
      const action = room.makeAction('game')
      const sendTo = (target, data) => action.send(data, { target }).catch(() => {})
      let hostPeer, fullPeer, lastSeen
      function roster(size) {
        count = size
        label(net.link ? 'LEAVE MATCH' : 'COPY LINK')
        show('Invite up to five friends with this link.', url, !net.link)
        if (net.link)
          status(
            count === capacity
              ? 'Room full. Link works when a spot opens.'
              : 'Share this link to bring friends in.',
          )
      }
      const host = guest ? null : new InviteHost(net, sendTo, roster)
      function hostLeft() {
        net.disconnect()
        show('Host left. Play solo or invite friends back.', '', true)
        game.note('HOST LEFT   /   SOLO MODE')
      }
      heartbeat = setInterval(() => {
        const now = performance.now()
        if (host) host.heartbeat(now)
        else if (hostPeer) {
          if (now - lastSeen > 20000) return hostLeft()
          net.send({ type: 'ping' })
        }
      }, 2500)
      room.onPeerJoin(({ peerId }) => {
        if (current() && guest && !hostPeer) sendTo(peerId, { type: 'knock', id: net.id })
      })
      room.onPeerLeave(({ peerId }) => {
        if (!current()) return
        if (host) host.remove(peerId)
        else if (peerId === hostPeer || peerId === fullPeer) hostLeft()
      })
      // Discovery can connect guests to one another. A failed guest-to-guest
      // connection says nothing about whether the host can be reached.
      action.onMessage((event, { peerId }) => {
        if (!current() || !event || typeof event !== 'object') return
        if (host) return host.receive(peerId, event, performance.now())
        if (!hostPeer) {
          if (event.type === 'full') {
            // Keep the discovery channel so a retry needs no second WebRTC
            // handshake. There is no seat until the host sends a welcome.
            clearTimeout(timeout)
            fullPeer = peerId
            net.joining = false
            label('RETRY JOIN')
            show('Room full (6/6). Retry later, play solo or host instead.', '', true)
            retryJoin = () => {
              retryJoin = null
              net.joining = true
              label('CANCEL')
              show('Checking for an open spot…', '', true)
              armTimeout()
              sendTo(fullPeer, { type: 'knock', id: net.id })
            }
            return
          }
          if (event.type !== 'welcome') return
          clearTimeout(timeout)
          retryJoin = null
          fullPeer = null
          hostPeer = peerId
          lastSeen = performance.now()
          net.link = { send: (data) => sendTo(peerId, data) }
          net.host = false
          net.connected = true
          net.joining = false
          net.waiting = true
          net.clock = 1
          net.spot = event.spot || 1
          net.place(game, net.spot)
          roster(2)
          net.send({ type: 'ready', playing: game.mode === 'play' })
          return
        }
        if (peerId !== hostPeer) return
        lastSeen = performance.now()
        if (event.type === 'bye') return hostLeft()
        if (event.type === 'roster') return roster(event.count)
        if (event.type === 'ready') {
          net.hostReady(event)
          status(
            event.playing
              ? 'Join the fight or share this link.'
              : 'Waiting for the host. Share this link.',
          )
          return
        }
        if (event.type === 'state' || event.type === 'player') net.receive(event)
        else if (
          game.mode === 'play' &&
          ['shot', 'damage', 'kill', 'supply', 'wave', 'victory'].includes(event.type)
        )
          net.receive(event)
      })
      if (!guest) {
        clearTimeout(timeout)
        net.joining = false
        rememberHost(id)
        roster(1)
        if (!restoreId) copy()
      }
    } catch {
      fail('Could not start multiplayer. Check your connection and retry.')
    }
  }
  button.onclick = () => {
    if (retryJoin) return retryJoin()
    if (net.link || net.joining) {
      rememberHost(null)
      net.disconnect()
      return
    }
    if (!guestRoom && !field.hidden) copy()
    else openRoom()
  }
  function exitInvitation() {
    guestRoom = undefined
    history.replaceState({ ...history.state, doomHost: null }, '', location.href.split('#')[0])
    net.disconnect()
  }
  fresh.onclick = () => {
    exitInvitation()
    openRoom()
  }
  function restoreHost() {
    const saved = history.state?.doomHost
    if (!offline && !guestRoom && !net.room && /^[a-f0-9]{32}$/.test(saved)) openRoom(saved)
  }
  restoreHost()
  addEventListener('pageshow', (event) => {
    if (event.persisted) restoreHost()
  })
  return {
    preparePlay() {
      // A pending or unanswered invitation must never block solo play.
      if (guestRoom && !net.link) exitInvitation()
      return !net.joining
    },
    updateMenu(mode) {
      if (!net.room || mode === 'paused') return
      status(
        net.host
          ? 'Your invite stays active across rounds.'
          : 'Still connected. Play again to rejoin.',
      )
    },
  }
}
