(function () {
  'use strict';

  function buildCharacterMesh(options) {
    options = options || {};
    const jacketColor = options.jacketColor || 0x1e293b;
    const shirtColor = options.shirtColor || 0xf1f5f9;
    const pantsColor = options.pantsColor || 0x1d3557;
    const skinColor = options.skinColor || 0xd9a077;
    const hairColor = options.hairColor || 0x1c140e;
    const isProtagonist = options.isProtagonist !== false;

    const root = new THREE.Group();
    const hips = new THREE.Group();
    hips.position.y = 0.92;
    root.add(hips);

    const skinMat = new THREE.MeshStandardMaterial({ color: skinColor, roughness: 0.65 });
    const jacketMat = new THREE.MeshStandardMaterial({ color: jacketColor, roughness: 0.55, metalness: 0.1 });
    const shirtMat = new THREE.MeshStandardMaterial({ color: shirtColor, roughness: 0.75 });
    const pantsMat = new THREE.MeshStandardMaterial({ color: pantsColor, roughness: 0.82 });
    const shoeMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.5 });
    const soleMat = new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.9 });
    const hairMat = new THREE.MeshStandardMaterial({ color: hairColor, roughness: 0.85 });
    const shadesMat = new THREE.MeshPhysicalMaterial({ color: 0x05070a, roughness: 0.08, clearcoat: 1.0 });

    // Torso (Jacket + Inner Tee)
    const torso = new THREE.Group();
    hips.add(torso);

    const chest = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.52, 0.25), jacketMat);
    chest.position.y = 0.28;
    chest.castShadow = true;
    torso.add(chest);

    const innerTee = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.46, 0.26), shirtMat);
    innerTee.position.set(0, 0.27, 0.01);
    torso.add(innerTee);

    const pelvis = new THREE.Mesh(new THREE.BoxGeometry(0.40, 0.16, 0.23), pantsMat);
    pelvis.position.y = -0.02;
    pelvis.castShadow = true;
    hips.add(pelvis);

    // Neck & Head
    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.075, 0.10, 10), skinMat);
    neck.position.y = 0.58;
    torso.add(neck);

    const head = new THREE.Group();
    head.position.y = 0.73;
    torso.add(head);

    const skull = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.24, 0.23), skinMat);
    skull.castShadow = true;
    head.add(skull);

    // Sculpted Hair
    const hairTop = new THREE.Mesh(new THREE.BoxGeometry(0.235, 0.08, 0.245), hairMat);
    hairTop.position.set(0, 0.11, -0.01);
    head.add(hairTop);

    const hairBack = new THREE.Mesh(new THREE.BoxGeometry(0.23, 0.16, 0.06), hairMat);
    hairBack.position.set(0, 0.03, -0.105);
    head.add(hairBack);

    if (isProtagonist) {
      // Iconic GTA Aviator Sunglasses
      const shades = new THREE.Mesh(new THREE.BoxGeometry(0.20, 0.055, 0.04), shadesMat);
      shades.position.set(0, 0.025, 0.115);
      head.add(shades);
    }

    // Articulated Arms (Shoulder -> Upper Arm -> Forearm + Hand)
    function makeArm(sideSign) {
      const shoulder = new THREE.Group();
      shoulder.position.set(sideSign * 0.29, 0.49, 0);
      torso.add(shoulder);

      const upper = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.28, 0.13), jacketMat);
      upper.position.y = -0.13;
      upper.castShadow = true;
      shoulder.add(upper);

      const elbow = new THREE.Group();
      elbow.position.y = -0.27;
      shoulder.add(elbow);

      const forearm = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.25, 0.11), jacketMat);
      forearm.position.y = -0.12;
      forearm.castShadow = true;
      elbow.add(forearm);

      const hand = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.10, 0.09), skinMat);
      hand.position.y = -0.27;
      elbow.add(hand);

      return { shoulder, elbow };
    }

    const leftArm = makeArm(1);
    const rightArm = makeArm(-1);

    // Articulated Legs (Hip -> Thigh -> Knee -> Shin -> Sneaker)
    function makeLeg(sideSign) {
      const hip = new THREE.Group();
      hip.position.set(sideSign * 0.12, -0.08, 0);
      hips.add(hip);

      const thigh = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.40, 0.18), pantsMat);
      thigh.position.y = -0.20;
      thigh.castShadow = true;
      hip.add(thigh);

      const knee = new THREE.Group();
      knee.position.y = -0.40;
      hip.add(knee);

      const shin = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.38, 0.16), pantsMat);
      shin.position.y = -0.19;
      shin.castShadow = true;
      knee.add(shin);

      const shoe = new THREE.Mesh(new THREE.BoxGeometry(0.155, 0.09, 0.26), shoeMat);
      shoe.position.set(0, -0.40, 0.045);
      shoe.castShadow = true;
      knee.add(shoe);

      const sole = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.03, 0.27), soleMat);
      sole.position.set(0, -0.44, 0.045);
      knee.add(sole);

      return { hip, knee };
    }

    const leftLeg = makeLeg(1);
    const rightLeg = makeLeg(-1);

    // Soft Ground Contact Shadow
    const shadowMat = new THREE.MeshBasicMaterial({
      color: 0x000000,
      transparent: true,
      opacity: 0.45,
      depthWrite: false,
    });
    const shadowCircle = new THREE.Mesh(new THREE.CircleGeometry(0.42, 16), shadowMat);
    shadowCircle.rotation.x = -Math.PI / 2;
    shadowCircle.position.y = 0.03;
    root.add(shadowCircle);

    return {
      root,
      hips,
      torso,
      head,
      leftArm,
      rightArm,
      leftLeg,
      rightLeg,
      shadowCircle,
    };
  }

  class PlayerOnFootController {
    constructor(rig) {
      this.rig = rig;
      this.pos = new THREE.Vector3();
      this.vel = new THREE.Vector3();
      this.yaw = 0;
      this.health = 100;
      this.grounded = true;
      this.walkCycle = 0;
      this.active = false;
    }

    spawnAt(x, y, z, yaw) {
      this.pos.set(x, y, z);
      this.vel.set(0, 0, 0);
      this.yaw = yaw || 0;
      this.grounded = true;
      this.active = true;
      this.rig.root.visible = true;
      this.syncMesh(0, 0);
    }

    hide() {
      this.active = false;
      this.rig.root.visible = false;
    }

    update(dt, input, cameraYaw, world, allCars) {
      if (!this.active) return;

      // Camera-relative movement direction
      const forwardX = Math.sin(cameraYaw);
      const forwardZ = Math.cos(cameraYaw);
      const rightX = -Math.cos(cameraYaw);
      const rightZ = Math.sin(cameraYaw);

      let moveX = forwardX * input.moveForward + rightX * input.moveRight;
      let moveZ = forwardZ * input.moveForward + rightZ * input.moveRight;
      const mag = Math.hypot(moveX, moveZ);
      const isMoving = mag > 0.05;
      const moveSpeed = input.sprint ? 9.2 : 4.6;

      if (isMoving) {
        moveX /= mag;
        moveZ /= mag;
        const targetYaw = Math.atan2(moveX, moveZ);
        let diff = targetYaw - this.yaw;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        this.yaw += diff * Math.min(1, 14 * dt);

        this.vel.x += (moveX * moveSpeed - this.vel.x) * Math.min(1, 12 * dt);
        this.vel.z += (moveZ * moveSpeed - this.vel.z) * Math.min(1, 12 * dt);
      } else {
        this.vel.x *= Math.exp(-14 * dt);
        this.vel.z *= Math.exp(-14 * dt);
      }

      // Jump & Gravity
      if (input.jump && this.grounded) {
        this.vel.y = 6.8;
        this.grounded = false;
      }
      this.vel.y -= 20.0 * dt;

      this.pos.x += this.vel.x * dt;
      this.pos.y += this.vel.y * dt;
      this.pos.z += this.vel.z * dt;

      // Ground & Ramp elevation check
      const groundY = world.getSurfaceHeightAt ? world.getSurfaceHeightAt(this.pos.x, this.pos.z) : 0.12;
      if (this.pos.y <= groundY) {
        this.pos.y = groundY;
        this.vel.y = 0;
        this.grounded = true;
      }

      // World boundary
      const lim = world.WORLD_LIMIT - 8;
      this.pos.x = Math.max(-lim, Math.min(lim, this.pos.x));
      this.pos.z = Math.max(-lim, Math.min(lim, this.pos.z));

      // Exact Building Polygon Edge Collisions
      world.resolveBuildingCollisions(this.pos, this.vel, 0.45);

      // Gentle push-out around parked/moving cars
      for (let i = 0; i < allCars.length; i++) {
        const c = allCars[i];
        const dx = this.pos.x - c.pos.x;
        const dz = this.pos.z - c.pos.z;
        const d2 = dx * dx + dz * dz;
        const minR = 1.65;
        if (d2 < minR * minR && d2 > 0.0001) {
          const d = Math.sqrt(d2);
          this.pos.x += (dx / d) * (minR - d);
          this.pos.z += (dz / d) * (minR - d);
        }
      }

      const horizSpeed = Math.hypot(this.vel.x, this.vel.z);
      this.syncMesh(dt, horizSpeed);
    }

    syncMesh(dt, horizSpeed) {
      const r = this.rig;
      r.root.position.copy(this.pos);
      r.root.rotation.y = this.yaw;

      if (!this.grounded) {
        // Jump pose
        r.leftLeg.hip.rotation.x = -0.45;
        r.leftLeg.knee.rotation.x = 0.65;
        r.rightLeg.hip.rotation.x = 0.35;
        r.rightLeg.knee.rotation.x = 0.3;
        r.leftArm.shoulder.rotation.x = -0.8;
        r.rightArm.shoulder.rotation.x = 0.4;
        return;
      }

      if (horizSpeed > 0.35) {
        const rate = horizSpeed > 6 ? 13.5 : 8.5;
        this.walkCycle += dt * rate;
        const amp = horizSpeed > 6 ? 0.85 : 0.52;
        const s = Math.sin(this.walkCycle);
        const c = Math.cos(this.walkCycle);

        r.leftLeg.hip.rotation.x = s * amp;
        r.rightLeg.hip.rotation.x = -s * amp;
        r.leftLeg.knee.rotation.x = Math.max(0, -c * 0.75);
        r.rightLeg.knee.rotation.x = Math.max(0, c * 0.75);

        r.leftArm.shoulder.rotation.x = -s * amp * 0.75;
        r.rightArm.shoulder.rotation.x = s * amp * 0.75;
        r.leftArm.elbow.rotation.x = -0.45;
        r.rightArm.elbow.rotation.x = -0.45;

        r.hips.position.y = 0.92 + Math.abs(c) * 0.05;
        r.torso.rotation.x = horizSpeed > 6 ? 0.14 : 0.05;
      } else {
        // Subtle idle breathing
        this.walkCycle += dt * 2.2;
        r.leftLeg.hip.rotation.x *= 0.82;
        r.rightLeg.hip.rotation.x *= 0.82;
        r.leftLeg.knee.rotation.x *= 0.82;
        r.rightLeg.knee.rotation.x *= 0.82;
        r.leftArm.shoulder.rotation.x = Math.sin(this.walkCycle) * 0.03;
        r.rightArm.shoulder.rotation.x = -Math.sin(this.walkCycle) * 0.03;
        r.leftArm.elbow.rotation.x = -0.15;
        r.rightArm.elbow.rotation.x = -0.15;
        r.hips.position.y = 0.92 + Math.sin(this.walkCycle) * 0.012;
        r.torso.rotation.x *= 0.85;
      }
    }
  }

  window.GamePlayer = {
    buildCharacterMesh,
    PlayerOnFootController,
  };
})();
