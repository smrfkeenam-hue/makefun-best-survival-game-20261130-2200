// Ember Tide — everything you see: the island, its creatures, the fire and the dark.
// Canvas 2D, all art drawn in code. Light is a second canvas: night is painted over the
// world, then holes are cut where the fire, torch and lantern burn.

import { TILE, COLS, ROWS, WORLD_W, WORLD_H, cyclePhase, skyTint } from './world.js';
import { clamp, lerp, hash2 } from './rng.js';
import { lightRadius } from './creatures.js';

const TERRAIN_COLOR = ['#1d5f7a', '#57b8a6', '#e0c98f', '#6fae4e', '#4d8a3d'];
const TERRAIN_DARK = ['#1b5871', '#51ab9b', '#d8c184', '#68a549', '#488435'];

let lightCanvas = null, lightCtx = null;

export function renderGame(ctx, state) {
  const W = 1280, H = 800;
  const cam = state.camera;
  ctx.clearRect(0, 0, W, H);
  drawTerrain(ctx, state, cam);
  drawStructures(ctx, state, cam);
  drawResources(ctx, state, cam);
  drawPickups(ctx, state, cam);
  drawFishes(ctx, state, cam);
  drawPlayer(ctx, state, cam);
  drawParticles(ctx, state, cam);
  drawLighting(ctx, state, W, H);
  drawWisps(ctx, state, cam);
  drawFireflies(ctx, state, cam);
  drawGulls(ctx, state, cam);
  drawRain(ctx, state, W, H);
  drawFog(ctx, state, W, H);
}

function inView(cam, x, y, m = 120) {
  return x > cam.x - m && x < cam.x + 1280 + m && y > cam.y - m && y < cam.y + 800 + m;
}

function drawTerrain(ctx, state, cam) {
  const world = state.world;
  const t0 = Math.max(0, Math.floor(cam.x / TILE)), t1 = Math.min(COLS - 1, Math.ceil((cam.x + 1280) / TILE));
  const r0 = Math.max(0, Math.floor(cam.y / TILE)), r1 = Math.min(ROWS - 1, Math.ceil((cam.y + 800) / TILE));
  for (let ty = r0; ty <= r1; ty++) {
    for (let tx = t0; tx <= t1; tx++) {
      const t = world.grid[ty * COLS + tx];
      const x = tx * TILE - cam.x, y = ty * TILE - cam.y;
      const v = hash2(tx, ty, world.seed);
      ctx.fillStyle = v < 0.5 ? TERRAIN_COLOR[t] : TERRAIN_DARK[t];
      ctx.fillRect(x, y, TILE, TILE);
      // Animated wave lines on the water.
      if (t <= 1) {
        ctx.strokeStyle = 'rgba(255,255,255,0.18)';
        ctx.lineWidth = 2;
        const wob = Math.sin(state.time * 1.4 + tx * 1.7 + ty * 0.9) * 4;
        ctx.beginPath();
        ctx.moveTo(x + 8, y + 16 + wob);
        ctx.quadraticCurveTo(x + 24, y + 12 + wob, x + 40, y + 16 + wob);
        ctx.stroke();
      }
      const d = world.decor[ty * COLS + tx];
      if (d === 1) drawTuft(ctx, x, y, tx, ty);
      else if (d === 2) drawFlower(ctx, x, y, tx, ty);
      else if (d === 3) drawPebble(ctx, x, y);
      else if (d === 4) drawShell(ctx, x, y);
      else if (d === 5) drawMushroom(ctx, x, y);
    }
  }
  // The still pond.
  const p = world.pond;
  if (inView(cam, p.x, p.y, p.r)) {
    ctx.fillStyle = '#3f8fa8';
    ctx.beginPath(); ctx.arc(p.x - cam.x, p.y - cam.y, p.r, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.25)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(p.x - cam.x, p.y - cam.y, p.r - 8, 0, Math.PI * 2); ctx.stroke();
  }
  // Soft beach edge where sand meets grass.
  ctx.strokeStyle = 'rgba(0,0,0,0.08)'; ctx.lineWidth = 2;
}

