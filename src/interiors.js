import * as THREE from 'three';
import { finish, grounding, softBox } from './finishes.js';

// Batch repeated joinery, metalwork and greenery by shape instead of one
// draw call per rail, window bar, leaf and handle.
function fittings(parent) {
  const shapes = new Map();
  function part(shape, color, x,y,z, w,h,d, rx=0,ry=0,rz=0) {
    const node = new THREE.Object3D();
    node.position.set(x,y,z);
    node.rotation.set(rx,ry,rz);
    node.scale.set(w,h,d);
    node.updateMatrix();
    if (!shapes.has(shape)) shapes.set(shape, []);
    shapes.get(shape).push([node.matrix, new THREE.Color(color)]);
  }
  function flush() {
    for (const [shape, list] of shapes) {
      const geom = shape === 'box' ? new THREE.BoxGeometry()
        : shape === 'pot' ? new THREE.CylinderGeometry(0.5,0.4,1,14)
        : new THREE.SphereGeometry(0.5,10,7);
      const mesh = new THREE.InstancedMesh(geom, new THREE.MeshStandardMaterial({ roughness: 0.72 }), list.length);
      list.forEach(([matrix,color],i) => {
        mesh.setMatrixAt(i, matrix);
        mesh.setColorAt(i, color);
      });
      mesh.castShadow = mesh.receiveShadow = true;
      parent.add(mesh);
    }
  }
  return { box: part.bind(null,'box'), pot: part.bind(null,'pot'), oval: part.bind(null,'oval'), flush };
}

function slab(group, material, x,y,z, w,h,d, radius=0) {
  const geo = radius ? softBox(w,h,d,radius) : new THREE.BoxGeometry(w,h,d);
  const obj = new THREE.Mesh(geo,typeof material === 'string' ?
    new THREE.MeshStandardMaterial({ color: material }) : material);
  obj.castShadow = obj.receiveShadow = true;
  obj.position.set(x,y,z);
  group.add(obj);
  return obj;
}

function fern(parts,x,y,z,size) {
  parts.pot('#aa5339',x,y+size*0.19,z,0.46*size,0.38*size,0.46*size);
  parts.pot('#5b4127',x,y+size*0.38,z,0.41*size,0.025,0.41*size);
  for (let i=0;i<11;i++) {
    const a = i*2.4, reach = size*(i%2 ? 0.15 : 0.08);
    parts.oval(['#2b6641','#548643','#80a74e'][i%3],x+Math.sin(a)*reach,
      y+size*(0.53+0.09*(i%3)),z+Math.cos(a)*reach,0.125*size,
      size*(0.57+0.075*(i%4)),0.058*size,0,a,0.42+0.13*(i%5));
  }
}

const ivory = '#fff4d8', teak = '#8f5637', brass = '#cc9254', bronze = '#4c3a29';

