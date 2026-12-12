/**
 * Pure simulation engine for Kehidupan MY.
 * Manages time-of-day, Klang Valley 4:00 PM tropical rainstorm cycle,
 * seasonal calendar, needs decay, skills XP, Ringgit economy, careers,
 * Malaysian daily activities, Home Tier upgrades, furniture placement,
 * and dynamic event choice resolution.
 */

export const NEED_KEYS = ['hunger', 'energy', 'hygiene', 'social'];
export const SKILL_KEYS = ['cooking', 'hustle', 'fitness'];

// Decay per in-game hour (60 minutes)
export const HOURLY_NEED_DECAY = {
  hunger: 5.5,
  energy: 4.5,
  hygiene: 3.2,
  social: 3.0
};

export function clamp(val, min, max) {
  return Math.max(min, Math.min(max, val));
}

export function formatClock(timeMinutes) {
  const total = ((Math.floor(timeMinutes) % 1440) + 1440) % 1440;
  const h24 = Math.floor(total / 60);
  const mins = total % 60;
  const suffix = h24 >= 12 ? 'PM' : 'AM';
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  return `${h12}:${String(mins).padStart(2, '0')} ${suffix}`;
}

export function getDayOfWeekLabel(day) {
  const names = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
  return names[(Math.max(1, day) - 1) % 7];
}

export function isWeekendDay(day) {
  const idx = (Math.max(1, day) - 1) % 7;
  return idx === 5 || idx === 6; // Sat or Sun
}

/**
 * Determines Klang Valley weather for a given day and clock minute.
 * Signature 4:00 PM (15:45–17:45) tropical rainstorm rolls in reliably on most afternoons,
 * transitioning to Golden Evening (17:45–19:30) and cozy Taman Night.
 */
export function computeWeather(day, timeMinutes) {
  const t = ((timeMinutes % 1440) + 1440) % 1440;
  const hasAfternoonRain = day % 4 !== 0; // 3 out of 4 days get the signature 4 PM downpour
  if (hasAfternoonRain && t >= 945 && t < 1065) {
    return 'tropical_rain';
  }
  if (t >= 1065 && t < 1170) {
    return 'golden_evening';
  }
  if (t >= 1170 || t < 390) {
    return 'night';
  }
  return 'sunny';
}

export function getActiveSeasonEvent(day, calendar = []) {
  // Prioritize major festivals over recurring Pasar Malam if both land on the same day
  const matches = calendar.filter((ev) => ev.dayMod && day % ev.dayMod === ev.dayRemainder);
  if (matches.length === 0) return null;
  const major = matches.find((ev) => ev.id !== 'pasar_malam');
  return major || matches[0];
}

export function xpNeededForLevel(level) {
  return 60 + (level - 1) * 40;
}

export function addMilestone(state, title, detail) {
  if (!title) return;
  const existsToday = state.milestones.some((m) => m.day === state.day && m.title === title);
  if (existsToday) return;
  state.milestones.unshift({
    day: state.day,
    title,
    detail: detail || ''
  });
  if (state.milestones.length > 40) {
    state.milestones.length = 40;
  }
}

export function applySkillXp(state, skillXpMap = {}) {
  const leveledUp = [];
  for (const key of SKILL_KEYS) {
    const gain = Number(skillXpMap[key] || 0);
    if (!Number.isFinite(gain) || gain <= 0) continue;
    state.skillXp[key] = (state.skillXp[key] || 0) + Math.round(gain);
    while (state.skills[key] < 10 && state.skillXp[key] >= xpNeededForLevel(state.skills[key])) {
      state.skillXp[key] -= xpNeededForLevel(state.skills[key]);
      state.skills[key] += 1;
      leveledUp.push({ skill: key, level: state.skills[key] });
      addMilestone(
        state,
        `${key[0].toUpperCase() + key.slice(1)} reached Lv ${state.skills[key]}`,
        `Sharpened your ${key} craft in the Klang Valley.`
      );
    }
  }
  return leveledUp;
}

export function applyNeedDeltas(state, needDeltas = {}, energyMultiplier = 1) {
  for (const key of NEED_KEYS) {
    const raw = Number(needDeltas[key] || 0);
    if (!Number.isFinite(raw) || raw === 0) continue;
    const adjusted = key === 'energy' && raw > 0 ? raw * energyMultiplier : raw;
    state.needs[key] = Math.round(clamp(state.needs[key] + adjusted, 0, 100));
  }
}

