# JMR's DOOM

## [▶ Play JMR's DOOM now](https://jmrothberg.github.io/Doom_HTML/)

**[https://jmrothberg.github.io/Doom_HTML/](https://jmrothberg.github.io/Doom_HTML/)** · [Download offline solo](https://github.com/jmrothberg/Doom_HTML/raw/refs/heads/main/JMR%27s%20DOOM.html) · [More games on JMR Play](https://jmrothberg.github.io/)

Survive five waves of monsters and drones in Sector 07 and defeat the Siege Warden. Play solo or with up to five friends in a WebGL 2 browser. No account, installation or Python required.

Select **Click to Engage** or **Tap to Engage** to start solo. For offline play, open the downloaded `JMR's DOOM.html`.

[![Play JMR's DOOM — Riftmaw and Hollowwing in Sector 07](JMR%27s%20DOOM-preview.jpg)](https://jmrothberg.github.io/Doom_HTML/)

## Invite friends

The public link opens the game. **To play together, share the room link.**

1. **Host** — Select **invite playNOW!** at the start or in the pause menu. Send the copied link, including `#match=…`, and keep the host tab open.
2. **Join** — Open the invite, select **Join Friend**, then **Engage**. You can join mid-wave. Anyone can forward the same invite using **Copy Link**.
3. **Play again** — The link survives deaths, restarts and same-tab reloads. Active guests join the host’s next round automatically. Fallen guests can select **Play Again** to rejoin.

Cyan markers identify other players. Friendly fire is on. Guests can pause without stopping the fight. A host pause freezes it for everyone. Closing the host tab or leaving as host ends the room. **New Link** replaces the invite when no guests are connected.

### Trouble joining?

- **Room full** — Select **Retry Join** when someone leaves.
- **Host away** — Choose **Play Solo** or **Host Instead** to send a new invite back.
- **Message stuck** — Resend the complete room URL as plain text if iMessage stalls on the preview.
- **Connection timeout** — Check that the host is online, then retry or switch networks. WebRTC connections can be blocked. Solo touch controls passed simulated iPhone and iPad tests, but multiplayer timed out in WebKit.

## Controls

| Action | Keyboard and mouse | Touch |
|---|---|---|
| Move / sprint | WASD or ↑ ↓ / Shift + W | Left stick / push fully forward |
| Look | Mouse or ← → (turn), I and K (look up/down) | Drag on the arena |
| Fire / aim | Left click or Space / hold right click | Hold reticle / tap AIM |
| Switch weapons | 1–3, Q, wheel or middle click | SWAP |
| Reload | R | R |
| Pause / sound | P or Esc / M | Pause / speaker icon |

**1 Kestrel AR** for bursts · **2 Viper 9** for unlimited reserve ammo · **3 Arc Cannon** for groups

Sidestep the Riftmaw’s claws and the Hollowwing’s green acid. Aim for monster heads and drone cores for double damage. Green cases restore health. Amber cases refill ammo.

<details>
<summary><strong>Development, hosting and optional LAN play</strong></summary>

- **Web** — GitHub Pages serves `main` from `/ (root)`. For development, serve the repository over HTTP. Run `npm test` with Node.js.
- **Offline build** — With esbuild on your PATH, run `node tools/standalone.mjs`.
- **Multiplayer** — Trystero uses public Nostr relays for discovery. WebRTC carries gameplay through the host’s browser. Anyone with the room link can join an open spot.
- **Art** — [Bestiary.blend](tools/Bestiary.blend) contains the monsters. [JMR's DOOM.blend](tools/JMR%27s%20DOOM.blend) contains the weapons, drones and supplies. Back up edits before regenerating scenes and meshes with Blender 5.3.1.

```sh
blender -b --factory-startup -P tools/beasts.py
blender -b --factory-startup -P tools/forge.py
```

For a trusted private LAN, run these commands from the repository root.

```sh
python3 -m venv .venv
.venv/bin/python -m pip install -r requirements.txt
.venv/bin/python server.py
```

Open [localhost](http://localhost:8000/) or the host’s LAN address on port 8000 and select **Engage**. The relay uses port 8765. Pausing leaves the LAN session. On a configured Mac, `Play JMR's DOOM.command` starts the server and opens the game.

[Three.js and Trystero licenses](js/vendor/) · [Font licenses](assets/fonts/) · [Earlier nine-weapon sprite version](deprecated/)

Use the current LAN launcher. The archived server forcibly stops processes on its ports.

</details>
