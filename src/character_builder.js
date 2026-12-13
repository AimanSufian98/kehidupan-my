/**
 * GTA III / Sims 2-inspired articulated 3D Malaysian character builder.
 * Features sculpted 3D heads (tapered jaw, cheekbones, 3D nose bridge, ears),
 * animated painted UV Malaysian faces (blinking eyelids, mood-reactive brows,
 * talking/eating mouth animation), articulated elbows/knees, and authentic
 * Malaysian hairstyles, tudung drapes, glasses, and outfits from data/characters.json.
 */

import * as THREE from 'three';
import { softBox } from './finishes.js';
import { createAnimatedFaceTexture } from './face_textures.js';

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

/**
 * Sculpts a classic PS2 / GTA III / Sims 2 low-poly anatomical head from a SphereGeometry:
 * - Natural oval cranium, tapered jawline & chin, subtle cheekbone fullness
 * - Flattened front facial plane so UV features sit cleanly without distortion
 * - Seam rotated to back (-Z) so U=0.5 faces +Z directly
 */
function createSculptedHeadGeometry() {
  const geo = new THREE.SphereGeometry(0.178, 16, 14);
  geo.rotateY(-Math.PI / 2); // Places UV u=0.5 squarely on +Z (face front)
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i);
    let y = pos.getY(i);
    let z = pos.getZ(i);

    // Elongate head slightly vertically (human cranium proportion)
    y *= 1.14;
    // Narrow temples slightly, fuller cheekbones, taper jaw/chin cleanly
    if (y < -0.02) {
      const jawT = Math.min(1, (-y - 0.02) / 0.18);
      x *= 1 - jawT * 0.28;
      if (z > 0) z *= 1 - jawT * 0.08;
    } else {
      x *= 0.94;
    }
    // Slight forward projection at chin and gentle flattening across eye/mouth front plane
    if (z > 0.12 && y > -0.09 && y < 0.09) {
      z = 0.12 + (z - 0.12) * 0.72;
    }
    if (y < -0.12 && z > 0.03) {
      z += 0.015;
    }

    pos.setXYZ(i, x, y, z);
  }
  geo.computeVertexNormals();
  return geo;
}

