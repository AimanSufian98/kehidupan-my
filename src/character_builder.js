/**
 * Modular low-poly 3D Malaysian character rig builder.
 * Reads skin tones, hairstyles, tudung/hijab styles, glasses, and outfits
 * directly from data/characters.json so new presets render automatically.
 */

import * as THREE from 'three';
import { softBox } from './finishes.js';

function makeMat(hex, roughness = 0.82, metalness = 0.05) {
  return new THREE.MeshStandardMaterial({
    color: new THREE.Color(hex),
    roughness,
    metalness
  });
}

function resolveById(list, id, fallbackIdx = 0) {
  if (!Array.isArray(list) || list.length === 0) return null;
  return list.find((item) => item.id === id) || list[fallbackIdx];
}

export function buildCharacterMesh(appearance, charactersRegistry, options = {}) {
  const skinDef = resolveById(charactersRegistry.skinTones, appearance?.skinTone, 2) || { hex: '#C89268' };
  const hairDef = resolveById(charactersRegistry.hairStyles, appearance?.hairStyle, 0) || {
    id: 'tapered_fade',
    category: 'hair',
    defaultColor: '#1D1B1A'
  };
  const glassesDef = resolveById(charactersRegistry.glasses, appearance?.glasses, 0) || { id: 'none' };
  const outfitDef = resolveById(charactersRegistry.outfits, appearance?.outfit, 0) || {
    topHex: '#7F9A83',
    accentHex: '#6B8570',
    bottomHex: '#33383F',
    shoeHex: '#F2EFEA',
    style: 'tee'
  };

  const hairHex = appearance?.hairColor || hairDef.defaultColor || '#1D1B1A';

  const root = new THREE.Group();
  root.userData.isCharacter = true;
  if (options.npcId) root.userData.npcId = options.npcId;
  if (options.label) root.userData.label = options.label;

  const skinMat = makeMat(skinDef.hex, 0.62, 0.02);
  const topMat = makeMat(outfitDef.topHex, 0.82, 0.04);
  const accentMat = makeMat(outfitDef.accentHex || outfitDef.topHex, 0.78, 0.06);
  const bottomMat = makeMat(outfitDef.bottomHex, 0.86, 0.03);
  const shoeMat = makeMat(outfitDef.shoeHex || '#F2EFEA', 0.7, 0.05);
  const hairMat = makeMat(hairHex, 0.78, 0.04);

  // Subtle grounded contact shadow disc
  const shadowDisc = new THREE.Mesh(
    new THREE.CircleGeometry(0.38, 16),
    new THREE.MeshBasicMaterial({ color: 0x0f1722, transparent: true, opacity: 0.28, depthWrite: false })
  );
  shadowDisc.rotation.x = -Math.PI / 2;
  shadowDisc.position.y = 0.02;
  root.add(shadowDisc);

  const bodyRig = new THREE.Group();
  root.add(bodyRig);

  // Legs (articulated pivots at hip y = 0.74)
  const makeLeg = (xOffset) => {
    const pivot = new THREE.Group();
    pivot.position.set(xOffset, 0.74, 0);

    const upper = new THREE.Mesh(softBox(0.17, 0.62, 0.19), bottomMat);
    upper.position.y = -0.32;
    upper.castShadow = true;
    pivot.add(upper);

    const shoe = new THREE.Mesh(softBox(0.18, 0.12, 0.28), shoeMat);
    shoe.position.set(0, -0.68, 0.04);
    shoe.castShadow = true;
    pivot.add(shoe);

    return pivot;
  };

  const leftLeg = makeLeg(-0.12);
  const rightLeg = makeLeg(0.12);
  bodyRig.add(leftLeg, rightLeg);

  // Torso & Malaysian outfit silhouette
  const torsoGroup = new THREE.Group();
  torsoGroup.position.set(0, 1.04, 0);
  bodyRig.add(torsoGroup);

  const torsoHeight = outfitDef.style === 'tunic' || outfitDef.style === 'festive' ? 0.62 : 0.54;
  const torso = new THREE.Mesh(softBox(0.46, torsoHeight, 0.25), topMat);
  torso.position.y = outfitDef.style === 'tunic' || outfitDef.style === 'festive' ? -0.02 : 0.02;
  torso.castShadow = true;
  torsoGroup.add(torso);

  // Outfit accents (overshirt lapel, festive sampin/trim, sport bib stripe)
  if (outfitDef.style === 'overshirt') {
    const innerTee = new THREE.Mesh(softBox(0.18, 0.52, 0.265), accentMat);
    innerTee.position.y = 0.02;
    torsoGroup.add(innerTee);
  } else if (outfitDef.style === 'festive') {
    const sampin = new THREE.Mesh(softBox(0.48, 0.24, 0.27), accentMat);
    sampin.position.y = -0.24;
    sampin.castShadow = true;
    torsoGroup.add(sampin);
  } else if (outfitDef.style === 'sport') {
    const stripe = new THREE.Mesh(softBox(0.47, 0.09, 0.265), accentMat);
    stripe.position.y = 0.05;
    torsoGroup.add(stripe);
  } else {
    const collar = new THREE.Mesh(softBox(0.22, 0.07, 0.26), accentMat);
    collar.position.y = 0.26;
    torsoGroup.add(collar);
  }

  // Arms (articulated pivots at shoulder y = 1.24)
  const makeArm = (xOffset) => {
    const pivot = new THREE.Group();
    pivot.position.set(xOffset, 1.24, 0);

    const sleeveLen = outfitDef.style === 'tunic' || outfitDef.style === 'festive' || outfitDef.style === 'overshirt' ? 0.44 : 0.22;
    const sleeve = new THREE.Mesh(softBox(0.14, sleeveLen, 0.15), topMat);
    sleeve.position.y = -sleeveLen / 2;
    sleeve.castShadow = true;
    pivot.add(sleeve);

    const forearmLen = 0.48 - sleeveLen;
    if (forearmLen > 0.02) {
      const forearm = new THREE.Mesh(softBox(0.12, forearmLen, 0.13), skinMat);
      forearm.position.y = -sleeveLen - forearmLen / 2;
      forearm.castShadow = true;
      pivot.add(forearm);
    }

    const hand = new THREE.Mesh(softBox(0.11, 0.11, 0.11), skinMat);
    hand.position.y = -0.52;
    pivot.add(hand);

    return pivot;
  };

  const leftArm = makeArm(-0.31);
  const rightArm = makeArm(0.31);
  bodyRig.add(leftArm, rightArm);

  // Head group
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 1.52, 0);
  bodyRig.add(headGroup);

  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.09, 0.12, 8), skinMat);
  neck.position.y = -0.18;
  headGroup.add(neck);

  const head = new THREE.Mesh(softBox(0.32, 0.356, 0.34, 0.13), skinMat);
  head.castShadow = true;
  headGroup.add(head);

  // Minimal expressive eyes + cozy blush
  const eyeMat = makeMat('#1C1C20', 0.3, 0.1);
  const leftEye = new THREE.Mesh(softBox(0.045, 0.055, 0.02), eyeMat);
  leftEye.position.set(-0.075, 0.02, 0.172);
  const rightEye = leftEye.clone();
  rightEye.position.x = 0.075;
  headGroup.add(leftEye, rightEye);
  const mouth = new THREE.Mesh(softBox(0.071,0.014,0.012), makeMat('#73372b'));
  mouth.position.set(0,-0.079,0.17);
  headGroup.add(mouth);
  for (const side of [-1,1]) {
    const ear = new THREE.Mesh(new THREE.SphereGeometry(0.032,8,6),skinMat);
    ear.position.set(0.157*side,-0.016,0);
    headGroup.add(ear);
  }

  // Glasses
  if (glassesDef && glassesDef.id !== 'none' && glassesDef.frameHex) {
    const frameMat = makeMat(glassesDef.frameHex, 0.35, 0.45);
    const lensMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(glassesDef.lensHex || '#DCEEF8'),
      transparent: true,
      opacity: glassesDef.id === 'tinted_shades' ? 0.78 : 0.32,
      roughness: 0.15
    });

    const makeLens = (xPos) => {
      const g = new THREE.Group();
      g.position.set(xPos, 0.02, 0.185);
      const rim = new THREE.Mesh(softBox(0.11, 0.085, 0.018), frameMat);
      const glass = new THREE.Mesh(softBox(0.085, 0.06, 0.022), lensMat);
      g.add(rim, glass);
      return g;
    };
    headGroup.add(makeLens(-0.08), makeLens(0.08));
    const bridge = new THREE.Mesh(softBox(0.06, 0.018, 0.018), frameMat);
    bridge.position.set(0, 0.03, 0.185);
    headGroup.add(bridge);
  }

  // Hair / Tudung / Kopiah geometry
  buildHeadwearGeometry(headGroup, hairDef, hairMat);

  // Optional player golden indicator halo
  if (options.isPlayer) {
    const marker = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.11, 0),
      new THREE.MeshStandardMaterial({
        color: 0x35d07f,
        emissive: 0x168a4d,
        emissiveIntensity: 0.55,
        roughness: 0.25
      })
    );
    marker.position.y = 2.18;
    root.add(marker);
    root.userData.plumbob = marker;
  }

  root.userData.rig = {
    bodyRig,
    leftLeg,
    rightLeg,
    leftArm,
    rightArm,
    headGroup
  };

  return root;
}

