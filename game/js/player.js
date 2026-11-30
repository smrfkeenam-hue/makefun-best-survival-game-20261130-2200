// Ember Tide — the player: Wren, the warden. Movement, gathering swings and spear work.
// Clicking does the honest thing for whatever is nearest: chop, mine, pick, catch or strike.

import { clamp, dist } from './rng.js';
import { isWalkable } from './world.js';
import { say } from './crafting.js';

export function createPlayer(x, y) {
  return {
    x, y, vx: 0, vy: 0, facing: 1, moving: false,
    health: 100, hunger: 100, speed: 175,
    swing: 0, swingT: 0, swingKind: 'gather', hurtT: 0, eatT: 0,
  };
}

export function updatePlayer(state, dt) {
  const p = state.player;
  const k = state.keys;
  let mx = 0, my = 0;
  if (k['arrowleft'] || k['a']) mx -= 1;
  if (k['arrowright'] || k['d']) mx += 1;
  if (k['arrowup'] || k['w']) my -= 1;
  if (k['arrowdown'] || k['s']) my += 1;
  const len = Math.hypot(mx, my) || 1;
  mx /= len; my /= len;
  p.moving = mx !== 0 || my !== 0;
  const speed = p.speed * (state.weather.rain > 0.5 ? 0.92 : 1);
  p.vx = mx * speed; p.vy = my * speed;
  if (mx !== 0) p.facing = mx > 0 ? 1 : -1;
  const nx = p.x + p.vx * dt, ny = p.y + p.vy * dt;
  if (isWalkable(state.world, nx, p.y)) p.x = nx;
  if (isWalkable(state.world, p.x, ny)) p.y = ny;
  p.x = clamp(p.x, 30, 2370); p.y = clamp(p.y, 30, 1770);

  if (p.swingT > 0) p.swingT -= dt;
  if (p.hurtT > 0) p.hurtT -= dt;
  if (p.eatT > 0) p.eatT -= dt;

  // Hunger always falls; an empty belly eats your health instead.
  p.hunger = Math.max(0, p.hunger - 0.32 * dt);
  if (p.hunger <= 0) {
    p.health = Math.max(0, p.health - 2 * dt);
  } else if (p.hunger > 70) {
    p.health = Math.min(100, p.health + 0.6 * dt);
  }
  // A lean-to mends you through the night.
  const shelter = state.structures.find((s) => s.type === 'shelter');
  if (shelter && dist(p.x, p.y, shelter.x, shelter.y) < 130 && p.hunger > 30) {
    p.health = Math.min(100, p.health + 1.5 * dt);
  }
  if (p.health <= 0 && !state.over) {
    state.over = true;
    state.overReason = 'The gloom took Wren on night ' + state.night + '.';
  }

  // Walk over a pickup to take it.
  for (let i = state.pickups.length - 1; i >= 0; i--) {
    const pk = state.pickups[i];
    if (dist(p.x, p.y, pk.x, pk.y) < 34) {
      state.inventory[pk.kind] = (state.inventory[pk.kind] || 0) + pk.amount;
      say(state, `Picked up ${pk.amount} ${pk.kind === 'ember' ? 'gloom ember' : pk.kind}.`);
      state.pickups.splice(i, 1);
    }
  }
}

// The click action: find the nearest thing worth doing within reach and do it.
export function actAt(state, wx, wy) {
  const p = state.player;
  if (p.swingT > 0.15) return; // one swing at a time
  const reach = state.equipment.spear ? 115 : 95;
  // 1. A wisp in reach is a fight, not a harvest.
  let best = null, bestD = reach;
  for (const w of state.wisps) {
    const d = dist(p.x, p.y, w.x, w.y);
    if (d < bestD) { best = w; bestD = d; }
  }
  if (best) {
    p.swing = Math.atan2(best.y - p.y, best.x - p.x);
    p.swingT = 0.32; p.swingKind = 'fight';
    const dmg = state.equipment.spear ? 2 : 1;
    best.hp -= dmg;
    best.hitT = 0.25;
    best.x += Math.cos(p.swing) * 26; best.y += Math.sin(p.swing) * 26;
    if (best.hp <= 0) {
      state.wisps.splice(state.wisps.indexOf(best), 1);
      state.stats.wispsSlain++;
      state.pickups.push({ kind: 'ember', amount: 1, x: best.x, y: best.y });
      burst(state, best.x, best.y, '#b78cff', 10);
      say(state, 'Wisp scattered — it left a gloom ember.');
    }
    return;
  }
  // 2. A resource in reach is a harvest.
  let res = null, resD = reach;
  for (const r of state.resources) {
    if (r.hp <= 0) continue;
    const d = dist(p.x, p.y, r.x, r.y);
    if (d < resD) { res = r; resD = d; }
  }
  if (res) {
    p.swing = Math.atan2(res.y - p.y, res.x - p.x);
    p.swingT = 0.3; p.swingKind = 'gather';
    res.hp -= 1; res.hitT = 0.2;
    burst(state, res.x, res.y - 20, res.kind === 'tree' ? '#7ec850' : res.kind === 'rock' ? '#c8cdd4' : '#ff6b81', 6);
    if (res.hp <= 0) harvest(state, res);
    return;
  }
  // 3. A fish in the shallows is dinner, if you can reach it.
  let fish = null, fishD = 110;
  for (const f of state.fishes) {
    const d = dist(p.x, p.y, f.x, f.y);
    if (d < fishD) { fish = f; fishD = d; }
  }
  if (fish) {
    state.fishes.splice(state.fishes.indexOf(fish), 1);
    state.inventory.fish = (state.inventory.fish || 0) + 1;
    state.stats.gathered++;
    burst(state, fish.x, fish.y, '#5aa7c7', 8);
    say(state, 'Caught a silverfin! Cook it at the fire.');
  }
}

function harvest(state, res) {
  const inv = state.inventory;
  if (res.kind === 'tree') { inv.wood += 3; say(state, 'Chopped pine — +3 driftwood.'); }
  else if (res.kind === 'rock') { inv.stone += 2; say(state, 'Cracked stone — +2 stone.'); }
  else if (res.kind === 'bush') { inv.berry += 3; say(state, 'Picked berries — +3 berries.'); res.regrow = 60; }
  else if (res.kind === 'driftwood') { inv.wood += 2; say(state, 'Hauled driftwood — +2 wood.'); }
  state.stats.gathered++;
  burst(state, res.x, res.y - 24, '#ffe08a', 12);
}

export function burst(state, x, y, color, n) {
  for (let i = 0; i < n; i++) {
    const a = state.rng() * Math.PI * 2, s = 30 + state.rng() * 70;
    state.particles.push({
      kind: 'bit', x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - 20,
      life: 0.5 + state.rng() * 0.3, max: 0.8, color, size: 2 + state.rng() * 3,
    });
  }
}
