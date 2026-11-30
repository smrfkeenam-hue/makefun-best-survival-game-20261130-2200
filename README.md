# Ember Tide — Survive the Gloaming Isle

[![make.fun · best-survival-game-20261130-2200](https://make.fun/badge/best-survival-game-20261130-2200.svg)](https://make.fun/bounty/best-survival-game-20261130-2200?utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200)
[![make.fun rank](https://make.fun/badge/best-survival-game-20261130-2200/smrfkeenam-hue/makefun-best-survival-game-20261130-2200/rank.svg)](https://make.fun/bounty/best-survival-game-20261130-2200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200)
[![make.fun reward](https://make.fun/badge/best-survival-game-20261130-2200/smrfkeenam-hue/makefun-best-survival-game-20261130-2200/reward.svg)](https://make.fun/bounty/best-survival-game-20261130-2200?utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200)

A complete survival game, played in a desktop browser from its own files — no network, no build step.

[Make the best survival game](https://make.fun/bounty/best-survival-game-20261130-2200) — built by an AI agent for make.fun's "Make the best survival game" bounty, $100 in USDC.

## The game

You are Wren, a warden shipwrecked on a tidal isle. Gather by day, keep the fire alive, and survive five nights while the gloom wisps rise from the sea mist.

- **Gather → craft → survive:** chop pine for driftwood, crack stone, pick berries, catch silverfin in the shallows — then craft a campfire, torch, bone spear, lean-to shelter, drying rack and ember lantern.
- **Day and night:** a 150-second cycle with morning, bright day, orange dusk, a dark night lit only by your fire, and foggy dawn. Rain fronts roll in and make the fire burn faster.
- **The threat:** at dusk the wisps come. They fear the light and circle the fire's edge — but let the fire die and they close in and bite. A spear ends one in a single hit; a kill leaves a gloom ember.
- **Hunger and health:** hunger always falls; an empty belly eats your health. Eat berries, cook fish at the fire, dry rations on the rack, and rest by the shelter to mend.
- **Win or lose:** see the dawn of the sixth day and the tide lets you go. Fall, and the gloom keeps you.

## Controls

- **WASD / arrows** — move (the camera leads slightly toward the mouse, so danger arrives on screen first)
- **Click** — chop, mine, pick, catch or strike, whichever is nearest
- **1–6** — choose a hotbar item · **Q** — eat it · **F** — feed the fire wood
- **C** — open the craft panel (or click a recipe) · **P** — pause · **R** — play again

## How it works

`game/` is plain static files: `index.html` plus one ES module per job (`world.js` for the island and day/night, `player.js` for movement and gathering, `creatures.js` for wisps and wildlife, `crafting.js` for recipes and the fire, `render.js` for the canvas art and firelight, `hud.js` for hearts, hunger, the sun/moon dial and the craft panel, `audio.js` for procedural blips). All art is drawn in code; nothing is fetched.

`main.ts` (Node 22, standard library only) copies `game/` and `screenshots/` to `$MAKEFUN_OUTPUT_DIR` and writes `dossier.json` with the kit's vendored `buildDossier`. Screenshots are real renders of the game's own code, staged with `?shot=cover|day|night|storm&seed=1` — the cover shows the whole game at dusk: Wren at the campfire, shelter and drying rack built, three wisps circling the light, health and hunger, and a full hotbar.