// The extra depth is outside all 16 original snap tiles. The same dimensions
// locate the room boundaries, tap targets and walkable floor in HomeBuilder.
export const annexDepth = 2.65;
export const dividerX = 0.72;
export function studio(group, w,d,level) {
  const room = new THREE.Group();
  room.position.y = level;
  group.add(room);
  const parts = fittings(room);
  const { box,pot,oval } = parts;
  const left = -w/2, rear = -d/2-annexDepth;
  const kitchen = new THREE.Group(), bath = new THREE.Group();
  room.add(kitchen,bath);
  const length = d+annexDepth;
  slab(room,finish('plaster'),0,1.46,rear-0.1,w+0.4,2.92,0.2);
  slab(room,finish('plaster'),left-0.1,1.46,-annexDepth/2,0.2,2.92,length+0.2);
  slab(room,finish('nyonya'),0,-0.092,rear+annexDepth/2,w,0.184,annexDepth);
  box('#744127',0,-0.12,rear-0.14,w+0.44,0.25,0.26);
  box(teak,0,2.94,rear-0.11,w+0.49,0.09,0.27);
  box(teak,left-0.1,2.94,-annexDepth/2,0.26,0.09,length+0.28);
  box(teak,left+0.015,0.08,-annexDepth/2,0.06,0.16,length);
  box(teak,left-0.095,1.46,d/2,0.24,2.96,0.11);
  box(teak,0,0.02,-d/2,w,0.039,0.09);
  // Individual entry pavers and planted kerbs soften the exposed foundation.
  for (let i=0;i<9;i++) {
    const z = d/2+0.4+i*0.58;
    box(i%2 ? '#c6b69d' : '#bbae95',0,-level+0.018,z,1.18,0.052,0.537);
    for (const side of [-1,1]) box('#a58d75',side*0.626,-level+0.02,z,0.057,0.068,0.57);
  }
  for (const side of [-1,1]) {
    const x = side*(w/2+0.48);
    box('#775333',x,-level+0.05,-1.64,0.61,0.13,length-0.6);
    box('#b38765',x+side*0.3,-level+0.09,-1.64,0.06,0.22,length-0.57);
    for (let j=0;j<21;j++) {
      const z = rear+j*0.37;
      parts.oval(['#3f753c','#43713e','#739641'][j%3],x,0.09,z,0.48,0.37+0.06*(j%4),0.66);
      if (j%3 === 0) for (let k=0;k<4;k++)
        parts.oval(k%2 ? '#f59a5a' : '#d74a36',x+Math.sin(k)*0.11,0.31,z+Math.cos(k)*0.1,0.12,0.1,0.14);
    }
  }
  // Kitchen with inset doors, enamel sink, tile splashback and grille.
  const cyan = '#1d635c';
  slab(kitchen,finish('jade'),-1.1,1.04,rear+0.02,3.45,0.38,0.046);
  box('#6a4530',-1.14,0.44,rear+0.36,3.4,0.88,0.7);
  for (let i=0;i<6;i++) {
    const x = -2.55+i*0.565;
    box('#93aa94',x,0.47,rear+0.716,0.55,0.78,0.045);
    box('#acbe9e',x,0.47,rear+0.745,0.465,0.69,0.022);
    oval(brass,x+(i%2 ? -0.18 : 0.18),0.73,rear+0.78,0.052,0.052,0.057);
  }
  slab(kitchen,finish('jade'),-1.14,0.915,rear+0.4,3.49,0.1,0.82);
  box('#ccd4cc',-1.24,0.973,rear+0.44,0.79,0.025,0.5);
  box('#445d5c',-1.24,0.99,rear+0.44,0.69,0.018,0.4);
  pot('#b5bebe',-1.24,1.11,rear+0.16,0.054,0.31,0.054);
  box('#cbd2cc',-1.24,1.25,rear+0.27,0.052,0.058,0.25);
  slab(kitchen,finish('glass'),-1.1,1.86,rear+0.065,2.85,1.24,0.045);
  for (let i=0;i<=8;i++) box(ivory,-2.54+i*0.36,1.86,rear+0.11,i%4 ? 0.028 : 0.08,1.32,0.065);
  for (const y of [1.22,2.09,2.51]) box(ivory,-1.1,y,rear+0.11,2.98,0.068,0.095);
  box(teak,-1.1,2.58,rear+0.15,3.1,0.13,0.28);
  slab(kitchen,'#e6dcc6',-2.34,1.16,rear+0.43,0.65,0.39,0.55,0.044);
  box('#27393c',-2.38,1.16,rear+0.72,0.49,0.29,0.024);
  box('#d5ba94',-2.14,1.16,rear+0.75,0.032,0.22,0.038);
  fern(parts,-0.09,0.97,rear+0.48,0.58);
  slab(kitchen,'#e0e6df',left+0.45,0.91,rear+1.48,0.78,1.82,0.85,0.07);
  for (const y of [0.66,1.58]) box('#807564',left+0.854,y,rear+1.75,0.04,0.35,0.04);
  box('#655848',left+0.45,1.27,rear+1.48,0.806,0.026,0.87);
  // Tiled shower, half-height cutaway divider and fluted glass.
  const dx = dividerX;
  box(ivory,dx,1.46,rear+0.56,0.13,2.93,1.16);
  box(ivory,dx,0.45,rear+1.86,0.13,0.9,1.5);
  box(teak,dx,0.94,rear+1.86,0.15,0.065,1.52);
  slab(bath,finish('jade'),1.83,0.83,rear+0.04,2.14,1.66,0.078);
  box('#debf84',1.83,1.69,rear+0.07,2.15,0.052,0.11);
  for (let j=0;j<5;j++) box('#839698',1.9,2.07+j*0.083,rear+0.062,1.2,0.048,0.09,0.33);
  const pane = new THREE.MeshStandardMaterial({ color:'#a4d5d1', roughness:0.18, transparent:true, opacity:0.43 });
  slab(bath,pane,2.33,1.04,rear+1.14,1.04,2.08,0.038);
  for (const x of [1.78,2.87]) box('#435350',x,1.06,rear+1.14,0.044,2.12,0.045);
  box('#435350',2.33,2.1,rear+1.14,1.14,0.049,0.065);
  pot('#b8c1c2',2.31,1.21,rear+0.14,0.04,1.64,0.04);
  box('#afbcbd',2.31,2.03,rear+0.33,0.04,0.04,0.38);
  pot('#f2eee1',2.31,1.99,rear+0.53,0.27,0.065,0.27);
  slab(bath,ivory,1.27,0.62,rear+0.25,0.51,0.57,0.27,0.05);
  oval(ivory,1.27,0.34,rear+0.62,0.52,0.45,0.75);
  oval('#a6b2a6',1.27,0.56,rear+0.63,0.48,0.045,0.57);
  pot(ivory,1.27,0.2,rear+0.51,0.37,0.38,0.35);
  slab(bath,teak,2.53,0.42,rear+2.16,0.65,0.8,0.76,0.035);
  oval(ivory,2.53,0.85,rear+2.16,0.61,0.25,0.65);
  oval('#96bcb9',2.53,0.96,rear+2.16,0.42,0.044,0.46);
  box(cyan,dx+0.11,0.68,rear+1.75,0.06,0.56,0.5);
  // Louvered timber door, tall side windows and gathered ochre curtains.
  slab(room,teak,left+0.015,1.13,-2.18,0.09,2.26,1.17);
  for (const y of [0.62,1.67]) box('#a87242',left+0.07,y,-2.18,0.042,0.89,0.91);
  for (let i=0;i<9;i++) box('#674125',left+0.1,1.36+i*0.077,-2.18,0.04,0.035,0.73);
  oval(brass,left+0.135,1,-1.8,0.09,0.09,0.09);
  for (const z of [-0.37,1.49]) {
    slab(room,finish('glass'),left+0.026,1.74,z,0.04,1.47,1.59);
    for (const k of [-0.8,0,0.8]) box(ivory,left+0.074,1.74,z+k,0.085,1.6,0.074);
    for (const y of [0.98,1.96,2.51]) box(ivory,left+0.09,y,z,0.09,0.085,1.68);
    box(teak,left+0.12,0.91,z,0.25,0.07,1.76);
  }
  box(bronze,left+0.155,2.66,0.56,0.05,0.05,3.99);
  for (const z of [-1.2,0.49,2.22]) for (let j=0;j<4;j++)
    pot(j%2 ? '#cc823a':'#f2bd69',left+0.145,1.72,z+j*0.072,0.123,1.86,0.12);
  // Low exposed edges keep sight lines into the lounge.
  for (const x of [-1.84,1.84]) {
    box('#e7d6bd',x,0.106,d/2+0.09,2.32,0.22,0.17);
    box(teak,x,0.239,d/2+0.09,2.32,0.048,0.2);
  }
  box('#e7d6bd',w/2+0.085,0.105,-1.3,0.17,0.21,length);
  box(teak,w/2+0.085,0.23,-1.3,0.21,0.052,length);
  fern(parts,w/2+0.35,0,d/2-0.29,1.27);
  fern(parts,-w/2-0.2,0,d/2+0.22,1.18);
  parts.flush();
  const runner = slab(room,finish('cloth'),0.32,0.006,0.77,2.14,0.01,3.15);
  runner.castShadow = false;
  return { kitchen,bath,runner };
}

