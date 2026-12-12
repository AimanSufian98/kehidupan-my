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
  const migratedV1 = migrateSave(legacyRaw);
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
  assert.equal(imported.schemaVersion, 1);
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
