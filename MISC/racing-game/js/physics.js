(function () {
  'use strict';

  class ParticleSystem {
    constructor(scene) {
      this.pool = [];
      const tex = window.GameTextures.createSmokeTexture();
      for (let i = 0; i < 120; i++) {
        const mat = new THREE.SpriteMaterial({
          map: tex,
          color: 0xdadfe6,
          transparent: true,
          opacity: 0,
          depthWrite: false,
        });
        const sprite = new THREE.Sprite(mat);
        sprite.visible = false;
        scene.add(sprite);
        this.pool.push({
          sprite,
          mat,
          vel: new THREE.Vector3(),
          life: 0,
          maxLife: 1,
          startScale: 0.7,
          endScale: 3.0,
        });
      }
      this.cursor = 0;
    }

    spawn(pos, vel, colorHex, startScale, endScale, maxLife, opacity) {
      const p = this.pool[this.cursor];
      this.cursor = (this.cursor + 1) % this.pool.length;
      p.sprite.position.copy(pos);
      p.sprite.visible = true;
      p.vel.copy(vel);
      p.mat.color.setHex(colorHex);
      p.mat.opacity = opacity;
      p.life = maxLife;
      p.maxLife = maxLife;
      p.startScale = startScale;
      p.endScale = endScale;
      p.sprite.scale.setScalar(startScale);
    }

    update(dt) {
      for (let i = 0; i < this.pool.length; i++) {
        const p = this.pool[i];
        if (p.life <= 0) continue;
        p.life -= dt;
        if (p.life <= 0) {
          p.sprite.visible = false;
          continue;
        }
        const t = 1 - p.life / p.maxLife;
        p.sprite.position.addScaledVector(p.vel, dt);
        p.vel.multiplyScalar(0.95);
        p.sprite.scale.setScalar(p.startScale + (p.endScale - p.startScale) * t);
        p.mat.opacity = (1 - t) * 0.45;
      }
    }
  }

  class SkidMarkSystem {
    constructor(scene) {
      this.maxMarks = 280;
      this.meshes = [];
      const geo = new THREE.PlaneGeometry(0.36, 1.15);
      geo.rotateX(-Math.PI / 2);
      for (let i = 0; i < this.maxMarks; i++) {
        const mat = new THREE.MeshBasicMaterial({
          color: 0x0b0c0e,
          transparent: true,
          opacity: 0,
          depthWrite: false,
        });
        const m = new THREE.Mesh(geo, mat);
        m.visible = false;
        scene.add(m);
        this.meshes.push({ mesh: m, mat, life: 0 });
      }
      this.cursor = 0;
    }

    addMark(x, y, z, yaw, alpha) {
      const item = this.meshes[this.cursor];
      this.cursor = (this.cursor + 1) % this.maxMarks;
      item.mesh.position.set(x, y + 0.04, z);
      item.mesh.rotation.y = yaw;
      item.mesh.visible = true;
      item.mat.opacity = Math.min(0.65, alpha);
      item.life = 5.5;
    }

    update(dt) {
      for (let i = 0; i < this.meshes.length; i++) {
        const item = this.meshes[i];
        if (item.life <= 0) continue;
        item.life -= dt;
        if (item.life <= 0) {
          item.mesh.visible = false;
        } else if (item.life < 1.5) {
          item.mat.opacity *= 0.96;
        }
      }
    }
  }

  class CarController {
    constructor(spec, meshBundle, options) {
      this.spec = spec;
      this.meshBundle = meshBundle;
      options = options || {};
      this.isPlayer = !!options.isPlayer;
      this.role = options.role || (this.isPlayer ? 'player' : 'parked'); // 'player' | 'parked' | 'traffic' | 'police'
      this.name = options.name || spec.name;

      this.pos = new THREE.Vector3();
      this.vel = new THREE.Vector3();
      this.vy = 0;
      this.grounded = true;
      this.airTime = 0;

      this.yaw = 0;
      this.yawRate = 0;
      this.steerAngle = 0;
      this.currentGrip = 8.2;
      this.wheelSpin = 0;
      this.pitch = 0;
      this.roll = 0;
      this.slopePitch = 0;

      this.speed = 0;
      this.speedKmh = 0;
      this.lateralSpeed = 0;
      this.isDrifting = false;
      this.driftIntensity = 0;
      this.gear = 1;
      this.rpm = 950;
      this.nitro = 100;
      this.health = 100;
      this.isBoosting = false;
      this.headlightsOn = false;
      this.backfireTimer = 0;

      // Traffic AI
      this.route = null;
      this.routePtIdx = 0;
      this.routeDir = 1;
    }

    spawnAt(x, z, yaw) {
      this.pos.set(x, 0.12, z);
      this.yaw = yaw || 0;
      this.vel.set(0, 0, 0);
      this.vy = 0;
      this.grounded = true;
      this.airTime = 0;
      this.yawRate = 0;
      this.steerAngle = 0;
      this.pitch = 0;
      this.roll = 0;
      this.slopePitch = 0;
      this.speed = 0;
      this.speedKmh = 0;
      this.lateralSpeed = 0;
      this.gear = 1;
      this.rpm = 950;
      this.nitro = 100;
      this.health = 100;
      this.syncMesh(0);
    }

    setHeadlights(on) {
      this.headlightsOn = on;
      const m = this.meshBundle.materials;
      if (m && m.headlightMat) {
        m.headlightMat.emissiveIntensity = on ? 2.6 : 1.1;
      }
      for (let i = 0; i < this.meshBundle.headSpotLights.length; i++) {
        this.meshBundle.headSpotLights[i].intensity = on ? 5.2 : 0;
      }
    }

    updatePhysics(dt, input, world, allCars, particles, skids, callbacks) {
      // Parked empty car just coasts smoothly to a stop
      if (this.role === 'parked') {
        input = { throttle: 0, brake: 0.25, steer: 0, handbrake: false, boost: false };
      }

      const topSpeedMs = (this.spec.topSpeedKmh || 315) / 3.6;
      const forwardX = Math.sin(this.yaw);
      const forwardZ = Math.cos(this.yaw);
      const rightX = -Math.cos(this.yaw);
      const rightZ = Math.sin(this.yaw);

      const vForward = this.vel.x * forwardX + this.vel.z * forwardZ;
      const vRight = this.vel.x * rightX + this.vel.z * rightZ;
      const absForward = Math.abs(vForward);

      // Smooth progressive steering curve (zero sudden snapping)
      const maxSteer = 0.48;
      const speedSteerLimit = 1 / (1 + absForward * 0.028);
      const targetSteer = input.steer * maxSteer * (0.45 + 0.55 * speedSteerLimit);
      const steerRate = input.steer !== 0 ? 6.8 : 9.5;
      this.steerAngle += (targetSteer - this.steerAngle) * Math.min(1, steerRate * dt);

      const handbrake = !!input.handbrake && absForward > 5;
      this.isBoosting = !!input.boost && this.nitro > 1.5 && input.throttle > 0 && this.grounded;

      let longAccel = 0;
      const prevGear = this.gear;

      if (this.grounded) {
        if (input.throttle > 0) {
          const speedRatio = Math.max(0, vForward / topSpeedMs);
          const torqueCurve = Math.max(0.22, 1.10 - speedRatio * 0.84);
          longAccel += input.throttle * (this.spec.accelPower || 37) * torqueCurve;
        }

        if (input.brake > 0) {
          if (vForward > 1.0) {
            longAccel -= input.brake * 42.0;
          } else if (vForward > -17.0) {
            longAccel -= input.brake * 19.0;
          }
        }

        if (handbrake) {
          longAccel -= Math.sign(vForward) * 11.0;
        }

        if (this.isBoosting) {
          longAccel += 24.0;
          this.nitro = Math.max(0, this.nitro - 26 * dt);
          this.backfireTimer = 0.12;
        } else {
          this.nitro = Math.min(100, this.nitro + (this.isDrifting ? 15.0 : 3.0) * dt);
        }
      }

      // Smooth aerodynamic & rolling drag
      const drag = 0.0028 * vForward * absForward + (input.throttle === 0 && input.brake === 0 ? 1.15 : 0.30) * vForward;
      const nextForward = vForward + (longAccel - drag) * dt;

      // Smooth lateral grip blending (no abrupt grip drop)
      const targetGrip = !this.grounded ? 0.6 : handbrake ? 2.6 : 8.4 * (this.spec.handling || 1.0);
      this.currentGrip += (targetGrip - this.currentGrip) * Math.min(1, 9.0 * dt);
      const nextRight = vRight * Math.exp(-this.currentGrip * dt);

      // Smooth yaw integration
      const steerFactor = absForward < 0.25 ? 0 : Math.min(1, absForward / 3.2);
      const dirSign = vForward >= -0.3 ? 1 : -1;
      const driftYawMult = handbrake ? 1.24 : 1.0;
      const airControl = this.grounded ? 1.0 : 0.25;
      const targetYawRate =
        this.steerAngle * 2.65 * (this.spec.handling || 1.0) * driftYawMult * steerFactor * dirSign * airControl;
      this.yawRate += (targetYawRate - this.yawRate) * Math.min(1, 11.0 * dt);
      this.yaw += this.yawRate * dt;

      const nfX = Math.sin(this.yaw);
      const nfZ = Math.cos(this.yaw);
      const nrX = -Math.cos(this.yaw);
      const nrZ = Math.sin(this.yaw);

      this.vel.x = nfX * nextForward + nrX * nextRight;
      this.vel.z = nfZ * nextForward + nrZ * nextRight;

      // Clean stop threshold when parked/idle
      if (absForward < 0.18 && Math.abs(nextRight) < 0.18 && input.throttle === 0 && input.brake === 0) {
        this.vel.x = 0;
        this.vel.z = 0;
      }

      // Integrate XZ + Vertical Gravity / Stunt Ramps
      const prevY = this.pos.y;
      const prevGroundY = world.getSurfaceHeightAt(this.pos.x, this.pos.z);
      this.pos.x += this.vel.x * dt;
      this.pos.z += this.vel.z * dt;

      const currGroundY = world.getSurfaceHeightAt(this.pos.x, this.pos.z);

      if (this.grounded) {
        // Check if driving smoothly up a ramp or dropping off ramp lip
        const stepH = currGroundY - prevGroundY;
        if (stepH < -0.35 && prevGroundY > 0.5 && absForward > 8) {
          // Launched off ramp lip!
          this.grounded = false;
          this.vy = Math.min(15.0, Math.max(3.5, absForward * 0.28));
          this.pos.y = prevY + this.vy * dt;
          this.airTime = 0;
        } else {
          this.pos.y = currGroundY;
          this.vy = 0;
          const targetSlope = -Math.atan2(stepH, Math.max(0.2, absForward * dt));
          this.slopePitch += (Math.max(-0.45, Math.min(0.45, targetSlope)) - this.slopePitch) * Math.min(1, 14 * dt);
        }
      } else {
        this.airTime += dt;
        this.vy -= 21.0 * dt;
        this.pos.y += this.vy * dt;
        this.slopePitch += (-0.08 - this.slopePitch) * Math.min(1, 4 * dt);

        if (this.pos.y <= currGroundY) {
          this.pos.y = currGroundY;
          if (this.isPlayer && this.airTime > 0.65 && callbacks && callbacks.onStuntJump) {
            callbacks.onStuntJump(this.airTime);
          }
          this.vy = 0;
          this.grounded = true;
          this.airTime = 0;
          this.pitch = 0.05; // landing suspension compression
        }
      }

      // 1. World Perimeter Boundary
      const lim = world.WORLD_LIMIT - 12;
      if (this.pos.x > lim) { this.pos.x = lim; this.vel.x *= -0.35; }
      if (this.pos.x < -lim) { this.pos.x = -lim; this.vel.x *= -0.35; }
      if (this.pos.z > lim) { this.pos.z = lim; this.vel.z *= -0.35; }
      if (this.pos.z < -lim) { this.pos.z = -lim; this.vel.z *= -0.35; }

      // 2. Exact LA Building Polygon Edge Collisions (zero invisible walls!)
      const wallImpact = world.resolveBuildingCollisions(this.pos, this.vel, 1.32);
      if (wallImpact > 4.5 && this.isPlayer) {
        this.health = Math.max(10, this.health - wallImpact * 0.55);
        if (callbacks && callbacks.onImpact) callbacks.onImpact(wallImpact);
        if (particles) {
          for (let s = 0; s < 4; s++) {
            particles.spawn(
              new THREE.Vector3(this.pos.x, this.pos.y + 0.45, this.pos.z),
              new THREE.Vector3((Math.random() - 0.5) * 8, 2 + Math.random() * 4, (Math.random() - 0.5) * 8),
              0xffaa33, 0.35, 0.08, 0.35, 0.9
            );
          }
        }
      }

      // 3. Car-to-Car Collisions
      for (let i = 0; i < allCars.length; i++) {
        const other = allCars[i];
        if (other === this) continue;
        const cdx = this.pos.x - other.pos.x;
        const cdz = this.pos.z - other.pos.z;
        const distSq = cdx * cdx + cdz * cdz;
        const minDist = 2.4;
        if (distSq < minDist * minDist && distSq > 0.0001) {
          const dist = Math.sqrt(distSq);
          const nx = cdx / dist;
          const nz = cdz / dist;
          const overlap = (minDist - dist) * 0.5;
          this.pos.x += nx * overlap;
          this.pos.z += nz * overlap;
          other.pos.x -= nx * overlap;
          other.pos.z -= nz * overlap;

          const rvx = this.vel.x - other.vel.x;
          const rvz = this.vel.z - other.vel.z;
          const relNormal = rvx * nx + rvz * nz;
          if (relNormal < 0) {
            const impulse = -relNormal * 0.72;
            this.vel.x += nx * impulse;
            this.vel.z += nz * impulse;
            other.vel.x -= nx * impulse;
            other.vel.z -= nz * impulse;
            const impact = Math.abs(relNormal);
            if (impact > 4.0 && (this.isPlayer || other.isPlayer)) {
              if (callbacks && callbacks.onImpact) callbacks.onImpact(impact);
              if (callbacks && callbacks.onTrafficHit && (other.role === 'police' || other.role === 'traffic' || this.role === 'police' || this.role === 'traffic')) {
                callbacks.onTrafficHit(other.isPlayer ? this : other, impact);
              }
            }
          }
        }
      }

      // Telemetry, Gearbox, RPM
      this.speed = this.vel.x * nfX + this.vel.z * nfZ;
      this.lateralSpeed = this.vel.x * nrX + this.vel.z * nrZ;
      this.speedKmh = Math.abs(this.speed) * 3.6;

      if (this.speed < -1.0) {
        this.gear = 0;
        this.rpm = 1400 + Math.min(4800, Math.abs(this.speed) * 260);
      } else {
        const kmh = this.speedKmh;
        const thresholds = [0, 56, 108, 162, 218, 272];
        let g = 1;
        for (let i = 1; i < thresholds.length; i++) {
          if (kmh > thresholds[i]) g = i + 1;
        }
        this.gear = g;
        if (this.gear > prevGear && prevGear >= 1) {
          this.backfireTimer = Math.max(this.backfireTimer, 0.14);
        }
        const gearBase = thresholds[g - 1];
        const gearTop = g < 6 ? thresholds[g] : (this.spec.topSpeedKmh || 320);
        const frac = Math.max(0, Math.min(1, (kmh - gearBase) / Math.max(25, gearTop - gearBase)));
        this.rpm = 1650 + frac * 6450 + (input.throttle > 0 ? 450 : 0);
      }

      const slipRatio = Math.abs(this.lateralSpeed) / Math.max(4, Math.abs(this.speed));
      this.isDrifting = this.grounded && Math.abs(this.speed) > 9 && (Math.abs(this.lateralSpeed) > 3.6 || (handbrake && slipRatio > 0.15));
      this.driftIntensity = this.isDrifting ? Math.min(1, Math.abs(this.lateralSpeed) / 14) : 0;

      if (this.isPlayer && this.isDrifting && particles && skids) {
        const rearZ = -(this.spec.wheelbase || 2.7) * 0.5;
        const halfT = (this.spec.trackWidth || 1.7) * 0.5;
        [-halfT, halfT].forEach((wx) => {
          const rx = this.pos.x + nrX * -wx + nfX * rearZ;
          const rz = this.pos.z + nrZ * -wx + nfZ * rearZ;
          if (Math.random() < 0.72) {
            skids.addMark(rx, this.pos.y, rz, this.yaw, 0.35 + this.driftIntensity * 0.3);
          }
          if (Math.random() < 0.55) {
            particles.spawn(
              new THREE.Vector3(rx, this.pos.y + 0.2, rz),
              new THREE.Vector3((Math.random() - 0.5) * 1.8, 0.9 + Math.random() * 1.4, (Math.random() - 0.5) * 1.8),
              0xe2e6ed, 0.55, 2.6 + this.driftIntensity * 1.2, 0.65, 0.38
            );
          }
        });
      }

      const targetSuspPitch =
        input.brake > 0 && this.speed > 2
          ? 0.035
          : input.throttle > 0
          ? -0.022 - (this.isBoosting ? 0.016 : 0)
          : 0;
      const targetRoll = Math.max(-0.068, Math.min(0.068, this.yawRate * 0.042));
      this.pitch += (targetSuspPitch - this.pitch) * Math.min(1, 9 * dt);
      this.roll += (targetRoll - this.roll) * Math.min(1, 9 * dt);

      const mats = this.meshBundle.materials;
      if (mats && mats.taillightMat) {
        const isBraking = input.brake > 0 && this.speed > 0.5;
        mats.taillightMat.emissiveIntensity = isBraking ? 3.2 : this.headlightsOn ? 1.4 : 0.9;
      }
      if (mats && mats.reverseMat) {
        mats.reverseMat.emissiveIntensity = this.gear === 0 ? 2.4 : 0.0;
      }

      if (this.backfireTimer > 0) this.backfireTimer -= dt;
      const showFlame = this.isBoosting || this.backfireTimer > 0;
      for (let i = 0; i < this.meshBundle.exhaustFlames.length; i++) {
        const fl = this.meshBundle.exhaustFlames[i];
        fl.visible = showFlame;
        if (showFlame) fl.scale.set(1, 1, 0.75 + Math.random() * 0.65);
      }

      this.syncMesh(dt);
    }

    syncMesh(dt) {
      const root = this.meshBundle.root;
      root.position.copy(this.pos);
      root.rotation.order = 'YXZ';
      root.rotation.y = this.yaw;
      root.rotation.x = this.slopePitch;

      const chassis = this.meshBundle.chassis;
      chassis.rotation.x = this.pitch;
      chassis.rotation.z = this.roll;

      const radius = (this.spec && this.spec.wheelRadius) || 0.36;
      this.wheelSpin += (this.speed * dt) / radius;

      const w = this.meshBundle.wheels;
      if (w.fl && w.fr && w.rl && w.rr) {
        w.fl.outerGroup.rotation.y = this.steerAngle;
        w.fr.outerGroup.rotation.y = this.steerAngle;
        w.fl.spinGroup.rotation.x = this.wheelSpin;
        w.fr.spinGroup.rotation.x = this.wheelSpin;
        w.rl.spinGroup.rotation.x = this.wheelSpin;
        w.rr.spinGroup.rotation.x = this.wheelSpin;
      }
    }

    computeTrafficInput(allCars, playerPos, playerVel, wantedLevel) {
      if (this.role === 'police' && wantedLevel > 0 && playerPos) {
        const leadX = playerPos.x + (playerVel ? playerVel.x * 0.35 : 0);
        const leadZ = playerPos.z + (playerVel ? playerVel.z * 0.35 : 0);
        const dx = leadX - this.pos.x;
        const dz = leadZ - this.pos.z;
        const desiredYaw = Math.atan2(dx, dz);
        let diff = desiredYaw - this.yaw;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        const steer = Math.max(-1, Math.min(1, diff * 1.8));
        const dist = Math.hypot(dx, dz);
        return {
          throttle: dist > 4 ? 0.95 : 0.35,
          brake: Math.abs(diff) > 1.2 && this.speed > 14 ? 0.6 : 0,
          steer,
          handbrake: false,
          boost: dist > 40 && wantedLevel >= 2,
        };
      }

      if (!this.route || !this.route.pts || this.route.pts.length < 2) {
        return { throttle: 0, brake: 0.2, steer: 0, handbrake: false, boost: false };
      }

      const pts = this.route.pts;
      const targetPt = pts[this.routePtIdx];
      const dx = targetPt[0] - this.pos.x;
      const dz = targetPt[1] - this.pos.z;
      if (dx * dx + dz * dz < 160) {
        this.routePtIdx += this.routeDir;
        if (this.routePtIdx >= pts.length) {
          this.routePtIdx = pts.length - 2;
          this.routeDir = -1;
        } else if (this.routePtIdx < 0) {
          this.routePtIdx = 1;
          this.routeDir = 1;
        }
      }

      const nextPt = pts[this.routePtIdx];
      const desiredYaw = Math.atan2(nextPt[0] - this.pos.x, nextPt[1] - this.pos.z);
      let diff = desiredYaw - this.yaw;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      const steer = Math.max(-1, Math.min(1, diff * 1.4));

      let blocked = false;
      const fwdX = Math.sin(this.yaw);
      const fwdZ = Math.cos(this.yaw);
      for (let i = 0; i < allCars.length; i++) {
        const o = allCars[i];
        if (o === this) continue;
        const vx = o.pos.x - this.pos.x;
        const vz = o.pos.z - this.pos.z;
        const d2 = vx * vx + vz * vz;
        if (d2 < 140 && vx * fwdX + vz * fwdZ > 2.0) {
          blocked = true;
          break;
        }
      }

      const targetCruiseMs = 14.5;
      return {
        throttle: blocked || this.speed > targetCruiseMs ? 0 : 0.55,
        brake: blocked && this.speed > 3 ? 0.65 : 0,
        steer,
        handbrake: false,
        boost: false,
      };
    }
  }

  window.GamePhysics = {
    ParticleSystem,
    SkidMarkSystem,
    CarController,
  };
})();
