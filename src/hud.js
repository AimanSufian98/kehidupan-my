/**
 * HUD, Drawers, Character Creator, Event Dilemma Modal, and Gemini Settings UI.
 * All catalog items, careers, activities, and character presets are read dynamically
 * from data/*.json registries.
 */

import { resaleValue, formatClock, getDayOfWeekLabel, isWeekendDay, xpNeededForLevel } from './sim_engine.js';
import {
  createDefaultState,
  clearGeminiKey,
  DEFAULT_GEMINI_MODEL,
  exportSaveJson,
  getGeminiConfig,
  importSaveJson,
  previousSave,
  storeImport,
  setGeminiConfig
} from './save_system.js';

function escapeHtml(value) {
  return String(value).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;').replaceAll("'", '&#39;');
}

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
    const toggle = document.querySelector('.toggle-vitals');
    const compact = matchMedia('(max-height: 540px)');
    const setVitals = show => {
      document.querySelector('.bottom-hud').classList.toggle('expanded', show);
      toggle.textContent = show ? '⌄' : '⌃';
      toggle.setAttribute('aria-expanded', String(show));
      toggle.setAttribute('aria-label', (show ? 'Hide' : 'Show') + ' needs and skills');
    };
    setVitals(!compact.matches);
    compact.addEventListener('change', () => setVitals(!compact.matches));
    toggle.onclick = () => setVitals(toggle.getAttribute('aria-expanded') !== 'true');

    document.querySelectorAll('[data-cam]').forEach((btn) => {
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
    document.getElementById('guide').onclick = () => this.openPlaybook();
    document.getElementById('btn-open-settings').addEventListener('click', () => this.openSettingsModal());
    document.getElementById('btn-trigger-story').addEventListener('click', () => this.cb.onTriggerStoryEvent());
    document.getElementById('btn-rotate').onclick = () => this.cb.onRotate();
    document.getElementById('btn-place').onclick = () => this.cb.onConfirm();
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
    if (this.el.toastStack.childElementCount > 2) this.el.toastStack.firstElementChild.remove();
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

  setBuildBanner(build, valid = false) {
    this.el.buildBanner.classList.toggle('hidden', !build);
    document.body.classList.toggle('building', !!build);
    if (!build) return;
    const price = build.uid ? 'Move' : `RM ${build.item.cost}`;
    const hint = build.tile ? (valid ? 'Ready' : 'Blocked') : 'Pick a tile';
    this.el.buildBannerText.textContent = `${build.item.name} · ${price} · ${build.rot * 90}° · ${hint}`;
    document.getElementById('btn-place').disabled = !valid;
  }

  selectFurniture(placed, item) {
    this.openModal(item.name, `
      <button class="primary-btn" id="use-item">${item.interaction.label}</button>
      <button class="secondary-btn" id="move-item">Move or rotate</button>
      <button class="secondary-btn" id="sell-item">Sell for RM ${resaleValue(item)} (70%)</button>
    `);
    const bind = (id, fn) => {
      document.getElementById(id).onclick = () => { this.closeModal(); fn(); };
    };
    bind('use-item', () => this.cb.onUseItem(placed.uid));
    bind('move-item', () => this.cb.onStartBuildMode(item.id, placed));
    bind('sell-item', () => this.cb.onSell(placed.uid));
  }

  openPlaybook() {
    const { state: s, weeklyRates: rates, billTotal: due } = this.engine;
    const weekly = rates.rent + rates.tnb + rates.wifi;
    const left = s.ringgit - due - weekly;
    const next = this.registries.catalog.homeTiers.find(t => t.tier === s.homeTier + 1);
    const pickup = this.registries.activities.activities.find(a => a.requiresParcel);
    const shift = this.registries.careers.careers.find(j => !j.reqSkill);
    const ready = this.engine.canWorkCareer(shift.id).ok;
    const urgent = this.registries.activities.activities.find(a =>
      a.costRinggit === 0 && !a.season && !a.requiresParcel && !a.strenuous &&
      (a.effects?.needs?.[s.needs.energy < 15 ? 'energy' : 'hunger'] || 0) >= 30);
    const options = [];
    const add = (title, detail, go) => options.push({title, detail, go});
    if (due) add('Check bills', 'RM ' + due + ' outstanding', () => this.openBills());
    if (!ready && urgent) add(urgent.label, 'Free · Recover before working', () => this.cb.onPerformActivity(urgent.id));
    if (s.pendingParcels) add(pickup.shortLabel, s.pendingParcels + ' waiting · +' +
      'RM ' + pickup.effects.ringgit + ' each', () => this.cb.onPerformActivity(pickup.id));
    if (ready) add(shift.title, shift.durationMin + ' min · RM ' + shift.payRinggit +
      ' base' + (s.weather === 'tropical_rain' ? ' + RM ' + shift.rainBonusRinggit + ' rain bonus' : ''),
      () => this.cb.onWorkCareer(shift.id));
    add('Food, rest & a shower', 'Find free options in Rituals', () => this.openDrawer('activities'));
    add('Meet the neighbours', 'Open Gerai for a three-day story', () => this.openDrawer('neighbours'));
    if (next) add(next.name, 'Upgrade for RM ' + next.upgradeCost + ' · RM ' +
      (next.weekly.rent + next.weekly.tnb + next.weekly.wifi) + ' per week', () => this.openDrawer('build'));
    this.closeDrawer();
    this.openModal('Taman playbook', `
      <section class="guide-summary">
        <div>Day ${s.day} · ${formatClock(s.timeMinutes)} · ${this.engine.getHomeTierDef().name}</div>
        <strong>RM ${Math.abs(left)} ${left < 0 ? 'short' : 'to spare'}</strong>
        <div>RM ${s.ringgit} in your wallet, less RM ${due} due now and RM ${weekly} for Day ${s.bills.nextDay}. This is a suggested reserve.</div>
      </section>
      <div class="guide-list">${options.map((o,i) => `
        <button data-guide="${i}"><strong>${escapeHtml(o.title)}</strong>
        <span>${escapeHtml(o.detail)}</span></button>`).join('')}</div>
      <p class="card-sub">Choose a task to start walking. Tap 1x to let time run. Drag to orbit, pinch to zoom and tap Home to reset the view. Use the pencil for outfits and Settings for saves.</p>
    `);
    this.el.modalBody.querySelectorAll('[data-guide]').forEach((button,i) => {
      button.onclick = () => { this.closeModal(); options[i].go(); };
    });
  }

  openBills() {
    const { rent, tnb, wifi, nextDay } = this.engine.state.bills;
    const total = this.engine.billTotal;
    const weekly = this.engine.weeklyRates;
    this.openModal('Bayar Bil', `
      <div class="item-card">
        <div class="card-row">Rent <strong>RM ${rent}</strong></div>
        <div class="card-row">TNB <strong>RM ${tnb}</strong></div>
        <div class="card-row">Wi-Fi <strong>RM ${wifi}</strong></div>
      </div>
      <div class="card-sub">Next bill on Day ${nextDay} · RM ${weekly.rent + weekly.tnb + weekly.wifi} per week at this tier. Unpaid balances carry over.</div>
      <button class="primary-btn" id="pay-bills" ${!total || this.engine.state.ringgit < total ? 'disabled' : ''}>
        ${!total ? 'All paid' : this.engine.state.ringgit < total ? 'Insufficient RM' : 'Pay RM ' + total}
      </button>
    `);
    document.getElementById('pay-bills').onclick = () => { this.closeModal(); this.cb.onPayBills(); };
  }

  renderHud(refreshDrawer = true) {
    const s = this.engine.state;
    const tierDef = this.engine.getHomeTierDef();

    const bills = document.getElementById('bills');
    bills.textContent = this.engine.billTotal ? `Bil RM ${this.engine.billTotal}` : 'Bil';
    bills.classList.toggle('danger', this.engine.billTotal > 0);
    bills.onclick = () => this.openBills();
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
    this.el.homeTier.textContent = this.engine.condition || `Tier ${tierDef.tier} • ${tierDef.name}`;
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
        return `<span class="skill-chip"><span class="full-skill">${label} </span><span class="short-skill">${key} </span><strong>Lv ${lv}</strong> <span class="full-skill">(${xp}/${req})</span></span>`;
      })
      .join('');

    if (refreshDrawer && this.activeDrawer) {
      this.renderDrawerContent(this.activeDrawer);
    }
  }

  openDrawer(name) {
    this.activeDrawer = name;
    this.el.drawerBody.scrollTop = 0;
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
        const locked = item.minTier > s.homeTier || !this.engine.isUnlocked(item);
        const lockLabel = item.unlock ? 'Visit ' + item.unlock : 'Requires Tier ' + item.minTier;
        const canAfford = s.ringgit >= item.cost;
        return `
          <div class="item-card">
            <div class="card-row">
              <span class="card-title">${item.name}</span>
              <span class="price-tag">RM ${item.cost}</span>
            </div>
            <div class="card-sub">
              ${item.interaction?.label || 'Decor'} • Grid ${item.size[0]}×${item.size[1]}
              ${locked ? ' • 🔒' : ''}
            </div>
            <button class="primary-btn btn-place-item" data-catalog-id="${item.id}" ${locked || !canAfford ? 'disabled' : ''}>
              ${locked ? lockLabel : !canAfford ? 'Insufficient RM' : 'Place in Home'}
            </button>
          </div>
        `;
      })
      .join('');

    const owned = s.placedItems.map((placed, i) => {
      const item = this.registries.catalog.items.find(def => def.id === placed.catalogId);
      return item ? `<button class="secondary-btn" data-owned="${i}">${item.name} · ${i + 1}</button>` : '';
    }).join('');
    this.el.drawerBody.innerHTML = `<details class="owned"><summary>My furniture (${s.placedItems.length})</summary>${owned}</details>` + upgradeHtml +
      '<div class="card-sub">Tap furniture in your home to use, move or sell it.</div>' + itemsHtml;

    this.el.drawerBody.querySelectorAll('[data-owned]').forEach(btn => {
      btn.onclick = () => {
        const placed = s.placedItems[Number(btn.dataset.owned)];
        this.closeDrawer();
        this.selectFurniture(placed, this.registries.catalog.items.find(def => def.id === placed.catalogId));
      };
    });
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
      .filter(act => !act.season || act.season === s.seasonEvent)
      .sort((a, b) => Number(!!b.season) - Number(!!a.season))
      .map((act) => {
        const tired = act.strenuous && this.engine.condition;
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
            <button class="primary-btn btn-do-act" data-act-id="${act.id}" ${tired || disabledParcel || disabledCash ? 'disabled' : ''}>
              ${tired ? 'Eat or rest first' : disabledParcel ? 'No Parcels Waiting' : disabledCash ? `Need RM ${act.costRinggit}` : `Go: ${act.shortLabel}`}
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
    const rules = this.registries.characters.household;
    const { companion, oyen } = s.household;
    const eligible = s.homeTier >= rules.minTier;
    const member = this.registries.characters.npcs.find(n => n.id === companion?.npcId);
    const homeHtml = `<section class="item-card upgrade-card">
      <strong>At home · ${member ? member.name + ' (' + escapeHtml(companion.role) + ')' : 'Solo'}${oyen ? ' + Oyen' : ''}</strong>
      <div class="card-sub">Tier ${rules.minTier}+ · Share rent equally. A partner also restores 12 social each morning.</div>
      ${member ? '<button class="secondary-btn" data-role="leave">End living arrangement</button>' : ''}
      ${oyen ? '' : `<button class="primary-btn" data-role="adopt" ${!eligible || s.ringgit < rules.adoptionFee ? 'disabled' : ''}>Adopt Oyen · RM ${rules.adoptionFee}</button>`}
    </section>`;
    const npcHtml = this.registries.characters.npcs
      .map((npc) => {
        const rel = Number(s.relationships?.[npc.id] ?? 20);
        return `
          <div class="item-card">
            <div class="card-row">
              <span class="card-title">${npc.name}</span>
              <span class="price-tag">❤️ ${rel}/100</span>
            </div>
            <div class="card-sub">${npc.role}</div>
            ${!companion && eligible ? ['roommate', 'partner'].map(role => `
              <button class="secondary-btn" data-role="${role}" data-person="${npc.id}" ${rel < rules[role] ? 'disabled' : ''}>
                Invite as ${role} · ${rules[role]} ♥
              </button>`).join('') : ''}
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
            <strong>Day ${m.day}: ${escapeHtml(m.title)}</strong>
            <div class="card-sub">${escapeHtml(m.detail || '')}</div>
          </div>
        `
        )
        .join('')}
    `;

    const arc = s.activeArcs[0];
    const waiting = arc?.nextDay > s.day;
    const chapter = waiting ? 'Next chapter on Day ' + arc.nextDay : arc ? 'Continue the story' : 'Start a three-day story';
    this.el.drawerBody.innerHTML = homeHtml +
      `<button class="primary-btn" id="story-arc" ${waiting ? 'disabled' : ''}>Gerai · ${chapter}</button>` + npcHtml + logHtml;
    document.getElementById('story-arc').onclick = () => {
      this.closeDrawer();
      this.cb.onTriggerStoryEvent(true);
    };
    this.el.drawerBody.querySelectorAll('[data-role]').forEach(btn => {
      btn.onclick = () => this.cb.onHousehold(btn.dataset.role, btn.dataset.person);
    });
    this.el.drawerBody.querySelectorAll('.btn-chat-npc').forEach((btn) => {
      btn.addEventListener('click', () => this.cb.onChatNpc(btn.dataset.npcId));
    });
  }

  openModal(title, htmlContent) {
    this.el.modalTitle.textContent = title;
    this.el.modalBody.innerHTML = htmlContent;
    this.el.modalBody.scrollTop = 0;
    this.el.modalBackdrop.classList.remove('hidden');
  }

  closeModal() {
    this.el.modalBackdrop.classList.add('hidden');
    this.el.modalBody.replaceChildren();
  }

  openCharacterCreator() {
    const draft = { ...this.engine.state.avatar };
    const chars = this.registries.characters;

    const renderBody = () => {
      const scroll = document.getElementById('cc-name') ? this.el.modalBody.scrollTop : 0;
      this.openModal(
        '✨ Malaysian Character Creator',
        `
        <div id="look-preview" aria-label="3D outfit preview"></div>
        <div class="field-group">
          <label class="field-label" for="cc-name">Your Name</label>
          <input id="cc-name" class="text-input" maxlength="20" value="${escapeHtml(draft.name || 'Aiman')}" />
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

        ${Array.isArray(chars.facePresets) ? `
        <div class="field-group">
          <div class="field-label">Face Features (Animated)</div>
          <div class="pill-grid">
            ${chars.facePresets
              .map(
                (fp) => `<button class="option-pill ${(draft.faceStyle || 'kl_warm_oval') === fp.id ? 'active' : ''}"
                  data-cc-face="${fp.id}">${fp.label}</button>`
              )
              .join('')}
          </div>
        </div>` : ''}

        ${Array.isArray(chars.facialHair) ? `
        <div class="field-group">
          <div class="field-label">Facial Hair</div>
          <div class="pill-grid">
            ${chars.facialHair
              .map(
                (fh) => `<button class="option-pill ${(draft.facialHair || 'none') === fh.id ? 'active' : ''}"
                  data-cc-fhair="${fh.id}">${fh.label}</button>`
              )
              .join('')}
          </div>
        </div>` : ''}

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

      this.cb.onPreviewAvatar(draft, document.getElementById('look-preview'));
      this.el.modalBody.scrollTop = scroll;
      document.getElementById('cc-name').addEventListener('input', (e) => {
        draft.name = e.target.value;
      });
      this.el.modalBody.querySelectorAll('[data-cc-skin]').forEach((b) =>
        b.addEventListener('click', () => {
          draft.skinTone = b.dataset.ccSkin;
          renderBody();
        })
      );
      this.el.modalBody.querySelectorAll('[data-cc-face]').forEach((b) =>
        b.addEventListener('click', () => {
          draft.faceStyle = b.dataset.ccFace;
          renderBody();
        })
      );
      this.el.modalBody.querySelectorAll('[data-cc-fhair]').forEach((b) =>
        b.addEventListener('click', () => {
          draft.facialHair = b.dataset.ccFhair;
          renderBody();
        })
      );
      this.el.modalBody.querySelectorAll('[data-cc-hair]').forEach((b) =>
        b.addEventListener('click', () => {
          draft.hairStyle = b.dataset.ccHair;
          const hs = chars.hairStyles.find((h) => h.id === draft.hairStyle);
          if (hs?.defaultColor) draft.hairColor = hs.defaultColor;
          renderBody();
        })
      );
      this.el.modalBody.querySelectorAll('[data-cc-hcolor]').forEach((b) =>
        b.addEventListener('click', () => {
          draft.hairColor = b.dataset.ccHcolor;
          renderBody();
        })
      );
      this.el.modalBody.querySelectorAll('[data-cc-glasses]').forEach((b) =>
        b.addEventListener('click', () => {
          draft.glasses = b.dataset.ccGlasses;
          renderBody();
        })
      );
      this.el.modalBody.querySelectorAll('[data-cc-outfit]').forEach((b) =>
        b.addEventListener('click', () => {
          draft.outfit = b.dataset.ccOutfit;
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
          <strong>${escapeHtml(ch.label)}</strong>
          <span class="card-sub">${escapeHtml(this.summarizeEffects(ch.effects))}</span>
        </button>
      `
      )
      .join('');

    this.openModal(
      eventObj.arc ? `Day ${eventObj.arc.index + 1}/${eventObj.arc.total} · ${eventObj.title}` : eventObj.title,
      `
      <div>${sourceBadge}</div>
      <p style="font-size:14px;line-height:1.5;color:#e7ecf2;">${escapeHtml(eventObj.description)}</p>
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
      <div class="item-card" style="font-size:15px;line-height:1.55;">“${escapeHtml(dialogue.line)}”</div>
      <div class="card-sub">Relationship +${dialogue.relationshipDelta} ❤️</div>
      <button id="btn-done-chat" class="primary-btn">Steady! Catch you later</button>
    `
    );
    document.getElementById('btn-done-chat').addEventListener('click', () => this.closeModal());
  }

  previewImport(state, restore = false) {
    const tier = this.registries.catalog.homeTiers.find(t => t.tier === state.homeTier);
    this.openModal(restore ? 'Restore the previous game?' : 'Continue this save?', `
      <div class="field-group">
        <strong>${escapeHtml(state.avatar.name)} · Day ${state.day} · ${formatClock(state.timeMinutes)} · RM ${state.ringgit}</strong>
        <div>${tier.name} · ${state.placedItems.length} furnishings</div>
        <p class="card-sub">Your current game will be backed up on this device. You can switch back from Settings.</p>
      </div>
      <button class="primary-btn" id="continue-save">Continue Day ${state.day}</button>
      <button class="secondary-btn" id="cancel-import">Cancel</button>
      <div role="alert" id="import-status"></div>`);
    document.getElementById('cancel-import').onclick = () => this.openSettingsModal();
    document.getElementById('continue-save').onclick = () => {
      try {
        const next = storeImport(this.engine.state, state);
        this.cb.onImportSave(next);
        this.closeModal();
      } catch (e) { document.getElementById('import-status').textContent = e.message; }
    };
  }

  openSettingsModal() {
    const cfg = getGeminiConfig();
    this.openModal(
      'Game saves & Storyteller',
      `
      <div class="field-group">
        <strong>Day ${this.engine.state.day} · RM ${this.engine.state.ringgit}</strong>
        <div class="card-row">
          <button id="btn-export-save" class="secondary-btn">Export Save JSON</button>
          <button id="choose-save" class="primary-btn">Import Save JSON</button>
          <input id="input-import-save" type="file" accept=".json,application/json" hidden />
        </div>
        <p class="card-sub">Moving from V1? <a href="https://aimansufian98.github.io/kehidupan-my/" target="_blank" rel="noopener noreferrer" style="color:#99e9cb">Open the original game</a> in the browser you played in. Export from Settings, return here and choose the file. Keys stay on your device.</p>
        <button id="restore-save" class="secondary-btn" hidden></button>
        <div id="import-error" role="alert"></div>
      </div>
      <hr class="divider" />
      <div class="field-group">
        <label class="field-label" for="set-gemini-key">Gemini API Key (Stored locally in your browser only)</label>
        <div class="card-row">
          <input id="set-gemini-key" type="password" class="text-input" placeholder="Paste your Google AI Studio API key..." value="${escapeHtml(cfg.apiKey)}" />
          <button id="btn-toggle-key" class="secondary-btn" type="button">Show</button>
        </div>
        <div class="card-sub">Never hardcoded and excluded from Save JSON exports. Leave empty to play 100% offline with curated Malaysian events.</div>
      </div>

      <div class="field-group">
        <label class="field-label" for="set-gemini-model">Gemini Model</label>
        <input id="set-gemini-model" class="text-input" value="${escapeHtml(cfg.model || DEFAULT_GEMINI_MODEL)}" />
      </div>

      <div class="card-row">
        <button id="btn-save-gemini" class="primary-btn">Save API Key</button>
        <button id="btn-test-gemini" class="secondary-btn">Test Connection</button>
        <button id="btn-clear-gemini" class="secondary-btn">Clear Key</button>
      </div>
      <div id="gemini-status" class="card-sub">${cfg.apiKey ? '✅ Gemini API key saved locally.' : 'ℹ️ Offline curated mode active.'}</div>

      <button id="btn-reset-save" class="secondary-btn" style="color:#ff8b8b;">Reset Save</button>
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

    const backup = previousSave();
    if (backup) {
      const restore = document.getElementById('restore-save');
      restore.hidden = false;
      restore.textContent = 'Restore previous game · Day ' + backup.day;
      restore.onclick = () => this.previewImport(backup,true);
    }
    document.getElementById('choose-save').onclick = () => document.getElementById('input-import-save').click();
    document.getElementById('input-import-save').addEventListener('change', async (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      try {
        const text = await file.text();
        const imported = importSaveJson(text);
        if (e.target.isConnected) this.previewImport(imported);
      } catch (err) {
        if (!e.target.isConnected) return;
        document.getElementById('import-error').textContent = 'Import failed. ' + err.message;
        e.target.value = '';
      }
    });

    document.getElementById('btn-reset-save').addEventListener('click', () => {
      this.openModal('Start a new game?', `
        <p>Export a copy first if you want to keep this save. Starting over replaces the previous recovery slot with your current game.</p>
        <button class="secondary-btn" id="cancel-reset">Cancel</button>
        <button class="primary-btn" id="reset-confirm">Back up &amp; start over</button>
        <div role="alert" id="reset-error"></div>`);
      document.getElementById('cancel-reset').onclick = () => this.openSettingsModal();
      document.getElementById('reset-confirm').onclick = () => {
        try {
          const next = storeImport(this.engine.state, createDefaultState());
          this.cb.onImportSave(next);
          this.closeModal();
        } catch (err) { document.getElementById('reset-error').textContent = err.message; }
      };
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
