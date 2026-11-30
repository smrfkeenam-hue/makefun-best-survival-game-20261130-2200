// Ember Tide — the HUD, drawn on the canvas in the same art as the world: hearts and
// hunger top-left, the sun/moon dial top-centre, the hotbar at the bottom, and a craft
// panel that opens on the right. Title and end screens live here too.

import { ITEMS, ITEM_NAME, ITEM_COLOR, RECIPES, canCraft, craft } from './crafting.js';
import { cyclePhase } from './world.js';
import { clamp } from './rng.js';

const W = 1280, H = 800;

export function renderHud(ctx, state) {
  if (state.screen === 'title') { renderTitle(ctx, state); return; }
  if (state.over) { renderEnd(ctx, state, false); return; }
  if (state.won) { renderEnd(ctx, state, true); return; }
  drawHearts(ctx, state);
  drawHunger(ctx, state);
  drawDayDial(ctx, state);
  drawObjective(ctx, state);
  drawHotbar(ctx, state);
  drawCraftButton(ctx, state);
  if (state.craftOpen) drawCraftPanel(ctx, state);
  drawMessage(ctx, state);
  drawHint(ctx, state);
}

function panel(ctx, x, y, w, h) {
  ctx.fillStyle = 'rgba(20,28,26,0.72)';
  ctx.beginPath(); ctx.roundRect(x, y, w, h, 10); ctx.fill();
  ctx.strokeStyle = 'rgba(255,220,150,0.35)'; ctx.lineWidth = 1.5; ctx.stroke();
}

