/**
 * HUD, Drawers, Character Creator, Event Dilemma Modal, and Gemini Settings UI.
 * All catalog items, careers, activities, and character presets are read dynamically
 * from data/*.json registries.
 */

import { formatClock, getDayOfWeekLabel, isWeekendDay, xpNeededForLevel } from './sim_engine.js';
import {
  clearGeminiKey,
  DEFAULT_GEMINI_MODEL,
  exportSaveJson,
  getGeminiConfig,
  importSaveJson,
  setGeminiConfig
} from './save_system.js';

const WEATHER_LABELS = {
  sunny: '☀️ Sunny',
  tropical_rain: '⛈️ 4 PM Tropical Rain',
  golden_evening: '🌇 Golden Evening',
  night: '🌙 Taman Night'
};

const NEED_META = [
  { key: 'hunger', label: 'Hunger', icon: '🍛' },
  { key: 'energy', label: 'Energy', icon: '⚡' },
  { key: 'hygiene', label: 'Hygiene', icon: '🚿' },
  { key: 'social', label: 'Social (Lepak)', icon: '☕' }
];

export class HudController {
  constructor({ engine, registries, geminiDirector, callbacks }) {
    this.engine = engine;
    this.registries = registries;
    this.gemini = geminiDirector;
    this.cb = callbacks;

    this.activeDrawer = null;
    this.el = {
      day: document.getElementById('hud-day'),
      clock: document.getElementById('hud-clock'),
      weather: document.getElementById('hud-weather'),
      festival: document.getElementById('hud-festival'),
      playerName: document.getElementById('hud-player-name'),
      homeTier: document.getElementById('hud-home-tier'),
      avatarSwatch: document.getElementById('hud-avatar-swatch'),
      ringgit: document.getElementById('hud-ringgit'),
      needs: document.getElementById('hud-needs'),
      skills: document.getElementById('hud-skills'),
      drawer: document.getElementById('side-drawer'),
      drawerTitle: document.getElementById('drawer-title'),
      drawerBody: document.getElementById('drawer-body'),
      modalBackdrop: document.getElementById('modal-backdrop'),
      modalTitle: document.getElementById('modal-title'),
      modalBody: document.getElementById('modal-body'),
      toastStack: document.getElementById('toast-stack'),
      buildBanner: document.getElementById('build-banner'),
      buildBannerText: document.getElementById('build-banner-text'),
      tooltip: document.getElementById('hover-tooltip')
    };

    this.bindStaticEvents();
    this.renderHud();
  }

