// Small, repeatable surface studies. Each pattern is baked once per session.
import * as THREE from 'three';

const maps = new Map();
const N = 512;
function paint(name, draw) {
  if (maps.has(name)) return maps.get(name);
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = N;
  const ctx = canvas.getContext('2d');
  let seed = 202612;
  const rand = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  const rect = (color, ...box) => {
    ctx.fillStyle = color;
    ctx.fillRect(...box);
  };
  draw(ctx, rect, rand);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  maps.set(name, tex);
  return tex;
}

function parquet(ctx, rect, rand) {
  rect('#84522e', 0, 0, N, N);
  for (let x = 0; x < 8; x++) for (let y = 0; y < 8; y++) {
    ctx.save();
    ctx.translate(x*64+32, y*64+32);
    if ((x+y)%2) ctx.rotate(Math.PI/2);
    for (let k = -32; k < 32; k += 16) {
      rect('hsl('+(27+rand()*6)+' 47% '+(51+rand()*14)+'%)', -32,k,63.5,15.6);
      rect('#ffeaaf70', -32,k,63,0.85);
      for (let i = 0; i < 36; i++) {
        rect(rand() < 0.6 ? '#60301e23' : '#fff2ce2b',rand()*40-32, k+rand()*15, rand()*23,0.8);
      }
    }
    ctx.restore();
  }
}

function tile(ctx, rect, rand, patterned) {
  rect('#ecdfc9',0,0,N,N);
  for (let y = 0; y < N; y += 64) for (let x = 0; x < N; x += 64) {
    rect(patterned ? '#f3e6cf' : 'hsl(164 39% '+(24+rand()*9)+'%)', x+1,y+1,62,62);
    rect('#ffffff33',x+1,y+1,62,2);
    if (!patterned) continue;
    ctx.save();
    ctx.translate(x+32,y+32);
    for (let j = 0; j < 4; j++) {
      ctx.rotate(Math.PI/2);
      ctx.fillStyle = '#31756d';
      ctx.beginPath();
      ctx.moveTo(0, -3);
      ctx.bezierCurveTo(32,-23,5,-24,0,-31);
      ctx.bezierCurveTo(-5,-24,-32,-23,0,-3);
      ctx.fill();
      rect('#c17346',-3,-21,6,6);
      rect('#284f51',19,19,11,11);
    }
    rect('#d49855',-4,-4,8,8);
    ctx.restore();
  }
}

function cloth(ctx, rect) {
  rect('#164d54',0,0,N,N);
  for (let i = 0; i < N; i += 3) {
    rect('#ffffcc16',0,i,N,1);
    rect('#00000016',i,0,1,N);
  }
  for (const d of [7,14,26,35]) {
    ctx.strokeStyle = '#eec682';
    ctx.lineWidth = d === 26 ? 6 : 2;
    ctx.strokeRect(d,d,N-2*d,N-2*d);
  }
  for (let i = 0; i < 7; i++) for (let j = 0; j < 7; j++) {
    ctx.save();
    ctx.translate(64+i*64,64+j*64);
    for (let k = 0; k < 8; k++) {
      ctx.rotate(Math.PI/4);
      ctx.fillStyle = (i+j)%2 ? '#90b9a5' : '#e9b477';
      ctx.beginPath();
      ctx.ellipse(0,15,5,11,0,0,2*Math.PI);
      ctx.fill();
      rect('#fff4c6',-1,13,2,7);
    }
    rect('#ffdeb1',-4,-4,8,8);
    ctx.restore();
  }
}

function glass(ctx, rect, rand) {
  const grad = ctx.createLinearGradient(0,0,0,N);
  grad.addColorStop(0,'#a8d0dd');
  grad.addColorStop(0.68,'#fff3cf');
  grad.addColorStop(1,'#5d8c77');
  rect(grad,0,0,N,N);
  for (let i = 0; i < 360; i++) {
    ctx.fillStyle = ['#3b705747','#759a6959','#94b6797a'][i%3];
    ctx.beginPath();
    ctx.arc(rand()*N, N * (0.48+rand()*0.6), 6+rand()*34,0,7);
    ctx.fill();
  }
  ctx.save();
  ctx.transform(1,0,-0.46,1,0,0);
  rect('#ffffff3c',240,0,73,N);
  rect('#ffffff4d',337,0,25,N);
  ctx.restore();
}

const patterns = {
  parquet, cloth, glass, jade: tile,
  nyonya: (ctx,rect,rand) => tile(ctx,rect,rand,true),
  plaster(ctx,rect,rand) {
    rect('#f6efde',0,0,N,N);
    for (let i = 0; i < 18000; i++) rect('#aa93781f',rand()*N,rand()*N,rand()*6,1.4);
  }
};

export function finish(name, tint = '#ffffff') {
  const map = paint(name, patterns[name]);
  const glazed = ['jade','nyonya','glass'].includes(name);
  return new THREE.MeshStandardMaterial({
    map, color: tint, roughness: glazed ? 0.32 : 0.77,
    bumpMap: name === 'glass' ? null : map, bumpScale: 0.014,
    emissive: name === 'glass' ? '#856648' : '#000000', emissiveIntensity: 0.36
  });
}

// Small bevels catch the sun on wood, upholstery and the articulated rig.
export function softBox(w,h,d,r = 0.055) {
  const geometry = new THREE.BoxGeometry(w,h,d,3,3,3);
  const { position, normal } = geometry.attributes;
  const edge = Math.min(r,w*0.45,h*0.45,d*0.45);
  const limit = new THREE.Vector3(w,h,d).multiplyScalar(0.5).addScalar(-edge);
  const min = limit.clone().negate();
  const p = new THREE.Vector3(), q = new THREE.Vector3();
  for (let i = 0; i < position.count; i++) {
    p.fromBufferAttribute(position,i);
    q.copy(p).clamp(min,limit);
    p.sub(q).normalize();
    normal.setXYZ(i,p.x,p.y,p.z);
    q.addScaledVector(p,edge);
    position.setXYZ(i,q.x,q.y,q.z);
  }
  return geometry;
}

export function grounding(w,d) {
  const map = paint('shade', (ctx,rect) => {
    const g = ctx.createRadialGradient(256,256,45,256,256,256);
    g.addColorStop(0,'#281608aa');
    g.addColorStop(0.66,'#2a160e63');
    g.addColorStop(1,'#331e1300');
    rect(g,0,0,N,N);
  });
  const plane = new THREE.Mesh(new THREE.PlaneGeometry(w,d),
    new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false }));
  plane.rotation.x = -Math.PI/2;
  plane.position.y = 0.012;
  plane.raycast = () => {};
  return plane;
}
