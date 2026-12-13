import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  createDefaultState,
  exportSaveJson,
  getGeminiConfig,
  importSaveJson,
  migrateSave,
  persistSave,
  previousSave,
  storeImport,
  loadSave,
  setGeminiConfig
} from '../src/save_system.js';
import { computeWeather, SimEngine } from '../src/sim_engine.js';
import { GeminiDirector, parseGeminiDialogue, parseGeminiEvent } from '../src/gemini_director.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');

async function loadRegistries() {
  const names = ['characters', 'catalog', 'careers', 'activities', 'events'];
  const entries = await Promise.all(
    names.map(async (name) => {
      const raw = await fs.readFile(path.join(rootDir, 'data', `${name}.json`), 'utf8');
      return [name, JSON.parse(raw)];
    })
  );
  return Object.fromEntries(entries);
}

function createMemoryStorage() {
  const map = new Map();
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, String(v)),
    removeItem: (k) => map.delete(k)
  };
}

test('Need decay, 4:00 PM tropical rainstorm schedule, and day rollover work accurately', async () => {
  const registries = await loadRegistries();
  const state = createDefaultState();
  const engine = new SimEngine(state, registries);

  const initialHunger = state.needs.hunger;
  const initialEnergy = state.needs.energy;

  // Tick 120 in-game minutes (2 hours: 8:00 AM -> 10:00 AM)
  const tick1 = engine.tick(120);
  assert.equal(tick1.dayRolled, false);
  assert.ok(state.needs.hunger < initialHunger, 'Hunger should decay over time');
  assert.ok(state.needs.energy < initialEnergy, 'Energy should decay over time');
  assert.equal(state.weather, 'sunny');

  // Jump to 4:00 PM (960 min) on Day 1 -> signature tropical rainstorm
  assert.equal(computeWeather(1, 960), 'tropical_rain');
  // 6:30 PM (1110 min) -> golden evening
  assert.equal(computeWeather(1, 1110), 'golden_evening');
  // 9:00 PM (1260 min) -> night
  assert.equal(computeWeather(1, 1260), 'night');

  // Roll over into Day 2
  const tickRoll = engine.tick(900);
  assert.equal(tickRoll.dayRolled, true);
  assert.equal(state.day, 2);
});

test('RM economy, Delivery Rider rain surge, and Malaysian rituals update state properly', async () => {
  const registries = await loadRegistries();
  const state = createDefaultState();
  state.timeMinutes = 960; // 4:00 PM rainstorm
  const engine = new SimEngine(state, registries);

  assert.equal(state.weather, 'tropical_rain');
  const startRm = state.ringgit;

  const shiftRes = engine.workCareer('delivery_rider');
  assert.equal(shiftRes.ok, true);
  assert.equal(shiftRes.rainBonus, 35);
  assert.equal(state.ringgit, startRm + 95 + 35);

  // Pick up pending guardhouse parcel
  assert.equal(state.pendingParcels, 1);
  const parcelRes = engine.performActivity('pickup_parcel');
  assert.equal(parcelRes.ok, true);
  assert.equal(state.pendingParcels, 0);

  // Order Nasi Lemak at Corner Mamak
  const rmBeforeMeal = state.ringgit;
  const hungerBeforeMeal = state.needs.hunger;
  const mealRes = engine.performActivity('tapau_nasi_lemak');
  assert.equal(mealRes.ok, true);
  assert.equal(state.ringgit, rmBeforeMeal - 11);
  assert.ok(state.needs.hunger > hungerBeforeMeal);
});

test('Home Tier upgrades progress from Tier 1 to Tier 4 and enforce RM costs', async () => {
  const registries = await loadRegistries();
  const state = createDefaultState();
  const engine = new SimEngine(state, registries);

  // Cannot upgrade with starting RM 500
  const failUpg = engine.upgradeHome();
  assert.equal(failUpg.ok, false);
  assert.equal(state.homeTier, 1);

  // Fund player and upgrade through all 4 tiers
  state.ringgit = 15000;
  assert.equal(engine.upgradeHome().ok, true);
  assert.equal(state.homeTier, 2); // Rumah Kampung

  assert.equal(engine.upgradeHome().ok, true);
  assert.equal(state.homeTier, 3); // Rumah Teres

  assert.equal(engine.upgradeHome().ok, true);
  assert.equal(state.homeTier, 4); // Modern Condo

  // Cannot upgrade past Tier 4
  assert.equal(engine.upgradeHome().ok, false);

  // Furniture placement checks overlap & deducts RM
  const rmBeforeBuy = state.ringgit;
  const placeRes = engine.placeItem('rice_cooker_table', 2, 2);
  assert.equal(placeRes.ok, true);
  assert.equal(state.ringgit, rmBeforeBuy - 140);

  // Overlapping placement fails
  const overlapRes = engine.placeItem('pelita_lamps', 2, 2);
  assert.equal(overlapRes.ok, false);
});

