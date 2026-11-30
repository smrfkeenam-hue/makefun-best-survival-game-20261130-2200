// Ember Tide — the island itself: terrain grid, day/night cycle and weather.
// The world is a 2400x1800 tile map (48px tiles). Height decides water, sand and grass;
// a second noise field decides where the forest grows. Everything is seeded.

import { mulberry32, valueNoise, clamp, lerp, hash2 } from './rng.js';

export const TILE = 48;
export const WORLD_W = 2400;
export const WORLD_H = 1800;
export const COLS = WORLD_W / TILE; // 50
export const ROWS = WORLD_H / TILE; // 37 (last row partial)

// One full day is 150 seconds: morning, bright day, dusk, night, dawn.
export const CYCLE_SECONDS = 150;

export function createWorld(seed) {
  const rng = mulberry32(seed);
  const grid = new Uint8Array(COLS * ROWS); // 0 deep, 1 shallow, 2 sand, 3 grass, 4 forest
  const decor = new Uint8Array(COLS * ROWS); // 0 none, 1 tuft, 2 flower, 3 pebble, 4 shell, 5 mushroom
  const cx = WORLD_W / 2, cy = WORLD_H / 2;
  for (let ty = 0; ty < ROWS; ty++) {
    for (let tx = 0; tx < COLS; tx++) {
      const x = tx * TILE + TILE / 2, y = ty * TILE + TILE / 2;
      const dx = (x - cx) / (WORLD_W / 2), dy = (y - cy) / (WORLD_H / 2);
      const r = Math.sqrt(dx * dx + dy * dy);
      const coast = valueNoise(x * 0.0016, y * 0.0016, seed) * 0.22;
      const h = 1 - r + coast; // 1 centre, ~0 edge
      let t;
      if (h < 0.06) t = 0;
      else if (h < 0.16) t = 1;
      else if (h < 0.26) t = 2;
      else t = valueNoise(x * 0.004 + 40, y * 0.004 + 40, seed + 7) > 0.25 ? 4 : 3;
      grid[ty * COLS + tx] = t;
      const d = hash2(tx, ty, seed + 99);
      if (t === 3) decor[ty * COLS + tx] = d < 0.12 ? 1 : d < 0.17 ? 2 : d < 0.2 ? 5 : 0;
      else if (t === 2) decor[ty * COLS + tx] = d < 0.1 ? 3 : d < 0.16 ? 4 : 0;
      else if (t === 4) decor[ty * COLS + tx] = d < 0.15 ? 5 : 0;
    }
  }
  // A still pond near the north-east meadow, good for fishing at dawn.
  const pond = { x: WORLD_W * 0.68, y: WORLD_H * 0.3, r: 112 };
  return { seed, rng, grid, decor, pond };
}

export function terrainAt(world, x, y) {
  if (x < 0 || y < 0 || x >= WORLD_W || y >= WORLD_H) return 0;
  const tx = Math.floor(x / TILE), ty = Math.floor(y / TILE);
  if (ty >= ROWS) return 0;
  return world.grid[ty * COLS + tx];
}

export function isWalkable(world, x, y) {
  const t = terrainAt(world, x, y);
  if (t === 0) return false;
  const dx = x - world.pond.x, dy = y - world.pond.y;
  if (dx * dx + dy * dy < world.pond.r * world.pond.r) return false;
  return true;
}

export function isShallow(world, x, y) {
  const t = terrainAt(world, x, y);
  if (t === 1) return true;
  const dx = x - world.pond.x, dy = y - world.pond.y;
  return dx * dx + dy * dy < (world.pond.r + 24) * (world.pond.r + 24) && t !== 0;
}

// Where the cycle is: 0..1. Returns phase name and a light level 0 (midnight) .. 1 (noon).
export function cyclePhase(t) {
  if (t < 0.55) return { phase: 'day', light: 1, sun: lerp(0.15, 0.9, t / 0.55) };
  if (t < 0.65) return { phase: 'dusk', light: lerp(1, 0.25, (t - 0.55) / 0.1), sun: lerp(0.9, 0.05, (t - 0.55) / 0.1) };
  if (t < 0.95) return { phase: 'night', light: 0.22, sun: -1 };
  return { phase: 'dawn', light: lerp(0.25, 1, (t - 0.95) / 0.05), sun: lerp(0.05, 0.2, (t - 0.95) / 0.05) };
}

// Sky tint for the light overlay: [r, g, b, darkness 0..1].
export function skyTint(t, rain) {
  const p = cyclePhase(t);
  let tint;
  if (p.phase === 'day') tint = [126, 200, 227, 0];
  else if (p.phase === 'dusk') tint = [226, 110, 52, 0.38];
  else if (p.phase === 'night') tint = [10, 16, 52, 0.68];
  else tint = [240, 170, 120, 0.12];
  if (rain > 0) {
    tint = [lerp(tint[0], 96, rain * 0.6), lerp(tint[1], 104, rain * 0.6), lerp(tint[2], 118, rain * 0.6), clamp(tint[3] + rain * 0.22, 0, 0.85)];
  }
  return tint;
}

// Weather drifts on its own clock: rain comes in fronts, fog rolls in at dawn.
export function updateWeather(state, dt) {
  const w = state.weather;
  w.clock += dt;
  const n = valueNoise(w.clock * 0.008, 3.7, state.seed + 31);
  const targetRain = n > 0.35 ? clamp((n - 0.35) * 2.2, 0, 1) : 0;
  w.rain = lerp(w.rain, targetRain, dt * 0.25);
  const ph = cyclePhase(state.cycleT).phase;
  const targetFog = ph === 'dawn' ? 0.5 : ph === 'dusk' ? 0.2 : 0;
  w.fog = lerp(w.fog, targetFog, dt * 0.2);
  if (w.rain > 0.4 && state.rng() < dt * 0.5) state.particles.push(makeRainSplash(state));
  return w;
}

function makeRainSplash(state) {
  return {
    kind: 'splash',
    x: state.camera.x + state.rng() * 1280,
    y: state.camera.y + state.rng() * 800,
    life: 0.4, max: 0.4,
  };
}
