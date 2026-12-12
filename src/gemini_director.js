/**
 * Gemini API Storyteller ("Grows With You" Engine) for Kehidupan MY.
 * - Uses user-supplied API key stored in localStorage (never hardcoded).
 * - Generates strict JSON Malaysian life dilemmas and living neighbour banter.
 * - Sanitizes & clamps all LLM deltas so malformed outputs never break game state.
 * - Falls back seamlessly to data/events.json whenever offline, unset, or invalid.
 */

import { DEFAULT_GEMINI_MODEL, getGeminiConfig } from './save_system.js';

function clampRange(value, min, max) {
  const n = Number(value);
  if (!Number.isFinite(n)) return 0;
  return Math.round(Math.max(min, Math.min(max, n)));
}

function stripJsonFences(text) {
  if (typeof text !== 'string') return '';
  return text
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();
}

/**
 * Parses and strictly validates/clamps a Gemini life event JSON response.
 */
export function parseGeminiEvent(rawInput) {
  let obj = rawInput;
  if (typeof rawInput === 'string') {
    const cleaned = stripJsonFences(rawInput);
    obj = JSON.parse(cleaned);
  }
  if (!obj || typeof obj !== 'object' || Array.isArray(obj)) {
    throw new Error('Event payload must be a JSON object.');
  }

  const title = typeof obj.title === 'string' ? obj.title.trim().slice(0, 72) : '';
  const description = typeof obj.description === 'string' ? obj.description.trim().slice(0, 280) : '';
  if (!title || !description) {
    throw new Error('Event missing title or description.');
  }
  if (!Array.isArray(obj.choices) || obj.choices.length < 2) {
    throw new Error('Event must include at least 2 choices.');
  }

  const allowedTags = new Set(['daily', 'hustle', 'lepak', 'weather', 'festive', 'neighbour']);
  const tag = allowedTags.has(obj.tag) ? obj.tag : 'daily';

  const choices = obj.choices.slice(0, 3).map((ch, idx) => {
    const label = typeof ch?.label === 'string' && ch.label.trim() ? ch.label.trim().slice(0, 60) : `Option ${idx + 1}`;
    const outcomeText =
      typeof ch?.outcomeText === 'string' && ch.outcomeText.trim()
        ? ch.outcomeText.trim().slice(0, 180)
        : 'Another memorable Klang Valley moment.';
    const rawEff = ch?.effects && typeof ch.effects === 'object' ? ch.effects : {};

    const needs = {};
    for (const k of ['hunger', 'energy', 'hygiene', 'social']) {
      if (rawEff.needs && rawEff.needs[k] !== undefined) {
        const v = clampRange(rawEff.needs[k], -40, 40);
        if (v !== 0) needs[k] = v;
      }
    }

    const skills = {};
    const rawSkills = rawEff.skills || rawEff.skillXp || {};
    for (const k of ['cooking', 'hustle', 'fitness']) {
      if (rawSkills[k] !== undefined) {
        const v = clampRange(rawSkills[k], 0, 35);
        if (v > 0) skills[k] = v;
      }
    }

    const relationships = {};
    if (rawEff.relationships && typeof rawEff.relationships === 'object') {
      for (const [npcId, val] of Object.entries(rawEff.relationships)) {
        const v = clampRange(val, -15, 20);
        if (v !== 0) relationships[npcId] = v;
      }
    }

    const effects = {
      ringgit: clampRange(rawEff.ringgit || 0, -300, 500),
      needs,
      skills,
      relationships
    };
    if (typeof rawEff.milestone === 'string' && rawEff.milestone.trim()) {
      effects.milestone = rawEff.milestone.trim().slice(0, 80);
    }

    return { label, outcomeText, effects };
  });

  return {
    id: typeof obj.id === 'string' && obj.id.trim() ? obj.id.trim().slice(0, 48) : `gemini_evt_${Date.now()}`,
    title,
    description,
    tag,
    choices,
    source: 'gemini'
  };
}

/**
 * Parses and validates a Gemini neighbour dialogue JSON response.
 */