test('Versioned save persistence, migration (v0 -> v1 -> v2), and API key isolation', () => {
  const storage = createMemoryStorage();
  setGeminiConfig({ apiKey: 'AIza-test-secret-key', model: 'gemini-2.5-flash' }, storage);
  assert.equal(getGeminiConfig(storage).apiKey, 'AIza-test-secret-key');

  // Legacy unversioned v0 save migrates cleanly to v1
  const legacyRaw = { day: 5, ringgit: 1450, needs: { hunger: 120, energy: -5 }, geminiApiKey: 'should-strip' };
  const migratedV1 = migrateSave(legacyRaw, 1);
  assert.equal(migratedV1.schemaVersion, 1);
  assert.equal(migratedV1.day, 5);
  assert.equal(migratedV1.ringgit, 1450);
  assert.equal(migratedV1.needs.hunger, 100);
  assert.equal(migratedV1.needs.energy, 0);
  assert.equal(migratedV1.geminiApiKey, undefined);

  // Forward migration hook v1 -> v2 works cleanly
  const migratedV2 = migrateSave(migratedV1, 2, {
    2: (save) => ({ ...save, roommate: null })
  });
  assert.equal(migratedV2.schemaVersion, 2);
  assert.equal(migratedV2.roommate, null);
  assert.equal(migratedV2.ringgit, 1450);

  // Round-trip persist/load + export/import never leaks API key
  persistSave(migratedV1, storage);
  const reloaded = loadSave(storage);
  assert.equal(reloaded.day, 5);
  assert.equal(reloaded.ringgit, 1450);

  const exported = exportSaveJson(reloaded);
  assert.equal(exported.includes('AIza-test-secret-key'), false);
  const imported = importSaveJson(exported);
  assert.equal(imported.schemaVersion, 2);
  assert.equal(imported.ringgit, 1450);
});

test('Gemini JSON parser validates/clamps deltas and falls back cleanly when offline or invalid', async () => {
  const registries = await loadRegistries();
  const state = createDefaultState();

  // Valid JSON wrapped in markdown fences with extreme deltas gets clamped safely
  const rawFenced = '```json\n' + JSON.stringify({
    id: 'gem_1',
    title: 'Midnight Mamak Pitch',
    description: 'A friend pitches a new oat matcha brand over roti tisu.',
    tag: 'hustle',
    choices: [
      {
        label: 'Invest & Design Logo',
        outcomeText: 'Great collab!',
        effects: {
          ringgit: 999999,
          needs: { energy: -999, social: 150 },
          skills: { hustle: 999 },
          relationships: { mei_ling: 100 }
        }
      },
      {
        label: 'Just Order Teh O Ais Limau',
        outcomeText: 'Refreshing night out.',
        effects: { ringgit: -5, needs: { hunger: 12 } }
      }
    ]
  }) + '\n```';

  const parsed = parseGeminiEvent(rawFenced);
  assert.equal(parsed.source, 'gemini');
  assert.equal(parsed.choices[0].effects.ringgit, 500);
  assert.equal(parsed.choices[0].effects.needs.energy, -40);
  assert.equal(parsed.choices[0].effects.needs.social, 40);
  assert.equal(parsed.choices[0].effects.skills.hustle, 35);
  assert.equal(parsed.choices[0].effects.relationships.mei_ling, 20);

  // Dialogue parser works cleanly
  const dlg = parseGeminiDialogue('{"npcId":"pak_din","line":"Steady lah bos!","mood":"proud","relationshipDelta":99}');
  assert.equal(dlg.npcId, 'pak_din');
  assert.equal(dlg.relationshipDelta, 10);

  // Offline fallback when no API key is set
  const emptyStorage = createMemoryStorage();
  const directorOffline = new GeminiDirector(registries.events, { storage: emptyStorage });
  const fallbackEv = await directorOffline.generateLifeEvent(state, 'Bilik Sewa');
  assert.equal(fallbackEv.source, 'fallback');
  assert.ok(fallbackEv.choices.length >= 2);

  // Fallback when API key IS set but Gemini request fails or returns garbage
  setGeminiConfig({ apiKey: 'fake-key', model: 'gemini-2.5-flash' }, emptyStorage);
  const failingDirector = new GeminiDirector(registries.events, {
    storage: emptyStorage,
    fetchFn: async () => ({ ok: false, status: 500, text: async () => 'boom' })
  });
  const recoveredEv = await failingDirector.generateLifeEvent(state, 'Bilik Sewa');
  assert.equal(recoveredEv.source, 'fallback');

  const recoveredDlg = await failingDirector.generateNeighbourDialogue(
    registries.characters.npcs[0],
    state,
    'Bilik Sewa'
  );
  assert.equal(recoveredDlg.source, 'fallback');
  assert.equal(recoveredDlg.npcId, 'pak_din');
});

