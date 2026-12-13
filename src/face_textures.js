/**
 * Procedural 512x512 GTA III / Sims 2-inspired stylized-photoreal Malaysian face
 * canvas texture generator with real-time blinking, mood brows, and talking mouths.
 * Zero external image scraping — 100% synthesized in-browser with full privacy.
 */

import * as THREE from 'three';

function hexToRgb(hex) {
  const clean = (hex || '#C89268').replace('#', '');
  const num = parseInt(clean.length === 3 ? clean.replace(/(.)/g, '$1$1') : clean, 16);
  return { r: (num >> 16) & 255, g: (num >> 8) & 255, b: num & 255 };
}

function shade(hex, delta) {
  const { r, g, b } = hexToRgb(hex);
  const clamp = (v) => Math.max(0, Math.min(255, Math.round(v)));
  return `rgb(${clamp(r + delta)}, ${clamp(g + delta)}, ${clamp(b + delta)})`;
}

function rgba(hex, alpha, delta = 0) {
  const { r, g, b } = hexToRgb(hex);
  const clamp = (v) => Math.max(0, Math.min(255, Math.round(v)));
  return `rgba(${clamp(r + delta)}, ${clamp(g + delta)}, ${clamp(b + delta)}, ${alpha})`;
}

/**
 * Creates an animatable 256x256 (crisp PS2/GTA III texel feel, super fast to redraw)
 * UV face texture controller for a sculpted 3D head.
 * Head UV convention (from Three.js SphereGeometry rotated so seam is at back):
 *   u = 0.50 is dead-center of the face front (+Z).
 *   v = 0.50 is eye-bridge equator (canvas y = 128).
 */