function buildHeadwearGeometry(headGroup, hairDef, hairMat) {
  const id = hairDef?.id || 'tapered_fade';

  if (id === 'tudung_bawal' || id === 'tudung_shawl' || id === 'sport_hijab') {
    // Full modest tudung hood + shoulder drape
    const hood = new THREE.Mesh(softBox(0.39, 0.38, 0.37), hairMat);
    hood.position.set(0, 0.02, -0.025);
    hood.castShadow = true;
    headGroup.add(hood);

    const chinWrap = new THREE.Mesh(softBox(0.37, 0.12, 0.32), hairMat);
    chinWrap.position.set(0, -0.17, 0.01);
    headGroup.add(chinWrap);

    if (id === 'tudung_bawal') {
      // Classic triangular front drape
      const drape = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.38, 4), hairMat);
      drape.rotation.y = Math.PI / 4;
      drape.rotation.x = Math.PI;
      drape.position.set(0, -0.34, 0.07);
      drape.castShadow = true;
      headGroup.add(drape);
    } else if (id === 'tudung_shawl') {
      // Asymmetric shawl wrap over one shoulder
      const chestWrap = new THREE.Mesh(softBox(0.42, 0.24, 0.28), hairMat);
      chestWrap.position.set(0, -0.28, 0.04);
      const trail = new THREE.Mesh(softBox(0.14, 0.36, 0.16), hairMat);
      trail.position.set(0.16, -0.36, 0.09);
      trail.rotation.z = -0.12;
      headGroup.add(chestWrap, trail);
    }
    return;
  }

  if (id === 'songkok_kopiah') {
    const hairBack = new THREE.Mesh(softBox(0.35, 0.2, 0.22), makeMat('#2B2624', 0.85));
    hairBack.position.set(0, 0.02, -0.08);
    headGroup.add(hairBack);

    const kopiah = new THREE.Mesh(new THREE.CylinderGeometry(0.175, 0.185, 0.17, 12), hairMat);
    kopiah.position.set(0, 0.22, 0);
    kopiah.castShadow = true;
    headGroup.add(kopiah);
    return;
  }

  // Standard hairstyles
  const cap = new THREE.Mesh(softBox(0.365, 0.12, 0.365), hairMat);
  cap.position.set(0, 0.16, 0);
  cap.castShadow = true;
  headGroup.add(cap);

  const back = new THREE.Mesh(softBox(0.36, 0.26, 0.14), hairMat);
  back.position.set(0, 0.02, -0.13);
  back.castShadow = true;
  headGroup.add(back);

  if (id === 'tapered_fade') {
    const quiff = new THREE.Mesh(softBox(0.28, 0.09, 0.32), hairMat);
    quiff.position.set(0, 0.23, 0.03);
    headGroup.add(quiff);
  } else if (id === 'side_part_crop') {
    const fringe = new THREE.Mesh(softBox(0.32, 0.09, 0.14), hairMat);
    fringe.position.set(0.03, 0.18, 0.13);
    fringe.rotation.z = -0.12;
    headGroup.add(fringe);
  } else if (id === 'layered_bob') {
    const leftSide = new THREE.Mesh(softBox(0.09, 0.34, 0.26), hairMat);
    leftSide.position.set(-0.185, -0.02, -0.02);
    const rightSide = leftSide.clone();
    rightSide.position.x = 0.185;
    const lowerBack = new THREE.Mesh(softBox(0.38, 0.22, 0.16), hairMat);
    lowerBack.position.set(0, -0.14, -0.12);
    headGroup.add(leftSide, rightSide, lowerBack);
  } else if (id === 'high_ponytail') {
    const pony = new THREE.Mesh(softBox(0.13, 0.32, 0.13), hairMat);
    pony.position.set(0, 0.05, -0.25);
    pony.rotation.x = 0.38;
    pony.castShadow = true;
    headGroup.add(pony);
  } else if (id === 'curly_volume') {
    const puffGeo = new THREE.DodecahedronGeometry(0.14, 0);
    const offsets = [
      [-0.14, 0.18, 0.05],
      [0.14, 0.18, 0.05],
      [0, 0.23, 0.02],
      [-0.17, 0.05, -0.06],
      [0.17, 0.05, -0.06],
      [0, 0.12, -0.16]
    ];
    for (const [x, y, z] of offsets) {
      const puff = new THREE.Mesh(puffGeo, hairMat);
      puff.position.set(x, y, z);
      puff.castShadow = true;
      headGroup.add(puff);
    }
  }
}