export function applyRelationshipDeltas(state, relDeltas = {}) {
  for (const [npcId, delta] of Object.entries(relDeltas || {})) {
    const n = Number(delta);
    if (!Number.isFinite(n) || n === 0) continue;
    const prev = Number(state.relationships[npcId] ?? 20);
    state.relationships[npcId] = Math.round(clamp(prev + n, 0, 100));
  }
}

export class SimEngine {
  constructor(state, registries) {
    this.state = state;
    this.catalog = registries.catalog || { homeTiers: [], items: [] };
    this.careers = registries.careers || { careers: [] };
    this.activities = registries.activities || { activities: [] };
    this.events = registries.events || { calendar: [], events: [], fallbackDialogue: {} };
    this.characters = registries.characters || { npcs: [] };

    this.syncEnvironment();
  }

  syncEnvironment() {
    this.state.weather = computeWeather(this.state.day, this.state.timeMinutes);
    const active = getActiveSeasonEvent(this.state.day, this.events.calendar);
    this.state.seasonEvent = active ? active.id : null;
    return { weather: this.state.weather, seasonEvent: active };
  }

  getHomeTierDef(tier = this.state.homeTier) {
    return (
      this.catalog.homeTiers.find((t) => t.tier === tier) ||
      this.catalog.homeTiers[0] || {
        tier: 1,
        id: 'bilik_sewa',
        name: 'Bilik Sewa',
        upgradeCost: 0,
        gridWidth: 4,
        gridDepth: 4,
        energyRecoveryBonus: 1
      }
    );
  }

  getNextHomeTierDef() {
    return this.catalog.homeTiers.find((t) => t.tier === this.state.homeTier + 1) || null;
  }

  /**
   * Advances simulation clock by deltaMinutes (in-game minutes) and decays needs.
   */
  tick(deltaMinutes) {
    if (!Number.isFinite(deltaMinutes) || deltaMinutes <= 0) {
      return { dayRolled: false, weatherChanged: false, seasonEvent: null };
    }

    const prevDay = this.state.day;
    const prevWeather = this.state.weather;

    const hours = deltaMinutes / 60;
    for (const key of NEED_KEYS) {
      this.state.needs[key] = clamp(
        Number((this.state.needs[key] - HOURLY_NEED_DECAY[key] * hours).toFixed(2)),
        0,
        100
      );
    }

    let totalMinutes = this.state.timeMinutes + deltaMinutes;
    let dayRolled = false;
    while (totalMinutes >= 1440) {
      totalMinutes -= 1440;
      this.state.day += 1;
      dayRolled = true;
      // Daily parcel delivery chance + monthly/weekly vibe
      if (this.state.day % 2 === 0 && this.state.pendingParcels < 3) {
        this.state.pendingParcels += 1;
      }
    }
    this.state.timeMinutes = totalMinutes;

    const env = this.syncEnvironment();
    return {
      dayRolled,
      prevDay,
      weatherChanged: prevWeather !== env.weather,
      weather: env.weather,
      seasonEvent: env.seasonEvent
    };
  }

  canWorkCareer(careerId) {
    const job = this.careers.careers.find((c) => c.id === careerId);
    if (!job) return { ok: false, reason: 'Career not found.' };

    if (job.reqSkill && (this.state.skills[job.reqSkill] || 1) < (job.reqLevel || 1)) {
      return {
        ok: false,
        reason: `Requires ${job.reqSkill} Lv ${job.reqLevel}.`
      };
    }
    if (
      job.secondaryReqSkill &&
      (this.state.skills[job.secondaryReqSkill] || 1) < (job.secondaryReqLevel || 1)
    ) {
      return {
        ok: false,
        reason: `Requires ${job.secondaryReqSkill} Lv ${job.secondaryReqLevel}.`
      };
    }
    if (this.state.needs.energy < 15) {
      return { ok: false, reason: 'Too tired! Rest or grab a kopi/matcha first.' };
    }
    return { ok: true, job };
  }

