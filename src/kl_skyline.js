/**
 * Kuala Lumpur Concrete Jungle Skyline, Elevated Rapid KL LRT Viaduct,
 * Highway Flyover Traffic, and Dynamic Equatorial Sky Dome for Kehidupan MY V3.
 * Uses standard Three.js materials + procedural CanvasTextures + InstancedMesh
 * so it stays smooth on desktop, mobile, foldables, and software WebGL fallback.
 */

import * as THREE from 'three';

function createWindowTexture(baseHex, litWarmHex, litCoolHex, density = 0.42) {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, 128, 256);

  // Subtle horizontal concrete/glass floor spandrel bands
  ctx.fillStyle = 'rgba(0,0,0,0.22)';
  for (let y = 0; y < 256; y += 16) {
    ctx.fillRect(0, y, 128, 4);
  }

  let seed = baseHex.charCodeAt(1) * 131 + Math.round(density * 100);
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  for (let row = 0; row < 16; row++) {
    for (let col = 0; col < 8; col++) {
      const r = rand();
      const x = col * 16 + 3;
      const y = row * 16 + 5;
      if (r < density) {
        ctx.fillStyle = rand() > 0.35 ? litWarmHex : litCoolHex;
      } else {
        ctx.fillStyle = 'rgba(18, 28, 42, 0.52)';
      }
      ctx.fillRect(x, y, 10, 9);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

function createEmissiveWindowMask(density = 0.38, seedInit = 42) {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#000000';
  ctx.fillRect(0, 0, 128, 256);

  let seed = seedInit;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  for (let row = 0; row < 16; row++) {
    for (let col = 0; col < 8; col++) {
      if (rand() < density) {
        ctx.fillStyle = rand() > 0.3 ? '#FFD996' : '#9EE6FF';
        ctx.fillRect(col * 16 + 3, row * 16 + 5, 10, 9);
      }
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

function createSkyCanvas() {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 256;
  return canvas;
}

function makeBillboardTexture(text, sub, bgHex, fgHex) {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 96;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = bgHex;
  ctx.fillRect(0, 0, 256, 96);
  ctx.strokeStyle = fgHex;
  ctx.lineWidth = 4;
  ctx.strokeRect(4, 4, 248, 88);
  ctx.fillStyle = fgHex;
  ctx.font = 'bold 34px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, 128, 38, 232);
  ctx.font = '600 16px system-ui, sans-serif';
  ctx.fillText(sub, 128, 70, 232);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export class KLSkyline {
  constructor(scene) {
    this.scene = scene;
    this.root = new THREE.Group();
    this.scene.add(this.root);

    this.emissiveMats = [];
    this.beacons = [];
    this.clouds = [];
    this.highwayCars = [];
    this.lrtTrain = null;
    this.skyCanvas = null;
    this.skyTex = null;
    this.lastSkyMood = '';

    this.buildSkyDome();
    this.buildUrbanConcreteApron();
    this.buildLrtViaductAndTrain();
    this.buildHighwayFlyover();
    this.buildPetronasTwinTowers();
    this.buildMerdeka118();
    this.buildMenaraKL();
    this.buildExchange106();
    this.buildConcreteJungleTowers();
    this.buildClouds();
  }

  buildSkyDome() {
    this.skyCanvas = createSkyCanvas();
    if (!this.skyCanvas) return;
    this.skyTex = new THREE.CanvasTexture(this.skyCanvas);
    this.skyTex.colorSpace = THREE.SRGBColorSpace;

    const dome = new THREE.Mesh(
      new THREE.SphereGeometry(285, 24, 16),
      new THREE.MeshBasicMaterial({ map: this.skyTex, side: THREE.BackSide, fog: false, depthWrite: false })
    );
    this.root.add(dome);
    this.updateSkyPalette('sunny');
  }

  updateSkyPalette(weather) {
    if (!this.skyCanvas || !this.skyTex || this.lastSkyMood === weather) return;
    this.lastSkyMood = weather;
    const ctx = this.skyCanvas.getContext('2d');
    const grad = ctx.createLinearGradient(0, 0, 0, 256);

    if (weather === 'golden_evening') {
      grad.addColorStop(0.0, '#1C2952');
      grad.addColorStop(0.32, '#534375');
      grad.addColorStop(0.52, '#D96D54');
      grad.addColorStop(0.64, '#FFB668');
      grad.addColorStop(0.78, '#FCE0A6');
      grad.addColorStop(1.0, '#6E5048');
    } else if (weather === 'tropical_rain') {
      grad.addColorStop(0.0, '#1E2A38');
      grad.addColorStop(0.45, '#3E4F61');
      grad.addColorStop(0.68, '#66788A');
      grad.addColorStop(1.0, '#445260');
    } else if (weather === 'night') {
      grad.addColorStop(0.0, '#070D1C');
      grad.addColorStop(0.42, '#101B34');
      grad.addColorStop(0.62, '#1F2F52');
      grad.addColorStop(0.75, '#3B3447'); // Warm KL skyline light pollution glow
      grad.addColorStop(1.0, '#121826');
    } else {
      // Crisp equatorial KL sky
      grad.addColorStop(0.0, '#2E7AC6');
      grad.addColorStop(0.38, '#6DB3EB');
      grad.addColorStop(0.62, '#C7E7FC');
      grad.addColorStop(0.76, '#EBF4FB');
      grad.addColorStop(1.0, '#A5B8C4');
    }

    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 64, 256);
    this.skyTex.needsUpdate = true;
  }

  buildUrbanConcreteApron() {
    // Concrete city floor extending beyond the Taman grass enclave so the skyline sits in an urban bowl
    const cityFloor = new THREE.Mesh(
      new THREE.RingGeometry(36, 220, 32),
      new THREE.MeshStandardMaterial({ color: '#454C56', roughness: 0.92, metalness: 0.04 })
    );
    cityFloor.rotation.x = -Math.PI / 2;
    cityFloor.position.y = -0.04;
    this.root.add(cityFloor);
  }

  buildLrtViaductAndTrain() {
    const viaduct = new THREE.Group();
    const concreteMat = new THREE.MeshStandardMaterial({ color: '#9BA0A6', roughness: 0.88 });
    const railMat = new THREE.MeshStandardMaterial({ color: '#39404A', roughness: 0.65, metalness: 0.35 });
    const trimMat = new THREE.MeshStandardMaterial({ color: '#1F5D99', roughness: 0.5 }); // Rapid KL blue stripe

    const z = -25.5;
    const y = 7.4;

    // Elevated guideway deck + parapets
    const deck = new THREE.Mesh(new THREE.BoxGeometry(240, 0.72, 4.4), concreteMat);
    deck.position.set(0, y, z);
    viaduct.add(deck);

    for (const dz of [-2.05, 2.05]) {
      const wall = new THREE.Mesh(new THREE.BoxGeometry(240, 0.88, 0.24), concreteMat);
      wall.position.set(0, y + 0.6, z + dz);
      viaduct.add(wall);
    }
    const blueLine = new THREE.Mesh(new THREE.BoxGeometry(240, 0.16, 0.06), trimMat);
    blueLine.position.set(0, y + 0.12, z + 2.22);
    viaduct.add(blueLine);

    // Concrete T-piers supporting the viaduct
    for (let x = -110; x <= 110; x += 18) {
      const pier = new THREE.Mesh(new THREE.BoxGeometry(1.5, y, 1.8), concreteMat);
      pier.position.set(x, y / 2, z);
      const cap = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.85, 4.4), concreteMat);
      cap.position.set(x, y - 0.55, z);
      viaduct.add(pier, cap);
    }

    // Elevated LRT Station canopy on the East side (connecting Taman to KLCC/Bukit Bintang)
    const station = new THREE.Group();
    station.position.set(28, y + 0.4, z);
    const roof = new THREE.Mesh(new THREE.BoxGeometry(16, 0.35, 7.2), new THREE.MeshStandardMaterial({ color: '#E3E6EA', roughness: 0.45 }));
    roof.position.y = 4.1;
    const signTex = makeBillboardTexture('STESEN LRT TAMAN', 'KELANA JAYA → KLCC', '#184E86', '#FFFFFF');
    const stSign = new THREE.Mesh(
      new THREE.BoxGeometry(9.5, 1.35, 0.2),
      new THREE.MeshBasicMaterial({ map: signTex })
    );
    stSign.position.set(0, 2.8, 3.65);
    station.add(roof, stSign);
    for (const sx of [-7, 0, 7]) {
      const col = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.2, 4.0, 8), railMat);
      col.position.set(sx, 2.0, 3.1);
      station.add(col);
    }
    viaduct.add(station);

    // Animated 4-car Rapid KL LRT Train
    const train = new THREE.Group();
    train.position.set(-40, y + 1.32, z);
    const bodyMat = new THREE.MeshStandardMaterial({ color: '#F3F5F8', roughness: 0.35, metalness: 0.25 });
    const redAccent = new THREE.MeshStandardMaterial({ color: '#D7323A', roughness: 0.45 });
    const winMat = new THREE.MeshStandardMaterial({
      color: '#FFF2C6',
      emissive: '#FFCC66',
      emissiveIntensity: 0.55,
      roughness: 0.2
    });
    this.emissiveMats.push({ mat: winMat, day: 0.3, night: 1.4 });

    for (let c = 0; c < 4; c++) {
      const cx = (c - 1.5) * 6.5;
      const car = new THREE.Mesh(new THREE.BoxGeometry(6.1, 1.9, 2.25), bodyMat);
      car.position.x = cx;
      const stripe = new THREE.Mesh(new THREE.BoxGeometry(6.14, 0.28, 2.28), redAccent);
      stripe.position.set(cx, -0.45, 0);
      const winBand = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.68, 2.3), winMat);
      winBand.position.set(cx, 0.22, 0);
      train.add(car, stripe, winBand);
    }
    const headlight = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.28, 1.4), new THREE.MeshBasicMaterial({ color: '#FFF6D0' }));
    headlight.position.set(12.85, -0.35, 0);
    const taillight = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.28, 1.4), new THREE.MeshBasicMaterial({ color: '#FF3B30' }));
    taillight.position.set(-12.85, -0.35, 0);
    train.add(headlight, taillight);

    this.lrtTrain = train;
    viaduct.add(train);
    this.root.add(viaduct);
  }

  buildHighwayFlyover() {
    const flyover = new THREE.Group();
    const z = -35.5;
    const y = 4.6;
    const asphalt = new THREE.MeshStandardMaterial({ color: '#31363E', roughness: 0.82 });
    const concrete = new THREE.MeshStandardMaterial({ color: '#8A9098', roughness: 0.9 });

    const deck = new THREE.Mesh(new THREE.BoxGeometry(250, 0.65, 9.2), asphalt);
    deck.position.set(0, y, z);
    flyover.add(deck);

    for (const dz of [-4.5, 0, 4.5]) {
      const barrier = new THREE.Mesh(new THREE.BoxGeometry(250, 0.62, 0.28), concrete);
      barrier.position.set(0, y + 0.55, z + dz);
      flyover.add(barrier);
    }

    for (let x = -115; x <= 115; x += 22) {
      const pillar = new THREE.Mesh(new THREE.BoxGeometry(1.8, y, 5.2), concrete);
      pillar.position.set(x, y / 2, z);
      flyover.add(pillar);
    }

    // Moving KL highway traffic cars (warm headlights eastbound, red taillights westbound)
    const carColors = ['#E5E8EC', '#C84B3E', '#2F465C', '#D8B24C', '#3F454E'];
    const headMat = new THREE.MeshBasicMaterial({ color: '#FFF4C2' });
    const tailMat = new THREE.MeshBasicMaterial({ color: '#FF3B30' });

    for (let i = 0; i < 16; i++) {
      const dir = i % 2 === 0 ? 1 : -1;
      const laneZ = z + (dir > 0 ? 2.2 : -2.2) + ((i % 4 < 2 ? -0.7 : 0.7));
      const car = new THREE.Group();
      const body = new THREE.Mesh(
        new THREE.BoxGeometry(3.2, 0.92, 1.5),
        new THREE.MeshStandardMaterial({ color: carColors[i % carColors.length], roughness: 0.45, metalness: 0.25 })
      );
      body.position.y = 0.55;
      const frontGlow = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.25, 1.25), headMat);
      frontGlow.position.set(dir * 1.62, 0.45, 0);
      const backGlow = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.25, 1.25), tailMat);
      backGlow.position.set(-dir * 1.62, 0.45, 0);
      car.add(body, frontGlow, backGlow);

      const startX = -110 + (i * 14.5) % 220;
      car.position.set(startX, y + 0.35, laneZ);
      flyover.add(car);
      this.highwayCars.push({ mesh: car, dir, speed: 12 + (i % 5) * 2.8 });
    }

    this.root.add(flyover);
  }

  buildPetronasTwinTowers() {
    const group = new THREE.Group();
    group.position.set(2, 0, -90);

    const winTex = createWindowTexture('#9EB0BD', '#FFE8B0', '#C4F0FF', 0.55);
    if (winTex) winTex.repeat.set(3, 6);
    const emTex = createEmissiveWindowMask(0.55, 77);
    if (emTex) emTex.repeat.set(3, 6);

    const towerMat = new THREE.MeshStandardMaterial({
      color: '#C7D4DE',
      map: winTex,
      emissive: '#FFEEC4',
      emissiveMap: emTex,
      emissiveIntensity: 0.2,
      roughness: 0.32,
      metalness: 0.62
    });
    this.emissiveMats.push({ mat: towerMat, day: 0.14, night: 1.35 });

    const steelMat = new THREE.MeshStandardMaterial({ color: '#DDE6ED', roughness: 0.25, metalness: 0.78 });

    // Twin tiered octagonal-fluted shafts
    for (const tx of [-7.6, 7.6]) {
      const tiers = [
        { r: 4.2, h: 30, y: 15 },
        { r: 3.5, h: 13, y: 36.5 },
        { r: 2.7, h: 10, y: 48 },
        { r: 1.8, h: 6.5, y: 56.2 },
        { r: 1.05, h: 4, y: 61.5 }
      ];
      for (const t of tiers) {
        const cyl = new THREE.Mesh(new THREE.CylinderGeometry(t.r * 0.94, t.r, t.h, 8), towerMat);
        cyl.position.set(tx, t.y, 0);
        group.add(cyl);
      }
      // Pinnacle spire
      const spire = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.58, 10.5, 8), steelMat);
      spire.position.set(tx, 68.7, 0);
      group.add(spire);

      // Red aviation beacon
      const beacon = new THREE.Mesh(
        new THREE.SphereGeometry(0.42, 8, 8),
        new THREE.MeshBasicMaterial({ color: '#FF3B30' })
      );
      beacon.position.set(tx, 74.2, 0);
      group.add(beacon);
      this.beacons.push(beacon);
    }

    // Iconic Level 41-42 Skybridge + cleanly connected diagonal V-struts
    const bridge = new THREE.Mesh(new THREE.BoxGeometry(12.2, 1.9, 2.1), steelMat);
    bridge.position.set(0, 29.5, 0);
    group.add(bridge);
    for (const sx of [-1, 1]) {
      const strut = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 9.6, 6), steelMat);
      strut.position.set(sx * 2.55, 25.4, 0);
      strut.rotation.z = sx * -0.56;
      group.add(strut);
    }

    this.root.add(group);
  }

  buildMerdeka118() {
    const group = new THREE.Group();
    group.position.set(-28, 0, -96);

    const winTex = createWindowTexture('#3E5B78', '#A8E6FF', '#FFE6B0', 0.48);
    if (winTex) winTex.repeat.set(2, 7);
    const emTex = createEmissiveWindowMask(0.46, 118);
    if (emTex) emTex.repeat.set(2, 7);

    const glassMat = new THREE.MeshStandardMaterial({
      color: '#5F84A6',
      map: winTex,
      emissive: '#9BE2FF',
      emissiveMap: emTex,
      emissiveIntensity: 0.22,
      roughness: 0.22,
      metalness: 0.7
    });
    this.emissiveMats.push({ mat: glassMat, day: 0.16, night: 1.3 });

    // Faceted crystalline megatall shaft (678.9m icon)
    const lower = new THREE.Mesh(new THREE.CylinderGeometry(4.5, 6.6, 42, 5), glassMat);
    lower.position.y = 21;
    const upper = new THREE.Mesh(new THREE.CylinderGeometry(1.9, 4.5, 28, 5), glassMat);
    upper.position.set(0.6, 56, 0);

    // Signature soaring off-center spire
    const spireMat = new THREE.MeshStandardMaterial({
      color: '#DCEAF7',
      emissive: '#7FD6FF',
      emissiveIntensity: 0.35,
      roughness: 0.2,
      metalness: 0.8
    });
    this.emissiveMats.push({ mat: spireMat, day: 0.22, night: 1.4 });
    const spire = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 1.15, 24, 6), spireMat);
    spire.position.set(1.3, 81.5, 0);

    const beacon = new THREE.Mesh(
      new THREE.SphereGeometry(0.45, 8, 8),
      new THREE.MeshBasicMaterial({ color: '#FF3B30' })
    );
    beacon.position.set(1.3, 93.8, 0);
    this.beacons.push(beacon);

    group.add(lower, upper, spire, beacon);
    this.root.add(group);
  }

  buildMenaraKL() {
    const group = new THREE.Group();
    group.position.set(-54, 0, -76);

    // Lush green Bukit Nanas hill under KL Tower
    const hill = new THREE.Mesh(
      new THREE.ConeGeometry(18, 11, 12),
      new THREE.MeshStandardMaterial({ color: '#396942', roughness: 0.92 })
    );
    hill.position.y = 5.5;
    group.add(hill);

    const concrete = new THREE.MeshStandardMaterial({ color: '#D8D4CB', roughness: 0.72 });
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(1.3, 2.0, 36, 12), concrete);
    shaft.position.y = 27;
    group.add(shaft);

    // Illuminated observation pod & sky deck
    const podMat = new THREE.MeshStandardMaterial({
      color: '#EAF0F4',
      emissive: '#6ED4E8',
      emissiveIntensity: 0.3,
      roughness: 0.35
    });
    this.emissiveMats.push({ mat: podMat, day: 0.2, night: 1.45 });

    const podLower = new THREE.Mesh(new THREE.CylinderGeometry(4.8, 2.0, 3.6, 14), concrete);
    podLower.position.y = 46.2;
    const podDeck = new THREE.Mesh(new THREE.CylinderGeometry(5.0, 4.8, 3.8, 14), podMat);
    podDeck.position.y = 49.8;
    const podRoof = new THREE.Mesh(new THREE.ConeGeometry(5.0, 3.2, 14), concrete);
    podRoof.position.y = 53.3;

    // Red-and-white broadcast mast
    const mast = new THREE.Mesh(
      new THREE.CylinderGeometry(0.16, 0.48, 14.5, 8),
      new THREE.MeshStandardMaterial({ color: '#D84B42', roughness: 0.45 })
    );
    mast.position.y = 61.8;

    const beacon = new THREE.Mesh(
      new THREE.SphereGeometry(0.4, 8, 8),
      new THREE.MeshBasicMaterial({ color: '#FF3B30' })
    );
    beacon.position.y = 69.3;
    this.beacons.push(beacon);

    group.add(podLower, podDeck, podRoof, mast, beacon);
    this.root.add(group);
  }

  buildExchange106() {
    const group = new THREE.Group();
    group.position.set(32, 0, -88);

    const winTex = createWindowTexture('#243854', '#FFE5A8', '#9EE4FF', 0.5);
    if (winTex) winTex.repeat.set(2, 6);
    const emTex = createEmissiveWindowMask(0.5, 106);
    if (emTex) emTex.repeat.set(2, 6);

    const glassMat = new THREE.MeshStandardMaterial({
      color: '#48688C',
      map: winTex,
      emissive: '#FFE4A3',
      emissiveMap: emTex,
      emissiveIntensity: 0.2,
      roughness: 0.24,
      metalness: 0.68
    });
    this.emissiveMats.push({ mat: glassMat, day: 0.14, night: 1.25 });

    const shaft = new THREE.Mesh(new THREE.BoxGeometry(9.2, 52, 9.2), glassMat);
    shaft.position.y = 26;

    // Signature illuminated glass crown
    const crownMat = new THREE.MeshStandardMaterial({
      color: '#F4F7FA',
      emissive: '#FFE8B8',
      emissiveIntensity: 0.45,
      roughness: 0.18
    });
    this.emissiveMats.push({ mat: crownMat, day: 0.25, night: 1.6 });

    const crown = new THREE.Mesh(new THREE.CylinderGeometry(3.2, 6.2, 12, 4), crownMat);
    crown.rotation.y = Math.PI / 4;
    crown.position.y = 58;

    group.add(shaft, crown);
    this.root.add(group);
  }

  buildConcreteJungleTowers() {
    // Dense 360-degree Klang Valley high-rise condos & glass towers surrounding the Taman
    const winTex = createWindowTexture('#5E6C7A', '#FFE3A3', '#BCEBFF', 0.42);
    if (winTex) winTex.repeat.set(2, 3);
    const emTex = createEmissiveWindowMask(0.42, 303);
    if (emTex) emTex.repeat.set(2, 3);

    const towerMat = new THREE.MeshStandardMaterial({
      color: '#FFFFFF',
      map: winTex,
      emissive: '#FFDF9E',
      emissiveMap: emTex,
      emissiveIntensity: 0.18,
      roughness: 0.58,
      metalness: 0.28
    });
    this.emissiveMats.push({ mat: towerMat, day: 0.1, night: 1.25 });

    const specs = [];
    let seed = 913;
    const rand = () => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };

    const tones = ['#708496', '#8B98A4', '#667584', '#A39B8F', '#556B7E', '#7F8890'];

    // North CBD dense cluster (KLCC / Bukit Bintang / TRX backdrop)
    for (let i = 0; i < 54; i++) {
      const x = -115 + rand() * 230;
      const z = -52 - rand() * 76;
      // Leave clean heroic sightlines in front of the 4 iconic landmarks
      if (Math.abs(x - 2) < 16 && z > -95) continue;
      if (Math.abs(x + 28) < 11 && z > -102) continue;
      if (Math.abs(x - 32) < 11 && z > -94) continue;
      if (Math.abs(x + 54) < 14 && z > -84) continue;
      const w = 5.5 + rand() * 6.5;
      const d = 5.5 + rand() * 6.5;
      // Keep midground closer to the highway mid-rise (10..24m) and back row taller (20..42m)
      const h = z > -78 ? 10 + rand() * 14 : 20 + rand() * 24;
      specs.push([x, h / 2, z, w, h, d, tones[i % tones.length]]);
    }

    // West (Bangsar / PJ) & East (Ampang / Cheras) mid-to-high-rise condo rings
    for (const side of [-1, 1]) {
      for (let i = 0; i < 24; i++) {
        const x = side * (46 + rand() * 58);
        const z = -48 + rand() * 124;
        const w = 7 + rand() * 7;
        const d = 7 + rand() * 7;
        const h = 14 + rand() * 34;
        specs.push([x, h / 2, z, w, h, d, tones[(i + 2) % tones.length]]);
      }
    }

    // South (Subang / Sunway / PJ high-rise condos behind the Taman)
    for (let i = 0; i < 22; i++) {
      const x = -88 + rand() * 176;
      const z = 44 + rand() * 52;
      const w = 7 + rand() * 7;
      const d = 7 + rand() * 7;
      const h = 14 + rand() * 28;
      specs.push([x, h / 2, z, w, h, d, tones[(i + 4) % tones.length]]);
    }

    const inst = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), towerMat, specs.length);
    const mat4 = new THREE.Matrix4();
    specs.forEach(([x, y, z, w, h, d, color], idx) => {
      mat4.makeScale(w, h, d).setPosition(x, y, z);
      inst.setMatrixAt(idx, mat4);
      inst.setColorAt(idx, new THREE.Color(color));
    });
    this.root.add(inst);

    // Glowing iconic KL urban rooftop billboards
    const billboards = [
      { pos: [-24, 34, -56], text: 'KLCC', sub: 'CITY CENTRE', bg: '#13283F', fg: '#7CE4FF' },
      { pos: [20, 32, -58], text: 'TRX • BB', sub: 'BUKIT BINTANG', bg: '#2C1B3D', fg: '#FFD36E' },
      { pos: [54, 28, -42], text: 'PJ SENTRAL', sub: 'KLANG VALLEY', bg: '#133A2E', fg: '#62F2A8' }
    ];
    for (const b of billboards) {
      const tex = makeBillboardTexture(b.text, b.sub, b.bg, b.fg);
      if (!tex) continue;
      const sign = new THREE.Mesh(
        new THREE.BoxGeometry(10.5, 3.8, 0.4),
        new THREE.MeshBasicMaterial({ map: tex })
      );
      sign.position.set(...b.pos);
      this.root.add(sign);
    }
  }

  buildClouds() {
    const cloudMat = new THREE.MeshBasicMaterial({ color: '#FFFFFF', transparent: true, opacity: 0.72 });
    this.cloudMat = cloudMat;
    for (let i = 0; i < 12; i++) {
      const c = new THREE.Group();
      const puffs = 3 + (i % 3);
      for (let p = 0; p < puffs; p++) {
        const mesh = new THREE.Mesh(new THREE.DodecahedronGeometry(3.2 + (p % 2) * 1.5, 0), cloudMat);
        mesh.scale.set(1.8, 0.55, 1.1);
        mesh.position.set((p - 1) * 3.4, (p % 2) * 0.9, (p % 2 - 0.5) * 1.5);
        c.add(mesh);
      }
      c.position.set(-140 + i * 26, 72 + (i % 4) * 10, -110 - (i % 3) * 18);
      this.root.add(c);
      this.clouds.push({ mesh: c, speed: 1.1 + (i % 4) * 0.45 });
    }
  }

  update(weather, nightFactor, deltaSec, elapsedSec) {
    this.updateSkyPalette(weather);

    // Smoothly brighten skyscraper windows & neon glow at dusk/night
    for (const item of this.emissiveMats) {
      const target = item.day + (item.night - item.day) * nightFactor;
      item.mat.emissiveIntensity += (target - item.mat.emissiveIntensity) * Math.min(1, deltaSec * 3);
    }

    // Tint clouds to match Kuala Lumpur golden hour / 4 PM storm / night
    if (this.cloudMat) {
      const targetColor =
        weather === 'golden_evening'
          ? 0xffcba0
          : weather === 'tropical_rain'
          ? 0x5c6b7c
          : weather === 'night'
          ? 0x263554
          : 0xffffff;
      this.cloudMat.color.lerp(new THREE.Color(targetColor), Math.min(1, deltaSec * 2));
    }

    // Blinking aviation beacons atop Petronas, Merdeka 118 & Menara KL
    const blinkOn = Math.sin(elapsedSec * 3.2) > 0.1;
    for (const b of this.beacons) {
      b.visible = blinkOn;
    }

    // Animate elevated Rapid KL LRT train smoothly across the skyline viaduct
    if (this.lrtTrain) {
      this.lrtTrain.position.x += deltaSec * 16.5;
      if (this.lrtTrain.position.x > 135) {
        this.lrtTrain.position.x = -135;
      }
    }

    // Animate highway flyover traffic
    for (const car of this.highwayCars) {
      car.mesh.position.x += car.dir * car.speed * deltaSec;
      if (car.dir > 0 && car.mesh.position.x > 125) car.mesh.position.x = -125;
      if (car.dir < 0 && car.mesh.position.x < -125) car.mesh.position.x = 125;
    }

    // Gently drift clouds over the skyline
    for (const cl of this.clouds) {
      cl.mesh.position.x += cl.speed * deltaSec;
      if (cl.mesh.position.x > 165) cl.mesh.position.x = -165;
    }
  }
}
