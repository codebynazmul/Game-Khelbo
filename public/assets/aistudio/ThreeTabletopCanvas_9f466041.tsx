import React, { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { MatchState, Role, RoundPhase } from '../game/engine';
import { Language } from '../game/i18n';

interface ThreeTabletopCanvasProps {
  shellState: 'title' | 'playing' | 'paused' | 'gameover';
  matchState: MatchState;
  isHoldingPeek: boolean;
  language: Language;
  tableTheme: 'night' | 'day';
  onSelectSuspectFrom3D: (suspectPlayerId: number) => void;
  onToggleHoldPeekFrom3D: (holding: boolean) => void;
}

// Pre-allocated module-scope math scratch objects to avoid GC in animation loop
const _targetCamPos = new THREE.Vector3();
const _targetLookAt = new THREE.Vector3();
const _currentLookAt = new THREE.Vector3(0, 0.8, 0);
const _dummyObj = new THREE.Object3D();
const _raycaster = new THREE.Raycaster();
const _pointerNdc = new THREE.Vector2();

function createAlponaTableTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  // Rich carved rosewood & terracotta courtyard table finish
  const grad = ctx.createRadialGradient(256, 256, 20, 256, 256, 256);
  grad.addColorStop(0, '#5C2412');
  grad.addColorStop(0.55, '#3D170A');
  grad.addColorStop(1, '#240C04');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 512);

  // Traditional Bengali Alpona concentric geometric lotus mandala
  ctx.strokeStyle = 'rgba(253, 230, 138, 0.42)';
  ctx.lineWidth = 3;

  for (const r of [64, 110, 165, 220]) {
    ctx.beginPath();
    ctx.arc(256, 256, r, 0, Math.PI * 2);
    ctx.stroke();
  }

  // 12 Lotus petals
  for (let i = 0; i < 12; i++) {
    const angle = (i / 12) * Math.PI * 2;
    ctx.save();
    ctx.translate(256, 256);
    ctx.rotate(angle);
    ctx.beginPath();
    ctx.moveTo(0, -64);
    ctx.quadraticCurveTo(22, -110, 0, -160);
    ctx.quadraticCurveTo(-22, -110, 0, -64);
    ctx.strokeStyle = i % 2 === 0 ? 'rgba(245, 158, 11, 0.5)' : 'rgba(254, 243, 199, 0.35)';
    ctx.stroke();
    ctx.restore();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

function createChitFaceTexture(
  role: Role,
  maxAnisotropy: number
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 320;
  const ctx = canvas.getContext('2d')!;

  // Handmade vintage paper background
  ctx.fillStyle = '#FDF6E2';
  ctx.fillRect(0, 0, 256, 320);

  // Fold crease lines
  ctx.strokeStyle = 'rgba(180, 130, 70, 0.28)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(0, 160);
  ctx.lineTo(256, 160);
  ctx.moveTo(128, 0);
  ctx.lineTo(128, 320);
  ctx.stroke();

  const meta: Record<
    Role,
    { bn: string; en: string; pts: string; color: string }
  > = {
    [Role.BABU]: { bn: 'বাবু', en: 'BABU', pts: '1000 PTS', color: '#B45309' },
    [Role.POLICE]: { bn: 'পুলিশ', en: 'POLICE', pts: '800 PTS', color: '#1D4ED8' },
    [Role.DAKAT]: { bn: 'ডাকাত', en: 'DAKAT', pts: '500 PTS', color: '#B91C1C' },
    [Role.CHOR]: { bn: 'চোর', en: 'CHOR', pts: '0 / 800', color: '#047857' },
  };

  const info = meta[role];

  ctx.save();
  // Flip canvas 180 deg so when the 3D chit flips over (rotation.z = Math.PI), it reads right-side-up
  ctx.translate(128, 160);
  ctx.rotate(Math.PI);
  ctx.translate(-128, -160);

  // Double border frame
  ctx.strokeStyle = info.color;
  ctx.lineWidth = 8;
  ctx.strokeRect(14, 14, 228, 292);
  ctx.lineWidth = 2;
  ctx.strokeRect(24, 24, 208, 272);

  // Center emblem circle
  ctx.fillStyle = info.color;
  ctx.beginPath();
  ctx.arc(128, 92, 36, 0, Math.PI * 2);
  ctx.fill();

  // Draw crisp vector icon inside emblem circle (zero reliance on system emoji fonts)
  ctx.fillStyle = '#FFFBEB';
  ctx.strokeStyle = '#FFFBEB';
  ctx.lineWidth = 3;
  if (role === Role.BABU) {
    // Crown silhouette
    ctx.beginPath();
    ctx.moveTo(108, 104);
    ctx.lineTo(112, 80);
    ctx.lineTo(128, 92);
    ctx.lineTo(144, 80);
    ctx.lineTo(148, 104);
    ctx.closePath();
    ctx.fill();
  } else if (role === Role.POLICE) {
    // Shield star silhouette
    ctx.beginPath();
    ctx.moveTo(128, 72);
    ctx.lineTo(144, 82);
    ctx.lineTo(138, 106);
    ctx.lineTo(128, 112);
    ctx.lineTo(118, 106);
    ctx.lineTo(112, 82);
    ctx.closePath();
    ctx.stroke();
  } else if (role === Role.DAKAT) {
    // Crossed blades diamond
    ctx.beginPath();
    ctx.moveTo(112, 76);
    ctx.lineTo(144, 108);
    ctx.moveTo(144, 76);
    ctx.lineTo(112, 108);
    ctx.stroke();
  } else {
    // Chor domino mask
    ctx.fillRect(108, 84, 40, 16);
    ctx.fillStyle = info.color;
    ctx.beginPath();
    ctx.arc(119, 92, 4, 0, Math.PI * 2);
    ctx.arc(137, 92, 4, 0, Math.PI * 2);
    ctx.fill();
  }

  // Primary English Role Title
  ctx.fillStyle = '#1C1917';
  ctx.font = 'bold 34px "Fraunces", Georgia, serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(info.en, 128, 174);

  // Bangla Calligraphy Subtitle (rendered once webfont is loaded)
  ctx.fillStyle = info.color;
  ctx.font = 'bold 28px "Hind Siliguri", sans-serif';
  ctx.fillText(info.bn, 128, 218);

  // Points
  ctx.fillStyle = '#44403C';
  ctx.font = 'bold 21px "JetBrains Mono", monospace';
  ctx.fillText(info.pts, 128, 262);
  ctx.restore();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

export const ThreeTabletopCanvas: React.FC<ThreeTabletopCanvasProps> = ({
  shellState,
  matchState,
  isHoldingPeek,
  language,
  tableTheme,
  onSelectSuspectFrom3D,
  onToggleHoldPeekFrom3D,
}) => {
  const mountRef = useRef<HTMLDivElement | null>(null);

  // Keep latest props in a ref so the 60fps loop reads live state without tearing down WebGL
  const stateRef = useRef({
    shellState,
    matchState,
    isHoldingPeek,
    language,
    tableTheme,
    onSelectSuspectFrom3D,
    onToggleHoldPeekFrom3D,
  });

  useEffect(() => {
    stateRef.current = {
      shellState,
      matchState,
      isHoldingPeek,
      language,
      tableTheme,
      onSelectSuspectFrom3D,
      onToggleHoldPeekFrom3D,
    };
  }, [
    shellState,
    matchState,
    isHoldingPeek,
    language,
    tableTheme,
    onSelectSuspectFrom3D,
    onToggleHoldPeekFrom3D,
  ]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    // 1. Detect software WebGL (SwiftShader / llvmpipe) per threejs skill
    const isSoftwareGl = (() => {
      const probeCanvas = document.createElement('canvas');
      const gl = probeCanvas.getContext('webgl2');
      if (!gl) return true;
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
      const gpu = String(gl.getParameter(param));
      gl.getExtension('WEBGL_lose_context')?.loseContext();
      return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
    })();

    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      powerPreference: 'high-performance',
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.12;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.setSize(container.clientWidth || window.innerWidth, container.clientHeight || window.innerHeight);
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const nightBgColor = new THREE.Color(0x140c08);
    const dayBgColor = new THREE.Color(0x2b1b12);
    scene.background = nightBgColor.clone();
    scene.fog = new THREE.FogExp2(0x140c08, 0.038);

    // Mandatory Studio Environment Reflection (RoomEnvironment)
    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    scene.environment = pmremGenerator.fromScene(new RoomEnvironment(), 0.04).texture;
    pmremGenerator.dispose();

    const camera = new THREE.PerspectiveCamera(
      46,
      (container.clientWidth || window.innerWidth) / (container.clientHeight || window.innerHeight),
      0.1,
      100
    );
    camera.position.set(0, 6.2, 6.8);
    camera.lookAt(0, 0.8, 0);

    const maxAniso = renderer.capabilities.getMaxAnisotropy();

    // 2. Balanced Studio & Village-Fair Lighting Rig
    const hemiLight = new THREE.HemisphereLight(0xffedd5, 0x1e1b4b, 0.85);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xffb76b, 1.9);
    keyLight.position.set(4.5, 8.5, 4.0);
    keyLight.castShadow = !isSoftwareGl;
    keyLight.shadow.mapSize.set(1024, 1024);
    keyLight.shadow.camera.near = 1;
    keyLight.shadow.camera.far = 22;
    const d = 6.5;
    keyLight.shadow.camera.left = -d;
    keyLight.shadow.camera.right = d;
    keyLight.shadow.camera.top = d;
    keyLight.shadow.camera.bottom = -d;
    keyLight.shadow.bias = -0.0005;
    scene.add(keyLight);

    const lanternPointLight = new THREE.PointLight(0xff9f43, 2.6, 12, 1.4);
    lanternPointLight.position.set(0, 1.65, 0);
    scene.add(lanternPointLight);

    // 3. Courtyard Ground & Contact Shadow Plane
    const courtyardMat = new THREE.MeshStandardMaterial({
      color: 0x1e110a,
      roughness: 0.92,
      metalness: 0.05,
    });
    const courtyardFloor = new THREE.Mesh(new THREE.CircleGeometry(24, 36), courtyardMat);
    courtyardFloor.rotation.x = -Math.PI / 2;
    courtyardFloor.position.y = 0;
    courtyardFloor.receiveShadow = true;
    scene.add(courtyardFloor);

    // 4. Composite 8-Part Village-Fair Adda Table (`THREE.Group`)
    const tableGroup = new THREE.Group();
    tableGroup.position.set(0, 0, 0);

    const woodDarkMat = new THREE.MeshStandardMaterial({
      color: 0x3b190b,
      roughness: 0.65,
      metalness: 0.12,
    });
    const brassTrimMat = new THREE.MeshStandardMaterial({
      color: 0xf59e0b,
      roughness: 0.25,
      metalness: 0.88,
    });
    const alponaTex = createAlponaTableTexture(maxAniso);
    const tableTopMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: alponaTex,
      roughness: 0.42,
      metalness: 0.15,
    });

    // Part 1: Central Carved Pedestal Column
    const pedestalMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.65, 1.15, 0.78, 16), woodDarkMat);
    pedestalMesh.position.y = 0.39;
    pedestalMesh.castShadow = !isSoftwareGl;
    pedestalMesh.receiveShadow = true;
    tableGroup.add(pedestalMesh);

    // Part 2: Brass Base Foot Ring
    const baseRingMesh = new THREE.Mesh(new THREE.CylinderGeometry(1.22, 1.28, 0.08, 24), brassTrimMat);
    baseRingMesh.position.y = 0.04;
    tableGroup.add(baseRingMesh);

    // Part 3: Main Octagonal Rosewood Tabletop
    const tableTopMesh = new THREE.Mesh(new THREE.CylinderGeometry(3.05, 2.95, 0.14, 16), tableTopMat);
    tableTopMesh.position.y = 0.82;
    tableTopMesh.castShadow = !isSoftwareGl;
    tableTopMesh.receiveShadow = true;
    tableGroup.add(tableTopMesh);

    // Part 4: Raised Brass Outer Rim
    const brassRimMesh = new THREE.Mesh(new THREE.TorusGeometry(3.02, 0.055, 12, 32), brassTrimMat);
    brassRimMesh.rotation.x = Math.PI / 2;
    brassRimMesh.position.y = 0.88;
    tableGroup.add(brassRimMesh);

    // Parts 5..8: 4 Clay Tea Cups ("Bharer Cha") at each corner
    const terracottaMat = new THREE.MeshStandardMaterial({
      color: 0xb45309,
      roughness: 0.78,
      metalness: 0.08,
    });
    const chaiTeaMat = new THREE.MeshStandardMaterial({
      color: 0xd97706,
      roughness: 0.2,
      metalness: 0.1,
    });
    const cupAngles = [Math.PI * 0.25, Math.PI * 0.75, Math.PI * 1.25, Math.PI * 1.75];
    cupAngles.forEach((ang) => {
      const cupGroup = new THREE.Group();
      const cupBody = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.075, 0.18, 14), terracottaMat);
      cupBody.position.y = 0.09;
      const teaSurface = new THREE.Mesh(new THREE.CircleGeometry(0.095, 12), chaiTeaMat);
      teaSurface.rotation.x = -Math.PI / 2;
      teaSurface.position.y = 0.175;
      cupGroup.add(cupBody, teaSurface);
      cupGroup.position.set(Math.cos(ang) * 2.35, 0.89, Math.sin(ang) * 2.35);
      tableGroup.add(cupGroup);
    });

    scene.add(tableGroup);

    // 5. Composite 6-Part Brass Hurricane Lantern at Center of Table
    const lanternGroup = new THREE.Group();
    lanternGroup.position.set(0, 0.89, 0);

    const lanternBase = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.3, 0.12, 16), brassTrimMat);
    lanternBase.position.y = 0.06;

    const glassMat = new THREE.MeshPhysicalMaterial({
      color: 0xffedd5,
      transparent: true,
      opacity: isSoftwareGl ? 0.38 : 0.65,
      roughness: 0.15,
      metalness: 0.1,
      depthWrite: false,
    });
    const glassChimney = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.22, 0.42, 16), glassMat);
    glassChimney.position.y = 0.32;
    glassChimney.renderOrder = 2;

    const flameMat = new THREE.MeshStandardMaterial({
      color: 0xffedd5,
      emissive: 0xff9f1c,
      emissiveIntensity: 3.2,
      roughness: 0.2,
    });
    const flameCore = new THREE.Mesh(new THREE.ConeGeometry(0.07, 0.2, 12), flameMat);
    flameCore.position.y = 0.26;

    const lanternCap = new THREE.Mesh(new THREE.ConeGeometry(0.26, 0.14, 16), brassTrimMat);
    lanternCap.position.y = 0.58;

    const finialRing = new THREE.Mesh(new THREE.TorusGeometry(0.06, 0.015, 8, 16), brassTrimMat);
    finialRing.position.y = 0.68;

    lanternGroup.add(lanternBase, glassChimney, flameCore, lanternCap, finialRing);
    scene.add(lanternGroup);

    // 6. Composite 4 Player Figurines Seated Around the Adda Table
    // Seats: 0 = South (Human, +Z), 1 = West (-X), 2 = North (-Z), 3 = East (+X)
    const seatCoords: [number, number, number, number][] = [
      [0, -0.55, 4.35, Math.PI],   // Player 0 (South looking North, tucked below bottom dock)
      [-3.65, 0, 0, Math.PI / 2],  // Player 1 (West looking East)
      [0, 0, -3.65, 0],            // Player 2 (North looking South)
      [3.65, 0, 0, -Math.PI / 2],  // Player 3 (East looking West)
    ];

    const tunicColors = [0xd97706, 0x0284c7, 0x059669, 0xe11d48];
    const skinMat = new THREE.MeshStandardMaterial({
      color: 0xf6c992,
      roughness: 0.62,
      metalness: 0.05,
    });
    const eyeMat = new THREE.MeshStandardMaterial({
      color: 0x111827,
      roughness: 0.2,
    });

    interface PlayerRig {
      root: THREE.Group;
      headGroup: THREE.Group;
      hatGroups: Record<Role, THREE.Group>;
      suspectSpotlightRing: THREE.Mesh;
    }

    const playerRigs: PlayerRig[] = [];

    for (let pid = 0; pid < 4; pid++) {
      const [sx, sy, sz, rotY] = seatCoords[pid];
      const root = new THREE.Group();
      root.position.set(sx, sy, sz);
      root.rotation.y = rotY;

      // Stool / Pedestal
      const stool = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.52, 0.55, 14), woodDarkMat);
      stool.position.y = 0.275;
      root.add(stool);

      // Kurta / Panjabi Torso
      const tunicMat = new THREE.MeshStandardMaterial({
        color: tunicColors[pid],
        roughness: 0.72,
        metalness: 0.1,
      });
      const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.44, 0.82, 16), tunicMat);
      torso.position.y = 0.95;
      torso.castShadow = !isSoftwareGl;
      root.add(torso);

      // Collar Scarf (Uttoriyo)
      const scarf = new THREE.Mesh(new THREE.TorusGeometry(0.33, 0.055, 8, 16), brassTrimMat);
      scarf.rotation.x = Math.PI / 2;
      scarf.position.y = 1.34;
      root.add(scarf);

      // Head Group
      const headGroup = new THREE.Group();
      headGroup.position.set(0, 1.62, 0);

      const headMesh = new THREE.Mesh(new THREE.SphereGeometry(0.28, 18, 16), skinMat);
      headGroup.add(headMesh);

      const leftEye = new THREE.Mesh(new THREE.SphereGeometry(0.038, 8, 8), eyeMat);
      leftEye.position.set(-0.095, 0.04, 0.245);
      const rightEye = new THREE.Mesh(new THREE.SphereGeometry(0.038, 8, 8), eyeMat);
      rightEye.position.set(0.095, 0.04, 0.245);
      headGroup.add(leftEye, rightEye);

      // Mustache
      const mustache = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.04, 0.06), eyeMat);
      mustache.position.set(0, -0.06, 0.26);
      headGroup.add(mustache);

      // Role-specific headgear props (only shown when that player's role is revealed!)
      const babuHat = new THREE.Group();
      const topHatBrim = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.36, 0.04, 16), eyeMat);
      topHatBrim.position.y = 0.24;
      const topHatCrown = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.22, 0.34, 16), eyeMat);
      topHatCrown.position.y = 0.42;
      const hatBand = new THREE.Mesh(new THREE.CylinderGeometry(0.235, 0.235, 0.06, 16), brassTrimMat);
      hatBand.position.y = 0.29;
      babuHat.add(topHatBrim, topHatCrown, hatBand);
      babuHat.visible = false;
      headGroup.add(babuHat);

      const policeCap = new THREE.Group();
      const capMat = new THREE.MeshStandardMaterial({ color: 0x1d4ed8, roughness: 0.4, metalness: 0.2 });
      const capCrown = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.27, 0.16, 16), capMat);
      capCrown.position.y = 0.26;
      const capVisor = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.03, 0.22), eyeMat);
      capVisor.position.set(0, 0.2, 0.2);
      const capBadge = new THREE.Mesh(new THREE.OctahedronGeometry(0.065), brassTrimMat);
      capBadge.position.set(0, 0.28, 0.29);
      policeCap.add(capCrown, capVisor, capBadge);
      policeCap.visible = false;
      headGroup.add(policeCap);

      const dakatBandana = new THREE.Group();
      const dakatMat = new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.6 });
      const bandanaWrap = new THREE.Mesh(new THREE.TorusGeometry(0.26, 0.065, 8, 18), dakatMat);
      bandanaWrap.rotation.x = Math.PI / 2;
      bandanaWrap.position.y = 0.14;
      dakatBandana.add(bandanaWrap);
      dakatBandana.visible = false;
      headGroup.add(dakatBandana);

      const chorMask = new THREE.Group();
      const maskMat = new THREE.MeshStandardMaterial({ color: 0x065f46, roughness: 0.5 });
      const dominoMask = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.11, 0.12), maskMat);
      dominoMask.position.set(0, 0.04, 0.22);
      chorMask.add(dominoMask);
      chorMask.visible = false;
      headGroup.add(chorMask);

      root.add(headGroup);

      // Suspect Target Ring on Table in front of seat
      const ringMat = new THREE.MeshStandardMaterial({
        color: 0xf59e0b,
        emissive: 0xd97706,
        emissiveIntensity: 1.5,
        roughness: 0.3,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -1,
      });
      const suspectSpotlightRing = new THREE.Mesh(
        new THREE.RingGeometry(0.42, 0.5, 24),
        ringMat
      );
      suspectSpotlightRing.rotation.x = -Math.PI / 2;
      suspectSpotlightRing.position.set(0, 0.905, 1.85);
      suspectSpotlightRing.visible = false;
      root.add(suspectSpotlightRing);

      scene.add(root);

      playerRigs.push({
        root,
        headGroup,
        hatGroups: {
          [Role.BABU]: babuHat,
          [Role.POLICE]: policeCap,
          [Role.DAKAT]: dakatBandana,
          [Role.CHOR]: chorMask,
        },
        suspectSpotlightRing,
      });
    }

    // 7. 4 Interactive 3D Paper Chits (কাগজের চিরকুট) with Pre-Generated Role Face Textures
    const roleFaceTextures: Record<Role, THREE.CanvasTexture> = {
      [Role.BABU]: createChitFaceTexture(Role.BABU, maxAniso),
      [Role.POLICE]: createChitFaceTexture(Role.POLICE, maxAniso),
      [Role.DAKAT]: createChitFaceTexture(Role.DAKAT, maxAniso),
      [Role.CHOR]: createChitFaceTexture(Role.CHOR, maxAniso),
    };

    if (typeof document !== 'undefined' && document.fonts?.ready) {
      document.fonts.ready.then(() => {
        ([Role.BABU, Role.POLICE, Role.DAKAT, Role.CHOR] as const).forEach((r) => {
          const fresh = createChitFaceTexture(r, maxAniso);
          roleFaceTextures[r].image = fresh.image;
          roleFaceTextures[r].needsUpdate = true;
        });
      });
    }

    const parchmentBackMat = new THREE.MeshStandardMaterial({
      color: 0xf5e6c8,
      roughness: 0.75,
      metalness: 0.05,
    });
    const waxSealMat = new THREE.MeshStandardMaterial({
      color: 0xb91c1c,
      roughness: 0.35,
      metalness: 0.2,
    });

    interface ChitRig {
      group: THREE.Group;
      faceMat: THREE.MeshStandardMaterial;
      sealMesh: THREE.Mesh;
      hitProxy: THREE.Mesh;
      playerId: number;
    }

    const chitRigs: ChitRig[] = [];
    const interactableMeshes: THREE.Object3D[] = [];

    const seatChitTargets: [number, number, number, number][] = [
      [0, 0.93, 1.85, 0],
      [-1.85, 0.93, 0, Math.PI / 2],
      [0, 0.93, -1.85, Math.PI],
      [1.85, 0.93, 0, -Math.PI / 2],
    ];

    for (let pid = 0; pid < 4; pid++) {
      const group = new THREE.Group();
      const [tx, ty, tz, rotY] = seatChitTargets[pid];
      group.position.set(tx, ty, tz);
      group.rotation.y = rotY;

      const faceMat = new THREE.MeshStandardMaterial({
        color: 0xffffff,
        map: roleFaceTextures[Role.BABU],
        roughness: 0.55,
        metalness: 0.05,
      });

      // Multi-material box: Top (+Y, index 2) is the folded back with red wax seal;
      // Bottom (-Y, index 3) is the inner calligraphy role face (visible when flipped 180 deg around X/Z)
      const chitMaterials = [
        parchmentBackMat,
        parchmentBackMat,
        parchmentBackMat,
        faceMat,
        parchmentBackMat,
        parchmentBackMat,
      ];

      const chitBody = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.025, 0.78), chitMaterials);
      chitBody.castShadow = !isSoftwareGl;
      chitBody.receiveShadow = true;
      group.add(chitBody);

      // Red lac wax seal on top face
      const sealMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.095, 0.015, 14), waxSealMat);
      sealMesh.position.set(0, 0.018, 0);
      group.add(sealMesh);

      // Invisible enlarged proxy for effortless click/touch raycasting
      const hitProxy = new THREE.Mesh(
        new THREE.BoxGeometry(1.05, 0.65, 1.15),
        new THREE.MeshBasicMaterial({ visible: false })
      );
      hitProxy.userData = { playerId: pid };
      group.add(hitProxy);
      interactableMeshes.push(hitProxy);

      scene.add(group);
      chitRigs.push({
        group,
        faceMat,
        sealMesh,
        hitProxy,
        playerId: pid,
      });
    }

    // 8. Zero-GC Pooled Particle System (`THREE.InstancedMesh`) for Fireflies & Confetti
    const PARTICLE_COUNT = 48;
    const particleGeo = new THREE.PlaneGeometry(0.09, 0.09);
    const particleMat = new THREE.MeshBasicMaterial({
      color: 0xfcd34d,
      side: THREE.DoubleSide,
    });
    const particleMesh = new THREE.InstancedMesh(particleGeo, particleMat, PARTICLE_COUNT);
    particleMesh.frustumCulled = false;

    const particleOffsets = new Float32Array(PARTICLE_COUNT * 3);
    const particleSpeeds = new Float32Array(PARTICLE_COUNT);
    const paletteColors = [
      new THREE.Color(0xfbbf24),
      new THREE.Color(0xf87171),
      new THREE.Color(0x34d399),
      new THREE.Color(0x60a5fa),
    ];

    for (let i = 0; i < PARTICLE_COUNT; i++) {
      const angle = (i / PARTICLE_COUNT) * Math.PI * 2;
      const radius = 1.4 + (i % 7) * 0.55;
      particleOffsets[i * 3] = Math.cos(angle) * radius;
      particleOffsets[i * 3 + 1] = 1.0 + (i % 5) * 0.45;
      particleOffsets[i * 3 + 2] = Math.sin(angle) * radius;
      particleSpeeds[i] = 0.6 + (i % 4) * 0.35;
      particleMesh.setColorAt(i, paletteColors[i % paletteColors.length]);
    }
    particleMesh.instanceMatrix.needsUpdate = true;
    if (particleMesh.instanceColor) particleMesh.instanceColor.needsUpdate = true;
    scene.add(particleMesh);

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    // 9. Pointer / Raycast Interaction on 3D Chits & Suspects
    const getNormalizedPointer = (clientX: number, clientY: number) => {
      const rect = renderer.domElement.getBoundingClientRect();
      _pointerNdc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
      _pointerNdc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    };

    const handlePointerDown = (e: PointerEvent) => {
      const { shellState: sState, matchState: mState } = stateRef.current;
      if (sState !== 'playing') return;

      getNormalizedPointer(e.clientX, e.clientY);
      _raycaster.setFromCamera(_pointerNdc, camera);
      const hits = _raycaster.intersectObjects(interactableMeshes, false);
      if (hits.length === 0) return;

      const clickedPlayerId = hits[0].object.userData?.playerId;
      if (typeof clickedPlayerId !== 'number') return;

      const activePeekPlayerId =
        mState.mode === 'PASS_AND_PLAY' ? mState.activePassPlayerIndex : 0;

      if (mState.phase === RoundPhase.PEEKING && clickedPlayerId === activePeekPlayerId) {
        stateRef.current.onToggleHoldPeekFrom3D(true);
      } else if (
        mState.phase === RoundPhase.POLICE_GUESS &&
        mState.suspectPlayerIds.includes(clickedPlayerId)
      ) {
        const policePlayer = mState.players[mState.policePlayerId];
        if (!policePlayer?.isBot) {
          stateRef.current.onSelectSuspectFrom3D(clickedPlayerId);
        }
      }
    };

    const handlePointerUp = () => {
      if (stateRef.current.isHoldingPeek) {
        stateRef.current.onToggleHoldPeekFrom3D(false);
      }
    };

    renderer.domElement.addEventListener('pointerdown', handlePointerDown);
    window.addEventListener('pointerup', handlePointerUp);

    // 10. ResizeObserver
    const handleResize = () => {
      if (!container) return;
      const w = container.clientWidth || window.innerWidth;
      const h = container.clientHeight || window.innerHeight;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    const resizeObserver = new ResizeObserver(handleResize);
    resizeObserver.observe(container);

    // 11. Paced Animation Loop (`afterDraw` on software WebGL, `requestAnimationFrame` on GPU)
    let frameId = 0;
    let isDisposed = false;
    const clock = new THREE.Clock();

    function afterDraw(cb: () => void) {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync ? gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0) : null;
      gl.flush();
      const poll = () => {
        if (isDisposed) return;
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    }

    function tick() {
      if (isDisposed) return;

      const rawDt = clock.getDelta();
      const dt = Math.min(rawDt, 0.05);
      const elapsed = clock.getElapsedTime();

      const {
        shellState: curShell,
        matchState: curMatch,
        isHoldingPeek: holdingPeek,
        tableTheme: curTheme,
      } = stateRef.current;

      // Atmosphere theme transition
      const targetBg = curTheme === 'day' ? dayBgColor : nightBgColor;
      (scene.background as THREE.Color).lerp(targetBg, 1 - Math.exp(-4 * dt));
      if (scene.fog instanceof THREE.FogExp2) {
        scene.fog.color.copy(scene.background as THREE.Color);
      }
      hemiLight.intensity = curTheme === 'day' ? 1.45 : 0.85;
      keyLight.intensity = curTheme === 'day' ? 2.4 : 1.9;

      // Subtle hurricane lantern flicker
      lanternPointLight.intensity = 2.5 + Math.sin(elapsed * 7.3) * 0.18;

      // Camera Choreography
      if (curShell === 'title') {
        const orbitAngle = elapsed * 0.22;
        _targetCamPos.set(Math.sin(orbitAngle) * 6.8, 4.9, Math.cos(orbitAngle) * 6.8);
        _targetLookAt.set(0, 1.0, 0);
      } else if (curMatch.phase === RoundPhase.ROUND_RESULT || curShell === 'gameover') {
        _targetCamPos.set(0, 5.8, 5.2);
        _targetLookAt.set(0, 0.9, 0);
      } else {
        // Active tabletop angle from South seat looking across the table
        _targetCamPos.set(0, 4.85, 5.75);
        _targetLookAt.set(0, 0.95, -0.35);
      }

      const dampFactor = 1 - Math.exp(-5.5 * dt);
      camera.position.lerp(_targetCamPos, dampFactor);
      _currentLookAt.lerp(_targetLookAt, dampFactor);
      camera.lookAt(_currentLookAt);

      // Update 4 Player Figurines & 4 Paper Chits
      const activePeekPlayerId =
        curMatch.mode === 'PASS_AND_PLAY' ? curMatch.activePassPlayerIndex : 0;

      for (let pid = 0; pid < 4; pid++) {
        const role = curMatch.currentRoles[pid] ?? Role.BABU;
        const playerRig = playerRigs[pid];
        const chitRig = chitRigs[pid];

        // Update chit texture to match assigned role
        if (chitRig.faceMat.map !== roleFaceTextures[role]) {
          chitRig.faceMat.map = roleFaceTextures[role];
          chitRig.faceMat.needsUpdate = true;
        }

        // Determine if this player's role is publicly revealed right now
        const isPubliclyRevealed =
          curMatch.phase === RoundPhase.ROUND_RESULT ||
          curMatch.phase === RoundPhase.SCOREBOARD ||
          curMatch.phase === RoundPhase.MATCH_OVER ||
          (curMatch.phase === RoundPhase.BABU_COMMAND && role === Role.BABU) ||
          (curMatch.phase === RoundPhase.POLICE_GUESS &&
            (role === Role.BABU || role === Role.POLICE));

        // Determine if this chit is currently being privately peeked
        const isPrivatelyPeeking =
          curMatch.phase === RoundPhase.PEEKING &&
          holdingPeek &&
          pid === activePeekPlayerId;

        const shouldShowFace = isPubliclyRevealed || isPrivatelyPeeking;

        // Toggle character headgear only when publicly revealed
        playerRig.hatGroups[Role.BABU].visible = isPubliclyRevealed && role === Role.BABU;
        playerRig.hatGroups[Role.POLICE].visible = isPubliclyRevealed && role === Role.POLICE;
        playerRig.hatGroups[Role.DAKAT].visible = isPubliclyRevealed && role === Role.DAKAT;
        playerRig.hatGroups[Role.CHOR].visible = isPubliclyRevealed && role === Role.CHOR;

        // Gentle idle breathing & head bob on figurines
        playerRig.headGroup.position.y = 1.62 + Math.sin(elapsed * 2.1 + pid * 1.5) * 0.025;
        playerRig.headGroup.rotation.y = Math.sin(elapsed * 1.1 + pid * 2.0) * 0.12;

        // Highlight suspect ring during POLICE_GUESS
        const isSuspectTarget =
          curMatch.phase === RoundPhase.POLICE_GUESS &&
          curMatch.suspectPlayerIds.includes(pid);
        playerRig.suspectSpotlightRing.visible = isSuspectTarget;
        if (isSuspectTarget) {
          const pulse = 1 + Math.sin(elapsed * 6) * 0.08;
          playerRig.suspectSpotlightRing.scale.set(pulse, pulse, 1);
        }

        // Smoothly damp 3D chit position and 3D flip rotation
        const [tx, ty, tz, baseRotY] = seatChitTargets[pid];
        const hoverLift = shouldShowFace ? 0.42 : isSuspectTarget ? 0.14 : 0;
        chitRig.group.position.x = THREE.MathUtils.damp(chitRig.group.position.x, tx, 7, dt);
        chitRig.group.position.y = THREE.MathUtils.damp(
          chitRig.group.position.y,
          ty + hoverLift,
          8,
          dt
        );
        chitRig.group.position.z = THREE.MathUtils.damp(chitRig.group.position.z, tz, 7, dt);
        chitRig.group.rotation.y = THREE.MathUtils.damp(chitRig.group.rotation.y, baseRotY, 7, dt);

        // Flip 180 deg around Z to expose bottom calligraphy face
        const targetFlipZ = shouldShowFace ? Math.PI : 0;
        chitRig.group.rotation.z = THREE.MathUtils.damp(
          chitRig.group.rotation.z,
          targetFlipZ,
          18,
          dt
        );
      }

      // Update pooled fireflies / celebratory confetti particles
      const isCelebration =
        curMatch.phase === RoundPhase.ROUND_RESULT || curShell === 'gameover';
      for (let i = 0; i < PARTICLE_COUNT; i++) {
        const speed = particleSpeeds[i] * (isCelebration ? 2.4 : 0.7);
        const bx = particleOffsets[i * 3];
        const by = particleOffsets[i * 3 + 1];
        const bz = particleOffsets[i * 3 + 2];

        _dummyObj.position.set(
          bx + Math.sin(elapsed * speed + i) * 0.25,
          by + Math.cos(elapsed * speed * 1.2 + i) * 0.35,
          bz + Math.cos(elapsed * speed + i) * 0.25
        );
        _dummyObj.rotation.set(elapsed * 1.5 + i, elapsed * 1.1 + i, 0);
        const s = isCelebration ? 1.35 : 0.65;
        _dummyObj.scale.set(s, s, s);
        _dummyObj.updateMatrix();
        particleMesh.setMatrixAt(i, _dummyObj.matrix);
      }
      particleMesh.instanceMatrix.needsUpdate = true;

      renderer.render(scene, camera);

      if (isSoftwareGl) {
        afterDraw(tick);
      } else {
        frameId = requestAnimationFrame(tick);
      }
    }

    tick();

    return () => {
      isDisposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      resizeObserver.disconnect();
      renderer.domElement.removeEventListener('pointerdown', handlePointerDown);
      window.removeEventListener('pointerup', handlePointerUp);
      renderer.dispose();
    };
  }, []);

  return (
    <div
      ref={mountRef}
      data-testid="three-tabletop-canvas"
      className="fixed inset-0 w-screen h-screen overflow-hidden z-0"
      aria-label="3D Village Mela Tabletop Arena"
    />
  );
};
