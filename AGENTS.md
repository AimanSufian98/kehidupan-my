# Kehidupan MY — Project Rules, Module Boundaries & Extension Guide

## Core Architecture Principles
- **Zero-Build Runtime**: Pure browser ES modules (`type="module"`) with a Three.js CDN import map in `index.html`. Do not add `package.json`, `npm install`, or bundlers.
- **Data-Driven Registries**: Never hardcode character presets, furniture, careers, daily activities, or baseline events in JS. All expandable content lives in `data/*.json`:
  - `data/characters.json` — Skin tones, hairstyles, tudung/headwear, eyewear, outfits, and NPCs.
  - `data/catalog.json` — 4 Home Tiers + Build/Buy furniture with grid sizes, costs, and interactions.
  - `data/careers.json` — Careers & side hustles, skill gates, pay, and rain surge bonuses.
  - `data/activities.json` — Daily Malaysian rituals (Nasi Lemak, Oat Milk Matcha, 8 PM Pickleball, Weekend 5K, Parcels, Cats).
  - `data/events.json` — Seasonal calendar (Pasar Malam, Hari Raya, Deepavali, CNY), curated offline dilemmas, and fallback NPC banter.
- **Versioned Saves (`schemaVersion: 1`)**: Always preserve forward-compatible migrations in `src/save_system.js`. When bumping `CURRENT_SCHEMA_VERSION`, add a sequential migrator inside `migrateSave()` so older `localStorage` or exported JSON saves upgrade cleanly.
- **Gemini API Safety**: Never hardcode API keys in source or include them in exported save files. Store the user's key exclusively in `localStorage["kehidupan_my_gemini_key"]` via the Settings modal and always fall back cleanly to `data/events.json` when offline, unset, or invalid.

## Module Boundaries
- `src/sim_engine.js` — Pure, DOM-free simulation state machine (time/weather/calendar, need decay, skills XP, RM economy, careers, activities, Home Tier upgrades, furniture placement, event choice resolution).
- `src/save_system.js` — DOM-optional persistence, schema migration, JSON Export/Import, and isolated Gemini config storage.
- `src/gemini_director.js` — Gemini REST client (`responseMimeType: "application/json"`), strict JSON parser & delta clamper (`parseGeminiEvent`, `parseGeminiDialogue`), and offline fallback selector.
- `src/character_builder.js` — Procedural low-poly articulated Three.js character & tudung/outfit builder consuming `data/characters.json`.
- `src/home_builder.js` — Dynamic 4-tier cutaway home geometry + snap-grid furniture renderer & build-mode ghost preview.
- `src/world.js` — Klang Valley Taman & Shoplot Strip diorama, roaming cats, 4:00 PM tropical rainstorm particles/lighting, and seasonal decor.
- `src/hud.js` — Sims-style HUD, Character Creator, Build/Careers/Rituals/Neighbours drawers, Event & Settings modals.
- `src/main.js` — App bootstrap, Three.js WebGLRenderer (`dpr <= 2`), OrbitControls, raycast router, and simulation tick loop.

## Gemini JSON Contract
- **Life Event**: `{ id, title, description, tag, choices: [{ label, outcomeText, effects: { ringgit, needs, skills, relationships, milestone? } }] }`.
- **Neighbour Dialogue**: `{ npcId, line, mood, relationshipDelta }`.
- All numeric deltas are strictly clamped in `src/gemini_director.js` (`ringgit: [-300, 500]`, `needs: [-40, 40]`, `skills: [0, 35]`, `relationships: [-15, 20]`).

## How to Add New Content Safely
1. **New Furniture / Home Decor**: Add an entry to `data/catalog.json` (`items[]`) using an existing `meshType` (or add a new geometry case in `HomeBuilder.createFurnitureMesh()`).
2. **New Career or Activity**: Add an entry to `data/careers.json` or `data/activities.json` pointing to a valid `WORLD_HUBS` key.
3. **New Character Preset / NPC**: Add to `data/characters.json` (`outfits[]`, `hairStyles[]`, or `npcs[]`).
4. **New Festival or Event**: Add to `data/events.json` (`calendar[]` or `events[]`) and optionally add a seasonal 3D group in `TamanWorld.buildSeasonalDecor()`.

## Verification Checklist
1. `node --test tests/sim_engine.test.mjs` — All unit tests pass.
2. Serve locally (`python3 -m http.server`) and verify in `/browser` with zero console errors, interactive HUD/3D state updates, Settings API key save, and persistence across page reload.
