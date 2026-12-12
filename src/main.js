/**
 * Main entry point for Kehidupan MY.
 * Loads data/*.json registries, initializes Three.js scene + OrbitControls,
 * wires click-to-move, furniture placement, hub/NPC interactions,
 * simulation tick loop, auto-saving, and Gemini Storyteller triggers.
 */

import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

import { loadSave, persistSave, resetSave } from './save_system.js';
import { applyRelationshipDeltas, SimEngine } from './sim_engine.js';
import { GeminiDirector } from './gemini_director.js';
import { TamanWorld, WORLD_HUBS } from './world.js';
import { HOME_ORIGIN, HomeBuilder } from './home_builder.js';
import { animateCharacterMesh, buildCharacterMesh } from './character_builder.js';
import { HudController } from './hud.js';

async function loadJson(path) {
  const res = await fetch(path);
  if (!res.ok) throw new Error(`Failed to load ${path}: HTTP ${res.status}`);
  return res.json();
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
  const gemini = new GeminiDirector(events);

  // Three.js Renderer with crisp 200%-capped HiDPI
  const canvas = document.getElementById('scene-canvas');
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(window.innerWidth, window.innerHeight, false);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.06;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(44, window.innerWidth / window.innerHeight, 0.2, 160);
  camera.position.copy(WORLD_HUBS.overview.cam);

  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;
  controls.dampingFactor = 0.07;
  controls.maxPolarAngle = Math.PI / 2.15;
  controls.minDistance = 7;
  controls.maxDistance = 54;
  controls.target.copy(WORLD_HUBS.overview.target);

  // Build 3D World & Dynamic Home
  const world = new TamanWorld(scene);
  const homeBuilder = new HomeBuilder(scene, catalog);
  homeBuilder.rebuild(engine.state);

  // Build Player & NPCs from data/characters.json
  let playerMesh = null;
  let playerTargetPos = homeBuilder.getHomeEntryWorldPosition();

  function spawnPlayer(avatarAppearance) {
    const prevPos = playerMesh ? playerMesh.position.clone() : homeBuilder.getHomeEntryWorldPosition();
    if (playerMesh) scene.remove(playerMesh);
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
    npcMeshes.push({ def: npc, mesh });
  }

  // Camera Smooth Focus State
  let camAnim = null;
  function focusCamera(hubKey) {
    const preset = WORLD_HUBS[hubKey] || WORLD_HUBS.overview;
    camAnim = {
      camGoal: preset.cam.clone(),
      targetGoal: preset.target.clone(),
      alpha: 0
    };
  }

  // Build Mode State
  let buildCatalogId = null;
  let simSpeed = 1;
  let simAccumulatorSec = 0;
  let eventLoading = false;

  function saveNow() {
    persistSave(engine.state);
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
      onPreviewAvatar: (draft) => {
        spawnPlayer(draft);
      },
      onSaveAvatar: (draft) => {
        engine.updateAvatar(draft);
        spawnPlayer(engine.state.avatar);
        saveNow();
        hud.renderHud();
        hud.toast(`Welcome to the Taman, ${engine.state.avatar.name}!`);
      },
      onUpgradeHome: () => {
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
      onStartBuildMode: (catalogId) => {
        const def = catalog.items.find((i) => i.id === catalogId);
        if (!def) return;
        buildCatalogId = catalogId;
        homeBuilder.setBuildModeVisible(true);
        hud.setBuildBanner(def.name);
        hud.closeDrawer();
        focusCamera('home');
      },
      onCancelBuildMode: () => {
        buildCatalogId = null;
        homeBuilder.setBuildModeVisible(false);
        hud.setBuildBanner(null);
      },
      onWorkCareer: (careerId) => {
        const res = engine.workCareer(careerId);
        if (!res.ok) {
          hud.toast(res.reason, 'warn');
          return;
        }
        const hub = WORLD_HUBS[res.job.locationHub];
        if (hub) playerTargetPos = hub.pos.clone();
        saveNow();
        hud.renderHud();
        hud.toast(res.message);
      },
      onPerformActivity: (activityId) => {
        const res = engine.performActivity(activityId);
        if (!res.ok) {
          hud.toast(res.reason, 'warn');
          return;
        }
        const hub = WORLD_HUBS[res.activity.hub];
        if (hub) playerTargetPos = hub.pos.clone();
        saveNow();
        hud.renderHud();
        hud.toast(res.message);
      },
      onChatNpc: async (npcId) => {
        const npc = characters.npcs.find((n) => n.id === npcId);
        if (!npc) return;
        playerTargetPos = new THREE.Vector3(npc.position[0], 0, npc.position[2] + 1.1);
        hud.toast(`Walking over to chat with ${npc.name}...`);
        const tierName = engine.getHomeTierDef().name;
        const dialogue = await gemini.generateNeighbourDialogue(npc, engine.state, tierName);
        applyRelationshipDeltas(engine.state, { [npc.id]: dialogue.relationshipDelta });
        engine.state.needs.social = Math.min(100, engine.state.needs.social + 10);
        saveNow();
        hud.renderHud();
        hud.openDialogueModal(npc, dialogue);
      },
      onTriggerStoryEvent: async () => {
        if (eventLoading) return;
        eventLoading = true;
        hud.toast(gemini.hasApiKey() ? '✨ Asking Gemini Storyteller for a Malaysian moment...' : '📖 Drawing a Malaysian Taman event...');
        try {
          const ev = await gemini.generateLifeEvent(engine.state, engine.getHomeTierDef().name);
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
        engine.state = importedState;
        engine.syncEnvironment();
        homeBuilder.rebuild(engine.state);
        spawnPlayer(engine.state.avatar);
        saveNow();
        hud.renderHud();
        hud.toast(`Loaded save from Day ${engine.state.day}!`);
      },
      onResetSave: () => {
        engine.state = resetSave();
        engine.syncEnvironment();
        homeBuilder.rebuild(engine.state);
        spawnPlayer(engine.state.avatar);
        hud.renderHud();
        hud.toast('Started a fresh Kehidupan MY save.');
      }
    }
  });

  // Expose debug hook for automated browser verification
  window.__KEHIDUPAN_MY__ = {
    engine,
    hud,
    focusCamera,
    getState: () => engine.state
  };

  // Raycasting for Hover, Build Mode Placement & 3D World Interactions
  const raycaster = new THREE.Raycaster();
  const pointer = new THREE.Vector2();
  let pointerDownPos = { x: 0, y: 0 };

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

    if (buildCatalogId && homeBuilder.floorHitMesh) {
      const hits = raycaster.intersectObject(homeBuilder.floorHitMesh, false);
      if (hits.length > 0) {
        const { gx, gz } = homeBuilder.worldToGrid(hits[0].point);
        const check = engine.canPlaceItem(buildCatalogId, gx, gz);
        const def = catalog.items.find((i) => i.id === buildCatalogId);
        homeBuilder.updateGhostPreview(def, gx, gz, check.ok);
        hud.showTooltip(check.ok ? `Click to place ${def.name} (-RM ${def.cost})` : check.reason, e.clientX, e.clientY);
      } else {
        homeBuilder.updateGhostPreview(null, 0, 0, false);
        hud.showTooltip(null);
      }
      return;
    }

    const targets = [
      ...homeBuilder.interactiveFurniture,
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
    pointerDownPos = { x: e.clientX, y: e.clientY };
    camAnim = null; // Let user take over OrbitControls smoothly
  });

  canvas.addEventListener('pointerup', (e) => {
    const moved = Math.hypot(e.clientX - pointerDownPos.x, e.clientY - pointerDownPos.y);
    if (moved > 6) return; // Ignore orbit drags

    updatePointer(e);
    raycaster.setFromCamera(pointer, camera);

    // Build mode placement click
    if (buildCatalogId && homeBuilder.floorHitMesh) {
      const hits = raycaster.intersectObject(homeBuilder.floorHitMesh, false);
      if (hits.length > 0) {
        const { gx, gz } = homeBuilder.worldToGrid(hits[0].point);
        const res = engine.placeItem(buildCatalogId, gx, gz, 0);
        if (!res.ok) {
          hud.toast(res.reason, 'warn');
          return;
        }
        homeBuilder.rebuildFurniture(engine.state.placedItems);
        buildCatalogId = null;
        homeBuilder.setBuildModeVisible(false);
        hud.setBuildBanner(null);
        saveNow();
        hud.renderHud();
        hud.toast(res.message);
      }
      return;
    }

    // 1. Check home furniture click
    const furnHits = raycaster.intersectObjects(homeBuilder.interactiveFurniture, true);
    if (furnHits.length > 0) {
      const owner = findInteractiveOwner(furnHits[0].object);
      if (owner?.userData?.uid) {
        const res = engine.interactWithPlacedItem(owner.userData.uid);
        playerTargetPos = HOME_ORIGIN.clone().add(new THREE.Vector3(0, 0, 2.2));
        if (res.ok) {
          saveNow();
          hud.renderHud();
          hud.toast(res.message);
        } else {
          hud.toast(res.reason, 'warn');
        }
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
      const hubId = owner?.userData?.hubId;
      if (hubId) {
        const hubPos = WORLD_HUBS[hubId]?.pos;
        if (hubPos) playerTargetPos = hubPos.clone();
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
        playerTargetPos = new THREE.Vector3(
          Math.max(-24, Math.min(24, p.x)),
          0,
          Math.max(-18, Math.min(22, p.z))
        );
      }
    }
  });

  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      if (buildCatalogId) {
        hud.cb.onCancelBuildMode();
      } else {
        hud.closeModal();
        hud.closeDrawer();
      }
    }
  });

  window.addEventListener('resize', () => {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(window.innerWidth, window.innerHeight, false);
  });

  // Main Animation & Simulation Loop
  const clock = new THREE.Clock();
  let autoSaveTimer = 0;

  function animate() {
    requestAnimationFrame(animate);
    const delta = Math.min(clock.getDelta(), 0.1);
    const elapsed = clock.elapsedTime;

    // Smooth camera focus transition
    if (camAnim) {
      camAnim.alpha = Math.min(1, camAnim.alpha + delta * 3.2);
      camera.position.lerp(camAnim.camGoal, delta * 5);
      controls.target.lerp(camAnim.targetGoal, delta * 5);
      if (camera.position.distanceTo(camAnim.camGoal) < 0.15) {
        camAnim = null;
      }
    }
    controls.update();

    // Advance simulation clock (1 real second = 3 in-game minutes at 1x)
    if (simSpeed > 0) {
      simAccumulatorSec += delta * simSpeed;
      if (simAccumulatorSec >= 1.0) {
        const steps = Math.floor(simAccumulatorSec);
        simAccumulatorSec -= steps;
        const tickInfo = engine.tick(steps * 3);
        hud.renderHud();

        if (tickInfo.weatherChanged && tickInfo.weather === 'tropical_rain') {
          hud.toast('⛈️ 4:00 PM Tropical Rainstorm rolled into Klang Valley! Delivery rain surge active.');
        }
        if (tickInfo.dayRolled) {
          saveNow();
          // Periodically fire dynamic story event every 2 days
          if (engine.state.day - (engine.state.lastGeminiEventDay || 0) >= 2 && !eventLoading) {
            hud.cb.onTriggerStoryEvent();
          }
        }
      }
    }

    autoSaveTimer += delta;
    if (autoSaveTimer >= 12) {
      autoSaveTimer = 0;
      saveNow();
    }

    // Move & animate player avatar smoothly toward click target
    if (playerMesh && playerTargetPos) {
      const dx = playerTargetPos.x - playerMesh.position.x;
      const dz = playerTargetPos.z - playerMesh.position.z;
      const dist = Math.hypot(dx, dz);
      const isWalking = dist > 0.16;
      if (isWalking) {
        const step = Math.min(dist, delta * 5.2);
        playerMesh.position.x += (dx / dist) * step;
        playerMesh.position.z += (dz / dist) * step;
        playerMesh.rotation.y = Math.atan2(dx, dz);
      }
      animateCharacterMesh(playerMesh, elapsed, isWalking);
    }

    // Animate NPCs idle gently
    for (let i = 0; i < npcMeshes.length; i++) {
      animateCharacterMesh(npcMeshes[i].mesh, elapsed + i * 1.4, false);
    }

    homeBuilder.animate(delta);
    world.updateFromState(engine.state, homeBuilder, delta, elapsed);
    renderer.render(scene, camera);
  }

  animate();
}

boot().catch((err) => {
  console.error('Kehidupan MY boot error:', err);
});