  workCareer(careerId) {
    const check = this.canWorkCareer(careerId);
    if (!check.ok) return check;
    const { job } = check;

    const isRaining = this.state.weather === 'tropical_rain';
    const rainBonus = isRaining ? Number(job.rainBonusRinggit || 0) : 0;
    const skillLevel = job.reqSkill ? this.state.skills[job.reqSkill] || 1 : this.state.skills.hustle || 1;
    const skillBonus = Math.max(0, skillLevel - 1) * 15;
    const totalPay = job.payRinggit + rainBonus + skillBonus;

    this.state.ringgit += totalPay;
    applyNeedDeltas(this.state, job.effects?.needs);
    const leveledUp = applySkillXp(this.state, job.effects?.skillXp);
    const tickInfo = this.tick(job.durationMin || 120);

    addMilestone(
      this.state,
      `Completed ${job.title} shift`,
      `Earned RM ${totalPay}${rainBonus ? ` (incl. RM ${rainBonus} rain surge!)` : ''}.`
    );

    return {
      ok: true,
      job,
      earnedRinggit: totalPay,
      rainBonus,
      leveledUp,
      tickInfo,
      message: `Completed ${job.title} shift! +RM ${totalPay}${rainBonus ? ` (+RM ${rainBonus} 4 PM rain bonus)` : ''}`
    };
  }

  performActivity(activityId) {
    const act = this.activities.activities.find((a) => a.id === activityId);
    if (!act) return { ok: false, reason: 'Activity not found.' };

    if (act.requiresParcel && this.state.pendingParcels <= 0) {
      return { ok: false, reason: 'No parcels waiting at the guardhouse right now.' };
    }

    const cost = Number(act.costRinggit || 0);
    if (cost > 0 && this.state.ringgit < cost) {
      return { ok: false, reason: `Need RM ${cost} (you have RM ${this.state.ringgit}).` };
    }

    if (cost > 0) this.state.ringgit -= cost;

    let bonusNote = '';
    const effects = act.effects || {};
    let ringgitGain = Number(effects.ringgit || 0);

    // Special Malaysian daily ritual bonuses
    if (act.id === 'book_pickleball') {
      const hour = Math.floor(this.state.timeMinutes / 60);
      this.state.pickleballBookedDay = this.state.day;
      if (hour >= 19 && hour <= 22) {
        bonusNote = ' (8 PM prime court energy +10 Fitness XP!)';
        applySkillXp(this.state, { fitness: 10 });
      }
    } else if (act.id === 'weekend_5k_run' && isWeekendDay(this.state.day)) {
      bonusNote = ' (Weekend Taman Race Bonus +RM 30 voucher!)';
      ringgitGain += 30;
    } else if (act.requiresParcel) {
      this.state.pendingParcels = Math.max(0, this.state.pendingParcels - 1);
    }

    // Seasonal event social bonus
    if (this.state.seasonEvent) {
      applyNeedDeltas(this.state, { social: 6 });
    }

    if (ringgitGain !== 0) {
      this.state.ringgit = Math.max(0, this.state.ringgit + ringgitGain);
    }

    const homeTierDef = this.getHomeTierDef();
    applyNeedDeltas(this.state, effects.needs, homeTierDef.energyRecoveryBonus || 1);
    const leveledUp = applySkillXp(this.state, effects.skillXp);
    applyRelationshipDeltas(this.state, effects.relationships);
    const tickInfo = this.tick(act.durationMin || 30);

    if (act.milestone) {
      addMilestone(this.state, act.milestone, act.logText || '');
    }

    return {
      ok: true,
      activity: act,
      leveledUp,
      tickInfo,
      message: `${act.logText || act.label}${bonusNote}`
    };
  }

  canUpgradeHome() {
    const next = this.getNextHomeTierDef();
    if (!next) return { ok: false, reason: 'Already living in the top Modern Condo tier!' };
    if (this.state.ringgit < next.upgradeCost) {
      return {
        ok: false,
        reason: `Need RM ${next.upgradeCost} to upgrade to ${next.name}.`,
        nextTier: next
      };
    }
    return { ok: true, nextTier: next };
  }

  upgradeHome() {
    const check = this.canUpgradeHome();
    if (!check.ok) return check;
    const { nextTier } = check;
    this.state.ringgit -= nextTier.upgradeCost;
    this.state.homeTier = nextTier.tier;
    applyNeedDeltas(this.state, { energy: 20, social: 15, hygiene: 15 });
    addMilestone(
      this.state,
      `Upgraded to ${nextTier.name}!`,
      `Invested RM ${nextTier.upgradeCost} for a Tier ${nextTier.tier} Klang Valley home.`
    );
    return {
      ok: true,
      newTier: nextTier,
      message: `Tahniah! Moved into ${nextTier.name} (Tier ${nextTier.tier}).`
    };
  }

