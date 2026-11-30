// Ember Tide — inventory, recipes and the campfire. Gathering feeds crafting, crafting
// answers the night: fire holds the wisps back, a spear ends them, a shelter mends you.

export const ITEMS = ['wood', 'stone', 'berry', 'fish', 'ember', 'cooked'];
export const ITEM_NAME = { wood: 'Driftwood', stone: 'Stone', berry: 'Berry', fish: 'Raw fish', ember: 'Gloom ember', cooked: 'Cooked fish' };
export const ITEM_COLOR = { wood: '#8a5a2b', stone: '#8d99a8', berry: '#d93a4e', fish: '#5aa7c7', ember: '#ff9a2e', cooked: '#e08a3c' };

// Recipes: id, name, cost, what it does, key to craft it.
export const RECIPES = [
  { id: 'campfire', name: 'Campfire', cost: { wood: 3, stone: 2 }, key: '1', blurb: 'Light that holds the wisps back. Burns wood.' },
  { id: 'torch', name: 'Torch', cost: { wood: 1, ember: 1 }, key: '2', blurb: 'A small light that walks with you.' },
  { id: 'spear', name: 'Bone spear', cost: { wood: 2, stone: 1 }, key: '3', blurb: 'Long reach. One hit ends a wisp.' },
  { id: 'shelter', name: 'Lean-to shelter', cost: { wood: 5 }, key: '4', blurb: 'Rest beside it at night to mend.' },
  { id: 'rack', name: 'Drying rack', cost: { wood: 2, stone: 1 }, key: '5', blurb: 'Fish left here dry into rations.' },
  { id: 'lantern', name: 'Ember lantern', cost: { ember: 2, wood: 1 }, key: '6', blurb: 'A wide, steady light around you.' },
  { id: 'cook', name: 'Cook a fish', cost: { fish: 1 }, key: '7', blurb: 'Needs a lit campfire nearby.' },
];

export function canCraft(state, recipe) {
  if (recipe.id === 'campfire' && state.fire) return { ok: false, why: 'A campfire already burns' };
  if (recipe.id === 'cook' && (!state.fire || state.fire.fuel <= 0)) return { ok: false, why: 'Needs a lit campfire nearby' };
  if (recipe.id === 'cook' && !nearFire(state, 260)) return { ok: false, why: 'Stand by the campfire' };
  for (const [k, v] of Object.entries(recipe.cost)) {
    if ((state.inventory[k] || 0) < v) return { ok: false, why: `Needs ${v} ${ITEM_NAME[k].toLowerCase()}` };
  }
  return { ok: true };
}

export function nearFire(state, range) {
  if (!state.fire) return false;
  const dx = state.player.x - state.fire.x, dy = state.player.y - state.fire.y;
  return dx * dx + dy * dy < range * range;
}

export function craft(state, recipeId) {
  const recipe = RECIPES.find((r) => r.id === recipeId);
  if (!recipe) return false;
  const check = canCraft(state, recipe);
  if (!check.ok) { say(state, check.why); return false; }
  for (const [k, v] of Object.entries(recipe.cost)) state.inventory[k] -= v;
  const p = state.player;
  if (recipeId === 'campfire') {
    state.fire = { x: p.x + 40, y: p.y + 30, fuel: 60 };
    say(state, 'Campfire lit — the dark keeps its distance.');
  } else if (recipeId === 'torch') {
    state.equipment.torch = true; say(state, 'Torch lit. It walks with you now.');
  } else if (recipeId === 'spear') {
    state.equipment.spear = true; say(state, 'Bone spear ready — one hit ends a wisp.');
  } else if (recipeId === 'shelter') {
    state.structures.push({ type: 'shelter', x: p.x - 70, y: p.y + 60 });
    say(state, 'Lean-to raised. Rest beside it at night.');
  } else if (recipeId === 'rack') {
    state.structures.push({ type: 'rack', x: p.x + 90, y: p.y + 50, drying: 0 });
    say(state, 'Drying rack built. Fish left here dry into rations.');
  } else if (recipeId === 'lantern') {
    state.equipment.lantern = true; say(state, 'Ember lantern lit — a wide, steady light.');
  } else if (recipeId === 'cook') {
    state.inventory.cooked = (state.inventory.cooked || 0) + 1;
    say(state, 'Fish cooked over the fire. Smells like survival.');
  }
  state.stats.crafted++;
  return true;
}

export function eatFood(state, kind) {
  const food = { berry: 12, fish: 10, cooked: 35 };
  if (!food[kind]) return false;
  if ((state.inventory[kind] || 0) <= 0) { say(state, `No ${ITEM_NAME[kind].toLowerCase()} to eat.`); return false; }
  if (state.player.hunger >= 100) { say(state, 'Already full.'); return false; }
  state.inventory[kind]--;
  state.player.hunger = Math.min(100, state.player.hunger + food[kind]);
  say(state, `Ate ${ITEM_NAME[kind].toLowerCase()} (+${food[kind]} hunger).`);
  return true;
}

// Fire burns wood: faster at night, faster still in the rain. Feed it or lose the light.
export function updateFire(state, dt) {
  const f = state.fire;
  if (!f) return;
  const ph = state.cycleT < 0.55 ? 'day' : state.cycleT < 0.95 ? 'night' : 'day';
  let burn = ph === 'night' ? 1.1 : 0.35;
  burn *= 1 + state.weather.rain * 1.5;
  f.fuel = Math.max(0, f.fuel - burn * dt);
  if (f.fuel <= 0 && !f.out) {
    f.out = true;
    say(state, 'The campfire died! Feed it wood — the wisps are coming.');
  }
  // Drying racks slowly turn a raw fish into two dried rations (stored as cooked).
  for (const s of state.structures) {
    if (s.type !== 'rack') continue;
    if (s.drying > 0) {
      s.drying -= dt;
      if (s.drying <= 0) {
        state.inventory.cooked = (state.inventory.cooked || 0) + 2;
        say(state, 'The rack finished drying — two rations ready.');
      }
    } else if ((state.inventory.fish || 0) > 0) {
      state.inventory.fish--;
      s.drying = 20;
    }
  }
}

export function feedFire(state) {
  const f = state.fire;
  if (!f) { say(state, 'No campfire yet — craft one first.'); return false; }
  if ((state.inventory.wood || 0) <= 0) { say(state, 'No driftwood to feed the fire.'); return false; }
  state.inventory.wood--;
  f.fuel = Math.min(100, f.fuel + 30);
  f.out = false;
  say(state, 'Fed the fire (+30 fuel).');
  return true;
}

export function say(state, text) {
  state.message = text;
  state.messageT = 4;
}