function drawTuft(ctx, x, y, tx, ty) {
  ctx.strokeStyle = '#4a7d33'; ctx.lineWidth = 2;
  const ox = 10 + hash2(tx, ty, 5) * 24, oy = 12 + hash2(tx, ty, 6) * 20;
  for (let i = -1; i <= 1; i++) {
    ctx.beginPath(); ctx.moveTo(x + ox + i * 5, y + oy + 10); ctx.lineTo(x + ox + i * 6, y + oy); ctx.stroke();
  }
}
function drawFlower(ctx, x, y, tx, ty) {
  const ox = 12 + hash2(tx, ty, 7) * 22, oy = 14 + hash2(tx, ty, 8) * 18;
  ctx.fillStyle = hash2(tx, ty, 9) > 0.5 ? '#ff8fb0' : '#ffd94d';
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2;
    ctx.beginPath(); ctx.arc(x + ox + Math.cos(a) * 4, y + oy + Math.sin(a) * 4, 2.5, 0, Math.PI * 2); ctx.fill();
  }
  ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(x + ox, y + oy, 2, 0, Math.PI * 2); ctx.fill();
}
function drawPebble(ctx, x, y) { ctx.fillStyle = '#b9ac93'; ctx.beginPath(); ctx.ellipse(x + 24, y + 26, 7, 5, 0.4, 0, Math.PI * 2); ctx.fill(); }
function drawShell(ctx, x, y) {
  ctx.fillStyle = '#ffd9e8'; ctx.beginPath(); ctx.arc(x + 26, y + 24, 5, Math.PI, 0); ctx.fill();
  ctx.strokeStyle = '#e8a9c4'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(x + 26, y + 24); ctx.lineTo(x + 26, y + 18); ctx.stroke();
}
function drawMushroom(ctx, x, y) {
  ctx.fillStyle = '#f2ead8'; ctx.fillRect(x + 22, y + 24, 4, 8);
  ctx.fillStyle = '#d94f3d'; ctx.beginPath(); ctx.arc(x + 24, y + 24, 7, Math.PI, 0); ctx.fill();
  ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(x + 21, y + 20, 1.5, 0, Math.PI * 2); ctx.arc(x + 27, y + 22, 1.5, 0, Math.PI * 2); ctx.fill();
}

function drawResources(ctx, state, cam) {
  for (const r of state.resources) {
    if (r.hp <= 0 || !inView(cam, r.x, r.y)) continue;
    const x = r.x - cam.x, y = r.y - cam.y;
    const shake = r.hitT > 0 ? Math.sin(state.time * 60) * 3 : 0;
    if (r.kind === 'tree') drawPine(ctx, x + shake, y, r, state.time);
    else if (r.kind === 'rock') drawRock(ctx, x + shake, y);
    else if (r.kind === 'bush') drawBush(ctx, x + shake, y);
    else drawDriftwood(ctx, x + shake, y);
  }
}