  bindStaticEvents() {
    document.querySelectorAll('.cam-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        document.querySelectorAll('.cam-btn').forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
        this.cb.onFocusCamera(btn.dataset.cam);
      });
    });

    document.querySelectorAll('.speed-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        document.querySelectorAll('.speed-btn').forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
        this.cb.onSetSpeed(Number(btn.dataset.speed));
      });
    });

    document.querySelectorAll('.dock-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const target = btn.dataset.drawer;
        if (this.activeDrawer === target) {
          this.closeDrawer();
        } else {
          this.openDrawer(target);
        }
      });
    });

    document.getElementById('btn-close-drawer').addEventListener('click', () => this.closeDrawer());
    document.getElementById('btn-close-modal').addEventListener('click', () => this.closeModal());
    document.getElementById('btn-open-creator').addEventListener('click', () => this.openCharacterCreator());
    document.getElementById('hud-avatar-btn').addEventListener('click', () => this.openCharacterCreator());
    document.getElementById('btn-open-settings').addEventListener('click', () => this.openSettingsModal());
    document.getElementById('btn-trigger-story').addEventListener('click', () => this.cb.onTriggerStoryEvent());
    document.getElementById('btn-cancel-build').addEventListener('click', () => this.cb.onCancelBuildMode());

    this.el.modalBackdrop.addEventListener('click', (e) => {
      if (e.target === this.el.modalBackdrop) this.closeModal();
    });
  }

  toast(message, type = 'info') {
    const div = document.createElement('div');
    div.className = `toast ${type}`;
    div.textContent = message;
    this.el.toastStack.appendChild(div);
    setTimeout(() => {
      div.style.opacity = '0';
      setTimeout(() => div.remove(), 220);
    }, 3600);
  }

  showTooltip(text, x, y) {
    if (!text) {
      this.el.tooltip.classList.add('hidden');
      return;
    }
    this.el.tooltip.textContent = text;
    this.el.tooltip.style.left = `${x}px`;
    this.el.tooltip.style.top = `${y}px`;
    this.el.tooltip.classList.remove('hidden');
  }

  setBuildBanner(activeItemName) {
    if (!activeItemName) {
      this.el.buildBanner.classList.add('hidden');
      return;
    }
    this.el.buildBannerText.textContent = `Placing: ${activeItemName} — click a highlighted grid tile inside your home.`;
    this.el.buildBanner.classList.remove('hidden');
  }

  renderHud() {
    const s = this.engine.state;
    const tierDef = this.engine.getHomeTierDef();

    this.el.day.textContent = `Day ${s.day} (${getDayOfWeekLabel(s.day)})`;
    this.el.clock.textContent = formatClock(s.timeMinutes);
    this.el.weather.textContent = WEATHER_LABELS[s.weather] || '☀️ Sunny';

    const calEv = this.registries.events.calendar.find((c) => c.id === s.seasonEvent);
    if (calEv) {
      this.el.festival.textContent = `🏮 ${calEv.name}`;
      this.el.festival.classList.remove('hidden');
    } else {
      this.el.festival.classList.add('hidden');
    }

    this.el.playerName.textContent = s.avatar?.name || 'Aiman';
    this.el.homeTier.textContent = `Tier ${tierDef.tier} • ${tierDef.name}`;
    this.el.ringgit.textContent = `RM ${s.ringgit.toLocaleString('en-MY')}`;

    const skinDef = this.registries.characters.skinTones.find((st) => st.id === s.avatar?.skinTone);
    const outfitDef = this.registries.characters.outfits.find((o) => o.id === s.avatar?.outfit);
    this.el.avatarSwatch.style.background = `linear-gradient(135deg, ${skinDef?.hex || '#C89268'} 48%, ${outfitDef?.topHex || '#7F9A83'} 52%)`;

    // Render 4 needs bars
    this.el.needs.innerHTML = NEED_META.map(({ key, label, icon }) => {
      const val = Math.round(s.needs[key] ?? 50);
      const color = val >= 60 ? '#2eb872' : val >= 30 ? '#f2b84b' : '#e85d5d';
      return `
        <div class="need-box">
          <div class="need-top"><span>${icon} ${label}</span><span>${val}%</span></div>
          <div class="need-bar-bg">
            <div class="need-bar-fill" style="width:${val}%;background:${color};"></div>
          </div>
        </div>
      `;
    }).join('');

    // Render 3 skills
    const skillMeta = [
      { key: 'cooking', label: '🍳 Cooking' },
      { key: 'hustle', label: '💻 Hustle/Tech' },
      { key: 'fitness', label: '🏸 Fitness' }
    ];
    this.el.skills.innerHTML = skillMeta
      .map(({ key, label }) => {
        const lv = s.skills[key] || 1;
        const xp = s.skillXp?.[key] || 0;
        const req = xpNeededForLevel(lv);
        return `<span class="skill-chip">${label} <strong>Lv ${lv}</strong> (${xp}/${req})</span>`;
      })
      .join('');

    if (this.activeDrawer) {
      this.renderDrawerContent(this.activeDrawer);
    }
  }

  openDrawer(name) {
    this.activeDrawer = name;
    this.el.drawer.classList.remove('hidden');
    document.querySelectorAll('.dock-btn').forEach((b) => {
      b.classList.toggle('active', b.dataset.drawer === name);
    });
    this.renderDrawerContent(name);
  }

  closeDrawer() {
    this.activeDrawer = null;
    this.el.drawer.classList.add('hidden');
    document.querySelectorAll('.dock-btn').forEach((b) => b.classList.remove('active'));
  }

  renderDrawerContent(name) {
    if (name === 'build') {
      this.el.drawerTitle.textContent = '🏠 Build, Buy & Upgrade Home';
      this.renderBuildDrawer();
    } else if (name === 'careers') {
      this.el.drawerTitle.textContent = '💼 Malaysian Careers & Hustles';
      this.renderCareersDrawer();
    } else if (name === 'activities') {
      this.el.drawerTitle.textContent = '🧋 Taman Daily Rituals & Hobbies';
      this.renderActivitiesDrawer();
    } else if (name === 'neighbours') {
      this.el.drawerTitle.textContent = '💬 Neighbours & Life Log';
      this.renderNeighboursDrawer();
    }
  }

  renderBuildDrawer() {
    const s = this.engine.state;
    const nextTier = this.engine.getNextHomeTierDef();
    const upgradeHtml = nextTier
      ? `
        <div class="item-card upgrade-card">
          <div class="card-row">
            <span class="card-title">⬆️ Upgrade to ${nextTier.name} (Tier ${nextTier.tier})</span>
            <span class="price-tag">RM ${nextTier.upgradeCost.toLocaleString('en-MY')}</span>
          </div>
          <div class="card-sub">${nextTier.description}</div>
          <button id="btn-upgrade-home" class="primary-btn" ${s.ringgit < nextTier.upgradeCost ? 'disabled' : ''}>
            ${s.ringgit < nextTier.upgradeCost ? `Save RM ${nextTier.upgradeCost - s.ringgit} more` : `Move into ${nextTier.name}`}
          </button>
        </div>
      `
      : `
        <div class="item-card upgrade-card">
          <div class="card-title">🏆 Max Home Tier Reached: Modern Condo!</div>
          <div class="card-sub">You made it from Bilik Sewa to minimalist Klang Valley condo living.</div>
        </div>
      `;

    const itemsHtml = this.registries.catalog.items
      .map((item) => {
        const locked = item.minTier > s.homeTier;
        const canAfford = s.ringgit >= item.cost;
        return `
          <div class="item-card">
            <div class="card-row">
              <span class="card-title">${item.name}</span>
              <span class="price-tag">RM ${item.cost}</span>
            </div>
            <div class="card-sub">
              ${item.interaction?.label || 'Decor'} • Grid ${item.size[0]}×${item.size[1]}
              ${locked ? ` • 🔒 Unlocks at Tier ${item.minTier}` : ''}
            </div>
            <button class="primary-btn btn-place-item" data-catalog-id="${item.id}" ${locked || !canAfford ? 'disabled' : ''}>
              ${locked ? `Requires Tier ${item.minTier}` : !canAfford ? 'Insufficient RM' : 'Place in Home'}
            </button>
          </div>
        `;
      })
      .join('');

    this.el.drawerBody.innerHTML = upgradeHtml + itemsHtml;

    const upgBtn = document.getElementById('btn-upgrade-home');
    if (upgBtn) {
      upgBtn.addEventListener('click', () => this.cb.onUpgradeHome());
    }
    this.el.drawerBody.querySelectorAll('.btn-place-item').forEach((btn) => {
      btn.addEventListener('click', () => this.cb.onStartBuildMode(btn.dataset.catalogId));
    });
  }

  renderCareersDrawer() {
    const isRain = this.engine.state.weather === 'tropical_rain';
    this.el.drawerBody.innerHTML = this.registries.careers.careers
      .map((job) => {
        const check = this.engine.canWorkCareer(job.id);
        const rainText = isRain && job.rainBonusRinggit ? ` (+RM ${job.rainBonusRinggit} Rain Surge!)` : '';
        return `
          <div class="item-card">
            <div class="card-row">
              <span class="card-title">${job.title}</span>
              <span class="price-tag">+RM ${job.payRinggit}${rainText}</span>
            </div>
            <div class="card-sub">${job.subtitle} (${job.durationMin}m shift)</div>
            <button class="primary-btn btn-work-job" data-career-id="${job.id}" ${check.ok ? '' : 'disabled'}>
              ${check.ok ? 'Start Shift' : check.reason}
            </button>
          </div>
        `;
      })
      .join('');

    this.el.drawerBody.querySelectorAll('.btn-work-job').forEach((btn) => {
      btn.addEventListener('click', () => this.cb.onWorkCareer(btn.dataset.careerId));
    });
  }

  renderActivitiesDrawer() {
    const s = this.engine.state;
    const weekend = isWeekendDay(s.day);
    this.el.drawerBody.innerHTML = this.registries.activities.activities
      .map((act) => {
        const disabledParcel = act.requiresParcel && s.pendingParcels <= 0;
        const disabledCash = act.costRinggit > 0 && s.ringgit < act.costRinggit;
        const badge = act.requiresParcel
          ? `📦 ${s.pendingParcels} waiting`
          : act.weekendBonus && weekend
          ? '🏅 Weekend Bonus!'
          : act.costRinggit > 0
          ? `RM ${act.costRinggit}`
          : 'Free';
        return `
          <div class="item-card">
            <div class="card-row">
              <span class="card-title">${act.label}</span>
              <span class="price-tag">${badge}</span>
            </div>
            <div class="card-sub">Hub: ${act.hub.replace('_', ' ')} • ${act.durationMin} min</div>
            <button class="primary-btn btn-do-act" data-act-id="${act.id}" ${disabledParcel || disabledCash ? 'disabled' : ''}>
              ${disabledParcel ? 'No Parcels Waiting' : disabledCash ? `Need RM ${act.costRinggit}` : `Go: ${act.shortLabel}`}
            </button>
          </div>
        `;
      })
      .join('');

    this.el.drawerBody.querySelectorAll('.btn-do-act').forEach((btn) => {
      btn.addEventListener('click', () => this.cb.onPerformActivity(btn.dataset.actId));
    });
  }

  renderNeighboursDrawer() {
    const s = this.engine.state;
    const hasAi = this.gemini.hasApiKey();
    const npcHtml = this.registries.characters.npcs
      .map((npc) => {
        const rel = s.relationships?.[npc.id] ?? 20;
        return `
          <div class="item-card">
            <div class="card-row">
              <span class="card-title">${npc.name}</span>
              <span class="price-tag">❤️ ${rel}/100</span>
            </div>
            <div class="card-sub">${npc.role}</div>
            <button class="secondary-btn btn-chat-npc" data-npc-id="${npc.id}">
              💬 Chat / Lepak ${hasAi ? '(Gemini AI)' : '(Curated)'}
            </button>
          </div>
        `;
      })
      .join('');

    const logHtml = `
      <hr class="divider" />
      <div class="card-title">📖 Life Log & Milestones</div>
      ${(s.milestones || [])
        .slice(0, 12)
        .map(
          (m) => `
          <div class="milestone-item">
            <strong>Day ${m.day}: ${m.title}</strong>
            <div class="card-sub">${m.detail || ''}</div>
          </div>
        `
        )
        .join('')}
    `;

    this.el.drawerBody.innerHTML = npcHtml + logHtml;
    this.el.drawerBody.querySelectorAll('.btn-chat-npc').forEach((btn) => {
      btn.addEventListener('click', () => this.cb.onChatNpc(btn.dataset.npcId));
    });
  }

  openModal(title, htmlContent) {
    this.el.modalTitle.textContent = title;
    this.el.modalBody.innerHTML = htmlContent;
    this.el.modalBackdrop.classList.remove('hidden');
  }

  closeModal() {
    this.el.modalBackdrop.classList.add('hidden');
  }

  openCharacterCreator() {
    const draft = { ...this.engine.state.avatar };
    const chars = this.registries.characters;

    const renderBody = () => {
      this.openModal(
        '✨ Malaysian Character Creator',
        `
        <div class="field-group">
          <label class="field-label" for="cc-name">Your Name</label>
          <input id="cc-name" class="text-input" maxlength="20" value="${draft.name || 'Aiman'}" />
        </div>

        <div class="field-group">
          <div class="field-label">Skin Tone</div>
          <div class="swatch-row">
            ${chars.skinTones
              .map(
                (st) => `<button class="swatch-btn ${draft.skinTone === st.id ? 'active' : ''}"
                  data-cc-skin="${st.id}" title="${st.label}" style="background:${st.hex};"></button>`
              )
              .join('')}
          </div>
        </div>

        <div class="field-group">
          <div class="field-label">Hairstyle / Tudung / Headwear</div>
          <div class="pill-grid">
            ${chars.hairStyles
              .map(
                (hs) => `<button class="option-pill ${draft.hairStyle === hs.id ? 'active' : ''}"
                  data-cc-hair="${hs.id}">${hs.label}</button>`
              )
              .join('')}
          </div>
        </div>

        <div class="field-group">
          <div class="field-label">Hair / Tudung Colour</div>
          <div class="swatch-row">
            ${chars.hairColors
              .map(
                (hc) => `<button class="swatch-btn ${draft.hairColor === hc.hex ? 'active' : ''}"
                  data-cc-hcolor="${hc.hex}" title="${hc.label}" style="background:${hc.hex};"></button>`
              )
              .join('')}
          </div>
        </div>

        <div class="field-group">
          <div class="field-label">Eyewear</div>
          <div class="pill-grid">
            ${chars.glasses
              .map(
                (gl) => `<button class="option-pill ${draft.glasses === gl.id ? 'active' : ''}"
                  data-cc-glasses="${gl.id}">${gl.label}</button>`
              )
              .join('')}
          </div>
        </div>

        <div class="field-group">
          <div class="field-label">Outfit Preset (PJ Casual, Smart, Sport & Festive)</div>
          <div class="pill-grid">
            ${chars.outfits
              .map(
                (o) => `<button class="option-pill ${draft.outfit === o.id ? 'active' : ''}"
                  data-cc-outfit="${o.id}">${o.label}</button>`
              )
              .join('')}
          </div>
        </div>

        <div class="card-row" style="margin-top:6px;">
          <button id="cc-save-btn" class="primary-btn" style="flex:1;padding:10px;">Apply Look & Enter Taman</button>
        </div>
      `
      );

      document.getElementById('cc-name').addEventListener('input', (e) => {
        draft.name = e.target.value;
      });
      this.el.modalBody.querySelectorAll('[data-cc-skin]').forEach((b) =>
        b.addEventListener('click', () => {
          draft.skinTone = b.dataset.ccSkin;
          this.cb.onPreviewAvatar(draft);
          renderBody();
        })
      );
      this.el.modalBody.querySelectorAll('[data-cc-hair]').forEach((b) =>
        b.addEventListener('click', () => {
          draft.hairStyle = b.dataset.ccHair;
          const hs = chars.hairStyles.find((h) => h.id === draft.hairStyle);
          if (hs?.defaultColor) draft.hairColor = hs.defaultColor;
          this.cb.onPreviewAvatar(draft);
          renderBody();
        })
      );
      this.el.modalBody.querySelectorAll('[data-cc-hcolor]').forEach((b) =>
        b.addEventListener('click', () => {
          draft.hairColor = b.dataset.ccHcolor;
          this.cb.onPreviewAvatar(draft);
          renderBody();
        })
      );
      this.el.modalBody.querySelectorAll('[data-cc-glasses]').forEach((b) =>
        b.addEventListener('click', () => {
          draft.glasses = b.dataset.ccGlasses;
          this.cb.onPreviewAvatar(draft);
          renderBody();
        })
      );
      this.el.modalBody.querySelectorAll('[data-cc-outfit]').forEach((b) =>
        b.addEventListener('click', () => {
          draft.outfit = b.dataset.ccOutfit;
          this.cb.onPreviewAvatar(draft);
          renderBody();
        })
      );
      document.getElementById('cc-save-btn').addEventListener('click', () => {
        draft.name = (draft.name || 'Aiman').trim() || 'Aiman';
        this.cb.onSaveAvatar(draft);
        this.closeModal();
      });
    };

    renderBody();
  }

  openEventModal(eventObj) {
    const sourceBadge =
      eventObj.source === 'gemini'
        ? '<span class="badge-ai">✨ Generated Live by Gemini Storyteller</span>'
        : '<span class="badge-ai">📖 Curated Malaysian Event (Offline Deck)</span>';

    const choicesHtml = eventObj.choices
      .map(
        (ch, idx) => `
        <button class="choice-btn" data-choice-idx="${idx}">
          <strong>${ch.label}</strong>
          <span class="card-sub">${this.summarizeEffects(ch.effects)}</span>
        </button>
      `
      )
      .join('');

    this.openModal(
      eventObj.title,
      `
      <div>${sourceBadge}</div>
      <p style="font-size:14px;line-height:1.5;color:#e7ecf2;">${eventObj.description}</p>
      <div style="display:flex;flex-direction:column;gap:9px;">${choicesHtml}</div>
    `
    );

    this.el.modalBody.querySelectorAll('[data-choice-idx]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.cb.onResolveEvent(eventObj, Number(btn.dataset.choiceIdx));
        this.closeModal();
      });
    });
  }

  openDialogueModal(npc, dialogue) {
    const badge =
      dialogue.source === 'gemini'
        ? '<span class="badge-ai">✨ Living Gemini Neighbour Banter</span>'
        : '<span class="badge-ai">💬 Taman Neighbour Chat</span>';

    this.openModal(
      `${npc.name} — ${npc.role}`,
      `
      <div>${badge}</div>
      <div class="item-card" style="font-size:15px;line-height:1.55;">“${dialogue.line}”</div>
      <div class="card-sub">Relationship +${dialogue.relationshipDelta} ❤️</div>
      <button id="btn-done-chat" class="primary-btn">Steady! Catch you later</button>
    `
    );
    document.getElementById('btn-done-chat').addEventListener('click', () => this.closeModal());
  }

  openSettingsModal() {
    const cfg = getGeminiConfig();
    this.openModal(
      '⚙️ Gemini Storyteller & Save Settings',
      `
      <div class="field-group">
        <label class="field-label" for="set-gemini-key">Gemini API Key (Stored locally in your browser only)</label>
        <div class="card-row">
          <input id="set-gemini-key" type="password" class="text-input" placeholder="Paste your Google AI Studio API key..." value="${cfg.apiKey}" />
          <button id="btn-toggle-key" class="secondary-btn" type="button">Show</button>
        </div>
        <div class="card-sub">Never hardcoded and excluded from Save JSON exports. Leave empty to play 100% offline with curated Malaysian events.</div>
      </div>

      <div class="field-group">
        <label class="field-label" for="set-gemini-model">Gemini Model</label>
        <input id="set-gemini-model" class="text-input" value="${cfg.model || DEFAULT_GEMINI_MODEL}" />
      </div>

      <div class="card-row">
        <button id="btn-save-gemini" class="primary-btn">Save API Key</button>
        <button id="btn-test-gemini" class="secondary-btn">Test Connection</button>
        <button id="btn-clear-gemini" class="secondary-btn">Clear Key</button>
      </div>
      <div id="gemini-status" class="card-sub">${cfg.apiKey ? '✅ Gemini API key saved locally.' : 'ℹ️ Offline curated mode active.'}</div>

      <hr class="divider" />

      <div class="field-group">
        <div class="field-label">Versioned Save Management (schemaVersion: 1)</div>
        <div class="card-row">
          <button id="btn-export-save" class="secondary-btn">⬇️ Export Save JSON</button>
          <label class="secondary-btn" style="cursor:pointer;">
            ⬆️ Import Save JSON
            <input id="input-import-save" type="file" accept="application/json" style="display:none;" />
          </label>
          <button id="btn-reset-save" class="secondary-btn" style="color:#ff8b8b;">Reset Save</button>
        </div>
      </div>
    `
    );

    const keyInput = document.getElementById('set-gemini-key');
    const modelInput = document.getElementById('set-gemini-model');
    const statusEl = document.getElementById('gemini-status');

    document.getElementById('btn-toggle-key').addEventListener('click', (e) => {
      const isPwd = keyInput.type === 'password';
      keyInput.type = isPwd ? 'text' : 'password';
      e.target.textContent = isPwd ? 'Hide' : 'Show';
    });

    document.getElementById('btn-save-gemini').addEventListener('click', () => {
      setGeminiConfig({ apiKey: keyInput.value, model: modelInput.value });
      statusEl.textContent = keyInput.value.trim()
        ? '✅ Gemini API key saved to localStorage!'
        : 'ℹ️ API key cleared; offline fallback active.';
      this.toast('Settings saved.', 'info');
      this.renderHud();
    });

    document.getElementById('btn-clear-gemini').addEventListener('click', () => {
      clearGeminiKey();
      keyInput.value = '';
      statusEl.textContent = 'ℹ️ API key removed. Game runs cleanly offline.';
      this.toast('Gemini API key cleared.', 'info');
    });

    document.getElementById('btn-test-gemini').addEventListener('click', async () => {
      statusEl.textContent = '⏳ Testing Gemini Storyteller connection...';
      const res = await this.gemini.testConnection(keyInput.value, modelInput.value);
      statusEl.textContent = res.ok ? `✅ ${res.message}` : `⚠️ ${res.message}`;
    });

    document.getElementById('btn-export-save').addEventListener('click', () => {
      const text = exportSaveJson(this.engine.state);
      const blob = new Blob([text], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `kehidupan-my-day${this.engine.state.day}.json`;
      a.click();
      URL.revokeObjectURL(url);
      this.toast('Exported versioned save JSON (API key excluded).');
    });

    document.getElementById('input-import-save').addEventListener('change', async (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      try {
        const text = await file.text();
        const imported = importSaveJson(text);
        this.cb.onImportSave(imported);
        this.closeModal();
      } catch (err) {
        this.toast(`Import failed: ${err.message}`, 'error');
      }
    });

    document.getElementById('btn-reset-save').addEventListener('click', () => {
      this.cb.onResetSave();
      this.closeModal();
    });
  }

  summarizeEffects(eff = {}) {
    const parts = [];
    if (eff.ringgit) parts.push(`${eff.ringgit > 0 ? '+' : ''}RM ${eff.ringgit}`);
    if (eff.needs) {
      for (const [k, v] of Object.entries(eff.needs)) {
        if (v) parts.push(`${k} ${v > 0 ? '+' : ''}${v}`);
      }
    }
    const sk = eff.skills || eff.skillXp;
    if (sk) {
      for (const [k, v] of Object.entries(sk)) {
        if (v) parts.push(`${k} +${v} XP`);
      }
    }
    return parts.length ? parts.join(' • ') : 'Story moment';
  }
}
