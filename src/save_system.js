/**
 * Versioned persistence, migration, and JSON export/import for Kehidupan MY.
 * Keeps Gemini API credentials completely separate from game save payloads.
 */

export const CURRENT_SCHEMA_VERSION = 2;
// Keep the original V1 slot intact when both releases run on the same origin.
const LEGACY_KEY = 'kehidupan_my_save';
export const SAVE_STORAGE_KEY = 'kehidupan_my_save_v2';
export const GEMINI_KEY_STORAGE = 'kehidupan_my_gemini_key';
export const GEMINI_MODEL_STORAGE = 'kehidupan_my_gemini_model';
export const DEFAULT_GEMINI_MODEL = 'gemini-2.5-flash';

export function createDefaultState() {
  return {
    schemaVersion: CURRENT_SCHEMA_VERSION,
    day: 1,
    timeMinutes: 480, // 08:00 AM
    weather: 'sunny',
    seasonEvent: null,
    ringgit: 500,
    homeTier: 1,
    avatar: {
      name: 'Aiman',
      skinTone: 'sawo_matang',
      hairStyle: 'tapered_fade',
      hairColor: '#1D1B1A',
      glasses: 'none',
      faceStyle: 'kl_warm_oval',
      facialHair: 'none',
      outfit: 'pj_casual_sage'
    },
    needs: {
      hunger: 80,
      energy: 80,
      hygiene: 80,
      social: 70
    },
    skills: {
      cooking: 1,
      hustle: 1,
      fitness: 1
    },
    skillXp: {
      cooking: 0,
      hustle: 0,
      fitness: 0
    },
    relationships: {
      pak_din: 25,
      mei_ling: 25,
      priya: 25,
      aina: 20,
      hakim: 20
    },
    placedItems: [
      { uid: 'starter_bed', catalogId: 'single_bed', gx: 0, gz: 0, rot: 0 },
      { uid: 'starter_settee', catalogId: 'rotan_settee', gx: 0, gz: 2, rot: 1 },
      { uid: 'starter_fern', catalogId: 'pandan', gx: 3, gz: 3, rot: 0 },
      { uid: 'starter_fan', catalogId: 'standing_fan', gx: 3, gz: 0, rot: 0 }
    ],
    milestones: [
      {
        day: 1,
        title: 'Moved into Bilik Sewa',
        detail: 'Started Klang Valley life with RM 500 and big dreams.'
      }
    ],
    pendingParcels: 1,
    pickleballBookedDay: null,
    lastGeminiEventDay: 0,
    aiHistory: [],
    bills: { nextDay: 8, rent: 0, tnb: 0, wifi: 0 },
    household: { companion: null, oyen: false, unlocks: [] },
    activeArcs: [],
    createdAvatar: false
  };
}

function clampNum(value, min, max, fallback) {
  const n = Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, n));
}

/**
 * Forward-migrates any raw or older save object to CURRENT_SCHEMA_VERSION.
 * Optional customMigrations map allows future schema versions (e.g., v1 -> v2)
 * to plug in cleanly without breaking player saves.
 */
