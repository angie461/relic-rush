# Relic Rush

A 3D temple-adventure puzzle game for phones (portrait, full screen), built with Three.js.
Original characters, art and levels; inspired by the stage-by-stage diamond-collecting
adventure genre.

## Run it

```bash
cd relic-rush
python3 -m http.server 8137
```

Open http://localhost:8137 (use your browser's phone/device mode, or open it on your phone
via your computer's local IP on the same Wi-Fi).

## Controls

- **Tap** the floor: the explorer walks there smoothly (pathfinding around walls and traps).
- **Tap a stone block**: push it. Push blocks into pits to cross them.
- **Drag** left/right to orbit the camera, up/down to tilt it.

## Worlds and stages

3 worlds x 5 stages (15 total), each themed (Jungle Ruins, Sunken Sands, Ember Vault) with its own
lighting, fog, decorations and a **boss** at stage 5. Pick stages on the **World Map**; progress,
stars and relics are saved on the device.

## Game elements

| Element | What it does |
|---|---|
| Diamonds / hidden diamonds | Collect them for stars; hidden ones sit in corners |
| Keys / doors | A key opens one locked door |
| Spikes | Rise on a rhythm; the explorer waits for a safe moment |
| Pits + blocks | Bottomless; push a block in to cross |
| Crumbling tiles | Fall away after you step off (one-way routes) |
| Checkpoints | Glowing altars; dying respawns you at the last one |
| Cracked walls | Tap them to open secret closets with a golden relic |
| Sentinels | Patrolling stone guards; avoid them |
| Bosses | Step on power orbs to shock the guardian (3 hits); dodge its slam; the exit stays sealed until it falls |

## Add your own levels

Edit `js/levels.js`. Each level is an ASCII map (legend at the top of that file).
Row 0 is the far end of the temple; the player starts at `@`.
Then check your design with `node scripts/validate-levels.mjs`: it searches every possible
move sequence and tells you whether the level is solvable and whether all diamonds can be collected.

## Turn it into an Android / iOS app (free)

Requires Node.js, plus Android Studio (Android) or Xcode on a Mac (iOS).

```bash
npm install
npm run cap:add:android      # once
npm run cap:android          # builds ./www, syncs, opens Android Studio
npm run cap:add:ios          # once, on a Mac
npm run cap:ios
```

Before publishing, change `appId` in `capacitor.config.json`. Lock to portrait in
`android/app/src/main/AndroidManifest.xml` (`android:screenOrientation="portrait"`) and in
Xcode's "Deployment Info". Publishing costs: Google Play $25 once, Apple $99/year.

## Desktop

The same code runs in any desktop browser. For a desktop app, wrap `www/` with Electron or Tauri.

## Layout

```
index.html        page + UI screens
css/style.css     UI styling (safe-area aware, any phone size)
js/main.js        game engine: level building, tap-to-move, traps, camera
js/levels.js      level maps
js/player.js      the explorer model + animation
js/textures.js    procedural stone/wood textures (no image files)
js/audio.js       synthesized sound effects
vendor/           three.js (r160, MIT license)
```


## Classic-style gameplay (current design)

- Stages are procedurally generated winding temple mazes (`js/gen.js`) viewed from a steep follow camera, in the spirit of classic tile-based treasure hunts.
- Walk through undergrowth to clear it, roll boulders (they carry carved faces) into pits, grab keys for doors, break cracked walls to reach treasure chests of amber gems, dodge spikes and guards.
- The exit gate stays locked until you collect enough diamonds (shown in the HUD counter); boss stages also need the guardian defeated.
- `node scripts/validate-levels.mjs` proves every stage is solvable and every diamond reachable.
