(function () {
  'use strict';

  const realUris = window.REAL_TEXTURE_URIS || {};
  const texLoader = new THREE.TextureLoader();

  function loadDataUriTexture(uri, options) {
    options = options || {};
    const tex = texLoader.load(uri);
    tex.wrapS = options.wrapS || THREE.RepeatWrapping;
    tex.wrapT = options.wrapT || THREE.RepeatWrapping;
    if (options.repeat) {
      tex.repeat.set(options.repeat[0], options.repeat[1]);
    }
    if (options.srgb) {
      tex.encoding = THREE.sRGBEncoding;
    }
    tex.anisotropy = options.anisotropy || 8;
    return tex;
  }

  function makeCanvas(w, h) {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    return c;
  }

  function createAsphaltTexture() {
    // Composite crisp road markings on top of real Poly Haven CC0 asphalt_02 photograph!
    const c = makeCanvas(512, 1024);
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#26282e';
    ctx.fillRect(0, 0, 512, 1024);

    const tex = new THREE.CanvasTexture(c);
    tex.wrapS = THREE.ClampToEdgeWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.encoding = THREE.sRGBEncoding;
    tex.anisotropy = 8;

    function drawRoadMarkings() {
      // Subtle worn rubber tire tracks
      const gradL = ctx.createLinearGradient(85, 0, 210, 0);
      gradL.addColorStop(0, 'rgba(10,11,14,0)');
      gradL.addColorStop(0.5, 'rgba(8,9,12,0.34)');
      gradL.addColorStop(1, 'rgba(10,11,14,0)');
      ctx.fillStyle = gradL;
      ctx.fillRect(85, 0, 125, 1024);

      const gradR = ctx.createLinearGradient(302, 0, 427, 0);
      gradR.addColorStop(0, 'rgba(10,11,14,0)');
      gradR.addColorStop(0.5, 'rgba(8,9,12,0.34)');
      gradR.addColorStop(1, 'rgba(10,11,14,0)');
      ctx.fillStyle = gradR;
      ctx.fillRect(302, 0, 125, 1024);

      // Solid white shoulder lines
      ctx.fillStyle = 'rgba(240, 243, 247, 0.88)';
      ctx.fillRect(20, 0, 10, 1024);
      ctx.fillRect(482, 0, 10, 1024);

      // Double yellow dashed centerline
      ctx.fillStyle = 'rgba(246, 194, 58, 0.92)';
      for (let y = 0; y < 1024; y += 128) {
        ctx.fillRect(247, y + 14, 6, 70);
        ctx.fillRect(259, y + 14, 6, 70);
      }
      tex.needsUpdate = true;
    }

    if (realUris.asphaltDiff) {
      const img = new Image();
      img.onload = () => {
        // Tile real 512x512 asphalt photo twice vertically for sharp highway detail
        ctx.drawImage(img, 0, 0, 512, 512);
        ctx.drawImage(img, 0, 512, 512, 512);
        // Darken slightly to rich wet-look tarmac
        ctx.fillStyle = 'rgba(10, 12, 16, 0.36)';
        ctx.fillRect(0, 0, 512, 1024);
        drawRoadMarkings();
      };
      img.src = realUris.asphaltDiff;
    } else {
      drawRoadMarkings();
    }

    return tex;
  }

  function createAsphaltNormalTexture() {
    if (realUris.asphaltNor) {
      return loadDataUriTexture(realUris.asphaltNor, {
        wrapS: THREE.ClampToEdgeWrapping,
        wrapT: THREE.RepeatWrapping,
        anisotropy: 8,
      });
    }
    return null;
  }

  function createAsphaltRoughnessTexture() {
    // Combine real Poly Haven roughness map with polished specular tire tracks
    const c = makeCanvas(512, 512);
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#b0b0b0';
    ctx.fillRect(0, 0, 512, 512);

    const tex = new THREE.CanvasTexture(c);
    tex.wrapS = THREE.ClampToEdgeWrapping;
    tex.wrapT = THREE.RepeatWrapping;

    function overlayTireSheen() {
      ctx.fillStyle = 'rgba(65, 65, 65, 0.42)';
      ctx.fillRect(92, 0, 110, 512);
      ctx.fillRect(310, 0, 110, 512);
      tex.needsUpdate = true;
    }

    if (realUris.asphaltRough) {
      const img = new Image();
      img.onload = () => {
        ctx.drawImage(img, 0, 0, 512, 512);
        overlayTireSheen();
      };
      img.src = realUris.asphaltRough;
    } else {
      overlayTireSheen();
    }
    return tex;
  }

  function createCurbTexture() {
    const c = makeCanvas(256, 512);
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#d93829';
    ctx.fillRect(0, 0, 256, 256);
    ctx.fillStyle = '#e9ecf0';
    ctx.fillRect(0, 256, 256, 256);

    const tex = new THREE.CanvasTexture(c);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.encoding = THREE.sRGBEncoding;
    tex.anisotropy = 4;

    if (realUris.concreteDiff) {
      const img = new Image();
      img.onload = () => {
        ctx.globalAlpha = 0.35;
        ctx.drawImage(img, 0, 0, 256, 256);
        ctx.drawImage(img, 0, 256, 256, 256);
        ctx.globalAlpha = 1.0;
        tex.needsUpdate = true;
      };
      img.src = realUris.concreteDiff;
    }
    return tex;
  }

  function createConcreteNormalTexture() {
    if (realUris.concreteNor) {
      return loadDataUriTexture(realUris.concreteNor, { anisotropy: 4 });
    }
    return null;
  }

  function createMetalTextures() {
    return {
      map: realUris.metalDiff ? loadDataUriTexture(realUris.metalDiff, { srgb: true, repeat: [1, 80] }) : null,
      normalMap: realUris.metalNor ? loadDataUriTexture(realUris.metalNor, { repeat: [1, 80] }) : null,
    };
  }

  function createGroundTexture() {
    if (realUris.grassDiff) {
      return loadDataUriTexture(realUris.grassDiff, {
        srgb: true,
        repeat: [55, 55],
        anisotropy: 8,
      });
    }
    const c = makeCanvas(512, 512);
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#4c5b3b';
    ctx.fillRect(0, 0, 512, 512);
    const tex = new THREE.CanvasTexture(c);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(45, 45);
    tex.encoding = THREE.sRGBEncoding;
    return tex;
  }

  function createGroundNormalTexture() {
    if (realUris.grassNor) {
      return loadDataUriTexture(realUris.grassNor, { repeat: [55, 55], anisotropy: 4 });
    }
    return null;
  }

  function createWaterNormalTexture() {
    if (realUris.waterNormals) {
      return loadDataUriTexture(realUris.waterNormals, { repeat: [18, 28], anisotropy: 4 });
    }
    return null;
  }

  function createBuildingFacade(styleIndex) {
    const w = 256;
    const h = 512;
    const baseC = makeCanvas(w, h);
    const bCtx = baseC.getContext('2d');
    const emC = makeCanvas(w, h);
    const eCtx = emC.getContext('2d');

    const palettes = [
      { wall: '#3e4652', frame: '#2a3038', winDark: '#1b2634', winLit: '#ffd894' },
      { wall: '#5c554d', frame: '#3d3832', winDark: '#1e2730', winLit: '#ffe7b3' },
      { wall: '#2e3c4f', frame: '#1f2936', winDark: '#12202e', winLit: '#9be7ff' },
      { wall: '#6b645c', frame: '#47423d', winDark: '#232830', winLit: '#ffcf86' },
    ];
    const pal = palettes[styleIndex % palettes.length];

    bCtx.fillStyle = pal.wall;
    bCtx.fillRect(0, 0, w, h);
    eCtx.fillStyle = '#000000';
    eCtx.fillRect(0, 0, w, h);

    bCtx.fillStyle = pal.frame;
    for (let y = 0; y < h; y += 32) {
      bCtx.fillRect(0, y, w, 6);
    }
    for (let x = 0; x < w; x += 32) {
      bCtx.fillRect(x, 0, 5, h);
    }

    const cols = 8;
    const rows = 16;
    for (let r = 0; r < rows; r++) {
      const floorLitBias = 0.22 + Math.random() * 0.48;
      for (let col = 0; col < cols; col++) {
        const wx = col * 32 + 7;
        const wy = r * 32 + 8;
        const ww = 20;
        const wh = 20;

        const isLit = Math.random() < floorLitBias;
        bCtx.fillStyle = isLit ? '#6f8599' : pal.winDark;
        bCtx.fillRect(wx, wy, ww, wh);

        bCtx.fillStyle = 'rgba(255,255,255,0.14)';
        bCtx.beginPath();
        bCtx.moveTo(wx, wy);
        bCtx.lineTo(wx + ww * 0.65, wy);
        bCtx.lineTo(wx, wy + wh * 0.75);
        bCtx.closePath();
        bCtx.fill();

        if (isLit) {
          eCtx.fillStyle = pal.winLit;
          eCtx.fillRect(wx + 1, wy + 1, ww - 2, wh - 2);
        }
      }
    }

    const map = new THREE.CanvasTexture(baseC);
    map.wrapS = THREE.RepeatWrapping;
    map.wrapT = THREE.RepeatWrapping;
    map.encoding = THREE.sRGBEncoding;

    const emissiveMap = new THREE.CanvasTexture(emC);
    emissiveMap.wrapS = THREE.RepeatWrapping;
    emissiveMap.wrapT = THREE.RepeatWrapping;
    emissiveMap.encoding = THREE.sRGBEncoding;

    return { map, emissiveMap };
  }

  function createBillboardTexture(variant) {
    const c = makeCanvas(512, 256);
    const ctx = c.getContext('2d');

    const designs = [
      { bg1: '#0a4a2a', bg2: '#159947', title: 'SPRUNK', sub: 'THE ESSENCE OF LIFE', accent: '#b7ff4a' },
      { bg1: '#3a0c26', bg2: '#b31b53', title: 'LS CUSTOMS', sub: 'TUNE • TURBO • PAINT', accent: '#ffd447' },
      { bg1: '#0c2340', bg2: '#1d568f', title: 'MAZE BANK', sub: 'INVEST IN LOS SANTOS', accent: '#ffffff' },
      { bg1: '#3d1c04', bg2: '#c46210', title: 'PIßWASSER', sub: 'GERMAN EXPORT LAGER', accent: '#ffe169' },
    ];
    const d = designs[variant % designs.length];

    const grad = ctx.createLinearGradient(0, 0, 512, 256);
    grad.addColorStop(0, d.bg1);
    grad.addColorStop(1, d.bg2);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 512, 256);

    ctx.strokeStyle = d.accent;
    ctx.lineWidth = 8;
    ctx.strokeRect(12, 12, 488, 232);

    ctx.fillStyle = '#ffffff';
    ctx.font = '900 66px Impact, Arial Black, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(d.title, 256, 124);

    ctx.fillStyle = d.accent;
    ctx.font = '700 24px Arial, sans-serif';
    ctx.fillText(d.sub, 256, 178);

    const tex = new THREE.CanvasTexture(c);
    tex.encoding = THREE.sRGBEncoding;
    return tex;
  }

  function createCheckeredTexture() {
    const c = makeCanvas(512, 128);
    const ctx = c.getContext('2d');
    const size = 32;
    for (let y = 0; y < 128; y += size) {
      for (let x = 0; x < 512; x += size) {
        ctx.fillStyle = ((x / size + y / size) % 2 === 0) ? '#f3f5f8' : '#14171c';
        ctx.fillRect(x, y, size, size);
      }
    }
    const tex = new THREE.CanvasTexture(c);
    tex.encoding = THREE.sRGBEncoding;
    return tex;
  }

  function createTireTreadTexture() {
    const c = makeCanvas(128, 256);
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#1b1d21';
    ctx.fillRect(0, 0, 128, 256);
    ctx.fillStyle = '#101114';
    for (let y = 0; y < 256; y += 16) {
      ctx.fillRect(14, y, 36, 7);
      ctx.fillRect(78, y + 6, 36, 7);
      ctx.fillRect(58, y, 12, 10);
    }
    const tex = new THREE.CanvasTexture(c);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(1, 5);
    return tex;
  }

  function createGlowSpriteTexture() {
    const c = makeCanvas(128, 128);
    const ctx = c.getContext('2d');
    const grad = ctx.createRadialGradient(64, 64, 2, 64, 64, 64);
    grad.addColorStop(0, 'rgba(255,255,255,1)');
    grad.addColorStop(0.25, 'rgba(255,245,215,0.75)');
    grad.addColorStop(0.6, 'rgba(255,210,140,0.22)');
    grad.addColorStop(1, 'rgba(255,190,120,0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 128, 128);
    const tex = new THREE.CanvasTexture(c);
    tex.encoding = THREE.sRGBEncoding;
    return tex;
  }

  function createSmokeTexture() {
    const c = makeCanvas(128, 128);
    const ctx = c.getContext('2d');
    const grad = ctx.createRadialGradient(64, 64, 8, 64, 64, 62);
    grad.addColorStop(0, 'rgba(235,238,242,0.75)');
    grad.addColorStop(0.55, 'rgba(200,205,215,0.35)');
    grad.addColorStop(1, 'rgba(180,185,195,0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 128, 128);
    const tex = new THREE.CanvasTexture(c);
    tex.encoding = THREE.sRGBEncoding;
    return tex;
  }

  const SKY_PRESETS = {
    sunset: {
      name: 'Golden Hour',
      topColor: 0x162247,
      midColor: 0x8e4764,
      horizonColor: 0xff9d47,
      groundBounce: 0x352520,
      sunColor: 0xffb870,
      sunIntensity: 3.4,
      sunPos: new THREE.Vector3(-420, 130, -350),
      hemiSky: 0xffb384,
      hemiGround: 0x2a2f3a,
      hemiIntensity: 1.15,
      fogColor: 0xc97b62,
      fogDensity: 0.00072,
      exposure: 1.08,
      bloomStrength: 0.42,
      bloomThreshold: 0.85,
      emissiveBoost: 0.65,
      headlightsDefault: false,
      starsOpacity: 0.18,
    },
    night: {
      name: 'Vice Night',
      topColor: 0x040712,
      midColor: 0x101836,
      horizonColor: 0x311d52,
      groundBounce: 0x070910,
      sunColor: 0x9ec0ff,
      sunIntensity: 1.1,
      sunPos: new THREE.Vector3(350, 260, -250),
      hemiSky: 0x3d528a,
      hemiGround: 0x10131c,
      hemiIntensity: 0.82,
      fogColor: 0x0e1326,
      fogDensity: 0.00088,
      exposure: 1.18,
      bloomStrength: 0.65,
      bloomThreshold: 0.72,
      emissiveBoost: 1.55,
      headlightsDefault: true,
      starsOpacity: 0.92,
    },
    noon: {
      name: 'Coastal Noon',
      topColor: 0x1868cf,
      midColor: 0x5ca6eb,
      horizonColor: 0xd0eafc,
      groundBounce: 0x4f5b4e,
      sunColor: 0xfff8ea,
      sunIntensity: 3.5,
      sunPos: new THREE.Vector3(280, 460, 180),
      hemiSky: 0xa4d7ff,
      hemiGround: 0x485046,
      hemiIntensity: 1.25,
      fogColor: 0xb7dcf7,
      fogDensity: 0.00050,
      exposure: 0.98,
      bloomStrength: 0.25,
      bloomThreshold: 0.94,
      emissiveBoost: 0.0,
      headlightsDefault: false,
      starsOpacity: 0.0,
    },
  };

  function createSkyDomeMaterial(preset) {
    return new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: {
        topColor: { value: new THREE.Color(preset.topColor) },
        midColor: { value: new THREE.Color(preset.midColor) },
        horizonColor: { value: new THREE.Color(preset.horizonColor) },
        groundColor: { value: new THREE.Color(preset.groundBounce) },
        sunDir: { value: preset.sunPos.clone().normalize() },
        sunColor: { value: new THREE.Color(preset.sunColor) },
        uTime: { value: 0 },
      },
      vertexShader: `
        varying vec3 vWorldPos;
        void main() {
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorldPos = wp.xyz;
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: `
        uniform vec3 topColor;
        uniform vec3 midColor;
        uniform vec3 horizonColor;
        uniform vec3 groundColor;
        uniform vec3 sunDir;
        uniform vec3 sunColor;
        uniform float uTime;
        varying vec3 vWorldPos;

        float hash(vec2 p) {
          return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
        }
        float noise(vec2 p) {
          vec2 i = floor(p);
          vec2 f = fract(p);
          f = f * f * (3.0 - 2.0 * f);
          return mix(
            mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),
            mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x),
            f.y
          );
        }
        float fbm(vec2 p) {
          float v = 0.0;
          float a = 0.5;
          for (int i = 0; i < 4; i++) {
            v += a * noise(p);
            p *= 2.02;
            a *= 0.5;
          }
          return v;
        }

        void main() {
          vec3 dir = normalize(vWorldPos);
          float h = dir.y;
          vec3 col;
          if (h >= 0.0) {
            float t1 = smoothstep(0.0, 0.22, h);
            float t2 = smoothstep(0.18, 0.78, h);
            col = mix(horizonColor, midColor, t1);
            col = mix(col, topColor, t2);
          } else {
            col = mix(horizonColor, groundColor, smoothstep(0.0, -0.35, h));
          }

          // Volumetric-style drifting atmospheric clouds
          if (h > 0.03) {
            vec2 cloudUv = dir.xz / (h + 0.16) * 1.4 + vec2(uTime * 0.008, uTime * 0.003);
            float c = fbm(cloudUv);
            float cloudMask = smoothstep(0.50, 0.82, c) * smoothstep(0.03, 0.28, h);
            vec3 cloudCol = mix(midColor * 1.15, sunColor * 1.05, 0.45);
            col = mix(col, cloudCol, cloudMask * 0.48);
          }

          // Mie scattering & crisp sun/moon disc
          float sunDot = max(dot(dir, normalize(sunDir)), 0.0);
          col += sunColor * pow(sunDot, 8.0) * 0.35;
          col += sunColor * pow(sunDot, 36.0) * 0.55;
          col += sunColor * pow(sunDot, 380.0) * 2.2;
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    });
  }

  function buildEnvironmentMap(renderer, preset) {
    const pmrem = new THREE.PMREMGenerator(renderer);
    pmrem.compileEquirectangularShader();

    const envScene = new THREE.Scene();
    const domeGeo = new THREE.SphereGeometry(50, 24, 16);
    const domeMat = createSkyDomeMaterial(preset);
    envScene.add(new THREE.Mesh(domeGeo, domeMat));

    const stripGeo = new THREE.CylinderGeometry(45, 45, 3, 24, 1, true);
    const stripMat = new THREE.MeshBasicMaterial({
      color: preset === SKY_PRESETS.night ? 0x6b4eff : preset.horizonColor,
      side: THREE.BackSide,
      transparent: true,
      opacity: 0.45,
    });
    const strip = new THREE.Mesh(stripGeo, stripMat);
    strip.position.y = 1.5;
    envScene.add(strip);

    const rt = pmrem.fromScene(envScene, 0.03);
    domeGeo.dispose();
    domeMat.dispose();
    stripGeo.dispose();
    stripMat.dispose();
    pmrem.dispose();
    return rt.texture;
  }

  window.GameTextures = {
    SKY_PRESETS,
    createAsphaltTexture,
    createAsphaltNormalTexture,
    createAsphaltRoughnessTexture,
    createCurbTexture,
    createConcreteNormalTexture,
    createMetalTextures,
    createGroundTexture,
    createGroundNormalTexture,
    createWaterNormalTexture,
    createBuildingFacade,
    createBillboardTexture,
    createCheckeredTexture,
    createTireTreadTexture,
    createGlowSpriteTexture,
    createSmokeTexture,
    createSkyDomeMaterial,
    buildEnvironmentMap,
  };
})();