export function migrateSave(raw, targetVersion = CURRENT_SCHEMA_VERSION, customMigrations = {}) {
  const base = createDefaultState();
  if (!raw || typeof raw !== 'object') {
    return base;
  }

  // Also strip credentials nested in imported extension data.
  let data = JSON.parse(JSON.stringify(raw, (key, value) =>
    /^(?:(?:kehidupan_my_)?gemini_?)?(?:api_?)?key$/i.test(key) ? undefined : value));
  let version = Number.isInteger(data.schemaVersion) ? data.schemaVersion : 0;

  // v0 -> v1 normalization
  if (version < 1) {
    data = {
      ...base,
      ...data,
      schemaVersion: 1,
      avatar: { ...base.avatar, ...(data.avatar || {}) },
      needs: { ...base.needs, ...(data.needs || {}) },
      skills: { ...base.skills, ...(data.skills || {}) },
      skillXp: { ...base.skillXp, ...(data.skillXp || {}) },
      relationships: { ...base.relationships, ...(data.relationships || {}) },
      placedItems: Array.isArray(data.placedItems) ? data.placedItems : base.placedItems,
      milestones: Array.isArray(data.milestones) ? data.milestones : base.milestones,
      aiHistory: Array.isArray(data.aiHistory) ? data.aiHistory : []
    };
    version = 1;
  }

  // Merge defaults for any missing v1 fields on already-v1 saves
  data = {
    ...base,
    ...data,
    avatar: { ...base.avatar, ...(data.avatar || {}) },
    needs: {
      hunger: clampNum(data.needs?.hunger, 0, 100, base.needs.hunger),
      energy: clampNum(data.needs?.energy, 0, 100, base.needs.energy),
      hygiene: clampNum(data.needs?.hygiene, 0, 100, base.needs.hygiene),
      social: clampNum(data.needs?.social, 0, 100, base.needs.social)
    },
    skills: {
      cooking: Math.floor(clampNum(data.skills?.cooking, 1, 10, base.skills.cooking)),
      hustle: Math.floor(clampNum(data.skills?.hustle, 1, 10, base.skills.hustle)),
      fitness: Math.floor(clampNum(data.skills?.fitness, 1, 10, base.skills.fitness))
    },
    skillXp: {
      cooking: Math.floor(clampNum(data.skillXp?.cooking, 0, 9999, 0)),
      hustle: Math.floor(clampNum(data.skillXp?.hustle, 0, 9999, 0)),
      fitness: Math.floor(clampNum(data.skillXp?.fitness, 0, 9999, 0))
    },
    relationships: { ...base.relationships, ...(data.relationships || {}) },
    day: Math.max(1, Math.floor(clampNum(data.day, 1, 99999, 1))),
    timeMinutes: clampNum(data.timeMinutes, 0, 1439, 480),
    ringgit: Math.round(clampNum(data.ringgit, 0, 9999999, 500)),
    homeTier: Math.floor(clampNum(data.homeTier, 1, 4, 1)),
    pendingParcels: Math.max(0, Math.floor(clampNum(data.pendingParcels, 0, 20, 0))),
    placedItems: Array.isArray(data.placedItems) ? data.placedItems : base.placedItems,
    milestones: Array.isArray(data.milestones) ? data.milestones : base.milestones,
    aiHistory: Array.isArray(data.aiHistory) ? data.aiHistory : []
  };

  // Run any registered sequential forward migrations (e.g., 1 -> 2)
  while (version < targetVersion) {
    const nextVersion = version + 1;
    if (nextVersion === 2) {
      // A full week of grace for existing households, with no retroactive debt.
      data.bills = { ...base.bills, nextDay: data.day + 7 };
      data.household = { ...base.household, ...data.household };
      data.activeArcs = Array.isArray(data.activeArcs) ? data.activeArcs : [];
    }
    const migrator = customMigrations[nextVersion];
    if (typeof migrator === 'function') {
      data = migrator(data);
    }
    data.schemaVersion = nextVersion;
    version = nextVersion;
  }

  if (version >= 2) {
    const b = data.bills;
    data.bills = { nextDay: Math.floor(clampNum(b?.nextDay, data.day + 1, data.day + 7, data.day + 7)) };
    for (const key of ['rent', 'tnb', 'wifi']) {
      data.bills[key] = Math.round(clampNum(b?.[key], 0, 9999999, 0));
    }
    data.household = { ...base.household, ...data.household };
    if (!Array.isArray(data.household.unlocks)) data.household.unlocks = [];
    data.activeArcs = (Array.isArray(data.activeArcs) ? data.activeArcs : []).filter(a =>
      a && typeof a.id === 'string' && Number.isInteger(a.index) && Number.isInteger(a.nextDay) &&
      Array.isArray(a.history) && Number.isInteger(a.choiceIndex));
  }
  return data;
}

function resolveStorage(storage) {
  if (storage) return storage;
  try { return globalThis.localStorage ?? null; } catch { return null; }
}

export function loadSave(storage = null) {
  const store = resolveStorage(storage);
  if (!store) return createDefaultState();
  try {
    const rawText = store.getItem(SAVE_STORAGE_KEY) ?? store.getItem(LEGACY_KEY);
    if (!rawText) return createDefaultState();
    const parsed = JSON.parse(rawText);
    return migrateSave(parsed);
  } catch {
    return createDefaultState();
  }
}

