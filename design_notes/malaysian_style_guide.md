# Malaysian Style Guide — Kehidupan MY

> **Research Source Note:** Live interactive sign-in to `https://photos.google.com` is not supported inside this remote sandbox browser, and the connected Google Drive folder `Kehidupan MY/reference_photos` is currently empty. This baseline style guide synthesizes authentic Klang Valley / Petaling Jaya everyday Malaysian visual references (fashion, multicultural diversity, tropical lighting, and suburban architecture) strictly as original, stylized low-poly 3D presets and colour palettes. If reference photos are later added to `Kehidupan MY/reference_photos` (Drive) or uploaded in chat, this guide and `data/characters.json` can be tuned directly—still never copying raw photos, personal names, or identifiable likenesses into the codebase.

---

## 1. Authentic Malaysian Character Presets (`data/characters.json`)

All characters share a cohesive, warm low-poly articulated proportion (~1.72m human scale, clean flat/beveled geometry with matte cloth roughness `0.78–0.88` and subtle skin warmth `0.55–0.65`) designed to read clearly from both isometric Taman camera height and close-up Character Creator framing.

### 1.1 Diverse Skin Tone Palette
| Preset ID | Display Label | Base Hex | Shadow/Warmth Note |
| :--- | :--- | :--- | :--- |
| `fair_ivory` | Fair Ivory | `#F3D7C3` | Soft warm peach undertone |
| `warm_beige` | Warm Beige | `#E5BC9B` | Sunlit golden-neutral undertone |
| `sawo_matang` | Sawo Matang | `#C89268` | Classic warm Malaysian golden-tan |
| `rich_caramel` | Rich Caramel | `#A66E49` | Warm amber-brown |
| `deep_bronze` | Deep Bronze | `#784A32` | Rich espresso-bronze with warm rim |

### 1.2 Hairstyles, Tudung / Hijab & Headwear
| Preset ID | Category | Visual Silhouette (Low-Poly 3D) | Default Colour Options |
| :--- | :--- | :--- | :--- |
| `tapered_fade` | Hair | Short cropped sides, textured lifted crown | Jet Black `#1D1B1A`, Espresso `#3B2A22`, Warm Ash `#5A4A42` |
| `side_part_crop` | Hair | Neat KL smart-casual swept side part | Jet Black, Dark Brown |
| `layered_bob` | Hair | Chin-to-shoulder angled bob framing cheeks | Jet Black, Chestnut `#4A2E20`, Soft Auburn `#6B3B2A` |
| `high_ponytail` | Hair | Swept crown with energetic trailing ponytail | Jet Black, Dark Brown |
| `curly_volume` | Hair | Rounded sculpted multi-cluster curls | Jet Black, Espresso |
| `tudung_bawal` | Tudung | Classic folded square bawal silhouette draped neatly over chest | Dusty Rose `#C98C8E`, Sage `#7E9A84`, Cream `#EAE0D0`, Navy `#2B3B54` |
| `tudung_shawl` | Tudung | Asymmetric layered shawl wrap with trailing shoulder fold | Sand `#D2B79B`, Mocha `#7D5D4B`, Olive `#5B6B4F`, Terracotta `#B55D43` |
| `sport_hijab` | Tudung | Streamlined tucked athletic hijab for pickleball & 5K runs | Charcoal `#2F3338`, Slate Teal `#3D6E75`, Off-White `#ECEAE4` |
| `songkok_kopiah` | Headwear | Velvet songkok or rounded white/cream kopiah (Pak Din / Raya) | Black Velvet `#1E1E22`, White `#F2EFE9` |

### 1.3 Eyewear & Everyday Accessories
- `none`: Bare face
- `wire_round`: Thin gold/silver circular wire-frame glasses (cafe/creative vibe)
- `acetate_black`: Matte black rectangular frames (everyday office/student look)
- `tinted_shades`: Warm amber/dark UV sunglasses (for sunny taman walks)
- Optional prop accents per outfit: canvas tote bag, lanyard badge, smartwatch strap, or pickleball paddle in hand during court sessions.