test('Rotated footprints determine bounds, collisions and valid moves without charging twice', async () => {
  const state = createDefaultState();
  const sim = new SimEngine(state, await loadRegistries());
  for (const rot of [-1, 4, 0.5]) assert.equal(sim.placeItem('hustle_desk', 1, 1, rot).ok, false);
  assert.equal(sim.placeItem('hustle_desk', 3, 1, 0).ok, false);
  const { placed } = sim.placeItem('hustle_desk', 3, 1, 1);
  assert.equal(sim.canPlaceItem('standing_fan', 3, 2).ok, false);
  assert.equal(sim.canPlaceItem('standing_fan', 2, 1).ok, true);
  state.ringgit = 0;
  const before = structuredClone(state);
  assert.equal(sim.moveItem(placed.uid, 0, 0, 0).ok, false);
  assert.equal(sim.moveItem(placed.uid, 2, 3, 3).ok, false);
  assert.equal(sim.moveItem(placed.uid, NaN, 1, 2).ok, false);
  assert.deepEqual(state, before);
  assert.equal(sim.moveItem(placed.uid, 2, 1, 2).ok, true);
  assert.equal(state.ringgit, 0);
  assert.deepEqual(importSaveJson(exportSaveJson(state)).placedItems.at(-1), { ...before.placedItems.at(-1), gx: 2, rot: 2 });
});

test('Sale refunds 70 percent once and releases the space', async () => {
  const state = createDefaultState();
  const sim = new SimEngine(state, await loadRegistries());
  assert.equal(sim.sellItem('starter_bed').refund, 112);
  assert.equal(sim.sellItem('starter_bed').ok, false);
  assert.equal(state.ringgit, 612);
  assert.equal(sim.placeItem('standing_fan', 0, 1).ok, true);
});

test('Rain and evening layers track the clock independently of mamak clatter', async () => {
  const { soundscape } = await import('../src/audio.js');
  assert.ok(soundscape(computeWeather(1, 960), false).rain > 0);
  assert.equal(soundscape(computeWeather(4, 960), false).rain, 0);
  assert.equal(soundscape('night', false).evening, true);
  assert.equal(soundscape('sunny', true).clatter, true);
});

test('Real V1 save migrates once, preserves player content, and grants seven days without arrears', () => {
  const old = { ...createDefaultState(), schemaVersion: 1, day: 42, ringgit: 1973, homeTier: 3 };
  for (const key of ['bills', 'household', 'activeArcs']) delete old[key];
  old.placedItems[0].rot = 3;
  old.aiHistory.push({ day: 30, title: 'A good day' });
  old.avatar.name = 'Test player';
  const next = migrateSave(old);
  for (const [key, value] of Object.entries(old)) {
    if (key !== 'schemaVersion') assert.deepEqual(next[key], value);
  }
  assert.equal(next.schemaVersion, 2);
  assert.deepEqual(next.bills, { nextDay: 49, rent: 0, tnb: 0, wifi: 0 });
  assert.deepEqual(next.activeArcs, []);
  assert.deepEqual(migrateSave(next), next);
  assert.equal(old.bills, undefined);
  next.avatar.apiKey = 'never-export';
  assert.ok(!exportSaveJson(next).includes('never-export'));
});