export function persistSave(state, storage = null) {
  const store = resolveStorage(storage);
  if (!store) return false;
  try {
    const sanitized = migrateSave(state);
    store.setItem(SAVE_STORAGE_KEY, JSON.stringify(sanitized));
    return true;
  } catch {
    return false;
  }
}

export function resetSave(storage = null) {
  const store = resolveStorage(storage);
  const fresh = createDefaultState();
  if (store) {
    try {
      store.setItem(SAVE_STORAGE_KEY, JSON.stringify(fresh));
    } catch {
      // ignore storage quota failures
    }
  }
  return fresh;
}

export function exportSaveJson(state) {
  const sanitized = migrateSave(state);
  return JSON.stringify(sanitized, null, 2);
}

export function importSaveJson(jsonString) {
  if (typeof jsonString !== 'string' || !jsonString.trim()) {
    throw new Error('Save file is empty.');
  }
  const parsed = JSON.parse(jsonString);
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error('Invalid save JSON format.');
  }
  if (parsed.schemaVersion !== undefined &&
      (!Number.isInteger(parsed.schemaVersion) || parsed.schemaVersion < 0 ||
       parsed.schemaVersion > CURRENT_SCHEMA_VERSION)) throw new Error('Unsupported save version.');
  if (!Number.isFinite(parsed.day) || !Number.isFinite(parsed.ringgit) ||
      (parsed.placedItems !== undefined && (!Array.isArray(parsed.placedItems) ||
        parsed.placedItems.some(item => !item || typeof item.uid !== 'string' ||
          typeof item.catalogId !== 'string' || !Number.isInteger(item.gx) || !Number.isInteger(item.gz)))) ||
      ['milestones','aiHistory'].some(k => parsed[k] !== undefined &&
        (!Array.isArray(parsed[k]) || parsed[k].some(row => !row)))) {
    throw new Error('Choose a Kehidupan MY save exported from Settings.');
  }
  return migrateSave(parsed);
}

// Device-local recovery slot. Keep it outside the game schema and never copy
// the settings store. A failed write must leave the current game untouched.
const PRE_IMPORT = 'kehidupan_my_before_import';

export function previousSave(storage = null) {
  try {
    const raw = resolveStorage(storage)?.getItem(PRE_IMPORT);
    return raw ? importSaveJson(raw) : null;
  } catch { return null; }
}

export function storeImport(current, candidate, storage = null) {
  const store = resolveStorage(storage);
  if (!store) throw new Error('Browser storage unavailable. Your current game is unchanged.');
  const next = importSaveJson(exportSaveJson(candidate));
  store.setItem(PRE_IMPORT, exportSaveJson(current));
  if (!persistSave(next,store)) throw new Error('Could not store the new game. Free up space and try again.');
  return next;
}

export function getGeminiConfig(storage = null) {
  const store = resolveStorage(storage);
  if (!store) {
    return { apiKey: '', model: DEFAULT_GEMINI_MODEL };
  }
  return {
    apiKey: (store.getItem(GEMINI_KEY_STORAGE) || '').trim(),
    model: (store.getItem(GEMINI_MODEL_STORAGE) || DEFAULT_GEMINI_MODEL).trim() || DEFAULT_GEMINI_MODEL
  };
}

export function setGeminiConfig({ apiKey, model }, storage = null) {
  const store = resolveStorage(storage);
  if (!store) return false;
  try {
    const cleanedKey = typeof apiKey === 'string' ? apiKey.trim() : '';
    const cleanedModel = typeof model === 'string' && model.trim() ? model.trim() : DEFAULT_GEMINI_MODEL;
    if (cleanedKey) {
      store.setItem(GEMINI_KEY_STORAGE, cleanedKey);
    } else {
      store.removeItem(GEMINI_KEY_STORAGE);
    }
    store.setItem(GEMINI_MODEL_STORAGE, cleanedModel);
    return true;
  } catch {
    return false;
  }
}

export function clearGeminiKey(storage = null) {
  const store = resolveStorage(storage);
  if (!store) return false;
  try {
    store.removeItem(GEMINI_KEY_STORAGE);
    return true;
  } catch {
    return false;
  }
}
