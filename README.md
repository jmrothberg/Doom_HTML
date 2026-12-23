# JMR's DOOM

**[Play JMR's DOOM in your browser](https://jmrothberg.github.io/Doom_HTML/)** · [Download the offline solo game](https://github.com/jmrothberg/Doom_HTML/raw/refs/heads/main/JMR%27s%20DOOM.html)

Fight through five waves of drones in Sector 07 and take down the Siege Warden. Play solo or invite a friend. The browser handles the game, including the 3D graphics, sound and enemy simulation.

![JMR's DOOM gameplay](JMR%27s%20DOOM-preview.jpg)

## Play without Python

**On the web** — Open [the game](https://jmrothberg.github.io/Doom_HTML/) in a WebGL 2 browser and select **Click to Engage** or **Tap to Engage**. No account or installation is required.

**Offline** — Double-click the standalone file `JMR's DOOM.html` for solo play. It includes the models, fonts and game code. Opening the development file `index.html` directly from disk will not load the game.

## Play with a friend

1. Select **invite playNOW!** at the start or press **P** during a game to invite a friend.
2. Send the copied link. If your browser blocks clipboard access, select **Copy Link** or copy the displayed address.
3. Your friend opens the link and selects **Join Friend**, then **Engage**. You can start before they arrive. They join your current wave with the surviving enemies and remaining supplies.

**Keep the same invite** — Keep your host tab open. Your link works across deaths, **Play Again**, **Restart**, and a reload in the same tab. If you die, a friend who is still playing waits for your next round and joins it automatically. If your friend dies, they can select **Play Again** to rejoin. **New Link** replaces the old address. Selecting **Leave Match** as host or closing the host tab ends hosting.

**If the host is away** — Select **Play Solo** at any time, even while the game is looking for your friend. To invite them back, choose **Host Instead** on the invitation screen and send them your own link. If you already started solo, pause with **P** or the pause icon and select **invite playNOW!**.

Each web match supports a host and one guest. You share the wave and can damage each other. A cyan marker identifies the other player. Once both players have engaged, pausing freezes the match until both resume. If one player leaves, the other can continue solo.

Invites use [Trystero](https://github.com/dmotz/trystero) with public Nostr relays for discovery. Gameplay travels directly between browsers over WebRTC. Share a link only with someone you trust. Some networks block direct connections. If a retry fails, try another network. Starting solo from the main page does not use the discovery service.

## Controls

| Action | Keyboard and mouse | Touch |
| --- | --- | --- |
| Move | WASD or up and down arrows | Left stick |
| Sprint | Hold Shift while moving forward | Push the stick fully forward |
| Look | Mouse, left and right arrows, I and K | Drag on the arena |
| Fire | Left mouse button or Space | Hold the reticle button |
| Aim | Hold right mouse button | Tap Aim |
| Change weapon | 1 Kestrel AR, 2 Viper 9, 3 Arc Cannon. Cycle with Q, middle click or wheel | Swap |
| Reload | R | R |
| Pause | P or Escape | Pause icon |
| Toggle sound | M | Speaker icon |

## Survive the waves

Aim at the red core for double damage. Use the Kestrel AR for bursts, the Viper 9 when you run low on ammo, and the Arc Cannon against groups. The Viper has unlimited reserve ammunition but still needs reloading. Sidestep incoming shots or take cover behind crates. Green cases restore health. Amber cases replenish ammunition.

## GitHub Pages

The hosted game is a static site. GitHub Pages publishes the root of `main` in this repository. For a fork, choose **Settings → Pages → Deploy from a branch**, then select `main` and `/ (root)`. Keep `index.html`, `styles.css`, `js/`, `assets/models/`, `assets/fonts/` and `.nojekyll` together. All runtime paths are relative, so the game works under a repository URL. Updates to the selected branch publish automatically. See [GitHub’s Pages instructions](https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site).

## Development and optional LAN play

- Serve the project with any static HTTP server for browser development. Run `npm test` with a current Node.js release to check the simulation.
- To rebuild the standalone solo file, put esbuild on your PATH and run `node tools/standalone.mjs`. Tested with esbuild 0.28.2.
- For the optional Python LAN relay, run the commands below from the source directory. On a configured Mac, `Play JMR's DOOM.command` also starts the relay and opens the game.

```sh
python3 -m venv .venv
.venv/bin/python -m pip install -r requirements.txt
.venv/bin/python server.py
```

Open [localhost on port 8000](http://localhost:8000) or use the host computer’s LAN address on other devices. Select **Engage** directly to share the LAN session. The relay uses port 8765 and trusts clients. Use it on a private network. Pausing leaves the LAN session. The next active browser takes over if the host disconnects.

## Artwork and libraries

The arena is constructed in `js/arena.js`. The editable source for weapons, enemies and supplies is `tools/JMR's DOOM.blend`. Run `blender -b --factory-startup -P tools/forge.py` to regenerate the Blender scene and meshes. Save any manual edits separately first because regeneration overwrites both. Tested in Blender 5.3.1.

The game bundles Three.js r180 and Trystero 0.27.0. Library licenses are in `js/vendor/` and font licenses are in `assets/fonts/`.


## Previous version

The [deprecated folder](deprecated/) preserves the earlier nine-weapon sprite version. The root of `main` contains the current 3D game. The legacy server forcibly stops processes on its ports, so use the current launcher for LAN play.
