import * as THREE_NS from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { clone as cloneSkeleton } from 'three/addons/utils/SkeletonUtils.js';
import { createWizardChessAudio } from './wizardChessAudio.js';

/** @type {any} */
const THREE = THREE_NS;
const SkeletonUtils = { clone: cloneSkeleton };

export function initWizardChess() {
  const soundEngine = createWizardChessAudio();

  // =========================================================================
  // Constants & Board Coordinates
  // =========================================================================
  const PIECE_TYPES = ['pawn', 'rook', 'knight', 'bishop', 'queen', 'king'];
  const PIECE_VALUES = { pawn: 100, knight: 320, bishop: 330, rook: 500, queen: 900, king: 20000 };
  const BOARD_SQ_SIZE = 0.34;
  const BOARD_SURFACE_Y = 0.775;

  function boardToWorld(r, c) {
    return new THREE.Vector3(
      (c - 3.5) * BOARD_SQ_SIZE,
      BOARD_SURFACE_Y,
      (r - 3.5) * BOARD_SQ_SIZE
    );
  }

  function easeInOutCubic(x) {
    return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
  }

  // =========================================================================
  // Scene, Camera, Renderer, and Cathedral Lighting
  // =========================================================================
  const container =
    document.getElementById('chess-canvas-container') ||
    document.getElementById('viewport-container');
  if (!container) return;
  container.innerHTML = '';

  const isAutomatedTest = Boolean(
    navigator.webdriver || new URLSearchParams(window.location.search).get('autotest') === '1'
  );
  const renderer = new THREE.WebGLRenderer({
    antialias: true,
    powerPreference: 'high-performance',
    preserveDrawingBuffer: isAutomatedTest
  });
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.shadowMap.autoUpdate = false;
  renderer.shadowMap.needsUpdate = true;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.24;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  container.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x070a12);
  scene.fog = new THREE.FogExp2(0x080b14, 0.015);

  function createCathedralPMREMEnvironment(glRenderer) {
    const pmremGen = new THREE.PMREMGenerator(glRenderer);
    pmremGen.compileEquirectangularShader();
    const envScene = new THREE.Scene();
    envScene.background = new THREE.Color(0x161412);
    const boxGeo = new THREE.BoxGeometry(1, 1, 1);
    const addPanel = (colorHex, intensity, pos, scl) => {
      const mat = new THREE.MeshBasicMaterial({
        color: new THREE.Color(colorHex).multiplyScalar(intensity)
      });
      const m = new THREE.Mesh(boxGeo, mat);
      m.position.fromArray(pos);
      m.scale.fromArray(scl);
      envScene.add(m);
    };
    addPanel(0xdce6f7, 2.4, [0, 9.5, -12.0], [10.0, 2.0, 1.5]);
    addPanel(0xffe0b5, 2.2, [0, 9.5, 12.0], [10.0, 2.0, 1.5]);
    addPanel(0xd4deee, 1.8, [-9.0, 6.5, 0.0], [1.2, 4.5, 16.0]);
    addPanel(0xd4deee, 1.8, [9.0, 6.5, 0.0], [1.2, 4.5, 16.0]);
    addPanel(0xff9438, 3.2, [-4.5, 1.6, 0.0], [2.2, 2.2, 4.0]);
    addPanel(0xff9438, 3.2, [4.5, 1.6, 0.0], [2.2, 2.2, 4.0]);
    addPanel(0x6e5c49, 0.9, [0, -4.0, 0.0], [16.0, 1.0, 24.0]);
    const envTex = pmremGen.fromScene(envScene, 0.04).texture;
    boxGeo.dispose();
    pmremGen.dispose();
    return envTex;
  }

  scene.environment = createCathedralPMREMEnvironment(renderer);
  if ('environmentIntensity' in scene) {
    scene.environmentIntensity = 0.24;
  }

  const camera = new THREE.PerspectiveCamera(40, window.innerWidth / window.innerHeight, 0.22, 65);
  camera.position.set(0, 2.22, 2.72);

  const orbitControls = new OrbitControls(camera, renderer.domElement);
  orbitControls.enableDamping = true;
  orbitControls.dampingFactor = 0.16;
  orbitControls.maxPolarAngle = Math.PI * 0.88;
  orbitControls.minPolarAngle = 0.05;
  orbitControls.minDistance = 0.95;
  orbitControls.maxDistance = 36.0;
  orbitControls.target.set(0, 0.85, -0.15);
  orbitControls.update();

  // =========================================================================
  // Feature 5: Hold Shift + Mouse Drag Axis Lock (X or Y)
  // =========================================================================
  let isShiftKeyDown = false;
  const shiftDragState = {
    active: false,
    startX: 0,
    startY: 0,
    lockedAxis: null
  };

  window.addEventListener('keydown', (e) => {
    if (document.body.dataset.activeGame !== 'wizard-chess') return;
    if (e.key === 'Shift') isShiftKeyDown = true;
  });
  window.addEventListener('keyup', (e) => {
    if (e.key === 'Shift') {
      isShiftKeyDown = false;
      shiftDragState.lockedAxis = null;
    }
  });

  renderer.domElement.addEventListener(
    'pointerdown',
    (e) => {
      shiftDragState.active = true;
      shiftDragState.startX = e.clientX;
      shiftDragState.startY = e.clientY;
      shiftDragState.lockedAxis = null;
      if (e.shiftKey) {
        isShiftKeyDown = true;
        if (e.button === 0) {
          try {
            Object.defineProperty(e, 'shiftKey', {
              get: () => false,
              configurable: true
            });
          } catch (_err) {}
        }
      }
    },
    { capture: true }
  );

  window.addEventListener('pointerup', () => {
    shiftDragState.active = false;
    shiftDragState.lockedAxis = null;
  });

  if (typeof orbitControls._handleMouseMoveRotate === 'function') {
    const origHandleMouseMoveRotate = orbitControls._handleMouseMoveRotate.bind(orbitControls);
    orbitControls._handleMouseMoveRotate = function (event) {
      if (event.shiftKey || isShiftKeyDown) {
        const dx = Math.abs(event.clientX - shiftDragState.startX);
        const dy = Math.abs(event.clientY - shiftDragState.startY);
        if (!shiftDragState.lockedAxis && (dx > 2 || dy > 2)) {
          shiftDragState.lockedAxis = dx >= dy ? 'x' : 'y';
        }
        if (shiftDragState.lockedAxis === 'x') {
          return origHandleMouseMoveRotate({
            clientX: event.clientX,
            clientY: this._rotateStart.y
          });
        } else if (shiftDragState.lockedAxis === 'y') {
          return origHandleMouseMoveRotate({
            clientX: this._rotateStart.x,
            clientY: event.clientY
          });
        }
      } else {
        shiftDragState.lockedAxis = null;
      }
      return origHandleMouseMoveRotate(event);
    };
  }

  if (typeof orbitControls._handleMouseMovePan === 'function') {
    const origHandleMouseMovePan = orbitControls._handleMouseMovePan.bind(orbitControls);
    orbitControls._handleMouseMovePan = function (event) {
      if (event.shiftKey || isShiftKeyDown) {
        const dx = Math.abs(event.clientX - shiftDragState.startX);
        const dy = Math.abs(event.clientY - shiftDragState.startY);
        if (!shiftDragState.lockedAxis && (dx > 2 || dy > 2)) {
          shiftDragState.lockedAxis = dx >= dy ? 'x' : 'y';
        }
        if (shiftDragState.lockedAxis === 'x') {
          return origHandleMouseMovePan({
            clientX: event.clientX,
            clientY: this._panStart.y
          });
        } else if (shiftDragState.lockedAxis === 'y') {
          return origHandleMouseMovePan({
            clientX: this._panStart.x,
            clientY: event.clientY
          });
        }
      } else {
        shiftDragState.lockedAxis = null;
      }
      return origHandleMouseMovePan(event);
    };
  }

  // Dramatic Chiaroscuro Cathedral & Board Lighting
  const hemiLight = new THREE.HemisphereLight(0xd8ccb8, 0x261d14, 0.62);
  scene.add(hemiLight);

  const keyLight = new THREE.DirectionalLight(0xfff0d6, 2.55);
  keyLight.position.set(3.8, 8.5, 4.2);
  keyLight.castShadow = true;
  keyLight.shadow.mapSize.width = 2048;
  keyLight.shadow.mapSize.height = 2048;
  keyLight.shadow.camera.near = 1.0;
  keyLight.shadow.camera.far = 22.0;
  const d = 3.2;
  keyLight.shadow.camera.left = -d;
  keyLight.shadow.camera.right = d;
  keyLight.shadow.camera.top = d;
  keyLight.shadow.camera.bottom = -d;
  keyLight.shadow.bias = -0.0005;
  scene.add(keyLight);

  const rimLight = new THREE.DirectionalLight(0xd8cbb8, 0.72);
  rimLight.position.set(-4.5, 6.0, -6.5);
  scene.add(rimLight);

  const southFillLight = new THREE.DirectionalLight(0xffe4c0, 0.52);
  southFillLight.position.set(4.2, 5.8, 7.5);
  scene.add(southFillLight);

  // Twin Flickering Brazier Point Lights
  const brazierCoords = [
    { pos: [-3.65, 1.08, 0.00], baseIntensity: 4.35, dist: 18.0 },
    { pos: [3.65, 1.08, 0.00], baseIntensity: 4.35, dist: 18.0 }
  ];
  const brazierLights = [];
  for (const cfg of brazierCoords) {
    const pLight = new THREE.PointLight(0xff8e32, cfg.baseIntensity, cfg.dist, 1.40);
    pLight.position.set(cfg.pos[0], cfg.pos[1], cfg.pos[2]);
    pLight.userData.baseIntensity = cfg.baseIntensity;
    scene.add(pLight);
    brazierLights.push(pLight);
  }

  const brazierFireUniforms = [];
  const brazierGlowSprites = [];

  function createSoftGlowTexture() {
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 256;
    const ctx = canvas.getContext('2d');
    const grad = ctx.createRadialGradient(128, 128, 2, 128, 128, 128);
    grad.addColorStop(0.0, 'rgba(255, 226, 155, 0.88)');
    grad.addColorStop(0.18, 'rgba(255, 154, 52, 0.50)');
    grad.addColorStop(0.45, 'rgba(255, 92, 16, 0.18)');
    grad.addColorStop(0.75, 'rgba(210, 48, 4, 0.04)');
    grad.addColorStop(1.0, 'rgba(0, 0, 0, 0.0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 256, 256);
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  function stripIcosphereSparksFromFlameGeometry(geometry) {
    if (!geometry || !geometry.attributes || !geometry.attributes.position) return;
    const pos = geometry.attributes.position;
    if (geometry.index) {
      const idx = geometry.index.array;
      for (let i = 0; i < idx.length; i += 3) {
        const i0 = idx[i];
        const i1 = idx[i + 1];
        const i2 = idx[i + 2];
        const minY = Math.min(pos.getY(i0), pos.getY(i1), pos.getY(i2));
        if (minY > 1.25) {
          idx[i] = 0;
          idx[i + 1] = 0;
          idx[i + 2] = 0;
        }
      }
      geometry.index.needsUpdate = true;
    }
  }

  // =========================================================================
  // Cathedral Room Boundary Clamping & Solid Cylindrical Column Collision
  // =========================================================================
  const CATHEDRAL_BOUNDS = {
    minX: -6.65,
    maxX: 6.65,
    minY: 0.34,
    maxY: 8.85,
    minZ: -18.10,
    maxZ: 18.10
  };

  const CATHEDRAL_COLUMN_ROWS = [
    { z: -16.65, xAbs: 4.25 },
    { z: -11.85, xAbs: 4.25 },
    { z: -6.85,  xAbs: 4.65 },
    { z: 6.85,   xAbs: 4.65 },
    { z: 11.85,  xAbs: 4.25 },
    { z: 16.65,  xAbs: 4.25 }
  ];
  const CATHEDRAL_SOLID_PILLARS = [
    ...CATHEDRAL_COLUMN_ROWS.flatMap(({ z, xAbs }) => [
      { x: -xAbs, z, r: 0.86, maxY: 9.65, isColumn: true },
      { x: xAbs,  z, r: 0.86, maxY: 9.65, isColumn: true }
    ]),
    { x: -3.65, z: 0.00, r: 0.68, maxY: 1.95, isColumn: false },
    { x: 3.65,  z: 0.00, r: 0.68, maxY: 1.95, isColumn: false }
  ];

  function clampPointToCathedralRoom(pt, isTarget = false) {
    const margin = isTarget ? 0.15 : 0.0;
    pt.x = Math.max(CATHEDRAL_BOUNDS.minX - margin, Math.min(CATHEDRAL_BOUNDS.maxX + margin, pt.x));
    pt.z = Math.max(CATHEDRAL_BOUNDS.minZ - margin, Math.min(CATHEDRAL_BOUNDS.maxZ + margin, pt.z));
    const aisleDrop = Math.max(0, Math.abs(pt.x) - 4.15) * 0.55;
    const localMaxY = Math.min(CATHEDRAL_BOUNDS.maxY, 9.05 - aisleDrop);
    const localMinY = isTarget ? 0.20 : CATHEDRAL_BOUNDS.minY;
    pt.y = Math.max(localMinY, Math.min(localMaxY, pt.y));
  }

  function enforceCathedralBoundsAndSolidColumns(prevPos, curPos, targetPos) {
    clampPointToCathedralRoom(targetPos, true);
    clampPointToCathedralRoom(curPos, false);

    if (isAnimatingMove) {
      if (Math.abs(curPos.x) < 2.48 && Math.abs(curPos.z) < 2.38) {
        curPos.y = Math.max(curPos.y, BOARD_SURFACE_Y + 0.30);
      }
      return;
    }

    const x0 = prevPos ? prevPos.x : curPos.x;
    const z0 = prevPos ? prevPos.z : curPos.z;
    let x1 = curPos.x;
    let z1 = curPos.z;
    const moveDx = x1 - x0;
    const moveDz = z1 - z0;
    const moveLenSq = moveDx * moveDx + moveDz * moveDz;
    const moveLen = Math.sqrt(moveLenSq);
    const isContinuousStep = Boolean(prevPos) && moveLen > 1e-5 && moveLen < 8.0;

    for (const p of CATHEDRAL_SOLID_PILLARS) {
      if (curPos.y > p.maxY) continue;

      let tClosest = 1.0;
      if (isContinuousStep) {
        tClosest = ((p.x - x0) * moveDx + (p.z - z0) * moveDz) / moveLenSq;
        tClosest = Math.max(0.0, Math.min(1.0, tClosest));
      }
      const cxSeg = x0 + moveDx * tClosest;
      const czSeg = z0 + moveDz * tClosest;
      const dSeg = isContinuousStep ? Math.hypot(cxSeg - p.x, czSeg - p.z) : Infinity;
      const dEnd = Math.hypot(x1 - p.x, z1 - p.z);

      if (dSeg < p.r || dEnd < p.r) {
        if (isContinuousStep) {
          const startAng = Math.atan2(z0 - p.z, x0 - p.x);
          const endAng = Math.atan2(z1 - p.z, x1 - p.x);
          let deltaAng = endAng - startAng;
          while (deltaAng > Math.PI) deltaAng -= Math.PI * 2;
          while (deltaAng < -Math.PI) deltaAng += Math.PI * 2;

          const tanX = -Math.sin(startAng);
          const tanZ = Math.cos(startAng);
          let tangMove = moveDx * tanX + moveDz * tanZ;
          if (Math.abs(tangMove) < moveLen * 0.18) {
            const aisleSign = (p.x >= 0 ? -1 : 1) * Math.sign(moveDz || 1);
            tangMove = (tangMove >= 0 ? 1 : aisleSign || 1) * moveLen * 0.65;
          }
          const arcStep =
            Math.sign(deltaAng || tangMove || 1) *
            Math.max(Math.abs(deltaAng), Math.min(Math.PI * 0.35, Math.abs(tangMove) / p.r));
          const newAng = startAng + arcStep;
          x1 = p.x + Math.cos(newAng) * p.r;
          z1 = p.z + Math.sin(newAng) * p.r;
        } else {
          const radX = x1 - p.x;
          const radZ = z1 - p.z;
          const radLen = Math.hypot(radX, radZ);
          if (radLen > 1e-4) {
            x1 = p.x + (radX / radLen) * p.r;
            z1 = p.z + (radZ / radLen) * p.r;
          } else {
            x1 = p.x + (p.x >= 0 ? -p.r : p.r);
            z1 = p.z;
          }
        }
      }
    }

    const ALTAR_TOP_Y = 0.722;
    const ALTAR_HALF_X = 2.48;
    const ALTAR_HALF_Z = 2.38;
    const BOARD_HALF_XZ = 1.66;
    if (Math.abs(targetPos.x) < 2.36 && Math.abs(targetPos.z) < 2.26) {
      const minTargetY =
        Math.abs(targetPos.x) < 1.56 && Math.abs(targetPos.z) < 1.56
          ? BOARD_SURFACE_Y + 0.05
          : ALTAR_TOP_Y + 0.05;
      if (targetPos.y < minTargetY) {
        targetPos.y = minTargetY;
      }
    }
    if (Math.abs(x1) < ALTAR_HALF_X && Math.abs(z1) < ALTAR_HALF_Z) {
      const isOverChessboard = Math.abs(x1) < BOARD_HALF_XZ && Math.abs(z1) < BOARD_HALF_XZ;
      const solidAltarTopY = isOverChessboard ? BOARD_SURFACE_Y + 0.25 : ALTAR_TOP_Y + 0.28;
      if (curPos.y < solidAltarTopY) {
        const wasInsideAltarFootprint =
          Boolean(prevPos) &&
          Math.abs(x0) < ALTAR_HALF_X - 0.005 &&
          Math.abs(z0) < ALTAR_HALF_Z - 0.005;
        const wasAboveAltarSlab =
          wasInsideAltarFootprint ||
          (Boolean(prevPos) && prevPos.y >= ALTAR_TOP_Y - 0.04) ||
          curPos.y >= ALTAR_TOP_Y - 0.10;
        if (wasAboveAltarSlab) {
          curPos.y = Math.max(curPos.y, solidAltarTopY);
        } else {
          const penX = ALTAR_HALF_X - Math.abs(x1);
          const penZ = ALTAR_HALF_Z - Math.abs(z1);
          if (penX < penZ) {
            x1 = (x1 >= 0 ? 1 : -1) * ALTAR_HALF_X;
          } else {
            z1 = (z1 >= 0 ? 1 : -1) * ALTAR_HALF_Z;
          }
        }
      }
    }

    curPos.x = x1;
    curPos.z = z1;
    clampPointToCathedralRoom(curPos, false);
  }

  function createSculptedFlameTongueShader(cfg) {
    const uniforms = {
      uTime: { value: 0 },
      uZMin: { value: cfg.zMin },
      uZMax: { value: cfg.zMax },
      uLayerSeed: { value: cfg.layerSeed },
      uStrength: { value: cfg.strength },
      uOpacity: { value: cfg.opacity },
      uBaseColor: { value: new THREE.Color(...cfg.baseColor) },
      uMidColor: { value: new THREE.Color(...cfg.midColor) },
      uTipColor: { value: new THREE.Color(...cfg.tipColor) }
    };
    brazierFireUniforms.push(uniforms);

    return new THREE.ShaderMaterial({
      uniforms,
      vertexShader: `
        uniform float uTime;
        uniform float uZMin;
        uniform float uZMax;
        uniform float uLayerSeed;
        varying vec3 vLocalPos;
        varying vec3 vWorldPos;
        varying vec3 vWorldNormal;
        varying float vHeightNorm;

        void main() {
          vec3 pos = position;
          float h = clamp((pos.y - uZMin) / max(0.01, uZMax - uZMin), 0.0, 1.0);
          vHeightNorm = h;

          vec2 bCenter = vec2(sign(pos.x) * 3.65, 0.65);
          vec2 relXZ = vec2(pos.x, pos.z) - bCenter;

          float tonguePhase = relXZ.x * 14.0 + relXZ.y * 12.0 + uLayerSeed * 1.9;
          float sway = pow(h, 1.05);

          float waveX = sin(pos.y * 4.6 - uTime * 6.4 + tonguePhase) * 0.088
                      + cos(pos.y * 8.2 - uTime * 9.8 + tonguePhase * 1.35) * 0.048;
          float waveZ = cos(pos.y * 4.3 - uTime * 5.9 + tonguePhase * 1.15) * 0.088
                      + sin(pos.y * 7.8 - uTime * 9.1 + tonguePhase * 0.85) * 0.048;

          float twistAngle = sin(uTime * 4.2 + pos.y * 4.5 + uLayerSeed) * 0.30 * sway;
          float cA = cos(twistAngle);
          float sA = sin(twistAngle);
          vec2 twistedXZ = vec2(relXZ.x * cA - relXZ.y * sA, relXZ.x * sA + relXZ.y * cA);
          float radialPulse = 1.0 + sin(uTime * 5.2 - h * 4.0 + tonguePhase) * 0.14 * sway;

          pos.x = bCenter.x + twistedXZ.x * radialPulse + waveX * sway;
          pos.z = bCenter.y + twistedXZ.y * radialPulse + waveZ * sway;

          float lickStretch = 1.0 + (
            sin(uTime * 5.8 + tonguePhase * 1.3) * 0.22 +
            cos(uTime * 9.2 - tonguePhase * 0.9) * 0.12
          ) * smoothstep(0.05, 0.85, h);
          pos.y = uZMin + (pos.y - uZMin) * lickStretch;

          vLocalPos = pos;
          vec4 worldPosition = modelMatrix * vec4(pos, 1.0);
          vWorldPos = worldPosition.xyz;
          vWorldNormal = normalize(mat3(modelMatrix) * normal);
          gl_Position = projectionMatrix * viewMatrix * worldPosition;
        }
      `,
      fragmentShader: `
        uniform float uTime;
        uniform float uLayerSeed;
        uniform float uStrength;
        uniform float uOpacity;
        uniform vec3 uBaseColor;
        uniform vec3 uMidColor;
        uniform vec3 uTipColor;
        varying vec3 vLocalPos;
        varying vec3 vWorldPos;
        varying vec3 vWorldNormal;
        varying float vHeightNorm;

        float hash3(vec3 p) {
          p = fract(p * vec3(443.897, 441.423, 437.195));
          p += dot(p, p.yzx + 19.19);
          return fract((p.x + p.y) * p.z);
        }

        float noise3(vec3 p) {
          vec3 i = floor(p);
          vec3 f = fract(p);
          f = f * f * (3.0 - 2.0 * f);
          return mix(
            mix(
              mix(hash3(i + vec3(0.0, 0.0, 0.0)), hash3(i + vec3(1.0, 0.0, 0.0)), f.x),
              mix(hash3(i + vec3(0.0, 1.0, 0.0)), hash3(i + vec3(1.0, 1.0, 0.0)), f.x),
              f.y
            ),
            mix(
              mix(hash3(i + vec3(0.0, 0.0, 1.0)), hash3(i + vec3(1.0, 0.0, 1.0)), f.x),
              mix(hash3(i + vec3(0.0, 1.0, 1.0)), hash3(i + vec3(1.0, 1.0, 1.0)), f.x),
              f.y
            ),
            f.z
          );
        }

        void main() {
          float h = clamp(vHeightNorm, 0.0, 1.0);
          vec3 V = normalize(cameraPosition - vWorldPos);
          vec3 N = normalize(vWorldNormal);

          float facing = clamp(abs(dot(N, V)), 0.0, 1.0);
          float powFacing = pow(facing, 1.85);

          float n1 = noise3(vec3(vLocalPos.x * 5.4, vLocalPos.y * 4.8 - uTime * 6.8, vLocalPos.z * 5.4 + uLayerSeed));
          float n2 = noise3(vec3(vLocalPos.x * 10.2 + 1.9, vLocalPos.y * 8.5 - uTime * 10.5, vLocalPos.z * 10.2 - uLayerSeed));
          float shimmer = mix(n1, n2, 0.45);

          float erodedH = clamp(h + (shimmer - 0.48) * 0.42 * smoothstep(0.08, 0.85, h), 0.0, 1.0);
          float heatCoord = clamp(erodedH + (1.0 - facing) * 0.36 + (shimmer - 0.5) * 0.22, 0.0, 1.0);
          vec3 col = mix(uBaseColor, uMidColor, smoothstep(0.0, 0.45, heatCoord));
          col = mix(col, uTipColor, smoothstep(0.45, 0.90, heatCoord));

          float zAlpha = mix(0.96, 0.72, smoothstep(0.0, 0.68, erodedH)) * (1.0 - smoothstep(0.64, 0.98, erodedH));
          float baseSoft = smoothstep(0.0, 0.06, h);
          float flickerPulse = 0.76 + 0.48 * shimmer;
          float alpha = clamp(zAlpha * baseSoft * powFacing * uOpacity * flickerPulse, 0.0, 1.0);
          if (alpha < 0.004) discard;

          gl_FragColor = vec4(col * uStrength, alpha);
        }
      `,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide
    });
  }

  function createCharredEmberLogsShader() {
    const uniforms = {
      uTime: { value: 0 }
    };
    brazierFireUniforms.push(uniforms);

    return new THREE.ShaderMaterial({
      uniforms,
      vertexShader: `
        varying vec3 vLocalPos;
        varying vec3 vWorldNormal;
        void main() {
          vLocalPos = position;
          vWorldNormal = normalize(mat3(modelMatrix) * normal);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform float uTime;
        varying vec3 vLocalPos;
        varying vec3 vWorldNormal;

        float hash3(vec3 p) {
          p = fract(p * vec3(443.897, 441.423, 437.195));
          p += dot(p, p.yzx + 19.19);
          return fract((p.x + p.y) * p.z);
        }

        float noise3(vec3 p) {
          vec3 i = floor(p);
          vec3 f = fract(p);
          f = f * f * (3.0 - 2.0 * f);
          return mix(
            mix(
              mix(hash3(i + vec3(0.0, 0.0, 0.0)), hash3(i + vec3(1.0, 0.0, 0.0)), f.x),
              mix(hash3(i + vec3(0.0, 1.0, 0.0)), hash3(i + vec3(1.0, 1.0, 0.0)), f.x),
              f.y
            ),
            mix(
              mix(hash3(i + vec3(0.0, 0.0, 1.0)), hash3(i + vec3(1.0, 0.0, 1.0)), f.x),
              mix(hash3(i + vec3(0.0, 1.0, 1.0)), hash3(i + vec3(1.0, 1.0, 1.0)), f.x),
              f.y
            ),
            f.z
          );
        }

        void main() {
          float nCrack = noise3(vLocalPos * 18.0);
          float nFine = noise3(vLocalPos * 38.0 + vec3(0.0, uTime * 0.25, 0.0));
          float pulse = 0.88 + 0.12 * sin(uTime * 2.3 + vLocalPos.x * 4.0 + vLocalPos.z * 4.0);

          float isCoalBed = 1.0 - smoothstep(0.56, 0.61, vLocalPos.y);
          float crackMask = smoothstep(0.68, 0.88, nCrack * 0.7 + nFine * 0.3);
          float underGlow = clamp(-vWorldNormal.y * 0.45 + 0.35, 0.0, 1.0) * smoothstep(0.72, 0.56, vLocalPos.y);

          vec3 charBark = vec3(0.035, 0.025, 0.020);
          vec3 emberOrange = vec3(1.0, 0.36, 0.04) * 1.45 * pulse;
          vec3 hotCoal = vec3(1.0, 0.58, 0.12) * 1.65 * pulse;

          float emberWeight = clamp(isCoalBed * (0.45 + 0.55 * nFine) + crackMask * 0.85 + underGlow * 0.45, 0.0, 1.0);
          vec3 col = mix(charBark, emberOrange, emberWeight);
          col = mix(col, hotCoal, smoothstep(0.72, 0.96, emberWeight));

          gl_FragColor = vec4(col, 1.0);
        }
      `
    });
  }

  function createBrazierWarmGlowHalos() {
    const glowTex = createSoftGlowTexture();
    const brazierCenters = [
      { x: -3.65, y: 0.56, z: 0.00, seed: 1.3 },
      { x: 3.65, y: 0.56, z: 0.00, seed: 5.8 }
    ];

    for (const b of brazierCenters) {
      const coreGlowMat = new THREE.SpriteMaterial({
        map: glowTex,
        color: 0xffb866,
        transparent: true,
        opacity: 0.42,
        depthWrite: false,
        blending: THREE.AdditiveBlending
      });
      const coreSprite = new THREE.Sprite(coreGlowMat);
      coreSprite.position.set(b.x, b.y + 0.28, b.z);
      coreSprite.scale.set(1.15, 1.25, 1.0);
      coreSprite.userData = { baseOpacity: 0.42, seed: b.seed };
      scene.add(coreSprite);
      brazierGlowSprites.push(coreSprite);

      const haloGlowMat = new THREE.SpriteMaterial({
        map: glowTex,
        color: 0xff8524,
        transparent: true,
        opacity: 0.28,
        depthWrite: false,
        blending: THREE.AdditiveBlending
      });
      const haloSprite = new THREE.Sprite(haloGlowMat);
      haloSprite.position.set(b.x, b.y + 0.38, b.z);
      haloSprite.scale.set(2.45, 2.30, 1.0);
      haloSprite.userData = { baseOpacity: 0.28, seed: b.seed + 2.1 };
      scene.add(haloSprite);
      brazierGlowSprites.push(haloSprite);
    }
  }

  createBrazierWarmGlowHalos();

  for (const wz of [-8.8, 8.2]) {
    for (const sideSign of [-1, 1]) {
      const winLight = new THREE.PointLight(0x90beff, 4.2, 16.5, 1.35);
      winLight.position.set(sideSign * 5.3, 4.1, wz);
      scene.add(winLight);
    }
  }
  const northWinLight = new THREE.PointLight(0x9bc4ff, 6.4, 20.0, 1.30);
  northWinLight.position.set(0, 5.2, -18.2);
  scene.add(northWinLight);

  const southWinLight = new THREE.PointLight(0xffb85c, 6.4, 20.0, 1.30);
  southWinLight.position.set(0, 5.2, 18.2);
  scene.add(southWinLight);

  const impactFlashLight = new THREE.PointLight(0xffb74d, 0, 6.0, 1.5);
  impactFlashLight.visible = true;
  scene.add(impactFlashLight);

  // =========================================================================
  // Materials for White & Black Sculpted Stone Chess Pieces
  // =========================================================================
  const whitePieceMat = new THREE.MeshStandardMaterial({
    color: 0xe6dfd0,
    roughness: 0.34,
    metalness: 0.06
  });

  const blackPieceMat = new THREE.MeshStandardMaterial({
    color: 0x222630,
    roughness: 0.28,
    metalness: 0.24
  });

  const goldTrimMat = new THREE.MeshStandardMaterial({
    name: 'GoldTrim',
    color: 0xd4af37,
    roughness: 0.26,
    metalness: 0.86
  });

  const forgedSteelMat = new THREE.MeshStandardMaterial({
    name: 'ForgedSteel',
    color: 0xdce4ee,
    roughness: 0.20,
    metalness: 0.88,
    emissive: 0x222832,
    emissiveIntensity: 0.25
  });

  // =========================================================================
  // Procedural Gothic Cathedral Builder & Sculpted Rigged Piece Builder Fallback
  // =========================================================================
  function buildProceduralGothicCathedral(
    flameCoreShader,
    flameMidShader,
    flameOuterShader,
    charredEmberLogsShader,
    cathedralWallMats,
    cathedralColumnMats,
    cathedralFloorMats,
    applyCathedralStoneRealismShader
  ) {
    const root = new THREE.Group();
    root.name = 'ProceduralGothicCathedral';
    // Shift by z = -0.65 so local z = 0.65 aligns with world z = 0.00
    root.position.set(0, 0, -0.65);

    const floorMat = new THREE.MeshStandardMaterial({
      name: 'Abbey_Flagstone_Floor',
      color: 0x3b3630,
      roughness: 0.78,
      metalness: 0.04
    });
    applyCathedralStoneRealismShader(floorMat, true);
    cathedralFloorMats.push(floorMat);

    const wallMat = new THREE.MeshStandardMaterial({
      name: 'Gothic_Ashlar_Wall',
      color: 0x474139,
      roughness: 0.76,
      metalness: 0.03
    });
    applyCathedralStoneRealismShader(wallMat, false);
    cathedralWallMats.push(wallMat);

    const colMat = new THREE.MeshStandardMaterial({
      name: 'Column_Stone',
      color: 0x564e44,
      roughness: 0.72,
      metalness: 0.04
    });
    applyCathedralStoneRealismShader(colMat, false);
    cathedralColumnMats.push(colMat);

    const obsidianAltarMat = new THREE.MeshStandardMaterial({
      name: 'Obsidian_Altar_Mat',
      color: 0x151821,
      roughness: 0.24,
      metalness: 0.28
    });

    const ironBrazierMat = new THREE.MeshStandardMaterial({
      name: 'Forged_Iron_Brazier',
      color: 0x1d2026,
      roughness: 0.42,
      metalness: 0.78
    });

    const blueLancetGlassMat = new THREE.MeshStandardMaterial({
      name: 'Lancet_Glass',
      color: 0xdbeeff,
      emissive: 0x5ca0ff,
      emissiveIntensity: 2.35,
      roughness: 0.15,
      metalness: 0.0,
      side: THREE.DoubleSide
    });

    const amberGlassMat = new THREE.MeshStandardMaterial({
      name: 'Narthex_Amber_Glass',
      color: 0xffe6b8,
      emissive: 0xff9d2e,
      emissiveIntensity: 2.25,
      roughness: 0.15,
      metalness: 0.0,
      side: THREE.DoubleSide
    });

    // 1. Abbey Flagstone Floor
    const floorMesh = new THREE.Mesh(new THREE.BoxGeometry(15.2, 0.2, 38.4), floorMat);
    floorMesh.position.set(0, -0.1, 0.65);
    floorMesh.receiveShadow = true;
    root.add(floorMesh);

    // 2. Central Stepped Black Marble & Obsidian Altar centered at world (0, 0, 0) -> local (0, 0, 0.65)
    const step1 = new THREE.Mesh(new THREE.BoxGeometry(4.44, 0.24, 4.24), obsidianAltarMat);
    step1.name = 'Obsidian_Altar_Base';
    step1.position.set(0, 0.12, 0.65);
    step1.castShadow = true;
    step1.receiveShadow = true;
    root.add(step1);

    const step2 = new THREE.Mesh(new THREE.BoxGeometry(3.86, 0.24, 3.74), obsidianAltarMat);
    step2.name = 'Obsidian_Altar_Mid';
    step2.position.set(0, 0.36, 0.65);
    step2.castShadow = true;
    step2.receiveShadow = true;
    root.add(step2);

    const altarTop = new THREE.Mesh(new THREE.BoxGeometry(3.38, 0.275, 3.38), obsidianAltarMat);
    altarTop.name = 'Obsidian_Altar_Slab';
    altarTop.position.set(0, 0.618, 0.65);
    altarTop.castShadow = true;
    altarTop.receiveShadow = true;
    root.add(altarTop);

    const runeTrim = new THREE.Mesh(new THREE.BoxGeometry(3.44, 0.04, 3.44), goldTrimMat);
    runeTrim.name = 'Altar_Golden_Runes';
    runeTrim.position.set(0, 0.735, 0.65);
    root.add(runeTrim);

    // 3. Twin Gothic Fire Braziers at local (x = ±3.65, z = 0.65) -> world (x = ±3.65, z = 0.00)
    for (const side of [-1, 1]) {
      const bx = side * 3.65;
      const bz = 0.65;

      const pedestal = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.44, 0.46, 12), colMat);
      pedestal.position.set(bx, 0.23, bz);
      pedestal.receiveShadow = true;
      root.add(pedestal);

      const bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.24, 0.24, 16), ironBrazierMat);
      bowl.position.set(bx, 0.54, bz);
      root.add(bowl);

      const logs = new THREE.Mesh(new THREE.ConeGeometry(0.34, 0.20, 12), charredEmberLogsShader);
      logs.name = `Embers_Logs_${side}`;
      logs.position.set(bx, 0.60, bz);
      root.add(logs);

      // Build sculpted multi-tongue flame geometry in local coordinates where y in [0.60, 1.62]
      const buildFlameLayerGeo = (radius, yMin, yMax, tongues) => {
        const g = new THREE.ConeGeometry(radius, yMax - yMin, tongues, 10, true);
        g.translate(bx, (yMin + yMax) * 0.5, bz);
        return g;
      };

      const coreFlame = new THREE.Mesh(buildFlameLayerGeo(0.24, 0.60, 1.58, 14), flameCoreShader);
      coreFlame.name = `Brazier_Flame_Core_${side}`;
      coreFlame.renderOrder = 12;
      root.add(coreFlame);

      const midFlame = new THREE.Mesh(buildFlameLayerGeo(0.32, 0.60, 1.46, 16), flameMidShader);
      midFlame.name = `Brazier_Flame_Mid_${side}`;
      midFlame.renderOrder = 11;
      root.add(midFlame);

      const outerFlame = new THREE.Mesh(buildFlameLayerGeo(0.39, 0.60, 1.32, 16), flameOuterShader);
      outerFlame.name = `Brazier_Flame_Outer_${side}`;
      outerFlame.renderOrder = 10;
      root.add(outerFlame);
    }

    // 4. 12 Freestanding Clustered Gothic Columns & Ribbed Ceiling Arches
    for (const row of CATHEDRAL_COLUMN_ROWS) {
      const localZ = row.z + 0.65;
      for (const side of [-1, 1]) {
        const cx = side * row.xAbs;
        const plinth = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.65, 1.18), colMat);
        plinth.position.set(cx, 0.325, localZ);
        plinth.receiveShadow = true;
        root.add(plinth);

        const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.52, 7.6, 16), colMat);
        shaft.position.set(cx, 4.45, localZ);
        shaft.receiveShadow = true;
        root.add(shaft);

        const capital = new THREE.Mesh(new THREE.CylinderGeometry(0.72, 0.48, 0.55, 12), colMat);
        capital.position.set(cx, 8.45, localZ);
        root.add(capital);
      }

      // Transverse Gothic Vault Rib Arch spanning across the nave
      const archGeo = new THREE.TorusGeometry(row.xAbs, 0.22, 10, 28, Math.PI);
      const archMesh = new THREE.Mesh(archGeo, colMat);
      archMesh.position.set(0, 8.5, localZ);
      root.add(archMesh);
    }

    // 5. Outer Cathedral Walls, Vaulted Ceiling, Lancet Windows, North Rose Window & South Amber Triptych
    for (const side of [-1, 1]) {
      const sideWall = new THREE.Mesh(new THREE.BoxGeometry(0.55, 10.5, 38.4), wallMat);
      sideWall.position.set(side * 7.25, 5.25, 0.65);
      sideWall.receiveShadow = true;
      root.add(sideWall);

      for (const wz of [-14.0, -9.2, -4.4, 4.4, 9.2, 14.0]) {
        const lancet = new THREE.Mesh(new THREE.PlaneGeometry(1.35, 4.2), blueLancetGlassMat);
        lancet.position.set(side * 6.92, 4.6, wz + 0.65);
        lancet.rotation.y = side > 0 ? -Math.PI * 0.5 : Math.PI * 0.5;
        root.add(lancet);
      }
    }

    const northWall = new THREE.Mesh(new THREE.BoxGeometry(15.2, 12.5, 0.6), wallMat);
    northWall.position.set(0, 6.25, -18.55 + 0.65);
    root.add(northWall);

    const roseWindow = new THREE.Mesh(new THREE.CircleGeometry(2.65, 32), blueLancetGlassMat);
    roseWindow.position.set(0, 6.2, -18.2 + 0.65);
    root.add(roseWindow);

    const southWall = new THREE.Mesh(new THREE.BoxGeometry(15.2, 12.5, 0.6), wallMat);
    southWall.position.set(0, 6.25, 18.55 + 0.65);
    root.add(southWall);

    for (const tx of [-1.85, 0, 1.85]) {
      const h = tx === 0 ? 5.2 : 4.2;
      const triptychPane = new THREE.Mesh(new THREE.PlaneGeometry(1.3, h), amberGlassMat);
      triptychPane.position.set(tx, 4.8, 18.2 + 0.65);
      triptychPane.rotation.y = Math.PI;
      root.add(triptychPane);
    }

    const ceilingMesh = new THREE.Mesh(new THREE.BoxGeometry(15.2, 0.4, 38.4), wallMat);
    ceilingMesh.position.set(0, 11.8, 0.65);
    root.add(ceilingMesh);

    return root;
  }

  function buildProceduralChessPieceTemplate(type) {
    const root = new THREE.Group();
    root.name = `Piece_${type}`;

    const bodyRoot = new THREE.Group();
    bodyRoot.name = 'StatueBody';
    root.add(bodyRoot);

    const weaponArm = new THREE.Group();
    weaponArm.name = 'WeaponArm';
    weaponArm.position.set(0.24, 0.72, 0.08);
    bodyRoot.add(weaponArm);

    const stoneMat = new THREE.MeshStandardMaterial({ name: 'StonePrimary', color: 0xe6dfd0 });
    const goldMat = new THREE.MeshStandardMaterial({ name: 'GoldTrim', color: 0xd4af37 });
    const steelMat = new THREE.MeshStandardMaterial({ name: 'ForgedSteel', color: 0xdce4ee });

    // Octagonal Gothic Pedestal Base (shared across all pieces, radius ~0.42 in unit space -> ~0.14m in world space)
    const basePlinth = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.44, 0.16, 16), stoneMat);
    basePlinth.position.y = 0.08;
    bodyRoot.add(basePlinth);

    const goldRing = new THREE.Mesh(new THREE.TorusGeometry(0.37, 0.032, 10, 24), goldMat);
    goldRing.rotation.x = Math.PI * 0.5;
    goldRing.position.y = 0.165;
    bodyRoot.add(goldRing);

    const lowerCollar = new THREE.Mesh(new THREE.CylinderGeometry(0.30, 0.37, 0.14, 16), stoneMat);
    lowerCollar.position.y = 0.24;
    bodyRoot.add(lowerCollar);

    if (type === 'pawn') {
      const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.29, 0.46, 14), stoneMat);
      torso.position.y = 0.52;
      bodyRoot.add(torso);

      const helm = new THREE.Mesh(new THREE.SphereGeometry(0.19, 16, 14), stoneMat);
      helm.position.y = 0.86;
      bodyRoot.add(helm);

      const crest = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.18, 8), goldMat);
      crest.position.y = 1.04;
      bodyRoot.add(crest);

      const shield = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.38, 0.06), goldMat);
      shield.position.set(-0.22, 0.56, 0.18);
      shield.rotation.y = 0.25;
      bodyRoot.add(shield);

      weaponArm.position.set(0.22, 0.62, 0.10);
      const blade = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.52, 0.09), steelMat);
      blade.position.set(0, 0.24, 0.12);
      blade.rotation.x = 0.35;
      weaponArm.add(blade);
    } else if (type === 'rook') {
      const tower = new THREE.Mesh(new THREE.CylinderGeometry(0.29, 0.34, 0.78, 12), stoneMat);
      tower.position.y = 0.68;
      bodyRoot.add(tower);

      const crownBand = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.31, 0.14, 12), goldMat);
      crownBand.position.y = 1.10;
      bodyRoot.add(crownBand);

      for (let i = 0; i < 6; i++) {
        const ang = (i / 6) * Math.PI * 2;
        const merlon = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.18, 0.12), stoneMat);
        merlon.position.set(Math.cos(ang) * 0.26, 1.24, Math.sin(ang) * 0.26);
        merlon.rotation.y = -ang;
        bodyRoot.add(merlon);
      }

      weaponArm.position.set(0.28, 0.80, 0.12);
      const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.66, 8), goldMat);
      shaft.position.set(0, 0.18, 0.12);
      shaft.rotation.x = 0.3;
      weaponArm.add(shaft);
      const hammerHead = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.14, 0.14), steelMat);
      hammerHead.position.set(0, 0.46, 0.22);
      weaponArm.add(hammerHead);
    } else if (type === 'knight') {
      const chest = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.31, 0.56, 14), stoneMat);
      chest.position.y = 0.56;
      bodyRoot.add(chest);

      const neck = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.46, 0.32), stoneMat);
      neck.position.set(0, 0.96, 0.05);
      neck.rotation.x = 0.25;
      bodyRoot.add(neck);

      const muzzle = new THREE.Mesh(new THREE.ConeGeometry(0.15, 0.38, 10), stoneMat);
      muzzle.position.set(0, 1.12, 0.24);
      muzzle.rotation.x = Math.PI * 0.58;
      bodyRoot.add(muzzle);

      const mane = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.48, 0.14), goldMat);
      mane.position.set(0, 1.02, -0.12);
      bodyRoot.add(mane);

      weaponArm.position.set(0.26, 0.78, 0.12);
      const lance = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.78, 10), steelMat);
      lance.position.set(0, 0.28, 0.20);
      lance.rotation.x = 0.48;
      weaponArm.add(lance);
    } else if (type === 'bishop') {
      const robe = new THREE.Mesh(new THREE.CylinderGeometry(0.20, 0.32, 0.84, 16), stoneMat);
      robe.position.y = 0.72;
      bodyRoot.add(robe);

      const stole = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.03, 8, 20), goldMat);
      stole.rotation.x = Math.PI * 0.5;
      stole.position.y = 0.98;
      bodyRoot.add(stole);

      const miter = new THREE.Mesh(new THREE.ConeGeometry(0.20, 0.42, 14), stoneMat);
      miter.position.y = 1.30;
      bodyRoot.add(miter);

      const orb = new THREE.Mesh(new THREE.SphereGeometry(0.055, 10, 10), goldMat);
      orb.position.y = 1.52;
      bodyRoot.add(orb);

      weaponArm.position.set(0.25, 0.82, 0.10);
      const staff = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 0.86, 8), goldMat);
      staff.position.set(0, 0.24, 0.14);
      staff.rotation.x = 0.25;
      weaponArm.add(staff);
      const crosierHead = new THREE.Mesh(new THREE.TorusGeometry(0.10, 0.028, 8, 16), steelMat);
      crosierHead.position.set(0, 0.65, 0.25);
      weaponArm.add(crosierHead);
    } else if (type === 'queen') {
      const gown = new THREE.Mesh(new THREE.CylinderGeometry(0.21, 0.34, 0.96, 18), stoneMat);
      gown.position.y = 0.78;
      bodyRoot.add(gown);

      const head = new THREE.Mesh(new THREE.SphereGeometry(0.18, 16, 14), stoneMat);
      head.position.y = 1.34;
      bodyRoot.add(head);

      const coronet = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.17, 0.16, 12), goldMat);
      coronet.position.y = 1.50;
      bodyRoot.add(coronet);

      weaponArm.position.set(0.26, 0.92, 0.12);
      const scepter = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.88, 10), goldMat);
      scepter.position.set(0, 0.25, 0.16);
      scepter.rotation.x = 0.35;
      weaponArm.add(scepter);
      const bladeHead = new THREE.Mesh(new THREE.OctahedronGeometry(0.13, 0), steelMat);
      bladeHead.position.set(0, 0.66, 0.30);
      weaponArm.add(bladeHead);
    } else {
      // King
      const armor = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.35, 1.02, 16), stoneMat);
      armor.position.y = 0.81;
      bodyRoot.add(armor);

      const shoulders = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.16, 0.34), goldMat);
      shoulders.position.y = 1.22;
      bodyRoot.add(shoulders);

      const head = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.19, 0.26, 14), stoneMat);
      head.position.y = 1.42;
      bodyRoot.add(head);

      const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.18, 0.16, 12), goldMat);
      crown.position.y = 1.60;
      bodyRoot.add(crown);

      const crossV = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.18, 0.05), goldMat);
      crossV.position.y = 1.75;
      bodyRoot.add(crossV);
      const crossH = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.05, 0.05), goldMat);
      crossH.position.y = 1.76;
      bodyRoot.add(crossH);

      weaponArm.position.set(0.28, 0.96, 0.14);
      const greatsword = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.88, 0.12), steelMat);
      greatsword.position.set(0, 0.28, 0.18);
      greatsword.rotation.x = 0.38;
      weaponArm.add(greatsword);
    }

    // Build Idle, Move, Attack, and Shatter keyframe clips targeting StatueBody & WeaponArm
    const idleClip = new THREE.AnimationClip('Idle', 2.4, [
      new THREE.NumberKeyframeTrack('StatueBody.position[y]', [0, 1.2, 2.4], [0, 0.025, 0]),
      new THREE.NumberKeyframeTrack('WeaponArm.rotation[x]', [0, 1.2, 2.4], [0, -0.08, 0])
    ]);

    const moveClip = new THREE.AnimationClip('Move', 0.8, [
      new THREE.NumberKeyframeTrack('StatueBody.position[y]', [0, 0.2, 0.4, 0.6, 0.8], [0, 0.06, 0, 0.06, 0]),
      new THREE.NumberKeyframeTrack('StatueBody.rotation[z]', [0, 0.2, 0.4, 0.6, 0.8], [0, 0.05, 0, -0.05, 0])
    ]);

    const attackClip = new THREE.AnimationClip('Attack', 1.1, [
      new THREE.NumberKeyframeTrack(
        'WeaponArm.rotation[x]',
        [0, 0.34, 0.58, 0.78, 1.1],
        [0, -1.05, 1.15, 1.32, 0]
      ),
      new THREE.NumberKeyframeTrack(
        'StatueBody.rotation[x]',
        [0, 0.34, 0.58, 0.78, 1.1],
        [0, -0.16, 0.22, 0.26, 0]
      )
    ]);

    const shatterClip = new THREE.AnimationClip('Shatter', 0.4, [
      new THREE.NumberKeyframeTrack('StatueBody.rotation[x]', [0, 0.15, 0.4], [0, -0.28, -0.45])
    ]);

    return {
      scene: root,
      animations: [idleClip, moveClip, attackClip, shatterClip]
    };
  }

  // =========================================================================
  // Asset Loading (Cathedral GLB + 6 Rigged Piece GLBs with Procedural Fallback)
  // =========================================================================
  const gltfLoader = new GLTFLoader();
  const pieceTemplates = {};
  const activeMixers = [];
  const shatterDebris = [];
  const clock = new THREE.Clock();

  const boardGroup = new THREE.Group();
  scene.add(boardGroup);
  const squareHighlightsGroup = new THREE.Group();
  scene.add(squareHighlightsGroup);
  const boardSquareMeshes = [];

  function buildChessBoardGrid() {
    const tileH = 0.036;
    const sqGeo = new THREE.BoxGeometry(BOARD_SQ_SIZE * 0.985, tileH, BOARD_SQ_SIZE * 0.985);
    const lightSqMat = new THREE.MeshStandardMaterial({
      color: 0xdcd3c2,
      roughness: 0.38,
      metalness: 0.06
    });
    const darkSqMat = new THREE.MeshStandardMaterial({
      color: 0x14171f,
      roughness: 0.28,
      metalness: 0.18
    });

    for (let r = 0; r < 8; r++) {
      for (let c = 0; c < 8; c++) {
        const isLight = (r + c) % 2 === 0;
        const sqMesh = new THREE.Mesh(sqGeo, isLight ? lightSqMat : darkSqMat);
        const pos = boardToWorld(r, c);
        sqMesh.position.set(pos.x, BOARD_SURFACE_Y - tileH * 0.5, pos.z);
        sqMesh.receiveShadow = true;
        sqMesh.userData = { r, c, isSquare: true };
        boardGroup.add(sqMesh);
        boardSquareMeshes.push(sqMesh);
      }
    }

    const halfB = 4.0 * BOARD_SQ_SIZE;
    const rimW = 0.06;
    const rimH = 0.042;
    const horizGeo = new THREE.BoxGeometry(halfB * 2 + rimW * 2, rimH, rimW);
    const vertGeo = new THREE.BoxGeometry(rimW, rimH, halfB * 2);
    for (const s of [-1, 1]) {
      const hBar = new THREE.Mesh(horizGeo, goldTrimMat);
      hBar.position.set(0, BOARD_SURFACE_Y - rimH * 0.45, s * (halfB + rimW * 0.5));
      hBar.receiveShadow = true;
      boardGroup.add(hBar);

      const vBar = new THREE.Mesh(vertGeo, goldTrimMat);
      vBar.position.set(s * (halfB + rimW * 0.5), BOARD_SURFACE_Y - rimH * 0.45, 0);
      vBar.receiveShadow = true;
      boardGroup.add(vBar);
    }
  }

  buildChessBoardGrid();

  const WALL_STONE_LOOKS = [
    {
      name: 'Original Ashlar',
      fullName: 'Original Ashlar',
      useOriginalBaked: true,
      roughness: 0.78,
      normalScale: 1.18,
      colNormalScale: 1.06
    }
  ];

  const FLOOR_STONE_LOOKS = [
    {
      name: 'Abbey Flagstone',
      fullName: 'Abbey Flagstone',
      useOriginalBaked: true,
      roughness: 0.80,
      metalness: 0.02,
      normalScale: 1.18
    }
  ];

  let currentWallStoneLookIdx = 0;
  let currentFloorStoneLookIdx = 0;
  const cathedralWallMats = [];
  const cathedralColumnMats = [];
  const cathedralFloorMats = [];

  const stoneMicroGrainTex = (() => {
    const size = 128;
    const data = new Uint8Array(size * size * 4);
    const fract = (v) => v - Math.floor(v);
    const hash2 = (x, y, s) => fract(Math.sin(x * 127.1 + y * 311.7 + s * 74.7) * 43758.5453);
    const smoothNoise = (u, v, period, seed) => {
      const gx = u * period;
      const gy = v * period;
      const x0 = Math.floor(gx) % period;
      const y0 = Math.floor(gy) % period;
      const x1 = (x0 + 1) % period;
      const y1 = (y0 + 1) % period;
      const fx = gx - Math.floor(gx);
      const fy = gy - Math.floor(gy);
      const sx = fx * fx * (3 - 2 * fx);
      const sy = fy * fy * (3 - 2 * fy);
      const n00 = hash2(x0, y0, seed);
      const n10 = hash2(x1, y0, seed);
      const n01 = hash2(x0, y1, seed);
      const n11 = hash2(x1, y1, seed);
      return (n00 + (n10 - n00) * sx) * (1 - sy) + (n01 + (n11 - n01) * sx) * sy;
    };
    for (let y = 0; y < size; y++) {
      const v = y / size;
      for (let x = 0; x < size; x++) {
        const u = x / size;
        const mG1 = smoothNoise(u, v, 24, 1.7);
        const mG2 = smoothNoise(u, v, 64, 7.3);
        const idx = (y * size + x) * 4;
        data[idx] = Math.max(0, Math.min(255, Math.round(mG1 * 255)));
        data[idx + 1] = Math.max(0, Math.min(255, Math.round(mG2 * 255)));
        data[idx + 2] = Math.max(0, Math.min(255, Math.round((0.5 + (mG1 - mG2) * 0.7) * 255)));
        data[idx + 3] = 255;
      }
    }
    const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.magFilter = THREE.LinearFilter;
    tex.minFilter = THREE.LinearMipmapLinearFilter;
    tex.generateMipmaps = true;
    tex.needsUpdate = true;
    return tex;
  })();

  function applyCathedralStoneRealismShader(mat, isFloor = false) {
    if (!mat || mat.userData.hasRealismStoneShader) return;
    mat.userData.hasRealismStoneShader = true;
    mat.customProgramCacheKey = () => (isFloor ? 'cathedral-floor-realism-v3' : 'cathedral-stone-realism-v3');

    mat.onBeforeCompile = (shader) => {
      shader.uniforms.uCavityStrength = { value: isFloor ? 0.58 : 0.72 };
      shader.uniforms.uMicroDetailStrength = { value: isFloor ? 0.14 : 0.18 };
      shader.uniforms.uFireBounceStrength = { value: isFloor ? 0.16 : 0.24 };
      shader.uniforms.uMicroGrainMap = { value: stoneMicroGrainTex };

      shader.vertexShader = shader.vertexShader.replace(
        '#include <common>',
        `#include <common>
        varying vec3 vStoneWorldPos;`
      );
      shader.vertexShader = shader.vertexShader.replace(
        '#include <worldpos_vertex>',
        `#include <worldpos_vertex>
        vStoneWorldPos = (modelMatrix * vec4(transformed, 1.0)).xyz;`
      );

      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <common>',
        `#include <common>
        varying vec3 vStoneWorldPos;
        uniform float uCavityStrength;
        uniform float uMicroDetailStrength;
        uniform float uFireBounceStrength;
        uniform sampler2D uMicroGrainMap;`
      );

      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <normal_fragment_maps>',
        `float stoneCavityAO = 1.0;
        #include <normal_fragment_maps>
        #ifdef USE_NORMALMAP_TANGENTSPACE
          vec2 rawNrmXY = texture2D(normalMap, vNormalMapUv).xy * 2.0 - 1.0;
          float slopeSq = dot(rawNrmXY, rawNrmXY);
          stoneCavityAO = clamp(1.0 - slopeSq * uCavityStrength, 0.36, 1.0);
        #endif
        vec2 microUv = (vStoneWorldPos.xz + vStoneWorldPos.xy * 0.618) * 0.85;
        vec3 mgSample = texture2D(uMicroGrainMap, microUv).rgb - 0.5;
        float mG1 = mgSample.r;
        float mG2 = mgSample.g;
        vec3 microPerturb = vec3(mG1, mG2, mgSample.b) * uMicroDetailStrength;
        normal = normalize(normal + microPerturb * 0.22);
        diffuseColor.rgb *= mix(0.92, 1.07, clamp(0.5 + (mG1 * 0.65 + mG2 * 0.35), 0.0, 1.0));
        diffuseColor.rgb *= mix(1.0, stoneCavityAO, 0.68);
        roughnessFactor = clamp(roughnessFactor + (1.0 - stoneCavityAO) * 0.34 - mG1 * 0.06, 0.14, 0.99);`
      );

      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <lights_fragment_end>',
        `#include <lights_fragment_end>
        reflectedLight.directDiffuse *= mix(1.0, stoneCavityAO, 0.45);
        reflectedLight.indirectDiffuse *= stoneCavityAO;
        reflectedLight.directSpecular *= stoneCavityAO * stoneCavityAO;
        reflectedLight.indirectSpecular *= stoneCavityAO * stoneCavityAO;

        vec3 toBrazierL = vec3(-3.65, 1.35, 0.0) - vStoneWorldPos;
        vec3 toBrazierR = vec3(3.65, 1.35, 0.0) - vStoneWorldPos;
        float distSqL = dot(toBrazierL, toBrazierL) + 2.6;
        float distSqR = dot(toBrazierR, toBrazierR) + 2.6;
        vec3 wNormal = inverseTransformDirection(normal, viewMatrix);
        float bounceL = max(0.0, dot(wNormal, normalize(toBrazierL)) * 0.65 + 0.35) / distSqL;
        float bounceR = max(0.0, dot(wNormal, normalize(toBrazierR)) * 0.65 + 0.35) / distSqR;
        vec3 fireBounceGI = vec3(1.0, 0.54, 0.20) * (bounceL + bounceR) * 5.2 * uFireBounceStrength * stoneCavityAO;

        vec3 toSideWin = vec3(sign(vStoneWorldPos.x) * 6.8, 3.8, vStoneWorldPos.z) - vStoneWorldPos;
        float sideWinDistSq = dot(toSideWin, toSideWin) + 3.2;
        float sideWinGraze = max(0.0, dot(wNormal, normalize(toSideWin)) * 0.75 + 0.25) / sideWinDistSq;
        vec3 windowGrazeGI = vec3(0.84, 0.89, 0.96) * sideWinGraze * 0.95 * stoneCavityAO;
        reflectedLight.indirectDiffuse += (fireBounceGI + windowGrazeGI) * diffuseColor.rgb;`
      );
    };
    mat.needsUpdate = true;
  }

  function setWallStoneLook() {
    currentWallStoneLookIdx = 0;
    const cfg = WALL_STONE_LOOKS[0];

    for (const mat of cathedralWallMats) {
      mat.map = mat.userData.origMap || mat.map;
      mat.normalMap = mat.userData.origNormalMap || mat.normalMap;
      mat.roughnessMap = mat.userData.origRoughnessMap || mat.roughnessMap;
      mat.emissiveMap = mat.userData.origEmissiveMap || null;
      mat.emissiveIntensity = 0.08;
      mat.roughness = cfg.roughness;
      mat.metalness = 0.02;
      if ('envMapIntensity' in mat) mat.envMapIntensity = 0.45;
      if (mat.color && mat.map) mat.color.setRGB(1, 1, 1);
      if (mat.normalScale) mat.normalScale.set(cfg.normalScale, cfg.normalScale);
      mat.needsUpdate = true;
    }

    for (const mat of cathedralColumnMats) {
      mat.map = mat.userData.origMap || mat.map;
      mat.normalMap = mat.userData.origNormalMap || mat.normalMap;
      mat.roughnessMap = mat.userData.origRoughnessMap || mat.roughnessMap;
      mat.emissiveMap = mat.userData.origEmissiveMap || null;
      mat.emissiveIntensity = 0.08;
      mat.roughness = cfg.roughness;
      mat.metalness = 0.02;
      if ('envMapIntensity' in mat) mat.envMapIntensity = 0.48;
      if (mat.color && mat.map) mat.color.setRGB(1, 1, 1);
      if (mat.normalScale) mat.normalScale.set(cfg.colNormalScale, cfg.colNormalScale);
      mat.needsUpdate = true;
    }

    return { index: 0, name: cfg.name, fullName: cfg.fullName };
  }

  function setFloorStoneLook() {
    currentFloorStoneLookIdx = 0;
    const cfg = FLOOR_STONE_LOOKS[0];

    for (const mat of cathedralFloorMats) {
      mat.map = mat.userData.origMap || mat.map;
      mat.normalMap = mat.userData.origNormalMap || mat.normalMap;
      mat.roughnessMap = mat.userData.origRoughnessMap || mat.roughnessMap;
      mat.emissiveMap = mat.userData.origEmissiveMap || null;
      mat.emissiveIntensity = 0.06;
      mat.roughness = cfg.roughness;
      mat.metalness = cfg.metalness;
      if (mat.color && mat.map) mat.color.setRGB(1, 1, 1);
      if ('envMapIntensity' in mat) mat.envMapIntensity = 0.36;
      if (mat.normalScale) mat.normalScale.set(cfg.normalScale, cfg.normalScale);
      mat.needsUpdate = true;
    }

    return { index: 0, name: cfg.name, fullName: cfg.fullName };
  }

  async function loadAllAssets() {
    const loaderBar = document.getElementById('chess-loader-bar') || document.getElementById('loader-bar');
    const loaderText = document.getElementById('chess-loader-text') || document.getElementById('loader-text');
    const totalItems = PIECE_TYPES.length + 1;

    async function loadGltfModel(baseName) {
      let arrayBuffer = null;
      const b64Candidates = [
        `/assets/glb/${baseName}.glb.gz.b64`,
        `https://www.gstatic.com/aistudio/starter-apps/wizard-chess/glb/${baseName}.glb.gz.b64`
      ];
      for (const url of b64Candidates) {
        try {
          const resB64 = await fetch(url);
          const ct = resB64.headers.get('content-type') || '';
          if (resB64.ok && !ct.includes('text/html')) {
            const b64Text = (await resB64.text()).trim();
            if (b64Text.length > 64 && !b64Text.startsWith('<')) {
              const binStr = atob(b64Text);
              const gzBytes = new Uint8Array(binStr.length);
              for (let i = 0; i < binStr.length; i++) {
                gzBytes[i] = binStr.charCodeAt(i);
              }
              const ds = new DecompressionStream('gzip');
              const stream = new Blob([gzBytes]).stream().pipeThrough(ds);
              arrayBuffer = await new Response(stream).arrayBuffer();
              break;
            }
          }
        } catch (_e) {}
      }

      if (!arrayBuffer) {
        const glbCandidates = [
          `/assets/glb/${baseName}.glb`,
          `https://www.gstatic.com/aistudio/starter-apps/wizard-chess/glb/${baseName}.glb`
        ];
        for (const url of glbCandidates) {
          try {
            const resGlb = await fetch(url);
            const ct = resGlb.headers.get('content-type') || '';
            if (resGlb.ok && !ct.includes('text/html')) {
              const buf = await resGlb.arrayBuffer();
              if (buf && buf.byteLength > 128) {
                const magic = new Uint8Array(buf, 0, 4);
                // 'glTF' magic header check
                if (magic[0] === 0x67 && magic[1] === 0x6c && magic[2] === 0x54 && magic[3] === 0x46) {
                  arrayBuffer = buf;
                  break;
                }
              }
            }
          } catch (_e) {}
        }
      }

      if (!arrayBuffer) {
        throw new Error(`Using procedural 3D asset for ${baseName}`);
      }

      return new Promise((resolve, reject) => {
        gltfLoader.parse(arrayBuffer, './assets/glb/', (gltf) => resolve(gltf), (err) => reject(err));
      });
    }

    let loadedCount = 0;
    function bumpProgress(label) {
      loadedCount++;
      const pct = Math.min(100, Math.round((loadedCount / totalItems) * 100));
      if (loaderBar) loaderBar.style.width = `${pct}%`;
      if (loaderText) loaderText.textContent = label;
    }

    const flameCoreShader = createSculptedFlameTongueShader({
      baseColor: [1.0, 0.96, 0.72],
      midColor: [1.0, 0.64, 0.12],
      tipColor: [1.0, 0.36, 0.03],
      strength: 1.85,
      opacity: 0.92,
      zMin: 0.60,
      zMax: 1.64,
      layerSeed: 0.0
    });
    const flameMidShader = createSculptedFlameTongueShader({
      baseColor: [1.0, 0.78, 0.25],
      midColor: [1.0, 0.40, 0.04],
      tipColor: [0.92, 0.16, 0.01],
      strength: 1.35,
      opacity: 0.82,
      zMin: 0.60,
      zMax: 1.52,
      layerSeed: 2.1
    });
    const flameOuterShader = createSculptedFlameTongueShader({
      baseColor: [1.0, 0.45, 0.06],
      midColor: [0.88, 0.18, 0.015],
      tipColor: [0.45, 0.03, 0.002],
      strength: 0.95,
      opacity: 0.68,
      zMin: 0.60,
      zMax: 1.36,
      layerSeed: 4.4
    });
    const charredEmberLogsShader = createCharredEmberLogsShader();

    // 1. Load Cathedral GLB or build Procedural Gothic Cathedral Sanctum
    const maxAniso = renderer.capabilities.getMaxAnisotropy() || 8;
    await new Promise((resolve) => {
      loadGltfModel('option8_cathedral').then(
        (gltf) => {
          const cathedralRoot = gltf.scene;
          cathedralRoot.position.set(0, 0, -0.65);

          cathedralRoot.traverse((child) => {
            if (!child.isMesh) return;
            child.receiveShadow = true;
            const meshName = child.name || '';
            const mNameFirst = (Array.isArray(child.material) ? child.material[0]?.name : child.material?.name) || '';

            if (meshName.includes('Brazier_Flame_Core') || mNameFirst.includes('Flame_Core')) {
              child.material = flameCoreShader;
              child.castShadow = false;
              child.receiveShadow = false;
              child.renderOrder = 12;
              return;
            }
            if (meshName.includes('Brazier_Flame_Mid') || mNameFirst.includes('Flame_Mid')) {
              stripIcosphereSparksFromFlameGeometry(child.geometry);
              child.material = flameMidShader;
              child.castShadow = false;
              child.receiveShadow = false;
              child.renderOrder = 11;
              return;
            }
            if (meshName.includes('Brazier_Flame_Outer') || mNameFirst.includes('Flame_Outer')) {
              child.material = flameOuterShader;
              child.castShadow = false;
              child.receiveShadow = false;
              child.renderOrder = 10;
              return;
            }
            if (meshName.includes('Embers_Logs') || mNameFirst.includes('Ember')) {
              child.material = charredEmberLogsShader;
              child.castShadow = false;
              child.receiveShadow = false;
              return;
            }

            const isShadowCasterProp =
              meshName.includes('Obsidian_Altar') ||
              meshName.includes('Altar_Golden_Runes');

            const mats = Array.isArray(child.material) ? child.material : [child.material];
            for (const mat of mats) {
              if (!mat) continue;
              const mName = mat.name || '';
              const isAmberGlass =
                mName.includes('Amber') ||
                mName.includes('Narthex_Amber') ||
                meshName.includes('Narthex_Amber');
              const isGlass =
                isAmberGlass ||
                mName.includes('Glass') ||
                mName.includes('Lancet') ||
                mName.includes('Rose') ||
                meshName.includes('Glass') ||
                meshName.includes('Window');
              const isRay = mName.includes('GodRay') || meshName.includes('GodRay');

              for (const texKey of ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'emissiveMap']) {
                if (mat[texKey]) {
                  mat[texKey].anisotropy = maxAniso;
                  mat[texKey].needsUpdate = true;
                }
              }

              if (!mat.userData.origCaptured) {
                mat.userData.origCaptured = true;
                mat.userData.origMap = mat.map || null;
                mat.userData.origNormalMap = mat.normalMap || null;
                mat.userData.origRoughnessMap = mat.roughnessMap || null;
                mat.userData.origEmissiveMap = mat.emissiveMap || null;
              }

              if (isAmberGlass) {
                mat.vertexColors = false;
                mat.color = new THREE.Color(0xffe6b8);
                mat.emissive = new THREE.Color(0xffa033);
                mat.emissiveIntensity = 2.45;
                mat.roughness = 0.15;
                mat.metalness = 0.0;
                mat.side = THREE.DoubleSide;
                child.castShadow = false;
              } else if (isGlass) {
                mat.vertexColors = false;
                mat.color = new THREE.Color(0xdbeeff);
                mat.emissive = new THREE.Color(0x68a8ff);
                mat.emissiveIntensity = 2.65;
                mat.roughness = 0.15;
                mat.metalness = 0.0;
                mat.side = THREE.DoubleSide;
                child.castShadow = false;
              } else if (isRay) {
                child.visible = false;
              } else {
                if (mat.map) mat.vertexColors = true;
                child.castShadow = isShadowCasterProp;
                if (mName.includes('Floor') || mName.includes('Flagstone') || meshName.includes('Floor')) {
                  applyCathedralStoneRealismShader(mat, true);
                  if (!cathedralFloorMats.includes(mat)) cathedralFloorMats.push(mat);
                } else if (
                  mName.includes('Column_Stone') ||
                  mName.includes('Tracery') ||
                  meshName.includes('Plinth') ||
                  meshName.includes('Tracery')
                ) {
                  applyCathedralStoneRealismShader(mat, false);
                  if (!cathedralColumnMats.includes(mat)) cathedralColumnMats.push(mat);
                } else if (
                  mName.includes('Gothic_Ashlar') ||
                  mName.includes('Ashlar') ||
                  mName.includes('Vault') ||
                  meshName.includes('Cathedral_Stone')
                ) {
                  applyCathedralStoneRealismShader(mat, false);
                  if (!cathedralWallMats.includes(mat)) cathedralWallMats.push(mat);
                }
              }
              mat.needsUpdate = true;
            }
          });

          setWallStoneLook();
          setFloorStoneLook();
          scene.add(cathedralRoot);
          bumpProgress('Cathedral Architecture Loaded...');
          resolve();
        },
        () => {
          const procCathedral = buildProceduralGothicCathedral(
            flameCoreShader,
            flameMidShader,
            flameOuterShader,
            charredEmberLogsShader,
            cathedralWallMats,
            cathedralColumnMats,
            cathedralFloorMats,
            applyCathedralStoneRealismShader
          );
          scene.add(procCathedral);
          bumpProgress('Cathedral Sanctum Summoned...');
          resolve();
        }
      );
    });

    // 2. Load 6 Sculpted & Rigged Chess Piece Models (or build Procedural Sculpted Rigged Statues)
    for (const type of PIECE_TYPES) {
      await new Promise((resolve) => {
        loadGltfModel(`${type}_white`).then(
          (gltf) => {
            const toRemove = [];
            gltf.scene.traverse((child) => {
              const nm = child.name || '';
              if (nm.includes('Icosphere') || nm.includes('glTF_not_exported')) {
                child.visible = false;
                toRemove.push(child);
              }
            });
            for (const rem of toRemove) {
              if (rem.parent) rem.parent.remove(rem);
            }

            const tpl = {
              scene: gltf.scene,
              animations: gltf.animations || []
            };
            pieceTemplates[`${type}_w`] = tpl;
            pieceTemplates[`${type}_b`] = tpl;
            bumpProgress(`Summoned ${type.toUpperCase()} Statue...`);
            resolve();
          },
          () => {
            const tpl = buildProceduralChessPieceTemplate(type);
            pieceTemplates[`${type}_w`] = tpl;
            pieceTemplates[`${type}_b`] = tpl;
            bumpProgress(`Sculpted ${type.toUpperCase()} Statue...`);
            resolve();
          }
        );
      });
    }

    document.getElementById('chess-loading-overlay')?.classList.add('hidden');
  }

  // =========================================================================
  // Chess Game State, Complete Move Rules, and AI Engine
  // =========================================================================
  const boardState = Array.from({ length: 8 }, () => Array(8).fill(null));
  let currentTurn = 'w';
  let selectedSquare = null;
  let validMoves = [];
  let isAnimatingMove = false;
  let gameOver = false;
  let capturedByWhite = 0;
  let capturedByBlack = 0;

  let gameMode = 'single';
  let playerColor = 'w';
  const aiAutoPlay = true;
  let aiTimer = null;

  const cameraTelemetry = {
    lastAttackSamples: [],
    lastSpaceMoveSamples: [],
    attackCount: 0,
    maxStepDelta: 0,
    columnDeflections: 0,
    minColumnClearance: Infinity,
    lastColumnClearance: Infinity
  };
  window.__wizardChessTelemetry = cameraTelemetry;

  let activeCamTransition = null;

  function flushOrbitControlsDamping() {
    const wasDamping = orbitControls.enableDamping;
    orbitControls.enableDamping = false;
    orbitControls.update();
    enforceCathedralBoundsAndSolidColumns(null, camera.position, orbitControls.target);
    camera.lookAt(orbitControls.target);
    orbitControls.enableDamping = wasDamping;
  }

  function smoothCameraTo(targetPos, targetLookAt, duration = 0.75) {
    flushOrbitControlsDamping();
    const clampedPos = targetPos.clone();
    const clampedLook = targetLookAt.clone();
    enforceCathedralBoundsAndSolidColumns(clampedPos, clampedPos, clampedLook);
    activeCamTransition = {
      startPos: camera.position.clone(),
      endPos: clampedPos,
      startTarget: orbitControls.target.clone(),
      endTarget: clampedLook,
      elapsed: 0,
      duration: Math.max(0.05, duration)
    };
  }

  function setCameraForSide(color, immediate = false) {
    const zSign = color === 'b' ? -1 : 1;
    const desiredPos = new THREE.Vector3(0, 2.22, zSign * 2.72);
    const desiredTarget = new THREE.Vector3(0, 0.85, zSign * -0.15);
    if (immediate) {
      activeCamTransition = null;
      camera.position.copy(desiredPos);
      orbitControls.target.copy(desiredTarget);
      flushOrbitControlsDamping();
    } else {
      smoothCameraTo(desiredPos, desiredTarget, 0.8);
    }
  }

  function instantiatePiece(type, color, r, c) {
    const tpl = pieceTemplates[`${type}_${color}`];
    let root;
    let mixer = null;
    const actions = {};

    if (tpl && tpl.scene) {
      root = SkeletonUtils.clone(tpl.scene);
      const primaryMat = color === 'w' ? whitePieceMat : blackPieceMat;
      root.traverse((child) => {
        const nm = child.name || '';
        if (nm.includes('Icosphere') || nm.includes('glTF_not_exported')) {
          child.visible = false;
          return;
        }
        if (child.isMesh) {
          const mName = child.material?.name || '';
          if (mName.includes('Gold') || mName.includes('Trim') || mName.includes('Bronze') || mName.includes('Glow')) {
            child.material = goldTrimMat;
          } else if (mName.includes('Steel')) {
            child.material = forgedSteelMat;
          } else {
            child.material = primaryMat;
          }
          child.castShadow = true;
          child.receiveShadow = true;
        }
      });
      mixer = new THREE.AnimationMixer(root);
      for (const clip of tpl.animations) {
        actions[clip.name] = mixer.clipAction(clip);
      }
      activeMixers.push(mixer);
    } else {
      root = new THREE.Mesh(
        new THREE.CylinderGeometry(0.1, 0.14, 0.42, 16),
        color === 'w' ? whitePieceMat : blackPieceMat
      );
    }

    const worldPos = boardToWorld(r, c);
    root.position.copy(worldPos);
    const scale = BOARD_SQ_SIZE;
    root.scale.set(scale, scale, scale);
    root.rotation.y = color === 'w' ? Math.PI : 0;
    scene.add(root);

    const pieceObj = {
      type,
      color,
      r,
      c,
      mesh: root,
      mixer,
      actions,
      currentAction: null,
      hasMoved: false
    };

    root.traverse((child) => {
      child.userData.piece = pieceObj;
    });

    playPieceClip(pieceObj, 'Idle', true, 0);
    return pieceObj;
  }

  const ATTACK_SYNC_PROFILES = {
    pawn:   { timeScale: 1.15, swingStartClip: 0.36, contactClip: 0.60, blowClip: 0.78, maxLunge: 0.095 },
    king:   { timeScale: 1.10, swingStartClip: 0.34, contactClip: 0.56, blowClip: 0.75, maxLunge: 0.080 },
    queen:  { timeScale: 1.08, swingStartClip: 0.35, contactClip: 0.58, blowClip: 0.77, maxLunge: 0.065 },
    rook:   { timeScale: 1.06, swingStartClip: 0.35, contactClip: 0.58, blowClip: 0.77, maxLunge: 0.055 },
    knight: { timeScale: 1.08, swingStartClip: 0.35, contactClip: 0.58, blowClip: 0.77, maxLunge: 0.060 },
    bishop: { timeScale: 1.08, swingStartClip: 0.35, contactClip: 0.58, blowClip: 0.77, maxLunge: 0.065 }
  };

  function playPieceClip(piece, clipKeyword, loop = true, fadeSeconds = 0.18) {
    if (!piece || !piece.actions) return;
    const lowerKw = clipKeyword.toLowerCase();
    const key = Object.keys(piece.actions).find((k) =>
      k.toLowerCase().includes(lowerKw)
    );
    if (!key) return;
    const nextAction = piece.actions[key];
    const isIdle = lowerKw.includes('idle');
    const isAttack = lowerKw.includes('attack');
    if (piece.currentAction && piece.currentAction !== nextAction) {
      piece.currentAction.fadeOut(fadeSeconds);
    }
    nextAction.reset();
    nextAction.setLoop(loop ? THREE.LoopRepeat : THREE.LoopOnce, loop ? Infinity : 1);
    nextAction.clampWhenFinished = !loop;
    if (isAttack) {
      const prof = ATTACK_SYNC_PROFILES[piece.type] || ATTACK_SYNC_PROFILES.queen;
      nextAction.timeScale = prof.timeScale;
    } else {
      nextAction.timeScale = 0.81;
    }
    if (isIdle && (!fadeSeconds || fadeSeconds <= 0.01)) {
      nextAction.time = ((piece.r * 5 + piece.c * 3) % 16) * 0.11;
    }
    nextAction.fadeIn(fadeSeconds).play();
    piece.currentAction = nextAction;
    if (piece.mixer) {
      piece.mixer.update(0.016);
    }
    renderer.shadowMap.needsUpdate = true;
  }

  function clearAllPieces() {
    for (let r = 0; r < 8; r++) {
      for (let c = 0; c < 8; c++) {
        if (boardState[r][c] && boardState[r][c].mesh) {
          scene.remove(boardState[r][c].mesh);
        }
        boardState[r][c] = null;
      }
    }
    activeMixers.length = 0;
  }

  let moveHistory = [];
  let activeDuelSavedCam = null;
  const activeMoveTweens = [];
  let activeMoveSound = null;
  const checkmateState = {
    active: false,
    bannerVisible: false,
    defeatedColor: null,
    winnerColor: null,
    kingFallAngleDeg: 0,
    phase: 'none'
  };

  function clearCheckmateSequence() {
    checkmateState.active = false;
    checkmateState.bannerVisible = false;
    checkmateState.defeatedColor = null;
    checkmateState.winnerColor = null;
    checkmateState.kingFallAngleDeg = 0;
    checkmateState.phase = 'none';
    const overlay = document.getElementById('checkmate-overlay');
    if (overlay) {
      overlay.classList.remove('visible');
    }
  }

  function captureBoardSnapshot() {
    return {
      currentTurn,
      gameOver,
      capturedByWhite,
      capturedByBlack,
      cells: boardState.map((row) =>
        row.map((p) => (p ? { type: p.type, color: p.color, hasMoved: Boolean(p.hasMoved) } : null))
      )
    };
  }

  function restoreBoardSnapshot(snap) {
    if (!snap) return false;
    if (aiTimer) {
      clearTimeout(aiTimer);
      aiTimer = null;
    }
    activeMoveTweens.length = 0;
    activeMoveSound?.stop(false);
    clearCheckmateSequence();
    for (const d of shatterDebris) {
      if (d.mesh) scene.remove(d.mesh);
    }
    shatterDebris.length = 0;
    impactFlashLight.intensity = 0;
    if (activeDuelSavedCam) {
      camera.position.copy(activeDuelSavedCam.pos);
      orbitControls.target.copy(activeDuelSavedCam.target);
      activeDuelSavedCam = null;
    }
    orbitControls.enabled = true;
    orbitControls.update();

    clearAllPieces();
    clearSquareHighlights();
    selectedSquare = null;
    validMoves = [];
    isAnimatingMove = false;
    currentTurn = snap.currentTurn;
    gameOver = snap.gameOver;
    capturedByWhite = snap.capturedByWhite;
    capturedByBlack = snap.capturedByBlack;

    for (let r = 0; r < 8; r++) {
      for (let c = 0; c < 8; c++) {
        const cell = snap.cells[r][c];
        if (cell) {
          const inst = instantiatePiece(cell.type, cell.color, r, c);
          inst.hasMoved = Boolean(cell.hasMoved);
          boardState[r][c] = inst;
        }
      }
    }

    renderer.shadowMap.needsUpdate = true;
    updateTurnUI();
    return true;
  }

  function resetChessBoard(orientCamera = true) {
    if (aiTimer) {
      clearTimeout(aiTimer);
      aiTimer = null;
    }
    activeMoveTweens.length = 0;
    activeMoveSound?.stop(false);
    clearCheckmateSequence();
    if (activeDuelSavedCam) {
      camera.position.copy(activeDuelSavedCam.pos);
      orbitControls.target.copy(activeDuelSavedCam.target);
      activeDuelSavedCam = null;
    }
    orbitControls.enabled = true;
    clearAllPieces();
    clearSquareHighlights();
    selectedSquare = null;
    validMoves = [];
    currentTurn = 'w';
    isAnimatingMove = false;
    gameOver = false;
    capturedByWhite = 0;
    capturedByBlack = 0;
    moveHistory = [];

    const backRow = ['rook', 'knight', 'bishop', 'queen', 'king', 'bishop', 'knight', 'rook'];
    for (let c = 0; c < 8; c++) {
      boardState[7][c] = instantiatePiece(backRow[c], 'w', 7, c);
      boardState[6][c] = instantiatePiece('pawn', 'w', 6, c);
      boardState[1][c] = instantiatePiece('pawn', 'b', 1, c);
      boardState[0][c] = instantiatePiece(backRow[c], 'b', 0, c);
    }

    if (orientCamera) {
      const viewSide = playerColor === 'b' ? 'b' : 'w';
      playerCamSide = viewSide;
      setActiveCamButton('btn-cam-player');
      setCameraForSide(viewSide, false);
    }

    renderer.shadowMap.needsUpdate = true;
    updateTurnUI();
    maybeScheduleAIMove();
  }

  // =========================================================================
  // Legal Chess Move Generation (Including Check Filtering & Castling)
  // =========================================================================
  function getPseudoMovesForPiece(r, c, board = boardState) {
    const piece = board[r][c];
    if (!piece) return [];
    const moves = [];
    const { type, color } = piece;
    const dir = color === 'w' ? -1 : 1;

    const inBounds = (nr, nc) => nr >= 0 && nr < 8 && nc >= 0 && nc < 8;
    const addMove = (nr, nc) => {
      if (!inBounds(nr, nc)) return false;
      const target = board[nr][nc];
      if (!target) {
        moves.push({ r: nr, c: nc, capture: false });
        return true;
      } else if (target.color !== color) {
        moves.push({ r: nr, c: nc, capture: true });
        return false;
      }
      return false;
    };

    if (type === 'pawn') {
      if (inBounds(r + dir, c) && !board[r + dir][c]) {
        moves.push({ r: r + dir, c, capture: false });
        const startRow = color === 'w' ? 6 : 1;
        if (r === startRow && !board[r + dir * 2][c]) {
          moves.push({ r: r + dir * 2, c, capture: false });
        }
      }
      for (const dc of [-1, 1]) {
        if (inBounds(r + dir, c + dc)) {
          const target = board[r + dir][c + dc];
          if (target && target.color !== color) {
            moves.push({ r: r + dir, c: c + dc, capture: true });
          }
        }
      }
    } else if (type === 'knight') {
      const jumps = [[-2,-1],[-2,1],[-1,-2],[-1,2],[1,-2],[1,2],[2,-1],[2,1]];
      for (const [dr, dc] of jumps) addMove(r + dr, c + dc);
    } else if (type === 'king') {
      for (let dr = -1; dr <= 1; dr++) {
        for (let dc = -1; dc <= 1; dc++) {
          if (dr !== 0 || dc !== 0) addMove(r + dr, c + dc);
        }
      }
    } else {
      const dirs = [];
      if (type === 'rook' || type === 'queen') dirs.push([-1,0],[1,0],[0,-1],[0,1]);
      if (type === 'bishop' || type === 'queen') dirs.push([-1,-1],[-1,1],[1,-1],[1,1]);
      for (const [dr, dc] of dirs) {
        for (let step = 1; step < 8; step++) {
          if (!addMove(r + dr * step, c + dc * step)) break;
        }
      }
    }
    return moves;
  }

  function isKingInCheck(color, board = boardState) {
    let kingR = -1;
    let kingC = -1;
    for (let r = 0; r < 8; r++) {
      for (let c = 0; c < 8; c++) {
        const p = board[r][c];
        if (p && p.color === color && p.type === 'king') {
          kingR = r;
          kingC = c;
          break;
        }
      }
    }
    if (kingR === -1) return true;
    const oppColor = color === 'w' ? 'b' : 'w';
    for (let r = 0; r < 8; r++) {
      for (let c = 0; c < 8; c++) {
        const p = board[r][c];
        if (p && p.color === oppColor) {
          const oppMoves = getPseudoMovesForPiece(r, c, board);
          if (oppMoves.some((m) => m.r === kingR && m.c === kingC)) {
            return true;
          }
        }
      }
    }
    return false;
  }

  function getLegalMovesForPiece(r, c) {
    const piece = boardState[r][c];
    if (!piece) return [];
    const pseudo = getPseudoMovesForPiece(r, c, boardState);
    const legal = [];
    for (const m of pseudo) {
      const savedTarget = boardState[m.r][m.c];
      boardState[m.r][m.c] = piece;
      boardState[r][c] = null;
      const inCheck = isKingInCheck(piece.color, boardState);
      boardState[r][c] = piece;
      boardState[m.r][m.c] = savedTarget;
      if (!inCheck) legal.push(m);
    }

    const homeRow = piece.color === 'w' ? 7 : 0;
    if (
      piece.type === 'king' &&
      !piece.hasMoved &&
      r === homeRow &&
      c === 4 &&
      !isKingInCheck(piece.color, boardState)
    ) {
      const kRook = boardState[homeRow][7];
      if (
        kRook &&
        kRook.type === 'rook' &&
        kRook.color === piece.color &&
        !kRook.hasMoved &&
        !boardState[homeRow][5] &&
        !boardState[homeRow][6]
      ) {
        boardState[homeRow][5] = piece;
        boardState[homeRow][4] = null;
        const checkF = isKingInCheck(piece.color, boardState);
        boardState[homeRow][6] = piece;
        boardState[homeRow][5] = null;
        const checkG = isKingInCheck(piece.color, boardState);
        boardState[homeRow][4] = piece;
        boardState[homeRow][6] = null;
        if (!checkF && !checkG) {
          legal.push({ r: homeRow, c: 6, capture: false, castle: 'k', rookFromC: 7, rookToC: 5 });
        }
      }
      const qRook = boardState[homeRow][0];
      if (
        qRook &&
        qRook.type === 'rook' &&
        qRook.color === piece.color &&
        !qRook.hasMoved &&
        !boardState[homeRow][1] &&
        !boardState[homeRow][2] &&
        !boardState[homeRow][3]
      ) {
        boardState[homeRow][3] = piece;
        boardState[homeRow][4] = null;
        const checkD = isKingInCheck(piece.color, boardState);
        boardState[homeRow][2] = piece;
        boardState[homeRow][3] = null;
        const checkC = isKingInCheck(piece.color, boardState);
        boardState[homeRow][4] = piece;
        boardState[homeRow][2] = null;
        if (!checkD && !checkC) {
          legal.push({ r: homeRow, c: 2, capture: false, castle: 'q', rookFromC: 0, rookToC: 3 });
        }
      }
    }

    return legal;
  }

  function getAllLegalMoves(color) {
    const all = [];
    for (let r = 0; r < 8; r++) {
      for (let c = 0; c < 8; c++) {
        const p = boardState[r][c];
        if (p && p.color === color) {
          const moves = getLegalMovesForPiece(r, c);
          for (const m of moves) {
            all.push({ fromR: r, fromC: c, toR: m.r, toC: m.c, capture: m.capture });
          }
        }
      }
    }
    return all;
  }

  // =========================================================================
  // Square Highlights
  // =========================================================================
  function clearSquareHighlights() {
    while (squareHighlightsGroup.children.length > 0) {
      squareHighlightsGroup.remove(squareHighlightsGroup.children[0]);
    }
  }

  function showSquareHighlights(r, c, moves) {
    clearSquareHighlights();
    const selGeo = new THREE.RingGeometry(0.115, 0.155, 32);
    selGeo.rotateX(-Math.PI / 2);
    const selMat = new THREE.MeshBasicMaterial({ color: 0xf5d76e, side: THREE.DoubleSide });
    const selMesh = new THREE.Mesh(selGeo, selMat);
    const selPos = boardToWorld(r, c);
    selMesh.position.set(selPos.x, BOARD_SURFACE_Y + 0.01, selPos.z);
    squareHighlightsGroup.add(selMesh);

    for (const m of moves) {
      const pos = boardToWorld(m.r, m.c);
      if (m.capture) {
        const capGeo = new THREE.RingGeometry(0.12, 0.16, 32);
        capGeo.rotateX(-Math.PI / 2);
        const capMat = new THREE.MeshBasicMaterial({ color: 0xe63946, side: THREE.DoubleSide });
        const capMesh = new THREE.Mesh(capGeo, capMat);
        capMesh.position.set(pos.x, BOARD_SURFACE_Y + 0.012, pos.z);
        squareHighlightsGroup.add(capMesh);
      } else {
        const dotGeo = new THREE.CircleGeometry(0.06, 24);
        dotGeo.rotateX(-Math.PI / 2);
        const dotMat = new THREE.MeshBasicMaterial({
          color: 0x4ea8de,
          transparent: true,
          opacity: 0.85,
          side: THREE.DoubleSide
        });
        const dotMesh = new THREE.Mesh(dotGeo, dotMat);
        dotMesh.position.set(pos.x, BOARD_SURFACE_Y + 0.01, pos.z);
        squareHighlightsGroup.add(dotMesh);
      }
    }
  }

  // =========================================================================
  // Stone Shatter Debris Physics
  // =========================================================================
  const sharedShardGeo = new THREE.DodecahedronGeometry(1, 0);

  function spawnStoneShatter(worldPos, color) {
    const mat = color === 'w' ? whitePieceMat : blackPieceMat;
    for (let i = 0; i < 32; i++) {
      const sz = 0.024 + Math.random() * 0.048;
      const frag = new THREE.Mesh(sharedShardGeo, mat);
      frag.scale.setScalar(sz);
      frag.position.set(
        worldPos.x + (Math.random() - 0.5) * 0.16,
        worldPos.y + 0.10 + Math.random() * 0.28,
        worldPos.z + (Math.random() - 0.5) * 0.16
      );
      frag.castShadow = true;
      scene.add(frag);
      shatterDebris.push({
        mesh: frag,
        baseScale: sz,
        vel: new THREE.Vector3(
          (Math.random() - 0.5) * 2.2,
          1.2 + Math.random() * 2.0,
          (Math.random() - 0.5) * 2.2
        ),
        rotVel: new THREE.Vector3(
          Math.random() * 9,
          Math.random() * 9,
          Math.random() * 9
        ),
        life: 2.2
      });
    }
    impactFlashLight.position.set(worldPos.x, worldPos.y + 0.4, worldPos.z);
    impactFlashLight.intensity = 7.5;
  }

  const PIECE_HEIGHTS = {
    pawn: 0.36,
    rook: 0.46,
    knight: 0.50,
    bishop: 0.51,
    queen: 0.55,
    king: 0.59
  };
  const MIN_PIECE_SEP = 0.318;
  const MELEE_STANDOFF = 0.36;

  // =========================================================================
  // Smooth Attack Camera & Move Execution Choreography
  // =========================================================================
  function executeChessMove(fromR, fromC, toR, toC, options = {}) {
    const piece = boardState[fromR]?.[fromC];
    if (!piece || isAnimatingMove || gameOver) return false;
    if (piece.color !== currentTurn) return false;

    const targetOnDest = boardState[toR]?.[toC];
    if (targetOnDest && targetOnDest.color === piece.color) {
      return false;
    }

    if (!options.fromRemote) {
      const legalForPiece = getLegalMovesForPiece(fromR, fromC);
      if (!legalForPiece.some((m) => m.r === toR && m.c === toC)) {
        return false;
      }
    }

    moveHistory.push({
      snapshot: captureBoardSnapshot(),
      move: {
        color: piece.color,
        pieceType: piece.type,
        fromR,
        fromC,
        toR,
        toC,
        capture: Boolean(targetOnDest),
        promotion: options.promotion || 'queen'
      }
    });

    const captured = targetOnDest;
    const isCapture = Boolean(captured);
    isAnimatingMove = true;
    activeCamTransition = null;
    clearSquareHighlights();
    selectedSquare = null;
    validMoves = [];

    const startPos = boardToWorld(fromR, fromC);
    const endPos = boardToWorld(toR, toC);
    const dx = endPos.x - startPos.x;
    const dz = endPos.z - startPos.z;
    const dist = Math.hypot(dx, dz) || 1;
    const dirX = dx / dist;
    const dirZ = dz / dist;
    const moveHeading = Math.atan2(dx, dz);
    piece.mesh.rotation.y = moveHeading;
    playPieceClip(piece, 'Move', true, 0.10);

    const isCastling = piece.type === 'king' && fromR === toR && Math.abs(toC - fromC) === 2;
    const castleRookFromC = isCastling ? (toC > fromC ? 7 : 0) : -1;
    const castleRookToC = isCastling ? (toC > fromC ? 5 : 3) : -1;
    const castleRook = isCastling ? boardState[fromR][castleRookFromC] : null;
    const castleRookStartPos = castleRook ? boardToWorld(fromR, castleRookFromC) : null;
    const castleRookEndPos = castleRook ? boardToWorld(fromR, castleRookToC) : null;
    if (castleRook && castleRook.mesh) {
      const rDx = castleRookEndPos.x - castleRookStartPos.x;
      const rDz = castleRookEndPos.z - castleRookStartPos.z;
      castleRook.mesh.rotation.y = Math.atan2(rDx, rDz);
      playPieceClip(castleRook, 'Move', true, 0.10);
    }

    if (isCapture && captured && captured.mesh) {
      captured.mesh.rotation.y = Math.atan2(-dx, -dz);
    }

    const stopOffset = isCapture ? Math.min(MELEE_STANDOFF, dist * 0.76) : 0;
    const strikePos = new THREE.Vector3(
      endPos.x - dirX * stopOffset,
      BOARD_SURFACE_Y,
      endPos.z - dirZ * stopOffset
    );

    const bystanders = [];
    for (let r = 0; r < 8; r++) {
      for (let c = 0; c < 8; c++) {
        const other = boardState[r][c];
        if (other && other !== piece && other !== captured && other.mesh) {
          bystanders.push({
            piece: other,
            homePos: boardToWorld(r, c),
            height: PIECE_HEIGHTS[other.type] || 0.45
          });
        }
      }
    }

    const segDx = (isCapture ? strikePos.x : endPos.x) - startPos.x;
    const segDz = (isCapture ? strikePos.z : endPos.z) - startPos.z;
    const segLen = Math.hypot(segDx, segDz) || 0.001;
    const segUx = segDx / segLen;
    const segUz = segDz / segLen;
    const segPerpX = -segUz;
    const segPerpZ = segUx;

    let knightLateralSign = 0;
    let knightVaultPeak = 0;
    if (piece.type === 'knight') {
      let blockedPosSide = false;
      let blockedNegSide = false;
      let maxBlockerHeight = 0;
      for (const b of bystanders) {
        const relX = b.homePos.x - startPos.x;
        const relZ = b.homePos.z - startPos.z;
        const proj = relX * segUx + relZ * segUz;
        if (proj > 0.04 && proj < segLen - 0.04) {
          const signedPerp = relX * segPerpX + relZ * segPerpZ;
          if (Math.abs(signedPerp) < MIN_PIECE_SEP) {
            if (signedPerp >= 0) blockedPosSide = true;
            if (signedPerp <= 0) blockedNegSide = true;
            if (b.height > maxBlockerHeight) maxBlockerHeight = b.height;
          }
        }
      }
      if (blockedPosSide && !blockedNegSide) {
        knightLateralSign = -1;
      } else if (blockedNegSide && !blockedPosSide) {
        knightLateralSign = 1;
      } else if (blockedPosSide && blockedNegSide) {
        knightVaultPeak = maxBlockerHeight + 0.09;
      }
    }

    function resetBystandersToHome() {
      for (const b of bystanders) {
        b.piece.mesh.position.copy(b.homePos);
      }
    }

    const isDiagonalSlide =
      Math.abs(toR - fromR) === Math.abs(toC - fromC) &&
      Math.abs(toR - fromR) >= 1 &&
      piece.type !== 'knight';

    function applyConcreteTrajectory(u, fromVec, toVec) {
      const ease = isCapture ? 0.28 * u + 0.72 * easeInOutCubic(u) : easeInOutCubic(u);
      let bx = fromVec.x + (toVec.x - fromVec.x) * ease;
      let bz = fromVec.z + (toVec.z - fromVec.z) * ease;
      let by = BOARD_SURFACE_Y;

      const archSin = Math.sin(u * Math.PI);

      if (piece.type === 'knight') {
        if (knightLateralSign !== 0) {
          bx += segPerpX * knightLateralSign * 0.165 * archSin;
          bz += segPerpZ * knightLateralSign * 0.165 * archSin;
          by = BOARD_SURFACE_Y + archSin * 0.06;
        } else if (knightVaultPeak > 0) {
          by = BOARD_SURFACE_Y + Math.pow(archSin, 0.65) * knightVaultPeak;
        } else {
          by = BOARD_SURFACE_Y + archSin * 0.06;
        }
      }

      const effectiveMinSep = isDiagonalSlide ? 0.262 : MIN_PIECE_SEP;
      for (const b of bystanders) {
        const hx = b.homePos.x;
        const hz = b.homePos.z;
        const dHomeX = bx - hx;
        const dHomeZ = bz - hz;
        const dHome = Math.hypot(dHomeX, dHomeZ);

        if (by >= BOARD_SURFACE_Y + b.height + 0.025) {
          b.piece.mesh.position.copy(b.homePos);
          continue;
        }

        if (dHome < 0.36 && dHome > 0.001 && knightVaultPeak === 0) {
          const yieldProx = Math.max(0, (0.36 - dHome) / 0.36) * archSin;
          const yieldDist = Math.min(0.068, yieldProx * 0.082);
          b.piece.mesh.position.set(
            hx - (dHomeX / dHome) * yieldDist,
            BOARD_SURFACE_Y,
            hz - (dHomeZ / dHome) * yieldDist
          );
        } else {
          b.piece.mesh.position.copy(b.homePos);
        }

        const curBx = b.piece.mesh.position.x;
        const curBz = b.piece.mesh.position.z;
        const sepX = bx - curBx;
        const sepZ = bz - curBz;
        const sepDist = Math.hypot(sepX, sepZ);

        if (sepDist < effectiveMinSep) {
          if (piece.type === 'knight' && knightVaultPeak > 0) {
            by = Math.max(by, BOARD_SURFACE_Y + b.height + 0.03);
          } else if (sepDist > 0.0001) {
            const push = effectiveMinSep - sepDist;
            bx += (sepX / sepDist) * push;
            bz += (sepZ / sepDist) * push;
          } else {
            bx += segPerpX * effectiveMinSep;
            bz += segPerpZ * effectiveMinSep;
          }
        }
      }

      piece.mesh.position.set(bx, by, bz);
    }

    const savedCamPos = camera.position.clone();
    const savedTarget = orbitControls.target.clone();

    const midPoint = new THREE.Vector3(
      (strikePos.x + endPos.x) * 0.5,
      BOARD_SURFACE_Y + 0.32,
      (strikePos.z + endPos.z) * 0.5
    );

    const perpA = new THREE.Vector3(-dirZ, 0, dirX);
    const perpB = new THREE.Vector3(dirZ, 0, -dirX);
    const camFromMid = new THREE.Vector3().subVectors(savedCamPos, midPoint);
    const prefPerp = camFromMid.dot(perpA) >= 0 ? perpA : perpB;
    const altPerp = prefPerp === perpA ? perpB : perpA;

    function scoreDuelPerpOcclusion(perpVec) {
      let penalty = 0;
      const probes = [
        { perpMul: 1.24, dirMul: -0.34 },
        { perpMul: 0.92, dirMul: 0.14 }
      ];
      for (const pr of probes) {
        const camX = midPoint.x + perpVec.x * pr.perpMul + dirX * pr.dirMul;
        const camZ = midPoint.z + perpVec.z * pr.perpMul + dirZ * pr.dirMul;
        const rayX = midPoint.x - camX;
        const rayZ = midPoint.z - camZ;
        const rayLenSq = Math.max(0.0001, rayX * rayX + rayZ * rayZ);
        for (const b of bystanders) {
          const bPos = b.piece && b.piece.mesh ? b.piece.mesh.position : b.homePos;
          if (!bPos) continue;
          const px = bPos.x - camX;
          const pz = bPos.z - camZ;
          const t = (px * rayX + pz * rayZ) / rayLenSq;
          if (t > 0.10 && t < 0.98) {
            const cx = camX + rayX * t;
            const cz = camZ + rayZ * t;
            const distB = Math.hypot(bPos.x - cx, bPos.z - cz);
            if (distB < 0.44) {
              penalty += (0.44 - distB) * 12.0;
            }
          }
        }
      }
      return penalty;
    }

    const chosenPerp =
      scoreDuelPerpOcclusion(prefPerp) > scoreDuelPerpOcclusion(altPerp) + 0.25 ? altPerp : prefPerp;

    const duelCamMid = new THREE.Vector3(
      midPoint.x + chosenPerp.x * 1.34 - dirX * 0.44,
      BOARD_SURFACE_Y + 0.96,
      midPoint.z + chosenPerp.z * 1.34 - dirZ * 0.44
    );
    const duelCamClose = new THREE.Vector3(
      midPoint.x + chosenPerp.x * 0.92 + dirX * 0.18,
      BOARD_SURFACE_Y + 0.74,
      midPoint.z + chosenPerp.z * 0.92 + dirZ * 0.18
    );
    const duelTargetStart = new THREE.Vector3(
      strikePos.x + dirX * 0.10,
      BOARD_SURFACE_Y + 0.34,
      strikePos.z + dirZ * 0.10
    );
    const duelTargetEnd = new THREE.Vector3(
      endPos.x - dirX * 0.05,
      BOARD_SURFACE_Y + 0.30,
      endPos.z - dirZ * 0.05
    );

    function evalQuadraticBezier(outVec, p0, p1, p2, t) {
      const inv = 1 - t;
      const c0 = inv * inv;
      const c1 = 2 * inv * t;
      const c2 = t * t;
      outVec.set(
        c0 * p0.x + c1 * p1.x + c2 * p2.x,
        c0 * p0.y + c1 * p1.y + c2 * p2.y,
        c0 * p0.z + c1 * p1.z + c2 * p2.z
      );
    }

    if (isCapture) {
      activeDuelSavedCam = {
        pos: savedCamPos.clone(),
        target: savedTarget.clone()
      };
      orbitControls.enabled = false;
      cameraTelemetry.lastAttackSamples = [];
      cameraTelemetry.attackCount += 1;
      cameraTelemetry.maxStepDelta = 0;
    }

    const squaresMoved = Math.max(1, Math.hypot(toR - fromR, toC - fromC));
    const stdMoveDuration = Number((0.64 + Math.max(0, squaresMoved - 1) * 0.14).toFixed(3));
    const atkProfile = ATTACK_SYNC_PROFILES[piece.type] || ATTACK_SYNC_PROFILES.queen;
    const SWING_START_CLIP_TIME = atkProfile.swingStartClip;
    const CONTACT_CLIP_TIME = atkProfile.contactClip;
    const BLOW_CLIP_TIME = atkProfile.blowClip;
    const tApproach = isCapture
      ? Number((0.66 + Math.max(0, squaresMoved - 1) * 0.125).toFixed(3))
      : stdMoveDuration;
    const tContact = isCapture ? tApproach + CONTACT_CLIP_TIME / atkProfile.timeScale : stdMoveDuration;
    const tImpact = isCapture ? tApproach + BLOW_CLIP_TIME / atkProfile.timeScale : stdMoveDuration;
    const tStrikeDone = isCapture ? tImpact + 0.48 : stdMoveDuration;
    const camReturnDist = savedCamPos.distanceTo(duelCamClose);
    const returnDuration = isCapture ? Number((1.18 + Math.min(0.42, camReturnDist * 0.10)).toFixed(3)) : 0;
    const totalDuration = isCapture ? tStrikeDone + returnDuration : stdMoveDuration;

    let elapsed = 0;
    let attackAnimStarted = false;
    let defenderFlinchTriggered = false;
    let shatterTriggered = false;
    let impactActualTime = tImpact;
    const postShatterPiecePos = strikePos.clone();
    const postStrikePiecePos = strikePos.clone();

    const moveSoundCtrl = soundEngine.startStoneMoveSound(piece.type, isCapture, squaresMoved);
    activeMoveSound = moveSoundCtrl;
    if (isCapture && captured) {
      soundEngine.playBattleEngageSound(piece.type, captured.type);
    }

    function finishMove() {
      moveSoundCtrl.stop(!isCapture);
      if (isCapture) {
        soundEngine.playStoneLandingThud(piece.type, 0.78);
      }
      resetBystandersToHome();
      boardState[fromR][fromC] = null;
      boardState[toR][toC] = piece;
      piece.r = toR;
      piece.c = toC;
      piece.hasMoved = true;

      if (isCastling && castleRook) {
        boardState[fromR][castleRookFromC] = null;
        boardState[fromR][castleRookToC] = castleRook;
        castleRook.r = fromR;
        castleRook.c = castleRookToC;
        castleRook.hasMoved = true;
        if (castleRook.mesh) {
          castleRook.mesh.position.copy(castleRookEndPos);
          castleRook.mesh.rotation.y = castleRook.color === 'w' ? Math.PI : 0;
        }
        playPieceClip(castleRook, 'Idle', true, 0.18);
        soundEngine.playStoneLandingThud('rook', 0.85);
      }

      if (piece.type === 'pawn' && (toR === 0 || toR === 7)) {
        scene.remove(piece.mesh);
        const promoted = instantiatePiece('queen', piece.color, toR, toC);
        promoted.hasMoved = true;
        boardState[toR][toC] = promoted;
      } else {
        piece.mesh.position.copy(endPos);
        piece.mesh.rotation.y = piece.color === 'w' ? Math.PI : 0;
        playPieceClip(piece, 'Idle', true, 0.18);
      }

      if (isCapture) {
        if (piece.color === 'w') capturedByWhite += 1;
        else capturedByBlack += 1;
        activeDuelSavedCam = null;
        camera.position.copy(savedCamPos);
        orbitControls.target.copy(savedTarget);
        orbitControls.enabled = true;
        orbitControls.update();
      }

      currentTurn = currentTurn === 'w' ? 'b' : 'w';
      isAnimatingMove = false;
      updateTurnUI();
      maybeScheduleAIMove();
    }

    function stepMove(dt) {
      elapsed += dt;

      if (!isCapture) {
        const u = Math.min(1, elapsed / totalDuration);
        applyConcreteTrajectory(u, startPos, endPos);
        moveSoundCtrl.update(u, Math.max(0, piece.mesh.position.y - BOARD_SURFACE_Y));
        if (isCastling && castleRook && castleRook.mesh) {
          const rEase = easeInOutCubic(u);
          castleRook.mesh.position.set(
            castleRookStartPos.x + (castleRookEndPos.x - castleRookStartPos.x) * rEase,
            BOARD_SURFACE_Y + Math.sin(u * Math.PI) * 0.05,
            castleRookStartPos.z + (castleRookEndPos.z - castleRookStartPos.z) * rEase
          );
        }
        if (u >= 1) {
          finishMove();
          return true;
        }
        return false;
      }

      if (elapsed <= tStrikeDone) {
        const uActive = Math.min(1, elapsed / tStrikeDone);
        const sActive = 0.38 * uActive + 0.62 * easeInOutCubic(uActive);
        evalQuadraticBezier(camera.position, savedCamPos, duelCamMid, duelCamClose, sActive);
        evalQuadraticBezier(orbitControls.target, savedTarget, duelTargetStart, duelTargetEnd, sActive);

        if (elapsed <= tApproach) {
          const u = Math.min(1, elapsed / tApproach);
          applyConcreteTrajectory(u, startPos, strikePos);
          moveSoundCtrl.update(u, Math.max(0, piece.mesh.position.y - BOARD_SURFACE_Y));
        } else {
          if (!attackAnimStarted) {
            attackAnimStarted = true;
            moveSoundCtrl.stop(true);
            soundEngine.playWeaponSwingSound(piece.type);
            playPieceClip(piece, 'Attack', false, 0.08);
          }

          for (const b of bystanders) {
            const dxB = strikePos.x - b.homePos.x;
            const dzB = strikePos.z - b.homePos.z;
            const dB = Math.hypot(dxB, dzB);
            if (dB < 0.42 && dB > 0.001) {
              const yieldDist = ((0.42 - dB) / 0.42) * 0.068;
              b.piece.mesh.position.set(
                b.homePos.x - (dxB / dB) * yieldDist,
                BOARD_SURFACE_Y,
                b.homePos.z - (dzB / dB) * yieldDist
              );
            } else {
              b.piece.mesh.position.copy(b.homePos);
            }
          }

          const atkClipTime = (elapsed - tApproach) * atkProfile.timeScale;

          if (!shatterTriggered && captured && captured.mesh) {
            const stalkLead = 0.028;
            let lungeOffset = 0;
            if (atkClipTime < SWING_START_CLIP_TIME) {
              const windupProgress = Math.min(1, atkClipTime / Math.max(0.05, SWING_START_CLIP_TIME));
              lungeOffset = windupProgress * stalkLead;
            } else {
              const slashPhase = Math.min(
                1,
                (atkClipTime - SWING_START_CLIP_TIME) / Math.max(0.05, BLOW_CLIP_TIME - SWING_START_CLIP_TIME)
              );
              lungeOffset =
                stalkLead + Math.sin(slashPhase * Math.PI * 0.85) * Math.max(0.018, atkProfile.maxLunge - stalkLead);
            }
            piece.mesh.position.set(
              strikePos.x + dirX * lungeOffset,
              BOARD_SURFACE_Y,
              strikePos.z + dirZ * lungeOffset
            );
            if (atkClipTime < CONTACT_CLIP_TIME) {
              captured.mesh.position.copy(endPos);
            } else {
              const shoveProgress = Math.min(
                1,
                (atkClipTime - CONTACT_CLIP_TIME) / Math.max(0.04, BLOW_CLIP_TIME - CONTACT_CLIP_TIME)
              );
              const shoveDist = shoveProgress * 0.045;
              captured.mesh.position.set(
                endPos.x + dirX * shoveDist,
                BOARD_SURFACE_Y,
                endPos.z + dirZ * shoveDist
              );
            }
          }

          if (
            !defenderFlinchTriggered &&
            (atkClipTime >= CONTACT_CLIP_TIME || elapsed >= tContact + 0.06)
          ) {
            defenderFlinchTriggered = true;
            soundEngine.playWeaponClashSound(piece.type, captured ? captured.type : 'pawn');
            if (captured) {
              playPieceClip(captured, 'Shatter', false, 0.04);
              impactFlashLight.position.set(
                endPos.x - dirX * 0.08,
                BOARD_SURFACE_Y + 0.28,
                endPos.z - dirZ * 0.08
              );
              impactFlashLight.intensity = 4.5;
            }
          }

          if (!shatterTriggered && (atkClipTime >= BLOW_CLIP_TIME || elapsed >= tImpact + 0.06)) {
            shatterTriggered = true;
            impactActualTime = elapsed;
            postShatterPiecePos.copy(piece.mesh.position);
            soundEngine.playStoneShatterSound(captured ? captured.type : 'pawn');
            if (captured && captured.mesh) {
              const shatterOrigin = captured.mesh.position.clone();
              scene.remove(captured.mesh);
              spawnStoneShatter(shatterOrigin, captured.color);
            }
          }

          if (shatterTriggered) {
            const postStrikeSpan = Math.max(0.08, tStrikeDone - impactActualTime);
            const uFollow = Math.min(1, Math.max(0, (elapsed - impactActualTime) / postStrikeSpan));
            piece.mesh.position.lerpVectors(postShatterPiecePos, endPos, uFollow * 0.38);
            postStrikePiecePos.copy(piece.mesh.position);
          }

          if (shatterTriggered && elapsed >= impactActualTime && elapsed <= impactActualTime + 0.26) {
            const shakeProgress = (elapsed - impactActualTime) / 0.26;
            const decay = (1 - shakeProgress) * (1 - shakeProgress);
            const amp = 0.024 * decay;
            camera.position.y += Math.sin(shakeProgress * Math.PI * 8) * amp;
          }
        }
      } else {
        const uReturn = Math.min(1, (elapsed - tStrikeDone) / Math.max(0.1, totalDuration - tStrikeDone));
        const easeRet = easeInOutCubic(uReturn);
        const pieceAdvanceBlend = 0.35 * uReturn + 0.65 * easeRet;

        piece.mesh.position.lerpVectors(postStrikePiecePos, endPos, pieceAdvanceBlend);
        camera.position.lerpVectors(duelCamClose, savedCamPos, easeRet);
        orbitControls.target.lerpVectors(duelTargetEnd, savedTarget, easeRet);
      }

      camera.lookAt(orbitControls.target);

      if (elapsed >= totalDuration) {
        finishMove();
        return true;
      }
      return false;
    }

    activeMoveTweens.push(stepMove);
    return true;
  }

  // =========================================================================
  // Single-Player Tactical AI
  // =========================================================================
  function chooseSmartAIMove(color) {
    const legalMoves = getAllLegalMoves(color);
    if (legalMoves.length === 0) return null;

    let bestScore = -Infinity;
    let bestCandidates = [];

    for (const m of legalMoves) {
      const piece = boardState[m.fromR][m.fromC];
      const target = boardState[m.toR][m.toC];
      let score = 0;

      if (target) {
        score += PIECE_VALUES[target.type] * 1.15 - PIECE_VALUES[piece.type] * 0.08;
      }

      const centerDist = Math.abs(3.5 - m.toR) + Math.abs(3.5 - m.toC);
      score += (7 - centerDist) * 8;

      if (piece.type === 'pawn') {
        const advance = color === 'w' ? 6 - m.toR : m.toR - 1;
        score += advance * 12;
      }

      boardState[m.toR][m.toC] = piece;
      boardState[m.fromR][m.fromC] = null;
      const oppColor = color === 'w' ? 'b' : 'w';
      if (isKingInCheck(oppColor, boardState)) {
        score += 45;
      }
      for (let rr = 0; rr < 8; rr++) {
        for (let cc = 0; cc < 8; cc++) {
          const opp = boardState[rr][cc];
          if (opp && opp.color === oppColor) {
            const oppMoves = getPseudoMovesForPiece(rr, cc, boardState);
            if (oppMoves.some((om) => om.r === m.toR && om.c === m.toC)) {
              score -= PIECE_VALUES[piece.type] * 0.75;
              break;
            }
          }
        }
      }
      boardState[m.fromR][m.fromC] = piece;
      boardState[m.toR][m.toC] = target;

      score += (Math.random() - 0.5) * 14;

      if (score > bestScore + 1) {
        bestScore = score;
        bestCandidates = [m];
      } else if (Math.abs(score - bestScore) <= 1) {
        bestCandidates.push(m);
      }
    }

    return bestCandidates[Math.floor(Math.random() * bestCandidates.length)] || legalMoves[0];
  }

  function triggerAIMoveNow() {
    if (isAnimatingMove || gameOver) return false;
    const chosen = chooseSmartAIMove(currentTurn);
    if (!chosen) return false;
    return executeChessMove(chosen.fromR, chosen.fromC, chosen.toR, chosen.toC);
  }

  function maybeScheduleAIMove() {
    if (aiTimer) {
      clearTimeout(aiTimer);
      aiTimer = null;
    }
    if (gameOver || isAnimatingMove) return;
    if (gameMode !== 'single' || !aiAutoPlay) return;

    const aiColor = playerColor === 'w' ? 'b' : 'w';
    if (currentTurn === aiColor) {
      aiTimer = setTimeout(() => {
        aiTimer = null;
        if (
          document.body.dataset.activeGame === 'wizard-chess' &&
          gameMode === 'single' &&
          currentTurn === aiColor &&
          !isAnimatingMove &&
          !gameOver
        ) {
          triggerAIMoveNow();
        }
      }, 540);
    }
  }

  function stepScriptBackward() {
    if (moveHistory.length === 0) return false;
    const lastEntry = moveHistory.pop();
    restoreBoardSnapshot(lastEntry.snapshot);
    return true;
  }

  // =========================================================================
  // Feature 1: Toggle On-Screen UI Off/On for Clean Cinematic View
  // =========================================================================
  const chessStageEl = document.getElementById('wizard-chess-stage');

  function toggleUI(forceHidden) {
    const targetEl = chessStageEl || document.body;
    const shouldHide =
      typeof forceHidden === 'boolean'
        ? forceHidden
        : !targetEl.classList.contains('cinematic-ui-hidden');
    targetEl.classList.toggle('cinematic-ui-hidden', shouldHide);
    const btnHide = document.getElementById('btn-hide-ui');
    if (btnHide) {
      btnHide.textContent = shouldHide ? 'Show UI [H]' : 'Hide UI [H]';
    }
    return shouldHide;
  }

  // =========================================================================
  // Feature 4: Video-Game Style WASD + R/F Translation & Arrow-Key Rotation
  // =========================================================================
  const heldCameraKeys = new Set();
  const CAM_MOVE_KEY_CODES = new Set([
    'KeyW',
    'KeyA',
    'KeyS',
    'KeyD',
    'KeyR',
    'KeyF',
    'ArrowUp',
    'ArrowDown',
    'ArrowLeft',
    'ArrowRight'
  ]);
  let cameraKeySpeedPct = 35;
  let cameraRotSpeedPct = 35;
  const keyMoveVelocity = new THREE.Vector3(0, 0, 0);
  const keyRotVelocity = { yaw: 0, pitch: 0 };

  function setCameraKeySpeedPercent(pct) {
    const clamped = Math.max(1, Math.min(200, Math.round(Number(pct) || 10)));
    cameraKeySpeedPct = clamped;
    const sliderEl = document.getElementById('input-cam-speed');
    const valEl = document.getElementById('cam-speed-val');
    if (sliderEl && Number(sliderEl.value) !== clamped) {
      sliderEl.value = String(clamped);
    }
    if (valEl) {
      valEl.textContent = `${clamped}%`;
    }
    return cameraKeySpeedPct;
  }

  function setCameraRotSpeedPercent(pct) {
    const clamped = Math.max(1, Math.min(200, Math.round(Number(pct) || 10)));
    cameraRotSpeedPct = clamped;
    const sliderEl = document.getElementById('input-rot-speed');
    const valEl = document.getElementById('rot-speed-val');
    if (sliderEl && Number(sliderEl.value) !== clamped) {
      sliderEl.value = String(clamped);
    }
    if (valEl) {
      valEl.textContent = `${clamped}%`;
    }
    return cameraRotSpeedPct;
  }

  const camSpeedSliderEl = document.getElementById('input-cam-speed');
  if (camSpeedSliderEl) {
    camSpeedSliderEl.addEventListener('input', (e) => {
      setCameraKeySpeedPercent(e.target.value);
    });
  }

  const rotSpeedSliderEl = document.getElementById('input-rot-speed');
  if (rotSpeedSliderEl) {
    rotSpeedSliderEl.addEventListener('input', (e) => {
      setCameraRotSpeedPercent(e.target.value);
    });
  }

  function isTypingInInput(el) {
    if (!el) return false;
    const tag = (el.tagName || '').toUpperCase();
    if (tag === 'TEXTAREA' || el.isContentEditable) return true;
    if (tag === 'INPUT') {
      const type = (el.type || '').toLowerCase();
      return type !== 'range' && type !== 'checkbox' && type !== 'button';
    }
    return false;
  }

  window.addEventListener('keydown', (e) => {
    if (document.body.dataset.activeGame !== 'wizard-chess') return;
    if (isTypingInInput(document.activeElement)) return;
    if (e.ctrlKey || e.metaKey || e.altKey) return;

    if (CAM_MOVE_KEY_CODES.has(e.code)) {
      e.preventDefault();
      heldCameraKeys.add(e.code);
      return;
    }

    if (e.code === 'KeyH' || e.code === 'KeyU') {
      e.preventDefault();
      toggleUI();
    }

    if (e.code === 'KeyM') {
      e.preventDefault();
      soundEngine.toggleSound();
    }
  });

  window.addEventListener('keyup', (e) => {
    if (CAM_MOVE_KEY_CODES.has(e.code)) {
      heldCameraKeys.delete(e.code);
    }
  });

  window.addEventListener('blur', () => {
    heldCameraKeys.clear();
  });

  // =========================================================================
  // Feature 7: Checkmate Rigged King Fall-Over Animation & Cathedral Overlay
  // =========================================================================
  function spawnKingFallImpact(worldPos, color) {
    const mat = color === 'w' ? whitePieceMat : blackPieceMat;
    for (let i = 0; i < 18; i++) {
      const sz = 0.015 + Math.random() * 0.028;
      const geo = new THREE.DodecahedronGeometry(sz, 0);
      const frag = new THREE.Mesh(geo, mat);
      frag.position.set(
        worldPos.x + (Math.random() - 0.5) * 0.14,
        BOARD_SURFACE_Y + 0.04 + Math.random() * 0.10,
        worldPos.z + (Math.random() - 0.5) * 0.14
      );
      frag.castShadow = true;
      scene.add(frag);
      shatterDebris.push({
        mesh: frag,
        vel: new THREE.Vector3(
          (Math.random() - 0.5) * 1.45,
          0.65 + Math.random() * 1.25,
          (Math.random() - 0.5) * 1.45
        ),
        rotVel: new THREE.Vector3(
          Math.random() * 8,
          Math.random() * 8,
          Math.random() * 8
        ),
        life: 1.65
      });
    }
    impactFlashLight.position.set(worldPos.x, BOARD_SURFACE_Y + 0.35, worldPos.z);
    impactFlashLight.intensity = 6.2;
  }

  function showCheckmateBanner(winnerColor, defeatedColor) {
    const overlay = document.getElementById('checkmate-overlay');
    const crownEl = document.getElementById('checkmate-crown');
    const titleEl = document.getElementById('checkmate-title');
    const subEl = document.getElementById('checkmate-subtitle');

    const winnerName = winnerColor === 'w' ? 'White' : 'Black';
    const defeatedName = defeatedColor === 'w' ? 'White' : 'Black';
    const isPlayerVictory = winnerColor === playerColor;

    if (isPlayerVictory) {
      soundEngine.playVictorySound();
    } else {
      soundEngine.playDefeatSound();
    }

    if (crownEl) crownEl.textContent = winnerColor === 'w' ? '♔' : '♚';
    if (titleEl) titleEl.textContent = 'Checkmate';
    if (subEl) {
      const outcomePrefix = isPlayerVictory ? 'Victory!' : 'Defeat •';
      subEl.textContent = `${outcomePrefix} ${winnerName} Triumphs • The ${defeatedName} King Has Fallen`;
    }
    if (overlay) {
      overlay.classList.add('visible');
    }
    checkmateState.bannerVisible = true;
  }

  function triggerCheckmateSequence(defeatedColor = currentTurn, winnerColor = null) {
    const actualWinner = winnerColor || (defeatedColor === 'w' ? 'b' : 'w');

    let kingPiece = null;
    let kingR = -1;
    let kingC = -1;
    for (let r = 0; r < 8; r++) {
      for (let c = 0; c < 8; c++) {
        const p = boardState[r][c];
        if (p && p.type === 'king' && p.color === defeatedColor) {
          kingPiece = p;
          kingR = r;
          kingC = c;
          break;
        }
      }
    }

    checkmateState.active = true;
    checkmateState.defeatedColor = defeatedColor;
    checkmateState.winnerColor = actualWinner;
    checkmateState.kingFallAngleDeg = 0;
    checkmateState.phase = 'stagger';

    if (!kingPiece || !kingPiece.mesh) {
      showCheckmateBanner(actualWinner, defeatedColor);
      return false;
    }

    const homePos = boardToWorld(kingR, kingC);
    const forwardDirZ = defeatedColor === 'b' ? 1 : -1;
    const fallDirX = 0.25;
    const fallDirZ = forwardDirZ * 0.968;

    clearSquareHighlights();
    const outerRingGeo = new THREE.RingGeometry(0.135, 0.175, 36);
    outerRingGeo.rotateX(-Math.PI / 2);
    const outerRingMat = new THREE.MeshBasicMaterial({ color: 0xe63946, side: THREE.DoubleSide });
    const outerRing = new THREE.Mesh(outerRingGeo, outerRingMat);
    outerRing.position.set(homePos.x, BOARD_SURFACE_Y + 0.012, homePos.z);
    squareHighlightsGroup.add(outerRing);

    if (kingPiece.currentAction) {
      kingPiece.currentAction.paused = true;
    }

    const baseYaw = defeatedColor === 'w' ? Math.PI : 0;
    const qBaseFacing = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), baseYaw);
    const tiltAxis = new THREE.Vector3(fallDirZ, 0, -fallDirX).normalize();
    const qTilt = new THREE.Quaternion();

    const RIM_RADIUS = 0.135;
    const MAX_FALL_RAD = 1.50;
    const tStagger = 0.36;
    const tImpact = 1.12;
    const tTotal = 1.82;

    let elapsed = 0;
    let impactTriggered = false;
    let bannerShown = false;
    soundEngine.playKingFallSound('stagger');

    function applyKingTopplePose(thetaRad, shudderRoll = 0) {
      const clampedTheta = Math.max(-0.15, Math.min(1.55, thetaRad));
      checkmateState.kingFallAngleDeg = Number(((clampedTheta * 180) / Math.PI).toFixed(1));

      const px = homePos.x + fallDirX * RIM_RADIUS * (1 - Math.cos(clampedTheta));
      const py = BOARD_SURFACE_Y + RIM_RADIUS * Math.sin(Math.max(0, clampedTheta));
      const pz = homePos.z + fallDirZ * RIM_RADIUS * (1 - Math.cos(clampedTheta));
      kingPiece.mesh.position.set(px, py, pz);

      qTilt.setFromAxisAngle(tiltAxis, clampedTheta);
      if (Math.abs(shudderRoll) > 1e-4) {
        const qShudder = new THREE.Quaternion().setFromAxisAngle(
          new THREE.Vector3(fallDirX, 0, fallDirZ),
          shudderRoll
        );
        qTilt.multiply(qShudder);
      }
      kingPiece.mesh.quaternion.copy(qTilt).multiply(qBaseFacing);
    }

    function stepKingFall(dt) {
      if (!checkmateState.active || !kingPiece.mesh) return true;
      elapsed += dt;

      if (!bannerShown && elapsed >= 0.48) {
        bannerShown = true;
        showCheckmateBanner(actualWinner, defeatedColor);
      }

      if (elapsed <= tStagger) {
        checkmateState.phase = 'stagger';
        const u = elapsed / tStagger;
        const shudder = Math.sin(u * Math.PI * 6) * 0.065 * (1 - u * 0.3);
        const initialLean = u * u * 0.12;
        applyKingTopplePose(initialLean, shudder);
      } else if (elapsed <= tImpact) {
        checkmateState.phase = 'topple';
        const u = Math.min(1, (elapsed - tStagger) / (tImpact - tStagger));
        const gravCurve = Math.pow(u, 2.25);
        const theta = 0.12 + (MAX_FALL_RAD - 0.12) * gravCurve;
        applyKingTopplePose(theta, 0);
      } else {
        checkmateState.phase = 'impact';
        if (!impactTriggered) {
          impactTriggered = true;
          soundEngine.playKingFallSound('impact');
          const crownImpactPos = new THREE.Vector3(
            homePos.x + fallDirX * 0.45,
            BOARD_SURFACE_Y,
            homePos.z + fallDirZ * 0.45
          );
          spawnKingFallImpact(crownImpactPos, defeatedColor);
        }

        const uBounce = Math.min(1, (elapsed - tImpact) / (tTotal - tImpact));
        const bounceAmp = 0.13 * Math.pow(1 - uBounce, 1.85);
        const theta = MAX_FALL_RAD - Math.abs(Math.sin(uBounce * Math.PI * 2.0)) * bounceAmp;
        applyKingTopplePose(theta, 0);
      }

      if (elapsed >= tTotal) {
        applyKingTopplePose(MAX_FALL_RAD, 0);
        checkmateState.phase = 'fallen';
        if (!bannerShown) {
          showCheckmateBanner(actualWinner, defeatedColor);
        }
        return true;
      }
      return false;
    }

    activeMoveTweens.push(stepKingFall);
    return true;
  }

  // =========================================================================
  // UI & Turn Status Updates
  // =========================================================================
  function updateTurnUI() {
    const turnDot = document.getElementById('turn-dot');
    const turnText = document.getElementById('turn-text');
    const modeBadge = document.getElementById('mode-badge');
    const btnAiMove = document.getElementById('btn-ai-move');
    const btnSideToggle = document.getElementById('btn-side-toggle');
    const capturedTray = document.getElementById('captured-tray');

    if (turnDot) {
      turnDot.className = 'turn-dot' + (currentTurn === 'b' ? ' black' : '');
    }

    const legalMoves = getAllLegalMoves(currentTurn);
    const inCheck = isKingInCheck(currentTurn, boardState);

    if (legalMoves.length === 0) {
      const wasGameOver = gameOver;
      gameOver = true;
      if (inCheck) {
        const winner = currentTurn === 'w' ? 'Black' : 'White';
        if (turnText) turnText.textContent = `Checkmate — ${winner} Wins`;
        if (!checkmateState.active) {
          triggerCheckmateSequence(currentTurn, currentTurn === 'w' ? 'b' : 'w');
        }
      } else {
        if (turnText) turnText.textContent = 'Stalemate — Draw';
        if (!wasGameOver) {
          soundEngine.playDrawSound();
        }
      }
    } else {
      const turnLabel = currentTurn === 'w' ? 'White to Move' : 'Black to Move';
      const aiColor = playerColor === 'w' ? 'b' : 'w';
      const isAiTurn = gameMode === 'single' && currentTurn === aiColor;
      if (inCheck) {
        if (turnText) turnText.textContent = `${turnLabel} (Check!)`;
        soundEngine.playCheckAlertSound();
      } else if (isAiTurn) {
        if (turnText) turnText.textContent = `${turnLabel} (AI)...`;
      } else {
        if (turnText) turnText.textContent = turnLabel;
      }
    }

    if (modeBadge) {
      modeBadge.textContent = `Playing as ${playerColor === 'w' ? 'White' : 'Black'}`;
    }
    if (btnAiMove) {
      btnAiMove.style.display = 'inline-flex';
    }
    if (btnSideToggle) {
      btnSideToggle.style.display = 'inline-flex';
      btnSideToggle.textContent = playerColor === 'w' ? 'Play as Black' : 'Play as White';
    }
    if (capturedTray) {
      if (capturedByWhite > 0 || capturedByBlack > 0) {
        capturedTray.textContent = `Captured — White: ${capturedByWhite} | Black: ${capturedByBlack}`;
      } else {
        capturedTray.textContent = '';
      }
    }
  }

  // =========================================================================
  // Raycasting & Board Interaction
  // =========================================================================
  const raycaster = new THREE.Raycaster();
  const pointer = new THREE.Vector2();
  let pointerDownPos = { x: 0, y: 0 };

  renderer.domElement.addEventListener('pointerdown', (e) => {
    pointerDownPos = { x: e.clientX, y: e.clientY };
  });

  renderer.domElement.addEventListener('pointerup', (e) => {
    const moveDist = Math.hypot(e.clientX - pointerDownPos.x, e.clientY - pointerDownPos.y);
    if (moveDist > 6) return;
    if (isAnimatingMove || gameOver) return;
    if (gameMode === 'single' && currentTurn !== playerColor && aiTimer !== null) return;

    const rect = renderer.domElement.getBoundingClientRect();
    pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;

    raycaster.setFromCamera(pointer, camera);

    const pieceMeshes = [];
    for (let r = 0; r < 8; r++) {
      for (let c = 0; c < 8; c++) {
        if (boardState[r][c] && boardState[r][c].mesh) {
          pieceMeshes.push(boardState[r][c].mesh);
        }
      }
    }

    const hits = raycaster.intersectObjects([...pieceMeshes, ...boardSquareMeshes], true);
    if (hits.length === 0) {
      clearSquareHighlights();
      selectedSquare = null;
      validMoves = [];
      return;
    }

    let clickedR = -1;
    let clickedC = -1;
    let obj = hits[0].object;
    while (obj) {
      if (obj.userData && obj.userData.piece) {
        clickedR = obj.userData.piece.r;
        clickedC = obj.userData.piece.c;
        break;
      }
      if (obj.userData && obj.userData.isSquare) {
        clickedR = obj.userData.r;
        clickedC = obj.userData.c;
        break;
      }
      obj = obj.parent;
    }

    if (clickedR === -1) return;

    if (selectedSquare) {
      const move = validMoves.find(
        (m) =>
          (m.r === clickedR && m.c === clickedC) ||
          (m.castle && m.r === clickedR && m.rookFromC === clickedC)
      );
      if (move) {
        executeChessMove(selectedSquare.r, selectedSquare.c, move.r, move.c);
        return;
      }
    }

    const clickedPiece = boardState[clickedR][clickedC];
    if (clickedPiece && clickedPiece.color === currentTurn) {
      selectedSquare = { r: clickedR, c: clickedC };
      validMoves = getLegalMovesForPiece(clickedR, clickedC);
      showSquareHighlights(clickedR, clickedC, validMoves);
      soundEngine.playPieceSelectSound(clickedPiece.type);
    } else {
      clearSquareHighlights();
      selectedSquare = null;
      validMoves = [];
    }
  });

  // =========================================================================
  // Camera Presets & HUD Controls
  // =========================================================================
  const camButtons = ['btn-cam-player', 'btn-cam-top', 'btn-cam-side', 'btn-cam-wide'];

  function setActiveCamButton(activeId) {
    for (const id of camButtons) {
      const el = document.getElementById(id);
      if (el) el.classList.toggle('active', id === activeId);
    }
  }

  let playerCamSide = 'w';
  let overheadCamSide = 'w';
  let sideCamSide = 'east';
  let cathedralWideSide = 'north';

  function setCameraPreset(preset) {
    if (preset === 'player') {
      const wasPlayerActive = document.getElementById('btn-cam-player')?.classList.contains('active');
      if (wasPlayerActive) {
        playerCamSide = playerCamSide === 'w' ? 'b' : 'w';
      } else {
        playerCamSide = playerColor === 'b' ? 'b' : 'w';
      }
      setActiveCamButton('btn-cam-player');
      setCameraForSide(playerCamSide, false);
    } else if (preset === 'top') {
      const wasTopActive = document.getElementById('btn-cam-top')?.classList.contains('active');
      if (wasTopActive) {
        overheadCamSide = overheadCamSide === 'w' ? 'b' : 'w';
      } else {
        overheadCamSide = playerColor === 'b' ? 'b' : 'w';
      }
      setActiveCamButton('btn-cam-top');
      const zSign = overheadCamSide === 'b' ? -1 : 1;
      smoothCameraTo(new THREE.Vector3(0, 6.85, zSign * 3.65), new THREE.Vector3(0, 0.78, 0), 0.75);
    } else if (preset === 'side') {
      const wasSideActive = document.getElementById('btn-cam-side')?.classList.contains('active');
      if (wasSideActive) {
        sideCamSide = sideCamSide === 'east' ? 'west' : 'east';
      } else {
        sideCamSide = 'east';
      }
      setActiveCamButton('btn-cam-side');
      const xSign = sideCamSide === 'west' ? -1 : 1;
      smoothCameraTo(new THREE.Vector3(xSign * 2.85, 1.85, 0), new THREE.Vector3(0, 0.84, 0), 0.75);
    } else if (preset === 'wide') {
      const wasWideActive = document.getElementById('btn-cam-wide')?.classList.contains('active');
      if (wasWideActive) {
        cathedralWideSide = cathedralWideSide === 'north' ? 'south' : 'north';
      } else {
        cathedralWideSide = playerColor === 'b' ? 'south' : 'north';
      }
      setActiveCamButton('btn-cam-wide');
      if (cathedralWideSide === 'south') {
        smoothCameraTo(new THREE.Vector3(0, 2.55, -6.65), new THREE.Vector3(0, 1.95, 2.50), 0.85);
      } else {
        smoothCameraTo(new THREE.Vector3(0, 2.55, 6.65), new THREE.Vector3(0, 1.95, -2.50), 0.85);
      }
    }
  }

  document.getElementById('btn-cam-player')?.addEventListener('click', () => setCameraPreset('player'));
  document.getElementById('btn-cam-top')?.addEventListener('click', () => setCameraPreset('top'));
  document.getElementById('btn-cam-side')?.addEventListener('click', () => setCameraPreset('side'));
  document.getElementById('btn-cam-wide')?.addEventListener('click', () => setCameraPreset('wide'));
  document.getElementById('btn-hide-ui')?.addEventListener('click', () => toggleUI());
  document.getElementById('btn-sound-toggle')?.addEventListener('click', () => soundEngine.toggleSound());

  document.getElementById('btn-ai-move')?.addEventListener('click', () => {
    triggerAIMoveNow();
  });

  document.getElementById('btn-side-toggle')?.addEventListener('click', () => {
    playerColor = playerColor === 'w' ? 'b' : 'w';
    resetChessBoard(true);
  });

  document.getElementById('btn-reset')?.addEventListener('click', () => {
    resetChessBoard(true);
  });

  document.getElementById('btn-checkmate-stepback')?.addEventListener('click', () => {
    stepScriptBackward();
  });
  document.getElementById('btn-checkmate-replay')?.addEventListener('click', () => {
    const defCol = checkmateState.defeatedColor || currentTurn;
    const winCol = checkmateState.winnerColor || (defCol === 'w' ? 'b' : 'w');
    triggerCheckmateSequence(defCol, winCol);
  });
  document.getElementById('btn-checkmate-newgame')?.addEventListener('click', () => {
    resetChessBoard(true);
  });
  document.getElementById('btn-checkmate-dismiss')?.addEventListener('click', () => {
    const overlay = document.getElementById('checkmate-overlay');
    if (overlay) overlay.classList.remove('visible');
    checkmateState.bannerVisible = false;
  });

  // Mobile Bottom Sheet Controls Toggle
  const btnMobileControls = document.getElementById('btn-mobile-controls');
  const btnMobileSheetClose = document.getElementById('btn-mobile-sheet-close');
  const mobileSheetBackdrop = document.getElementById('mobile-sheet-backdrop');
  const btnMobileShowUi = document.getElementById('btn-mobile-show-ui');

  function setMobileControlsOpen(open) {
    const targetEl = chessStageEl || document.body;
    targetEl.classList.toggle('mobile-controls-open', Boolean(open));
  }

  btnMobileControls?.addEventListener('click', () => {
    const targetEl = chessStageEl || document.body;
    setMobileControlsOpen(!targetEl.classList.contains('mobile-controls-open'));
  });
  btnMobileSheetClose?.addEventListener('click', () => setMobileControlsOpen(false));
  mobileSheetBackdrop?.addEventListener('click', () => setMobileControlsOpen(false));
  btnMobileShowUi?.addEventListener('click', () => {
    toggleUI(false);
    setMobileControlsOpen(false);
  });

  // =========================================================================
  // Main Animation Loop
  // =========================================================================
  let elapsedTotal = 0;
  let isChessStagePaused = false;

  function stepScene(dt, doRender = true) {
    elapsedTotal += dt;
    const prevCamPos = camera.position.clone();

    for (const mixer of activeMixers) {
      mixer.update(dt);
    }

    for (let i = activeMoveTweens.length - 1; i >= 0; i--) {
      const done = activeMoveTweens[i](dt);
      if (done) activeMoveTweens.splice(i, 1);
    }

    if (!isAnimatingMove) {
      const moveSpeedScale = cameraKeySpeedPct / 100;
      const rotSpeedScale = cameraRotSpeedPct / 100;
      const maxMoveSpeed = 3.2 * moveSpeedScale;
      const maxVertSpeed = 2.6 * moveSpeedScale;
      const maxRotSpeed = 1.2 * rotSpeedScale;

      const forward = new THREE.Vector3().subVectors(orbitControls.target, camera.position);
      forward.y = 0;
      if (forward.lengthSq() < 1e-6) {
        camera.getWorldDirection(forward);
        forward.y = 0;
      }
      forward.normalize();
      const right = new THREE.Vector3(-forward.z, 0, forward.x).normalize();

      const horizDir = new THREE.Vector3(0, 0, 0);
      if (heldCameraKeys.has('KeyW')) horizDir.add(forward);
      if (heldCameraKeys.has('KeyS')) horizDir.sub(forward);
      if (heldCameraKeys.has('KeyD')) horizDir.add(right);
      if (heldCameraKeys.has('KeyA')) horizDir.sub(right);
      if (horizDir.lengthSq() > 1e-6) horizDir.normalize();

      const desiredMoveVel = horizDir.multiplyScalar(maxMoveSpeed);
      if (heldCameraKeys.has('KeyR')) desiredMoveVel.y += maxVertSpeed;
      if (heldCameraKeys.has('KeyF')) desiredMoveVel.y -= maxVertSpeed;

      let desiredYawVel = 0;
      let desiredPitchVel = 0;
      if (heldCameraKeys.has('ArrowLeft')) desiredYawVel += maxRotSpeed;
      if (heldCameraKeys.has('ArrowRight')) desiredYawVel -= maxRotSpeed;
      if (heldCameraKeys.has('ArrowUp')) desiredPitchVel += maxRotSpeed;
      if (heldCameraKeys.has('ArrowDown')) desiredPitchVel -= maxRotSpeed;

      const easeAlpha = 1 - Math.exp(-Math.max(0.001, dt) * 7.5);
      keyMoveVelocity.lerp(desiredMoveVel, easeAlpha);
      keyRotVelocity.yaw += (desiredYawVel - keyRotVelocity.yaw) * easeAlpha;
      keyRotVelocity.pitch += (desiredPitchVel - keyRotVelocity.pitch) * easeAlpha;

      if (keyMoveVelocity.lengthSq() < 1e-8 && desiredMoveVel.lengthSq() === 0) {
        keyMoveVelocity.set(0, 0, 0);
      }
      if (Math.abs(keyRotVelocity.yaw) < 1e-5 && desiredYawVel === 0) keyRotVelocity.yaw = 0;
      if (Math.abs(keyRotVelocity.pitch) < 1e-5 && desiredPitchVel === 0) keyRotVelocity.pitch = 0;

      const hasActiveMove = keyMoveVelocity.lengthSq() > 0;
      const hasActiveRot = keyRotVelocity.yaw !== 0 || keyRotVelocity.pitch !== 0;

      if (hasActiveMove || hasActiveRot) {
        activeCamTransition = null;

        if (hasActiveMove) {
          const moveDelta = keyMoveVelocity.clone().multiplyScalar(dt);
          const beforeMovePos = camera.position.clone();
          camera.position.add(moveDelta);
          enforceCathedralBoundsAndSolidColumns(beforeMovePos, camera.position, orbitControls.target);
          const actualMoveDelta = camera.position.clone().sub(beforeMovePos);
          orbitControls.target.add(actualMoveDelta);
        }

        if (hasActiveRot) {
          const lookOffset = new THREE.Vector3().subVectors(orbitControls.target, camera.position);
          const dist = Math.max(0.5, lookOffset.length());
          const dir = lookOffset.normalize();
          let yaw = Math.atan2(dir.x, dir.z);
          let pitch = Math.asin(Math.max(-0.98, Math.min(0.98, dir.y)));

          yaw += keyRotVelocity.yaw * dt;
          pitch = Math.max(-1.35, Math.min(1.35, pitch + keyRotVelocity.pitch * dt));

          const cosP = Math.cos(pitch);
          const newOffset = new THREE.Vector3(
            Math.sin(yaw) * cosP * dist,
            Math.sin(pitch) * dist,
            Math.cos(yaw) * cosP * dist
          );
          orbitControls.target.copy(camera.position).add(newOffset);
        }

        if (heldCameraKeys.size > 0) {
          document
            .querySelectorAll('#btn-cam-player, #btn-cam-wide, #btn-cam-top, #btn-cam-side')
            .forEach((b) => b.classList.remove('active'));
        }
      }
    }

    if (activeCamTransition && !isAnimatingMove) {
      activeCamTransition.elapsed += dt;
      const u = Math.min(1, activeCamTransition.elapsed / activeCamTransition.duration);
      const ease = easeInOutCubic(u);
      camera.position.lerpVectors(activeCamTransition.startPos, activeCamTransition.endPos, ease);
      orbitControls.target.lerpVectors(activeCamTransition.startTarget, activeCamTransition.endTarget, ease);
      enforceCathedralBoundsAndSolidColumns(prevCamPos, camera.position, orbitControls.target);
      camera.lookAt(orbitControls.target);
      if (u >= 1) {
        activeCamTransition = null;
        flushOrbitControlsDamping();
      }
    } else if (orbitControls.enabled && !isAnimatingMove) {
      orbitControls.update();
      enforceCathedralBoundsAndSolidColumns(prevCamPos, camera.position, orbitControls.target);
      camera.lookAt(orbitControls.target);
    } else if (isAnimatingMove) {
      enforceCathedralBoundsAndSolidColumns(prevCamPos, camera.position, orbitControls.target);
      camera.lookAt(orbitControls.target);
    }

    if (impactFlashLight.intensity > 0) {
      impactFlashLight.intensity = Math.max(0, impactFlashLight.intensity - dt * 28);
    }

    for (let i = shatterDebris.length - 1; i >= 0; i--) {
      const d = shatterDebris[i];
      d.life -= dt;
      if (d.life <= 0) {
        scene.remove(d.mesh);
        shatterDebris.splice(i, 1);
        continue;
      }
      d.vel.y -= 9.8 * dt;
      d.mesh.position.addScaledVector(d.vel, dt);
      if (d.mesh.position.y < BOARD_SURFACE_Y + 0.03) {
        d.mesh.position.y = BOARD_SURFACE_Y + 0.03;
        d.vel.y *= -0.35;
        d.vel.x *= 0.72;
        d.vel.z *= 0.72;
      }
      d.mesh.rotation.x += d.rotVel.x * dt;
      d.mesh.rotation.y += d.rotVel.y * dt;
      d.mesh.rotation.z += d.rotVel.z * dt;
      if (d.life < 0.5) {
        const s = Math.max(0.01, d.life * 2);
        d.mesh.scale.setScalar((d.baseScale || 0.036) * s);
      }
    }

    for (let i = 0; i < brazierFireUniforms.length; i++) {
      brazierFireUniforms[i].uTime.value = elapsedTotal;
    }
    for (let i = 0; i < brazierGlowSprites.length; i++) {
      const sp = brazierGlowSprites[i];
      const baseOp = sp.userData.baseOpacity || 0.4;
      const seed = sp.userData.seed || 0;
      sp.material.opacity =
        baseOp +
        Math.sin(elapsedTotal * 5.2 + seed) * 0.045 +
        Math.cos(elapsedTotal * 8.4 + seed * 1.3) * 0.025;
    }
    for (let i = 0; i < brazierLights.length; i++) {
      const baseInt = brazierLights[i].userData.baseIntensity || 3.2;
      brazierLights[i].intensity =
        baseInt +
        Math.sin(elapsedTotal * 5.6 + i * 1.7) * 0.28 +
        Math.cos(elapsedTotal * 9.1 + i) * 0.16;
    }

    if (isAnimatingMove || activeMoveTweens.length > 0 || shatterDebris.length > 0 || checkmateState.active) {
      renderer.shadowMap.needsUpdate = true;
    }

    if (doRender) {
      renderer.render(scene, camera);
    }
  }

  function animate() {
    requestAnimationFrame(animate);
    if (isChessStagePaused || document.body.dataset.activeGame !== 'wizard-chess') return;
    const dt = Math.min(clock.getDelta(), 0.1);
    stepScene(dt || 0.016, true);
  }

  window.addEventListener('resize', () => {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
  });

  // Expose stage enter/exit lifecycle control for GAME KHELBO Portal Switcher
  window.__wizardChessControl = {
    onEnterGame: () => {
      isChessStagePaused = false;
      clock.getDelta();
      window.dispatchEvent(new Event('resize'));
      renderer.shadowMap.needsUpdate = true;
      maybeScheduleAIMove();
    },
    onExitToHome: () => {
      isChessStagePaused = true;
      activeMoveSound?.stop(false);
      heldCameraKeys.clear();
      if (aiTimer) {
        clearTimeout(aiTimer);
        aiTimer = null;
      }
    }
  };

  window.wizardChess = {
    setCameraPreset,
    executeChessMove,
    triggerAIMoveNow,
    resetChessBoard,
    toggleUI,
    stepScriptBackward,
    triggerCheckmateSequence,
    toggleSound: (force) => soundEngine.toggleSound(force)
  };

  // Startup sequence (returned so the caller can report a failed start)
  return (async () => {
    await loadAllAssets();
    resetChessBoard(true);
    animate();
  })();
}
