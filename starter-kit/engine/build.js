// Scene-building helpers that keep detail cheap:
//   MergeBuilder  many static parts -> one mesh per material (few draw calls, same ink/shading)
//   Instancer     thousands of repeated props -> one InstancedMesh
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const tmpM = new THREE.Matrix4(), tmpQ = new THREE.Quaternion(), tmpE = new THREE.Euler(), tmpV = new THREE.Vector3(), tmpS = new THREE.Vector3();

/** Compose a matrix from position [x,y,z], rotation [x,y,z] (radians, XYZ) and scale (number or [x,y,z]). */
export function mat(pos = [0, 0, 0], rot = [0, 0, 0], scale = 1) {
  tmpE.set(rot[0], rot[1], rot[2]);
  tmpQ.setFromEuler(tmpE);
  const s = Array.isArray(scale) ? scale : [scale, scale, scale];
  return new THREE.Matrix4().compose(new THREE.Vector3(...pos), tmpQ.clone(), new THREE.Vector3(...s));
}

export class MergeBuilder {
  constructor() { this.parts = new Map(); }

  /** Add a geometry with a material under a transform (Matrix4, or args for mat()). */
  add(geometry, material, matrix = new THREE.Matrix4()) {
    const g = (geometry.index ? geometry.toNonIndexed() : geometry.clone());
    for (const name of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(name)) g.deleteAttribute(name);
    if (!g.attributes.uv) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
    g.applyMatrix4(matrix);
    if (!this.parts.has(material)) this.parts.set(material, []);
    this.parts.get(material).push(g);
    return this;
  }

  /** Add every part of another builder under an extra transform. */
  addBuilder(other, matrix) {
    for (const [m, list] of other.parts) for (const g of list) this.add(g, m, matrix);
    return this;
  }

  build(parent, { cast = true, receive = true, layer = 0 } = {}) {
    const meshes = [];
    for (const [material, list] of this.parts) {
      const geo = mergeGeometries(list, false);
      const mesh = new THREE.Mesh(geo, material);
      mesh.castShadow = cast;
      mesh.receiveShadow = receive;
      mesh.layers.set(layer);
      parent.add(mesh);
      meshes.push(mesh);
    }
    return meshes;
  }
}

export class Instancer {
  constructor(geometry, material) { this.geometry = geometry; this.material = material; this.list = []; }
  add(pos, rotY = 0, scale = [1, 1, 1], tilt = [0, 0]) {
    this.list.push({ pos, rotY, scale: Array.isArray(scale) ? scale : [scale, scale, scale], tilt });
    return this;
  }
  build(parent, { cast = true, receive = true, layer = 0 } = {}) {
    if (!this.list.length) return null;
    const m = new THREE.InstancedMesh(this.geometry, this.material, this.list.length);
    this.list.forEach((it, i) => {
      tmpE.set(it.tilt[0], it.rotY, it.tilt[1]);
      tmpQ.setFromEuler(tmpE);
      tmpM.compose(tmpV.set(...it.pos), tmpQ, tmpS.set(...it.scale));
      m.setMatrixAt(i, tmpM);
    });
    m.castShadow = cast;
    m.receiveShadow = receive;
    m.layers.set(layer);
    m.computeBoundingSphere();
    parent.add(m);
    return m;
  }
}

/** Merge several geometries (already transformed) into one; all must share attribute sets. */
export function mergeParts(parts) {
  return mergeGeometries(parts.map(([g, m]) => {
    const c = (g.index ? g.toNonIndexed() : g.clone());
    for (const name of Object.keys(c.attributes)) if (!['position', 'normal', 'uv'].includes(name)) c.deleteAttribute(name);
    if (!c.attributes.uv) c.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(c.attributes.position.count * 2), 2));
    return m ? c.applyMatrix4(m) : c;
  }), false);
}
