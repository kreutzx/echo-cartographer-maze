[![make.fun · best-maze-game-20261212-1200](https://make.fun/badge/best-maze-game-20261212-1200.svg)](https://make.fun/bounty/best-maze-game-20261212-1200?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)
[![rank](https://make.fun/badge/best-maze-game-20261212-1200/kreutzx/echo-cartographer-maze/rank.svg)](https://make.fun/bounty/best-maze-game-20261212-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)
[![reward](https://make.fun/badge/best-maze-game-20261212-1200/kreutzx/echo-cartographer-maze/reward.svg)](https://make.fun/bounty/best-maze-game-20261212-1200?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)

# Echo Cartographer — 30 levels, portals, portcullises, compass, rival race, a blueprint map that fills as you go

![Echo Cartographer cover — Ember maze mid-run: combo ×3, compass, rival race bar, charted minimap](https://raw.githubusercontent.com/kreutzx/echo-cartographer-maze/main/screenshots/1-cover.jpg)

| Title & modes | Blueprint fog (Void realm) | Gate reached — Grade S |
|---|---|---|
| ![Title screen with 4 modes and feature chips](https://raw.githubusercontent.com/kreutzx/echo-cartographer-maze/main/screenshots/2-title.jpg) | ![Void realm blueprint fog with portals and portcullises](https://raw.githubusercontent.com/kreutzx/echo-cartographer-maze/main/screenshots/3-fog.jpg) | ![Win screen with stars, Grade S and next-chart preview](https://raw.githubusercontent.com/kreutzx/echo-cartographer-maze/main/screenshots/4-win.jpg) |

A complete maze game that runs offline in desktop Chrome from static files —
no build step, no network request, no external assets. All art is drawn in
code on canvas and all sound is synthesized with WebAudio.

You are the cartographer. Your lantern lights a few corridors, your **echo
pulse** reveals a wide ring, and the **blueprint map fills with light as you
walk** — uncharted corridors stay faint, charted ones glow, and the minimap
fills in step with you. Brass keys hide in dead ends (follow their light
beacons and the **compass needle**); the golden **EXIT** stays locked until
you hold them all. **Portals** pop you across the maze, a **brass lever**
unbars **portcullis** shortcuts (wardens cannot pass a barred gate), gems
chained within 6 seconds build a **combo multiplier up to ×5**, and a
**rival ghost** races you to par time on the race bar. Wardens chase when
you come near, spike traps cost a heart, and shields, swift boots, hearts
and echo orbs are scattered through every maze. Every run is **timed,
stepped and scored**, earns up to ★★★ and a **Grade S/A/B/C**.

**Modes (4).** Campaign — 30 levels in 5 realms (Verdant, Ember, Frost,
Void, Solar) with stars and unlocks. Endless Descent — bigger, meaner mazes
until the wardens win. Time Attack — a 75-second countdown; gems add 2s,
hourglasses 12s. Daily Seed — one seeded maze a day, the same chart for
everyone.

**Generators (4).** Recursive Backtracker (long winding corridors),
randomized Kruskal (many short branches), randomized Prim (dense heart,
spiky rim) and Wilson's loop-erased walks (hardest to read), each braided
with loops so a wrong turn costs time instead of ending the run. Every maze
is reproducible from its seed.

**Play.** WASD / arrow keys, swipe or touch pad — or click any corridor and
walk the route. Space = echo pulse, H = hint route, F = freeze wardens,
P/Esc = pause, R = restart, M = mute. Step on a portal ring to teleport,
step on the lever to toggle every portcullis. Settings cover SFX/music volume,
fog, minimap, reduced motion and difficulty; stars, bests and lifetime
stats persist in localStorage.

**Source layout (one job per file).** `game/src/generators.js` (4 generators
+ BFS), `levels.js` (30 campaign charts, themes, modes), `render.js` (board
+ minimap), `main.js` (state, warden AI, input, screens), `audio.js`
(WebAudio synth + realm pads), `storage.js` (saves/stats), `rng.js` (seeded
randomness). `main.ts` hands the game in with the kit's dossier builder.

Run locally: `node serve.ts` then open http://localhost:8080.
Hand-in check: `mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts`.

MIT licensed. Original idea, art, sounds and names.