function drawPine(ctx, x, y, r, t) {
  const sway = Math.sin(t * 0.8 + r.sway) * 2;
  ctx.fillStyle = '#6b4423'; ctx.fillRect(x - 3, y - 6, 6, 16);
  ctx.fillStyle = '#2f6b2a';
  for (let i = 0; i < 3; i++) {
    const w = 34 - i * 8, yy = y - 8 - i * 14;
    ctx.beginPath(); ctx.moveTo(x + sway * (i + 1) * 0.3 - w / 2, yy); ctx.lineTo(x + sway * (i + 1) * 0.3, yy - 20); ctx.lineTo(x + sway * (i + 1) * 0.3 + w / 2, yy); ctx.closePath(); ctx.fill();
  }
}
function drawRock(ctx, x, y) {
  ctx.fillStyle = '#9aa5b1';
  ctx.beginPath(); ctx.moveTo(x - 16, y + 8); ctx.lineTo(x - 10, y - 12); ctx.lineTo(x + 8, y - 14); ctx.lineTo(x + 16, y + 8); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#c3ccd4';
  ctx.beginPath(); ctx.moveTo(x - 10, y - 12); ctx.lineTo(x + 8, y - 14); ctx.lineTo(x + 2, y - 2); ctx.lineTo(x - 8, y - 2); ctx.closePath(); ctx.fill();
}
function drawBush(ctx, x, y) {
  ctx.fillStyle = '#3f7d33';
  ctx.beginPath(); ctx.arc(x - 10, y, 12, 0, Math.PI * 2); ctx.arc(x + 10, y - 2, 12, 0, Math.PI * 2); ctx.arc(x, y - 8, 13, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#e2455a';
  for (const [bx, by] of [[-12, -4], [4, -10], [12, 2], [-2, 4]]) { ctx.beginPath(); ctx.arc(x + bx, y + by, 3, 0, Math.PI * 2); ctx.fill(); }
}
function drawDriftwood(ctx, x, y) {
  ctx.strokeStyle = '#8a5a2b'; ctx.lineWidth = 6; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(x - 18, y + 4); ctx.quadraticCurveTo(x, y - 8, x + 18, y + 2); ctx.stroke();
  ctx.strokeStyle = '#a9743a'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(x - 6, y - 2); ctx.lineTo(x - 2, y - 12); ctx.stroke();
}

function drawStructures(ctx, state, cam) {
  const f = state.fire;
  if (f && inView(cam, f.x, f.y, 80)) drawCampfire(ctx, f.x - cam.x, f.y - cam.y, f, state.time);
  for (const s of state.structures) {
    if (!inView(cam, s.x, s.y)) continue;
    const x = s.x - cam.x, y = s.y - cam.y;
    if (s.type === 'shelter') drawShelter(ctx, x, y);
    else if (s.type === 'rack') drawRack(ctx, x, y, s);
  }
}

function drawCampfire(ctx, x, y, f, t) {
  ctx.fillStyle = '#8d99a8';
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2;
    ctx.beginPath(); ctx.arc(x + Math.cos(a) * 16, y + Math.sin(a) * 8, 4, 0, Math.PI * 2); ctx.fill();
  }
  ctx.strokeStyle = '#6b4423'; ctx.lineWidth = 4;
  ctx.beginPath(); ctx.moveTo(x - 10, y - 2); ctx.lineTo(x + 10, y - 6); ctx.moveTo(x + 10, y - 2); ctx.lineTo(x - 10, y - 6); ctx.stroke();
  if (f.fuel > 0) {
    const fl = 1 + Math.sin(t * 11) * 0.12 + Math.sin(t * 23) * 0.08;
    ctx.fillStyle = '#ff7a1a';
    ctx.beginPath(); ctx.moveTo(x, y - 34 * fl); ctx.quadraticCurveTo(x + 10, y - 12, x + 5, y - 2); ctx.quadraticCurveTo(x - 5, y - 2, x - 10, y - 12); ctx.quadraticCurveTo(x - 4, y - 18, x, y - 34 * fl); ctx.fill();
    ctx.fillStyle = '#ffd94d';
    ctx.beginPath(); ctx.moveTo(x, y - 20 * fl); ctx.quadraticCurveTo(x + 6, y - 8, x, y - 2); ctx.quadraticCurveTo(x - 6, y - 8, x, y - 20 * fl); ctx.fill();
  } else {
    ctx.strokeStyle = '#555'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(x - 6, y - 14); ctx.quadraticCurveTo(x - 2, y - 22, x + 2, y - 30); ctx.stroke();
  }
}

function drawShelter(ctx, x, y) {
  ctx.fillStyle = '#7a5a30';
  ctx.beginPath(); ctx.moveTo(x - 34, y + 14); ctx.lineTo(x, y - 30); ctx.lineTo(x + 34, y + 14); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#5d8a3c';
  ctx.beginPath(); ctx.moveTo(x - 30, y + 12); ctx.lineTo(x, y - 24); ctx.lineTo(x + 30, y + 12); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#3a2a18'; ctx.beginPath(); ctx.ellipse(x, y + 8, 14, 6, 0, 0, Math.PI * 2); ctx.fill();
}

