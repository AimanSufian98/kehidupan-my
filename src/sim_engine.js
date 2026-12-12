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

export function footprint(item, rot = 0) {
  const [w, d] = item?.size || [1, 1];
  return rot % 2 ? [d, w] : [w, d];
}

export const resaleValue = (item) => Math.round(item.cost * 0.7);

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

    let billed = false;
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
      const bills = this.state.bills;
      if (this.state.day >= bills.nextDay) {
        const rates = this.weeklyRates;
        bills.rent += rates.rent;
        bills.tnb += rates.tnb;
        bills.wifi += rates.wifi;
        bills.nextDay += 7;
        billed = true;
      }
      if (this.state.household.companion?.role === 'partner') {
        applyNeedDeltas(this.state, { social: 12 });
      }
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
      billed,
      weatherChanged: prevWeather !== env.weather,
      weather: env.weather,
      seasonEvent: env.seasonEvent
    };
  }

  get weeklyRates() {
    const fees = this.getHomeTierDef().weekly;
    return { ...fees, rent: this.state.household.companion ? Math.ceil(fees.rent / 2) : fees.rent };
  }

  changeHousehold(role, npcId) {
    const { household, homeTier, relationships } = this.state;
    const rules = this.characters.household;
    if (homeTier < rules.minTier) return { ok: false, reason: 'Upgrade to Rumah Teres first.' };
    let message;
    if (role === 'adopt') {
      if (household.oyen || this.state.ringgit < rules.adoptionFee) {
        return { ok: false, reason: household.oyen ? 'Oyen already lives here.' : 'Save up for adoption first.' };
      }
      household.oyen = true;
      this.state.ringgit -= rules.adoptionFee;
      message = 'Oyen moved in!';
    } else if (role === 'leave' && household.companion) {
      household.companion = null;
      message = 'Back to living solo.';
    } else {
      const npc = this.characters.npcs.find(n => n.id === npcId);
      if (!npc || !['partner', 'roommate'].includes(role) || household.companion ||
          !(relationships[npcId] >= rules[role])) {
        return { ok: false, reason: 'Check your household and friendship level.' };
      }
      household.companion = { npcId, role };
      message = `${npc.name} moved in as your ${role}!`;
    }
    addMilestone(this.state, message, 'A new chapter at home.');
    return { ok: true, message };
  }

  isUnlocked(item) {
    return !item.unlock || this.state.household.unlocks.includes(item.unlock);
  }

  get billTotal() {
    const { rent, tnb, wifi } = this.state.bills;
    return rent + tnb + wifi;
  }

  payBills() {
    const due = this.billTotal;
    if (!due) return { ok: false, reason: 'All caught up!' };
    if (this.state.ringgit < due) return { ok: false, reason: 'Insufficient RM. The balance carries forward.' };
    this.state.ringgit -= due;
    Object.assign(this.state.bills, { rent: 0, tnb: 0, wifi: 0 });
    addMilestone(this.state, 'Bayar Bil', `Paid RM ${due} in household bills.`);
    return { ok: true, message: `Paid RM ${due}. All caught up!` };
  }

  get condition() {
    if (this.state.needs.energy < 15) return 'Exhausted';
    if (this.state.needs.hunger < 15) return 'Hangry';
    return '';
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
    if (this.condition) return { ok: false, reason: 'Too hungry. Try the free meal in Rituals.' };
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

    if (act.season && act.season !== this.state.seasonEvent) return { ok: false, reason: 'Festival stall closed.' };
    if (act.strenuous && this.condition) {
      return { ok: false, reason: `${this.condition}. Rest or eat before sports.` };
    }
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
      if (this.catalog.items.some(item => item.unlock === act.milestone) &&
          !this.state.household.unlocks.includes(act.milestone)) this.state.household.unlocks.push(act.milestone);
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

  canPlaceItem(catalogId, gx, gz, rot = 0, movingUid = null) {
    if (![gx, gz, rot].every(Number.isInteger) || rot < 0 || rot > 3) {
      return { ok: false, reason: 'Invalid tile or rotation.' };
    }
    const item = this.catalog.items.find((i) => i.id === catalogId);
    if (!item) return { ok: false, reason: 'Catalog item not found.' };

    const tierDef = this.getHomeTierDef();
    if (!this.isUnlocked(item)) return { ok: false, reason: `Visit ${item.unlock} to unlock.` };
    if (item.minTier > this.state.homeTier) {
      return { ok: false, reason: `Requires Home Tier ${item.minTier}.` };
    }
    if (movingUid === null && this.state.ringgit < item.cost) {
      return { ok: false, reason: `Need RM ${item.cost} to buy ${item.name}.` };
    }

    const [w, d] = footprint(item, rot);
    if (gx < 0 || gz < 0 || gx + w > tierDef.gridWidth || gz + d > tierDef.gridDepth) {
      return { ok: false, reason: 'Outside home floor grid.' };
    }

    // Check overlap with existing placed items
    for (const placed of this.state.placedItems) {
      if (placed.uid === movingUid) continue;
      const def = this.catalog.items.find((i) => i.id === placed.catalogId);
      const [pw, pd] = footprint(def, placed.rot);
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
    const check = this.canPlaceItem(catalogId, gx, gz, rot);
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

  moveItem(uid, gx, gz, rot) {
    const placed = this.state.placedItems.find(p => p.uid === uid);
    if (!placed) return { ok: false, reason: 'Furniture not found.' };
    rot ??= placed.rot ?? 0;
    const check = this.canPlaceItem(placed.catalogId, gx, gz, rot, uid);
    if (!check.ok) return check;
    Object.assign(placed, { gx, gz, rot });
    return { ok: true, placed, message: `Moved ${check.item.name}.` };
  }

  sellItem(uid) {
    const index = this.state.placedItems.findIndex(p => p.uid === uid);
    const item = this.catalog.items.find(i => i.id === this.state.placedItems[index]?.catalogId);
    if (!item) return { ok: false, reason: 'Furniture not found.' };
    const refund = resaleValue(item);
    this.state.placedItems.splice(index, 1);
    this.state.ringgit += refund;
    return { ok: true, refund, message: `Sold ${item.name} for +RM ${refund}.` };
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

    if (eventObj.arc) {
      const { id, index } = eventObj.arc;
      const arc = this.events.arcs.find(a => a.id === id);
      const current = this.state.activeArcs[0];
      if (!arc || index !== (current?.index || 0) || (current && (id !== current.id || current.nextDay > this.state.day))) {
        return { ok: false, reason: 'Chapter unavailable.' };
      }
      const history = [...(current?.history || []), { day: this.state.day, choice: choice.label, outcome: choice.outcomeText }];
      this.state.activeArcs = index + 1 === arc.chapters.length ? [] :
        [{ id, index: index + 1, choiceIndex, nextDay: this.state.day + 1, history }];
    }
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
