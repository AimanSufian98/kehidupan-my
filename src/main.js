/**
 * Main entry point for Kehidupan MY.
 * Loads data/*.json registries, initializes Three.js scene + OrbitControls,
 * wires click-to-move, furniture placement, hub/NPC interactions,
 * simulation tick loop, auto-saving, and Gemini Storyteller triggers.
 */

import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

import { annexDepth } from './interiors.js';
import { buildDistance, buildInsets, homeView, renderRatio } from './viewport.js';
import { route, advance, routine } from './navigation.js';
import { TamanAudio } from './audio.js';
import { loadSave, persistSave } from './save_system.js';
import { applyRelationshipDeltas, SimEngine } from './sim_engine.js';
import { GeminiDirector } from './gemini_director.js';
import { TamanWorld, WORLD_HUBS } from './world.js';
import { CELL_SIZE, HOME_ORIGIN, HomeBuilder } from './home_builder.js';
import { animateCharacterMesh, buildCharacterMesh } from './character_builder.js';
import { HudController } from './hud.js';

async function loadJson(path) {
  const res = await fetch(path);
  if (!res.ok) throw new Error(`Failed to load ${path}: HTTP ${res.status}`);
  return res.json();
}

async function createRenderer(canvas, portrait = false) {
  const options = { alpha: portrait, antialias: true, powerPreference: 'high-performance' };
  const context = canvas.getContext('webgl2', options);
  if (context) return new THREE.WebGLRenderer({ canvas, context, ...options });
  const { SoftwareRenderer } = await import('./software_renderer.js');
  return new SoftwareRenderer(canvas, portrait);
}

