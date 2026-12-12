/**
 * Dynamic 4-tier Malaysian Home Builder & Snap-Grid Furniture System.
 * Visually upgrades the player's lot across:
 *   Tier 1: Bilik Sewa
 *   Tier 2: Rumah Kampung (wooden stilts & serambi porch)
 *   Tier 3: Rumah Teres (2-storey Klang Valley link house + autogate & car porch)
 *   Tier 4: Modern Condo (oak wood slats, wet kitchen & balcony)
 */

import * as THREE from 'three';

export const HOME_ORIGIN = new THREE.Vector3(-9.5, 0, 10.5);
export const CELL_SIZE = 1.45;

function stdMat(hex, roughness = 0.82, metalness = 0.06) {
  return new THREE.MeshStandardMaterial({
    color: new THREE.Color(hex),
    roughness,
    metalness
  });
}

export class HomeBuilder {
  constructor(scene, catalog) {
    this.scene = scene;
    this.catalog = catalog;
    this.root = new THREE.Group();
    this.root.position.copy(HOME_ORIGIN);
    this.scene.add(this.root);

    this.structureGroup = new THREE.Group();
    this.furnitureGroup = new THREE.Group();
    this.gridOverlayGroup = new THREE.Group();
    this.ghostGroup = new THREE.Group();
    this.ghostGroup.visible = false;

    this.root.add(this.structureGroup, this.furnitureGroup, this.gridOverlayGroup, this.ghostGroup);

    this.currentTier = 1;
    this.floorElevation = 0.14;
    this.gridWidth = 4;
    this.gridDepth = 4;
    this.ceilingFanBlades = null;
    this.indoorLights = [];
    this.interactiveFurniture = [];
    this.floorHitMesh = null;
  }

  getTierDef(tier) {
    return this.catalog.homeTiers.find((t) => t.tier === tier) || this.catalog.homeTiers[0];
  }

  gridToLocal(gx, gz, w = 1, d = 1) {
    const startX = -(this.gridWidth * CELL_SIZE) / 2;
    const startZ = -(this.gridDepth * CELL_SIZE) / 2;
    return new THREE.Vector3(
      startX + (gx + w / 2) * CELL_SIZE,
      this.floorElevation,
      startZ + (gz + d / 2) * CELL_SIZE
    );
  }

  worldToGrid(worldPoint) {
    const local = worldPoint.clone().sub(HOME_ORIGIN);
    const startX = -(this.gridWidth * CELL_SIZE) / 2;
    const startZ = -(this.gridDepth * CELL_SIZE) / 2;
    const gx = Math.floor((local.x - startX) / CELL_SIZE);
    const gz = Math.floor((local.z - startZ) / CELL_SIZE);
    return { gx, gz };
  }

  getHomeEntryWorldPosition() {
    return HOME_ORIGIN.clone().add(new THREE.Vector3(0, 0, (this.gridDepth * CELL_SIZE) / 2 + 1.8));
  }

  rebuild(state) {
    const tierDef = this.getTierDef(state.homeTier);
    this.currentTier = tierDef.tier;
    this.gridWidth = tierDef.gridWidth;
    this.gridDepth = tierDef.gridDepth;
    this.floorElevation = tierDef.tier === 2 ? 1.15 : tierDef.tier === 4 ? 0.45 : 0.18;

    this.clearGroup(this.structureGroup);
    this.clearGroup(this.gridOverlayGroup);
    this.ceilingFanBlades = null;
    this.indoorLights = [];

    const totalW = this.gridWidth * CELL_SIZE;
    const totalD = this.gridDepth * CELL_SIZE;

    if (tierDef.tier === 1) {
      this.buildBilikSewa(totalW, totalD);
    } else if (tierDef.tier === 2) {
      this.buildRumahKampung(totalW, totalD);
    } else if (tierDef.tier === 3) {
      this.buildRumahTeres(totalW, totalD);
    } else {
      this.buildModernCondo(totalW, totalD);
    }

    // Invisible raycast plane matching exact floor elevation for snap-grid build mode
    this.floorHitMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(totalW, totalD),
      new THREE.MeshBasicMaterial({ visible: false })
    );
    this.floorHitMesh.rotation.x = -Math.PI / 2;
    this.floorHitMesh.position.y = this.floorElevation + 0.02;
    this.floorHitMesh.userData.isHomeFloor = true;
    this.structureGroup.add(this.floorHitMesh);