export function createAnimatedFaceTexture(options = {}) {
  const skinHex = options.skinHex || '#C89268';
  const hairHex = options.hairHex || '#1D1B1A';
  const facePreset = options.facePreset || {
    id: 'kl_warm_oval',
    eyeShape: 'almond',
    browWeight: 1.0,
    lipTone: '#A85E54',
    blush: 0.14,
    ageLines: false
  };
  const facialHair = options.facialHair || 'none';

  // Node unit-test safety: return lightweight stub if document is absent
  if (typeof document === 'undefined') {
    return {
      texture: null,
      update: () => {},
      dispose: () => {}
    };
  }

  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;

  let lastKey = '';

  function drawFace(blink = 0, talkOpen = 0, mood = 'neutral') {
    const key = `${blink > 0.5 ? 1 : 0}|${Math.round(talkOpen * 3)}|${mood}`;
    if (key === lastKey) return;
    lastKey = key;

    const cx = size * 0.5;
    const cy = size * 0.5;

    // 1. Base skin tone + natural PS2/GTA III baked ambient occlusion & cheek warmth
    ctx.fillStyle = skinHex;
    ctx.fillRect(0, 0, size, size);

    // Warm sunlit forehead + nose bridge highlight
    const faceGlow = ctx.createRadialGradient(cx, cy - 12, 6, cx, cy, 82);
    faceGlow.addColorStop(0, rgba(skinHex, 0.45, 24));
    faceGlow.addColorStop(0.55, rgba(skinHex, 0.0, 0));
    faceGlow.addColorStop(1, rgba(skinHex, 0.42, -34));
    ctx.fillStyle = faceGlow;
    ctx.fillRect(0, 0, size, size);

    // Subtle jaw / under-chin & temple contour shading
    const chinShade = ctx.createLinearGradient(0, cy + 36, 0, size);
    chinShade.addColorStop(0, 'rgba(35, 18, 12, 0)');
    chinShade.addColorStop(1, 'rgba(35, 18, 12, 0.34)');
    ctx.fillStyle = chinShade;
    ctx.fillRect(0, cy + 36, size, size - (cy + 36));

    // Warm cheek blush
    if (facePreset.blush > 0.04) {
      for (const side of [-1, 1]) {
        const bx = cx + side * 26;
        const by = cy + 12;
        const blushGrad = ctx.createRadialGradient(bx, by, 2, bx, by, 18);
        blushGrad.addColorStop(0, `rgba(210, 96, 86, ${facePreset.blush})`);
        blushGrad.addColorStop(1, 'rgba(210, 96, 86, 0)');
        ctx.fillStyle = blushGrad;
        ctx.beginPath();
        ctx.arc(bx, by, 18, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // 2. Sculpted Nose Bridge & Nostril Shading (pairs with 3D nose mesh!)
    const noseGrad = ctx.createLinearGradient(cx - 8, cy - 4, cx + 8, cy + 16);
    noseGrad.addColorStop(0, rgba(skinHex, 0.25, -36));
    noseGrad.addColorStop(0.5, rgba(skinHex, 0.32, 22));
    noseGrad.addColorStop(1, rgba(skinHex, 0.25, -36));
    ctx.fillStyle = noseGrad;
    ctx.beginPath();
    ctx.roundRect(cx - 5, cy - 8, 10, 22, 4);
    ctx.fill();

    // Subtle under-nose shadow & nostrils
    ctx.fillStyle = rgba(skinHex, 0.48, -55);
    ctx.beginPath();
    ctx.ellipse(cx, cy + 16, 7.5, 3.2, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(42, 22, 16, 0.55)';
    ctx.beginPath();
    ctx.ellipse(cx - 3.6, cy + 15.5, 2.0, 1.3, 0.2, 0, Math.PI * 2);
    ctx.ellipse(cx + 3.6, cy + 15.5, 2.0, 1.3, -0.2, 0, Math.PI * 2);
    ctx.fill();

    // 3. Detailed Expressive Eyes (iris, pupil, lid crease, catchlights, blink)
    const eyeY = cy - 6;
    const eyeSpan = 20.5;
    const isBlinking = blink > 0.5;
    const eyeHeight =
      facePreset.eyeShape === 'sleek'
        ? 5.6
        : facePreset.eyeShape === 'deep'
        ? 7.8
        : 6.8;
    const eyeWidth = facePreset.eyeShape === 'sleek' ? 11.5 : 10.6;

    for (const side of [-1, 1]) {
      const ex = cx + side * eyeSpan;

      // Soft eye-socket shading
      const sock = ctx.createRadialGradient(ex, eyeY, 4, ex, eyeY, 15);
      sock.addColorStop(0, rgba(skinHex, 0.28, -32));
      sock.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = sock;
      ctx.beginPath();
      ctx.arc(ex, eyeY, 15, 0, Math.PI * 2);
      ctx.fill();

      if (isBlinking) {
        // Closed eyelid with lash curve
        ctx.strokeStyle = '#241814';
        ctx.lineWidth = 2.4;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(ex - eyeWidth, eyeY + 1);
        ctx.quadraticCurveTo(ex, eyeY + 5, ex + eyeWidth, eyeY + 1);
        ctx.stroke();
      } else {
        // Sclera (warm off-white)
        ctx.save();
        ctx.beginPath();
        ctx.ellipse(ex, eyeY, eyeWidth, eyeHeight, side * (facePreset.eyeShape === 'sleek' ? -0.1 : -0.04), 0, Math.PI * 2);
        ctx.fillStyle = '#F7F4EE';
        ctx.fill();
        ctx.clip();

        // Upper-lid cast shadow across sclera
        ctx.fillStyle = 'rgba(40, 26, 20, 0.16)';
        ctx.fillRect(ex - 14, eyeY - 10, 28, 6.5);

        // Rich Malaysian dark-brown iris
        const irisR = facePreset.eyeShape === 'deep' ? 5.6 : 5.0;
        const irisGrad = ctx.createRadialGradient(ex, eyeY, 1, ex, eyeY, irisR);
        irisGrad.addColorStop(0, '#1B110D');
        irisGrad.addColorStop(0.55, '#4A2B1C');
        irisGrad.addColorStop(1, '#26150E');
        ctx.fillStyle = irisGrad;
        ctx.beginPath();
        ctx.arc(ex, eyeY + 0.4, irisR, 0, Math.PI * 2);
        ctx.fill();

        // Crisp pupil
        ctx.fillStyle = '#0D0908';
        ctx.beginPath();
        ctx.arc(ex, eyeY + 0.4, irisR * 0.46, 0, Math.PI * 2);
        ctx.fill();

        // Dual specular catchlights (brings GTA/Sims eyes to life!)
        ctx.fillStyle = '#FFFFFF';
        ctx.beginPath();
        ctx.arc(ex - 1.7, eyeY - 1.5, 1.5, 0, Math.PI * 2);
        ctx.arc(ex + 2.0, eyeY + 1.6, 0.75, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();

        // Upper eyelid crease + dark lashline
        ctx.strokeStyle = '#1E1411';
        ctx.lineWidth = facePreset.eyeShape === 'deep' ? 2.6 : 2.1;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(ex - eyeWidth, eyeY + 0.5);
        ctx.quadraticCurveTo(ex, eyeY - eyeHeight - 1.5, ex + eyeWidth, eyeY + 0.5);
        ctx.stroke();

        // Subtle double-lid crease
        ctx.strokeStyle = rgba(skinHex, 0.45, -48);
        ctx.lineWidth = 1.1;
        ctx.beginPath();
        ctx.moveTo(ex - eyeWidth * 0.75, eyeY - eyeHeight - 2.2);
        ctx.quadraticCurveTo(ex, eyeY - eyeHeight - 4.4, ex + eyeWidth * 0.75, eyeY - eyeHeight - 2.2);
        ctx.stroke();

        // Soft lower lashline
        ctx.strokeStyle = rgba(skinHex, 0.35, -45);
        ctx.lineWidth = 1.0;
        ctx.beginPath();
        ctx.moveTo(ex - eyeWidth * 0.7, eyeY + eyeHeight * 0.8);
        ctx.quadraticCurveTo(ex, eyeY + eyeHeight + 1.2, ex + eyeWidth * 0.7, eyeY + eyeHeight * 0.8);
        ctx.stroke();
      }

      // 4. Mood-Reactive Natural Eyebrows
      const browTilt =
        mood === 'tired' || mood === 'hungry' ? side * 2.2 : mood === 'happy' ? -side * 1.4 : -side * 0.5;
      const browLift = mood === 'happy' ? -2.0 : mood === 'tired' ? 1.8 : 0;
      const browY = eyeY - 12.5 + browLift;
      ctx.strokeStyle = facePreset.ageLines ? '#3E3936' : shade(hairHex, 8);
      ctx.lineWidth = 3.2 * (facePreset.browWeight || 1.0);
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(ex - side * 11, browY + browTilt);
      ctx.quadraticCurveTo(ex, browY - 3.2, ex + side * 11.5, browY - browTilt * 0.7);
      ctx.stroke();
    }

    // 5. Optional Age / Laugh Lines (e.g. Pak Din)
    if (facePreset.ageLines) {
      ctx.strokeStyle = rgba(skinHex, 0.36, -50);
      ctx.lineWidth = 1.2;
      for (const side of [-1, 1]) {
        ctx.beginPath();
        ctx.moveTo(cx + side * 12, cy + 16);
        ctx.quadraticCurveTo(cx + side * 20, cy + 25, cx + side * 16, cy + 34);
        ctx.stroke();
      }
      // Gentle forehead crease
      ctx.beginPath();
      ctx.moveTo(cx - 18, cy - 29);
      ctx.quadraticCurveTo(cx, cy - 31, cx + 18, cy - 29);
      ctx.stroke();
    }

    // 6. Facial Hair (Stubble / Uncle Moustache / Goatee)
    const fhColor = facePreset.ageLines ? '#4B4846' : '#241E1C';
    if (facialHair === 'neat_stubble') {
      ctx.fillStyle = 'rgba(34, 26, 22, 0.16)';
      ctx.beginPath();
      ctx.ellipse(cx, cy + 36, 26, 17, 0, 0, Math.PI * 2);
      ctx.fill();
    } else if (facialHair === 'goatee') {
      ctx.fillStyle = fhColor;
      ctx.beginPath();
      ctx.ellipse(cx, cy + 40, 12, 8, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    // 7. Expressive Mouth & Real-Time Talk / Smile / Mood Animation
    const mouthY = cy + 28.5;
    const smileCurve =
      mood === 'happy' ? 5.2 : mood === 'tired' || mood === 'hungry' ? -2.2 : 2.8;
    const mouthW = 13.5 + (mood === 'happy' ? 2.0 : 0);

    if (talkOpen > 0.12) {
      const openH = 2.8 + talkOpen * 6.5;
      // Open animated talking mouth with teeth highlight
      ctx.fillStyle = '#4A1D1B';
      ctx.beginPath();
      ctx.ellipse(cx, mouthY + 1, mouthW * 0.78, openH, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#F7F3EA';
      ctx.beginPath();
      ctx.ellipse(cx, mouthY - openH * 0.45, mouthW * 0.56, Math.min(2.6, openH * 0.4), 0, 0, Math.PI);
      ctx.fill();
      ctx.strokeStyle = facePreset.lipTone || '#A85E54';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.ellipse(cx, mouthY + 1, mouthW * 0.82, openH + 0.8, 0, 0, Math.PI * 2);
      ctx.stroke();
    } else {
      // Shaded natural upper + lower lips
      ctx.fillStyle = facePreset.lipTone || '#A85E54';
      ctx.beginPath();
      ctx.moveTo(cx - mouthW, mouthY);
      ctx.quadraticCurveTo(cx - mouthW * 0.35, mouthY - 3.2, cx, mouthY - 1.5);
      ctx.quadraticCurveTo(cx + mouthW * 0.35, mouthY - 3.2, cx + mouthW, mouthY);
      ctx.quadraticCurveTo(cx, mouthY + 5.2 + smileCurve * 0.55, cx - mouthW, mouthY);
      ctx.fill();

      // Lip parting line
      ctx.strokeStyle = 'rgba(58, 24, 20, 0.7)';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(cx - mouthW * 0.92, mouthY);
      ctx.quadraticCurveTo(cx, mouthY + smileCurve, cx + mouthW * 0.92, mouthY);
      ctx.stroke();

      // Subtle lower lip gloss highlight
      ctx.strokeStyle = 'rgba(255, 240, 234, 0.28)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(cx - 4.5, mouthY + 2.8);
      ctx.lineTo(cx + 4.5, mouthY + 2.8);
      ctx.stroke();
    }

    // Moustache drawn cleanly above upper lip
    if (facialHair === 'uncle_moustache') {
      ctx.fillStyle = fhColor;
      ctx.beginPath();
      ctx.moveTo(cx - 17, mouthY - 2.5);
      ctx.quadraticCurveTo(cx - 7, mouthY - 9.5, cx, mouthY - 5.5);
      ctx.quadraticCurveTo(cx + 7, mouthY - 9.5, cx + 17, mouthY - 2.5);
      ctx.quadraticCurveTo(cx + 8, mouthY - 1.5, cx, mouthY - 3.2);
      ctx.quadraticCurveTo(cx - 8, mouthY - 1.5, cx - 17, mouthY - 2.5);
      ctx.fill();
    }

    texture.needsUpdate = true;
  }

  // Initial crisp render
  drawFace(0, 0, 'neutral');

  return {
    texture,
    update: drawFace,
    dispose: () => texture.dispose()
  };
}
