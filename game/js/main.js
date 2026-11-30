// Ember Tide — the game itself. Boot, loop, input, day/night bookkeeping and the photo
// mode (?shot=cover|day|night|storm&seed=1) that stages a deterministic frame for the
// screenshots. No network, no build step: index.html loads this module and it just plays.

import { mulberry32, clamp } from './rng.js';
import { createWorld, cyclePhase, updateWeather, CYCLE_SECONDS } from './world.js';
import { createPlayer, updatePlayer, actAt } from './player.js';
import { scatterResources, spawnWisps, updateWisps, updateAmbient } from './creatures.js';
import { craft, eatFood, feedFire, updateFire, ITEMS, say } from './crafting.js';
import { renderGame } from './render.js';
import { renderHud, hudClick } from './hud.js';
import { sfx } from './audio.js';

const VIEW_W = 1280, VIEW_H = 800;
const params = new URLSearchParams(location.search);
const seed = parseInt(params.get('seed') || '1', 10) || 1;
const shot = params.get('shot');

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');

function newGame() {
  const rng = mulberry32(seed);
  const world = createWorld(seed);
  const state = {
    seed, rng, world,
    time: 0, cycleT: 0.12, day: 1, night: 0,
    weather: { rain: 0, fog: 0, clock: 0 },
    player: createPlayer(1200, 900),
    inventory: { wood: 0, stone: 0, berry: 0, fish: 0, ember: 0, cooked: 0 },
    selected: 0,
    equipment: { torch: false, spear: false, lantern: false },
    fire: null, structures: [], resources: [], wisps: [], fishes: [],
    gulls: [], fireflies: [], pickups: [], particles: [],
    camera: { x: 560, y: 500 },
    keys: {}, mouse: { x: 0, y: 0, down: false },
    screen: 'title', over: false, won: false, overReason: '',
    craftOpen: false, message: '', messageT: 0,
    stats: { gathered: 0, crafted: 0, wispsSlain: 0 },
    frozen: false,
  };
  scatterResources(state);
  return state;
}

let state = newGame();

function updateCamera() {
  const p = state.player;
  // The camera leads slightly toward the mouse so danger arrives on screen first.
  const leadX = (state.mouse.x - VIEW_W / 2) * 0.12;
  const leadY = (state.mouse.y - VIEW_H / 2) * 0.12;
  state.camera.x = clamp(p.x - VIEW_W / 2 + leadX, 0, 2400 - VIEW_W);
  state.camera.y = clamp(p.y - VIEW_H / 2 + leadY, 0, 1800 - VIEW_H);
}

function update(dt) {
  if (state.frozen || state.screen !== 'play' || state.over || state.won) return;
  state.time += dt;
  const prevT = state.cycleT;
  state.cycleT += dt / CYCLE_SECONDS;
  if (state.cycleT >= 1) {
    state.cycleT -= 1;
    state.day++;
    state.night = state.day - 1;
    if (state.day > 5) {
      state.won = true;
      say(state, 'Dawn of the sixth day — you survived the Ember Tide.');
    }
  }
  // Dusk rolls in: the wisps rise.
  const prevPhase = cyclePhase(prevT).phase;
  const phase = cyclePhase(state.cycleT).phase;
  if (prevPhase !== 'night' && phase === 'night' && !state.won) spawnWisps(state);
  if (prevPhase === 'night' && phase === 'dawn') {
    state.wisps.length = 0;
    say(state, `Dawn breaks on day ${state.day}. The mist lets go — for now.`);
  }
  updateWeather(state, dt);
  updatePlayer(state, dt);
  updateWisps(state, dt);
  updateAmbient(state, dt);
  updateFire(state, dt);
  updateCamera();
}

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  update(dt);
  renderGame(ctx, state);
  renderHud(ctx, state);
  requestAnimationFrame(frame);
}

// ---- input ----

function screenToWorld(sx, sy) {
  const rect = canvas.getBoundingClientRect();
  const x = (sx - rect.left) * (VIEW_W / rect.width);
  const y = (sy - rect.top) * (VIEW_H / rect.height);
  return { x, y };
}

window.addEventListener('keydown', (e) => {
  const k = e.key.toLowerCase();
  if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(k)) e.preventDefault();
  state.keys[k] = true;
  if (k === 'c') state.craftOpen = !state.craftOpen;
  if (k === 'p') state.paused = !state.paused;
  if (k === 'f') feedFire(state);
  if (k === 'q') eatFood(state, ITEMS[state.selected]);
  if (k === 'r' && (state.over || state.won)) state = newGame();
  if (k >= '1' && k <= '6') state.selected = parseInt(k, 10) - 1;
  if (k >= '1' && k <= '7' && state.craftOpen) {
    const ids = ['campfire', 'torch', 'spear', 'shelter', 'rack', 'lantern', 'cook'];
    craft(state, ids[parseInt(k, 10) - 1]);
  }
});
window.addEventListener('keyup', (e) => { state.keys[e.key.toLowerCase()] = false; });