test('Weekly invoices accrue across multiple weeks, survive reload and settle only once', async () => {
  const data = await loadRegistries();
  const state = createDefaultState();
  const sim = new SimEngine(state, data);
  assert.equal(sim.tick(7 * 1440 - 481).billed, false);
  assert.equal(sim.tick(1).billed, true);
  assert.equal(sim.billTotal, 140);
  sim.tick(7 * 1440);
  assert.equal(sim.billTotal, 280);
  const next = new SimEngine(importSaveJson(exportSaveJson(state)), data);
  next.state.ringgit = 270;
  assert.equal(next.payBills().ok, false);
  assert.equal(next.billTotal, 280);
  next.state.ringgit = 300;
  assert.equal(next.payBills().ok, true);
  assert.equal(next.state.ringgit, 20);
  assert.equal(next.payBills().ok, false);
  assert.equal(next.state.bills.nextDay, 22);
});

test('No RM or furniture required to recover from exhaustion and hunger', async () => {
  const state = createDefaultState();
  const sim = new SimEngine(state, await loadRegistries());
  state.ringgit = state.needs.energy = state.needs.hunger = 0;
  state.placedItems = [];
  assert.equal(sim.workCareer('delivery_rider').ok, false);
  assert.equal(sim.performActivity('weekend_5k_run').ok, false);
  assert.ok(sim.performActivity('rest').ok);
  assert.equal(sim.condition, 'Hangry');
  assert.ok(sim.performActivity('pantry').ok);
  assert.ok(sim.workCareer('delivery_rider').ok);
});

test('Navigation stays clear of a solid wall and resolves a blocked destination', async () => {
  const { route, advance } = await import('../src/navigation.js');
  const actor = { position: { x: -2, z: 0 }, rotation: {} };
  const blocks = [[-1, -1, 1, 1]];
  const path = route(actor.position, { x: 2, z: 0 }, blocks);
  assert.ok(path.length >= 3);
  while (path.length) {
    advance(actor, path, 0.1);
    assert.ok(Math.abs(actor.position.x) > 1 || Math.abs(actor.position.z) > 1);
  }
  assert.deepEqual(actor.position, { x: 2, z: 0 });
  assert.equal(route(actor.position, { x: 0, z: 0 }, blocks).at(-1).x, 1.5);
});

test('All neighbours have routines, including evening doubles and Pak Din at the mamak', async () => {
  const { routine } = await import('../src/navigation.js');
  const { characters, catalog, events } = await loadRegistries();
  for (const npc of characters.npcs) {
    for (const minute of [480, 900, 1200]) assert.ok(routine(npc, minute).greeting);
    if (['priya', 'mei_ling'].includes(npc.id)) assert.equal(routine(npc, 1200).hub, 'pickleball');
    if (npc.id === 'pak_din') {
      assert.equal(routine(npc, 480).hub, 'kopitiam');
      assert.equal(routine(npc, 900).hub, 'mamak');
    }
  }
  assert.ok(new Set(catalog.items.map(i => i.id)).size >= 30);
  assert.ok(new Set(events.events.map(e => e.id)).size >= 25);
  for (const ev of events.events) assert.ok(ev.choices.length >= 2);
});

test('Tier 3 gates cohabitation and adoption, with rent sharing, social recovery and no duplicate charge', async () => {
  const state = createDefaultState();
  const sim = new SimEngine(state, await loadRegistries());
  assert.ok(!sim.changeHousehold('adopt').ok);
  assert.ok(!sim.changeHousehold('roommate', 'aina').ok);
  state.homeTier = 3;
  state.relationships.aina = 35;
  assert.ok(!sim.changeHousehold('partner', 'aina').ok);
  assert.ok(sim.changeHousehold('roommate', 'aina').ok);
  assert.equal(sim.weeklyRates.rent, 120);
  assert.ok(sim.changeHousehold('leave').ok);
  state.relationships.aina = 60;
  assert.ok(sim.changeHousehold('partner', 'aina').ok);
  sim.tick(7 * 1440);
  assert.equal(state.bills.rent, 120);
  assert.ok(state.needs.social > 0);
  assert.ok(sim.changeHousehold('adopt').ok);
  assert.ok(!sim.changeHousehold('adopt').ok);
  assert.equal(state.ringgit, 440);
  assert.deepEqual(importSaveJson(exportSaveJson(state)).household, state.household);
});