  canPlaceItem(catalogId, gx, gz) {
    const item = this.catalog.items.find((i) => i.id === catalogId);
    if (!item) return { ok: false, reason: 'Catalog item not found.' };

    const tierDef = this.getHomeTierDef();
    if (item.minTier > this.state.homeTier) {
      return { ok: false, reason: `Requires Home Tier ${item.minTier}.` };
    }
    if (this.state.ringgit < item.cost) {
      return { ok: false, reason: `Need RM ${item.cost} to buy ${item.name}.` };
    }

    const [w, d] = item.size || [1, 1];
    if (gx < 0 || gz < 0 || gx + w > tierDef.gridWidth || gz + d > tierDef.gridDepth) {
      return { ok: false, reason: 'Outside home floor grid.' };
    }

    // Check overlap with existing placed items
    for (const placed of this.state.placedItems) {
      const def = this.catalog.items.find((i) => i.id === placed.catalogId);
      const [pw, pd] = def?.size || [1, 1];
      const overlaps =
        gx < placed.gx + pw &&
        gx + w > placed.gx &&
        gz < placed.gz + pd &&
        gz + d > placed.gz;
      if (overlaps) {
        return { ok: false, reason: 'Space already occupied by another item.' };
      }
    }

    return { ok: true, item };
  }

  placeItem(catalogId, gx, gz, rot = 0) {
    const check = this.canPlaceItem(catalogId, gx, gz);
    if (!check.ok) return check;

    const { item } = check;
    this.state.ringgit -= item.cost;
    const placed = {
      uid: `item_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      catalogId: item.id,
      gx,
      gz,
      rot
    };
    this.state.placedItems.push(placed);
    addMilestone(this.state, `Bought ${item.name}`, `Decorated your ${this.getHomeTierDef().name}.`);

    return {
      ok: true,
      placed,
      item,
      message: `Placed ${item.name} (-RM ${item.cost}).`
    };
  }

  interactWithPlacedItem(uid) {
    const placed = this.state.placedItems.find((p) => p.uid === uid);
    if (!placed) return { ok: false, reason: 'Furniture item not found.' };
    const def = this.catalog.items.find((i) => i.id === placed.catalogId);
    if (!def || !def.interaction) return { ok: false, reason: 'Item has no interaction.' };

    const effects = def.interaction.effects || {};
    const cost = effects.ringgit < 0 ? Math.abs(effects.ringgit) : 0;
    if (cost > 0 && this.state.ringgit < cost) {
      return { ok: false, reason: `Need RM ${cost} for ingredients.` };
    }
    if (effects.ringgit) {
      this.state.ringgit = Math.max(0, this.state.ringgit + effects.ringgit);
    }

    const tierDef = this.getHomeTierDef();
    applyNeedDeltas(this.state, effects.needs, tierDef.energyRecoveryBonus || 1);
    const leveledUp = applySkillXp(this.state, effects.skillXp);
    const tickInfo = this.tick(def.interaction.durationMin || 30);

    return {
      ok: true,
      item: def,
      leveledUp,
      tickInfo,
      message: `${def.interaction.label} at ${def.name}!`
    };
  }

  resolveEventChoice(eventObj, choiceIndex) {
    if (!eventObj || !Array.isArray(eventObj.choices)) {
      return { ok: false, reason: 'Invalid event.' };
    }
    const choice = eventObj.choices[choiceIndex];
    if (!choice) return { ok: false, reason: 'Invalid choice index.' };

    const eff = choice.effects || {};
    if (typeof eff.ringgit === 'number' && Number.isFinite(eff.ringgit)) {
      this.state.ringgit = Math.max(0, Math.round(this.state.ringgit + eff.ringgit));
    }
    applyNeedDeltas(this.state, eff.needs);
    const leveledUp = applySkillXp(this.state, eff.skills || eff.skillXp);
    applyRelationshipDeltas(this.state, eff.relationships);

    if (eff.milestone) {
      addMilestone(this.state, eff.milestone, choice.outcomeText || eventObj.title);
    }

    this.state.lastGeminiEventDay = this.state.day;
    this.state.aiHistory.unshift({
      day: this.state.day,
      title: eventObj.title,
      choice: choice.label,
      source: eventObj.source || 'curated'
    });
    if (this.state.aiHistory.length > 20) this.state.aiHistory.length = 20;

    return {
      ok: true,
      choice,
      leveledUp,
      message: choice.outcomeText || `Chose: ${choice.label}`
    };
  }

  updateAvatar(partialAvatar) {
    this.state.avatar = {
      ...this.state.avatar,
      ...partialAvatar
    };
    this.state.createdAvatar = true;
    return this.state.avatar;
  }
}