function drawHearts(ctx, state) {
  panel(ctx, 14, 14, 250, 54);
  const hp = state.player.health;
  for (let i = 0; i < 10; i++) {
    const x = 28 + i * 22, y = 40;
    const fill = clamp((hp - i * 10) / 10, 0, 1);
    ctx.fillStyle = '#3a2a2a';
    ctx.beginPath(); ctx.arc(x - 3, y - 2, 6, 0, Math.PI * 2); ctx.arc(x + 3, y - 2, 6, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.moveTo(x - 8, y); ctx.lineTo(x, y + 9); ctx.lineTo(x + 8, y); ctx.closePath(); ctx.fill();
    if (fill > 0) {
      ctx.fillStyle = '#e2455a';
      ctx.beginPath(); ctx.arc(x - 3, y - 2, 6 * fill, 0, Math.PI * 2); ctx.arc(x + 3, y - 2, 6 * fill, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.moveTo(x - 8 * fill, y); ctx.lineTo(x, y + 9 * fill); ctx.lineTo(x + 8 * fill, y); ctx.closePath(); ctx.fill();
    }
  }
  ctx.fillStyle = '#fff'; ctx.font = 'bold 13px sans-serif'; ctx.textAlign = 'left';
  ctx.fillText('WREN · THE WARDEN', 28, 30);
}

function drawHunger(ctx, state) {
  panel(ctx, 14, 74, 250, 40);
  ctx.fillStyle = '#ffb347';
  ctx.font = 'bold 13px sans-serif'; ctx.textAlign = 'left';
  ctx.fillText('HUNGER', 28, 90);
  ctx.fillStyle = '#3a2a2a';
  ctx.beginPath(); ctx.roundRect(96, 78, 150, 14, 7); ctx.fill();
  ctx.fillStyle = state.player.hunger < 25 ? '#e2455a' : '#ffb347';
  ctx.beginPath(); ctx.roundRect(96, 78, 150 * clamp(state.player.hunger / 100, 0, 1), 14, 7); ctx.fill();
  ctx.fillStyle = '#fff'; ctx.font = '11px sans-serif';
  ctx.fillText(Math.round(state.player.hunger) + '', 250, 90);
}

function drawDayDial(ctx, state) {
  panel(ctx, W / 2 - 130, 14, 260, 54);
  const ph = cyclePhase(state.cycleT);
  ctx.fillStyle = '#fff'; ctx.font = 'bold 16px sans-serif'; ctx.textAlign = 'center';
  ctx.fillText(`DAY ${state.day} · ${ph.phase.toUpperCase()}`, W / 2, 36);
  // Sun/moon arc across the dial.
  ctx.strokeStyle = 'rgba(255,255,255,0.4)'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(W / 2, 62, 52, Math.PI, 0); ctx.stroke();
  const a = Math.PI + state.cycleT * Math.PI;
  const sx = W / 2 + Math.cos(a) * 52, sy = 62 - Math.sin(a) * 52;
  if (ph.phase === 'night') {
    ctx.fillStyle = '#f2ead8';
    ctx.beginPath(); ctx.arc(sx, sy, 8, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(10,16,52,0.6)';
    ctx.beginPath(); ctx.arc(sx + 3, sy - 2, 7, 0, Math.PI * 2); ctx.fill();
  } else {
    ctx.fillStyle = ph.phase === 'dusk' ? '#ff8a3c' : '#ffd94d';
    ctx.beginPath(); ctx.arc(sx, sy, 9, 0, Math.PI * 2); ctx.fill();
  }
}

function drawObjective(ctx, state) {
  panel(ctx, W - 318, 14, 304, 74);
  ctx.fillStyle = 'rgba(255,255,255,0.92)'; ctx.font = 'bold 14px sans-serif'; ctx.textAlign = 'right';
  const nightsLeft = 5 - (state.day - 1) - (cyclePhase(state.cycleT).phase === 'night' ? 0 : 0);
  const text = state.night >= 5 && cyclePhase(state.cycleT).phase !== 'night'
    ? 'Survive the last dawn…'
    : `Survive 5 nights — night ${Math.min(state.night + 1, 5)} of 5`;
  ctx.fillText(text, W - 18, 34);
  if (state.wisps.length > 0) {
    ctx.fillStyle = '#c9a6ff';
    ctx.fillText(`◈ ${state.wisps.length} wisp${state.wisps.length > 1 ? 's' : ''} in the dark`, W - 18, 56);
  }
  if (state.fire) {
    ctx.fillStyle = state.fire.fuel > 20 ? '#ffb347' : '#e2455a';
    ctx.fillText(`🔥 fire fuel ${Math.round(state.fire.fuel)}`, W - 18, 78);
  }
}

export function drawHotbar(ctx, state) {
  const slot = 52, gap = 8, total = ITEMS.length * (slot + gap) - gap;
  const x0 = (W - total) / 2, y = H - 66;
  for (let i = 0; i < ITEMS.length; i++) {
    const x = x0 + i * (slot + gap);
    const selected = state.selected === i;
    ctx.fillStyle = selected ? 'rgba(255,220,150,0.9)' : 'rgba(20,28,26,0.72)';
    ctx.beginPath(); ctx.roundRect(x, y, slot, slot, 8); ctx.fill();
    ctx.strokeStyle = selected ? '#ffd94d' : 'rgba(255,255,255,0.25)'; ctx.lineWidth = selected ? 2.5 : 1.5; ctx.stroke();
    drawItemIcon(ctx, ITEMS[i], x + slot / 2, y + 24);
    ctx.fillStyle = selected ? '#1c241f' : '#fff';
    ctx.font = 'bold 15px sans-serif'; ctx.textAlign = 'center';
    ctx.fillText(String(state.inventory[ITEMS[i]] || 0), x + slot / 2, y + 46);
    ctx.fillStyle = 'rgba(255,255,255,0.6)'; ctx.font = '10px sans-serif';
    ctx.fillText(String(i + 1), x + 10, y + 12);
  }
  ctx.fillStyle = 'rgba(255,255,255,0.75)'; ctx.font = '12px sans-serif'; ctx.textAlign = 'center';
  ctx.fillText('1–6 select · Q eat · F feed fire · C craft', W / 2, H - 74);
}

export function drawItemIcon(ctx, kind, x, y) {
  if (kind === 'wood') {
    ctx.fillStyle = '#8a5a2b'; ctx.beginPath(); ctx.roundRect(x - 11, y - 4, 22, 8, 4); ctx.fill();
    ctx.fillStyle = '#c9a06a'; ctx.beginPath(); ctx.arc(x + 11, y, 4, 0, Math.PI * 2); ctx.fill();
  } else if (kind === 'stone') {
    ctx.fillStyle = '#9aa5b1';
    ctx.beginPath(); ctx.moveTo(x - 9, y + 6); ctx.lineTo(x - 6, y - 7); ctx.lineTo(x + 6, y - 7); ctx.lineTo(x + 9, y + 6); ctx.closePath(); ctx.fill();
  } else if (kind === 'berry') {
    ctx.fillStyle = '#e2455a';
    ctx.beginPath(); ctx.arc(x - 5, y + 2, 5, 0, Math.PI * 2); ctx.arc(x + 5, y - 1, 5, 0, Math.PI * 2); ctx.arc(x, y - 6, 5, 0, Math.PI * 2); ctx.fill();
  } else if (kind === 'fish') {
    ctx.fillStyle = '#5aa7c7';
    ctx.beginPath(); ctx.ellipse(x, y, 10, 5, 0, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.moveTo(x - 9, y); ctx.lineTo(x - 15, y - 5); ctx.lineTo(x - 15, y + 5); ctx.closePath(); ctx.fill();
  } else if (kind === 'ember') {
    ctx.fillStyle = '#ff9a2e';
    ctx.beginPath(); ctx.moveTo(x, y - 9); ctx.quadraticCurveTo(x + 7, y, x, y + 7); ctx.quadraticCurveTo(x - 7, y, x, y - 9); ctx.fill();
  } else if (kind === 'cooked') {
    ctx.fillStyle = '#e08a3c';
    ctx.beginPath(); ctx.ellipse(x, y, 10, 5, 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#8a5a2b'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(x + 9, y); ctx.lineTo(x + 15, y); ctx.stroke();
  }
}

function drawCraftButton(ctx, state) {
  const x = W - 118, y = H - 66;
  ctx.fillStyle = state.craftOpen ? '#ffd94d' : 'rgba(20,28,26,0.72)';
  ctx.beginPath(); ctx.roundRect(x, y, 104, 52, 8); ctx.fill();
  ctx.strokeStyle = '#ffd94d'; ctx.lineWidth = 1.5; ctx.stroke();
  ctx.fillStyle = state.craftOpen ? '#1c241f' : '#ffd94d';
  ctx.font = 'bold 14px sans-serif'; ctx.textAlign = 'center';
  ctx.fillText('CRAFT [C]', x + 52, y + 31);
}

function drawCraftPanel(ctx, state) {
  const x = W - 330, y = 96, w = 316, h = 30 + RECIPES.length * 62;
  panel(ctx, x, y, w, h);
  ctx.fillStyle = '#ffd94d'; ctx.font = 'bold 15px sans-serif'; ctx.textAlign = 'left';
  ctx.fillText('CRAFT — what the night needs', x + 14, y + 22);
  RECIPES.forEach((r, i) => {
    const ry = y + 34 + i * 62;
    const check = canCraft(state, r);
    ctx.fillStyle = check.ok ? 'rgba(255,255,255,0.08)' : 'rgba(255,80,80,0.08)';
    ctx.beginPath(); ctx.roundRect(x + 8, ry, w - 16, 56, 6); ctx.fill();
    ctx.fillStyle = '#fff'; ctx.font = 'bold 13px sans-serif';
    ctx.fillText(`[${r.key}] ${r.name}`, x + 16, ry + 17);
    const cost = Object.entries(r.cost).map(([k, v]) => `${v} ${ITEM_NAME[k].toLowerCase()}`).join(' + ');
    ctx.fillStyle = check.ok ? '#9fe08a' : '#ff9a9a'; ctx.font = '11px sans-serif';
    ctx.fillText(check.ok ? cost : check.why, x + 16, ry + 34);
    ctx.fillStyle = 'rgba(255,255,255,0.55)';
    ctx.fillText(r.blurb, x + 16, ry + 49);
  });
}

function drawMessage(ctx, state) {
  if (state.messageT <= 0 || !state.message) return;
  ctx.globalAlpha = clamp(state.messageT, 0, 1);
  ctx.fillStyle = '#fff'; ctx.font = 'bold 15px sans-serif'; ctx.textAlign = 'center';
  ctx.fillText(state.message, W / 2, H - 92);
  ctx.globalAlpha = 1;
}

function drawHint(ctx, state) {
  ctx.fillStyle = 'rgba(255,255,255,0.55)'; ctx.font = '12px sans-serif'; ctx.textAlign = 'left';
  ctx.fillText('WASD move · click gather / strike · E pick up · P pause', 16, H - 14);
}

function renderTitle(ctx, state) {
  ctx.fillStyle = '#16241f'; ctx.fillRect(0, 0, W, H);
  // Painted dusk gradient.
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, '#2a3a5e'); g.addColorStop(0.55, '#c96a3c'); g.addColorStop(1, '#1c2a24');
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = '#ffd94d';
  ctx.beginPath(); ctx.arc(W / 2, 300, 60, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#fff'; ctx.font = 'bold 64px sans-serif'; ctx.textAlign = 'center';
  ctx.fillText('EMBER TIDE', W / 2, 180);
  ctx.fillStyle = '#ffd94d'; ctx.font = 'bold 22px sans-serif';
  ctx.fillText('Survive the Gloaming Isle', W / 2, 220);
  ctx.fillStyle = 'rgba(255,255,255,0.9)'; ctx.font = '16px sans-serif';
  ctx.fillText('Gather by day. Keep the fire alive. The wisps come at night.', W / 2, 420);
  ctx.fillText('Five nights stand between you and the dawn tide.', W / 2, 446);
  ctx.fillStyle = '#ffd94d'; ctx.font = 'bold 18px sans-serif';
  ctx.fillText('Click to begin — WASD to move, click to gather and strike', W / 2, 520);
  ctx.fillStyle = 'rgba(255,255,255,0.6)'; ctx.font = '13px sans-serif';
  ctx.fillText('C craft · Q eat · F feed the fire · 1–6 choose food', W / 2, 556);
}

function renderEnd(ctx, state, won) {
  ctx.fillStyle = won ? 'rgba(20,40,26,0.88)' : 'rgba(20,16,32,0.88)';
  ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = '#fff'; ctx.font = 'bold 52px sans-serif'; ctx.textAlign = 'center';
  ctx.fillText(won ? 'THE DAWN TIDE' : 'THE GLOOM TOOK YOU', W / 2, 300);
  ctx.fillStyle = '#ffd94d'; ctx.font = '20px sans-serif';
  ctx.fillText(won ? 'Five nights survived. The isle lets you go.' : state.overReason || 'Wren did not see the dawn.', W / 2, 344);
  ctx.fillStyle = 'rgba(255,255,255,0.9)'; ctx.font = '16px sans-serif';
  ctx.fillText(`Days survived: ${state.day} · Wisps scattered: ${state.stats.wispsSlain} · Gathered: ${state.stats.gathered} · Crafted: ${state.stats.crafted}`, W / 2, 400);
  ctx.fillStyle = '#ffd94d'; ctx.font = 'bold 18px sans-serif';
  ctx.fillText('Press R to play again', W / 2, 470);
}

// Click handling for HUD buttons: returns true when a HUD element ate the click.
export function hudClick(state, sx, sy) {
  if (state.screen === 'title') { state.screen = 'play'; return true; }
  if (state.over || state.won) return false;
  // Craft button.
  if (sx >= W - 118 && sx <= W - 14 && sy >= H - 66 && sy <= H - 14) {
    state.craftOpen = !state.craftOpen;
    return true;
  }
  if (state.craftOpen) {
    const x = W - 330, y = 96, w = 316;
    for (let i = 0; i < RECIPES.length; i++) {
      const ry = y + 34 + i * 62;
      if (sx >= x + 8 && sx <= x + w - 8 && sy >= ry && sy <= ry + 56) {
        craft(state, RECIPES[i].id);
        return true;
      }
    }
  }
  // Hotbar slots.
  const slot = 52, gap = 8, total = ITEMS.length * (slot + gap) - gap;
  const x0 = (W - total) / 2, hy = H - 66;
  for (let i = 0; i < ITEMS.length; i++) {
    const x = x0 + i * (slot + gap);
    if (sx >= x && sx <= x + slot && sy >= hy && sy <= hy + slot) {
      state.selected = i;
      return true;
    }
  }
  return false;
}
