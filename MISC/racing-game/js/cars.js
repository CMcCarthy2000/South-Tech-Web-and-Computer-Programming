(function () {
  'use strict';

  const CAR_SPECS = [
    {
      id: 'ferrari',
      name: 'Grotti Italia 458',
      classLabel: 'SUPER • REAL GLB • V8',
      glbKey: 'ferrari',
      defaultColor: '#e63928',
      accentColor: '#15171c',
      rimStyle: 'forged',
      caliperColor: '#ff2e2e',
      topSpeedKmh: 336,
      accelPower: 39.5,
      handling: 1.08,
      driftControl: 0.94,
      mass: 1380,
      stats: { speed: 97, accel: 95, handling: 94 },
      bodyWidth: 1.96,
      bodyLength: 4.54,
      wheelbase: 2.68,
      trackWidth: 1.68,
      wheelRadius: 0.35,
      wheelWidth: 0.29,
      profile: 'supercar',
      spoiler: 'gt_wing',
      exhaust: 'quad_center',
      stripe: false,
    },
    {
      id: 'concept',
      name: 'Pegassi Zentorno GT',
      classLabel: 'HYPER • REAL GLB • V12',
      glbKey: 'concept',
      defaultColor: '#1d63dc',
      accentColor: '#15171c',
      rimStyle: 'forged',
      caliperColor: '#00d2ff',
      topSpeedKmh: 344,
      accelPower: 40.5,
      handling: 1.12,
      driftControl: 0.92,
      mass: 1340,
      stats: { speed: 99, accel: 97, handling: 95 },
      bodyWidth: 1.98,
      bodyLength: 4.58,
      wheelbase: 2.74,
      trackWidth: 1.72,
      wheelRadius: 0.36,
      wheelWidth: 0.30,
      profile: 'supercar',
      spoiler: 'gt_wing',
      exhaust: 'quad_center',
      stripe: false,
    },
    {
      id: 'dominator',
      name: 'Vapid Dominator GTX',
      classLabel: 'MUSCLE • SUPERCHARGED V8',
      glbKey: null,
      defaultColor: '#ff6d00',
      accentColor: '#f3f5f8',
      rimStyle: 'muscle',
      caliperColor: '#ffb703',
      topSpeedKmh: 308,
      accelPower: 36.5,
      handling: 0.94,
      driftControl: 1.08,
      mass: 1620,
      stats: { speed: 88, accel: 90, handling: 82 },
      bodyWidth: 1.96,
      bodyLength: 4.72,
      wheelbase: 2.82,
      trackWidth: 1.72,
      wheelRadius: 0.37,
      wheelWidth: 0.29,
      profile: 'muscle',
      spoiler: 'ducktail',
      exhaust: 'dual_wide',
      stripe: true,
    },
    {
      id: 'elegy',
      name: 'Annis Elegy RH8',
      classLabel: 'SPORTS • TWIN-TURBO AWD',
      glbKey: null,
      defaultColor: '#e8ecf1',
      accentColor: '#181b22',
      rimStyle: 'tuner',
      caliperColor: '#00d2ff',
      topSpeedKmh: 316,
      accelPower: 37.8,
      handling: 1.14,
      driftControl: 1.0,
      mass: 1460,
      stats: { speed: 91, accel: 93, handling: 96 },
      bodyWidth: 1.92,
      bodyLength: 4.58,
      wheelbase: 2.76,
      trackWidth: 1.68,
      wheelRadius: 0.35,
      wheelWidth: 0.28,
      profile: 'tuner',
      spoiler: 'carbon_wing',
      exhaust: 'dual_titanium',
      stripe: false,
    },
  ];

  const PAINT_PALETTES = [
    { name: 'Rosso Corsa', hex: '#e63928' },
    { name: 'Midnight Blue', hex: '#1d63dc' },
    { name: 'Vice Sunset', hex: '#ff6d00' },
    { name: 'Acid Lime', hex: '#8ac926' },
    { name: 'Pearl White', hex: '#e8ecf1' },
    { name: 'Graphite Matte', hex: '#2f3540' },
    { name: 'Royal Plum', hex: '#7b2cbf' },
    { name: 'Gold Metallic', hex: '#d4a017' },
  ];

  let sharedPlateTex = null;
  let sharedShadowTex = null;
  let sharedTireTex = null;
  let sharedKenneyTex = null;

  const parsedModelTemplates = {};

  function b64ToArrayBuffer(b64) {
    const bin = atob(b64);
    const len = bin.length;
    const bytes = new Uint8Array(len);
    for (let i = 0; i < len; i++) {
      bytes[i] = bin.charCodeAt(i);
    }
    return bytes.buffer;
  }

  function getKenneyTexture() {
    if (sharedKenneyTex) return sharedKenneyTex;
    const data = window.REAL_MODELS_B64 || {};
    if (data.kenneyColormapUri) {
      sharedKenneyTex = new THREE.TextureLoader().load(data.kenneyColormapUri);
      sharedKenneyTex.encoding = THREE.sRGBEncoding;
      sharedKenneyTex.flipY = false;
    }
    return sharedKenneyTex;
  }

  function preloadRealModels(onReady) {
    const data = window.REAL_MODELS_B64;
    if (!data || typeof THREE.GLTFLoader !== 'function') {
      if (onReady) onReady();
      return;
    }

    const manager = new THREE.LoadingManager();
    manager.setURLModifier((url) => {
      if (url && url.indexOf('colormap') !== -1 && data.kenneyColormapUri) {
        return data.kenneyColormapUri;
      }
      return url;
    });

    const loader = new THREE.GLTFLoader(manager);
    if (typeof THREE.DRACOLoader === 'function' && data.dracoDecoderB64) {
      const dracoLoader = new THREE.DRACOLoader(manager);
      dracoLoader.setDecoderConfig({ type: 'js' });
      const decoderJs = atob(data.dracoDecoderB64);
      dracoLoader._loadLibrary = function () {
        return Promise.resolve(decoderJs);
      };
      loader.setDRACOLoader(dracoLoader);
    }

    const keys = ['ferrari', 'concept', 'police', 'taxi', 'sedan', 'suv'];
    let pending = 0;

    keys.forEach((k) => {
      if (!data[k]) return;
      pending++;
      try {
        const ab = b64ToArrayBuffer(data[k]);
        loader.parse(
          ab,
          '',
          (gltf) => {
            parsedModelTemplates[k] = gltf.scene;
            pending--;
            if (pending === 0 && onReady) onReady();
          },
          (err) => {
            console.warn('GLB parse warning for ' + k + ':', err);
            pending--;
            if (pending === 0 && onReady) onReady();
          }
        );
      } catch (e) {
        console.warn('GLB decode warning for ' + k + ':', e);
        pending--;
        if (pending === 0 && onReady) onReady();
      }
    });

    if (pending === 0 && onReady) onReady();
  }

  function getLicensePlateTexture() {
    if (sharedPlateTex) return sharedPlateTex;
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 128;
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#f2f4f7';
    ctx.fillRect(0, 0, 256, 128);
    ctx.fillStyle = '#1b499e';
    ctx.fillRect(0, 0, 256, 32);
    ctx.fillStyle = '#f6c344';
    ctx.font = 'bold 18px Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('LOS SANTOS', 128, 22);
    ctx.fillStyle = '#162447';
    ctx.font = '900 48px Impact, Arial Black, sans-serif';
    ctx.fillText('2LA 458', 128, 96);
    ctx.strokeStyle = '#303642';
    ctx.lineWidth = 6;
    ctx.strokeRect(3, 3, 250, 122);
    sharedPlateTex = new THREE.CanvasTexture(c);
    sharedPlateTex.encoding = THREE.sRGBEncoding;
    return sharedPlateTex;
  }

  function getUnderbodyShadowTexture() {
    if (sharedShadowTex) return sharedShadowTex;
    const c = document.createElement('canvas');
    c.width = 128;
    c.height = 256;
    const ctx = c.getContext('2d');
    const grad = ctx.createRadialGradient(64, 128, 12, 64, 128, 62);
    grad.addColorStop(0, 'rgba(0,0,0,0.88)');
    grad.addColorStop(0.65, 'rgba(0,0,0,0.48)');
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 128, 256);
    sharedShadowTex = new THREE.CanvasTexture(c);
    return sharedShadowTex;
  }

  function buildFromRealGLB(glbKey, spec, paintHex, options) {
    const template = parsedModelTemplates[glbKey];
    if (!template) return null;

    options = options || {};
    const isPlayer = !!options.isPlayer;
    const isPolice = glbKey === 'police';
    const root = new THREE.Group();
    const chassis = new THREE.Group();
    root.add(chassis);

    const model = template.clone(true);

    // Measure bounding box to normalize scale & ground contact
    const box = new THREE.Box3().setFromObject(model);
    const size = box.getSize(new THREE.Vector3());
    const targetLen = spec ? spec.bodyLength : 4.4;
    const currentLen = Math.max(size.z, size.x, 0.01);
    const scaleFactor = targetLen / currentLen;
    model.scale.setScalar(scaleFactor);

    // Ensure length is along Z
    if (size.x > size.z * 1.15) {
      model.rotation.y = Math.PI / 2;
    }

    // Check wheel orientation to guarantee nose faces +Z
    const flCheck = model.getObjectByName('wheel_fl') || model.getObjectByName('WheelFrontL') || model.getObjectByName('wheel-front-left');
    const rlCheck = model.getObjectByName('wheel_rl') || model.getObjectByName('WheelRearL') || model.getObjectByName('wheel-back-left');
    if (flCheck && rlCheck) {
      model.updateMatrixWorld(true);
      const flP = new THREE.Vector3();
      const rlP = new THREE.Vector3();
      flCheck.getWorldPosition(flP);
      rlCheck.getWorldPosition(rlP);
      if (flP.z < rlP.z) {
        model.rotation.y += Math.PI;
      }
    } else if (glbKey === 'ferrari') {
      model.rotation.y = Math.PI;
    }

    model.updateMatrixWorld(true);
    const alignedBox = new THREE.Box3().setFromObject(model);
    const center = alignedBox.getCenter(new THREE.Vector3());
    model.position.x -= center.x;
    model.position.z -= center.z;
    model.position.y -= alignedBox.min.y;

    const paintColor = new THREE.Color(paintHex || (spec ? spec.defaultColor : '#e63928'));
    const isMatte = (paintHex || '').toLowerCase() === '#2f3540';

    const paintMat = new THREE.MeshPhysicalMaterial({
      color: paintColor,
      metalness: isMatte ? 0.25 : 0.65,
      roughness: isMatte ? 0.55 : 0.18,
      clearcoat: isMatte ? 0.12 : 1.0,
      clearcoatRoughness: isMatte ? 0.42 : 0.05,
      envMapIntensity: 1.55,
    });

    const headlightMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      emissive: 0xe3f4ff,
      emissiveIntensity: 1.4,
      roughness: 0.1,
    });

    const taillightMat = new THREE.MeshStandardMaterial({
      color: 0xb00014,
      emissive: 0xff1628,
      emissiveIntensity: 1.1,
      roughness: 0.15,
    });

    const reverseMat = new THREE.MeshStandardMaterial({
      color: 0xeaf0f5,
      emissive: 0xffffff,
      emissiveIntensity: 0.0,
    });

    const isKenney = glbKey === 'police' || glbKey === 'taxi' || glbKey === 'sedan' || glbKey === 'suv';
    const kenneyTex = isKenney ? getKenneyTexture() : null;

    model.traverse((obj) => {
      if (!obj.isMesh) return;
      obj.castShadow = true;
      obj.receiveShadow = true;

      if (isKenney && kenneyTex) {
        obj.material = new THREE.MeshPhysicalMaterial({
          map: kenneyTex,
          roughness: 0.32,
          metalness: 0.25,
          clearcoat: 0.75,
          clearcoatRoughness: 0.12,
          envMapIntensity: 1.25,
        });
        return;
      }

      const matName = obj.material && obj.material.name ? obj.material.name : '';
      const nodeName = obj.name || '';
      if (
        matName === 'Body_Color' ||
        matName === 'Paint 1 Carmine' ||
        matName === 'Paint 2 Carmine' ||
        nodeName === 'body'
      ) {
        obj.material = paintMat;
      } else if (matName === 'Glass_Gray' || matName === 'Glass') {
        obj.material = new THREE.MeshPhysicalMaterial({
          color: 0x0b1018,
          metalness: 0.15,
          roughness: 0.04,
          clearcoat: 1.0,
          transparent: true,
          opacity: 0.82,
          envMapIntensity: 1.8,
        });
      } else if (matName === 'Taillight_Glass' || matName === 'Brakelight') {
        obj.material = taillightMat;
      } else if (matName === 'Headlight' || matName === 'Projector_Glass' || nodeName === 'leds') {
        obj.material = headlightMat;
      } else if (obj.material && obj.material.isMeshStandardMaterial) {
        obj.material = obj.material.clone();
        obj.material.envMapIntensity = 1.35;
      }
    });

    chassis.add(model);

    // Wrap wheel nodes so physics can spin/steer them cleanly
    const wheelRefs = { fl: null, fr: null, rl: null, rr: null };
    const wheelNames = {
      fl: ['wheel_fl', 'WheelFrontL', 'wheel-front-left'],
      fr: ['wheel_fr', 'WheelFrontR', 'wheel-front-right'],
      rl: ['wheel_rl', 'WheelRearL', 'wheel-back-left'],
      rr: ['wheel_rr', 'WheelRearR', 'wheel-back-right'],
    };

    Object.keys(wheelNames).forEach((wk) => {
      let found = null;
      for (let i = 0; i < wheelNames[wk].length; i++) {
        found = model.getObjectByName(wheelNames[wk][i]);
        if (found) break;
      }
      if (found) {
        // Create clean pivot wrappers around wheel object
        const steerPivot = new THREE.Group();
        const spinPivot = new THREE.Group();
        steerPivot.position.copy(found.position);
        found.position.set(0, 0, 0);
        if (found.parent) {
          found.parent.add(steerPivot);
        }
        steerPivot.add(spinPivot);
        spinPivot.add(found);
        wheelRefs[wk] = { outerGroup: steerPivot, spinGroup: spinPivot, isGLB: true };
      } else {
        const dummy = new THREE.Group();
        wheelRefs[wk] = { outerGroup: dummy, spinGroup: dummy, isGLB: true };
      }
    });

    // Exhaust backfire flames
    const L = targetLen * 0.5;
    const flameMat = new THREE.MeshBasicMaterial({
      color: 0x62c4ff,
      transparent: true,
      opacity: 0.9,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const exhaustFlames = [];
    if (!isKenney) {
      [-0.24, 0.24].forEach((ex) => {
        const flameGeo = new THREE.ConeGeometry(0.06, 0.45, 10);
        flameGeo.rotateX(-Math.PI / 2);
        const flame = new THREE.Mesh(flameGeo, flameMat);
        flame.position.set(ex, 0.28, -L - 0.18);
        flame.visible = false;
        chassis.add(flame);
        exhaustFlames.push(flame);
      });
    }

    // Headlight SpotLights for player
    const headSpotLights = [];
    if (isPlayer) {
      [-0.56, 0.56].forEach((lx) => {
        const spot = new THREE.SpotLight(0xeef6ff, 0, 105, Math.PI * 0.24, 0.55, 1.25);
        spot.position.set(lx, 0.62, L - 0.1);
        const target = new THREE.Object3D();
        target.position.set(lx * 0.55, 0.08, L + 30);
        chassis.add(target);
        spot.target = target;
        chassis.add(spot);
        headSpotLights.push(spot);
      });
    }

    // LAPD Police Red/Blue Roof Lightbar
    let sirenLights = null;
    if (isPolice) {
      const redMat = new THREE.MeshBasicMaterial({ color: 0xff1e2d });
      const blueMat = new THREE.MeshBasicMaterial({ color: 0x1e8cff });
      const barRed = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.12, 0.22), redMat);
      barRed.position.set(0.24, 1.56, 0.05);
      const barBlue = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.12, 0.22), blueMat);
      barBlue.position.set(-0.24, 1.56, 0.05);
      chassis.add(barRed);
      chassis.add(barBlue);
      sirenLights = { redMat, blueMat };
    }

    // Underbody contact shadow
    const shadowPlane = new THREE.Mesh(
      new THREE.PlaneGeometry((spec ? spec.bodyWidth : 1.9) * 1.38, targetLen * 1.22),
      new THREE.MeshBasicMaterial({
        map: getUnderbodyShadowTexture(),
        transparent: true,
        opacity: 0.84,
        depthWrite: false,
      })
    );
    shadowPlane.rotation.x = -Math.PI / 2;
    shadowPlane.position.y = 0.035;
    root.add(shadowPlane);

    return {
      root,
      chassis,
      wheels: wheelRefs,
      materials: { paintMat, headlightMat, taillightMat, reverseMat },
      headSpotLights,
      exhaustFlames,
      sirenLights,
      isGLB: true,
    };
  }

  // ---------- PROCEDURAL FALLBACK / MUSCLE & TUNER BUILDER ----------
  function createBodyProfileShape(spec) {
    const L = spec.bodyLength * 0.5;
    const s = new THREE.Shape();

    if (spec.profile === 'supercar') {
      s.moveTo(-L + 0.08, 0.24);
      s.lineTo(L - 0.14, 0.20);
      s.quadraticCurveTo(L + 0.04, 0.25, L - 0.02, 0.42);
      s.quadraticCurveTo(L - 0.35, 0.64, 0.72, 0.76);
      s.lineTo(0.10, 1.09);
      s.quadraticCurveTo(-0.35, 1.13, -0.78, 1.02);
      s.lineTo(-L + 0.25, 0.85);
      s.lineTo(-L + 0.02, 0.78);
      s.lineTo(-L, 0.42);
      s.closePath();
    } else if (spec.profile === 'muscle') {
      s.moveTo(-L + 0.06, 0.24);
      s.lineTo(L - 0.08, 0.23);
      s.lineTo(L + 0.02, 0.58);
      s.lineTo(L - 0.08, 0.82);
      s.lineTo(0.86, 0.88);
      s.lineTo(0.32, 1.24);
      s.lineTo(-0.56, 1.24);
      s.lineTo(-L + 0.38, 0.96);
      s.lineTo(-L + 0.04, 0.92);
      s.lineTo(-L, 0.44);
      s.closePath();
    } else {
      s.moveTo(-L + 0.08, 0.23);
      s.lineTo(L - 0.10, 0.22);
      s.quadraticCurveTo(L + 0.03, 0.38, L - 0.06, 0.68);
      s.lineTo(0.84, 0.83);
      s.lineTo(0.30, 1.21);
      s.lineTo(-0.52, 1.20);
      s.lineTo(-L + 0.28, 0.92);
      s.lineTo(-L + 0.02, 0.86);
      s.lineTo(-L, 0.40);
      s.closePath();
    }
    return s;
  }

  function buildWheel(spec, isRightSide, rimMat, caliperMat, tireMat) {
    const outerGroup = new THREE.Group();
    const spinGroup = new THREE.Group();
    outerGroup.add(spinGroup);

    const r = spec.wheelRadius;
    const w = spec.wheelWidth;
    const sign = isRightSide ? -1 : 1;

    const treadGeo = new THREE.CylinderGeometry(r, r, w, 28, 1);
    treadGeo.rotateZ(Math.PI / 2);
    const tireMesh = new THREE.Mesh(treadGeo, tireMat);
    tireMesh.castShadow = true;
    spinGroup.add(tireMesh);

    const sidewallMat = new THREE.MeshStandardMaterial({ color: 0x17181c, roughness: 0.78, metalness: 0.05 });
    const ringGeo = new THREE.TorusGeometry(r * 0.79, r * 0.17, 10, 26);
    ringGeo.rotateY(Math.PI / 2);
    const swOut = new THREE.Mesh(ringGeo, sidewallMat);
    swOut.position.x = sign * (w * 0.36);
    spinGroup.add(swOut);

    const barrelGeo = new THREE.CylinderGeometry(r * 0.67, r * 0.67, w * 0.92, 24, 1, true);
    barrelGeo.rotateZ(Math.PI / 2);
    const barrelMat = new THREE.MeshStandardMaterial({ color: 0x22262e, roughness: 0.32, metalness: 0.85, side: THREE.DoubleSide });
    spinGroup.add(new THREE.Mesh(barrelGeo, barrelMat));

    const spokeCount = spec.rimStyle === 'tuner' ? 10 : spec.rimStyle === 'muscle' ? 5 : 7;
    const spokeLen = r * 0.63;
    const spokeW = spec.rimStyle === 'muscle' ? 0.055 : 0.032;
    const spokeGeo = new THREE.BoxGeometry(0.025, spokeLen, spokeW);
    for (let i = 0; i < spokeCount; i++) {
      const ang = (i / spokeCount) * Math.PI * 2;
      const spoke = new THREE.Mesh(spokeGeo, rimMat);
      spoke.position.x = sign * (w * 0.44);
      spoke.position.y = Math.cos(ang) * (spokeLen * 0.48);
      spoke.position.z = Math.sin(ang) * (spokeLen * 0.48);
      spoke.rotation.x = ang;
      spinGroup.add(spoke);
    }

    const lipGeo = new THREE.TorusGeometry(r * 0.66, 0.022, 8, 28);
    lipGeo.rotateY(Math.PI / 2);
    const lip = new THREE.Mesh(lipGeo, rimMat);
    lip.position.x = sign * (w * 0.47);
    spinGroup.add(lip);

    const hubGeo = new THREE.CylinderGeometry(r * 0.17, r * 0.19, 0.05, 16);
    hubGeo.rotateZ(Math.PI / 2);
    const hub = new THREE.Mesh(hubGeo, rimMat);
    hub.position.x = sign * (w * 0.45);
    spinGroup.add(hub);

    const rotorGeo = new THREE.CylinderGeometry(r * 0.54, r * 0.54, 0.025, 20);
    rotorGeo.rotateZ(Math.PI / 2);
    const rotorMat = new THREE.MeshStandardMaterial({ color: 0x7c8490, metalness: 0.9, roughness: 0.3 });
    const rotor = new THREE.Mesh(rotorGeo, rotorMat);
    rotor.position.x = sign * (w * 0.14);
    outerGroup.add(rotor);

    const calGeo = new THREE.BoxGeometry(0.06, r * 0.34, r * 0.22);
    const caliper = new THREE.Mesh(calGeo, caliperMat);
    caliper.position.set(sign * (w * 0.16), r * 0.22, -r * 0.32);
    outerGroup.add(caliper);

    return { outerGroup, spinGroup };
  }

  function buildProceduralCar(spec, paintHex, options) {
    options = options || {};
    const isPlayer = !!options.isPlayer;
    const root = new THREE.Group();
    const chassis = new THREE.Group();
    root.add(chassis);

    if (!sharedTireTex) {
      sharedTireTex = window.GameTextures.createTireTreadTexture();
    }

    const paintColor = new THREE.Color(paintHex || spec.defaultColor);
    const isMatte = (paintHex || '').toLowerCase() === '#2f3540';

    const paintMat = new THREE.MeshPhysicalMaterial({
      color: paintColor,
      metalness: isMatte ? 0.25 : 0.62,
      roughness: isMatte ? 0.55 : 0.20,
      clearcoat: isMatte ? 0.12 : 1.0,
      clearcoatRoughness: isMatte ? 0.45 : 0.06,
      envMapIntensity: 1.45,
    });

    const carbonMat = new THREE.MeshStandardMaterial({ color: 0x16181e, metalness: 0.35, roughness: 0.42 });
    const glassMat = new THREE.MeshPhysicalMaterial({
      color: 0x0b1018,
      metalness: 0.15,
      roughness: 0.04,
      clearcoat: 1.0,
      clearcoatRoughness: 0.02,
      transparent: true,
      opacity: 0.84,
      envMapIntensity: 1.8,
    });
    const chromeMat = new THREE.MeshStandardMaterial({ color: 0xdce2ea, metalness: 0.96, roughness: 0.12, envMapIntensity: 1.6 });
    const rimMat = new THREE.MeshStandardMaterial({
      color: spec.rimStyle === 'tuner' ? 0xd4af63 : 0xd5dbe3,
      metalness: 0.9,
      roughness: 0.18,
      envMapIntensity: 1.4,
    });
    const caliperMat = new THREE.MeshStandardMaterial({ color: new THREE.Color(spec.caliperColor), metalness: 0.4, roughness: 0.35 });
    const tireMat = new THREE.MeshStandardMaterial({ map: sharedTireTex, color: 0x202227, roughness: 0.85, metalness: 0.05 });
    const headlightMat = new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xdff2ff, emissiveIntensity: 1.4, roughness: 0.1 });
    const taillightMat = new THREE.MeshStandardMaterial({ color: 0xaa0014, emissive: 0xff1628, emissiveIntensity: 1.1, roughness: 0.15 });
    const reverseMat = new THREE.MeshStandardMaterial({ color: 0xeaf0f5, emissive: 0xffffff, emissiveIntensity: 0.0, roughness: 0.2 });

    const halfW = spec.bodyWidth * 0.5;
    const coreWidth = spec.bodyWidth - 0.24;
    const bodyShape = createBodyProfileShape(spec);
    const bodyGeo = new THREE.ExtrudeGeometry(bodyShape, {
      depth: coreWidth,
      bevelEnabled: true,
      bevelThickness: 0.11,
      bevelSize: 0.045,
      bevelSegments: 3,
      curveSegments: 14,
    });
    bodyGeo.translate(0, 0, -coreWidth * 0.5);
    bodyGeo.rotateY(Math.PI / 2);

    const bodyMesh = new THREE.Mesh(bodyGeo, paintMat);
    bodyMesh.castShadow = true;
    bodyMesh.receiveShadow = true;
    chassis.add(bodyMesh);

    const frontAxleZ = spec.wheelbase * 0.5;
    const rearAxleZ = -spec.wheelbase * 0.5;
    const flareGeo = new THREE.BoxGeometry(0.14, 0.34, spec.wheelRadius * 2.35);
    [
      [halfW - 0.05, 0.56, frontAxleZ],
      [-halfW + 0.05, 0.56, frontAxleZ],
      [halfW - 0.03, 0.60, rearAxleZ],
      [-halfW + 0.03, 0.60, rearAxleZ],
    ].forEach(([fx, fy, fz]) => {
      const flare = new THREE.Mesh(flareGeo, paintMat);
      flare.position.set(fx, fy, fz);
      flare.castShadow = true;
      chassis.add(flare);
    });

    const cabinW = spec.bodyWidth * 0.78;
    const ws = new THREE.Mesh(new THREE.BoxGeometry(cabinW, 0.03, 0.92), glassMat);
    ws.position.set(0, 1.03, 0.56);
    ws.rotation.x = 0.62;
    chassis.add(ws);

    const sideWin = new THREE.Mesh(new THREE.BoxGeometry(cabinW + 0.14, 0.28, 1.32), glassMat);
    sideWin.position.set(0, 1.04, -0.22);
    chassis.add(sideWin);

    const rg = new THREE.Mesh(new THREE.BoxGeometry(cabinW * 0.92, 0.03, 0.95), glassMat);
    rg.position.set(0, 1.04, -1.04);
    rg.rotation.x = -0.34;
    chassis.add(rg);

    if (spec.stripe) {
      const stripeMat = new THREE.MeshPhysicalMaterial({ color: new THREE.Color(spec.accentColor), roughness: 0.25, clearcoat: 0.9 });
      [-0.14, 0.14].forEach((sx) => {
        const sHood = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.02, 1.5), stripeMat);
        sHood.position.set(sx, 0.85, 1.38);
        sHood.rotation.x = 0.12;
        chassis.add(sHood);
        const sRoof = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.02, 0.95), stripeMat);
        sRoof.position.set(sx, 1.24, -0.14);
        chassis.add(sRoof);
      });
    }

    const L = spec.bodyLength * 0.5;
    const splitter = new THREE.Mesh(new THREE.BoxGeometry(spec.bodyWidth + 0.06, 0.05, 0.42), carbonMat);
    splitter.position.set(0, 0.20, L - 0.10);
    chassis.add(splitter);

    const grille = new THREE.Mesh(new THREE.BoxGeometry(spec.bodyWidth * 0.66, 0.22, 0.06), carbonMat);
    grille.position.set(0, 0.36, L - 0.02);
    chassis.add(grille);

    if (spec.profile === 'muscle') {
      const scoop = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.12, 0.85), carbonMat);
      scoop.position.set(0, 0.91, 1.34);
      chassis.add(scoop);
    } else if (spec.profile === 'tuner') {
      [-0.36, 0.36].forEach((vx) => {
        const vent = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.03, 0.42), carbonMat);
        vent.position.set(vx, 0.80, 1.28);
        vent.rotation.x = 0.15;
        chassis.add(vent);
      });
    }

    [-halfW - 0.09, halfW + 0.09].forEach((mx) => {
      const mir = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.08, 0.12), paintMat);
      mir.position.set(mx, 0.88, 0.52);
      chassis.add(mir);
    });

    const diffuser = new THREE.Mesh(new THREE.BoxGeometry(spec.bodyWidth * 0.84, 0.18, 0.24), carbonMat);
    diffuser.position.set(0, 0.27, -L + 0.05);
    chassis.add(diffuser);

    if (spec.spoiler === 'gt_wing' || spec.spoiler === 'carbon_wing') {
      const wingY = 1.14;
      const wingBlade = new THREE.Mesh(new THREE.BoxGeometry(spec.bodyWidth + 0.04, 0.045, 0.32), carbonMat);
      wingBlade.position.set(0, wingY, -L + 0.14);
      wingBlade.rotation.x = 0.10;
      wingBlade.castShadow = true;
      chassis.add(wingBlade);
      [-0.48, 0.48].forEach((px) => {
        const pylon = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.32, 0.16), carbonMat);
        pylon.position.set(px, wingY - 0.16, -L + 0.18);
        chassis.add(pylon);
      });
    } else if (spec.spoiler === 'ducktail') {
      const duck = new THREE.Mesh(new THREE.BoxGeometry(spec.bodyWidth * 0.88, 0.14, 0.18), paintMat);
      duck.position.set(0, 0.98, -L + 0.10);
      duck.rotation.x = -0.45;
      chassis.add(duck);
    }

    const flameMat = new THREE.MeshBasicMaterial({
      color: 0x62c4ff,
      transparent: true,
      opacity: 0.9,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const exhaustFlames = [];
    [-0.55, 0.55].forEach((ex) => {
      const pipeGeo = new THREE.CylinderGeometry(0.045, 0.045, 0.18, 12);
      pipeGeo.rotateX(Math.PI / 2);
      const pipe = new THREE.Mesh(pipeGeo, chromeMat);
      pipe.position.set(ex, 0.28, -L - 0.02);
      chassis.add(pipe);

      const flameGeo = new THREE.ConeGeometry(0.065, 0.48, 10);
      flameGeo.rotateX(-Math.PI / 2);
      const flame = new THREE.Mesh(flameGeo, flameMat);
      flame.position.set(ex, 0.28, -L - 0.28);
      flame.visible = false;
      chassis.add(flame);
      exhaustFlames.push(flame);
    });

    [-halfW * 0.68, halfW * 0.68].forEach((hx) => {
      const hl = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.10, 0.08), headlightMat);
      hl.position.set(hx, 0.50, L - 0.07);
      chassis.add(hl);
    });
    [-halfW * 0.62, halfW * 0.62].forEach((tx) => {
      const tl = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.10, 0.06), taillightMat);
      tl.position.set(tx, 0.68, -L + 0.01);
      chassis.add(tl);
    });
    const revLight = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.05, 0.05), reverseMat);
    revLight.position.set(0, 0.68, -L + 0.01);
    chassis.add(revLight);

    const plateMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(0.36, 0.18),
      new THREE.MeshStandardMaterial({ map: getLicensePlateTexture(), roughness: 0.35 })
    );
    plateMesh.rotation.y = Math.PI;
    plateMesh.position.set(0, 0.46, -L - 0.015);
    chassis.add(plateMesh);

    const headSpotLights = [];
    if (isPlayer) {
      [-0.56, 0.56].forEach((lx) => {
        const spot = new THREE.SpotLight(0xeef6ff, 0, 105, Math.PI * 0.24, 0.55, 1.25);
        spot.position.set(lx, 0.60, L - 0.05);
        const target = new THREE.Object3D();
        target.position.set(lx * 0.6, 0.1, L + 28);
        chassis.add(target);
        spot.target = target;
        chassis.add(spot);
        headSpotLights.push(spot);
      });
    }

    const wheelHalfTrack = spec.trackWidth * 0.5;
    const wheelY = spec.wheelRadius;
    const fl = buildWheel(spec, false, rimMat, caliperMat, tireMat);
    fl.outerGroup.position.set(wheelHalfTrack, wheelY, frontAxleZ);
    root.add(fl.outerGroup);
    const fr = buildWheel(spec, true, rimMat, caliperMat, tireMat);
    fr.outerGroup.position.set(-wheelHalfTrack, wheelY, frontAxleZ);
    root.add(fr.outerGroup);
    const rl = buildWheel(spec, false, rimMat, caliperMat, tireMat);
    rl.outerGroup.position.set(wheelHalfTrack, wheelY, rearAxleZ);
    root.add(rl.outerGroup);
    const rr = buildWheel(spec, true, rimMat, caliperMat, tireMat);
    rr.outerGroup.position.set(-wheelHalfTrack, wheelY, rearAxleZ);
    root.add(rr.outerGroup);

    const shadowPlane = new THREE.Mesh(
      new THREE.PlaneGeometry(spec.bodyWidth * 1.38, spec.bodyLength * 1.24),
      new THREE.MeshBasicMaterial({ map: getUnderbodyShadowTexture(), transparent: true, opacity: 0.82, depthWrite: false })
    );
    shadowPlane.rotation.x = -Math.PI / 2;
    shadowPlane.position.y = 0.035;
    root.add(shadowPlane);

    return {
      root,
      chassis,
      wheels: { fl, fr, rl, rr },
      materials: { paintMat, headlightMat, taillightMat, reverseMat },
      headSpotLights,
      exhaustFlames,
    };
  }

  function buildCarMesh(spec, paintHex, options) {
    if (spec && spec.glbKey && parsedModelTemplates[spec.glbKey]) {
      const glbCar = buildFromRealGLB(spec.glbKey, spec, paintHex, options);
      if (glbCar) return glbCar;
    }
    return buildProceduralCar(spec || CAR_SPECS[2], paintHex, options);
  }

  function buildTrafficCarMesh(glbKey, options) {
    const specFallback = { bodyWidth: 1.85, bodyLength: 4.35 };
    const glbCar = buildFromRealGLB(glbKey, specFallback, null, options);
    if (glbCar) return glbCar;
    return buildProceduralCar(CAR_SPECS[3], '#cbd5e1', options);
  }

  window.GameCars = {
    CAR_SPECS,
    PAINT_PALETTES,
    preloadRealModels,
    buildCarMesh,
    buildTrafficCarMesh,
  };
})();
