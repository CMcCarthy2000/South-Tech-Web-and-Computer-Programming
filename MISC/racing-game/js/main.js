(function () {
  'use strict';

  const CAMERA_MODES = [
    { name: 'CHASE NEAR', dist: 6.4, height: 2.35, lookAhead: 5.5, fov: 64 },
    { name: 'CHASE FAR', dist: 9.2, height: 3.35, lookAhead: 7.0, fov: 68 },
    { name: 'HOOD CAM', dist: -0.45, height: 1.24, lookAhead: 18.0, fov: 74 },
    { name: 'BUMPER CAM', dist: -2.35, height: 0.62, lookAhead: 22.0, fov: 78 },
  ];

  // ---------- RENDERER & SCENE ----------
  const canvas = document.getElementById('game-canvas');
  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: true,
    powerPreference: 'high-performance',
  });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.outputEncoding = THREE.sRGBEncoding;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.08;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(62, window.innerWidth / window.innerHeight, 0.25, 2200);

  const hemiLight = new THREE.HemisphereLight(0xffb384, 0x2a2f3a, 1.15);
  scene.add(hemiLight);

  const sunLight = new THREE.DirectionalLight(0xffb870, 3.4);
  sunLight.castShadow = true;
  sunLight.shadow.mapSize.width = 2048;
  sunLight.shadow.mapSize.height = 2048;
  sunLight.shadow.camera.near = 10;
  sunLight.shadow.camera.far = 900;
  const dShadow = 95;
  sunLight.shadow.camera.left = -dShadow;
  sunLight.shadow.camera.right = dShadow;
  sunLight.shadow.camera.top = dShadow;
  sunLight.shadow.camera.bottom = -dShadow;
  sunLight.shadow.bias = -0.00045;
  scene.add(sunLight);
  scene.add(sunLight.target);

  const rimLight = new THREE.DirectionalLight(0x7aa6ff, 0.95);
  scene.add(rimLight);
  scene.add(rimLight.target);

  // ---------- HDR POST-PROCESSING ----------
  const CinematicGradeShader = {
    uniforms: {
      tDiffuse: { value: null },
      uExposure: { value: 1.08 },
      uBoostChroma: { value: 0.0 },
      uVignette: { value: 0.24 },
    },
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform sampler2D tDiffuse;
      uniform float uExposure;
      uniform float uBoostChroma;
      uniform float uVignette;
      varying vec2 vUv;
      vec3 acesFilm(vec3 x) {
        return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0);
      }
      void main() {
        vec2 centered = vUv - 0.5;
        float dist = length(centered);
        vec2 offset = centered * uBoostChroma * dist;
        float r = texture2D(tDiffuse, vUv + offset).r;
        float g = texture2D(tDiffuse, vUv).g;
        float b = texture2D(tDiffuse, vUv - offset).b;
        vec3 col = acesFilm(vec3(r, g, b) * uExposure);
        col = pow(col, vec3(1.0 / 2.2));
        col *= 1.0 - smoothstep(0.35, 0.95, dist) * uVignette;
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  };

  let usePostProcessing = true;
  let composer = null;
  let bloomPass = null;
  let gradePass = null;

  if (typeof THREE.EffectComposer === 'function' && typeof THREE.UnrealBloomPass === 'function') {
    const rt = new THREE.WebGLRenderTarget(
      window.innerWidth * Math.min(window.devicePixelRatio || 1, 2),
      window.innerHeight * Math.min(window.devicePixelRatio || 1, 2),
      { minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, format: THREE.RGBAFormat, type: THREE.HalfFloatType }
    );
    composer = new THREE.EffectComposer(renderer, rt);
    composer.addPass(new THREE.RenderPass(scene, camera));
    bloomPass = new THREE.UnrealBloomPass(new THREE.Vector2(window.innerWidth, window.innerHeight), 0.42, 0.65, 0.85);
    composer.addPass(bloomPass);
    gradePass = new THREE.ShaderPass(CinematicGradeShader);
    composer.addPass(gradePass);
  }

  let skyDome = null;
  let envMapTexture = null;
  const world = window.GameWorld.buildWorld(scene);
  const particles = new window.GamePhysics.ParticleSystem(scene);
  const skids = new window.GamePhysics.SkidMarkSystem(scene);
  const sound = new window.GameAudio.SoundEngine();

  // State
  let selectedCarId = 'ferrari';
  let selectedPaintHex = '#e63928';
  let selectedMode = 'freeroam'; // 'freeroam' | 'race'
  let currentTimeKey = 'sunset';
  let gameState = 'menu'; // 'menu' | 'playing' | 'paused' | 'map'
  let camIndex = 0;

  let showCarBundle = null;
  let cars = [];
  let playerCar = null;

  // GTA Gameplay State
  let playerCash = 25000;
  let wantedLevel = 0;
  let wantedCooldown = 0;
  let wantedFlashTimer = 0;
  let gpsWaypoint = null; // { x, z }
  let activeRace = null;  // { race, cpIndex, startTime }
  let bannerTimeout = 0;
  let radioToastTimer = 0;
  let radioWheelOpen = false;
  let streetCheckTimer = 0;
  let driftCashAccum = 0;

  const camPos = new THREE.Vector3();
  const camLook = new THREE.Vector3();
  let camInitialized = false;

  // Input
  const keys = {};
  window.addEventListener('keydown', (e) => {
    const code = e.code;
    keys[code] = true;
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space', 'Tab'].includes(code)) {
      e.preventDefault();
    }
    if (e.repeat) return;

    if (code === 'KeyC' && gameState === 'playing') {
      camIndex = (camIndex + 1) % CAMERA_MODES.length;
      document.getElementById('hud-cam').textContent = CAMERA_MODES[camIndex].name;
      camInitialized = false;
    } else if (code === 'KeyL' && playerCar) {
      playerCar.setHeadlights(!playerCar.headlightsOn);
    } else if (code === 'KeyT') {
      const order = ['sunset', 'night', 'noon'];
      applyTimeOfDay(order[(order.indexOf(currentTimeKey) + 1) % order.length]);
    } else if (code === 'KeyG') {
      usePostProcessing = !usePostProcessing;
      showBanner(usePostProcessing ? 'HDR BLOOM ON' : 'DIRECT RENDER', 'GRAPHICS', 1.1);
    } else if (code === 'KeyF' && gameState === 'playing') {
      raiseWanted(1, 'DISTURBING THE PEACE');
    } else if (code === 'KeyQ' && gameState === 'playing') {
      toggleRadioWheel();
    } else if (code === 'KeyM' && (gameState === 'playing' || gameState === 'map' || gameState === 'paused')) {
      if (gameState === 'map') closeFullMap();
      else openFullMap();
    } else if (code === 'KeyR' && playerCar && gameState === 'playing') {
      // Snap to nearest open-world LA road route point
      const pt = findNearestRoadPoint(playerCar.pos.x, playerCar.pos.z);
      playerCar.pos.set(pt.x, 0.12, pt.z);
      playerCar.yaw = pt.yaw;
      playerCar.vel.set(0, 0, 0);
      playerCar.speed = 0;
    } else if (code === 'Escape' || code === 'KeyP') {
      if (radioWheelOpen) { toggleRadioWheel(false); return; }
      if (gameState === 'map') closeFullMap();
      else if (gameState === 'playing') pauseGame();
      else if (gameState === 'paused') resumeGame();
    }
  });

  window.addEventListener('keyup', (e) => {
    keys[e.code] = false;
  });

  window.addEventListener('resize', () => {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
    if (composer) composer.setSize(window.innerWidth, window.innerHeight);
  });

  function findNearestRoadPoint(x, z) {
    let best = { x: -480, z: 120, yaw: 0, d2: Infinity };
    const routes = world.trafficRoutes;
    for (let i = 0; i < routes.length; i++) {
      const pts = routes[i].pts;
      for (let j = 0; j < pts.length - 1; j++) {
        const dx = x - pts[j][0];
        const dz = z - pts[j][1];
        const d2 = dx * dx + dz * dz;
        if (d2 < best.d2) {
          best = {
            x: pts[j][0],
            z: pts[j][1],
            yaw: Math.atan2(pts[j + 1][0] - pts[j][0], pts[j + 1][1] - pts[j][1]),
            d2,
          };
        }
      }
    }
    return best;
  }

  // ---------- LIGHTING / TIME OF DAY ----------
  function applyTimeOfDay(key) {
    currentTimeKey = key;
    const preset = window.GameTextures.SKY_PRESETS[key];

    if (!skyDome) {
      skyDome = new THREE.Mesh(new THREE.SphereGeometry(1650, 32, 20), window.GameTextures.createSkyDomeMaterial(preset));
      scene.add(skyDome);
    } else {
      skyDome.material.dispose();
      skyDome.material = window.GameTextures.createSkyDomeMaterial(preset);
    }

    if (envMapTexture) envMapTexture.dispose();
    envMapTexture = window.GameTextures.buildEnvironmentMap(renderer, preset);
    scene.environment = envMapTexture;

    hemiLight.color.setHex(preset.hemiSky);
    hemiLight.groundColor.setHex(preset.hemiGround);
    hemiLight.intensity = preset.hemiIntensity;

    sunLight.color.setHex(preset.sunColor);
    sunLight.intensity = preset.sunIntensity;
    rimLight.color.setHex(key === 'night' ? 0x6280ff : key === 'sunset' ? 0x7b98d9 : 0x99ccff);
    rimLight.intensity = key === 'night' ? 0.75 : 0.95;

    scene.fog = new THREE.FogExp2(preset.fogColor, preset.fogDensity);
    renderer.toneMappingExposure = preset.exposure;
    if (bloomPass) {
      bloomPass.strength = preset.bloomStrength;
      bloomPass.threshold = preset.bloomThreshold;
    }
    if (gradePass) gradePass.uniforms.uExposure.value = preset.exposure;

    world.cityRefs.facadeMaterials.forEach((m) => { m.emissiveIntensity = preset.emissiveBoost; });
    world.cityRefs.lampHeadMat.emissiveIntensity = key === 'noon' ? 0.1 : key === 'sunset' ? 1.1 : 2.2;
    world.cityRefs.lampGlowSprites.forEach((sm) => { sm.opacity = key === 'noon' ? 0.0 : key === 'sunset' ? 0.35 : 0.72; });
    world.cityRefs.starMat.opacity = preset.starsOpacity;

    cars.forEach((c) => c.setHeadlights(preset.headlightsDefault));
    if (showCarBundle && showCarBundle.materials) {
      showCarBundle.materials.headlightMat.emissiveIntensity = preset.headlightsDefault ? 2.6 : 1.2;
    }

    document.querySelectorAll('[data-time]').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.time === key);
    });
  }

  // ---------- GARAGE UI ----------
  function rebuildShowcaseCar() {
    if (showCarBundle) {
      scene.remove(showCarBundle.root);
      showCarBundle = null;
    }
    const spec = window.GameCars.CAR_SPECS.find((c) => c.id === selectedCarId) || window.GameCars.CAR_SPECS[0];
    showCarBundle = window.GameCars.buildCarMesh(spec, selectedPaintHex, { isPlayer: false });
    // Park showcase car cleanly on S Figueroa St & W 7th St in Downtown LA
    showCarBundle.root.position.set(-480, 0.12, 120);
    showCarBundle.root.rotation.y = 0.25;
    scene.add(showCarBundle.root);

    document.getElementById('selected-car-class').textContent = spec.classLabel;
    document.getElementById('stat-speed').style.width = spec.stats.speed + '%';
    document.getElementById('stat-speed-val').textContent = spec.topSpeedKmh;
    document.getElementById('stat-accel').style.width = spec.stats.accel + '%';
    document.getElementById('stat-accel-val').textContent = spec.stats.accel;
    document.getElementById('stat-handling').style.width = spec.stats.handling + '%';
    document.getElementById('stat-handling-val').textContent = spec.stats.handling;
  }

  function initGarageUI() {
    const carListEl = document.getElementById('car-list');
    window.GameCars.CAR_SPECS.forEach((spec) => {
      const btn = document.createElement('button');
      btn.className = 'car-btn' + (spec.id === selectedCarId ? ' active' : '');
      btn.innerHTML = `<div class="car-btn-name">${spec.name}</div><div class="car-btn-class">${spec.classLabel.split('•')[0]}</div>`;
      btn.addEventListener('click', () => {
        selectedCarId = spec.id;
        selectedPaintHex = spec.defaultColor;
        document.querySelectorAll('.car-btn').forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
        syncPaintSwatches();
        rebuildShowcaseCar();
      });
      carListEl.appendChild(btn);
    });

    const swatchEl = document.getElementById('paint-swatches');
    window.GameCars.PAINT_PALETTES.forEach((p) => {
      const sw = document.createElement('button');
      sw.className = 'swatch' + (p.hex.toLowerCase() === selectedPaintHex.toLowerCase() ? ' active' : '');
      sw.style.background = p.hex;
      sw.title = p.name;
      sw.dataset.hex = p.hex.toLowerCase();
      sw.addEventListener('click', () => {
        selectedPaintHex = p.hex;
        syncPaintSwatches();
        rebuildShowcaseCar();
      });
      swatchEl.appendChild(sw);
    });

    function syncPaintSwatches() {
      document.querySelectorAll('.swatch').forEach((s) => {
        s.classList.toggle('active', s.dataset.hex === selectedPaintHex.toLowerCase());
      });
    }

    document.querySelectorAll('[data-mode]').forEach((btn) => {
      btn.addEventListener('click', () => {
        selectedMode = btn.dataset.mode;
        document.querySelectorAll('[data-mode]').forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
      });
    });

    document.querySelectorAll('[data-time]').forEach((btn) => {
      btn.addEventListener('click', () => applyTimeOfDay(btn.dataset.time));
    });

    document.getElementById('btn-start-race').addEventListener('click', () => {
      sound.init();
      enterOpenWorld();
    });

    document.getElementById('btn-resume').addEventListener('click', resumeGame);
    document.getElementById('btn-open-map-pause').addEventListener('click', () => {
      document.getElementById('pause-modal').classList.add('hidden');
      openFullMap();
    });
    document.getElementById('btn-back-garage').addEventListener('click', returnToGarage);
    document.getElementById('btn-close-map').addEventListener('click', closeFullMap);
    document.getElementById('btn-clear-gps').addEventListener('click', () => {
      gpsWaypoint = null;
      document.getElementById('map-gps-status').textContent = 'GPS Waypoint cleared.';
      drawFullMap();
    });

    buildRadioWheelUI();
  }

  // ---------- RADIO WHEEL ----------
  function buildRadioWheelUI() {
    const list = document.getElementById('radio-wheel-list');
    list.innerHTML = '';
    window.GameAudio.RADIO_STATIONS.forEach((st, idx) => {
      const btn = document.createElement('button');
      btn.className = 'radio-station-btn' + (idx === sound.stationIndex ? ' active' : '');
      btn.innerHTML = `<strong>${st.name}</strong><span style="font-size:11px;color:#94a3b8;">${st.genre}</span>`;
      btn.addEventListener('click', () => {
        const chosen = sound.setStation(idx);
        showRadioToast(chosen);
        buildRadioWheelUI();
        toggleRadioWheel(false);
      });
      list.appendChild(btn);
    });
  }

  function toggleRadioWheel(force) {
    radioWheelOpen = typeof force === 'boolean' ? force : !radioWheelOpen;
    document.getElementById('radio-wheel').classList.toggle('hidden', !radioWheelOpen);
  }

  function showRadioToast(st) {
    document.getElementById('radio-toast-title').textContent = st.name;
    document.getElementById('radio-toast-sub').textContent = st.genre;
    document.getElementById('radio-toast').classList.remove('hidden');
    radioToastTimer = 2.8;
  }

  // ---------- OPEN WORLD SPAWN ----------
  function clearCars() {
    cars.forEach((c) => scene.remove(c.meshBundle.root));
    cars = [];
    playerCar = null;
  }

  function enterOpenWorld() {
    if (showCarBundle) {
      scene.remove(showCarBundle.root);
      showCarBundle = null;
    }
    clearCars();

    const preset = window.GameTextures.SKY_PRESETS[currentTimeKey];
    const spec = window.GameCars.CAR_SPECS.find((c) => c.id === selectedCarId) || window.GameCars.CAR_SPECS[0];
    const pBundle = window.GameCars.buildCarMesh(spec, selectedPaintHex, { isPlayer: true });
    scene.add(pBundle.root);

    playerCar = new window.GamePhysics.CarController(spec, pBundle, {
      isPlayer: true,
      role: 'player',
      name: spec.name,
    });
    const startPt = findNearestRoadPoint(-480, 120);
    playerCar.spawnAt(startPt.x, startPt.z, startPt.yaw);
    playerCar.setHeadlights(preset.headlightsDefault);
    cars.push(playerCar);

    // Spawn Real GLB LA Traffic (Taxis, Sedans, Luxury SUVs) + LAPD Police Cruisers along OSM routes
    const trafficModels = ['taxi', 'sedan', 'suv'];
    const routes = world.trafficRoutes;
    for (let i = 0; i < Math.min(22, routes.length); i++) {
      const r = routes[(i * 3) % routes.length];
      if (!r || r.pts.length < 2) continue;
      const isCop = i % 5 === 0;
      const glbKey = isCop ? 'police' : trafficModels[i % trafficModels.length];
      const tBundle = window.GameCars.buildTrafficCarMesh(glbKey, { isPlayer: false });
      scene.add(tBundle.root);

      const tCar = new window.GamePhysics.CarController(
        { topSpeedKmh: isCop ? 240 : 120, accelPower: isCop ? 34 : 20, handling: 1.0, wheelRadius: 0.35 },
        tBundle,
        { isPlayer: false, role: isCop ? 'police' : 'traffic', name: isCop ? 'LAPD Interceptor' : 'LA Traffic' }
      );
      const ptIdx = Math.floor(r.pts.length * 0.5);
      const pA = r.pts[ptIdx];
      const pB = r.pts[Math.min(r.pts.length - 1, ptIdx + 1)];
      const yaw = Math.atan2(pB[0] - pA[0], pB[1] - pA[1]);
      tCar.route = r;
      tCar.routePtIdx = Math.min(r.pts.length - 1, ptIdx + 1);
      tCar.spawnAt(pA[0], pA[1], yaw);
      tCar.setHeadlights(preset.headlightsDefault);
      cars.push(tCar);
    }

    document.getElementById('menu-overlay').classList.add('hidden');
    document.getElementById('pause-modal').classList.add('hidden');
    document.getElementById('hud').classList.remove('hidden');
    document.getElementById('hud-cam').textContent = CAMERA_MODES[camIndex].name;

    wantedLevel = 0;
    wantedCooldown = 0;
    activeRace = null;
    world.activeCheckpointMesh.visible = false;
    document.getElementById('hud-race-box').classList.add('hidden');
    updateWantedUI();
    showRadioToast(window.GameAudio.RADIO_STATIONS[sound.stationIndex]);

    gameState = 'playing';
    camInitialized = false;

    if (selectedMode === 'race') {
      startStreetRace(world.STREET_RACES[0]);
    } else {
      showBanner('LOS ANGELES', 'DOWNTOWN OPEN WORLD', 2.0);
    }
  }

  function startStreetRace(race) {
    activeRace = { race, cpIndex: 1, startTime: performance.now() * 0.001 };
    const cp = race.checkpoints[1];
    world.activeCheckpointMesh.position.set(cp[0], 14, cp[1]);
    world.activeCheckpointMesh.visible = true;
    document.getElementById('hud-race-box').classList.remove('hidden');
    document.getElementById('hud-race-name').textContent = race.name.toUpperCase();
    document.getElementById('hud-cp').textContent = 'CP 1/' + (race.checkpoints.length - 1);
    gpsWaypoint = { x: cp[0], z: cp[1] };
    sound.playBeep(880, 0.28);
    showBanner(race.name.toUpperCase(), 'FOLLOW CYAN CHECKPOINTS', 2.0);
    pushFeed('Started <strong>' + race.name + '</strong>! Follow the cyan beacon.');
  }

  function pushFeed(html) {
    document.getElementById('gta-feed').innerHTML = html;
  }

  function raiseWanted(starsDelta, reason) {
    const prev = wantedLevel;
    wantedLevel = Math.min(5, wantedLevel + starsDelta);
    wantedCooldown = 16.0;
    if (wantedLevel > prev) {
      sound.playBeep(660, 0.16);
      showBanner('WANTED ★ ' + wantedLevel, reason || 'LAPD IN PURSUIT', 1.6);
      pushFeed('<strong>LAPD ALERT:</strong> ' + (reason || 'Reckless driving') + ' — Evade police!');
    }
    updateWantedUI();
  }

  function updateWantedUI() {
    const el = document.getElementById('wanted-stars');
    const starEls = el.querySelectorAll('.star');
    starEls.forEach((s, i) => s.classList.toggle('active', i < wantedLevel));
    if (wantedLevel === 0) {
      el.classList.remove('flashing-red', 'flashing-blue');
    }
  }

  function showBanner(main, sub, duration) {
    document.getElementById('banner-main').textContent = main;
    document.getElementById('banner-sub').textContent = sub || '';
    document.getElementById('center-banner').classList.remove('hidden');
    bannerTimeout = duration;
  }

  function pauseGame() {
    gameState = 'paused';
    sound.updateCarAudio(playerCar, false);
    document.getElementById('pause-modal').classList.remove('hidden');
  }

  function resumeGame() {
    document.getElementById('pause-modal').classList.add('hidden');
    gameState = 'playing';
  }

  function returnToGarage() {
    document.getElementById('pause-modal').classList.add('hidden');
    document.getElementById('map-modal').classList.add('hidden');
    document.getElementById('hud').classList.add('hidden');
    document.getElementById('center-banner').classList.add('hidden');
    toggleRadioWheel(false);
    clearCars();
    sound.updateCarAudio(null, false);
    gameState = 'menu';
    rebuildShowcaseCar();
    document.getElementById('menu-overlay').classList.remove('hidden');
  }

  // ---------- FULL-SCREEN LA GPS MAP ----------
  const fullMapCanvas = document.getElementById('full-map-canvas');
  const fullMapCtx = fullMapCanvas.getContext('2d');
  const MAP_SCALE = 0.25; // maps ±1300m into canvas nicely

  function openFullMap() {
    if (gameState !== 'playing' && gameState !== 'paused') return;
    gameState = 'map';
    sound.updateCarAudio(playerCar, false);
    document.getElementById('map-modal').classList.remove('hidden');
    drawFullMap();
  }

  function closeFullMap() {
    document.getElementById('map-modal').classList.add('hidden');
    gameState = 'playing';
  }

  fullMapCanvas.addEventListener('click', (e) => {
    const rect = fullMapCanvas.getBoundingClientRect();
    const scaleX = fullMapCanvas.width / rect.width;
    const scaleY = fullMapCanvas.height / rect.height;
    const cx = (e.clientX - rect.left) * scaleX;
    const cy = (e.clientY - rect.top) * scaleY;
    const wx = (cx - fullMapCanvas.width * 0.5) / MAP_SCALE;
    const wz = (cy - fullMapCanvas.height * 0.5) / MAP_SCALE;
    gpsWaypoint = { x: wx, z: wz };
    const stName = world.getStreetAt(wx, wz);
    document.getElementById('map-gps-status').textContent = 'GPS Waypoint set near ' + stName;
    drawFullMap();
  });

  function drawFullMap() {
    const w = fullMapCanvas.width;
    const h = fullMapCanvas.height;
    const ctx = fullMapCtx;
    ctx.fillStyle = '#0c1118';
    ctx.fillRect(0, 0, w, h);

    const ox = w * 0.5;
    const oy = h * 0.5;

    // Buildings
    ctx.fillStyle = '#1b2432';
    const blds = world.mapData.buildings || [];
    for (let i = 0; i < blds.length; i++) {
      const pts = blds[i].p;
      if (!pts || pts.length < 3) continue;
      ctx.beginPath();
      for (let j = 0; j < pts.length; j++) {
        const px = ox + pts[j][0] * MAP_SCALE;
        const py = oy + pts[j][1] * MAP_SCALE;
        if (j === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fill();
    }

    // Real LA Roads
    const roads = world.mapData.roads || [];
    roads.forEach((r) => {
      if (!r.p || r.p.length < 2) return;
      ctx.beginPath();
      for (let j = 0; j < r.p.length; j++) {
        const px = ox + r.p[j][0] * MAP_SCALE;
        const py = oy + r.p[j][1] * MAP_SCALE;
        if (j === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.lineWidth = r.t === 'motorway' || r.t === 'trunk' ? 4 : r.t === 'primary' ? 2.8 : 1.6;
      ctx.strokeStyle = r.t === 'motorway' || r.t === 'trunk' ? '#f59e0b' : '#94a3b8';
      ctx.stroke();
    });

    // Street Race Triggers
    world.STREET_RACES.forEach((sr) => {
      const rx = ox + sr.trigger[0] * MAP_SCALE;
      const ry = oy + sr.trigger[1] * MAP_SCALE;
      ctx.fillStyle = '#f59e0b';
      ctx.beginPath();
      ctx.arc(rx, ry, 7, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 11px Arial';
      ctx.fillText(sr.name, rx + 10, ry + 4);
    });

    // GPS Waypoint & Magenta Line
    if (gpsWaypoint && playerCar) {
      const gx = ox + gpsWaypoint.x * MAP_SCALE;
      const gy = oy + gpsWaypoint.z * MAP_SCALE;
      const px = ox + playerCar.pos.x * MAP_SCALE;
      const py = oy + playerCar.pos.z * MAP_SCALE;
      ctx.strokeStyle = '#e879f9';
      ctx.lineWidth = 3;
      ctx.setLineDash([8, 6]);
      ctx.beginPath();
      ctx.moveTo(px, py);
      ctx.lineTo(gx, gy);
      ctx.stroke();
      ctx.setLineDash([]);

      ctx.fillStyle = '#e879f9';
      ctx.beginPath();
      ctx.arc(gx, gy, 7, 0, Math.PI * 2);
      ctx.fill();
    }

    // Player Arrow
    if (playerCar) {
      const px = ox + playerCar.pos.x * MAP_SCALE;
      const py = oy + playerCar.pos.z * MAP_SCALE;
      ctx.save();
      ctx.translate(px, py);
      // In top-down map: North (-Z) is UP (-Y), East (+X) is RIGHT (+X).
      // Car yaw=0 faces +Z (DOWN on map, angle PI); yaw=PI/2 faces +X (RIGHT, angle PI/2)
      ctx.rotate(Math.PI - playerCar.yaw);
      ctx.fillStyle = '#4ade80';
      ctx.strokeStyle = '#05120a';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(0, -10);
      ctx.lineTo(7, 8);
      ctx.lineTo(0, 4);
      ctx.lineTo(-7, 8);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }
  }

  // ---------- GTA V RECTANGULAR MINIMAP RADAR ----------
  const radarCanvas = document.getElementById('radar-canvas');
  const radarCtx = radarCanvas.getContext('2d');

  function drawRadar() {
    if (!playerCar) return;
    const w = radarCanvas.width;
    const h = radarCanvas.height;
    const cx = w * 0.5;
    const cy = h * 0.62;
    const scale = 0.42;

    radarCtx.fillStyle = '#0e141f';
    radarCtx.fillRect(0, 0, w, h);

    const fx = Math.sin(playerCar.yaw);
    const fz = Math.cos(playerCar.yaw);
    const rx = -Math.cos(playerCar.yaw);
    const rz = Math.sin(playerCar.yaw);

    function toRadar(wx, wz) {
      const dx = wx - playerCar.pos.x;
      const dz = wz - playerCar.pos.z;
      return [cx + (dx * rx + dz * rz) * scale, cy - (dx * fx + dz * fz) * scale];
    }

    // Draw nearby LA roads from OSM data
    const roads = world.mapData.roads || [];
    radarCtx.lineCap = 'round';
    for (let i = 0; i < roads.length; i++) {
      const r = roads[i];
      const pts = r.p;
      if (!pts || pts.length < 2) continue;
      // Quick bounding cull
      if (Math.abs(pts[0][0] - playerCar.pos.x) > 450 && Math.abs(pts[pts.length - 1][0] - playerCar.pos.x) > 450) continue;
      if (Math.abs(pts[0][1] - playerCar.pos.z) > 450 && Math.abs(pts[pts.length - 1][1] - playerCar.pos.z) > 450) continue;

      radarCtx.beginPath();
      for (let j = 0; j < pts.length; j++) {
        const p = toRadar(pts[j][0], pts[j][1]);
        if (j === 0) radarCtx.moveTo(p[0], p[1]);
        else radarCtx.lineTo(p[0], p[1]);
      }
      radarCtx.lineWidth = r.t === 'motorway' || r.t === 'trunk' ? 6 : 4;
      radarCtx.strokeStyle = r.t === 'motorway' || r.t === 'trunk' ? '#64748b' : '#475569';
      radarCtx.stroke();
    }

    // GPS Magenta Route Line
    if (gpsWaypoint) {
      const gp = toRadar(gpsWaypoint.x, gpsWaypoint.z);
      radarCtx.strokeStyle = '#e879f9';
      radarCtx.lineWidth = 3;
      radarCtx.beginPath();
      radarCtx.moveTo(cx, cy);
      radarCtx.lineTo(gp[0], gp[1]);
      radarCtx.stroke();

      radarCtx.fillStyle = '#e879f9';
      radarCtx.beginPath();
      radarCtx.arc(gp[0], gp[1], 4.5, 0, Math.PI * 2);
      radarCtx.fill();
    }

    // Race Triggers
    world.STREET_RACES.forEach((sr) => {
      const tp = toRadar(sr.trigger[0], sr.trigger[1]);
      radarCtx.fillStyle = '#f59e0b';
      radarCtx.fillRect(tp[0] - 4, tp[1] - 4, 8, 8);
    });

    // Traffic & Police Blips
    const copFlash = Math.floor(performance.now() / 220) % 2 === 0;
    cars.forEach((c) => {
      if (c.isPlayer) return;
      const bp = toRadar(c.pos.x, c.pos.z);
      if (bp[0] < -10 || bp[0] > w + 10 || bp[1] < -10 || bp[1] > h + 10) return;
      radarCtx.beginPath();
      if (c.role === 'police') {
        radarCtx.arc(bp[0], bp[1], wantedLevel > 0 ? 4.5 : 3.2, 0, Math.PI * 2);
        radarCtx.fillStyle = wantedLevel > 0 ? (copFlash ? '#ef4444' : '#3b82f6') : '#60a5fa';
      } else {
        radarCtx.arc(bp[0], bp[1], 2.5, 0, Math.PI * 2);
        radarCtx.fillStyle = '#cbd5e1';
      }
      radarCtx.fill();
    });

    // Player Chevron
    radarCtx.fillStyle = '#ffffff';
    radarCtx.strokeStyle = '#090b10';
    radarCtx.lineWidth = 2;
    radarCtx.beginPath();
    radarCtx.moveTo(cx, cy - 8);
    radarCtx.lineTo(cx + 6, cy + 6);
    radarCtx.lineTo(cx, cy + 2.5);
    radarCtx.lineTo(cx - 6, cy + 6);
    radarCtx.closePath();
    radarCtx.fill();
    radarCtx.stroke();
  }

  // ---------- HUD & INPUT ----------
  function readPlayerInput() {
    return {
      throttle: keys['KeyW'] || keys['ArrowUp'] ? 1 : 0,
      brake: keys['KeyS'] || keys['ArrowDown'] ? 1 : 0,
      steer: (keys['KeyA'] || keys['ArrowLeft'] ? 1 : 0) - (keys['KeyD'] || keys['ArrowRight'] ? 1 : 0),
      handbrake: !!keys['Space'],
      boost: !!(keys['ShiftLeft'] || keys['ShiftRight']),
    };
  }

  function formatTime(sec) {
    const mins = Math.floor(sec / 60);
    const rem = sec % 60;
    const s = Math.floor(rem);
    const cs = Math.floor((rem - s) * 100);
    return String(mins).padStart(2, '0') + ':' + String(s).padStart(2, '0') + '.' + String(cs).padStart(2, '0');
  }

  function updateHUD(dt) {
    if (!playerCar) return;
    document.getElementById('hud-speed').textContent = Math.round(playerCar.speedKmh);
    document.getElementById('hud-gear').textContent = playerCar.gear === 0 ? 'R' : playerCar.gear;
    const rpmPct = Math.max(8, Math.min(100, ((playerCar.rpm - 900) / 7600) * 100));
    document.getElementById('hud-rpm').style.width = rpmPct + '%';

    document.getElementById('bar-health').style.width = playerCar.health + '%';
    document.getElementById('bar-armor').style.width = Math.min(100, (playerCar.speedKmh / 330) * 100) + '%';
    document.getElementById('bar-nitro').style.width = playerCar.nitro + '%';
    document.getElementById('hud-cash').textContent = '$' + Math.floor(playerCash).toLocaleString();

    streetCheckTimer -= dt;
    if (streetCheckTimer <= 0) {
      streetCheckTimer = 0.35;
      document.getElementById('hud-street').textContent = world.getStreetAt(playerCar.pos.x, playerCar.pos.z);
    }

    if (activeRace) {
      document.getElementById('hud-race-time').textContent = formatTime(performance.now() * 0.001 - activeRace.startTime);
    }

    drawRadar();
  }

  // ---------- CAMERA ----------
  function updateCamera(dt, elapsedSec) {
    if (gameState === 'menu' && showCarBundle) {
      const target = showCarBundle.root.position;
      const ang = elapsedSec * 0.34;
      const r = 6.0;
      camera.position.set(
        target.x + Math.sin(ang) * r,
        target.y + 1.95 + Math.sin(elapsedSec * 0.6) * 0.16,
        target.z + Math.cos(ang) * r
      );
      camera.lookAt(target.x, target.y + 0.72, target.z);
      camera.fov = 52;
      camera.updateProjectionMatrix();

      const preset = window.GameTextures.SKY_PRESETS[currentTimeKey];
      sunLight.position.copy(target).add(preset.sunPos);
      sunLight.target.position.copy(target);
      rimLight.position.set(target.x - preset.sunPos.x * 0.4, target.y + 120, target.z - preset.sunPos.z * 0.4);
      rimLight.target.position.copy(target);
      return;
    }

    if (!playerCar) return;
    const cfg = CAMERA_MODES[camIndex];
    const forward = new THREE.Vector3(Math.sin(playerCar.yaw), 0, Math.cos(playerCar.yaw));
    const speedFactor = Math.min(1, playerCar.speedKmh / 290);
    const boostPull = playerCar.isBoosting ? 0.85 : 0;

    const desiredPos = new THREE.Vector3()
      .copy(playerCar.pos)
      .addScaledVector(forward, -(cfg.dist + boostPull))
      .add(new THREE.Vector3(0, cfg.height, 0));

    const desiredLook = new THREE.Vector3()
      .copy(playerCar.pos)
      .addScaledVector(forward, cfg.lookAhead)
      .add(new THREE.Vector3(0, cfg.dist < 0 ? cfg.height * 0.9 : 1.05, 0));

    if (!camInitialized) {
      camPos.copy(desiredPos);
      camLook.copy(desiredLook);
      camInitialized = true;
    } else {
      const followRate = cfg.dist < 0 ? 32 : 11.5;
      camPos.lerp(desiredPos, Math.min(1, followRate * dt));
      camLook.lerp(desiredLook, Math.min(1, (followRate + 4) * dt));
    }

    if (playerCar.isBoosting) {
      camPos.x += (Math.random() - 0.5) * 0.06;
      camPos.y += (Math.random() - 0.5) * 0.05;
    }

    camera.position.copy(camPos);
    camera.lookAt(camLook);

    const targetFov = cfg.fov + speedFactor * 9 + (playerCar.isBoosting ? 6 : 0);
    camera.fov += (targetFov - camera.fov) * Math.min(1, 8 * dt);
    camera.updateProjectionMatrix();

    const preset = window.GameTextures.SKY_PRESETS[currentTimeKey];
    sunLight.position.copy(playerCar.pos).add(preset.sunPos);
    sunLight.target.position.copy(playerCar.pos);
    rimLight.position.set(
      playerCar.pos.x - preset.sunPos.x * 0.4,
      playerCar.pos.y + 120,
      playerCar.pos.z - preset.sunPos.z * 0.4
    );
    rimLight.target.position.copy(playerCar.pos);

    if (gradePass) {
      const targetChroma = playerCar.isBoosting ? 0.012 : Math.max(0, (playerCar.speedKmh - 210) / 140) * 0.004;
      gradePass.uniforms.uBoostChroma.value +=
        (targetChroma - gradePass.uniforms.uBoostChroma.value) * Math.min(1, 8 * dt);
    }
  }

  // ---------- MAIN LOOP ----------
  let lastTime = performance.now();

  function animate(now) {
    requestAnimationFrame(animate);
    const dt = Math.min(0.05, (now - lastTime) / 1000);
    lastTime = now;
    const elapsedSec = now * 0.001;

    world.updateEnvironmentAnimation(elapsedSec);
    if (skyDome && skyDome.material.uniforms && skyDome.material.uniforms.uTime) {
      skyDome.material.uniforms.uTime.value = elapsedSec;
    }
    particles.update(dt);
    skids.update(dt);

    if (bannerTimeout > 0) {
      bannerTimeout -= dt;
      if (bannerTimeout <= 0) document.getElementById('center-banner').classList.add('hidden');
    }
    if (radioToastTimer > 0) {
      radioToastTimer -= dt;
      if (radioToastTimer <= 0) document.getElementById('radio-toast').classList.add('hidden');
    }

    if (gameState === 'playing' && playerCar) {
      const playerInput = readPlayerInput();
      let nearestCopDist = 9999;

      for (let i = 0; i < cars.length; i++) {
        const c = cars[i];
        const inp = c.isPlayer ? playerInput : c.computeTrafficInput(cars, playerCar, wantedLevel);
        c.updatePhysics(dt, inp, world, cars, particles, skids, {
          onImpact: (s) => sound.playImpact(s),
          onTrafficHit: (otherCar, s) => {
            if (otherCar.role === 'police') {
              raiseWanted(2, 'RAMMED LAPD CRUISER');
            } else if (s > 7) {
              raiseWanted(1, 'HIT AND RUN');
            }
          },
        });

        // Police siren lightbar flashing
        if (c.role === 'police') {
          const d = c.pos.distanceTo(playerCar.pos);
          if (d < nearestCopDist) nearestCopDist = d;
          if (c.meshBundle.sirenLights) {
            const flash = Math.floor(elapsedSec * 7) % 2 === 0;
            const activeSiren = wantedLevel > 0;
            c.meshBundle.sirenLights.redMat.color.setHex(activeSiren && flash ? 0xff1e2d : 0x33070b);
            c.meshBundle.sirenLights.blueMat.color.setHex(activeSiren && !flash ? 0x1e8cff : 0x081e3b);
          }
        }
      }

      // Drift Cash Bonus
      if (playerCar.isDrifting && playerCar.speedKmh > 40) {
        driftCashAccum += dt * 120;
        if (driftCashAccum >= 50) {
          playerCash += 50;
          driftCashAccum -= 50;
        }
      }

      // Wanted Stars flashing & evasion cooldown
      if (wantedLevel > 0) {
        wantedFlashTimer += dt;
        const starsEl = document.getElementById('wanted-stars');
        const isRed = Math.floor(wantedFlashTimer * 3.5) % 2 === 0;
        starsEl.classList.toggle('flashing-red', isRed);
        starsEl.classList.toggle('flashing-blue', !isRed);

        if (nearestCopDist > 165) {
          wantedCooldown -= dt;
          if (wantedCooldown <= 0) {
            wantedLevel = 0;
            updateWantedUI();
            showBanner('WANTED LOST', 'LAPD CALLED OFF PURSUIT', 1.8);
            pushFeed('You evaded the <strong>LAPD</strong>!');
          }
        } else {
          wantedCooldown = 14.0;
        }
      }

      // Open-World Street Race Trigger & Checkpoint check
      if (!activeRace) {
        world.STREET_RACES.forEach((sr) => {
          const dx = playerCar.pos.x - sr.trigger[0];
          const dz = playerCar.pos.z - sr.trigger[1];
          if (dx * dx + dz * dz < 42) {
            startStreetRace(sr);
          }
        });
      } else {
        const cps = activeRace.race.checkpoints;
        const target = cps[activeRace.cpIndex];
        const dx = playerCar.pos.x - target[0];
        const dz = playerCar.pos.z - target[1];
        if (dx * dx + dz * dz < 85) {
          sound.playBeep(740, 0.16);
          activeRace.cpIndex++;
          if (activeRace.cpIndex >= cps.length) {
            const totalTime = elapsedSec - activeRace.startTime;
            playerCash += 5000;
            world.activeCheckpointMesh.visible = false;
            document.getElementById('hud-race-box').classList.add('hidden');
            showBanner('RACE COMPLETE! +$5,000', 'TIME: ' + formatTime(totalTime), 2.8);
            pushFeed('Completed <strong>' + activeRace.race.name + '</strong> in <strong>' + formatTime(totalTime) + '</strong> (+$5,000)!');
            activeRace = null;
            gpsWaypoint = null;
          } else {
            const next = cps[activeRace.cpIndex];
            world.activeCheckpointMesh.position.set(next[0], 14, next[1]);
            gpsWaypoint = { x: next[0], z: next[1] };
            document.getElementById('hud-cp').textContent = 'CP ' + activeRace.cpIndex + '/' + (cps.length - 1);
          }
        }
      }

      sound.updateCarAudio(playerCar, true, dt, wantedLevel, nearestCopDist);
      updateHUD(dt);
    }

    updateCamera(dt, elapsedSec);
    if (usePostProcessing && composer) {
      composer.render();
    } else {
      renderer.render(scene, camera);
    }
  }

  // ---------- BOOTSTRAP ----------
  initGarageUI();
  applyTimeOfDay('sunset');
  window.GameCars.preloadRealModels(() => {
    rebuildShowcaseCar();
  });
  requestAnimationFrame(animate);
})();