export function parseGeminiDialogue(rawInput, fallbackNpcId = 'pak_din') {
  let obj = rawInput;
  if (typeof rawInput === 'string') {
    obj = JSON.parse(stripJsonFences(rawInput));
  }
  if (!obj || typeof obj !== 'object' || Array.isArray(obj)) {
    throw new Error('Dialogue payload must be a JSON object.');
  }
  const line = typeof obj.line === 'string' ? obj.line.trim().slice(0, 240) : '';
  if (!line) {
    throw new Error('Dialogue missing line.');
  }
  const allowedMoods = new Set(['warm', 'playful', 'proud', 'sympathetic']);
  return {
    npcId: typeof obj.npcId === 'string' && obj.npcId.trim() ? obj.npcId.trim() : fallbackNpcId,
    line,
    mood: allowedMoods.has(obj.mood) ? obj.mood : 'warm',
    relationshipDelta: clampRange(obj.relationshipDelta ?? 4, 1, 10),
    source: 'gemini'
  };
}

export function selectFallbackEvent(state, eventsRegistry) {
  const pool = Array.isArray(eventsRegistry?.events) ? eventsRegistry.events : [];
  if (pool.length === 0) {
    return {
      id: 'fallback_kopi',
      title: 'Taman Kopi Break',
      description: 'The afternoon sun glows over the shoplots. Time for a quick breather.',
      tag: 'daily',
      source: 'fallback',
      choices: [
        {
          label: 'Grab Iced Kopi (-RM 5)',
          outcomeText: 'Instant caffeine boost!',
          effects: { ringgit: -5, needs: { energy: 18, social: 8 }, skills: {}, relationships: {} }
        },
        {
          label: 'Stretch & Hydrate (Free)',
          outcomeText: 'Feeling fresh and ready to hustle.',
          effects: { ringgit: 0, needs: { energy: 10, hygiene: 6 }, skills: { fitness: 6 }, relationships: {} }
        }
      ]
    };
  }

  // Prefer weather or festive match if relevant
  let candidates = pool;
  if (state?.weather === 'tropical_rain') {
    const weatherMatches = pool.filter((e) => e.tag === 'weather');
    if (weatherMatches.length) candidates = weatherMatches;
  } else if (state?.seasonEvent) {
    const festiveMatches = pool.filter((e) => e.tag === 'festive');
    if (festiveMatches.length) candidates = festiveMatches;
  }

  const idx = Math.abs((state?.day || 1) + (state?.aiHistory?.length || 0)) % candidates.length;
  return { ...JSON.parse(JSON.stringify(candidates[idx])), source: 'fallback' };
}

export function selectFallbackDialogue(npcId, state, eventsRegistry) {
  const map = eventsRegistry?.fallbackDialogue || {};
  const lines = Array.isArray(map[npcId]) && map[npcId].length
    ? map[npcId]
    : ['Hey neighbour! Cozy day in the Taman lah.'];
  const idx = ((state?.day || 1) + Math.floor((state?.timeMinutes || 0) / 120)) % lines.length;
  return {
    npcId,
    line: lines[idx],
    mood: 'warm',
    relationshipDelta: 4,
    source: 'fallback'
  };
}