export function dressHome(parent,tier,w,d,level) {
  const h = [0,2.92,2.9,3.1,3.3][tier];
  const frame = new THREE.Group();
  frame.position.y = level;
  parent.add(frame);
  const parts = fittings(frame);
  const { box } = parts;
  box('#75492c',0,-0.07,d/2+0.184,w+0.41,0.13,0.057);
  if (tier > 1) {
    box(teak,0,0.09,-d/2,w,0.18,0.12);
    box(teak,-w/2,0.09,0,0.12,0.18,d);
    box(teak,-w/2,h,0,0.27,0.11,d+0.33);
    for (const z of [-d*0.23,d*0.23]) {
      slab(frame,finish('glass'),-w/2+0.04,1.7,z,0.045,1.53,2.55);
      for (const dz of [-1.3,-0.64,0,0.64,1.3]) box(ivory,-w/2+0.13,1.7,z+dz,0.09,1.59,0.06);
      for (const y of [0.91,1.99,2.49]) box(ivory,-w/2+0.12,y,z,0.115,0.067,2.68);
      box(teak,-w/2+0.12,0.84,z,0.27,0.11,2.72);
    }
    fern(parts,w/2+0.14,0,d/2-0.31,1.42);
    fern(parts,-w/2+0.16,0,d/2,1.12);
  }
  parts.flush();
}

