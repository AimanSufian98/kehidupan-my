// For webviews without WebGL2. Draw the same scene and matrices as the
// raycaster, with flat colours, depth testing and a smaller pixel budget.
import * as THREE from 'three';

export class SoftwareRenderer {
  constructor(canvas, portrait) {
    this.domElement = canvas;
    this.ctx = canvas.getContext('2d', { alpha: portrait });
    this.shadowMap = {};
    this.nextFrame = 0;
    this.portrait = portrait;
    this.vertices = [];
    this.signs = new WeakMap();
  }

  setPixelRatio() {}

  setSize(w, h) {
    const scale = Math.min(1, Math.sqrt(480000 / (w * h)));
    this.domElement.width = Math.round(w * scale);
    this.domElement.height = Math.round(h * scale);
    this.frame = this.ctx.createImageData(this.domElement.width, this.domElement.height);
    this.pixels = new Uint32Array(this.frame.data.buffer);
    this.depth = new Float32Array(this.pixels.length);
    this.nextFrame = 0;
  }

  // Signs are local canvas textures. Cache each pixel buffer on first use.
  signTexture(material) {
    const source = material.map?.image;
    if (material.transparent || !source?.getContext || material.map.wrapS === THREE.RepeatWrapping) return;
    if (!this.signs.has(source)) {
      const { width, height } = source;
      const { data } = source.getContext('2d').getImageData(0, 0, width, height);
      this.signs.set(source, { width, height, pixels: new Uint32Array(data.buffer) });
    }
    return this.signs.get(source);
  }

  triangle(a, b, c, rgba, sign) {
    const { width, height } = this.frame;
    const dx = b.x - a.x, dy = b.y - a.y, ex = c.x - a.x, ey = c.y - a.y;
    const det = dx * ey - ex * dy;
    if (det >= -0.1 || Math.max(a.z, b.z, c.z) > 1 || Math.min(a.z, b.z, c.z) < -1) return;
    const left = Math.max(0, Math.ceil(Math.min(a.x, b.x, c.x)));
    const right = Math.min(width - 1, Math.max(a.x, b.x, c.x));
    const top = Math.max(0, Math.ceil(Math.min(a.y, b.y, c.y)));
    const bottom = Math.min(height - 1, Math.max(a.y, b.y, c.y));
    for (let y = top; y <= bottom; y++) {
      for (let x = left, i = y * width + left; x <= right; x++, i++) {
        const u = ((x - a.x) * ey - (y - a.y) * ex) / det;
        const v = ((y - a.y) * dx - (x - a.x) * dy) / det;
        if (u < 0 || v < 0 || u + v > 1) continue;
        const z = a.z + (b.z - a.z) * u + (c.z - a.z) * v;
        if (z < this.depth[i]) {
          this.depth[i] = z;
          if (sign) {
            const s = a.s + u * (b.s - a.s) + v * (c.s - a.s);
            const t = a.t + u * (b.t - a.t) + v * (c.t - a.t);
            this.pixels[i] = sign.pixels[Math.round(t) * sign.width + Math.round(s)];
          } else this.pixels[i] = rgba;
        }
      }
    }
  }

  render(scene, camera) {
    if (!this.portrait && performance.now() < this.nextFrame) return;
    this.nextFrame = performance.now() + 60;
    scene.updateMatrixWorld();
    camera.updateMatrixWorld();
    const vp = new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    const frustum = new THREE.Frustum().setFromProjectionMatrix(vp);
    const model = new THREE.Matrix4(), mvp = new THREE.Matrix4();
    const base = new THREE.Color(), shade = new THREE.Color(), normal = new THREE.Vector3();
    const sun = new THREE.Vector3(0.4, 0.8, 0.45).normalize();
    const { width, height } = this.frame;
    const lines = [];
    const sky = scene.background;
    const lightScale = sky ? 0.58 + sky.b * 0.42 : 1;
    let rain;
    this.pixels.fill(this.portrait ? 0 : 0xff609969);
    this.depth.fill(1);
    scene.traverseVisible(obj => {
      if (obj.isPoints) rain = obj;
      if (!(obj.isMesh || obj.isLineSegments) || !obj.material.visible || !frustum.intersectsObject(obj)) return;
      if (obj.material.transparent && !obj.material.depthWrite && obj.material.map) return;
      const geo = obj.geometry, { position, normal: normals } = geo.attributes;
      const sign = this.signTexture(obj.material);
      const indices = geo.index?.array;
      const points = this.vertices;
      for (let k = 0; k < (obj.isInstancedMesh ? obj.count : 1); k++) {
        base.copy(obj.material.color);
        if (obj.isInstancedMesh) {
          obj.getMatrixAt(k, model);
          model.premultiply(obj.matrixWorld);
          if (obj.instanceColor) obj.getColorAt(k, base);
        } else model.copy(obj.matrixWorld);
        mvp.multiplyMatrices(vp, model);
        for (let j = 0; j < position.count; j++) {
          const v = points[j] ??= new THREE.Vector3();
          v.fromBufferAttribute(position, j).applyMatrix4(mvp);
          v.x = (1 + v.x) * width / 2;
          v.y = (1 - v.y) * height / 2;
          if (sign) {
            v.s = geo.attributes.uv.getX(j) * (sign.width - 1);
            v.t = (1 - geo.attributes.uv.getY(j)) * (sign.height - 1);
          }
          if (obj.isLineSegments) lines.push(v.clone());
        }
        if (obj.isLineSegments) continue;
        for (let j = 0; j < (indices?.length ?? position.count); j += 3) {
          const i = indices ? indices[j] : j;
          normal.fromBufferAttribute(normals, i).transformDirection(model);
          const light = (0.73 + normal.dot(sun) * 0.32) * lightScale;
          const rgb = shade.copy(base).multiplyScalar(light).getHex();
          const rgba = 0xff000000 | (rgb & 255) << 16 | (rgb & 0xff00) | rgb >> 16;
          this.triangle(points[i], points[indices ? indices[j+1] : j+1], points[indices ? indices[j+2] : j+2], rgba, sign);
        }
      }
    });
    this.ctx.putImageData(this.frame, 0, 0);
    this.ctx.strokeStyle = '#1a674f88';
    this.ctx.beginPath();
    for (let i = 0; i < lines.length; i += 2) {
      this.ctx.moveTo(lines[i].x, lines[i].y);
      this.ctx.lineTo(lines[i+1].x, lines[i+1].y);
    }
    this.ctx.stroke();
    if (rain) {
      const points = rain.geometry.attributes.position;
      this.ctx.fillStyle = '#b6e8fd99';
      for (let j = 0; j < points.count; j++) {
        const v = normal.fromBufferAttribute(points, j).applyMatrix4(vp);
        if (v.z <= 1 && v.z > -1) this.ctx.fillRect((v.x+1)*width/2, (1-v.y)*height/2, 1, 4);
      }
    }
  }
}
