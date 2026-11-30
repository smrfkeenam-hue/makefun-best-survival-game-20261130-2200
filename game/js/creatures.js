// Ember Tide — the things that live here: gloom wisps that hunt at night, silverfin
// that school in the shallows, gulls by day and fireflies after dark.

import { clamp, dist, chance } from './rng.js';
import { isWalkable, isShallow, terrainAt } from './world.js';
import { say } from './crafting.js';

export function scatterResources(state) {
  const rng = state.rng, world = state.world;
  const placed = [];
  const tryPlace = (kind, n, ok) => {
    let tries = 0;
    while (placed.filter((r) => r.kind === kind).length < n && tries++ < 400) {
      const x = 120 + rng() * 2160, y = 120 + rng() * 1560;
      if (!ok(x, y)) continue;
      if (placed.some((r) => dist(r.x, r.y, x, y) < 90)) continue;
      placed.push({ kind, x, y, hp: kind === 'rock' ? 3 : kind === 'tree' ? 3 : 2, maxHp: 3, regrow: 0, sway: rng() * 6.28 });
    }
  };
  tryPlace('tree', 26, (x, y) => terrainAt(world, x, y) === 4);
  tryPlace('tree', 8, (x, y) => terrainAt(world, x, y) === 3);
  tryPlace('rock', 14, (x, y) => terrainAt(world, x, y) >= 2);
  tryPlace('bush', 12, (x, y) => terrainAt(world, x, y) === 3);
  tryPlace('driftwood', 10, (x, y) => terrainAt(world, x, y) === 2);
  state.resources = placed;
  // Fish school in the shallows and the pond.
  state.fishes = [];
  for (let i = 0; i < 10; i++) {
    const f = randomShallowPoint(state);
    if (f) state.fishes.push({ x: f.x, y: f.y, dir: rng() * 6.28, t: rng() * 10 });
  }
  state.gulls = [];
  for (let i = 0; i < 5; i++) {
    state.gulls.push({ x: rng() * 2400, y: 200 + rng() * 800, vx: 40 + rng() * 40, flap: rng() * 6.28 });
  }
  state.fireflies = [];
  for (let i = 0; i < 26; i++) {
    state.fireflies.push({ x: 200 + rng() * 2000, y: 200 + rng() * 1400, ph: rng() * 6.28 });
  }
}

function randomShallowPoint(state) {
  for (let i = 0; i < 60; i++) {
    const x = 100 + state.rng() * 2200, y = 100 + state.rng() * 1600;
    if (isShallow(state.world, x, y)) return { x, y };
  }
  return null;
}

// At dusk the mist thickens and the wisps come. More of them every night.
export function spawnWisps(state) {
  const count = 3 + state.night;
  for (let i = 0; i < count; i++) {
    const a = state.rng() * Math.PI * 2;
    const x = clamp(state.player.x + Math.cos(a) * (700 + state.rng() * 300), 60, 2340);
    const y = clamp(state.player.y + Math.sin(a) * (700 + state.rng() * 300), 60, 1740);
    state.wisps.push({ x, y, hp: 2, hitT: 0, drift: state.rng() * 6.28, biteT: 0 });
  }
  say(state, `Night ${state.night} — ${count} wisps rise from the mist. Keep the fire alive.`);
}

export function updateWisps(state, dt) {
  const p = state.player;
  const fire = state.fire && state.fire.fuel > 0 ? state.fire : null;
  const lightR = lightRadius(state);
  for (const w of state.wisps) {
    if (w.hitT > 0) w.hitT -= dt;
    if (w.biteT > 0) w.biteT -= dt;
    w.drift += dt * 0.7;
    const dP = dist(w.x, w.y, p.x, p.y);
    const dF = fire ? dist(w.x, w.y, fire.x, fire.y) : 9999;
    // Wisps fear the light: they circle its edge, never crossing it while it burns.
    let tx, ty;
    if (fire && dF < lightR + 30) {
      const a = Math.atan2(w.y - fire.y, w.x - fire.x) + 0.5 * dt;
      tx = fire.x + Math.cos(a) * (lightR + 20);
      ty = fire.y + Math.sin(a) * (lightR + 20);
    } else {
      tx = p.x; ty = p.y;
    }
    const d = dist(w.x, w.y, tx, ty) || 1;
    const speed = 62 + state.night * 6;
    w.x += ((tx - w.x) / d) * speed * dt + Math.cos(w.drift) * 14 * dt;
    w.y += ((ty - w.y) / d) * speed * dt + Math.sin(w.drift) * 14 * dt;
    if (dP < 34 && w.biteT <= 0) {
      w.biteT = 1.1;
      p.health = Math.max(0, p.health - 8);
      p.hurtT = 0.4;
      say(state, 'A wisp bit you! (-8 health)');
    }
  }
  // Regrow bushes, respawn fish.
  for (const r of state.resources) {
    if (r.kind === 'bush' && r.hp <= 0) {
      r.regrow -= dt;
      if (r.regrow <= 0) { r.hp = 2; }
    }
    if (r.hitT > 0) r.hitT -= dt;
  }
  if (state.fishes.length < 10 && chance(state.rng, dt * 0.2)) {
    const f = randomShallowPoint(state);
    if (f) state.fishes.push({ x: f.x, y: f.y, dir: state.rng() * 6.28, t: 0 });
  }
}

export function updateAmbient(state, dt) {
  // Fish wander the shallows.
  for (const f of state.fishes) {
    f.t += dt;
    f.dir += (state.rng() - 0.5) * dt * 1.2;
    f.x += Math.cos(f.dir) * 22 * dt;
    f.y += Math.sin(f.dir) * 22 * dt;
    if (!isShallow(state.world, f.x, f.y)) { f.dir += Math.PI; f.x += Math.cos(f.dir) * 30 * dt; f.y += Math.sin(f.dir) * 30 * dt; }
  }
  // Gulls cross the sky by day.
  for (const g of state.gulls) {
    g.x += g.vx * dt; g.flap += dt * 6;
    if (g.x > 2500) { g.x = -100; g.y = 150 + state.rng() * 700; }
  }
  for (const f of state.fireflies) f.ph += dt * 1.5;
  // Particles fade and drift.
  for (let i = state.particles.length - 1; i >= 0; i--) {
    const pt = state.particles[i];
    pt.life -= dt;
    if (pt.kind === 'bit') { pt.x += pt.vx * dt; pt.y += pt.vy * dt; pt.vy += 120 * dt; }
    if (pt.life <= 0) state.particles.splice(i, 1);
  }
  if (state.messageT > 0) state.messageT -= dt;
}

// How far the light reaches right now: fire, torch and lantern stack.
export function lightRadius(state) {
  let r = 0;
  if (state.fire && state.fire.fuel > 0) r = Math.max(r, 170 + state.fire.fuel * 0.7);
  if (state.equipment.torch) r = Math.max(r, 120);
  if (state.equipment.lantern) r = Math.max(r, 210);
  return r;
}