export function buildCharacterMesh(appearance, charactersRegistry, options = {}) {
  const skinDef = resolveById(charactersRegistry.skinTones, appearance?.skinTone, 2) || { hex: '#C89268' };
  const hairDef = resolveById(charactersRegistry.hairStyles, appearance?.hairStyle, 0) || {
    id: 'tapered_fade',
    category: 'hair',
    defaultColor: '#1D1B1A'
  };
  const glassesDef = resolveById(charactersRegistry.glasses, appearance?.glasses, 0) || { id: 'none' };
  const faceDef = resolveById(charactersRegistry.facePresets, appearance?.faceStyle, 0) || {
    id: 'kl_warm_oval',
    eyeShape: 'almond',
    browWeight: 1.0,
    lipTone: '#A85E54',
    blush: 0.14,
    ageLines: false
  };
  const outfitDef = resolveById(charactersRegistry.outfits, appearance?.outfit, 0) || {
    topHex: '#7F9A83',
    accentHex: '#6B8570',
    bottomHex: '#33383F',
    shoeHex: '#F2EFEA',
    style: 'tee'
  };

  const hairHex = appearance?.hairColor || hairDef.defaultColor || '#1D1B1A';
  const facialHair = appearance?.facialHair || 'none';

  const root = new THREE.Group();
  root.userData.isCharacter = true;
  if (options.npcId) root.userData.npcId = options.npcId;
  if (options.label) root.userData.label = options.label;

  const skinMat = makeMat(skinDef.hex, 0.58, 0.03);
  const topMat = makeMat(outfitDef.topHex, 0.8, 0.05);
  const accentMat = makeMat(outfitDef.accentHex || outfitDef.topHex, 0.76, 0.06);
  const bottomMat = makeMat(outfitDef.bottomHex, 0.85, 0.03);
  const shoeMat = makeMat(outfitDef.shoeHex || '#F2EFEA', 0.65, 0.06);
  const hairMat = makeMat(hairHex, 0.72, 0.06);

  // Grounded contact shadow disc
  const shadowDisc = new THREE.Mesh(
    new THREE.CircleGeometry(0.4, 18),
    new THREE.MeshBasicMaterial({ color: 0x0f1722, transparent: true, opacity: 0.3, depthWrite: false })
  );
  shadowDisc.rotation.x = -Math.PI / 2;
  shadowDisc.position.y = 0.02;
  root.add(shadowDisc);

  const bodyRig = new THREE.Group();
  root.add(bodyRig);

  // Articulated Legs with thigh + knee + calf + sculpted sneaker (hip y = 0.78)
  const makeLeg = (xOffset) => {
    const hip = new THREE.Group();
    hip.position.set(xOffset, 0.78, 0);

    const thigh = new THREE.Mesh(new THREE.CylinderGeometry(0.088, 0.072, 0.36, 10), bottomMat);
    thigh.position.y = -0.18;
    thigh.castShadow = true;
    hip.add(thigh);

    const knee = new THREE.Group();
    knee.position.set(0, -0.36, 0);
    hip.add(knee);

    const calf = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.058, 0.33, 10), bottomMat);
    calf.position.y = -0.165;
    calf.castShadow = true;
    knee.add(calf);

    const shoe = new THREE.Mesh(softBox(0.145, 0.105, 0.25, 0.035), shoeMat);
    shoe.position.set(0, -0.36, 0.045);
    shoe.castShadow = true;
    knee.add(shoe);

    const sole = new THREE.Mesh(softBox(0.15, 0.03, 0.26, 0.01), makeMat('#ECE9E2', 0.75));
    sole.position.set(0, -0.405, 0.045);
    knee.add(sole);

    return { hip, knee };
  };

  const leftLegRig = makeLeg(-0.115);
  const rightLegRig = makeLeg(0.115);
  bodyRig.add(leftLegRig.hip, rightLegRig.hip);

  // Sculpted Torso & Pelvis (natural shoulders & waist taper)
  const torsoGroup = new THREE.Group();
  torsoGroup.position.set(0, 1.07, 0);
  bodyRig.add(torsoGroup);

  const pelvis = new THREE.Mesh(new THREE.CylinderGeometry(0.175, 0.19, 0.18, 12), bottomMat);
  pelvis.scale.set(1.18, 1, 0.68);
  pelvis.position.y = -0.26;
  pelvis.castShadow = true;
  torsoGroup.add(pelvis);

  const isLongTop = outfitDef.style === 'tunic' || outfitDef.style === 'festive';
  const torsoHeight = isLongTop ? 0.6 : 0.52;
  const torso = new THREE.Mesh(
    new THREE.CylinderGeometry(0.22, isLongTop ? 0.225 : 0.18, torsoHeight, 12),
    topMat
  );
  torso.scale.set(1.06, 1, 0.62);
  torso.position.y = isLongTop ? -0.02 : 0.02;
  torso.castShadow = true;
  torsoGroup.add(torso);

  // Rounded shoulder caps for authentic GTA III silhouette
  for (const side of [-1, 1]) {
    const shoulder = new THREE.Mesh(new THREE.SphereGeometry(0.095, 10, 8), topMat);
    shoulder.position.set(side * 0.23, 0.21, 0);
    shoulder.castShadow = true;
    torsoGroup.add(shoulder);
  }

  // Malaysian outfit styling accents
  if (outfitDef.style === 'overshirt') {
    const innerTee = new THREE.Mesh(softBox(0.16, 0.48, 0.265, 0.03), accentMat);
    innerTee.position.y = 0.02;
    torsoGroup.add(innerTee);
  } else if (outfitDef.style === 'festive') {
    const sampin = new THREE.Mesh(new THREE.CylinderGeometry(0.228, 0.238, 0.25, 12), accentMat);
    sampin.scale.set(1.07, 1, 0.64);
    sampin.position.y = -0.24;
    sampin.castShadow = true;
    torsoGroup.add(sampin);
  } else if (outfitDef.style === 'sport') {
    const stripe = new THREE.Mesh(softBox(0.42, 0.085, 0.275, 0.02), accentMat);
    stripe.position.y = 0.06;
    torsoGroup.add(stripe);
  } else {
    const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.13, 0.065, 10), accentMat);
    collar.position.y = 0.275;
    torsoGroup.add(collar);
  }

  // Articulated Arms with upper arm + elbow + forearm + hand (shoulder y = 1.28)
  const makeArm = (xOffset) => {
    const shoulder = new THREE.Group();
    shoulder.position.set(xOffset, 1.28, 0);

    const longSleeve =
      outfitDef.style === 'tunic' || outfitDef.style === 'festive' || outfitDef.style === 'overshirt';
    const upperMat = topMat;
    const lowerMat = longSleeve ? topMat : skinMat;

    const upperArm = new THREE.Mesh(new THREE.CylinderGeometry(0.062, 0.052, 0.25, 10), upperMat);
    upperArm.position.y = -0.125;
    upperArm.castShadow = true;
    shoulder.add(upperArm);

    const elbow = new THREE.Group();
    elbow.position.set(0, -0.25, 0);
    shoulder.add(elbow);

    const forearm = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.042, 0.23, 10), lowerMat);
    forearm.position.y = -0.115;
    forearm.castShadow = true;
    elbow.add(forearm);

    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.052, 8, 8), skinMat);
    hand.scale.set(0.85, 1.15, 0.65);
    hand.position.y = -0.26;
    elbow.add(hand);

    return { shoulder, elbow };
  };

  const leftArmRig = makeArm(-0.285);
  const rightArmRig = makeArm(0.285);
  bodyRig.add(leftArmRig.shoulder, rightArmRig.shoulder);

  // Sculpted GTA III / Sims 2 Head + Animated Painted UV Face
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 1.54, 0);
  bodyRig.add(headGroup);

  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.082, 0.14, 10), skinMat);
  neck.position.y = -0.175;
  headGroup.add(neck);

  const faceCtrl = createAnimatedFaceTexture({
    skinHex: skinDef.hex,
    hairHex,
    facePreset: faceDef,
    facialHair
  });

  const headMat = new THREE.MeshStandardMaterial({
    color: faceCtrl.texture ? 0xffffff : new THREE.Color(skinDef.hex),
    map: faceCtrl.texture || null,
    roughness: 0.56,
    metalness: 0.02
  });

  const head = new THREE.Mesh(createSculptedHeadGeometry(), headMat);
  head.castShadow = true;
  headGroup.add(head);

  // Subtle 3D sculpted nose bridge & tip (catches golden-hour light like PS2/GTA III!)
  const nose = new THREE.Mesh(new THREE.ConeGeometry(0.024, 0.062, 6), skinMat);
  nose.rotation.x = Math.PI * 0.42;
  nose.position.set(0, -0.014, 0.165);
  headGroup.add(nose);

  // Sculpted ears
  for (const side of [-1, 1]) {
    const ear = new THREE.Mesh(new THREE.SphereGeometry(0.033, 8, 6), skinMat);
    ear.scale.set(0.55, 1.18, 0.72);
    ear.position.set(0.164 * side, -0.008, -0.005);
    headGroup.add(ear);
  }

  // Glasses fitted cleanly onto the sculpted nose bridge
  if (glassesDef && glassesDef.id !== 'none' && glassesDef.frameHex) {
    const frameMat = makeMat(glassesDef.frameHex, 0.3, 0.55);
    const lensMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(glassesDef.lensHex || '#DCEEF8'),
      transparent: true,
      opacity: glassesDef.id === 'tinted_shades' ? 0.78 : 0.28,
      roughness: 0.12
    });

    const isRound = glassesDef.id === 'wire_round';
    const makeLens = (xPos) => {
      const g = new THREE.Group();
      g.position.set(xPos, 0.018, 0.168);
      if (isRound) {
        const rim = new THREE.Mesh(new THREE.TorusGeometry(0.046, 0.006, 6, 16), frameMat);
        const glass = new THREE.Mesh(new THREE.CircleGeometry(0.044, 14), lensMat);
        g.add(rim, glass);
      } else {
        const rim = new THREE.Mesh(softBox(0.102, 0.072, 0.014, 0.006), frameMat);
        const glass = new THREE.Mesh(softBox(0.082, 0.054, 0.017, 0.004), lensMat);
        g.add(rim, glass);
      }
      return g;
    };
    headGroup.add(makeLens(-0.062), makeLens(0.062));
    const bridge = new THREE.Mesh(new THREE.CylinderGeometry(0.005, 0.005, 0.036, 6), frameMat);
    bridge.rotation.z = Math.PI / 2;
    bridge.position.set(0, 0.022, 0.168);
    headGroup.add(bridge);
  }

  // Hair / Tudung / Kopiah geometry fitted to the sculpted cranium
  buildHeadwearGeometry(headGroup, hairDef, hairMat);

  // Optional player golden-emerald Sims plumbob marker
  if (options.isPlayer) {
    const marker = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.11, 0),
      new THREE.MeshStandardMaterial({
        color: 0x35d07f,
        emissive: 0x168a4d,
        emissiveIntensity: 0.6,
        roughness: 0.25
      })
    );
    marker.position.y = 2.2;
    root.add(marker);
    root.userData.plumbob = marker;
  }

  root.userData.faceCtrl = faceCtrl;
  root.userData.blinkSeed = Math.random() * 6;
  root.userData.rig = {
    bodyRig,
    leftLeg: leftLegRig.hip,
    rightLeg: rightLegRig.hip,
    leftKnee: leftLegRig.knee,
    rightKnee: rightLegRig.knee,
    leftArm: leftArmRig.shoulder,
    rightArm: rightArmRig.shoulder,
    leftElbow: leftArmRig.elbow,
    rightElbow: rightArmRig.elbow,
    headGroup
  };

  return root;
}