### 1.4 Everyday & Festive Outfit Presets
| Preset ID | Category | Top & Layering | Bottoms & Footwear | Palette Accent |
| :--- | :--- | :--- | :--- | :--- |
| `pj_casual_sage` | PJ/KL Everyday Casual | Boxy oversized sage tee (Uniqlo-inspired) | Relaxed charcoal tapered trousers + off-white sneakers | `#7F9A83` / `#33383F` / `#F2EFEA` |
| `kl_casual_cream` | PJ/KL Everyday Casual | Off-white tee + open slate-blue overshirt | Khaki wide-leg pants + casual slip-ons | `#F4EFE6` / `#4D6682` / `#BFA98B` |
| `modest_casual_mocha` | PJ/KL Everyday Casual | Long-sleeve mocha knit blouse / cardigan | Flowing cream pleated skirt/trousers + beige flats | `#8C6A56` / `#EFE7DA` |
| `smart_casual_linen` | Smart-Casual / Cafe | Rolled-sleeve oatmeal linen button-down | Navy ankle chinos + brown minimalist loafers | `#DFD3C1` / `#28374E` / `#6E4B34` |
| `smart_casual_teal` | Smart-Casual / Cafe | Tailored teal mandarin-collar tunic/blouse | Dark slate trousers + white court sneakers | `#2E6F73` / `#2E343B` |
| `sport_pickleball` | Sportswear | Breathable coral/cobalt dri-fit jersey | Dark athletic shorts or track pants + bright running shoes | `#E0634F` / `#24303C` / `#F2C94C` |
| `sport_marathon` | Sportswear | Neon-mint 5K finisher singlet/tee + bib stripe | Navy running shorts/leggings + high-visibility trainers | `#4AC29A` / `#1E2C42` |
| `festive_raya_emerald` | Festive (Hari Raya) | Emerald Baju Melayu + gold woven sampin (or Baju Kurung) | Matching emerald trousers/kain + dark sandals | `#1F6B4E` / `#D6A84F` |
| `festive_cny_crimson` | Festive (CNY) | Crimson satin Mandarin top / Cheongsam with gold frog-button accent | Charcoal/crimson bottoms + warm flats | `#B8292F` / `#E5B853` |
| `festive_deepavali_royal` | Festive (Deepavali) | Royal peacock-blue / saffron Kurta or draped saree-inspired tunic | Cream/gold trim bottoms + festive footwear | `#2B4B9E` / `#E89A2C` |

### 1.5 Core Neighbour Archetypes
- **Pak Din** (Kopitiam regular & taman veteran): `sawo_matang` skin, white kopiah (`songkok_kopiah`), wire-frame glasses, relaxed striped/batik-inspired collared shirt, dark slacks, warm uncle energy.
- **Mei Ling** (Upstairs matcha bar creative & pickleball buddy): `fair_ivory` skin, `layered_bob`, `wire_round` glasses, `smart_casual_linen` / `sport_pickleball` palette, upbeat Manglish banter.
- **Priya** (Tech marketer & weekend 5K runner): `rich_caramel` skin, `high_ponytail`, `smart_casual_teal` / `sport_marathon`, sharp hustle advice & friendly competitiveness.
- **Dynamic Friends** (unlockable/rotating taman visitors): e.g., **Aina** (`tudung_shawl` + `modest_casual_mocha`), **Hakim** (`tapered_fade` + `pj_casual_sage`), **Kevin** (`side_part_crop` + `acetate_black` + `kl_casual_cream`).

---

## 2. Klang Valley Environmental Palettes & Tropical Lighting

### 2.1 Time-of-Day & 4:00 PM Monsoon Lighting Cycle
| Phase | In-Game Clock | Sky Top / Horizon | Directional Sun / Light | Atmosphere & Visual Cues |
| :--- | :--- | :--- | :--- | :--- |
| **Morning Fresh** | 06:30 – 10:59 | `#6EB5E8` → `#DFF2FF` | Warm crisp `#FFF3D6` (intensity `1.35`) | Long soft morning shadows, light dew haze, bright nasi lemak steam vibe |
| **Equatorial Midday** | 11:00 – 15:44 | `#4A9CE0` → `#CBE7FB` | High overhead `#FFF9EB` (intensity `1.65`) | Saturated foliage greens, strong midday shadows, warm bounce from asphalt |
| **4:00 PM Tropical Storm** | 15:45 – 17:44 | `#334357` → `#697B8E` | Muted cool slate `#9DB5CC` (intensity `0.55`) | Dramatic slanted rain particles, darkened glossy asphalt/roofs, periodic brief lightning flash, cozy indoor lamp glow turns on early |
| **Golden Evening** | 17:45 – 19:29 | `#4E6796` → `#FF9B54` | Low amber `#FFAE63` (intensity `1.15`) | Signature post-rain KL pink-amber sky, crisp warm rim highlights on shophouses & trees |
| **Taman Night** | 19:30 – 06:29 | `#111A2E` → `#23334F` | Cool moonlight `#7C9AC4` (intensity `0.35`) | Warm sodium streetlamps (`#FFB76B`), bright cool-white mamak canopy tubes (`#E4F4FF`), glowing 8 PM pickleball court floodlights, warm cafe windows & festive pelita glow |