export function makeBed(group,palette) {
  const parts = fittings(group);
  const wood = palette.secondary;
  for (const x of [-0.52,0.52]) for (const z of [-1.16,1.16])
    parts.box(wood,x,z<0 ? 0.61 : 0.21,z,0.096,z<0 ? 1.22 : 0.42,0.1);
  for (let i=-4;i<=4;i++) parts.box(wood,i*0.11,0.79,-1.18,0.062,0.6,0.07);
  parts.box(wood,0,1.11,-1.18,1.22,0.105,0.13);
  parts.flush();
  slab(group,wood,0,0.265,0,1.2,0.22,2.44,0.04);
  slab(group,palette.accent,0,0.445,0,1.14,0.205,2.3,0.08);
  slab(group,finish('cloth'),0,0.529,0.345,1.19,0.164,1.61,0.077);
  slab(group,palette.primary,0,0.619,-0.39,1.19,0.062,0.214,0.026);
  slab(group,ivory,0,0.64,-0.815,0.87,0.206,0.45,0.09).rotation.x = 0.11;
  group.add(grounding(2.12,3.72));
}

export function makeSofa(group,palette) {
  const parts = fittings(group);
  for (const x of [-1.15,1.15]) {
    parts.box(teak,x,0.61,0,0.105,0.086,1.08);
    for (const z of [-0.45,0.45]) parts.box(teak,x,0.345,z,0.09,0.69,0.09);
  }
  parts.flush();
  slab(group,teak,0,0.24,0,2.37,0.16,1.02,0.05);
  for (const x of [-0.55,0.55]) {
    slab(group,palette.primary,x,0.399,0.06,1.084,0.185,0.89,0.08);
    slab(group,palette.primary,x,0.735,-0.395,1.084,0.68,0.24,0.1).rotation.x = -0.11;
    slab(group,finish('cloth'),x*1.57,0.682,-0.177,0.454,0.46,0.158,0.078).rotation.z = -x*0.41;
  }
  group.add(grounding(3.57,1.92));
}

export function shopfront(group,index) {
  const parts = fittings(group);
  const { box } = parts;
  const trim = ['#25523e','#673927','#3e493a'][index];
  // Recessed bays, sill caps and a projecting cornice along the kaki lima.
  for (const x of [-2.11,0,2.11]) {
    for (const y of index === 2 ? [1.29] : [1.29,4.87]) {
      const height = y > 3 ? 1.15 : 2.44;
      box(trim,x,y,2.74,1.94,height,0.12);
      box(y>3 ? '#547375':'#314a44',x,y,2.815,1.78,height-0.17,0.045);
      for (const xi of [-0.91,0,0.91]) box(ivory,x+xi,y,2.85,0.055,height,0.066);
      box(ivory,x,y+height*0.2,2.86,1.89,0.052,0.055);
      box(teak,x,y-height/2,2.86,2,0.094,0.32);
      for (let j=0;j<8;j++) box('#b68e59',x-0.78+0.22*j,y+height*0.35,2.866,0.063,height*0.24,0.05);
    }
  }
  box(ivory,0,5.65,2.72,6.6,0.13,0.36);
  for (const x of [-3.19,3.19]) box(ivory,x,2.87,2.73,0.17,5.73,0.21);
  if (index === 2) {
    for (let i=-3;i<=3;i++) box(trim,i*0.8,4.62,2.8,0.075,1.83,0.085);
  }
  // Fluted clay caps and recessed window shades break up the flat roofline.
  for (let i=0;i<32;i++) {
    const x = -3.21+i*0.207;
    parts.pot(i%3 === 0 ? '#aa583c' : '#9b4833',x,6.57,0,0.19,5.77,0.19,Math.PI/2);
  }
  fern(parts,2.72,0,3.39,1.02);
  parts.flush();
}