async function callGeminiJson({ apiKey, model, prompt, fetchFn = globalThis.fetch }) {
  if (!apiKey) {
    throw new Error('No Gemini API key configured.');
  }
  if (typeof fetchFn !== 'function') {
    throw new Error('Fetch API is unavailable.');
  }

  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
    model || DEFAULT_GEMINI_MODEL
  )}:generateContent?key=${encodeURIComponent(apiKey)}`;

  const res = await fetchFn(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      contents: [{ role: 'user', parts: [{ text: prompt }] }],
      generationConfig: {
        temperature: 0.85,
        responseMimeType: 'application/json'
      }
    })
  });

  if (!res.ok) {
    const detail = await res.text().catch(() => '');
    throw new Error(`Gemini HTTP ${res.status}: ${detail.slice(0, 120)}`);
  }

  const payload = await res.json();
  const text = payload?.candidates?.[0]?.content?.parts?.[0]?.text;
  if (!text) {
    throw new Error('Empty Gemini response text.');
  }
  return text;
}

export class GeminiDirector {
  constructor(eventsRegistry, { storage = null, fetchFn = null } = {}) {
    this.eventsRegistry = eventsRegistry || { events: [], fallbackDialogue: {} };
    this.storage = storage;
    this.fetchFn = fetchFn || (typeof globalThis.fetch === 'function' ? globalThis.fetch.bind(globalThis) : null);
  }

  getConfig() {
    return getGeminiConfig(this.storage);
  }

  hasApiKey() {
    return Boolean(this.getConfig().apiKey);
  }

  async generateLifeEvent(state, homeTierName = 'Bilik Sewa') {
    const { apiKey, model } = this.getConfig();
    if (!apiKey) {
      return selectFallbackEvent(state, this.eventsRegistry);
    }

    const recentMilestones = (state.milestones || []).slice(0, 4).map((m) => `Day ${m.day}: ${m.title}`);
    const prompt = [
      'You are the Storyteller Engine for "Kehidupan MY", a cozy Malaysian life-sim set in a Klang Valley Taman (PJ/KL).',
      'Generate ONE culturally authentic, grounded Malaysian life event or dilemma tailored to the player state below.',
      `Player State: Day ${state.day}, Home Tier: ${homeTierName}, Balance: RM ${state.ringgit}, Weather: ${state.weather}, Festival: ${state.seasonEvent || 'none'}, Skills: ${JSON.stringify(state.skills)}, Relationships: ${JSON.stringify(state.relationships)}, Recent Milestones: ${JSON.stringify(recentMilestones)}.`,
      'Keep English crisp with light, natural Malaysian touches (e.g., Mamak, Kopitiam, Tapau, kurang manis, 8 PM pickleball, 4 PM rainstorm, Pelita, Guardhouse parcel).',
      'Return STRICT JSON ONLY with this exact schema:',
      '{"id":"string","title":"<=60 chars","description":"<=220 chars","tag":"daily|hustle|lepak|weather|festive|neighbour","choices":[{"label":"<=48 chars","outcomeText":"<=150 chars","effects":{"ringgit":0,"needs":{"hunger":0,"energy":0,"hygiene":0,"social":0},"skills":{"cooking":0,"hustle":0,"fitness":0},"relationships":{"pak_din":0},"milestone":"optional short string"}}]}',
      'Provide 2 or 3 distinct choices with realistic Malaysian RM amounts (-150 to +250).'
    ].join('\n');

    try {
      const rawText = await callGeminiJson({
        apiKey,
        model,
        prompt,
        fetchFn: this.fetchFn
      });
      return parseGeminiEvent(rawText);
    } catch {
      return selectFallbackEvent(state, this.eventsRegistry);
    }
  }

  async generateNeighbourDialogue(npc, state, homeTierName = 'Bilik Sewa') {
    const { apiKey, model } = this.getConfig();
    if (!apiKey) {
      return selectFallbackDialogue(npc.id, state, this.eventsRegistry);
    }

    const recentMilestones = (state.milestones || []).slice(0, 3).map((m) => m.title);
    const relScore = state.relationships?.[npc.id] ?? 25;
    const prompt = [
      `You are roleplaying ${npc.name} (${npc.role}) in "Kehidupan MY", a cozy Klang Valley Malaysian life-sim.`,
      `Character bio: ${npc.bio}`,
      `Context: Player ${state.avatar?.name || 'Neighbour'} is on Day ${state.day}, lives in ${homeTierName}, RM ${state.ringgit}, weather is ${state.weather}, festival is ${state.seasonEvent || 'none'}, relationship score ${relScore}/100, recent milestones: ${JSON.stringify(recentMilestones)}.`,
      'Write 1-2 short, warm, natural Malaysian-English banter sentences referencing the player context or recent milestones.',
      'Return STRICT JSON ONLY: {"npcId":"' + npc.id + '","line":"string","mood":"warm|playful|proud|sympathetic","relationshipDelta":5}'
    ].join('\n');

    try {
      const rawText = await callGeminiJson({
        apiKey,
        model,
        prompt,
        fetchFn: this.fetchFn
      });
      return parseGeminiDialogue(rawText, npc.id);
    } catch {
      return selectFallbackDialogue(npc.id, state, this.eventsRegistry);
    }
  }

  async testConnection(apiKeyOverride = null, modelOverride = null) {
    const cfg = this.getConfig();
    const apiKey = (apiKeyOverride ?? cfg.apiKey).trim();
    const model = (modelOverride ?? cfg.model).trim() || DEFAULT_GEMINI_MODEL;
    if (!apiKey) {
      return { ok: false, message: 'Enter a Gemini API key first.' };
    }
    try {
      const raw = await callGeminiJson({
        apiKey,
        model,
        prompt: 'Return STRICT JSON ONLY: {"status":"ok","greeting":"Selamat datang ke Kehidupan MY!"}',
        fetchFn: this.fetchFn
      });
      const parsed = JSON.parse(stripJsonFences(raw));
      return {
        ok: true,
        message: parsed.greeting || 'Gemini Storyteller connected!'
      };
    } catch (err) {
      return {
        ok: false,
        message: `Connection failed (${err.message}). Game will use offline events cleanly.`
      };
    }
  }
}