test('Three food stalls work daily and seasonal visits grant a lasting Raya build unlock', async () => {
  const state = createDefaultState();
  const sim = new SimEngine(state, await loadRegistries());
  assert.ok(!sim.performActivity('hari_raya_visit').ok);
  assert.ok(!sim.canPlaceItem('brass_pelita', 2, 2).ok);
  for (const stall of sim.catalog.stalls) assert.ok(sim.performActivity(stall.activityId).ok);
  assert.equal(state.ringgit, 482);
  state.day = 3;
  sim.syncEnvironment();
  assert.equal(state.seasonEvent, 'ramadan');
  assert.ok(sim.performActivity('ramadan_visit').ok);
  sim.tick(1440);
  assert.ok(sim.performActivity('hari_raya_visit').ok);
  sim.tick(1440);
  assert.ok(sim.placeItem('brass_pelita', 2, 2).ok);
});

test('Story choices branch across reload, respect daily gates, reach Gemini, then conclude offline', async () => {
  const data = await loadRegistries();
  const sim = new SimEngine(createDefaultState(), data);
  const storage = createMemoryStorage();
  let request;
  const director = new GeminiDirector(data.events, { storage, fetchFn: async (url, options) => {
    request = { url, options };
    return { ok: true, json: async () => ({ candidates: [{ content: { parts: [
      { text: JSON.stringify({ title: 'Market memories', description: 'A zine for the whole Taman.' }) }
    ] } }] }) };
  } });
  const ev = await director.chapter(sim.state);
  assert.ok(sim.resolveEventChoice(ev, 1).ok);
  assert.ok(!sim.resolveEventChoice(ev, 1).ok);
  assert.equal(await director.chapter(sim.state), null);
  sim.state = importSaveJson(exportSaveJson(sim.state));
  sim.tick(1440);
  const next = await director.generateLifeEvent(sim.state);
  assert.match(next.title, /cat page/);
  setGeminiConfig({ apiKey: 'fake', model: 'test-model' }, storage);
  const online = await director.chapter(sim.state);
  assert.equal(online.source, 'gemini');
  assert.ok(request.options.body.includes(ev.choices[1].label));
  assert.ok(!request.url.includes('fake'));
  assert.deepEqual(online.choices, next.choices);
  sim.resolveEventChoice(online, 0);
  sim.tick(1440);
  director.fetchFn = async () => { throw new Error('unavailable'); };
  const final = await director.chapter(sim.state);
  assert.equal(final.source, 'fallback');
  sim.resolveEventChoice(final, 1);
  assert.deepEqual(sim.state.activeArcs, []);
});

test('Optional visitor proxy sends only day, tier and weather, clamps responses and falls back on failure', async () => {
  const data = await loadRegistries();
  const state = createDefaultState();
  let sent;
  const director = new GeminiDirector(data.events, {
    proxy: 'https://worker.invalid', storage: createMemoryStorage(),
    fetchFn: async (_, options) => {
      sent = JSON.parse(options.body);
      const ev = structuredClone(data.events.events[0]);
      ev.choices[0].effects.ringgit = 100000;
      return { ok: true, json: async () => ev };
    }
  });
  assert.equal((await director.generateLifeEvent(state)).choices[0].effects.ringgit, 500);
  assert.deepEqual(sent, { day: 1, homeTier: 1, weather: 'sunny' });
  director.fetchFn = async () => ({ ok: false });
  assert.equal((await director.generateLifeEvent(state)).source, 'fallback');
});

test('Optional Worker rejects untrusted origins, missing limits, quota exhaustion and non-game data', async () => {
  const { default: worker } = await import('../worker/story.js');
  const env = { GAME_ORIGIN: 'https://game.invalid', GEMINI_KEY: 'mock' };
  const request = (body, origin = env.GAME_ORIGIN) => new Request('https://worker.invalid', {
    method: 'POST', headers: { Origin: origin, 'Content-Length': String(body.length) }, body
  });
  assert.equal((await worker.fetch(request('{}', 'https://unknown.invalid'), env)).status, 403);
  assert.equal((await worker.fetch(request('{}'), env)).status, 503);
  env.LIMITER = { limit: async () => ({ success: false }) };
  assert.equal((await worker.fetch(request('{}'), env)).status, 429);
  env.LIMITER = { limit: async () => ({ success: true }) };
  assert.equal((await worker.fetch(request('{"prompt":"arbitrary"}'), env)).status, 400);
});