async function boot() {
  const [characters, catalog, careers, activities, events] = await Promise.all([
    loadJson('./data/characters.json'),
    loadJson('./data/catalog.json'),
    loadJson('./data/careers.json'),
    loadJson('./data/activities.json'),
    loadJson('./data/events.json')
  ]);

  const registries = { characters, catalog, careers, activities, events };
  const initialState = loadSave();
  const engine = new SimEngine(initialState, registries);
  const gemini = new GeminiDirector(events, { proxy: document.querySelector('meta[name="story-worker"]')?.content });

  // Three.js Renderer with crisp 200%-capped HiDPI
  const canvas = document.getElementById('scene-canvas');
  const renderer = await createRenderer(canvas);
  const touch = matchMedia('(pointer: coarse)');
  function sizeRenderer() {
    renderer.setPixelRatio(renderRatio(innerWidth, innerHeight, devicePixelRatio, touch.matches));
    renderer.setSize(innerWidth, innerHeight, false);
  }
  sizeRenderer();
  renderer.shadowMap.enabled = true;
  // Reuse the shadow map between updates on phones.
  renderer.shadowMap.autoUpdate = !touch.matches;
  let shadowTime = -1;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.06;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(44, window.innerWidth / window.innerHeight, 0.2, 420);
  camera.position.copy(WORLD_HUBS.overview.cam);

  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;
  controls.dampingFactor = 0.07;
  controls.maxPolarAngle = Math.PI / 2.02;
  controls.minDistance = 4.2;
  controls.maxDistance = 82;
  controls.target.copy(WORLD_HUBS.overview.target);

  // Build 3D World & Dynamic Home
  const world = new TamanWorld(scene, registries);
  const homeBuilder = new HomeBuilder(scene, catalog);
  homeBuilder.rebuild(engine.state);

  // Build Player & NPCs from data/characters.json
  let playerMesh = null;

  function spawnPlayer(avatarAppearance) {
    const prevPos = playerMesh ? playerMesh.position.clone() : homeBuilder.getHomeEntryWorldPosition();
    if (playerMesh) {
      scene.remove(playerMesh);
      playerMesh.userData.faceCtrl?.dispose();
      playerMesh.traverse(obj => { obj.geometry?.dispose(); obj.material?.dispose(); });
    }
    if (!playerMesh && homeBuilder.currentTier === 1) prevPos.copy(HOME_ORIGIN).add(new THREE.Vector3(0.7,0,0.52));
    playerMesh = buildCharacterMesh(avatarAppearance, characters, {
      isPlayer: true,
      label: avatarAppearance.name || 'Player'
    });
    playerMesh.position.copy(prevPos);
    scene.add(playerMesh);
  }
  spawnPlayer(engine.state.avatar);

  const npcMeshes = [];
  for (const npc of characters.npcs) {
    const mesh = buildCharacterMesh(npc.appearance, characters, {
      npcId: npc.id,
      label: `${npc.name} (${npc.role})`
    });
    mesh.position.set(...npc.position);
    mesh.userData.interactType = 'npc';
    mesh.userData.npcId = npc.id;
    scene.add(mesh);
    const bubble = document.createElement('span');
    bubble.className = 'greeting';
    document.body.append(bubble);
    npcMeshes.push({ def: npc, mesh, bubble });
  }

  // Reuse one small canvas and render only when an outfit/face changes.
  let portrait;
  async function previewAvatar(appearance, container) {
    if (!portrait) {
      portrait = await createRenderer(document.createElement('canvas'), true);
      portrait.setSize(260, 332, false);
      portrait.domElement.setAttribute('aria-label', 'Current character appearance');
    }
    const stage = new THREE.Scene();
    const lens = new THREE.OrthographicCamera(-0.62, 0.62, 0.79, -0.79, 0.1, 12);
    lens.position.set(0.65, 1.38, 3.6);
    lens.lookAt(0, 1.15, 0);
    const key = new THREE.DirectionalLight(0xfff0d4, 2.2);
    key.position.set(2.2, 3.6, 3.5);
    const rim = new THREE.DirectionalLight(0xffc987, 0.75);
    rim.position.set(-2.4, 2.2, -2.5);
    const model = buildCharacterMesh(appearance, characters, {});
    stage.add(new THREE.HemisphereLight(0xfff9ea, 0xeed5c1, 1.65), key, rim, model);
    container.append(portrait.domElement);
    portrait.render(stage, lens);
    model.userData.faceCtrl?.dispose();
    model.traverse(obj => { obj.geometry?.dispose(); obj.material?.dispose(); });
  }

  // Camera Smooth Focus State
  let camAnim = null;
  let focused = 'home';
  let room = null;
  let streetFollow = false;
  function focusCamera(hubKey) {
    document.querySelectorAll('.cam-btn').forEach(b => b.classList.toggle('active', b.dataset.cam === hubKey));
    focused = hubKey;
    streetFollow = hubKey === 'street';
    const selected = document.querySelector('.cam-btn.active');
    selected?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    const preset = WORLD_HUBS[hubKey] || WORLD_HUBS.overview;
    camAnim = {
      camGoal: preset.cam.clone(),
      targetGoal: preset.target.clone(),
      alpha: 0
    };
    if (hubKey === 'street' && playerMesh) {
      const p = playerMesh.position;
      camAnim.camGoal.set(p.x, p.y + 3.1, p.z + 7.2);
      camAnim.targetGoal.set(p.x - 1.5, p.y + 4.4, p.z - 26);
    }
    if (hubKey === 'home') {
      const tier = homeBuilder.currentTier;
      const extension = tier === 1 ? annexDepth : 0;
      const view = homeView(innerWidth,innerHeight,frameViewport(),homeBuilder.gridWidth * CELL_SIZE,
        extension, tier === 3 ? 5.2 : 3, camera.fov);
      camAnim.targetGoal.copy(HOME_ORIGIN);
      camAnim.targetGoal.y = homeBuilder.floorElevation + view.centre;
      camAnim.targetGoal.z -= extension / 2;
      camAnim.camGoal.set(view.x,view.y,view.z).add(camAnim.targetGoal);
    }
    if (hubKey === 'market' && camera.aspect < 0.9) {
      camAnim.targetGoal.z = engine.state.seasonEvent ? 12.9 : 10.75;
      camAnim.camGoal.set(-11, 16, camAnim.targetGoal.z + 16);
    }
  }

  // Build Mode State
  const sound = new TamanAudio(document.getElementById('btn-sound'), document.getElementById('volume'));
  let previousBalance = engine.state.ringgit;
  let build = null;

  function preview(tile) {
    build.tile = tile;
    const { item, rot, uid } = build;
    const check = tile && engine.canPlaceItem(item.id, tile.gx, tile.gz, rot, uid);
    homeBuilder.updateGhostPreview(tile && item, tile?.gx, tile?.gz, check?.ok, rot);
    hud.setBuildBanner(build, check?.ok);
    return check;
  }

  function finishEdit(result) {
    if (!result.ok) return hud.toast(result.reason, 'warn');
    hud.cb.onCancelBuildMode();
    homeBuilder.rebuildFurniture(engine.state.placedItems);
    saveNow();
    hud.renderHud();
    hud.toast(result.message);
  }
  let simSpeed = 1;
  let simAccumulatorSec = 0;
  let eventLoading = false;

  let path = [];
  let action = null;
  const progress = document.createElement('progress');
  progress.className = 'action-progress';
  progress.hidden = true;
  document.body.append(progress);
  const projected = new THREE.Vector3();
  function overhead(el, mesh, height) {
    projected.copy(mesh.position);
    projected.y += height;
    projected.project(camera);
    el.hidden = projected.z > 1 || projected.z < -1;
    el.style.transform = `translate(-50%, -100%) translate(${(projected.x + 1) * innerWidth / 2}px, ${(1 - projected.y) * innerHeight / 2}px)`;
  }

  function obstacles() {
    return [...world.obstacles, ...homeBuilder.obstacles()];
  }

  function travel(destination, task = null) {
    if (action) return hud.toast('Finish your current action first.');
    path = route(playerMesh.position, destination, obstacles());
    action = task;
    if (!task) {
      if (!simSpeed && path.length) document.querySelector('[data-speed="1"]').click();
      return;
    }
    hud.closeDrawer();
    task.elapsed = 0;
    task.duration = Math.max(1.1, Math.min(4.5, (task.minutes || 30) / 30));
    progress.setAttribute('aria-label', task.label);
    if (!simSpeed) document.querySelector('[data-speed="1"]').click();
    hud.toast(task.label);
    if (task.hub) focusCamera(task.hub);
    if (task.hub === 'market') {
      camAnim.targetGoal.z = destination.z;
      camAnim.camGoal.z = destination.z + 4;
    }
  }

  function tickEffects(info) {
    if (info?.weatherChanged && info.weather === 'tropical_rain') {
      hud.toast('⛈️ Tropical rain in Klang Valley! Delivery surge active.');
    }
    if (!info?.dayRolled) return;
    saveNow();
    if (info.billed) {
      hud.toast('Weekly rent, TNB and Wi-Fi are due.', 'warn');
      hud.openBills();
    } else if (engine.state.activeArcs[0]?.nextDay <= engine.state.day ||
      engine.state.day - engine.state.lastGeminiEventDay >= 2) {
      hud.cb.onTriggerStoryEvent();
    }
  }

  function updatePeople(delta, elapsed) {
    const running = !document.hidden && !room && !build && hud.el.modalBackdrop.classList.contains('hidden');
    const speed = running ? simSpeed : 0;
    advance(playerMesh, path, speed * delta * 7);
    const arrived = !path.length && action;
    playerMesh.position.y = homeBuilder.heightAt(playerMesh.position);
    progress.hidden = true;
    if (arrived) {
      if (action.faceWall) playerMesh.rotation.y = Math.PI;
      if (action.hub === 'market') playerMesh.rotation.y = -Math.PI / 2;
      action.elapsed += delta * speed;
      if (action.furniture) {
        const item = action.furniture;
        playerMesh.rotation.y = item.rotation.y + (action.pose === 'work' || action.pose === 'eat' ? Math.PI : 0);
        if (action.pose === 'sleep') playerMesh.position.y += 0.57;
        if (action.pose === 'sit') playerMesh.position.y += 0.1;
      }
      progress.value = Math.min(1, action.elapsed / action.duration);
      overhead(progress, playerMesh, 2.65);
      if (progress.value >= 1) {
        const done = action;
        action = null;
        progress.hidden = true;
        const result = done.finish();
        if (result?.ok) {
          if (done.meow) sound.meow();
          saveNow();
          hud.renderHud();
          hud.toast(result.message);
          tickEffects(result.tickInfo);
        } else if (result?.reason) hud.toast(result.reason, 'warn');
        if (done.furniture) {
          const exit = homeBuilder.currentTier === 1 ? HOME_ORIGIN : homeBuilder.getHomeEntryWorldPosition();
          path = route(playerMesh.position, exit, obstacles());
        }
      }
    }
    const needs = engine.state.needs;
    const playerMood =
      needs.energy < 30 ? 'tired' : needs.hunger < 30 ? 'hungry' : needs.social > 75 ? 'happy' : 'neutral';
    animateCharacterMesh(playerMesh, elapsed, path.length > 0 && speed > 0, arrived && action?.pose, playerMood);

    const occupied = {};
    for (const [i, npc] of npcMeshes.entries()) {
      const home = engine.state.household.companion?.npcId === npc.def.id &&
        (engine.state.timeMinutes >= 1140 || engine.state.timeMinutes < 420);
      const slot = home ? { hub: 'home', greeting: 'Welcome home!' } : routine(npc.def, engine.state.timeMinutes);
      npc.hub = slot.hub;
      const count = occupied[slot.hub] || 0;
      occupied[slot.hub] = count + 1;
      const key = slot.hub + count;
      if (npc.key !== key) {
        const goal = WORLD_HUBS[slot.hub].pos.clone();
        goal.x += count ? 1.6 : -0.65;
        npc.path = route(npc.mesh.position, goal, obstacles());
        if (!npc.key && npc.path.length) {
          const end = npc.path.at(-1);
          npc.mesh.position.set(end.x, 0, end.z);
          npc.path = [];
        }
        npc.key = key;
        npc.bubble.textContent = `${npc.def.name} · ${slot.greeting}`;
      }
      advance(npc.mesh, npc.path, speed * delta * 2.4);
      npc.mesh.position.y = homeBuilder.heightAt(npc.mesh.position);
      animateCharacterMesh(npc.mesh, elapsed + i * 1.4, npc.path.length > 0 && speed > 0);
      npc.bubble.hidden = true;
      const clear = !action || playerMesh.position.distanceTo(npc.mesh.position) > 3.6;
      if (clear && !build && !npc.path.length && (camera.position.distanceTo(npc.mesh.position) < 24 ||
        Math.floor(elapsed / 4) % npcMeshes.length === i)) overhead(npc.bubble, npc.mesh, 2.05 + count * 0.95);
    }
  }

  let storageWarning = false;
  function saveNow() {
    if (engine.state.ringgit > previousBalance) sound.coins();
    previousBalance = engine.state.ringgit;
    if (!persistSave(engine.state) && !storageWarning) {
      storageWarning = true;
      hud.toast('Autosave unavailable. Export your game in Settings before leaving.', 'warn');
    }
  }

  const hud = new HudController({
    engine,
    registries,
    geminiDirector: gemini,
    callbacks: {
      onFocusCamera: (key) => focusCamera(key),
      onSetSpeed: (spd) => {
        simSpeed = spd;
      },
      onPreviewAvatar: previewAvatar,
      onSaveAvatar: (draft) => {
        engine.updateAvatar(draft);
        spawnPlayer(engine.state.avatar);
        saveNow();
        hud.renderHud();
        hud.toast(`Welcome to the Taman, ${engine.state.avatar.name}!`);
      },
      onHousehold: (role, id) => {
        const result = engine.changeHousehold(role, id);
        if (role === 'adopt' && result.ok) sound.meow();
        hud.toast(result.message || result.reason);
        saveNow();
        hud.renderHud();
      },
      onPayBills: () => {
        const result = engine.payBills();
        hud.toast(result.message || result.reason);
        saveNow();
        hud.renderHud();
      },
      onUpgradeHome: () => {
        if (action) return hud.toast('Finish your current action first.');
        const res = engine.upgradeHome();
        if (!res.ok) {
          hud.toast(res.reason, 'warn');
          return;
        }
        homeBuilder.rebuild(engine.state);
        focusCamera('home');
        saveNow();
        hud.renderHud();
        hud.toast(res.message);
      },
      onStartBuildMode: (catalogId, placed) => {
        if (action) return hud.toast('Finish your current action first.');
        path = [];
        const item = catalog.items.find(i => i.id === catalogId);
        if (!item) return;
        build = { item, uid: placed?.uid ?? null, rot: placed?.rot ?? 0 };
        for (const mesh of homeBuilder.interactiveFurniture) mesh.visible = mesh.userData.uid !== build.uid;
        homeBuilder.setBuildModeVisible(true);
        preview(placed ? { gx: placed.gx, gz: placed.gz } : null);
        hud.closeDrawer();
        frameBuild();
      },
      onCancelBuildMode: () => {
        build = null;
        for (const mesh of homeBuilder.interactiveFurniture) mesh.visible = true;
        homeBuilder.setBuildModeVisible(false);
        hud.setBuildBanner(null);
        frameViewport();
        focusCamera('home');
        hud.showTooltip(null);
      },
      onRotate: () => {
        if (!build) return;
        build.rot = (build.rot + 1) % 4;
        preview(build.tile);
      },
      onConfirm: () => {
        if (!build?.tile) return;
        const { item, uid, rot, tile: { gx, gz } } = build;
        finishEdit(uid ? engine.moveItem(uid, gx, gz, rot) : engine.placeItem(item.id, gx, gz, rot));
      },
      onSell: uid => action ? hud.toast('Finish your current action first.') : finishEdit(engine.sellItem(uid)),
      onUseItem: uid => {
        const mesh = homeBuilder.interactiveFurniture.find(m => m.userData.uid === uid);
        if (!mesh) return;
        const item = catalog.items.find(i => i.id === mesh.userData.catalogId);
        const use = item.interaction;
        const pose = use.pose || ({ sleep: 'sleep', decor: 'sit', kitchen: 'eat' }[item.category] || 'work');
        const target = mesh.position.clone().add(HOME_ORIGIN);
        if (pose !== 'sleep' && !['sofa', 'chair', 'mat'].includes(item.meshType)) {
          target.add(new THREE.Vector3(0, 0, 1).applyQuaternion(mesh.quaternion));
        }
        travel(target, {
          hub: 'home', label: use.label, pose, furniture: mesh, minutes: use.durationMin,
          finish: () => engine.interactWithPlacedItem(uid)
        });
      },
      onWorkCareer: careerId => {
        const { ok, job, reason } = engine.canWorkCareer(careerId);
        if (!ok) return hud.toast(reason, 'warn');
        travel(WORLD_HUBS[job.locationHub].pos, {
          hub: job.locationHub, label: job.title, minutes: job.durationMin, pose: 'work',
          finish: () => engine.workCareer(careerId)
        });
      },
      onPerformActivity: (activityId, destination) => {
        const act = activities.activities.find(a => a.id === activityId);
        if (!act) return;
        const cat = activityId === 'pet_taman_cat';
        const stall = world.stalls.find(s => s.userData.activity === activityId && s.visible);
        const fixed = homeBuilder.getTierDef(engine.state.homeTier).fixtures?.find(f => f.activity === activityId);
        const fixturePos = fixed && HOME_ORIGIN.clone().add(new THREE.Vector3(fixed.position[0],0,fixed.position[1]));
        const target = destination || fixturePos || stall?.userData.destination || (cat && world.cats[0].mesh.position) || WORLD_HUBS[act.hub].pos;
        travel(target, {
          hub: cat && engine.state.household.oyen ? 'home' : act.hub, label: act.shortLabel, pose: act.pose, faceWall: !!fixed, minutes: act.durationMin, meow: cat,
          finish: () => engine.performActivity(activityId)
        });
      },
      onChatNpc: npcId => {
        const person = npcMeshes.find(n => n.def.id === npcId);
        if (!person) return;
        const target = person.mesh.position.clone();
        target.z += 1;
        travel(target, {
          hub: person.hub, label: `Chat with ${person.def.name}`,
          pose: 'sit', finish: () => { hud.cb.onDialogue(person.def, engine.state); }
        });
      },
      onDialogue: async (npc, state) => {
        const tierName = engine.getHomeTierDef().name;
        const dialogue = await gemini.generateNeighbourDialogue(npc, engine.state, tierName);
        if (state !== engine.state || room || build || !hud.el.modalBackdrop.classList.contains('hidden')) return;
        applyRelationshipDeltas(engine.state, { [npc.id]: dialogue.relationshipDelta });
        engine.state.needs.social = Math.min(100, engine.state.needs.social + 10);
        saveNow();
        hud.renderHud();
        hud.openDialogueModal(npc, dialogue);
      },
      onTriggerStoryEvent: async (chapter = false) => {
        if (eventLoading || action) return;
        eventLoading = true;
        hud.toast(gemini.hasApiKey() ? '✨ Asking Gemini Storyteller for a Malaysian moment...' : '📖 Drawing a Malaysian Taman event...');
        try {
          const state = engine.state;
          const ev = chapter ? await gemini.chapter(state) :
            await gemini.generateLifeEvent(state, engine.getHomeTierDef().name);
          if (!ev) return;
          if (state !== engine.state || room || build || !hud.el.modalBackdrop.classList.contains('hidden')) return;
          hud.openEventModal(ev);
        } finally {
          eventLoading = false;
        }
      },
      onResolveEvent: (eventObj, choiceIndex) => {
        const res = engine.resolveEventChoice(eventObj, choiceIndex);
        if (res.ok) {
          saveNow();
          hud.renderHud();
          hud.toast(res.message);
        }
      },
      onImportSave: (importedState) => {
        path = [];
        action = null;
        pauseAtCheckpoint();
        previousBalance = importedState.ringgit;
        hud.closeDrawer();
        engine.state = importedState;
        engine.syncEnvironment();
        homeBuilder.rebuild(engine.state);
        spawnPlayer(engine.state.avatar);
        playerMesh.position.copy(HOME_ORIGIN).add(new THREE.Vector3(0.7,0,0.52));
        saveNow();
        hud.renderHud();
        focusCamera('home');
        hud.toast(`Loaded save from Day ${engine.state.day}!`);
      }
    }
  });

  const header = document.querySelector('.top-bar');
  const footer = document.querySelector('.bottom-hud');
  const tourBar = document.querySelector('.room-tour');
  function viewRoom(zone) {
    room = zone;
    document.body.classList.toggle('touring', !!zone);
    hud.closeDrawer();
    hud.showTooltip(null);
    if (!zone) {
      controls.minDistance = 7;
      focusCamera('home');
      return;
    }
    controls.minDistance = 2.8;
    const studio = homeBuilder.currentTier === 1;
    tourBar.querySelectorAll('[data-room]').forEach(button => {
      button.hidden = !studio && button.dataset.room !== 'lounge';
      button.classList.toggle('active',button.dataset.room === zone);
    });
    const available = innerHeight - frameViewport();
    const [x,z,span] = zone === 'lounge' ? [-0.58,0.47,5.6] :
      zone === 'kitchen' ? [-1.21,-4.48,3.95] : [1.78,-4.46,2.96];
    const targetGoal = HOME_ORIGIN.clone().add(new THREE.Vector3(x,homeBuilder.floorElevation+1,z));
    const vector = new THREE.Vector3(zone === 'bath' ? 0.5 : 0.34,0.52,1);
    const scale = Math.max(span/innerWidth, (zone === 'lounge' ? 4.5 : 3.65)/available);
    vector.setLength(0.5*innerHeight*scale/Math.tan(camera.fov*Math.PI/360));
    camAnim = { camGoal: targetGoal.clone().add(vector), targetGoal, alpha:0 };
  }
  document.getElementById('interiors').onclick = () => viewRoom('lounge');
  document.getElementById('exit-tour').onclick = () => viewRoom(null);
  for (const btn of tourBar.querySelectorAll('[data-room]')) btn.onclick = () => viewRoom(btn.dataset.room);
  function frameViewport() {
    const { top, bottom } = build
      ? buildInsets(innerHeight, hud.el.buildBanner.getBoundingClientRect())
      : room ? { top: tourBar.getBoundingClientRect().bottom, bottom: 0 }
      : { top: header.getBoundingClientRect().bottom, bottom: innerHeight - footer.getBoundingClientRect().top };
    // Shift only the optical centre. Raycasts still use the entire canvas.
    camera.setViewOffset(innerWidth, innerHeight, 0, (bottom - top) / 2, innerWidth, innerHeight);
    return top + bottom;
  }

  function frameBuild() {
    const insets = frameViewport();
    const distance = buildDistance(innerWidth, innerHeight, insets, homeBuilder.gridWidth * CELL_SIZE, camera.fov);
    const targetGoal = HOME_ORIGIN.clone();
    targetGoal.y = homeBuilder.floorElevation;
    const camGoal = new THREE.Vector3(0.12, 0.92, 0.4).setLength(distance).add(targetGoal);
    camAnim = { camGoal, targetGoal, alpha: 0 };
  }
  new ResizeObserver(() => {
    if (!room && !build && focused === 'home') focusCamera('home');
    else frameViewport();
  }).observe(footer);
  new ResizeObserver(frameViewport).observe(header);
  focusCamera('home');
  camera.position.copy(camAnim.camGoal);
  controls.target.copy(camAnim.targetGoal);
  camAnim = null;

  // Resume only on request. A restored clock must not advance while the
  // player is checking the room or reading the playbook.
  function pauseAtCheckpoint() {
    simAccumulatorSec = 0;
    document.querySelector('[data-speed="0"]').click();
  }
  pauseAtCheckpoint();

  // Expose debug hook for automated browser verification
  window.__KEHIDUPAN_MY__ = {
    engine,
    hud,
    camera, homeBuilder, sound, world, npcMeshes,
    getAction: () => action?.pose,
    focusCamera,
    getState: () => engine.state
  };

  // Raycasting for Hover, Build Mode Placement & 3D World Interactions
  const raycaster = new THREE.Raycaster();
  const pointer = new THREE.Vector2();
  let pointerDownPos = null;

  function updatePointer(e) {
    const rect = canvas.getBoundingClientRect();
    pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
  }

  function findInteractiveOwner(obj) {
    let cur = obj;
    while (cur) {
      if (cur.userData && cur.userData.interactType) return cur;
      cur = cur.parent;
    }
    return null;
  }

  canvas.addEventListener('pointermove', (e) => {
    updatePointer(e);
    raycaster.setFromCamera(pointer, camera);

    if (pointerDownPos && Math.hypot(e.clientX - pointerDownPos.x, e.clientY - pointerDownPos.y) > 7) {
      pointerDownPos = null;
      streetFollow = false;
    }
    if (room || e.pointerType === 'touch' || e.buttons) return;
    if (build) {
      const [hit] = raycaster.intersectObject(homeBuilder.floorHitMesh, false);
      const check = preview(hit ? homeBuilder.worldToGrid(hit.point) : null);
      hud.showTooltip(check?.ok ? 'Click to place' : check?.reason, e.clientX, e.clientY);
      return;
    }

    const targets = [
      ...homeBuilder.interactiveFurniture,
      ...Object.values(homeBuilder.fixtures).filter(group => group.isGroup),
      ...npcMeshes.map((n) => n.mesh),
      ...world.interactiveHubs
    ];
    const hits = raycaster.intersectObjects(targets, true);
    if (hits.length > 0) {
      const owner = findInteractiveOwner(hits[0].object);
      if (owner?.userData?.label) {
        hud.showTooltip(owner.userData.label, e.clientX, e.clientY);
        canvas.style.cursor = 'pointer';
        return;
      }
    }
    hud.showTooltip(null);
    canvas.style.cursor = 'grab';
  });

  canvas.addEventListener('pointerdown', (e) => {
    pointerDownPos = e.isPrimary ? { x: e.clientX, y: e.clientY, type: e.pointerType } : null;
    focused = null;
    camAnim = null; // Let user take over OrbitControls smoothly
  });

  canvas.addEventListener('pointercancel', () => { pointerDownPos = null; });
  canvas.addEventListener('click', (e) => {
    if (room || !pointerDownPos) return;
    const moved = Math.hypot(e.clientX - pointerDownPos.x, e.clientY - pointerDownPos.y);
    if (moved > 6) return; // Ignore orbit drags

    updatePointer(e);
    raycaster.setFromCamera(pointer, camera);

    hud.showTooltip(null);
    if (build) {
      const [hit] = raycaster.intersectObject(homeBuilder.floorHitMesh, false);
      if (!hit) return;
      const check = preview(homeBuilder.worldToGrid(hit.point));
      if (!check.ok) return hud.toast(check.reason, 'warn');
      if (pointerDownPos.type === 'mouse') hud.cb.onConfirm();
      return;
    }

    const [furniture] = raycaster.intersectObjects(homeBuilder.interactiveFurniture, true);
    if (furniture) {
      const { uid, catalogId } = findInteractiveOwner(furniture.object).userData;
      hud.selectFurniture(engine.state.placedItems.find(p => p.uid === uid), catalog.items.find(i => i.id === catalogId));
      return;
    }

    for (const fixed of homeBuilder.getTierDef(engine.state.homeTier).fixtures || []) {
      const group = homeBuilder.fixtures[fixed.zone];
      if (group && raycaster.intersectObject(group,true).length) {
        hud.cb.onPerformActivity(fixed.activity);
        return;
      }
    }

    // 2. Check NPC neighbour click
    const npcHits = raycaster.intersectObjects(npcMeshes.map((n) => n.mesh), true);
    if (npcHits.length > 0) {
      const owner = findInteractiveOwner(npcHits[0].object);
      if (owner?.userData?.npcId) {
        hud.cb.onChatNpc(owner.userData.npcId);
        return;
      }
    }

    // 3. Check world hub click (Mamak, Kopitiam, Matcha Bar, Pickleball, Guardhouse, Park)
    const hubHits = raycaster.intersectObjects(world.interactiveHubs, true);
    if (hubHits.length > 0) {
      const owner = findInteractiveOwner(hubHits[0].object);
      if (owner?.userData.activity) {
        const act = activities.activities.find(a => a.id === owner.userData.activity);
        hud.openModal(act.shortLabel, `<p>Pasar Malam · ${act.durationMin} min</p>
          <button id="order" class="primary-btn">Visit · RM ${act.costRinggit}</button>`);
        document.getElementById('order').onclick = () => {
          hud.closeModal();
          hud.cb.onPerformActivity(act.id);
        };
        return;
      }
      if (owner?.userData.cat) return hud.cb.onPerformActivity('pet_taman_cat', owner.position);
      const hubId = owner?.userData?.hubId;
      if (hubId) {
        const hubDefaultAct = {
          mamak: 'tapau_nasi_lemak',
          kopitiam: 'kopitiam_breakfast',
          matcha_bar: 'oat_matcha_run',
          pickleball: 'book_pickleball',
          guardhouse: engine.state.pendingParcels > 0 ? 'pickup_parcel' : null,
          taman_park: 'weekend_5k_run'
        }[hubId];

        if (hubDefaultAct) {
          hud.cb.onPerformActivity(hubDefaultAct);
        } else {
          hud.openDrawer('activities');
        }
        return;
      }
    }

    // 4. Walkable ground click-to-move
    if (world.groundMesh) {
      const gHits = raycaster.intersectObject(world.groundMesh, false);
      if (gHits.length > 0) {
        const p = gHits[0].point;
        travel(p);
      }
    }
  });

  window.addEventListener('keydown', (e) => {
    if (build && e.key.toLowerCase() === 'r' && !e.repeat && !e.ctrlKey && !e.metaKey) hud.cb.onRotate();
    if (e.key === 'Escape') {
      if (room) return viewRoom(null);
      if (build) {
        hud.cb.onCancelBuildMode();
      } else {
        hud.closeModal();
        hud.closeDrawer();
      }
    }
  });

  window.addEventListener('resize', () => {
    sizeRenderer();
    if (build) frameBuild();
    else if (room) viewRoom(room);
    else if (focused === 'home') focusCamera('home');
    else frameViewport();
  });

  // Mobile browsers can discard a background tab before the next autosave.
  window.addEventListener('pagehide', saveNow);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      saveNow();
      sound.ctx?.suspend().catch(() => {});
    } else if (sound.ctx?.state === 'suspended') {
      sound.ctx.resume().catch(() => {});
    }
  });

  // Main Animation & Simulation Loop
  const clock = new THREE.Clock();
  let autoSaveTimer = 0;

  function animate() {
    requestAnimationFrame(animate);
    const delta = Math.min(clock.getDelta(), 0.1);
    const elapsed = clock.elapsedTime;
    // Keep the last rendered frame behind dialogs. The avatar preview owns
    // its own canvas and only needs to render when its options change.
    if (!hud.el.modalBackdrop.classList.contains('hidden') && !camAnim) return;

    // Smooth camera focus transition
    if (camAnim) {
      camAnim.alpha = Math.min(1, camAnim.alpha + delta * 3.2);
      camera.position.lerp(camAnim.camGoal, delta * 5);
      controls.target.lerp(camAnim.targetGoal, delta * 5);
      if (camera.position.distanceTo(camAnim.camGoal) < 0.15) {
        camAnim = null;
      }
    } else if (streetFollow && !room && !build && playerMesh) {
      const p = playerMesh.position;
      const desiredCam = new THREE.Vector3(p.x, p.y + 3.0, p.z + 7.2);
      const desiredTarget = new THREE.Vector3(p.x - 1.2, p.y + 4.3, p.z - 26);
      camera.position.lerp(desiredCam, Math.min(1, delta * 3.2));
      controls.target.lerp(desiredTarget, Math.min(1, delta * 3.2));
    }
    controls.update();

    // Advance simulation clock (1 real second = 3 in-game minutes at 1x)
    if (!document.hidden && simSpeed > 0 && !room && !build && !action && hud.el.modalBackdrop.classList.contains('hidden')) {
      simAccumulatorSec += delta * simSpeed;
      if (simAccumulatorSec >= 1.0) {
        const steps = Math.floor(simAccumulatorSec);
        simAccumulatorSec -= steps;
        const before = engine.condition;
        const tickInfo = engine.tick(steps * 3);
        // Keep the same buttons under the finger as the clock advances.
        hud.renderHud(tickInfo.dayRolled || tickInfo.weatherChanged || before !== engine.condition);
        if (engine.condition && before !== engine.condition) {
          hud.toast(engine.condition + ' · Free food and rest in Taman Rituals.', 'warn');
        }

        tickEffects(tickInfo);
      }
    }

    autoSaveTimer += delta;
    if (autoSaveTimer >= 12) {
      autoSaveTimer = 0;
      saveNow();
    }

    updatePeople(delta, elapsed);
    sound.update(engine.state.weather, controls.target.distanceTo(WORLD_HUBS.mamak.target) < 9 ||
      playerMesh.position.distanceTo(WORLD_HUBS.mamak.pos) < 5);
    homeBuilder.animate(delta);
    world.updateFromState(engine.state, homeBuilder, delta, elapsed);
    if (!renderer.shadowMap.autoUpdate && elapsed >= shadowTime) {
      renderer.shadowMap.needsUpdate = true;
      shadowTime = elapsed + 0.1;
    }
    renderer.render(scene, camera);
  }

  animate();
  document.getElementById('boot-status').remove();
}

boot().catch((err) => {
  document.getElementById('boot-status').textContent = 'Could not load the Taman. Check your connection and reload.';
  console.error('Kehidupan MY boot error:', err);
});
