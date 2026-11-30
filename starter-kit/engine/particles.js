// Deterministic instanced particles: chunky toon puffs, glowing sparks, shards.
// Spawn and integrate inside the fixed-step simulation; render() only reads state.
import * as THREE from 'three';
import { mulberry32 } from './core.js';
import { LAYER_OVERLAY } from './ink.js';
import { RAMP_SOFT } from './toon.js';

const tmpM = new THREE.Matrix4(), tmpQ = new THREE.Quaternion(), tmpE = new THREE.Euler(), tmpS = new THREE.Vector3(), tmpC = new THREE.Color();

export class Particles {
  /**
   * kind: 'puff' (toon-shaded, soft ramp), 'spark' (unlit, HDR colour -> bloom), 'shard' (unlit, flat)
   */
  constructor({ kind = 'puff', max = 256, seed = 7, geometry } = {}) {
    this.kind = kind;
    this.max = max;
    this.seed = seed;
    const geo = geometry || (kind === 'puff' ? new THREE.IcosahedronGeometry(1, 1) : new THREE.OctahedronGeometry(1, 0));
    const mat = kind === 'puff'
      ? new THREE.MeshToonMaterial({ color: 0xffffff, gradientMap: RAMP_SOFT })
      : new THREE.MeshBasicMaterial({ color: 0xffffff, fog: false });
    this.mesh = new THREE.InstancedMesh(geo, mat, max);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(max * 3), 3);
    this.mesh.layers.set(LAYER_OVERLAY);
    this.mesh.frustumCulled = false;
    this.mesh.count = 0;
    this.reset();
  }

  reset() {
    this.items = [];
    this.rand = mulberry32(this.seed);
  }

  /** fn(rand, i) -> { pos:[x,y,z], vel:[x,y,z], life, size, color:'#hex'|[r,g,b], gravity, drag, spin, grow } */
  emit(n, fn) {
    for (let i = 0; i < n; i++) {
      const q = fn(this.rand, i);
      const col = Array.isArray(q.color) ? q.color : (tmpC.set(q.color || '#ffffff'), [tmpC.r, tmpC.g, tmpC.b]);
      if (q.intensity) { col[0] *= q.intensity; col[1] *= q.intensity; col[2] *= q.intensity; }
      if (this.items.length >= this.max) this.items.shift();
      this.items.push({
        pos: new THREE.Vector3(...q.pos), vel: new THREE.Vector3(...(q.vel || [0, 0, 0])),
        age: 0, life: q.life ?? 0.8, size: q.size ?? 0.2, color: col,
        gravity: q.gravity ?? 0, drag: q.drag ?? 0, spin: q.spin ?? 0, grow: q.grow ?? 0,
        rot: new THREE.Vector3(this.rand() * 6.28, this.rand() * 6.28, this.rand() * 6.28),
      });
    }
  }

  step(dt) {
    for (const p of this.items) {
      p.age += dt;
      p.vel.y += p.gravity * dt;
      p.vel.multiplyScalar(Math.max(0, 1 - p.drag * dt));
      p.pos.addScaledVector(p.vel, dt);
    }
    this.items = this.items.filter((p) => p.age < p.life);
  }

  render() {
    const m = this.mesh;
    this.items.forEach((p, i) => {
      const k = p.age / p.life;
      // Pop in fast, ease out to zero: reads as a chunky cartoon puff.
      const s = p.size * (1 + p.grow * k) * Math.min(1, k / 0.12) * (1 - Math.pow(k, 2.2));
      tmpE.set(p.rot.x + p.spin * p.age, p.rot.y + p.spin * p.age * 0.7, p.rot.z);
      tmpQ.setFromEuler(tmpE);
      tmpS.setScalar(Math.max(s, 1e-4));
      tmpM.compose(p.pos, tmpQ, tmpS);
      m.setMatrixAt(i, tmpM);
      m.instanceColor.setXYZ(i, p.color[0], p.color[1], p.color[2]);
    });
    m.count = this.items.length;
    m.instanceMatrix.needsUpdate = true;
    m.instanceColor.needsUpdate = true;
  }
}