import { buildDistance, buildInsets, homeView, renderRatio } from '../src/viewport.js';

test('Desktop and mobile build cameras reserve only the occupied toolbar edge', () => {
  assert.deepEqual(buildInsets(680, { top: 12, bottom: 74 }), { top: 74, bottom: 0 });
  assert.deepEqual(buildInsets(844, { top: 752, bottom: 832 }), { top: 0, bottom: 92 });
  for (const [w, h, bar] of [[1100,680,74], [320,640,95], [390,844,92], [844,390,66], [812,765,88]]) {
    for (const tiles of [4, 5, 6, 7]) {
      const size = tiles * 1.45;
      const distance = buildDistance(w, h, bar, size, 44);
      assert.ok(distance < 54 && distance > 7);
      assert.ok(size * h / (2 * distance * Math.tan(22 * Math.PI / 180)) < Math.min(w, h - bar));
    }
  }
});

test('Touch devices respect pixel budget after unfolding and all render ratios cap at 2', () => {
  for (const [w, h] of [[375,800],[820,780],[1280,1000]]) {
    const ratio = renderRatio(w, h, 3.5, true);
    assert.ok(ratio <= 2 && ratio * ratio * w * h <= 1250001);
  }
  assert.equal(renderRatio(320, 600, 1, true), 1);
  assert.equal(renderRatio(720, 800, 3, false), 2);
});

test('An unavailable imported chapter still allows local dilemmas', async () => {
  const data = await loadRegistries();
  const director = new GeminiDirector(data.events, { storage: createMemoryStorage() });
  const state = createDefaultState();
  state.activeArcs = [{ id: 'gerai', index: 90, nextDay: 1, history: [], choiceIndex: 0 }];
  const event = await director.generateLifeEvent(importSaveJson(JSON.stringify(state)));
  assert.equal(event.source, 'fallback');
  assert.ok(event.choices.length >= 2);
});

test('Settings imports an original two-item home and can restore the displaced game without credentials', () => {
  const storage = createMemoryStorage();
  const current = createDefaultState();
  current.day = 19;
  current.geminiApiKey = 'exclude-me';
  const original = {
    schemaVersion: 1, day: 6, ringgit: 521,
    placedItems: [
      { uid: 'starter_bed', catalogId: 'single_bed', gx: 0, gz: 0, rot: 0 },
      { uid: 'starter_fan', catalogId: 'standing_fan', gx: 3, gz: 0, rot: 0 }
    ]
  };
  const next = storeImport(current, importSaveJson(JSON.stringify(original)), storage);
  assert.equal(next.bills.nextDay, 13);
  assert.deepEqual(loadSave(storage).placedItems,original.placedItems);
  const previous = previousSave(storage);
  assert.equal(previous.geminiApiKey,undefined);
  assert.equal(previous.day,19);
  storeImport(next,previous,storage);
  assert.deepEqual(loadSave(storage).placedItems,current.placedItems);
  assert.deepEqual(previousSave(storage),next);
});

test('Invalid files, future schemas and backup failures cannot overwrite a current game', () => {
  for (const bad of [{}, {day:1, ringgit:0, placedItems:[null]}, {day:5,ringgit:70,schemaVersion:3}]) {
    assert.throws(() => importSaveJson(JSON.stringify(bad)));
  }
  const storage = createMemoryStorage();
  const state = createDefaultState();
  persistSave(state,storage);
  const write = storage.setItem;
  storage.setItem = (key,value) => {
    if (key.includes('before_import')) throw new Error('No space');
    write(key,value);
  };
  assert.throws(() => storeImport(state,{ ...state, day:7 },storage),/No space/);
  assert.deepEqual(loadSave(storage),state);
});

test('Studio fixtures lie beyond the original grid and support food and hygiene recovery', async () => {
  const data = await loadRegistries();
  const state = createDefaultState();
  const sim = new SimEngine(state,data);
  for (const f of data.catalog.homeTiers[0].fixtures) {
    assert.ok(f.position[1] < -2.9);
    const stat = f.zone === 'kitchen' ? 'hunger' : 'hygiene';
    state.needs[stat] = 20;
    assert.ok(sim.performActivity(f.activity).ok);
    assert.ok(state.needs[stat] > 45);
  }
  assert.equal(state.ringgit,500);
  for (const item of state.placedItems) {
    assert.ok(sim.canPlaceItem(item.catalogId,item.gx,item.gz,item.rot,item.uid).ok);
  }
});

