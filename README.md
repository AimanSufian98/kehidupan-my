# Kehidupan MY 🇲🇾

A playable, low-poly 3D Malaysian-style **Sims / Game of Life** browser simulation built with pure ES modules and a Three.js CDN import map (**no bundler or `npm install` required**), featuring an optional **Gemini API Storyteller** engine so the game dynamically grows with you.

**Play Live:** https://aimansufian98.github.io/kehidupan-my/

---

## Highlights (V1)
- **Living Klang Valley Taman & Shoplot Strip**: Corner Mamak, marble-top Kopitiam, upstairs Matcha/Specialty Coffee bar, covered 8 PM indoor Pickleball court, Guardhouse pondok with Shopee/Lazada parcel pickups, Taman 5K jogging loop, and roaming Oyen & Tomyam neighbourhood cats.
- **Authentic Malaysian Character Creator**: 5 diverse skin tones, hairstyles, Tudung Bawal / Tudung Shawl / Sport Hijab / Kopiah presets, eyewear, and PJ/KL Casual, Smart-Casual, Sportswear & Festive outfits.
- **4 Escalating Home Tiers**: Start in a `Bilik Sewa` with RM 500 → upgrade to `Rumah Kampung` (wooden stilts) → `Rumah Teres` (2-storey link house with autogate & car porch) → `Modern Condo` (minimalist oak interior, wet kitchen & balcony), with snap-grid furniture placement.
- **Malaysian Daily Rituals & Atmosphere**: Ringgit careers & hustles (`Delivery Rider` with 4 PM rain surge, `Barista`, `Freelance Marketer`, `Kopitiam Owner`), Tapau Nasi Lemak, *Less Sugar + Oat Milk* Matcha runs, 8 PM Pickleball bookings, weekend 5K runs, a dramatic **4:00 PM tropical rainstorm cycle**, and rotating seasonal events (Pasar Malam, Hari Raya, Deepavali, CNY).
- **Optional Gemini API Storyteller (`src/gemini_director.js`)**: Paste your Google AI Studio API key inside the in-game **Settings** modal (stored safely in browser `localStorage`, never hardcoded or exported) for dynamic Malaysian life dilemmas and living neighbour banter—with 100% seamless offline fallback to `data/events.json`.
- **Extensible & Save-Safe**: All characters, furniture, careers, activities, and baseline events load from `data/*.json`, backed by versioned `localStorage` persistence (`schemaVersion: 1`) + JSON Export/Import.

---

## Quick Local Run & Tests

```bash
# Run unit tests (Node 20+)
node --test tests/sim_engine.test.mjs

# Serve locally (zero build step)
python3 -m http.server 8765
```

Open `http://localhost:8765` in any modern browser. See [AGENTS.md](./AGENTS.md) for module boundaries, the Gemini JSON contract, and how to expand content safely without breaking saves.