export function animateCharacterMesh(charMesh, timeSec, isWalking = false, pose = '') {
  const rig = charMesh?.userData?.rig;
  if (!rig) return;

  rig.bodyRig.rotation.x = 0;
  rig.bodyRig.position.z = 0;
  rig.headGroup.rotation.x = 0;
  if (isWalking) {
    const swing = Math.sin(timeSec * 9.5) * 0.55;
    rig.leftLeg.rotation.x = swing;
    rig.rightLeg.rotation.x = -swing;
    rig.leftArm.rotation.x = -swing * 0.75;
    rig.rightArm.rotation.x = swing * 0.75;
    rig.bodyRig.position.y = Math.abs(Math.sin(timeSec * 9.5)) * 0.05;
  } else {
    rig.leftLeg.rotation.x *= 0.85;
    rig.rightLeg.rotation.x *= 0.85;
    rig.leftArm.rotation.x *= 0.85;
    rig.rightArm.rotation.x *= 0.85;
    rig.bodyRig.position.y = Math.sin(timeSec * 2.4) * 0.015;
    rig.headGroup.rotation.y = Math.sin(timeSec * 1.1) * 0.08;
  }

  if (!isWalking && pose) {
    const beat = Math.sin(timeSec * 5);
    rig.leftLeg.rotation.x = rig.rightLeg.rotation.x = 0;
    rig.leftArm.rotation.x = rig.rightArm.rotation.x = 0;
    if (pose === 'sleep') {
      rig.bodyRig.rotation.x = -Math.PI / 2;
      rig.bodyRig.position.z = 0.86;
      rig.bodyRig.position.y = 0.19 + 0.012 * Math.sin(timeSec * 3);
    } else if (pose === 'sit') {
      rig.bodyRig.position.y = -0.3;
      rig.leftLeg.rotation.x = rig.rightLeg.rotation.x = -1.22;
      rig.leftArm.rotation.x = rig.rightArm.rotation.x = -0.6;
    } else if (pose === 'eat') {
      rig.rightArm.rotation.x = -1.8 + beat * 0.64;
      rig.leftArm.rotation.x = -1.24;
      rig.headGroup.rotation.x = 0.15 + beat * 0.12;
    } else if (pose === 'work') {
      rig.leftArm.rotation.x = -1 + beat * 0.24;
      rig.rightArm.rotation.x = -1 - beat * 0.24;
      rig.headGroup.rotation.x = 0.25;
    }
  }

  if (charMesh.userData.plumbob) {
    charMesh.userData.plumbob.rotation.y = timeSec * 1.8;
    charMesh.userData.plumbob.position.y = 2.18 + Math.sin(timeSec * 3.2) * 0.07;
  }
}