    this.buildGridOverlay(totalW, totalD);
    this.rebuildFurniture(state.placedItems || []);
  }

  buildBilikSewa(w, d) {
    const wallH = 2.8;
    const floor = new THREE.Mesh(new THREE.BoxGeometry(w + 0.4, 0.22, d + 0.4), stdMat('#CFC7B8', 0.72));
    floor.position.y = 0.07;
    floor.receiveShadow = true;
    this.structureGroup.add(floor);

    const wallMat = stdMat('#EFE9DC', 0.88);
    const trimMat = stdMat('#DCD3C0', 0.82);

    // Back & left cutaway walls
    const backWall = new THREE.Mesh(new THREE.BoxGeometry(w + 0.4, wallH, 0.2), wallMat);
    backWall.position.set(0, this.floorElevation + wallH / 2, -d / 2 - 0.1);
    backWall.castShadow = true;
    backWall.receiveShadow = true;

    const leftWall = new THREE.Mesh(new THREE.BoxGeometry(0.2, wallH, d + 0.4), wallMat);
    leftWall.position.set(-w / 2 - 0.1, this.floorElevation + wallH / 2, 0);
    leftWall.castShadow = true;
    leftWall.receiveShadow = true;

    // Metal burglar-bar window grille on back wall
    const winFrame = new THREE.Mesh(new THREE.BoxGeometry(1.7, 1.15, 0.24), trimMat);
    winFrame.position.set(0.4, this.floorElevation + 1.65, -d / 2 - 0.1);
    const winGlass = new THREE.Mesh(
      new THREE.BoxGeometry(1.5, 0.95, 0.26),
      new THREE.MeshStandardMaterial({ color: '#9CC8E2', roughness: 0.2, metalness: 0.2 })
    );
    winGlass.position.copy(winFrame.position);
    this.structureGroup.add(backWall, leftWall, winFrame, winGlass);

    const barMat = stdMat('#F7F7F5', 0.4, 0.6);
    for (let i = -2; i <= 2; i++) {
      const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 1.0, 6), barMat);
      bar.position.set(0.4 + i * 0.3, this.floorElevation + 1.65, -d / 2 + 0.03);
      this.structureGroup.add(bar);
    }

    // Classic Malaysian 3-blade ceiling fan suspended on beam
    const fanHub = new THREE.Group();
    fanHub.position.set(0, this.floorElevation + 2.6, 0);
    const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.35, 8), barMat);
    rod.position.y = 0.18;
    fanHub.add(rod);
    const blades = new THREE.Group();
    for (let i = 0; i < 3; i++) {
      const blade = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.02, 0.95), barMat);
      blade.position.z = 0.45;
      const holder = new THREE.Group();
      holder.rotation.y = (i * Math.PI * 2) / 3;
      holder.add(blade);
      blades.add(holder);
    }
    fanHub.add(blades);
    this.ceilingFanBlades = blades;
    this.structureGroup.add(fanHub);

    this.addIndoorLamp(0, this.floorElevation + 2.2, 0, '#FFE4B5', 1.2);
  }

  buildRumahKampung(w, d) {
    const timberMat = stdMat('#8C5E3C', 0.85);
    const darkWoodMat = stdMat('#5C3B24', 0.88);
    const footingMat = stdMat('#9E9A93', 0.92);
    const zincMat = stdMat('#77858D', 0.52, 0.35);

    // Concrete footings & wooden stilts
    const stiltCoords = [
      [-w / 2 + 0.25, -d / 2 + 0.25],
      [0, -d / 2 + 0.25],
      [w / 2 - 0.25, -d / 2 + 0.25],
      [-w / 2 + 0.25, d / 2 - 0.25],
      [0, d / 2 - 0.25],
      [w / 2 - 0.25, d / 2 - 0.25],
      [-w / 2 + 0.25, d / 2 + 1.1],
      [w / 2 - 0.25, d / 2 + 1.1]
    ];
    for (const [sx, sz] of stiltCoords) {
      const foot = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.26, 0.38), footingMat);
      foot.position.set(sx, 0.13, sz);
      const stilt = new THREE.Mesh(new THREE.BoxGeometry(0.22, this.floorElevation, 0.22), darkWoodMat);
      stilt.position.set(sx, this.floorElevation / 2, sz);
      stilt.castShadow = true;
      this.structureGroup.add(foot, stilt);
    }

    // Elevated meranti deck + front serambi veranda
    const mainDeck = new THREE.Mesh(new THREE.BoxGeometry(w + 0.5, 0.22, d + 0.5), timberMat);
    mainDeck.position.set(0, this.floorElevation - 0.11, 0);
    mainDeck.castShadow = true;
    mainDeck.receiveShadow = true;

    const serambi = new THREE.Mesh(new THREE.BoxGeometry(w + 0.5, 0.2, 1.35), stdMat('#9E6D47', 0.84));
    serambi.position.set(0, this.floorElevation - 0.12, d / 2 + 0.82);
    serambi.receiveShadow = true;
    this.structureGroup.add(mainDeck, serambi);

    // Front wooden tangga stairs
    for (let s = 0; s < 4; s++) {
      const step = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.14, 0.34), darkWoodMat);
      step.position.set(0, 0.18 + s * 0.25, d / 2 + 2.35 - s * 0.28);
      step.castShadow = true;
      this.structureGroup.add(step);
    }

    // Back & left timber walls + louvre shutters
    const wallH = 2.9;
    const backWall = new THREE.Mesh(new THREE.BoxGeometry(w + 0.4, wallH, 0.22), timberMat);
    backWall.position.set(0, this.floorElevation + wallH / 2, -d / 2 - 0.12);
    backWall.castShadow = true;

    const leftWall = new THREE.Mesh(new THREE.BoxGeometry(0.22, wallH, d + 0.4), timberMat);
    leftWall.position.set(-w / 2 - 0.12, this.floorElevation + wallH / 2, 0);
    leftWall.castShadow = true;

    // Pitched corrugated zinc roof eave along the back & left
    const roof = new THREE.Mesh(new THREE.BoxGeometry(w + 1.4, 0.18, 2.4), zincMat);
    roof.position.set(0, this.floorElevation + wallH + 0.35, -d / 2 - 0.1);
    roof.rotation.x = 0.28;
    roof.castShadow = true;

    const fascia = new THREE.Mesh(new THREE.BoxGeometry(w + 1.45, 0.22, 0.1), stdMat('#E8DFC8', 0.8));
    fascia.position.set(0, this.floorElevation + wallH + 0.08, -d / 2 + 1.0);

    // Louvre shutter windows
    const shutter = new THREE.Mesh(new THREE.BoxGeometry(1.4, 1.3, 0.26), stdMat('#4E7356', 0.8));
    shutter.position.set(0.8, this.floorElevation + 1.55, -d / 2 - 0.12);

    this.structureGroup.add(backWall, leftWall, roof, fascia, shutter);
    this.addIndoorLamp(0, this.floorElevation + 2.3, 0, '#FFD48A', 1.45);
  }

  buildRumahTeres(w, d) {
    const stuccoMat = stdMat('#F3EDE2', 0.85);
    const terracottaMat = stdMat('#C46C4C', 0.8);
    const roofTileMat = stdMat('#9E4A32', 0.72);
    const gateMat = stdMat('#2F363D', 0.45, 0.65);

    const floor = new THREE.Mesh(new THREE.BoxGeometry(w + 0.5, 0.24, d + 0.5), stdMat('#E3DDD3', 0.7));
    floor.position.y = 0.06;
    floor.receiveShadow = true;
    this.structureGroup.add(floor);

    const wallH = 3.1;
    const backWall = new THREE.Mesh(new THREE.BoxGeometry(w + 0.5, wallH, 0.24), stuccoMat);
    backWall.position.set(0, this.floorElevation + wallH / 2, -d / 2 - 0.12);
    backWall.castShadow = true;

    const leftWall = new THREE.Mesh(new THREE.BoxGeometry(0.24, wallH, d + 0.5), stuccoMat);
    leftWall.position.set(-w / 2 - 0.12, this.floorElevation + wallH / 2, 0);
    leftWall.castShadow = true;

    // 2nd storey cutaway facade strip + pitched terracotta roof
    const upperStory = new THREE.Mesh(new THREE.BoxGeometry(w + 0.5, 2.3, 1.6), terracottaMat);
    upperStory.position.set(0, this.floorElevation + wallH + 1.1, -d / 2 + 0.55);
    upperStory.castShadow = true;

    const upperWin = new THREE.Mesh(
      new THREE.BoxGeometry(2.6, 1.1, 0.12),
      new THREE.MeshStandardMaterial({ color: '#FFE6B0', emissive: '#D49A4A', emissiveIntensity: 0.25, roughness: 0.2 })
    );
    upperWin.position.set(0, this.floorElevation + wallH + 1.15, -d / 2 + 1.36);

    const pitchedRoof = new THREE.Mesh(new THREE.ConeGeometry(w * 0.72, 1.65, 4), roofTileMat);
    pitchedRoof.rotation.y = Math.PI / 4;
    pitchedRoof.scale.set(1.15, 1, 0.42);
    pitchedRoof.position.set(0, this.floorElevation + wallH + 3.05, -d / 2 + 0.55);
    pitchedRoof.castShadow = true;

    // Shaded tiled car porch + dark metal sliding autogate pillars + compact hatchback
    const porch = new THREE.Mesh(new THREE.BoxGeometry(w + 0.5, 0.14, 3.2), stdMat('#B8AFA2', 0.82));
    porch.position.set(0, 0.05, d / 2 + 1.85);
    porch.receiveShadow = true;

    const leftPillar = new THREE.Mesh(new THREE.BoxGeometry(0.45, 2.0, 0.45), stuccoMat);
    leftPillar.position.set(-w / 2, 1.0, d / 2 + 3.2);
    const rightPillar = leftPillar.clone();
    rightPillar.position.x = w / 2;

    const gateBeam = new THREE.Mesh(new THREE.BoxGeometry(w * 0.42, 1.35, 0.1), gateMat);
    gateBeam.position.set(-w / 4 - 0.2, 0.75, d / 2 + 3.2);

    // Compact Myvi-inspired hatchback silhouette parked neatly in the porch
    const carGroup = new THREE.Group();
    carGroup.position.set(-w / 4 + 0.4, 0.14, d / 2 + 1.7);
    const carBody = new THREE.Mesh(new THREE.BoxGeometry(1.65, 0.62, 2.65), stdMat('#D94B43', 0.35, 0.35));
    carBody.position.y = 0.45;
    carBody.castShadow = true;
    const carCabin = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.52, 1.45), stdMat('#2A333E', 0.2, 0.4));
    carCabin.position.set(0, 0.95, -0.1);
    carGroup.add(carBody, carCabin);

    this.structureGroup.add(
      backWall,
      leftWall,
      upperStory,
      upperWin,
      pitchedRoof,
      porch,
      leftPillar,
      rightPillar,
      gateBeam,
      carGroup
    );
    this.addIndoorLamp(0, this.floorElevation + 2.5, 0, '#FFF0CC', 1.6);
  }

  buildModernCondo(w, d) {
    const alabasterMat = stdMat('#F7F5F0', 0.78);
    const oakMat = stdMat('#C99D6E', 0.68);
    const floorMat = stdMat('#DEC9AD', 0.62);

    // Elevated minimalist podium
    const podium = new THREE.Mesh(new THREE.BoxGeometry(w + 0.8, 0.46, d + 0.8), stdMat('#373D47', 0.75));
    podium.position.y = 0.22;
    podium.receiveShadow = true;
    const floor = new THREE.Mesh(new THREE.BoxGeometry(w + 0.3, 0.08, d + 0.3), floorMat);
    floor.position.y = this.floorElevation - 0.02;
    floor.receiveShadow = true;
    this.structureGroup.add(podium, floor);

    const wallH = 3.3;
    const backWall = new THREE.Mesh(new THREE.BoxGeometry(w + 0.5, wallH, 0.24), alabasterMat);
    backWall.position.set(0, this.floorElevation + wallH / 2, -d / 2 - 0.12);
    backWall.castShadow = true;

    const leftWall = new THREE.Mesh(new THREE.BoxGeometry(0.24, wallH, d + 0.5), alabasterMat);
    leftWall.position.set(-w / 2 - 0.12, this.floorElevation + wallH / 2, 0);
    leftWall.castShadow = true;

    // Minimalist oak vertical wood slats along feature back wall
    for (let i = 0; i < 10; i++) {
      const slat = new THREE.Mesh(new THREE.BoxGeometry(0.12, wallH - 0.2, 0.08), oakMat);
      slat.position.set(-w / 2 + 0.7 + i * 0.28, this.floorElevation + wallH / 2, -d / 2 + 0.03);
      this.structureGroup.add(slat);
    }

    // Glass-divided wet kitchen partition on right-back corner
    const glassMat = new THREE.MeshStandardMaterial({
      color: '#D4EEF7',
      transparent: true,
      opacity: 0.35,
      roughness: 0.1,
      metalness: 0.15
    });
    const wetDivider = new THREE.Mesh(new THREE.BoxGeometry(0.08, wallH - 0.3, 3.0), glassMat);
    wetDivider.position.set(w / 2 - 2.2, this.floorElevation + wallH / 2, -d / 2 + 1.5);
    const frameTop = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.1, 3.05), stdMat('#262A30', 0.4, 0.7));
    frameTop.position.set(w / 2 - 2.2, this.floorElevation + wallH - 0.18, -d / 2 + 1.5);

    // Front balcony glass balustrade + lush planter
    const balconyRail = new THREE.Mesh(new THREE.BoxGeometry(w + 0.4, 0.95, 0.08), glassMat);
    balconyRail.position.set(0, this.floorElevation + 0.48, d / 2 + 0.3);
    const planterBox = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.42, 0.45), stdMat('#4A5058', 0.8));
    planterBox.position.set(-w / 2 + 1.4, this.floorElevation + 0.21, d / 2 + 0.55);
    const plantLeaf = new THREE.Mesh(new THREE.DodecahedronGeometry(0.45, 0), stdMat('#3D7A50', 0.8));
    plantLeaf.position.set(-w / 2 + 1.4, this.floorElevation + 0.7, d / 2 + 0.55);

    // Warm LED cove light strip
    const cove = new THREE.Mesh(
      new THREE.BoxGeometry(w, 0.08, 0.12),
      new THREE.MeshBasicMaterial({ color: '#FFE1A3' })
    );
    cove.position.set(0, this.floorElevation + wallH - 0.06, -d / 2 + 0.08);

    this.structureGroup.add(backWall, leftWall, wetDivider, frameTop, balconyRail, planterBox, plantLeaf, cove);
    this.addIndoorLamp(0, this.floorElevation + 2.7, 0, '#FFE4B8', 1.85);
  }

  addIndoorLamp(x, y, z, hex, intensity) {
    const light = new THREE.PointLight(new THREE.Color(hex), intensity, 14, 1.5);
    light.position.set(x, y, z);
    this.structureGroup.add(light);
    this.indoorLights.push({ light, baseIntensity: intensity });
  }

  setNightLightingFactor(factor) {
    for (const item of this.indoorLights) {
      item.light.intensity = item.baseIntensity * (0.25 + factor * 1.15);
    }
  }

  buildGridOverlay(w, d) {
    const startX = -w / 2;
    const startZ = -d / 2;
    const lineMat = new THREE.LineBasicMaterial({ color: 0x35d07f, transparent: true, opacity: 0.55 });
    const points = [];
    for (let ix = 0; ix <= this.gridWidth; ix++) {
      const x = startX + ix * CELL_SIZE;
      points.push(new THREE.Vector3(x, this.floorElevation + 0.035, startZ));
      points.push(new THREE.Vector3(x, this.floorElevation + 0.035, startZ + d));
    }
    for (let iz = 0; iz <= this.gridDepth; iz++) {
      const z = startZ + iz * CELL_SIZE;
      points.push(new THREE.Vector3(startX, this.floorElevation + 0.035, z));
      points.push(new THREE.Vector3(startX + w, this.floorElevation + 0.035, z));
    }
    const geo = new THREE.BufferGeometry().setFromPoints(points);
    const gridLines = new THREE.LineSegments(geo, lineMat);
    this.gridOverlayGroup.add(gridLines);
    this.gridOverlayGroup.visible = false;
  }

  setBuildModeVisible(visible) {
    this.gridOverlayGroup.visible = visible;
    if (!visible) this.ghostGroup.visible = false;
  }

  updateGhostPreview(catalogItem, gx, gz, isValid) {
    if (!catalogItem) {
      this.ghostGroup.visible = false;
      return;
    }
    this.clearGroup(this.ghostGroup);
    const [w, d] = catalogItem.size || [1, 1];
    const ghost = new THREE.Mesh(
      new THREE.BoxGeometry(w * CELL_SIZE - 0.14, 0.85, d * CELL_SIZE - 0.14),
      new THREE.MeshBasicMaterial({
        color: isValid ? 0x35d07f : 0xff5a5f,
        transparent: true,
        opacity: 0.45
      })
    );
    const pos = this.gridToLocal(gx, gz, w, d);
    ghost.position.set(pos.x, pos.y + 0.44, pos.z);
    this.ghostGroup.add(ghost);
    this.ghostGroup.visible = true;
  }

  rebuildFurniture(placedItems) {
    this.clearGroup(this.furnitureGroup);
    this.interactiveFurniture = [];

    for (const placed of placedItems) {
      const def = this.catalog.items.find((i) => i.id === placed.catalogId);
      if (!def) continue;
      const [w, d] = def.size || [1, 1];
      const meshGroup = this.createFurnitureMesh(def);
      const pos = this.gridToLocal(placed.gx, placed.gz, w, d);
      meshGroup.position.copy(pos);
      meshGroup.rotation.y = ((placed.rot || 0) * Math.PI) / 2;
      meshGroup.userData = {
        interactType: 'furniture',
        uid: placed.uid,
        catalogId: def.id,
        label: `${def.name} — ${def.interaction?.label || 'Use'}`
      };
      this.furnitureGroup.add(meshGroup);
      this.interactiveFurniture.push(meshGroup);
    }
  }

  createFurnitureMesh(def) {
    const g = new THREE.Group();
    const p = def.palette || { primary: '#A97D56', secondary: '#555555', accent: '#FFFFFF' };
    const m1 = stdMat(p.primary, 0.78);
    const m2 = stdMat(p.secondary, 0.72);
    const m3 = stdMat(p.accent, 0.65);

    switch (def.meshType) {
      case 'bed': {
        const frame = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.34, 2.45), m2);
        frame.position.y = 0.17;
        const mattress = new THREE.Mesh(new THREE.BoxGeometry(1.08, 0.24, 2.28), m1);
        mattress.position.y = 0.44;
        const pillow = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.16, 0.48), m3);
        pillow.position.set(0, 0.62, -0.78);
        const headboard = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.92, 0.12), m2);
        headboard.position.set(0, 0.46, -1.2);
        g.add(frame, mattress, pillow, headboard);
        break;
      }
      case 'rice_cooker': {
        const table = new THREE.Mesh(new THREE.BoxGeometry(1.05, 0.76, 0.95), m3);
        table.position.y = 0.38;
        const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.26, 0.32, 12), m1);
        pot.position.set(0, 0.92, 0);
        const lid = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.24, 0.08, 12), m2);
        lid.position.set(0, 1.1, 0);
        g.add(table, pot, lid);
        break;
      }
      case 'desk': {
        const top = new THREE.Mesh(new THREE.BoxGeometry(2.45, 0.1, 1.05), m1);
        top.position.y = 0.78;
        const legL = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.76, 0.92), m2);
        legL.position.set(-1.1, 0.38, 0);
        const legR = legL.clone();
        legR.position.x = 1.1;
        const screen = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.46, 0.05), m2);
        screen.position.set(0, 1.12, -0.2);
        const glow = new THREE.Mesh(
          new THREE.BoxGeometry(0.68, 0.38, 0.06),
          new THREE.MeshStandardMaterial({ color: p.accent, emissive: p.accent, emissiveIntensity: 0.4 })
        );
        glow.position.copy(screen.position);
        g.add(top, legL, legR, screen, glow);
        break;
      }
      case 'vanity': {
        const cab = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.82, 0.85), m1);
        cab.position.y = 0.41;
        const basin = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.14, 0.5), m2);
        basin.position.y = 0.86;
        const mirror = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.82, 0.06), m3);
        mirror.position.set(0, 1.48, -0.35);
        g.add(cab, basin, mirror);
        break;
      }
      case 'fan': {
        const base = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.32, 0.08, 12), m1);
        base.position.y = 0.04;
        const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.05, 1.05, 8), m3);
        pole.position.y = 0.56;
        const cage = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.12, 12), m2);
        cage.rotation.x = Math.PI / 2;
        cage.position.set(0, 1.12, 0.05);
        g.add(base, pole, cage);
        break;
      }
      case 'gear_rack': {
        const rack = new THREE.Mesh(new THREE.BoxGeometry(0.9, 1.1, 0.55), m1);
        rack.position.y = 0.55;
        const paddle = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.36, 0.05), m2);
        paddle.position.set(-0.2, 1.24, 0.12);
        const ball = new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 10), m3);
        ball.position.set(0.22, 1.2, 0.08);
        g.add(rack, paddle, ball);
        break;
      }
      case 'matcha_bar': {
        const counter = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.92, 0.95), m1);
        counter.position.y = 0.46;
        const top = new THREE.Mesh(new THREE.BoxGeometry(2.48, 0.08, 1.02), m3);
        top.position.y = 0.95;
        const espresso = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.46, 0.5), m2);
        espresso.position.set(-0.55, 1.22, -0.1);
        const bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.12, 0.14, 10), m2);
        bowl.position.set(0.45, 1.06, 0.1);
        g.add(counter, top, espresso, bowl);
        break;
      }
      case 'marble_table': {
        const top = new THREE.Mesh(new THREE.CylinderGeometry(0.92, 0.92, 0.1, 14), m1);
        top.position.y = 0.82;
        const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.24, 0.8, 10), m2);
        stem.position.y = 0.4;
        g.add(top, stem);
        for (let i = 0; i < 4; i++) {
          const ang = (i * Math.PI) / 2 + Math.PI / 4;
          const stool = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.5, 10), m2);
          stool.position.set(Math.cos(ang) * 0.95, 0.25, Math.sin(ang) * 0.95);
          g.add(stool);
        }
        break;
      }
      case 'pelita': {
        const stand = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 0.95, 8), m1);
        stand.position.y = 0.47;
        const jar = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.22, 10), m3);
        jar.position.set(0.25, 0.12, 0.2);
        const flame = new THREE.Mesh(
          new THREE.ConeGeometry(0.11, 0.26, 8),
          new THREE.MeshBasicMaterial({ color: p.secondary })
        );
        flame.position.y = 1.08;
        g.add(stand, jar, flame);
        break;
      }
      case 'sofa': {
        const base = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.46, 0.98), m1);
        base.position.y = 0.23;
        const back = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.62, 0.24), m1);
        back.position.set(0, 0.66, -0.37);
        const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.16, 0.36, 10), m2);
        pot.position.set(1.05, 0.18, 0.38);
        const leaf = new THREE.Mesh(new THREE.DodecahedronGeometry(0.32, 0), m3);
        leaf.position.set(1.05, 0.64, 0.38);
        g.add(base, back, pot, leaf);
        break;
      }
      default: {
        const box = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.85, 0.95), m1);
        box.position.y = 0.42;
        g.add(box);
      }
    }

    g.traverse((obj) => {
      if (obj.isMesh) {
        obj.castShadow = true;
        obj.receiveShadow = true;
      }
    });
    return g;
  }

  animate(deltaSec) {
    if (this.ceilingFanBlades) {
      this.ceilingFanBlades.rotation.y += deltaSec * 5.2;
    }
  }

  clearGroup(group) {
    while (group.children.length > 0) {
      const child = group.children.pop();
      group.remove(child);
    }
  }
}
