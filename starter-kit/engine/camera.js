// Chase camera with critically damped springs, stepped in the fixed-timestep simulation.
// Trailer moments (reveals, swoops) are layered on top as time-keyed offsets, so the
// camera stays attached to real gameplay instead of cutting to a fake fly-through.
import * as THREE from 'three';

function damp(current, target, velocity, omega, dt) {
  // Critically damped spring (exact for constant target over dt).
  const x = current - target;
  const exp = Math.exp(-omega * dt);
  const v = velocity;
  const newX = (x + (v + omega * x) * dt) * exp;
  const newV = (v - omega * (v + omega * x) * dt) * exp;
  return [target + newX, newV];
}

export class ChaseCamera {
  constructor(camera, { distance = 7.5, height = 3.2, lookAhead = 2.0, lookHeight = 1.1, stiffness = 6, yawStiffness = 3.5 } = {}) {
    this.camera = camera;
    this.base = { distance, height, lookAhead, lookHeight };
    this.stiffness = stiffness;
    this.yawStiffness = yawStiffness;
    this.reset(new THREE.Vector3(), 0);
  }

  reset(target, yaw) {
    this.yaw = yaw; this.yawV = 0;
    this.pos = new THREE.Vector3(); this.vel = new THREE.Vector3();
    this.look = target.clone(); this.lookV = new THREE.Vector3();
    this.offset = { yaw: 0, distance: 0, height: 0, pitchLook: 0, lookAhead: 0 };
    this._desired(target, yaw, this.pos);
    this.look.copy(target);
  }

  _desired(target, yaw, out) {
    const d = this.base.distance + this.offset.distance;
    const h = this.base.height + this.offset.height;
    const a = yaw + this.offset.yaw;
    return out.set(target.x - Math.sin(a) * d, target.y + h, target.z - Math.cos(a) * d);
  }

  /** target: character position; heading: yaw the character faces (radians, 0 = +z). */
  step(dt, target, heading, offset = {}) {
    Object.assign(this.offset, { yaw: 0, distance: 0, height: 0, pitchLook: 0, lookAhead: 0 }, offset);
    const k = offset.stiffness ?? this.stiffness; // trailer moves can tighten the follow (e.g. a close-up intro)
    // Shortest-path yaw follow.
    let dy = heading - this.yaw;
    while (dy > Math.PI) dy -= Math.PI * 2;
    while (dy < -Math.PI) dy += Math.PI * 2;
    [this.yaw, this.yawV] = damp(this.yaw, this.yaw + dy, this.yawV, this.yawStiffness, dt);
    const desired = this._desired(target, this.yaw, new THREE.Vector3());
    for (const ax of ['x', 'y', 'z']) {
      [this.pos[ax], this.vel[ax]] = damp(this.pos[ax], desired[ax], this.vel[ax], k, dt);
    }
    const a = this.yaw + this.offset.yaw;
    const la = this.base.lookAhead + this.offset.lookAhead;
    const lookT = new THREE.Vector3(
      target.x + Math.sin(a) * la,
      target.y + this.base.lookHeight + this.offset.pitchLook,
      target.z + Math.cos(a) * la,
    );
    for (const ax of ['x', 'y', 'z']) {
      [this.look[ax], this.lookV[ax]] = damp(this.look[ax], lookT[ax], this.lookV[ax], k * 1.4, dt);
    }
  }

  /** Jump straight to the framing for this target/offset (first frame, hard cuts). */
  snap(target, heading, offset = {}) {
    this.reset(target, heading);
    Object.assign(this.offset, offset);
    this._desired(target, heading, this.pos);
    const a = heading + this.offset.yaw, la = this.base.lookAhead + (this.offset.lookAhead || 0);
    this.look.set(target.x + Math.sin(a) * la, target.y + this.base.lookHeight + (this.offset.pitchLook || 0), target.z + Math.cos(a) * la);
  }

  apply() {
    this.camera.position.copy(this.pos);
    this.camera.lookAt(this.look);
  }
}