function drawRack(ctx, x, y, s) {
  ctx.strokeStyle = '#6b4423'; ctx.lineWidth = 4;
  ctx.beginPath(); ctx.moveTo(x - 18, y + 12); ctx.lineTo(x - 18, y - 18); ctx.moveTo(x + 18, y + 12); ctx.lineTo(x + 18, y - 18); ctx.moveTo(x - 20, y - 14); ctx.lineTo(x + 20, y - 14); ctx.stroke();
  if (s.drying > 0) {
    ctx.fillStyle = '#c7d3de';
    ctx.beginPath(); ctx.ellipse(x, y - 6, 8, 4, 0.3, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#5aa7c7'; ctx.beginPath(); ctx.arc(x + 5, y - 6, 1.5, 0, Math.PI * 2); ctx.fill();
  }
}

function drawPickups(ctx, state, cam) {
  for (const pk of state.pickups) {
    if (!inView(cam, pk.x, pk.y)) continue;
    const x = pk.x - cam.x, y = pk.y - cam.y + Math.sin(state.time * 3 + pk.x) * 3;
    ctx.fillStyle = '#ff9a2e';
    ctx.beginPath(); ctx.arc(x, y, 6, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#ffd94d'; ctx.beginPath(); ctx.arc(x - 2, y - 2, 2.5, 0, Math.PI * 2); ctx.fill();
  }
}

function drawFishes(ctx, state, cam) {
  for (const f of state.fishes) {
    if (!inView(cam, f.x, f.y)) continue;
    const x = f.x - cam.x, y = f.y - cam.y;
    ctx.save(); ctx.translate(x, y); ctx.rotate(f.dir);
    ctx.fillStyle = '#c7d3de';
    ctx.beginPath(); ctx.ellipse(0, 0, 9, 4, 0, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.moveTo(-8, 0); ctx.lineTo(-14, -4); ctx.lineTo(-14, 4); ctx.closePath(); ctx.fill();
    ctx.restore();
  }
}

function drawPlayer(ctx, state, cam) {
  const p = state.player;
  const x = p.x - cam.x, y = p.y - cam.y;
  const bob = p.moving ? Math.sin(state.time * 12) * 2 : 0;
  const hurt = p.hurtT > 0;
  ctx.save();
  if (hurt) ctx.globalAlpha = 0.6 + Math.sin(state.time * 40) * 0.3;
  // Shadow.
  ctx.fillStyle = 'rgba(0,0,0,0.25)';
  ctx.beginPath(); ctx.ellipse(x, y + 14, 14, 5, 0, 0, Math.PI * 2); ctx.fill();
  // Cloak.
  ctx.fillStyle = '#2e6f6a';
  ctx.beginPath(); ctx.moveTo(x - 11, y + 12); ctx.quadraticCurveTo(x - 13, y - 8, x, y - 12); ctx.quadraticCurveTo(x + 13, y - 8, x + 11, y + 12); ctx.closePath(); ctx.fill();
  // Hood + face.
  ctx.fillStyle = '#245a55';
  ctx.beginPath(); ctx.arc(x, y - 12, 8, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#f2c9a0';
  ctx.beginPath(); ctx.arc(x + p.facing * 2, y - 11, 5, 0, Math.PI * 2); ctx.fill();
  // Lantern in hand when owned.
  if (state.equipment.lantern) {
    ctx.fillStyle = '#ff9a2e';
    ctx.beginPath(); ctx.arc(x + p.facing * 12, y + 2 + bob, 3.5, 0, Math.PI * 2); ctx.fill();
  }
  // Swing arc: club or spear.
  if (p.swingT > 0) {
    const a0 = p.swing - 0.9, a1 = p.swing + 0.9;
    const reach = state.equipment.spear ? 46 : 34;
    ctx.strokeStyle = state.equipment.spear ? '#d8c9a8' : '#8a5a2b';
    ctx.lineWidth = state.equipment.spear ? 3 : 6; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(x + Math.cos(a0) * 12, y + Math.sin(a0) * 12);
    ctx.lineTo(x + Math.cos(a1) * reach, y + Math.sin(a1) * reach); ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,0.5)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(x, y, reach - 6, a0, a1); ctx.stroke();
  }
  ctx.restore();
}

function drawParticles(ctx, state, cam) {
  for (const pt of state.particles) {
    if (pt.kind === 'splash') continue;
    if (!inView(cam, pt.x, pt.y)) continue;
    ctx.globalAlpha = clamp(pt.life / pt.max, 0, 1);
    ctx.fillStyle = pt.color;
    ctx.beginPath(); ctx.arc(pt.x - cam.x, pt.y - cam.y, pt.size, 0, Math.PI * 2); ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function drawLighting(ctx, state, W, H) {
  if (!lightCanvas) { lightCanvas = document.createElement('canvas'); lightCanvas.width = W; lightCanvas.height = H; lightCtx = lightCanvas.getContext('2d'); }
  const tint = skyTint(state.cycleT, state.weather.rain);
  const lctx = lightCtx;
  lctx.clearRect(0, 0, W, H);
  lctx.globalCompositeOperation = 'source-over';
  lctx.fillStyle = `rgba(${tint[0] | 0},${tint[1] | 0},${tint[2] | 0},${tint[3]})`;
  lctx.fillRect(0, 0, W, H);
  // Cut light holes where things burn.
  lctx.globalCompositeOperation = 'destination-out';
  const cam = state.camera;
  const hole = (wx, wy, r, strength = 1) => {
    const x = wx - cam.x, y = wy - cam.y;
    const g = lctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, `rgba(0,0,0,${strength})`);
    g.addColorStop(0.7, `rgba(0,0,0,${strength * 0.7})`);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    lctx.fillStyle = g;
    lctx.beginPath(); lctx.arc(x, y, r, 0, Math.PI * 2); lctx.fill();
  };
  const p = state.player;
  hole(p.x, p.y, state.equipment.lantern ? 210 : state.equipment.torch ? 130 : 90, 0.85);
  if (state.fire && state.fire.fuel > 0) hole(state.fire.x, state.fire.y, 170 + state.fire.fuel * 0.7, 1);
  ctx.drawImage(lightCanvas, 0, 0);
  // Warm fire glow on top of the dark.
  if (state.fire && state.fire.fuel > 0) {
    const x = state.fire.x - cam.x, y = state.fire.y - cam.y;
    const r = 150 + state.fire.fuel * 0.6 + Math.sin(state.time * 9) * 8;
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, 'rgba(255,150,40,0.22)');
    g.addColorStop(1, 'rgba(255,150,40,0)');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
  }
}

function drawWisps(ctx, state, cam) {
  for (const w of state.wisps) {
    if (!inView(cam, w.x, w.y)) continue;
    const x = w.x - cam.x, y = w.y - cam.y;
    const bob = Math.sin(state.time * 3 + w.drift) * 4;
    ctx.save();
    ctx.globalAlpha = 0.85;
    const g = ctx.createRadialGradient(x, y + bob, 0, x, y + bob, 26);
    g.addColorStop(0, 'rgba(183,140,255,0.5)');
    g.addColorStop(1, 'rgba(183,140,255,0)');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(x, y + bob, 26, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#8f7bd8';
    ctx.beginPath(); ctx.arc(x, y + bob - 4, 13, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.moveTo(x - 9, y + bob + 2); ctx.quadraticCurveTo(x - 5, y + bob + 16, x, y + bob + 8); ctx.quadraticCurveTo(x + 5, y + bob + 16, x + 9, y + bob + 2); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.beginPath(); ctx.arc(x - 4, y + bob - 6, 2, 0, Math.PI * 2); ctx.arc(x + 4, y + bob - 6, 2, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#2a1a4a';
    ctx.beginPath(); ctx.arc(x - 4, y + bob - 6, 1, 0, Math.PI * 2); ctx.arc(x + 4, y + bob - 6, 1, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }
}

function drawFireflies(ctx, state, cam) {
  const ph = cyclePhase(state.cycleT).phase;
  if (ph !== 'night' && ph !== 'dusk') return;
  for (const f of state.fireflies) {
    if (!inView(cam, f.x, f.y)) continue;
    const a = 0.3 + 0.7 * Math.abs(Math.sin(f.ph));
    ctx.fillStyle = `rgba(220,255,140,${a})`;
    ctx.beginPath(); ctx.arc(f.x - cam.x, f.y - cam.y, 2, 0, Math.PI * 2); ctx.fill();
  }
}

function drawGulls(ctx, state, cam) {
  const ph = cyclePhase(state.cycleT).phase;
  if (ph === 'night') return;
  ctx.strokeStyle = 'rgba(255,255,255,0.9)'; ctx.lineWidth = 2;
  for (const g of state.gulls) {
    if (!inView(cam, g.x, g.y)) continue;
    const x = g.x - cam.x, y = g.y - cam.y + Math.sin(g.flap) * 4;
    ctx.beginPath(); ctx.moveTo(x - 8, y); ctx.quadraticCurveTo(x - 3, y - 5, x, y); ctx.quadraticCurveTo(x + 3, y - 5, x + 8, y); ctx.stroke();
  }
}

function drawRain(ctx, state, W, H) {
  if (state.weather.rain < 0.05) return;
  ctx.strokeStyle = `rgba(180,200,220,${0.35 * state.weather.rain})`;
  ctx.lineWidth = 1;
  const n = Math.floor(60 * state.weather.rain);
  for (let i = 0; i < n; i++) {
    const x = ((i * 173 + state.time * 420) % (W + 40)) - 20;
    const y = (i * 97 + state.time * 640) % H;
    ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x - 6, y + 16); ctx.stroke();
  }
}

function drawFog(ctx, state, W, H) {
  if (state.weather.fog < 0.05) return;
  ctx.fillStyle = `rgba(220,225,235,${state.weather.fog * 0.25})`;
  for (let i = 0; i < 3; i++) {
    const y = (i * 260 + state.time * 6) % (H + 120) - 60;
    ctx.fillRect(0, y, W, 70);
  }
}