### 2.2 Architectural Material & Colour Guide

#### Home Tiers
1. **Tier 1 — Bilik Sewa (Rented Room, RM 500 start)**
   - Walls: Warm off-white plaster `#EFE9DC`, accent lime-cream trim `#DCD3C0`
   - Floor: Gloss-muted ceramic square tiles `#CFC7B8`
   - Details: White burglar-bar window grille, overhead 3-blade ceiling fan, simple wooden study table, single bed/tilam, extension cord vibe.
2. **Tier 2 — Rumah Kampung (Wooden Stilt House)**
   - Structure: Weathered meranti/chengal timber planks `#8C5E3C` & dark hardwood stilts `#5C3B24` on concrete footings `#9E9A93`
   - Roof: Pitched corrugated zinc / zinc-oxide `#77858D` with timber fascia trim `#E8DFC8`
   - Details: Wooden front staircase (tangga), raised serambi veranda with slatted railings, louvre wooden shutters (tingkap nako), surrounding banana trees & pandan clumps.
3. **Tier 3 — Rumah Teres (2-Storey Klang Valley Link House)**
   - Facade: Warm stucco `#F3EDE2` paired with terracotta/ochre feature wall `#C46C4C` and pitched terracotta clay roof tiles `#9E4A32`
   - Frontage: Dark charcoal metal sliding autogate `#2F363D`, tiled shaded car porch (`#B8AFA2`), compact Malaysian hatchback silhouette parked in porch, wooden shoe rack beside the front grille door.
4. **Tier 4 — Modern Condo (Minimalist KL/PJ Living)**
   - Interior: Warm Scandinavian-Malaysian oak wood slats `#C99D6E`, crisp matte alabaster walls `#F7F5F0`, light terrazzo/engineered timber flooring `#DEC9AD`
   - Architecture: Glass-partitioned wet kitchen zone, floor-to-ceiling balcony sliding glass doors overlooking the Taman, recessed warm LED cove strips `#FFD699`, minimalist balcony planters.

#### The Taman & Shoplot Strip
- **Shophouse Facade & Kaki Lima**: Two-storey pastel cream (`#EFE6D5`), heritage sage (`#96B09C`), and terracotta-ochre (`#D68C59`) shoplots connected by a shaded arched five-foot way.
- **Corner Mamak**: Bold green-and-yellow signboard (`#1D7A46` / `#F4C430`), stainless-steel roti/teh tarik counter, foldable plastic tables & red/blue plastic stools spilling onto the corner apron.
- **Marble-Top Kopitiam**: Traditional red/gold signboard (`#A62B2B` / `#E8C15A`), round cream-veined marble tables (`#EAE4DA`), dark bentwood chairs, hanging vintage clock.
- **Upstairs Matcha / Specialty Coffee Bar**: Second-floor warm timber signage (`#A97C50`), sage-matcha awning (`#6F996D`), warm amber pendant glow visible through wide glass windows, potted trailing plants on the ledge.
- **Guardhouse & Taman Streets**: Asphalt road (`#3A3F47`) with crisp white lane dashes and yellow-black kerb stripes (`#E6B830` / `#22252A`), striped red-white boom gate, security pondok with parcel pickup shelf, and roaming **Oyen** (ginger tabby `#E28B3E`) & calico neighbourhood cats.
- **Covered Pickleball Court & Park Loop**: Teal-blue acrylic court (`#2A6E8C`) with dark green outer apron (`#3B6B4F`), white regulation lines, net, and overhead canopy floodlights that switch on for 8 PM bookings; lush angsana trees & jogging path around the Taman perimeter.
