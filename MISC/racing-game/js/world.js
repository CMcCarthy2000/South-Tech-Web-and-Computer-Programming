(function () {
  'use strict';

  const WORLD_LIMIT = 1280;
  const CELL_SIZE = 60;

  const STREET_RACES = [
    {
      id: 'downtown_gp',
      name: 'Downtown LA Grand Prix',
      trigger: [-480, 145],
      checkpoints: [
        [-480, 145],
        [-470, -240],
        [-210, -480],
        [240, -410],
        [460, -110],
        [360, 290],
        [-110, 420],
        [-480, 145],
      ],
    },
    {
      id: 'harbor_blitz',
      name: 'I-110 Harbor Fwy Blitz',
      trigger: [-640, -40],
      checkpoints: [
        [-640, -40],
        [-610, -520],
        [-240, -760],
        [180, -640],
        [210, -180],
        [-180, 260],
        [-580, 420],
        [-640, -40],
      ],
    },
  ];

  // Stunt ramps placed on wide Downtown LA corridors
  const RAMP_DEFS = [
    { x: -495, z: 30, yaw: 0.25, width: 7.5, length: 14, height: 3.6 },
    { x: -635, z: -260, yaw: 0.1, width: 8.0, length: 15, height: 4.0 },
    { x: -120, z: -430, yaw: 1.55, width: 7.5, length: 14, height: 3.5 },
    { x: 260, z: 120, yaw: -1.4, width: 7.5, length: 14, height: 3.6 },
    { x: -40, z: 360, yaw: 2.9, width: 7.5, length: 14, height: 3.4 },
  ];

  // LS Customs / Pay'n'Spray repair bays
  const PAY_N_SPRAYS = [
    { x: -390, z: 170, name: 'LS Customs — Figueroa' },
    { x: 180, z: -180, name: 'LS Customs — Pershing Sq' },
    { x: -240, z: -560, name: 'LS Customs — Bunker Hill' },
  ];

  function getRoadWidth(type) {
    if (type === 'motorway' || type === 'trunk') return 16.0;
    if (type === 'primary') return 13.5;
    if (type === 'secondary') return 11.5;
    return 9.2;
  }

  function getRoadY(type) {
    if (type === 'motorway' || type === 'trunk') return 0.12;
    if (type === 'primary') return 0.10;
    if (type === 'secondary') return 0.08;
    return 0.06;
  }

  function addQuad(arrPos, arrNorm, arrUv, arrIdx, p0, p1, p2, p3, nx, ny, nz, u0, v0, u1, v1) {
    const base = arrPos.length / 3;
    arrPos.push(p0[0], p0[1], p0[2], p1[0], p1[1], p1[2], p2[0], p2[1], p2[2], p3[0], p3[1], p3[2]);
    for (let i = 0; i < 4; i++) arrNorm.push(nx, ny, nz);
    arrUv.push(u0, v0, u1, v0, u0, v1, u1, v1);
    arrIdx.push(base, base + 1, base + 2, base + 1, base + 3, base + 2);
  }

  function buildLARoads(scene, mapData) {
    const pos = [];
    const norm = [];
    const uv = [];
    const idx = [];

    const roadGrid = new Map();
    const trafficRoutes = [];
    const majorPoints = [];

    function insertSegmentToGrid(seg) {
      const minX = Math.floor(Math.min(seg.ax, seg.bx) / CELL_SIZE);
      const maxX = Math.floor(Math.max(seg.ax, seg.bx) / CELL_SIZE);
      const minZ = Math.floor(Math.min(seg.az, seg.bz) / CELL_SIZE);
      const maxZ = Math.floor(Math.max(seg.az, seg.bz) / CELL_SIZE);
      for (let cx = minX; cx <= maxX; cx++) {
        for (let cz = minZ; cz <= maxZ; cz++) {
          const k = cx + ',' + cz;
          if (!roadGrid.has(k)) roadGrid.set(k, []);
          roadGrid.get(k).push(seg);
        }
      }
    }

    const roads = mapData.roads || [];
    roads.forEach((road) => {
      const pts = road.p;
      if (!pts || pts.length < 2) return;
      const w = getRoadWidth(road.t);
      const hw = w * 0.5;
      const y = getRoadY(road.t);

      let totalLen = 0;
      for (let i = 0; i < pts.length - 1; i++) {
        const ax = pts[i][0];
        const az = pts[i][1];
        const bx = pts[i + 1][0];
        const bz = pts[i + 1][1];
        const dx = bx - ax;
        const dz = bz - az;
        const segLen = Math.hypot(dx, dz);
        if (segLen < 0.5) continue;

        const tx = dx / segLen;
        const tz = dz / segLen;
        const rx = -tz;
        const rz = tx;

        const pad = hw * 0.45;
        const sax = ax - tx * pad;
        const saz = az - tz * pad;
        const sbx = bx + tx * pad;
        const sbz = bz + tz * pad;

        const vStart = totalLen / 18;
        totalLen += segLen;
        const vEnd = totalLen / 18;

        addQuad(
          pos, norm, uv, idx,
          [sax - rx * hw, y, saz - rz * hw],
          [sax + rx * hw, y, saz + rz * hw],
          [sbx - rx * hw, y, sbz - rz * hw],
          [sbx + rx * hw, y, sbz + rz * hw],
          0, 1, 0,
          0, vStart, 1, vEnd
        );

        insertSegmentToGrid({ ax, az, bx, bz, name: road.n, type: road.t, width: w });

        if ((road.t === 'primary' || road.t === 'secondary') && i === 0 && majorPoints.length < 180) {
          majorPoints.push({ x: ax, z: az, rx, rz, hw });
        }
      }

      if (totalLen > 140 && (road.t === 'primary' || road.t === 'secondary' || road.t === 'trunk') && trafficRoutes.length < 75) {
        trafficRoutes.push({ name: road.n, pts, width: w });
      }
    });

    const roadGeo = new THREE.BufferGeometry();
    roadGeo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    roadGeo.setAttribute('normal', new THREE.Float32BufferAttribute(norm, 3));
    roadGeo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    roadGeo.setIndex(idx);

    const roadMat = new THREE.MeshStandardMaterial({
      map: window.GameTextures.createAsphaltTexture(),
      normalMap: window.GameTextures.createAsphaltNormalTexture(),
      normalScale: new THREE.Vector2(0.7, 0.7),
      roughnessMap: window.GameTextures.createAsphaltRoughnessTexture(),
      roughness: 0.76,
      metalness: 0.10,
      envMapIntensity: 1.25,
    });
    const roadMesh = new THREE.Mesh(roadGeo, roadMat);
    roadMesh.receiveShadow = true;
    scene.add(roadMesh);

    return { roadGrid, trafficRoutes, majorPoints };
  }

  function buildLABuildings(scene, mapData) {
    const batches = [0, 1, 2, 3].map(() => ({ pos: [], norm: [], uv: [], idx: [] }));
    const roofBatch = { pos: [], norm: [], uv: [], idx: [] };
    const neonPos = [];
    const neonIdx = [];
    const edgeGrid = new Map();
    const landmarks = [];

    function insertEdgeToGrid(edge) {
      const minC = Math.floor(Math.min(edge.ax, edge.bx) / CELL_SIZE);
      const maxC = Math.floor(Math.max(edge.ax, edge.bx) / CELL_SIZE);
      const minR = Math.floor(Math.min(edge.az, edge.bz) / CELL_SIZE);
      const maxR = Math.floor(Math.max(edge.az, edge.bz) / CELL_SIZE);
      for (let cx = minC; cx <= maxC; cx++) {
        for (let cz = minR; cz <= maxR; cz++) {
          const k = cx + ',' + cz;
          if (!edgeGrid.has(k)) edgeGrid.set(k, []);
          edgeGrid.get(k).push(edge);
        }
      }
    }

    const buildings = mapData.buildings || [];
    buildings.forEach((b, bIndex) => {
      const pts = b.p;
      if (!pts || pts.length < 4) return;
      const h = Math.max(8, Math.min(310, b.h || 18));

      let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
      for (let i = 0; i < pts.length; i++) {
        if (pts[i][0] < minX) minX = pts[i][0];
        if (pts[i][0] > maxX) maxX = pts[i][0];
        if (pts[i][1] < minZ) minZ = pts[i][1];
        if (pts[i][1] > maxZ) maxZ = pts[i][1];
      }
      if (maxX - minX < 3 || maxZ - minZ < 3) return;

      if (b.n && h > 50) {
        landmarks.push({ name: b.n, x: (minX + maxX) * 0.5, z: (minZ + maxZ) * 0.5, h });
      }

      const batch = batches[bIndex % batches.length];
      const cx = (minX + maxX) * 0.5;
      const cz = (minZ + maxZ) * 0.5;

      for (let i = 0; i < pts.length - 1; i++) {
        const ax = pts[i][0];
        const az = pts[i][1];
        const bx = pts[i + 1][0];
        const bz = pts[i + 1][1];
        const dx = bx - ax;
        const dz = bz - az;
        const len = Math.hypot(dx, dz);
        if (len < 0.4) continue;

        let nx = dz / len;
        let nz = -dx / len;
        const midX = (ax + bx) * 0.5;
        const midZ = (az + bz) * 0.5;
        if ((midX - cx) * nx + (midZ - cz) * nz < 0) {
          nx = -nx;
          nz = -nz;
        }

        // Exact polygon edge for zero invisible walls
        insertEdgeToGrid({ ax, az, bx, bz, nx, nz });

        const uSpan = Math.max(1, Math.round(len / 18));
        const vSpan = Math.max(1, Math.round(h / 28));
        addQuad(
          batch.pos, batch.norm, batch.uv, batch.idx,
          [ax, 0, az], [bx, 0, bz], [ax, h, az], [bx, h, bz],
          nx, 0, nz, 0, 0, uSpan, vSpan
        );
      }

      addQuad(
        roofBatch.pos, roofBatch.norm, roofBatch.uv, roofBatch.idx,
        [minX, h, minZ], [maxX, h, minZ], [minX, h, maxZ], [maxX, h, maxZ],
        0, 1, 0, 0, 0, 1, 1
      );

      if (h > 85) {
        const base = neonPos.length / 3;
        neonPos.push(
          minX, h - 1.2, minZ, maxX, h - 1.2, minZ, maxX, h - 1.2, maxZ, minX, h - 1.2, maxZ,
          minX, h + 0.3, minZ, maxX, h + 0.3, minZ, maxX, h + 0.3, maxZ, minX, h + 0.3, maxZ
        );
        neonIdx.push(
          base, base + 1, base + 4, base + 1, base + 5, base + 4,
          base + 1, base + 2, base + 5, base + 2, base + 6, base + 5,
          base + 2, base + 3, base + 6, base + 3, base + 7, base + 6,
          base + 3, base, base + 7, base, base + 4, base + 7
        );
      }
    });

    const facadeMaterials = [];
    batches.forEach((b, i) => {
      if (b.pos.length === 0) return;
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(b.pos, 3));
      geo.setAttribute('normal', new THREE.Float32BufferAttribute(b.norm, 3));
      geo.setAttribute('uv', new THREE.Float32BufferAttribute(b.uv, 2));
      geo.setIndex(b.idx);

      const tex = window.GameTextures.createBuildingFacade(i);
      const mat = new THREE.MeshStandardMaterial({
        map: tex.map,
        emissiveMap: tex.emissiveMap,
        emissive: new THREE.Color(0xffffff),
        emissiveIntensity: 0.65,
        roughness: 0.52,
        metalness: 0.28,
        side: THREE.DoubleSide,
      });
      facadeMaterials.push(mat);

      const mesh = new THREE.Mesh(geo, mat);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      scene.add(mesh);
    });

    if (roofBatch.pos.length > 0) {
      const rGeo = new THREE.BufferGeometry();
      rGeo.setAttribute('position', new THREE.Float32BufferAttribute(roofBatch.pos, 3));
      rGeo.setAttribute('normal', new THREE.Float32BufferAttribute(roofBatch.norm, 3));
      rGeo.setAttribute('uv', new THREE.Float32BufferAttribute(roofBatch.uv, 2));
      rGeo.setIndex(roofBatch.idx);
      const rMesh = new THREE.Mesh(rGeo, new THREE.MeshStandardMaterial({ color: 0x252930, roughness: 0.85, side: THREE.DoubleSide }));
      rMesh.receiveShadow = true;
      scene.add(rMesh);
    }

    if (neonPos.length > 0) {
      const nGeo = new THREE.BufferGeometry();
      nGeo.setAttribute('position', new THREE.Float32BufferAttribute(neonPos, 3));
      nGeo.setIndex(neonIdx);
      scene.add(new THREE.Mesh(nGeo, new THREE.MeshBasicMaterial({ color: 0x38bdf8, side: THREE.DoubleSide })));
    }

    return { facadeMaterials, edgeGrid, landmarks };
  }

  function buildStreetProps(scene, majorPoints) {
    const trunkMat = new THREE.MeshStandardMaterial({ color: 0x6e533c, roughness: 0.9 });
    const frondMat = new THREE.MeshStandardMaterial({ color: 0x2f7533, roughness: 0.65, side: THREE.DoubleSide });
    const poleMat = new THREE.MeshStandardMaterial({ color: 0x353a42, metalness: 0.75, roughness: 0.35 });
    const lampHeadMat = new THREE.MeshStandardMaterial({ color: 0xfff0cc, emissive: 0xffc978, emissiveIntensity: 1.0 });
    const glowTex = window.GameTextures.createGlowSpriteTexture();
    const lampGlowSprites = [];

    const trunkGeo = new THREE.CylinderGeometry(0.20, 0.32, 9.2, 6);
    const frondGeo = new THREE.ConeGeometry(0.92, 4.4, 4);
    frondGeo.scale(1.0, 1.0, 0.14);
    frondGeo.rotateX(Math.PI * 0.42);
    const poleGeo = new THREE.CylinderGeometry(0.10, 0.15, 7.0, 6);
    const bulbGeo = new THREE.BoxGeometry(0.55, 0.12, 0.30);

    majorPoints.forEach((mp, idx) => {
      const side = idx % 2 === 0 ? 1 : -1;
      const px = mp.x + mp.rx * side * (mp.hw + 1.4);
      const pz = mp.z + mp.rz * side * (mp.hw + 1.4);

      if (idx % 2 === 0) {
        const lamp = new THREE.Group();
        lamp.position.set(px, 0, pz);
        const pole = new THREE.Mesh(poleGeo, poleMat);
        pole.position.y = 3.5;
        lamp.add(pole);
        const bulb = new THREE.Mesh(bulbGeo, lampHeadMat);
        bulb.position.y = 6.95;
        lamp.add(bulb);
        const sm = new THREE.SpriteMaterial({
          map: glowTex,
          color: 0xffcf87,
          transparent: true,
          opacity: 0.4,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        });
        const sp = new THREE.Sprite(sm);
        sp.position.y = 6.8;
        sp.scale.set(6, 6, 1);
        lamp.add(sp);
        lampGlowSprites.push(sm);
        scene.add(lamp);
      } else {
        const palm = new THREE.Group();
        palm.position.set(px, 0, pz);
        const trunk = new THREE.Mesh(trunkGeo, trunkMat);
        trunk.position.y = 4.6;
        palm.add(trunk);
        const crown = new THREE.Group();
        crown.position.y = 9.0;
        for (let f = 0; f < 6; f++) {
          const ang = (f / 6) * Math.PI * 2;
          const fr = new THREE.Mesh(frondGeo, frondMat);
          fr.rotation.y = ang;
          fr.position.set(Math.sin(ang) * 1.8, -0.3, Math.cos(ang) * 1.8);
          crown.add(fr);
        }
        palm.add(crown);
        scene.add(palm);
      }
    });

    // Starfield
    const starCount = 700;
    const starPos = new Float32Array(starCount * 3);
    for (let i = 0; i < starCount; i++) {
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.random() * Math.PI * 0.42;
      const r = 1350;
      starPos[i * 3] = r * Math.sin(phi) * Math.cos(theta);
      starPos[i * 3 + 1] = r * Math.cos(phi) + 40;
      starPos[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);
    }
    const starGeo = new THREE.BufferGeometry();
    starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
    const starMat = new THREE.PointsMaterial({ color: 0xe6efff, size: 3.5, transparent: true, opacity: 0.15, fog: false });
    scene.add(new THREE.Points(starGeo, starMat));

    return { lampHeadMat, lampGlowSprites, starMat };
  }

  function buildStuntRampsAndPickups(scene, trafficRoutes) {
    // 1. Stunt Ramps
    const rampMat = new THREE.MeshStandardMaterial({
      color: 0xf59e0b,
      emissive: 0x451a03,
      roughness: 0.45,
      metalness: 0.35,
    });
    const ramps = [];

    RAMP_DEFS.forEach((def) => {
      const shape = new THREE.Shape();
      shape.moveTo(-def.length * 0.5, 0);
      shape.lineTo(def.length * 0.5, 0);
      shape.lineTo(def.length * 0.5, def.height);
      shape.closePath();

      const geo = new THREE.ExtrudeGeometry(shape, { depth: def.width, bevelEnabled: false });
      geo.translate(0, 0, -def.width * 0.5);
      geo.rotateY(Math.PI / 2);
      const mesh = new THREE.Mesh(geo, rampMat);
      mesh.position.set(def.x, 0.1, def.z);
      mesh.rotation.y = def.yaw;
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      scene.add(mesh);

      ramps.push({
        x: def.x,
        z: def.z,
        yaw: def.yaw,
        hw: def.width * 0.5,
        hl: def.length * 0.5,
        height: def.height,
        fwdX: Math.sin(def.yaw),
        fwdZ: Math.cos(def.yaw),
        rightX: -Math.cos(def.yaw),
        rightZ: Math.sin(def.yaw),
      });
    });

    // 2. LS Customs Pay'n'Spray Repair Bays
    const repairBays = [];
    PAY_N_SPRAYS.forEach((bay) => {
      const ring = new THREE.Mesh(
        new THREE.CylinderGeometry(4.8, 4.8, 12, 24, 1, true),
        new THREE.MeshBasicMaterial({
          color: 0x4ade80,
          transparent: true,
          opacity: 0.30,
          side: THREE.DoubleSide,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        })
      );
      ring.position.set(bay.x, 6, bay.z);
      scene.add(ring);
      repairBays.push({ x: bay.x, z: bay.z, name: bay.name, mesh: ring, cooldown: 0 });
    });

    // 3. Collectible Cash Stashes scattered along LA streets
    const cashPickups = [];
    const cashGeo = new THREE.BoxGeometry(0.95, 0.65, 0.35);
    const cashMat = new THREE.MeshStandardMaterial({
      color: 0x22c55e,
      emissive: 0x16a34a,
      emissiveIntensity: 0.9,
      roughness: 0.3,
    });
    for (let i = 0; i < Math.min(18, trafficRoutes.length); i++) {
      const r = trafficRoutes[(i * 4) % trafficRoutes.length];
      if (!r || r.pts.length < 2) continue;
      const p = r.pts[Math.floor(r.pts.length * 0.4)];
      const m = new THREE.Mesh(cashGeo, cashMat);
      m.position.set(p[0], 1.1, p[1]);
      scene.add(m);
      cashPickups.push({ x: p[0], z: p[1], mesh: m, collected: false, respawn: 0 });
    }

    return { ramps, repairBays, cashPickups };
  }

  function buildWorld(scene) {
    const mapData = window.LA_MAP_DATA || { roads: [], buildings: [] };

    const groundGeo = new THREE.PlaneGeometry(3400, 3400);
    groundGeo.rotateX(-Math.PI / 2);
    const groundMat = new THREE.MeshStandardMaterial({
      map: window.GameTextures.createGroundTexture(),
      normalMap: window.GameTextures.createGroundNormalTexture(),
      color: 0x555b58,
      roughness: 0.9,
      metalness: 0.05,
    });
    const ground = new THREE.Mesh(groundGeo, groundMat);
    ground.receiveShadow = true;
    scene.add(ground);

    const { roadGrid, trafficRoutes, majorPoints } = buildLARoads(scene, mapData);
    const { facadeMaterials, edgeGrid, landmarks } = buildLABuildings(scene, mapData);
    const propRefs = buildStreetProps(scene, majorPoints);
    const { ramps, repairBays, cashPickups } = buildStuntRampsAndPickups(scene, trafficRoutes);

    const raceTriggers = [];
    STREET_RACES.forEach((race) => {
      const ring = new THREE.Mesh(
        new THREE.CylinderGeometry(5.5, 5.5, 22, 24, 1, true),
        new THREE.MeshBasicMaterial({
          color: 0xf59e0b,
          transparent: true,
          opacity: 0.34,
          side: THREE.DoubleSide,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        })
      );
      ring.position.set(race.trigger[0], 11, race.trigger[1]);
      scene.add(ring);
      raceTriggers.push({ race, mesh: ring });
    });

    const activeCheckpointMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(6.8, 6.8, 28, 28, 1, true),
      new THREE.MeshBasicMaterial({
        color: 0x22d3ee,
        transparent: true,
        opacity: 0.48,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    activeCheckpointMesh.visible = false;
    scene.add(activeCheckpointMesh);

    function getStreetAt(x, z) {
      const cx = Math.floor(x / CELL_SIZE);
      const cz = Math.floor(z / CELL_SIZE);
      let bestName = 'Downtown Los Angeles';
      let bestDistSq = 1600;
      for (let ox = -1; ox <= 1; ox++) {
        for (let oz = -1; oz <= 1; oz++) {
          const list = roadGrid.get((cx + ox) + ',' + (cz + oz));
          if (!list) continue;
          for (let i = 0; i < list.length; i++) {
            const s = list[i];
            const vx = s.bx - s.ax;
            const vz = s.bz - s.az;
            const len2 = vx * vx + vz * vz;
            if (len2 < 0.01) continue;
            const t = Math.max(0, Math.min(1, ((x - s.ax) * vx + (z - s.az) * vz) / len2));
            const px = s.ax + vx * t;
            const pz = s.az + vz * t;
            const d2 = (x - px) * (x - px) + (z - pz) * (z - pz);
            if (d2 < bestDistSq) {
              bestDistSq = d2;
              bestName = s.name;
            }
          }
        }
      }
      return bestName;
    }

    function getSurfaceHeightAt(x, z) {
      let h = 0.12;
      for (let i = 0; i < ramps.length; i++) {
        const r = ramps[i];
        const dx = x - r.x;
        const dz = z - r.z;
        const localFwd = dx * r.fwdX + dz * r.fwdZ;
        const localRight = dx * r.rightX + dz * r.rightZ;
        if (Math.abs(localRight) <= r.hw && localFwd >= -r.hl && localFwd <= r.hl) {
          const frac = (localFwd + r.hl) / (r.hl * 2);
          const rampH = 0.10 + frac * r.height;
          if (rampH > h) h = rampH;
        }
      }
      return h;
    }

    function resolveBuildingCollisions(pos, vel, radius) {
      const cx = Math.floor(pos.x / CELL_SIZE);
      const cz = Math.floor(pos.z / CELL_SIZE);
      let maxImpact = 0;

      for (let ox = -1; ox <= 1; ox++) {
        for (let oz = -1; oz <= 1; oz++) {
          const list = edgeGrid.get((cx + ox) + ',' + (cz + oz));
          if (!list) continue;
          for (let i = 0; i < list.length; i++) {
            const e = list[i];
            const vx = e.bx - e.ax;
            const vz = e.bz - e.az;
            const len2 = vx * vx + vz * vz;
            if (len2 < 0.01) continue;
            const t = Math.max(0, Math.min(1, ((pos.x - e.ax) * vx + (pos.z - e.az) * vz) / len2));
            const closestX = e.ax + vx * t;
            const closestZ = e.az + vz * t;
            const dx = pos.x - closestX;
            const dz = pos.z - closestZ;
            const d2 = dx * dx + dz * dz;
            if (d2 < radius * radius && d2 > 0.00001) {
              const d = Math.sqrt(d2);
              const nx = dx / d;
              const nz = dz / d;
              pos.x += nx * (radius - d);
              pos.z += nz * (radius - d);
              const vn = vel.x * nx + vel.z * nz;
              if (vn < 0) {
                const imp = Math.abs(vn);
                if (imp > maxImpact) maxImpact = imp;
                // Smooth slide along building wall rather than sticky bounce
                vel.x -= nx * vn * 1.12;
                vel.z -= nz * vn * 1.12;
                vel.multiplyScalar(0.92);
              }
            }
          }
        }
      }
      return maxImpact;
    }

    function updateEnvironmentAnimation(timeSec, dt) {
      raceTriggers.forEach((rt, i) => {
        rt.mesh.rotation.y = timeSec * 1.1 + i;
      });
      repairBays.forEach((rb, i) => {
        rb.mesh.rotation.y = -timeSec * 0.9 + i;
        if (rb.cooldown > 0) rb.cooldown -= dt || 0.016;
      });
      cashPickups.forEach((cp) => {
        if (!cp.collected) {
          cp.mesh.rotation.y = timeSec * 2.2;
          cp.mesh.position.y = 1.1 + Math.sin(timeSec * 3.0) * 0.2;
        } else {
          cp.respawn -= dt || 0.016;
          if (cp.respawn <= 0) {
            cp.collected = false;
            cp.mesh.visible = true;
          }
        }
      });
      if (activeCheckpointMesh.visible) {
        activeCheckpointMesh.rotation.y = -timeSec * 1.6;
      }
    }

    return {
      WORLD_LIMIT,
      STREET_RACES,
      PAY_N_SPRAYS,
      mapData,
      trafficRoutes,
      landmarks,
      ramps,
      repairBays,
      cashPickups,
      raceTriggers,
      activeCheckpointMesh,
      cityRefs: {
        facadeMaterials,
        lampHeadMat: propRefs.lampHeadMat,
        lampGlowSprites: propRefs.lampGlowSprites,
        starMat: propRefs.starMat,
      },
      getStreetAt,
      getSurfaceHeightAt,
      resolveBuildingCollisions,
      updateEnvironmentAnimation,
    };
  }

  window.GameWorld = {
    buildWorld,
    STREET_RACES,
    WORLD_LIMIT,
  };
})();
