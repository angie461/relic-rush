# Relic Rush

A 2D temple-adventure puzzle game for phones (portrait, full screen), drawn on a canvas.
Original characters, art and levels; inspired by classic tile-based diamond-collecting adventures.

## Run it

```bash
python3 -m http.server 8137
```

Open http://localhost:8137 in your browser's phone/device mode.

## Controls

Tap only. Tap a spot to walk there, tap next to a boulder to push it, tap a cracked wall
(once you have the hammer) to smash it, and tap the snowflake button to freeze snakes.

## Worlds and stages

3 worlds x 5 stages: Jungle Ruins, Sunken Sands, Ember Vault. Stages 1-4 are tiers of vine wall
divided by stone ledges; stage 5 is a boss. Progress, stars, chests and the hammer are saved on
the device.

## Game elements

| Element | What it does |
|---|---|
| Diamonds | The exit stays locked until you have enough |
| Shrubs | Clear them by walking through; some hide diamonds |
| Boulders | Push them; they fall when their support goes, and can fill pits, jam spikes or squash snakes |
| Keys / doors, spikes, fire jets, falling stones, snakes | Hazards and locks |
| Hammer | Found in jungle stage 3; breaks cracked walls to reach treasure chests |
| Boots, snowflake | Power-ups: run faster, freeze snakes |
| Checkpoints | Dying returns you to the last one |
| Bosses | Step on power orbs to shock the guardian; dodge its slam |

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
index.html        page and UI screens
css/style.css     UI styling
js/game2d.js      the game: rules, input, camera, drawing
js/sprites.js     all art, drawn in code (no image files)
js/levels.js      stage settings and boss arenas
js/gen.js         stage generator
js/audio.js       synthesized sound effects
scripts/          web build and solvability check
```

`js/main.js`, the other 3D files and `vendor/` are the earlier 3D version. `index.html` no longer
loads them; they are kept in case you want to go back.
