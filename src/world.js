/**
 * Low-poly 3D Klang Valley "Taman" & Shoplot Hub world builder.
 * Includes:
 * - Corner Mamak, Marble-Top Kopitiam, Upstairs Matcha/Specialty Coffee Bar
 * - Guardhouse Pondok with boom gate & live Parcel Pickup boxes
 * - Covered 8 PM Pickleball Court & Taman Park 5K Jogging Loop
 * - Tropical greenery (banana trees, palms, angsana rain trees)
 * - Roaming Oyen & Calico neighbourhood cats
 * - Dynamic Day/Night + 4:00 PM Tropical Rainstorm particle/lighting cycle
 * - Seasonal festival decor (Pasar Malam, Hari Raya pelita, Deepavali kolam, CNY lanterns)
 */

import * as THREE from 'three';
import { shopfront } from './interiors.js';
import { finish } from './finishes.js';

function mat(hex, roughness = 0.84, metalness = 0.05) {
  return new THREE.MeshStandardMaterial({
    color: new THREE.Color(hex),
    roughness,
    metalness
  });
}

function grain(repeatX, repeatY) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 256;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, 256, 256);
  ctx.fillStyle = '#00000012';
  for (let i = 0; i < 13000; i++) ctx.fillRect(Math.random() * 256, Math.random() * 256, 2, 1);
  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(repeatX, repeatY);
  return texture;
}