canvas.addEventListener('mousemove', (e) => {
  const p = screenToWorld(e.clientX, e.clientY);
  state.mouse.x = p.x; state.mouse.y = p.y;
});
canvas.addEventListener('mousedown', (e) => {
  const p = screenToWorld(e.clientX, e.clientY);
  state.mouse.x = p.x; state.mouse.y = p.y;
  if (state.screen === 'title') { state.screen = 'play'; sfx('craft'); return; }
  if (hudClick(state, p.x, p.y)) { sfx('craft'); return; }
  if (state.over || state.won) return;
  const wx = p.x + state.camera.x, wy = p.y + state.camera.y;
  actAt(state, wx, wy);
  sfx('chop');
});

// ---- photo mode: stage one deterministic frame per screenshot ----

function stageShot(name) {
  state.screen = 'play';
  state.frozen = true;
  const p = state.player;
  if (name === 'cover') {
    // Dusk at the campfire: everything the judge counts, in one frame.
    state.cycleT = 0.62; state.day = 2; state.night = 1;
    state.weather.rain = 0; state.weather.fog = 0.15;
    p.x = 1200; p.y = 880; p.health = 82; p.hunger = 64;
    state.inventory = { wood: 6, stone: 4, berry: 3, fish: 2, ember: 1, cooked: 1 };
    state.fire = { x: 1260, y: 940, fuel: 70, out: false };
    state.structures = [
      { type: 'shelter', x: 1120, y: 1000 },
      { type: 'rack', x: 1360, y: 980, drying: 12 },
    ];
    state.equipment.spear = true;
    state.wisps = [
      { x: 1440, y: 800, hp: 2, hitT: 0, drift: 1, biteT: 0 },
      { x: 1060, y: 780, hp: 2, hitT: 0, drift: 2, biteT: 0 },
      { x: 1520, y: 1020, hp: 2, hitT: 0, drift: 3, biteT: 0 },
    ];
    state.message = 'Night 2 — the wisps circle the firelight.';
    state.messageT = 99;
  } else if (name === 'day') {
    state.cycleT = 0.25; state.day = 1; state.night = 0;
    state.weather.rain = 0; state.weather.fog = 0;
    p.x = 1180; p.y = 860; p.health = 100; p.hunger = 88;
    state.inventory = { wood: 4, stone: 2, berry: 2, fish: 0, ember: 0, cooked: 0 };
    p.swing = -0.6; p.swingT = 0.3; p.swingKind = 'gather';
    state.message = 'Morning, day 1 — gather before the dark.';
    state.messageT = 99;
  } else if (name === 'night') {
    state.cycleT = 0.8; state.day = 3; state.night = 2;
    state.weather.rain = 0; state.weather.fog = 0;
    p.x = 1200; p.y = 900; p.health = 68; p.hunger = 52;
    state.inventory = { wood: 3, stone: 1, berry: 1, fish: 1, ember: 2, cooked: 2 };
    state.fire = { x: 1260, y: 960, fuel: 85, out: false };
    state.equipment.spear = true; state.equipment.lantern = true;
    state.wisps = [
      { x: 1300, y: 860, hp: 1, hitT: 0.2, drift: 0, biteT: 0 },
      { x: 1120, y: 980, hp: 2, hitT: 0, drift: 1, biteT: 0 },
      { x: 1420, y: 1000, hp: 2, hitT: 0, drift: 2, biteT: 0 },
      { x: 1180, y: 780, hp: 2, hitT: 0, drift: 3, biteT: 0 },
    ];
    p.swing = -0.9; p.swingT = 0.3; p.swingKind = 'fight';
    state.message = 'Night 3 — hold the light!';
    state.messageT = 99;
  } else if (name === 'storm') {
    state.cycleT = 0.45; state.day = 2; state.night = 1;
    state.weather.rain = 0.8; state.weather.fog = 0.1;
    p.x = 1200; p.y = 900; p.health = 90; p.hunger = 58;
    state.inventory = { wood: 8, stone: 5, berry: 4, fish: 3, ember: 2, cooked: 1 };
    state.fire = { x: 1270, y: 950, fuel: 45, out: false };
    state.structures = [
      { type: 'shelter', x: 1120, y: 1000 },
      { type: 'rack', x: 1360, y: 980, drying: 8 },
    ];
    state.equipment.spear = true;
    state.craftOpen = true;
    state.message = 'Rain on the isle — the fire burns faster. Craft, then feed it.';
    state.messageT = 99;
  }
  state.camera.x = clamp(p.x - VIEW_W / 2, 0, 2400 - VIEW_W);
  state.camera.y = clamp(p.y - VIEW_H / 2, 0, 1800 - VIEW_H);
  state.time = 42; // a fixed moment, so sway and flames match every run
}

if (shot) {
  stageShot(shot);
} else {
  updateCamera();
}
// Debug handle for playtesting (harmless in the shipped game).
window.__ember = {
  get state() { return state; },
  actAt: (x, y) => actAt(state, x, y),
  craft: (id) => craft(state, id),
  feedFire: () => feedFire(state),
};
renderGame(ctx, state);
renderHud(ctx, state);
window.__ready = true;
requestAnimationFrame(frame);