function buildHeadwearGeometry(headGroup, hairDef, hairMat) {
  const id = hairDef?.id || 'tapered_fade';

  if (id === 'tudung_bawal' || id === 'tudung_shawl' || id === 'sport_hijab') {
    // Sculpted modest tudung dome framing the painted face cleanly without hiding eyes/mouth
    const hood = new THREE.Mesh(new THREE.SphereGeometry(0.194, 16, 14), hairMat);
    hood.scale.set(1.02, 1.15, 1.04);
    hood.position.set(0, 0.015, -0.024);
    hood.castShadow = true;
    headGroup.add(hood);

    const chinWrap = new THREE.Mesh(new THREE.CylinderGeometry(0.145, 0.175, 0.14, 12), hairMat);
    chinWrap.position.set(0, -0.175, -0.005);
    headGroup.add(chinWrap);

    if (id === 'tudung_bawal') {
      // Classic triangular front drape over chest & shoulders
      const drape = new THREE.Mesh(new THREE.ConeGeometry(0.25, 0.4, 6), hairMat);
      drape.rotation.y = Math.PI / 6;
      drape.rotation.x = Math.PI;
      drape.scale.set(1.05, 1, 0.72);
      drape.position.set(0, -0.35, 0.055);
      drape.castShadow = true;
      headGroup.add(drape);
    } else if (id === 'tudung_shawl') {
      const chestWrap = new THREE.Mesh(softBox(0.44, 0.22, 0.26, 0.07), hairMat);
      chestWrap.position.set(0, -0.28, 0.03);
      const trail = new THREE.Mesh(softBox(0.14, 0.36, 0.14, 0.05), hairMat);
      trail.position.set(0.15, -0.36, 0.08);
      trail.rotation.z = -0.12;
      headGroup.add(chestWrap, trail);
    }
    return;
  }

  if (id === 'songkok_kopiah') {
    const hairBack = new THREE.Mesh(new THREE.SphereGeometry(0.174, 14, 10), makeMat('#3C3836', 0.85));
    hairBack.scale.set(0.98, 1.02, 0.96);
    hairBack.position.set(0, 0.02, -0.025);
    headGroup.add(hairBack);

    const kopiah = new THREE.Mesh(new THREE.CylinderGeometry(0.165, 0.176, 0.155, 16), hairMat);
    kopiah.position.set(0, 0.2, -0.005);
    kopiah.castShadow = true;
    headGroup.add(kopiah);
    return;
  }

  // Sculpted hair base dome sitting naturally above the forehead
  const cap = new THREE.Mesh(
    new THREE.SphereGeometry(0.186, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.56),
    hairMat
  );
  cap.scale.set(0.99, 1.12, 1.03);
  cap.position.set(0, 0.025, -0.015);
  cap.castShadow = true;
  headGroup.add(cap);

  const back = new THREE.Mesh(new THREE.SphereGeometry(0.176, 14, 12), hairMat);
  back.scale.set(0.96, 1.05, 0.82);
  back.position.set(0, 0.0, -0.055);
  back.castShadow = true;
  headGroup.add(back);

  if (id === 'tapered_fade') {
    const quiff = new THREE.Mesh(softBox(0.24, 0.085, 0.26, 0.035), hairMat);
    quiff.position.set(0, 0.215, 0.02);
    quiff.rotation.x = -0.08;
    headGroup.add(quiff);
  } else if (id === 'side_part_crop') {
    const fringe = new THREE.Mesh(softBox(0.28, 0.08, 0.13, 0.035), hairMat);
    fringe.position.set(0.03, 0.155, 0.105);
    fringe.rotation.z = -0.14;
    headGroup.add(fringe);
  } else if (id === 'layered_bob') {
    for (const side of [-1, 1]) {
      const lock = new THREE.Mesh(softBox(0.085, 0.34, 0.22, 0.035), hairMat);
      lock.position.set(side * 0.172, -0.025, -0.02);
      lock.rotation.z = side * 0.06;
      lock.castShadow = true;
      headGroup.add(lock);
    }
    const lowerBack = new THREE.Mesh(softBox(0.35, 0.24, 0.15, 0.05), hairMat);
    lowerBack.position.set(0, -0.13, -0.1);
    headGroup.add(lowerBack);
  } else if (id === 'high_ponytail') {
    const bun = new THREE.Mesh(new THREE.SphereGeometry(0.065, 10, 8), hairMat);
    bun.position.set(0, 0.14, -0.18);
    const pony = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.038, 0.34, 10), hairMat);
    pony.position.set(0, -0.01, -0.24);
    pony.rotation.x = 0.36;
    pony.castShadow = true;
    headGroup.add(bun, pony);
  } else if (id === 'curly_volume') {
    const puffGeo = new THREE.DodecahedronGeometry(0.115, 1);
    const offsets = [
      [-0.125, 0.165, 0.03],
      [0.125, 0.165, 0.03],
      [0, 0.21, 0.01],
      [-0.16, 0.04, -0.05],
      [0.16, 0.04, -0.05],
      [0, 0.1, -0.15]
    ];
    for (const [x, y, z] of offsets) {
      const puff = new THREE.Mesh(puffGeo, hairMat);
      puff.position.set(x, y, z);
      puff.castShadow = true;
      headGroup.add(puff);
    }
  }
}

