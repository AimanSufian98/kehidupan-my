# Kehidupan MY 🇲🇾

A Malaysian life simulation set in a Klang Valley taman. The game runs directly in the browser with ES modules, five JSON registries and Three.js r170. No install or build step is needed.

## Start here

The clock opens paused on each load and import. Tap **Playbook** to see how much you can spend after outstanding bills and one upcoming week at the current rate. Select a parcel pickup or shift to start immediately, tap the ground to walk or press **1x** to resume time.

Tap **Interiors** to pause and inspect the room. In Bilik Sewa, choose Lounge, Kitchen or Bath. **Done** returns to the cutaway. The kitchen and shower sit beyond the original 4×4 grid. Use them in the regular Home view. The rug and fittings are part of the building, separate from the saved furniture list.

## Playing on a phone

Swipe the camera row to find locations and the room tour. Drag the Taman to orbit, pinch to zoom and tap the ground to walk. Tap the pencil beside your balance to preview an outfit. The chevron hides or shows needs and skills. Audio starts after a gesture. The speaker and volume controls remember the device preference.

In **Build**, choose an item, tap a tile, rotate the preview and tap **Confirm**. A red tile indicates a blocked placement. Tap furniture in the room or select **Build → My furniture** to use, move or sell it. Moving is free. Selling returns 70% of the catalogue price rounded to the nearest RM. With a mouse, click to place, press R to rotate or Esc to cancel.

### Saves and daily life

When a V2 save is absent, the game reads the V1 save on the same origin. New saves go to a separate V2 slot. Settings previews imports and keeps one previous game for recovery. Reset also replaces that recovery slot. To switch sites or devices, use **Settings → Export Save JSON** on the [original game](https://aimansufian98.github.io/kehidupan-my/), then **Settings → Import Save JSON** here. Export your current game first if you want to keep both. Saves exclude the Gemini key. The game saves after changes, periodically and on backgrounding.

- Weekly bills start seven in-game days after moving in or upgrading a V1 save. Tap **Bil** for rent, TNB and Wi-Fi. Unpaid balances carry over. **Rituals** includes free food and rest if you are too hungry or tired to work.
- Tap a Pasar Malam stall to order. Visit during Ramadan and Raya for seasonal activities. Open **Neighbours → Gerai** to begin a three-day story. Decisions carry into later chapters.
- From Rumah Teres onwards, **Neighbours** lets you adopt Oyen for RM 60 or share rent with a roommate (30 friendship) or partner (55).
- The catalogue has 34 furnishings. There are 26 offline dilemmas, timed activities and daily routines for five neighbours.

### Runtime and optional Storyteller

The repository edition needs internet access to fetch Three.js. A standalone export with embedded libraries runs offline. WebGL 2 provides full lighting and shadows. A lower-resolution software renderer draws the same scene on devices without WebGL 2, with simpler shading and a lower frame rate.

Story and dialogue work without a key. Enabling Gemini in Settings sends relevant game context, such as relationships, milestones or earlier chapter choices, to Google. Use a restricted key on a trusted device. The key stays in browser storage and is sent to Google for requests. Invalid or unavailable responses fall back to local content.

An optional visitor endpoint for single events is provided in [worker/story.js](worker/story.js). Deploy separately as a Cloudflare module Worker with the exact game origin in `GAME_ORIGIN`, the server-side `GEMINI_KEY` secret, a rate limiter binding named `LIMITER` and optionally `MODEL`. Set provider quotas before enabling it. Add a `story-worker` meta element to the game's head with the HTTPS endpoint as its content. It is disabled by default. The visitor request contains only day, tier and weather.

## Taman & KL Concrete Jungle Highlights (V3)

- **360° Kuala Lumpur Concrete Jungle Skyline (`src/kl_skyline.js`)**: Look up from your street or switch to **KL Skyline** / **Street** follow cam to view **Petronas Twin Towers**, **Merdeka 118**, **Menara KL** on Bukit Nanas, **Exchange 106 (TRX)**, 110+ glowing city towers, an animated **Rapid KL LRT viaduct train**, and moving highway flyover traffic beneath a dynamic equatorial sky dome.
- **GTA III / Sims 2-Style Sculpted Animated Characters (`src/character_builder.js`, `src/face_textures.js`)**: Sculpted low-poly 3D heads with nose bridge, ears, and elbow/knee articulation paired with painted Malaysian UV face textures featuring real-time blinking eyelids, mood-reactive brows, talking/eating mouths, 5 face presets, facial hair options, hairstyles, Tudung Bawal/Shawl/Sport Hijab/Kopiah, eyewear, and everyday/festive outfits.
- **Living Klang Valley Taman & Shoplot Strip**: Corner Mamak, marble-top Kopitiam, upstairs Matcha/Specialty Coffee bar, Pasar Malam lane, covered 8 PM indoor Pickleball court, Guardhouse pondok with Shopee/Lazada parcel pickups, Taman 5K jogging loop, and roaming Oyen & Tomyam neighbourhood cats.
- **4 Escalating Home Tiers**: Start in a `Bilik Sewa` with RM 500 → upgrade to `Rumah Kampung` (wooden stilts) → `Rumah Teres` (2-storey link house with autogate & car porch) → `Modern Condo` (minimalist oak interior, wet kitchen & balcony), with snap-grid furniture placement and close-up **Interiors** room tour.
- **Malaysian Daily Rituals & Atmosphere**: Ringgit careers & hustles (`Delivery Rider` with 4 PM rain surge, `Barista`, `Freelance Marketer`, `Kopitiam Owner`), Tapau Nasi Lemak, *Less Sugar + Oat Milk* Matcha runs, 8 PM Pickleball bookings, weekend 5K runs, a dramatic **4:00 PM tropical rainstorm cycle**, and rotating seasonal events (Pasar Malam, Hari Raya, Deepavali, CNY).
- **Optional Gemini API Storyteller (`src/gemini_director.js`)**: Paste your Google AI Studio API key inside the in-game **Settings** modal for extra Malaysian life dilemmas and neighbour banter.
- **Extensible & Save-Safe**: All characters, furniture, careers, activities, and baseline events load from `data/*.json`, backed by versioned `localStorage` persistence (`schemaVersion: 2`) + JSON Export/Import.

---

## Quick Local Run & Tests

```bash
# Run unit tests (Node 22.7+)
node --test tests/sim_engine.test.mjs

# Serve locally (zero build step)
python3 -m http.server 8765
```

Open `http://localhost:8765` in any modern browser. See [AGENTS.md](./AGENTS.md) for module boundaries, the Gemini JSON contract, and how to expand content safely without breaking saves.