test('Home preset fits the cutaway on compact phones, foldables and desktop', () => {
  for (const [w,h,insets] of [[320,640,315],[390,844,327],[844,390,164],[844,744,268],[1280,800,164]]) {
    const view = homeView(w,h,insets,5.8,2.65,3,44);
    const distance = Math.hypot(view.x,view.y,view.z);
    assert.ok(distance >= 7 && distance <= 54);
    const yaw = Math.atan2(view.x,view.z), pitch = Math.asin(view.y/distance);
    const focal = h / (2*Math.tan(22*Math.PI/180));
    for (const x of [-3.1,3.1]) for (const z of [-4.35,4.35]) {
      const y = (x<0 || z<0 ? 3 : 0) - view.centre;
      const along = x*Math.sin(yaw)+z*Math.cos(yaw);
      const scale = focal / (distance-along*Math.cos(pitch)-y*Math.sin(pitch));
      assert.ok(Math.abs(x*Math.cos(yaw)-z*Math.sin(yaw))*scale < w/2);
      assert.ok(Math.abs(y*Math.cos(pitch)-along*Math.sin(pitch))*scale < (h-insets)/2);
    }
  }
});

test('V2 reads a V1 slot once and autosaves without rewriting it', () => {
  const storage = createMemoryStorage();
  const legacy = JSON.stringify({schemaVersion:1, day:3, ringgit:689, timeMinutes:750});
  storage.setItem('kehidupan_my_save',legacy);
  const migrated = loadSave(storage);
  assert.equal(migrated.ringgit,689);
  migrated.ringgit += 20;
  assert.ok(persistSave(migrated,storage));
  assert.equal(loadSave(storage).ringgit,709);
  assert.equal(storage.getItem('kehidupan_my_save'),legacy);
});

test('The playbook opening route and Bilik Sewa reserve balance', async () => {
  const state = createDefaultState();
  const sim = new SimEngine(state,await loadRegistries());
  assert.ok(sim.performActivity('pickup_parcel').ok);
  assert.equal(state.pendingParcels,0);
  assert.equal(state.ringgit,525);
  assert.ok(sim.workCareer('delivery_rider').ok);
  assert.equal(state.ringgit,620);
  for (const id of ['tapau_nasi_lemak','freshen','rest']) assert.ok(sim.performActivity(id).ok);
  assert.equal(state.ringgit,609);
  assert.equal(state.ringgit-Object.values(sim.weeklyRates).reduce((a,b)=>a+b),469);
});

test('V3 face presets and facial hair load cleanly and stay backward-compatible with V1/V2 saves', async () => {
  const data = await loadRegistries();
  assert.ok(Array.isArray(data.characters.facePresets) && data.characters.facePresets.length >= 5);
  assert.ok(Array.isArray(data.characters.facialHair) && data.characters.facialHair.length >= 4);

  const faceIds = new Set(data.characters.facePresets.map((f) => f.id));
  const fhairIds = new Set(data.characters.facialHair.map((f) => f.id));
  for (const npc of data.characters.npcs) {
    assert.ok(faceIds.has(npc.appearance.faceStyle), `${npc.name} has valid faceStyle`);
    assert.ok(fhairIds.has(npc.appearance.facialHair), `${npc.name} has valid facialHair`);
  }

  // Older save without faceStyle/facialHair receives clean V3 defaults
  const migrated = migrateSave({ schemaVersion: 1, day: 2, ringgit: 600, avatar: { name: 'Aiman' } });
  assert.equal(migrated.avatar.faceStyle, 'kl_warm_oval');
  assert.equal(migrated.avatar.facialHair, 'none');

  // Custom V3 face choice survives export/import round-trip
  migrated.avatar.faceStyle = 'south_asian_bright';
  migrated.avatar.facialHair = 'goatee';
  const roundTripped = importSaveJson(exportSaveJson(migrated));
  assert.equal(roundTripped.avatar.faceStyle, 'south_asian_bright');
  assert.equal(roundTripped.avatar.facialHair, 'goatee');
});