export function animateCharacterMesh(charMesh, timeSec, isWalking = false, pose = '', mood = 'neutral') {
  const rig = charMesh?.userData?.rig;
  if (!rig) return;

  rig.bodyRig.rotation.x = 0;
  rig.bodyRig.position.z = 0;
  rig.headGroup.rotation.x = 0;
  if (rig.leftKnee) rig.leftKnee.rotation.x = 0;
  if (rig.rightKnee) rig.rightKnee.rotation.x = 0;
  if (rig.leftElbow) rig.leftElbow.rotation.x = 0;
  if (rig.rightElbow) rig.rightElbow.rotation.x = 0;

  if (isWalking) {
    const phase = timeSec * 9.2;
    const swing = Math.sin(phase) * 0.56;
    rig.leftLeg.rotation.x = swing;
    rig.rightLeg.rotation.x = -swing;
    // Natural GTA-style knee bend on back-swing
    if (rig.leftKnee) rig.leftKnee.rotation.x = Math.max(0, -Math.sin(phase - 0.6)) * 0.65;
    if (rig.rightKnee) rig.rightKnee.rotation.x = Math.max(0, Math.sin(phase - 0.6)) * 0.65;
    rig.leftArm.rotation.x = -swing * 0.72;
    rig.rightArm.rotation.x = swing * 0.72;
    if (rig.leftElbow) rig.leftElbow.rotation.x = -0.28 - Math.max(0, -swing) * 0.35;
    if (rig.rightElbow) rig.rightElbow.rotation.x = -0.28 - Math.max(0, swing) * 0.35;
    rig.bodyRig.position.y = Math.abs(Math.sin(phase)) * 0.045;
    rig.headGroup.rotation.y = Math.sin(phase * 0.5) * 0.05;
  } else {
    rig.leftLeg.rotation.x *= 0.85;
    rig.rightLeg.rotation.x *= 0.85;
    rig.leftArm.rotation.x *= 0.85;
    rig.rightArm.rotation.x *= 0.85;
    if (rig.leftElbow) rig.leftElbow.rotation.x = -0.14;
    if (rig.rightElbow) rig.rightElbow.rotation.x = -0.14;
    rig.bodyRig.position.y = Math.sin(timeSec * 2.2) * 0.014;
    rig.headGroup.rotation.y = Math.sin(timeSec * 0.95 + (charMesh.userData.blinkSeed || 0)) * 0.14;
  }

  let talkingLevel = 0;
  if (!isWalking && pose) {
    const beat = Math.sin(timeSec * 5.2);
    rig.leftLeg.rotation.x = rig.rightLeg.rotation.x = 0;
    rig.leftArm.rotation.x = rig.rightArm.rotation.x = 0;
    if (pose === 'sleep') {
      rig.bodyRig.rotation.x = -Math.PI / 2;
      rig.bodyRig.position.z = 0.86;
      rig.bodyRig.position.y = 0.19 + 0.012 * Math.sin(timeSec * 3);
    } else if (pose === 'sit') {
      rig.bodyRig.position.y = -0.3;
      rig.leftLeg.rotation.x = rig.rightLeg.rotation.x = -1.25;
      if (rig.leftKnee) rig.leftKnee.rotation.x = 1.2;
      if (rig.rightKnee) rig.rightKnee.rotation.x = 1.2;
      rig.leftArm.rotation.x = rig.rightArm.rotation.x = -0.55;
      if (rig.leftElbow) rig.leftElbow.rotation.x = -0.4;
      if (rig.rightElbow) rig.rightElbow.rotation.x = -0.4;
    } else if (pose === 'eat') {
      rig.rightArm.rotation.x = -1.45 + beat * 0.48;
      if (rig.rightElbow) rig.rightElbow.rotation.x = -0.9;
      rig.leftArm.rotation.x = -1.1;
      rig.headGroup.rotation.x = 0.12 + beat * 0.1;
      talkingLevel = Math.max(0, Math.sin(timeSec * 7.5));
    } else if (pose === 'work') {
      rig.leftArm.rotation.x = -0.85 + beat * 0.22;
      rig.rightArm.rotation.x = -0.85 - beat * 0.22;
      if (rig.leftElbow) rig.leftElbow.rotation.x = -0.65;
      if (rig.rightElbow) rig.rightElbow.rotation.x = -0.65;
      rig.headGroup.rotation.x = 0.2;
    } else if (pose === 'talk') {
      rig.rightArm.rotation.x = -0.65 + beat * 0.28;
      if (rig.rightElbow) rig.rightElbow.rotation.x = -0.8;
      rig.headGroup.rotation.x = Math.sin(timeSec * 4.5) * 0.07;
      talkingLevel = Math.max(0, Math.sin(timeSec * 10.5));
    }
  }

  // Real-time GTA III / Sims 2 facial animation: blinking, sleep eyes, talking & mood!
  const faceCtrl = charMesh.userData.faceCtrl;
  if (faceCtrl) {
    const seed = charMesh.userData.blinkSeed || 0;
    const blinkCycle = (timeSec + seed) % 4.3;
    const isBlinking = pose === 'sleep' || (blinkCycle > 4.14 && blinkCycle < 4.28);
    // Occasional friendly street chatter lip movement on NPCs when idle near others
    if (!talkingLevel && !isWalking && charMesh.userData.npcId && (timeSec + seed) % 8.5 > 7.2) {
      talkingLevel = Math.max(0, Math.sin(timeSec * 11));
    }
    faceCtrl.update(isBlinking ? 1 : 0, talkingLevel, mood);
  }

  if (charMesh.userData.plumbob) {
    charMesh.userData.plumbob.rotation.y = timeSec * 1.8;
    charMesh.userData.plumbob.position.y = 2.2 + Math.sin(timeSec * 3.2) * 0.07;
  }
}