function makeSignTexture(title, subtitle, bgHex, fgHex) {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 160;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = bgHex;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.strokeStyle = fgHex;
  ctx.lineWidth = 8;
  ctx.strokeRect(10, 10, canvas.width - 20, canvas.height - 20);
  ctx.fillStyle = fgHex;
  ctx.font = 'bold 46px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(title, canvas.width / 2, 64, 462);
  if (subtitle) {
    ctx.font = '600 24px system-ui, sans-serif';
    ctx.fillText(subtitle, canvas.width / 2, 118);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export const WORLD_HUBS = {
  market: { pos: new THREE.Vector3(-19, 0, 11), cam: new THREE.Vector3(-7, 9, 15), target: new THREE.Vector3(-21, 1, 12) },
  home: { pos: new THREE.Vector3(-9.5, 0, 14.5), cam: new THREE.Vector3(-4, 10, 19), target: new THREE.Vector3(-9.5, 1.2, 10.5) },
  mamak: { pos: new THREE.Vector3(-15.2, 0, -4.6), cam: new THREE.Vector3(-22, 11, 5), target: new THREE.Vector3(-15, 2, -10) },
  kopitiam: { pos: new THREE.Vector3(-8.5, 0, -4.6), cam: new THREE.Vector3(-11, 11, 6), target: new THREE.Vector3(-8.2, 2, -10) },
  matcha_bar: { pos: new THREE.Vector3(-1.5, 0, -4.6), cam: new THREE.Vector3(3, 12, 6), target: new THREE.Vector3(-1.5, 3, -10) },
  pickleball: { pos: new THREE.Vector3(12.0, 0, -3.5), cam: new THREE.Vector3(24, 14, 7), target: new THREE.Vector3(12.5, 1.5, -10) },
  guardhouse: { pos: new THREE.Vector3(9, 0, 5.5), cam: new THREE.Vector3(0, 10, 11), target: new THREE.Vector3(10.5, 0.5, 7.5) },
  taman_park: { pos: new THREE.Vector3(2.8, 0, 11.2), cam: new THREE.Vector3(14, 15, 25), target: new THREE.Vector3(3, 1, 11) },
  overview: { pos: new THREE.Vector3(0, 0, 0), cam: new THREE.Vector3(0, 29, 38), target: new THREE.Vector3(0, 1, 0) }
};

export class TamanWorld {
  constructor(scene, registries) {
    this.registries = registries;
    this.scene = scene;
    this.worldGroup = new THREE.Group();
    this.scene.add(this.worldGroup);

    this.interactiveHubs = [];
    this.nightLights = [];
    this.courtLights = [];
    this.parcelGroup = new THREE.Group();
    this.seasonalGroups = {};
    this.cats = [];
    // Padded footprints in world X/Z for shoplots, net, pondok, barrier and vehicles.
    this.obstacles = [
      [-18.9, -13.6, 2.2, -7.3], [12.1, -14.1, 12.9, -6.9],
      [10.2, 6.6, 13.6, 9.8], [5.6, 8.6, 10.2, 9.4], [16.6, 4.7, 21.4, 5.9],
      [-22.1, 0.9, -17.9, 3.1], [-11.1, 0.9, -6.9, 3.1], [15.9, -3.1, 20.1, -0.9],
      [-6.2, -3.1, -3.8, -1.2]
    ];
    this.roadMaterial = null;
    this.rainPoints = null;
    this.lightningTimer = 0;

    this.setupLighting();
    this.buildTerrainAndRoads();
    this.buildPerimeter();
    this.buildShoplotStrip();
    this.buildPickleballCourt();
    this.buildGuardhouseAndPark();
    this.buildTropicalGreenery();
    this.buildNeighbourhoodCats();
    this.buildRainSystem();
    this.buildSeasonalDecor();
  }

  setupLighting() {
    this.hemiLight = new THREE.HemisphereLight(0xddeefe, 0xf2ca96, 0.85);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(0xffecc9, 1.45);
    this.sunLight.position.set(18, 28, 16);
    this.sunLight.castShadow = true;
    const shadowSize = window.innerWidth < 960 ? 1024 : 2048;
    this.sunLight.shadow.mapSize.set(shadowSize, shadowSize);
    this.sunLight.shadow.camera.near = 2;
    this.sunLight.shadow.camera.far = 90;
    const d = 28;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.bias = -0.0005;
    this.scene.add(this.sunLight);

    this.scene.fog = new THREE.Fog(0xd8eefc, 38, 92);
    this.scene.background = new THREE.Color(0x9bd0f5);
  }

  buildTerrainAndRoads() {
    // Ground lawn
    const grass = new THREE.Mesh(new THREE.PlaneGeometry(190, 190), mat('#6E9D5C', 0.94));
    grass.material.map = grain(30, 30);
    grass.rotation.x = -Math.PI / 2;
    grass.receiveShadow = true;
    grass.userData.isWalkableGround = true;
    this.worldGroup.add(grass);
    this.groundMesh = grass;

    // Main East-West Taman asphalt road + North-South feeder road
    this.roadMaterial = mat('#3A3F47', 0.86, 0.08);
    this.roadMaterial.map = grain(6, 2);
    const mainRoad = new THREE.Mesh(new THREE.BoxGeometry(58, 0.08, 6.2), this.roadMaterial);
    mainRoad.position.set(0, 0.03, 0);
    mainRoad.receiveShadow = true;

    const sideRoad = new THREE.Mesh(new THREE.BoxGeometry(5.2, 0.08, 24), this.roadMaterial);
    sideRoad.position.set(2.5, 0.025, 12);
    sideRoad.receiveShadow = true;
    this.worldGroup.add(mainRoad, sideRoad);

    // Crisp white road dashes
    const dashMat = mat('#EFECE6', 0.8);
    for (let x = -24; x <= 24; x += 3.2) {
      const dash = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.02, 0.16), dashMat);
      dash.position.set(x, 0.075, 0);
      this.worldGroup.add(dash);
    }

    // Iconic Malaysian yellow-and-black kerb blocks along the shoplot road edge
    const yellowMat = mat('#E6B830', 0.78);
    const blackMat = mat('#22252A', 0.82);
    for (let i = -18; i <= 18; i++) {
      const kerb = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.18, 0.28), i % 2 === 0 ? yellowMat : blackMat);
      kerb.position.set(i * 1.25, 0.09, -3.25);
      kerb.receiveShadow = true;
      this.worldGroup.add(kerb);
    }

    // Taman warm sodium streetlamps
    const lampPositions = [-16, -5, 6, 16];
    for (const lx of lampPositions) {
      this.addStreetLamp(lx, 3.6);
    }
  }

  buildPerimeter() {
    // One draw per primitive, even with hundreds of fence posts and drain grates.
    const boxes = [], leaves = [], wheels = [];
    const box = (...args) => boxes.push(args);
    const concrete = '#b8b5a4', steel = '#37464d';
    for (const side of [-1, 1]) {
      for (let i = -13; i <= 13; i++) {
        const x = 2 * i;
        const z = side > 0 ? 24 : -20;
        if (side < 0 || x < 0 || x > 5) {
          box(x, 0.55, z, 0.16, 1.1, 0.16, concrete);
          box(x, 0.6, z, 2, 0.2, 0.13, steel);
          leaves.push([x, 0.58, z + side, 1.65, 1.1 + 0.3 * Math.sin(x), 1.1, '#497b4e']);
        }
        if (Math.abs(x) > 3 && x >= -20 && x <= 24) {
          box(side * 26, 0.5, x, 0.22, 1, 2, concrete);
          leaves.push([side * 27, 0.8, x, 1.3, 1.5, 1.7, '#508351']);
        }
        // Layered apartment blocks receding into haze.
        const height = 4 + (i * i * 7 % 11);
        box(i * 4, height / 2, side * (40 + i % 4), 3.6, height, 4, '#7d929a');
        box(i * 4, height, side * (40 + i % 4), 2, 1.2, 2, '#657981');
        box(side * 42, height / 2, i * 4, 4, height, 3.6, '#84989d');
      }
    }
    for (const x of [-13, -9]) {
      for (let j = 0; j < 5; j++) {
        const width = 3.2 - j * 0.55;
        box(x, 8 + j * 2, -32, width, 16 - 2 * j, width, '#617c89');
      }
      box(x, 21, -32, 0.14, 5, 0.14, '#516575');
    }
    box(-11, 12, -32, 4, 0.55, 0.7, '#637985');
    for (const x of [-13, 15]) {
      box(x, 0.02, 3.28, 20, 0.04, 0.36, steel);
      for (let j = -39; j <= 39; j++) box(x + j / 4, 0.065, 3.28, 0.09, 0.04, 0.4, concrete);
    }
    for (const [x, z, paint] of [[-20, 2, '#cc553c'], [18, -2, '#f2e5c9'], [-9, 2, '#507f91']]) {
      box(x, 0.61, z, 3.5, 0.65, 1.55, paint);
      box(x, 1.08, z, 2.25, 0.62, 1.38, '#344959');
      box(x, 1.4, z, 2.3, 0.11, 1.43, paint);
      for (const sign of [-1, 1]) {
        box(x, 1.12, z + sign * 0.69, 0.13, 0.55, 0.05, paint);
        box(x - 1.76, 0.66, z + sign * 0.48, 0.05, 0.21, 0.4, '#ffefad');
        for (const offset of [-1.12, 1.12]) wheels.push([x + offset, 0.39, z + sign * 0.74, 0.34, 0.34, 0.13, '#242934']);
      }
    }
    for (const z of [-2.6, -1.7]) {
      for (const dx of [-0.6, 0.6]) wheels.push([-5 + dx, 0.37, z, 0.3, 0.3, 0.11, steel]);
      box(-5, 0.62, z, 1.2, 0.32, 0.4, '#239478');
      box(-5.2, 0.81, z, 0.76, 0.12, 0.41, steel);
      box(-4.45, 0.84, z, 0.1, 0.73, 0.14, steel);
      box(-4.45, 1.2, z, 0.11, 0.09, 0.65, steel);
    }
    for (const x of [17, 21]) box(x, 1.35, 5.4, 0.14, 2.7, 0.14, steel);
    box(19, 2.7, 4.9, 4.6, 0.22, 1.9, '#257e81');
    box(19, 0.51, 5.15, 3.8, 0.16, 0.6, '#e4ab53');
    box(19, 0.25, 5.15, 3, 0.5, 0.32, steel);
    const sign = new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.72, 0.08),
      new THREE.MeshBasicMaterial({ map: makeSignTexture('BAS PJ', 'TAMAN • PJ 01', '#146966', '#fff9de') }));
    sign.position.set(19, 2.18, 5.38);
    this.worldGroup.add(sign);
    for (const [list, geometry] of [[boxes, new THREE.BoxGeometry()], [leaves, new THREE.DodecahedronGeometry(1)],
      [wheels, new THREE.CylinderGeometry(1, 1, 2, 12).rotateX(Math.PI / 2)]]) {
      const batch = new THREE.InstancedMesh(geometry, mat('#ffffff'), list.length);
      list.forEach(([x, y, z, w, h, d, color], index) => {
        batch.setMatrixAt(index, new THREE.Matrix4().makeScale(w, h, d).setPosition(x, y, z));
        batch.setColorAt(index, new THREE.Color(color));
      });
      batch.receiveShadow = true;
      this.worldGroup.add(batch);
    }
  }

  addStreetLamp(x, z) {
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 4.4, 8), mat('#3E454D', 0.5, 0.5));
    pole.position.y = 2.2;
    pole.castShadow = true;
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.1, 1.0), mat('#3E454D', 0.5, 0.5));
    arm.position.set(0, 4.35, -0.45);
    const bulb = new THREE.Mesh(
      new THREE.BoxGeometry(0.32, 0.14, 0.42),
      new THREE.MeshBasicMaterial({ color: '#FFD28A' })
    );
    bulb.position.set(0, 4.25, -0.88);
    g.add(pole, arm, bulb);

    const light = new THREE.PointLight(0xffb76b, 0, 14, 1.6);
    light.position.set(0, 4.0, -0.88);
    g.add(light);
    this.nightLights.push({ light, maxIntensity: 2.2 });
    this.worldGroup.add(g);
  }

  registerHub(group, hubId, label) {
    group.userData = { interactType: 'hub', hubId, label };
    this.interactiveHubs.push(group);
  }

  buildShoplotStrip() {
    // Raised five-foot way (kaki lima) sidewalk running under all 3 shoplots
    const sidewalk = new THREE.Mesh(new THREE.BoxGeometry(22.5, 0.2, 8.8), finish('nyonya','#e8ded2'));
    sidewalk.position.set(-8.5, 0.08, -9.2);
    sidewalk.receiveShadow = true;
    this.worldGroup.add(sidewalk);

    // 1. CORNER MAMAK (X = -15.2)
    const mamak = new THREE.Group();
    mamak.position.set(-15.2, 0.18, -10.4);
    const mamakBody = new THREE.Mesh(new THREE.BoxGeometry(6.6, 5.8, 5.4), mat('#EFE6D5', 0.85));
    mamakBody.position.y = 2.9;
    mamakBody.castShadow = true;
    mamakBody.receiveShadow = true;
    const mamakAwning = new THREE.Mesh(new THREE.BoxGeometry(6.8, 0.24, 2.4), mat('#1D7A46', 0.72));
    mamakAwning.position.set(0, 2.95, 3.3);
    mamakAwning.rotation.x = 0.22;
    mamakAwning.castShadow = true;

    const mamakSign = new THREE.Mesh(
      new THREE.BoxGeometry(5.8, 1.05, 0.16),
      new THREE.MeshStandardMaterial({
        map: makeSignTexture('RESTORAN MAMAK', 'ROTI CANAI • TEH TARIK 24H', '#1D7A46', '#F4C430'),
        roughness: 0.4
      })
    );
    mamakSign.position.set(0, 3.65, 2.75);

    // Stainless roti canai counter + plastic outdoor tables & red/blue stools
    const counter = new THREE.Mesh(new THREE.BoxGeometry(2.4, 1.05, 0.9), mat('#C9D2D9', 0.35, 0.7));
    counter.position.set(-1.5, 0.52, 3.2);
    mamak.add(mamakBody, mamakAwning, mamakSign, counter);

    for (const [tx, tz, stoolHex] of [
      [1.2, 3.7, '#D9433E'],
      [-1.1, 4.7, '#2E66B8']
    ]) {
      const tbl = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.72, 1.15), mat('#F2EFEA', 0.7));
      tbl.position.set(tx, 0.36, tz);
      tbl.castShadow = true;
      const st1 = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.22, 0.44, 8), mat(stoolHex, 0.6));
      st1.position.set(tx - 0.75, 0.22, tz);
      const st2 = st1.clone();
      st2.position.set(tx + 0.75, 0.22, tz);
      mamak.add(tbl, st1, st2);
    }

    const mamakLight = new THREE.PointLight(0xe4f4ff, 0, 12, 1.6);
    mamakLight.position.set(0, 2.6, 3.8);
    mamak.add(mamakLight);
    this.nightLights.push({ light: mamakLight, maxIntensity: 2.6 });

    this.registerHub(mamak, 'mamak', 'Corner Mamak (Nasi Lemak & Lepak)');
    this.worldGroup.add(mamak);

    // 2. MARBLE-TOP KOPITIAM (X = -8.4)
    const kopitiam = new THREE.Group();
    kopitiam.position.set(-8.4, 0.18, -10.4);
    const kopiBody = new THREE.Mesh(new THREE.BoxGeometry(6.6, 5.8, 5.4), mat('#96B09C', 0.86));
    kopiBody.position.y = 2.9;
    kopiBody.castShadow = true;
    kopiBody.receiveShadow = true;

    const kopiSign = new THREE.Mesh(
      new THREE.BoxGeometry(5.6, 1.0, 0.16),
      new THREE.MeshStandardMaterial({
        map: makeSignTexture('KOPITIAM TAMAN', 'KOPI O • KAYA TOAST', '#A62B2B', '#F4D58D'),
        roughness: 0.45
      })
    );
    kopiSign.position.set(0, 3.65, 2.75);

    // Kaki lima pillars + round marble-top tables
    for (const px of [-2.9, 2.9]) {
      const col = new THREE.Mesh(new THREE.BoxGeometry(0.42, 3.1, 0.42), mat('#EFE6D5', 0.85));
      col.position.set(px, 1.55, 3.9);
      col.castShadow = true;
      kopitiam.add(col);
    }

    for (const tx of [-1.2, 1.3]) {
      const top = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.62, 0.08, 12), mat('#EAE4DA', 0.45));
      top.position.set(tx, 0.76, 3.6);
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.2, 0.72, 8), mat('#4D3222', 0.8));
      leg.position.set(tx, 0.36, 3.6);
      kopitiam.add(top, leg);
    }

    const kopiLight = new THREE.PointLight(0xffcf87, 0, 11, 1.6);
    kopiLight.position.set(0, 2.6, 3.6);
    kopitiam.add(kopiBody, kopiSign, kopiLight);
    this.nightLights.push({ light: kopiLight, maxIntensity: 2.0 });

    this.registerHub(kopitiam, 'kopitiam', 'Marble-Top Kopitiam (Kaya Toast & Careers)');
    this.worldGroup.add(kopitiam);

    // 3. UPSTAIRS MATCHA & SPECIALTY COFFEE BAR (X = -1.6)
    const matcha = new THREE.Group();
    matcha.position.set(-1.6, 0.18, -10.4);
    const matchaBase = new THREE.Mesh(new THREE.BoxGeometry(6.6, 6.2, 5.4), mat('#D68C59', 0.82));
    matchaBase.position.y = 3.1;
    matchaBase.castShadow = true;
    matchaBase.receiveShadow = true;

    // Ground wooden entry + iconic upstairs warm glowing glass cafe bay
    const upstairsGlass = new THREE.Mesh(
      new THREE.BoxGeometry(5.4, 2.0, 0.2),
      new THREE.MeshStandardMaterial({
        color: '#FFE6B3',
        emissive: '#E09D45',
        emissiveIntensity: 0.45,
        roughness: 0.22
      })
    );
    upstairsGlass.position.set(0, 4.55, 2.68);

    const matchaSign = new THREE.Mesh(
      new THREE.BoxGeometry(5.2, 0.92, 0.18),
      new THREE.MeshStandardMaterial({
        map: makeSignTexture('MATCHA & OAT ↑', 'LESS SUGAR • SPECIALTY COFFEE', '#3C5943', '#F5EFE4'),
        roughness: 0.42
      })
    );
    matchaSign.position.set(0, 3.15, 2.82);

    const ledgePlanter = new THREE.Mesh(new THREE.BoxGeometry(5.2, 0.32, 0.45), mat('#A97C50', 0.78));
    ledgePlanter.position.set(0, 3.5, 2.9);
    const sageAwning = new THREE.Mesh(new THREE.BoxGeometry(5.8, 0.18, 1.4), mat('#6F996D', 0.78));
    sageAwning.position.set(0, 2.55, 3.25);
    sageAwning.rotation.x = 0.25;

    const matchaLight = new THREE.PointLight(0xffcc80, 0, 12, 1.5);
    matchaLight.position.set(0, 4.5, 3.6);
    matcha.add(matchaBase, upstairsGlass, matchaSign, ledgePlanter, sageAwning, matchaLight);
    this.nightLights.push({ light: matchaLight, maxIntensity: 2.3 });

    this.registerHub(matcha, 'matcha_bar', 'Upstairs Matcha & Oat Coffee Bar');
    this.worldGroup.add(matcha);
    [mamak,kopitiam,matcha].forEach(shopfront);

    // Continuous pitched terracotta shophouse roof ridge
    const roofStrip = new THREE.Mesh(new THREE.BoxGeometry(20.6, 0.6, 5.8), mat('#8E4630', 0.8));
    roofStrip.position.set(-8.4, 6.45, -10.4);
    roofStrip.castShadow = true;
    this.worldGroup.add(roofStrip);
  }

  buildPickleballCourt() {
    const court = new THREE.Group();
    court.position.set(12.5, 0.05, -10.5);

    // Outer green apron & regulation teal-blue court surface
    const apron = new THREE.Mesh(new THREE.BoxGeometry(12.4, 0.14, 9.2), mat('#3B6B4F', 0.85));
    apron.position.y = 0.07;
    apron.receiveShadow = true;

    const playingArea = new THREE.Mesh(new THREE.BoxGeometry(9.6, 0.16, 6.4), mat('#2A6E8C', 0.74));
    playingArea.position.y = 0.08;
    playingArea.receiveShadow = true;

    // White regulation court lines
    const lineMat = mat('#F7F7F5', 0.7);
    const borderN = new THREE.Mesh(new THREE.BoxGeometry(9.6, 0.02, 0.1), lineMat);
    borderN.position.set(0, 0.17, -3.15);
    const borderS = borderN.clone();
    borderS.position.z = 3.15;
    const borderW = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.02, 6.4), lineMat);
    borderW.position.set(-4.75, 0.17, 0);
    const borderE = borderW.clone();
    borderE.position.x = 4.75;
    const kitchenL = borderW.clone();
    kitchenL.position.x = -1.6;
    const kitchenR = borderW.clone();
    kitchenR.position.x = 1.6;

    // Center net
    const netMat = new THREE.MeshStandardMaterial({ color: '#FFFFFF', transparent: true, opacity: 0.75, roughness: 0.9 });
    const net = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.82, 6.5), netMat);
    net.position.set(0, 0.56, 0);

    // Open-sided indoor canopy pillars & high beam roof
    const steelMat = mat('#2F363D', 0.45, 0.65);
    for (const [px, pz] of [
      [-5.8, -4.2],
      [5.8, -4.2],
      [-5.8, 4.2],
      [5.8, 4.2]
    ]) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.16, 4.6, 8), steelMat);
      post.position.set(px, 2.3, pz);
      post.castShadow = true;
      court.add(post);
    }

    // Translucent canopy eaves so camera can see court clearly from above
    const canopyFrame = new THREE.Mesh(
      new THREE.BoxGeometry(12.2, 0.22, 1.2),
      mat('#43505C', 0.5, 0.5)
    );
    canopyFrame.position.set(0, 4.65, -4.1);
    const courtSign = new THREE.Mesh(
      new THREE.BoxGeometry(4.8, 0.82, 0.14),
      new THREE.MeshStandardMaterial({
        map: makeSignTexture('PJ PICKLEBALL CLUB', '8 PM INDOOR COURT BOOKINGS', '#2A6E8C', '#F2C94C'),
        roughness: 0.4
      })
    );
    courtSign.position.set(0, 4.65, -3.42);

    const floodLight = new THREE.PointLight(0xeef7ff, 0, 18, 1.4);
    floodLight.position.set(0, 4.3, 0);
    this.courtLights.push(floodLight);

    court.add(apron, playingArea, borderN, borderS, borderW, borderE, kitchenL, kitchenR, net, canopyFrame, courtSign, floodLight);
    this.registerHub(court, 'pickleball', 'Indoor Pickleball Club (8 PM Court)');
    this.worldGroup.add(court);
  }

  buildGuardhouseAndPark() {
    // GUARDHOUSE PONDOK + BOOM GATE + PARCEL RACK (X = 11.5, Z = 7.5)
    const guard = new THREE.Group();
    guard.position.set(11.5, 0.05, 8.2);

    const base = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.18, 4.4), mat('#CFC9BE', 0.85));
    base.position.y = 0.09;
    const pondok = new THREE.Mesh(new THREE.BoxGeometry(2.6, 2.5, 2.4), mat('#F2ECE1', 0.84));
    pondok.position.set(0.4, 1.35, 0);
    pondok.castShadow = true;
    const roof = new THREE.Mesh(new THREE.ConeGeometry(2.2, 0.9, 4), mat('#2F5D73', 0.72));
    roof.rotation.y = Math.PI / 4;
    roof.position.set(0.4, 3.0, 0);
    roof.castShadow = true;

    const guardSign = new THREE.Mesh(
      new THREE.BoxGeometry(2.4, 0.56, 0.12),
      new THREE.MeshStandardMaterial({
        map: makeSignTexture('PONDOK PENGAWAL', 'PARCEL PICKUP', '#243447', '#F2C94C'),
        roughness: 0.45
      })
    );
    guardSign.position.set(0.4, 2.45, 1.26);

    // Striped boom gate arm extending toward feeder road
    const gatePost = new THREE.Mesh(new THREE.BoxGeometry(0.32, 1.1, 0.32), mat('#D9433E', 0.55));
    gatePost.position.set(-1.6, 0.55, 0.8);
    const boomArm = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.12, 0.12), mat('#F4F1EA', 0.5));
    boomArm.position.set(-3.5, 0.98, 0.8);
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.13, 0.13), mat('#D9433E', 0.5));
    stripe.position.set(-3.5, 0.98, 0.8);

    // Parcel shelf next to pondok
    const shelf = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.85, 0.75), mat('#7C583B', 0.82));
    shelf.position.set(-1.1, 0.45, -1.1);

    this.parcelGroup.position.set(-1.1, 0.9, -1.1);
    const boxMat = mat('#C6945A', 0.85);
    const tapeMat = mat('#E85D4A', 0.6);
    for (let i = 0; i < 3; i++) {
      const parcel = new THREE.Group();
      const box = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.32, 0.36), boxMat);
      const tape = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.08, 0.38), tapeMat);
      parcel.add(box, tape);
      parcel.position.set((i - 1) * 0.36, 0.18 + (i === 2 ? 0.28 : 0), i === 2 ? 0 : 0.04);
      parcel.visible = i === 0;
      this.parcelGroup.add(parcel);
    }

    guard.add(base, pondok, roof, guardSign, gatePost, boomArm, stripe, shelf, this.parcelGroup);
    this.registerHub(guard, 'guardhouse', 'Taman Guardhouse (Parcel Pickup & Rider Shift)');
    this.worldGroup.add(guard);

    // TAMAN PARK 5K JOGGING LOOP & BENCH (X = 11, Z = 16.5)
    const park = new THREE.Group();
    park.position.set(11.0, 0.04, 16.5);
    const trackOuter = new THREE.Mesh(new THREE.RingGeometry(3.2, 4.7, 24), mat('#B97856', 0.9));
    trackOuter.rotation.x = -Math.PI / 2;
    trackOuter.position.y = 0.03;
    trackOuter.receiveShadow = true;

    const parkBench = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.45, 0.55), mat('#7C5233', 0.82));
    parkBench.position.set(-1.5, 0.25, 0);
    parkBench.castShadow = true;

    const parkSign = new THREE.Mesh(
      new THREE.BoxGeometry(2.3, 0.55, 0.1),
      new THREE.MeshStandardMaterial({
        map: makeSignTexture('TAMAN 5K LOOP', 'WEEKEND RUNS', '#3B6B4F', '#FFFFFF'),
        roughness: 0.45
      })
    );
    parkSign.position.set(0, 1.5, -2.5);
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 1.5, 6), mat('#4A4A4A', 0.7));
    post.position.set(0, 0.75, -2.5);

    park.add(trackOuter, parkBench, parkSign, post);
    this.registerHub(park, 'taman_park', 'Taman Park Loop (Weekend 5K Run & Oyen Cat)');
    this.worldGroup.add(park);
  }

  buildTropicalGreenery() {
    const treePositions = [
      [-20, -14], [-16, 6], [-13, 22], [-2, 16], [11, 16.5], [19, 14], [21, -2], [20, -14], [3, -14]
    ];
    for (let i = 0; i < treePositions.length; i++) {
      const [tx, tz] = treePositions[i];
      const tree = i % 2 === 0 ? this.createAngsanaTree() : this.createBananaCluster();
      tree.position.set(tx, 0, tz);
      this.worldGroup.add(tree);
    }
  }

  createAngsanaTree() {
    const g = new THREE.Group();
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.38, 3.2, 7), mat('#6E4C35', 0.92));
    trunk.position.y = 1.6;
    trunk.castShadow = true;
    const canopyMat = mat('#3F7A47', 0.86);
    const c1 = new THREE.Mesh(new THREE.DodecahedronGeometry(1.85, 0), canopyMat);
    c1.position.set(0, 3.9, 0);
    c1.scale.set(1.25, 0.75, 1.15);
    c1.castShadow = true;
    const c2 = new THREE.Mesh(new THREE.DodecahedronGeometry(1.25, 0), mat('#4E8C53', 0.86));
    c2.position.set(0.9, 3.4, 0.6);
    c2.castShadow = true;
    g.add(trunk, c1, c2);
    return g;
  }

  createBananaCluster() {
    const g = new THREE.Group();
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.18, 2.2, 7), mat('#5E8C4A', 0.85));
    stem.position.y = 1.1;
    stem.castShadow = true;
    g.add(stem);
    // Taper each frond, fold along its midrib and arch the tip down.
    const frond = new THREE.PlaneGeometry(1,1,2,12);
    const pos = frond.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const t = pos.getY(i)+0.5;
      const x = pos.getX(i)*0.68*Math.pow(Math.sin(Math.PI*t),0.66);
      pos.setXYZ(i,x,2.1*t-2.26*t*t-Math.abs(x)*0.5,1.95*t);
    }
    frond.computeVertexNormals();
    const greens = ['#477b39','#6a943f','#355f35'].map(c =>
      new THREE.MeshStandardMaterial({ color:c, side:THREE.DoubleSide }));
    for (let i=0;i<9;i++) {
      const leaf = new THREE.Mesh(frond,greens[i%3]);
      leaf.position.y = 2.13;
      leaf.rotation.order = 'YXZ';
      leaf.rotation.y = i*2.4;
      leaf.rotation.x = 0.24-i*0.105;
      leaf.scale.z = 1-0.038*i;
      leaf.castShadow = true;
      g.add(leaf);
    }
    return g;
  }

  buildNeighbourhoodCats() {
    const configs = [
      { name: 'Oyen', bodyHex: '#E28B3E', accentHex: '#F7E7D2', center: new THREE.Vector3(7.5, 0, 6.2), radius: 2.3, speed: 0.45 },
      { name: 'Tomyam', bodyHex: '#F2EDE4', accentHex: '#332C28', center: new THREE.Vector3(-12.2, 0, -4.2), radius: 2.6, speed: 0.36 }
    ];

    for (const cfg of configs) {
      const cat = new THREE.Group();
      const body = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.24, 0.56), mat(cfg.bodyHex, 0.85));
      body.position.y = 0.22;
      body.castShadow = true;
      const head = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.24, 0.24), mat(cfg.bodyHex, 0.85));
      head.position.set(0, 0.34, 0.3);
      const earL = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.12, 4), mat(cfg.accentHex, 0.8));
      earL.position.set(-0.08, 0.5, 0.3);
      const earR = earL.clone();
      earR.position.x = 0.08;
      const tail = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.04, 0.36, 6), mat(cfg.accentHex, 0.85));
      tail.position.set(0, 0.38, -0.32);
      tail.rotation.x = -0.5;
      cat.add(body, head, earL, earR, tail);
      cat.userData = { cat: cfg.name, interactType: 'hub', hubId: 'taman_park', label: `Pet ${cfg.name} the Taman Cat` };
      this.worldGroup.add(cat);
      this.interactiveHubs.push(cat);
      this.cats.push({ mesh: cat, ...cfg, phase: Math.random() * Math.PI * 2 });
    }
  }

  buildRainSystem() {
    const count = 950;
    const positions = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      positions[i * 3] = (Math.random() - 0.5) * 56;
      positions[i * 3 + 1] = Math.random() * 26;
      positions[i * 3 + 2] = (Math.random() - 0.5) * 48;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const rainMat = new THREE.PointsMaterial({
      color: 0xcbe4ff,
      size: 0.24,
      transparent: true,
      opacity: 0.72
    });
    this.rainPoints = new THREE.Points(geo, rainMat);
    this.rainPoints.visible = false;
    this.scene.add(this.rainPoints);
  }

  buildSeasonalDecor() {
    const lane = new THREE.Mesh(new THREE.BoxGeometry(6.6, 0.08, 16.8), mat('#b7a28b'));
    lane.position.set(-20.7, 0.02, 12.2);
    lane.receiveShadow = true;
    this.worldGroup.add(lane);
    const cable = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.04, 15.3), mat('#524536'));
    cable.position.set(-18.6, 3.28, 12);
    this.worldGroup.add(cable);
    for (const z of [4.4, 19.6]) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.07, 3.32, 8), mat('#574438'));
      post.position.set(-18.6, 1.66, z);
      this.worldGroup.add(post);
    }
    const lanterns = new THREE.InstancedMesh(new THREE.SphereGeometry(0.125, 8, 6),
      new THREE.MeshBasicMaterial({ color: '#ffe4a2' }), 17);
    for (let i = 0; i < 17; i++) {
      lanterns.setMatrixAt(i, new THREE.Matrix4().makeTranslation(-18.6, 3.18, 4.8 + i * 0.9));
    }
    this.worldGroup.add(lanterns);
    this.stalls = [];
    const { catalog, activities } = this.registries;
    const seasonal = Object.entries(catalog.festivalStalls).map(([season, activityId]) => ({
      season, activityId, color: '#98364b', name: activities.activities.find(a => a.id === activityId).shortLabel
    }));
    for (const [i, def] of [...catalog.stalls, ...seasonal].entries()) {
      const z = 6 + Math.min(i, catalog.stalls.length) * 3.9;
      const group = new THREE.Group();
      group.position.set(-22, 0.06, z);
      group.rotation.y = Math.PI / 2;
      const act = activities.activities.find(a => a.id === def.activityId);
      const part = (geometry, material, x, y, depth) => {
        const mesh = new THREE.Mesh(geometry, material);
        mesh.position.set(x, y, depth);
        group.add(mesh);
        return mesh;
      };
      const cloth = mat(def.color);
      part(new THREE.ConeGeometry(2.24, 0.91, 4), cloth, 0, 2.88, 0).rotation.y = Math.PI / 4;
      part(new THREE.BoxGeometry(3, 0.88, 1), cloth, 0, 0.44, 0.57);
      part(new THREE.BoxGeometry(3.1, 0.1, 1.2), mat('#f6dda2'), 0, 0.94, 0.57);
      const sign = makeSignTexture(def.name, `RM ${act.costRinggit}  •  ${act.durationMin} MIN`, def.color, '#fff4c4');
      part(new THREE.BoxGeometry(3.15, 0.78, 0.12), new THREE.MeshBasicMaterial({ map: sign }), 0, 2.04, 1.48);
      for (const x of [-1.42, 1.42]) {
        part(new THREE.BoxGeometry(0.08, 2.6, 0.08), mat('#433831'), x, 1.24, 0.28);
        part(new THREE.SphereGeometry(0.13, 8, 5), new THREE.MeshBasicMaterial({ color: '#ffd574' }), x, 1.64, 1.29);
      }
      for (let j = 0; j < 5; j++) {
        const height = i === 2 ? 0.54 : 0.15;
        part(new THREE.CylinderGeometry(0.2, 0.18, height, 8),
          mat(['#ec9956', '#ebb961', '#a9be66'][j % 3]), j * 0.5 - 1, 1 + height / 2, 0.6);
      }
      group.userData = { interactType: 'stall', label: def.name, activity: def.activityId,
        season: def.season, destination: new THREE.Vector3(-19.8, 0, z) };
      this.worldGroup.add(group);
      this.stalls.push(group);
      if (!def.season) this.obstacles.push([-23.7, z - 1.75, -20.6, z + 1.75]);
    }
    this.obstacles.push([-23.7, 16, -20.6, 19.5]);
    this.streetHubs = [...this.interactiveHubs];

    // Hari Raya: Pelita bamboo lamps glowing warmly along the Taman road
    const raya = new THREE.Group();
    for (let i = -12; i <= 12; i += 4) {
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.07, 1.2, 6), mat('#8C6B3F', 0.85));
      pole.position.set(i, 0.6, -3.7);
      const flame = new THREE.Mesh(
        new THREE.SphereGeometry(0.14, 8, 8),
        new THREE.MeshBasicMaterial({ color: '#FFBE42' })
      );
      flame.position.set(i, 1.32, -3.7);
      raya.add(pole, flame);
    }
    raya.visible = false;
    this.seasonalGroups.hari_raya = raya;
    this.worldGroup.add(raya);

    // Deepavali: vibrant floor kolam mandala near the Taman intersection
    const deepavali = new THREE.Group();
    const ringColors = ['#E89A2C', '#D93B6A', '#2B4B9E', '#3DB370'];
    ringColors.forEach((hex, idx) => {
      const ring = new THREE.Mesh(new THREE.RingGeometry(0.4 + idx * 0.42, 0.78 + idx * 0.42, 12), mat(hex, 0.85));
      ring.rotation.x = -Math.PI / 2;
      ring.position.set(2.5, 0.1, 4.5);
      deepavali.add(ring);
    });
    deepavali.visible = false;
    this.seasonalGroups.deepavali = deepavali;
    this.worldGroup.add(deepavali);

    // CNY: glowing red lanterns strung across the shoplots
    const cny = new THREE.Group();
    for (let x = -17; x <= 1; x += 2.6) {
      const lantern = new THREE.Mesh(
        new THREE.SphereGeometry(0.34, 10, 8),
        new THREE.MeshStandardMaterial({ color: '#D62828', emissive: '#FF5E3A', emissiveIntensity: 0.6 })
      );
      lantern.position.set(x, 4.6, -5.6);
      cny.add(lantern);
    }
    cny.visible = false;
    this.seasonalGroups.cny = cny;
    this.worldGroup.add(cny);
  }

  updateFromState(state, homeBuilder, deltaSec, elapsedSec) {
    // Update visible parcel count at guardhouse
    const parcels = state.pendingParcels || 0;
    this.parcelGroup.children.forEach((child, idx) => {
      child.visible = idx < parcels;
    });

    if (this.marketSeason !== state.seasonEvent || !this.marketReady) {
      this.marketSeason = state.seasonEvent;
      this.marketReady = true;
      const open = this.stalls.filter(stall => {
        stall.visible = !stall.userData.season || stall.userData.season === state.seasonEvent;
        return stall.visible;
      });
      this.interactiveHubs = [...this.streetHubs, ...open];
    }

    // Toggle seasonal props
    for (const [key, grp] of Object.entries(this.seasonalGroups)) {
      grp.visible = state.seasonEvent === key;
    }

    // Atmosphere & lighting based on weather + time of day
    const weather = state.weather || 'sunny';
    let bgHex = 0x8bc7f2;
    let fogHex = 0xd6ecfc;
    let sunHex = 0xffedcf;
    let sunIntensity = 2.2;
    let hemiIntensity = 1.35;
    let nightFactor = 0.0;
    let sunPos = [18, 28, 16];

    if (weather === 'tropical_rain') {
      bgHex = 0x45576c;
      fogHex = 0x5c6f82;
      sunHex = 0x9db5cc;
      sunIntensity = 0.55;
      hemiIntensity = 0.65;
      nightFactor = 0.65;
      sunPos = [8, 20, 10];
    } else if (weather === 'golden_evening') {
      bgHex = 0xf09d62;
      fogHex = 0xf5b884;
      sunHex = 0xffbd72;
      sunIntensity = 1.25;
      hemiIntensity = 0.75;
      nightFactor = 0.45;
      sunPos = [-22, 11, 14];
    } else if (weather === 'night') {
      bgHex = 0x131d33;
      fogHex = 0x24384c;
      sunHex = 0x7c9ac4;
      sunIntensity = 0.35;
      hemiIntensity = 0.32;
      nightFactor = 1.0;
      sunPos = [-12, 22, -12];
    }

    // Occasional lightning flash during 4 PM tropical rainstorm
    if (weather === 'tropical_rain') {
      this.lightningTimer -= deltaSec;
      if (this.lightningTimer <= 0) {
        this.lightningTimer = 4.5 + Math.random() * 5.5;
        sunIntensity = 2.8;
      }
    }

    this.scene.background.lerp(new THREE.Color(bgHex), Math.min(1, deltaSec * 2.5));
    this.scene.fog.color.lerp(new THREE.Color(fogHex), Math.min(1, deltaSec * 2.5));
    this.sunLight.color.lerp(new THREE.Color(sunHex), Math.min(1, deltaSec * 2.5));
    this.sunLight.intensity += (sunIntensity - this.sunLight.intensity) * Math.min(1, deltaSec * 3.5);
    this.sunLight.position.set(...sunPos);
    this.hemiLight.intensity += (hemiIntensity - this.hemiLight.intensity) * Math.min(1, deltaSec * 3);

    // Wet road sheen during tropical rain
    if (this.roadMaterial) {
      const targetRough = weather === 'tropical_rain' ? 0.28 : 0.86;
      this.roadMaterial.roughness += (targetRough - this.roadMaterial.roughness) * Math.min(1, deltaSec * 2.5);
    }

    // Streetlamps & shoplot warm lights
    for (const item of this.nightLights) {
      item.light.intensity = item.maxIntensity * nightFactor;
    }
    // Pickleball court floodlights shine extra bright in evening / 8 PM bookings
    const hour = Math.floor((state.timeMinutes || 0) / 60);
    const courtLit = nightFactor > 0.35 || (hour >= 19 && hour <= 22) ? 2.8 : 0;
    for (const cl of this.courtLights) {
      cl.intensity = courtLit;
    }
    if (homeBuilder) {
      homeBuilder.setNightLightingFactor(nightFactor);
    }

    // Animate slanted 4 PM monsoon rain drops
    if (this.rainPoints) {
      this.rainPoints.visible = weather === 'tropical_rain';
      if (this.rainPoints.visible) {
        const posArr = this.rainPoints.geometry.attributes.position.array;
        for (let i = 0; i < posArr.length; i += 3) {
          posArr[i] -= deltaSec * 3.4;
          posArr[i + 1] -= deltaSec * 22.0;
          if (posArr[i + 1] < 0) {
            posArr[i + 1] = 24 + Math.random() * 4;
            posArr[i] = (Math.random() - 0.5) * 56;
          }
        }
        this.rainPoints.geometry.attributes.position.needsUpdate = true;
      }
    }

    // Animate roaming Oyen & Tomyam cats
    for (const cat of this.cats) {
      const angle = elapsedSec * cat.speed + cat.phase;
      const adopted = cat === this.cats[0] && state.household.oyen;
      const center = adopted ? homeBuilder.getHomeEntryWorldPosition() : cat.center;
      const nx = center.x + Math.cos(angle) * (adopted ? 0.75 : cat.radius);
      const nz = center.z + Math.sin(angle) * (adopted ? 0.55 : cat.radius);
      const dx = nx - cat.mesh.position.x;
      const dz = nz - cat.mesh.position.z;
      cat.mesh.position.set(nx, 0.02 + Math.abs(Math.sin(elapsedSec * 5 + cat.phase)) * 0.03, nz);
      if (Math.hypot(dx, dz) > 0.0001) {
        cat.mesh.rotation.y = Math.atan2(dx, dz);
      }
    }
  }
}
