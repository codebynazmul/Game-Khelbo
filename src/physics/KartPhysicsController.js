import * as THREE from 'three';
import RAPIER from '@dimforge/rapier3d-compat';

/**
 * Initializes the @dimforge/rapier3d-compat 3D Physics World with colliders for the
 * oak desk, 8 monuments, and 720-sample coaster trimesh, paired with a 60FPS
 * Spline-Assisted Banked Coaster Surface & Raycast Vehicle Controller.
 */
export async function createKartPhysicsController(splineData, manifest, roadGeo) {
  await RAPIER.init();

  const gravity = { x: 0.0, y: -9.81, z: 0.0 };
  const world = new RAPIER.World(gravity);

  // 1. Static Oak Desk Collider (1100 x 25 x 600 mm, top at Y=0)
  const deskBodyDesc = RAPIER.RigidBodyDesc.fixed().setTranslation(0.0, -0.0125, 0.0);
  const deskBody = world.createRigidBody(deskBodyDesc);
  world.createCollider(RAPIER.ColliderDesc.cuboid(0.55, 0.0125, 0.3), deskBody);

  // 2. Static Colliders for the Desk Monuments
  if (manifest && Array.isArray(manifest.desk_objects)) {
    for (const obj of manifest.desk_objects) {
      if (obj.id === 'oak_desk_tabletop') continue;
      const c = obj.center_xyz || obj.base_xyz || obj.mat_center_xyz || [0, 0, 0];
      const d =
        obj.dimensions_wdh ||
        obj.panel_dimensions_wdh ||
        obj.head_dimensions_wdh ||
        obj.mat_dimensions_wdh || [0.06, 0.06, 0.06];
      const bDesc = RAPIER.RigidBodyDesc.fixed().setTranslation(
        c[0],
        c[1] + d[2] * 0.5,
        c[2]
      );
      const body = world.createRigidBody(bDesc);
      world.createCollider(
        RAPIER.ColliderDesc.cuboid(d[0] * 0.5, d[2] * 0.5, d[1] * 0.5),
        body
      );
    }
  }

  // 3. Coaster Roadbed Trimesh Collider inside Rapier World
  if (roadGeo && roadGeo.attributes.position && roadGeo.index) {
    const verts = new Float32Array(roadGeo.attributes.position.array);
    const indices = new Uint32Array(roadGeo.index.array);
    const trackBody = world.createRigidBody(RAPIER.RigidBodyDesc.fixed());
    world.createCollider(RAPIER.ColliderDesc.trimesh(verts, indices), trackBody);
  }

  // 4. Kinematic Position-Based RigidBody for the 1:87 Micro-Kart (18mm x 12mm x 8mm)
  const kartBodyDesc = RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(
    0.0,
    0.036,
    0.255
  );
  const kartBody = world.createRigidBody(kartBodyDesc);
  world.createCollider(
    RAPIER.ColliderDesc.cuboid(0.006, 0.004, 0.009).setRestitution(0.4),
    kartBody
  );

  // -------------------------------------------------------------------------
  // PRECOMPUTE PERIODIC SPLINE TABLE & SECTOR START ARC-LENGTHS
  // -------------------------------------------------------------------------
  const samples = splineData.samples;
  const N = samples.length;
  const totalLength = splineData.total_length_m || 3.8371;

  // C2 Position & Orientation Frame Smoothing:
  // track_spline.json has 18-sample Catmull-Rom knot boundaries in Sector 2 (Cat Helix) and Sector 4 (Lamp Corkscrew)
  // where adjacent tangents jump by up to 8.3°–10.1° across a single 3.1mm segment.
  // A 2-pass [0.2, 0.6, 0.2] position filter + 4-pass circular [1, 2, 3, 2, 1]/9 frame filter removes knot kinks
  // so position and tangent are 100% C2-consistent.
  const smoothPositions = samples.map((s) => new THREE.Vector3().fromArray(s.position));
  for (let pass = 0; pass < 2; pass++) {
    const nextP = smoothPositions.map((v) => v.clone());
    for (let i = 0; i < N; i++) {
      const pPrev = smoothPositions[(i - 1 + N) % N];
      const pCurr = smoothPositions[i];
      const pNext = smoothPositions[(i + 1) % N];
      nextP[i]
        .copy(pCurr)
        .multiplyScalar(0.6)
        .addScaledVector(pPrev, 0.2)
        .addScaledVector(pNext, 0.2);
    }
    for (let i = 0; i < N; i++) {
      smoothPositions[i].copy(nextP[i]);
    }
  }

  const smoothTangents = samples.map((s) => new THREE.Vector3().fromArray(s.tangent).normalize());
  const smoothNormals = samples.map((s) => new THREE.Vector3().fromArray(s.normal).normalize());
  const smoothRights = samples.map((s) => new THREE.Vector3().fromArray(s.right).normalize());
  const smoothBanks = samples.map((s) => s.bank_deg || 0);

  for (let pass = 0; pass < 4; pass++) {
    const nextT = smoothTangents.map((v) => v.clone());
    const nextN = smoothNormals.map((v) => v.clone());
    const nextB = smoothBanks.slice();
    const weights = [1, 2, 3, 2, 1];
    for (let i = 0; i < N; i++) {
      nextT[i].set(0, 0, 0);
      nextN[i].set(0, 0, 0);
      let bSum = 0;
      for (let k = -2; k <= 2; k++) {
        const idx = (i + k + N) % N;
        const w = weights[k + 2];
        nextT[i].addScaledVector(smoothTangents[idx], w);
        nextN[i].addScaledVector(smoothNormals[idx], w);
        bSum += smoothBanks[idx] * w;
      }
      nextT[i].normalize();
      nextN[i].normalize();
      nextB[i] = bSum / 9.0;
    }
    for (let i = 0; i < N; i++) {
      smoothTangents[i].copy(nextT[i]);
      // Re-orthonormalize right = tangent x normal, normal = right x tangent
      smoothRights[i].crossVectors(smoothTangents[i], nextN[i]).normalize();
      smoothNormals[i].crossVectors(smoothRights[i], smoothTangents[i]).normalize();
      smoothBanks[i] = nextB[i];
    }
  }

  // Precompute continuous per-sample signed horizontal curvature (smoothed across knots so Autopilot never chatters at 45Hz)
  const rawCurvatures = new Float32Array(N);
  const smoothCurvatures = new Float32Array(N);
  const _tmpDiff = new THREE.Vector3();
  for (let i = 0; i < N; i++) {
    const iPrev = (i - 3 + N) % N;
    const iNext = (i + 3) % N;
    _tmpDiff.subVectors(smoothTangents[iNext], smoothTangents[iPrev]);
    rawCurvatures[i] = _tmpDiff.dot(smoothRights[i]) * 8.0;
  }
  for (let i = 0; i < N; i++) {
    let cSum = 0;
    const weights = [1, 2, 3, 2, 1];
    for (let k = -2; k <= 2; k++) {
      cSum += rawCurvatures[(i + k + N) % N] * weights[k + 2];
    }
    smoothCurvatures[i] = cSum / 9.0;
  }

  // Anchor the main Start/Finish Line to sample 646 (X = +0.0183m, Z = 0.255m,
  // where the F1 5-light countdown gantry and 645..646 black-and-white
  // checkered road stripes are located)
  let startFinishIdx = Math.min(646, N - 1);
  let minFinishDist = Infinity;
  const sectorStartArcs = {};

  for (let i = 0; i < N; i++) {
    const s = samples[i];
    if (sectorStartArcs[s.sector] === undefined) {
      sectorStartArcs[s.sector] = s.arc_length_m;
    }
    if (s.sector === 6) {
      const dx = s.position[0] - 0.0183;
      const dz = s.position[2] - 0.255;
      const d2 = dx * dx + dz * dz;
      if (d2 < minFinishDist) {
        minFinishDist = d2;
        startFinishIdx = i;
      }
    }
  }

  const startFinishArc = samples[startFinishIdx].arc_length_m;
  // Position the kart on the starting grid right behind the black-and-white
  // checkered stripes (645..646, entry edge at startFinishArc - 0.0095m) so the
  // car starts close to the stripes while keeping the overhead F1 5-light
  // countdown gantry in clear view.
  sectorStartArcs[6] = (startFinishArc - 0.025 + totalLength) % totalLength;

  // Pre-allocated scratch vectors/matrices to avoid GC allocations on every physics step
  const _p1 = new THREE.Vector3();
  const _left = new THREE.Vector3();
  const _tangentDelta = new THREE.Vector3();
  const _rotMat = new THREE.Matrix4();
  const _baseQuat = new THREE.Quaternion();
  const _yawQuat = new THREE.Quaternion();
  const _sampleOut = {
    index: 0,
    sector: 6,
    position: new THREE.Vector3(),
    tangent: new THREE.Vector3(),
    right: new THREE.Vector3(),
    normal: new THREE.Vector3(),
    bankDeg: 0,
    signedCurvature: 0,
    slope: 0,
  };
  const _nextSampleOut = {
    index: 0,
    sector: 6,
    position: new THREE.Vector3(),
    tangent: new THREE.Vector3(),
    right: new THREE.Vector3(),
    normal: new THREE.Vector3(),
    bankDeg: 0,
    signedCurvature: 0,
    slope: 0,
  };

  function sampleTrackAtArcLength(sVal, out = _sampleOut) {
    const wrappedS = ((sVal % totalLength) + totalLength) % totalLength;

    // Binary search in samples[].arc_length_m
    let lo = 0;
    let hi = N - 1;
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1;
      if (samples[mid].arc_length_m <= wrappedS) {
        lo = mid;
      } else {
        hi = mid - 1;
      }
    }

    const i0 = lo;
    const i1 = (lo + 1) % N;
    const s0 = samples[i0];
    const s1 = samples[i1];

    const arc0 = s0.arc_length_m;
    const arc1 = i1 === 0 ? totalLength : s1.arc_length_m;
    const segLen = Math.max(1e-6, arc1 - arc0);
    const alpha = THREE.MathUtils.clamp((wrappedS - arc0) / segLen, 0, 1);

    out.position.copy(smoothPositions[i0]).lerp(smoothPositions[i1], alpha);
    out.tangent.copy(smoothTangents[i0]).lerp(smoothTangents[i1], alpha).normalize();
    out.right.copy(smoothRights[i0]).lerp(smoothRights[i1], alpha).normalize();
    out.normal.copy(smoothNormals[i0]).lerp(smoothNormals[i1], alpha).normalize();

    const signedCurvature = THREE.MathUtils.lerp(
      smoothCurvatures[i0],
      smoothCurvatures[i1],
      alpha
    );
    const bankDeg = THREE.MathUtils.lerp(smoothBanks[i0], smoothBanks[i1], alpha);

    out.index = i0;
    out.sector = s0.sector;
    out.bankDeg = bankDeg;
    out.signedCurvature = signedCurvature;
    out.slope = out.tangent.y;
    return out;
  }

  // -------------------------------------------------------------------------
  // VEHICLE STATE & INPUT LISTENERS
  // -------------------------------------------------------------------------
  const keys = {
    forward: false,
    backward: false,
    left: false,
    right: false,
  };
  const kbKeys = {
    forward: false,
    backward: false,
    left: false,
    right: false,
  };
  const touchKeys = {
    forward: false,
    backward: false,
    left: false,
    right: false,
  };

  const state = {
    s: sectorStartArcs[6], // Start on Sector 6 G915 Viaduct approaching Start/Finish gantry
    lateralOffset: 0.0, // -0.0078m to +0.0078m across the 22mm roadbed
    lateralVel: 0.0,
    speed: 0.0, // Stationary (0.0 m/s) in Manual Mode at startup until player presses W/Up or P
    prevSpeed: 0.0,
    headingYaw: 0.0, // World-differential heading yaw relative to track tangent (clamped to [-1.05, +1.05] = ±60°)
    yawRate: 0.0, // Angular yaw velocity (rad/s) for realistic rotational inertia
    turnRight: 0.0, // +1 for D/Right, -1 for A/Left
    steerSmooth: 0.0, // Progressive smoothed manual steering input
    steerVel: 0.0, // Steering rack angular velocity
    steerAngle: 0.0, // Front wheel steering angle in radians (+0.45 Left A, -0.45 Right D)
    topSpeedMultiplier: 1.0,
    steerInput: 0.0,
    throttleInput: 0.0,
    brakeInput: 0.0,
    isBraking: false,
    gear: 1, // 1..5 forward sequential gears, 'N' neutral, 'R' reverse
    rpm: 1850, // Simulated engine RPM (1850 idle .. 11800 redline)
    rpmNorm: 0.12,
    shiftTimer: 0.0,
    longitudinalG: 0.0, // Longitudinal acceleration in G (+accel, -braking)
    lateralG: 0.0, // Lateral cornering acceleration in G
    frontAxleLoad: 0.46, // Dynamic weight distribution on front axle (nominal 46% front / 54% rear)
    rearAxleLoad: 0.54,
    tireGrip: 1.0, // Effective tire traction multiplier
    slipAngleRad: 0.0, // Rear tire slip angle in radians
    chassisPitch: 0.0, // Dynamic suspension pitch (rad, + nose dive on brake, - squat on accel)
    chassisPitchVel: 0.0,
    chassisRoll: 0.0, // Dynamic suspension roll (rad, body lean from lateral G)
    chassisRollVel: 0.0,
    wheelCompression: [0.0, 0.0, 0.0, 0.0], // [FL, FR, RL, RR] suspension compression
    prevSlope: 0.0,
    isDrifting: false,
    driftDir: 0, // -1 left, +1 right
    driftAngle: 0.0,
    driftChargeTimer: 0.0,
    cornerCleanTimer: 0.0,
    boostCharge: 1.0, // 0.0 to 1.0 (3 tiers)
    boostActive: 0.0, // remaining turbo boost timer
    hopHeight: 0.0,
    hopVel: 0.0,
    curbRumble: 0.0,
    railImpactActive: false,
    railHitCooldown: 0.0,
    downforceG: 1.0,
    autopilot: false, // Starts 100% in Manual Mode at 0.0 m/s!
    victoryCruise: false, // Celebratory AI cruise after completing 3 laps
    raceClockActive: false, // Starts ticking when F1 5-light countdown turns OFF (or when driving begins)
    countdownLocked: false, // Holds kart at starting grid while 5 F1 red lights count down
    wasCountdownLocked: false,
    launchWindowTimer: 0.0,
    lapCount: 1,
    lapDistance: -0.025, // Signed net forward distance traveled on current lap relative to Start/Finish line
    lapCheckpointsMask: 0, // Bitmask (1 | 2 | 4 = 7) requiring sequential 25%, 50%, 75% loop checkpoints
    currentLapTime: 0.0,
    totalRaceTime: 0.0,
    lapTimes: [],
    raceFinished: false,
    finishTotalTime: null,
    bestLapTime: null,
    lastLapTime: null,
    sector: 6,
    bankDeg: 0.0,
    altitudeMm: 35.0,
    activeKeysStr: 'NONE',
    lastRoadTurnDeg: 0.0,
    lastSteerTurnDeg: 0.0,
    signedCurvature: 0.0,
    distToLeftRailMm: 9.0,
    distToRightRailMm: 9.0,
    railZone: 'TRACK',
    angledIntoRail: false,
    steeringAway: false,
    gameMode: 'single', // 'single' (1 car) or 'multiplayer' (player + 3 AI Autopilot cars)
    playerRacePosition: 1, // 1..4 live race ranking in multiplayer
    aiRivals: [],
    position: new THREE.Vector3(0, 0.035, 0.255),
    tangent: new THREE.Vector3(-1, 0, 0),
    right: new THREE.Vector3(0, 0, -1),
    normal: new THREE.Vector3(0, 1, 0),
    quaternion: new THREE.Quaternion(),
  };

  // Create 3 Autopilot Rival Cars for Multiplayer Mode (Staggered 2x2 F1 Starting Grid)
  const AI_RIVAL_CONFIGS = [
    {
      id: 'rival_cyan',
      name: 'APEX CYAN #2',
      bodyColorHex: 0x00b8ff,
      glbBodyColorHex: 0x00a8f0,
      rimColorHex: 0xffe066,
      glbRimColorHex: 0xf6d358,
      helmetColorHex: 0xeafBFF,
      dotColor: '#00e5ff',
      dotCore: '#e0ffff',
      gridBackOffset: -0.011, // Front-left pole position
      gridLateralOffset: -0.0036,
      preferredLaneOffset: -0.0028,
      paceMultiplier: 0.985,
      cadencePhase: 0.0,
    },
    {
      id: 'rival_emerald',
      name: 'VIPER GREEN #5',
      bodyColorHex: 0x00d66c,
      glbBodyColorHex: 0x00c462,
      rimColorHex: 0xffcc44,
      glbRimColorHex: 0xf0be3c,
      helmetColorHex: 0xf2fff8,
      dotColor: '#22ff88',
      dotCore: '#e2ffee',
      gridBackOffset: -0.015, // Front-right P2
      gridLateralOffset: 0.0036,
      preferredLaneOffset: 0.0028,
      paceMultiplier: 0.945,
      cadencePhase: 2.1,
    },
    {
      id: 'rival_gold',
      name: 'SOLAR GOLD #7',
      bodyColorHex: 0xff9500,
      glbBodyColorHex: 0xf08800,
      rimColorHex: 0xffe680,
      glbRimColorHex: 0xffdc5e,
      helmetColorHex: 0xfff8e6,
      dotColor: '#ffaa22',
      dotCore: '#fff3d6',
      gridBackOffset: -0.020, // Row 2 Left P3 (Player is Row 2 Right P4 at -0.025m)
      gridLateralOffset: -0.0036,
      preferredLaneOffset: -0.0010,
      paceMultiplier: 0.905,
      cadencePhase: 4.2,
    },
  ];

  const _aiSampleOut = {
    index: 0,
    sector: 6,
    position: new THREE.Vector3(),
    tangent: new THREE.Vector3(),
    right: new THREE.Vector3(),
    normal: new THREE.Vector3(),
    bankDeg: 0,
    signedCurvature: 0,
    slope: 0,
  };
  const _aiLeft = new THREE.Vector3();
  const _aiRotMat = new THREE.Matrix4();
  const _aiBaseQuat = new THREE.Quaternion();
  const _aiYawQuat = new THREE.Quaternion();

  function syncAiRivalPose(rival) {
    const f = sampleTrackAtArcLength(rival.s, _aiSampleOut);
    rival.sector = f.sector;
    rival.bankDeg = f.bankDeg;
    rival.slope = f.slope;
    rival.signedCurvature = f.signedCurvature;
    rival.tangent.copy(f.tangent);
    rival.right.copy(f.right);
    rival.normal.copy(f.normal);

    rival.position
      .copy(f.position)
      .addScaledVector(f.right, rival.lateralOffset)
      .addScaledVector(f.normal, 0.0003);

    _aiLeft.crossVectors(f.normal, f.tangent).normalize();
    _aiRotMat.makeBasis(_aiLeft, f.normal, f.tangent);
    _aiBaseQuat.setFromRotationMatrix(_aiRotMat);
    _aiYawQuat.setFromAxisAngle(f.normal, rival.headingYaw);
    rival.quaternion.copy(_aiYawQuat.multiply(_aiBaseQuat));
  }

  state.aiRivals = AI_RIVAL_CONFIGS.map((cfg) => {
    const startS = ((startFinishArc + cfg.gridBackOffset) % totalLength + totalLength) % totalLength;
    const rival = {
      ...cfg,
      s: startS,
      lapDistance: cfg.gridBackOffset,
      lapCount: 1,
      totalDistance: cfg.gridBackOffset,
      lateralOffset: cfg.gridLateralOffset,
      speed: 0.0,
      prevSpeed: 0.0,
      headingYaw: 0.0,
      steerAngle: 0.0,
      steerInput: 0.0,
      chassisPitch: 0.0,
      chassisPitchVel: 0.0,
      chassisRoll: 0.0,
      chassisRollVel: 0.0,
      hopHeight: 0.0,
      isDrifting: false,
      driftDir: 0,
      driftAngle: 0.0,
      boostCharge: 0.8,
      boostActive: 0.0,
      isBraking: false,
      rpmNorm: 0.15,
      shiftTimer: 0.0,
      curbRumble: 0.0,
      sector: 6,
      bankDeg: 0.0,
      slope: 0.0,
      signedCurvature: 0.0,
      position: new THREE.Vector3(),
      tangent: new THREE.Vector3(-1, 0, 0),
      right: new THREE.Vector3(0, 0, -1),
      normal: new THREE.Vector3(0, 1, 0),
      quaternion: new THREE.Quaternion(),
    };
    syncAiRivalPose(rival);
    return rival;
  });

  function resetAiRivalsToGrid() {
    for (let i = 0; i < state.aiRivals.length; i++) {
      const rival = state.aiRivals[i];
      rival.s = ((startFinishArc + rival.gridBackOffset) % totalLength + totalLength) % totalLength;
      rival.lapDistance = rival.gridBackOffset;
      rival.lapCount = 1;
      rival.totalDistance = rival.gridBackOffset;
      rival.lateralOffset = rival.gridLateralOffset;
      rival.speed = state.autopilot ? 0.182 * rival.paceMultiplier : 0.0;
      rival.prevSpeed = rival.speed;
      rival.headingYaw = 0.0;
      rival.steerAngle = 0.0;
      rival.steerInput = 0.0;
      rival.chassisPitch = 0.0;
      rival.chassisPitchVel = 0.0;
      rival.chassisRoll = 0.0;
      rival.chassisRollVel = 0.0;
      rival.hopHeight = 0.0;
      rival.isDrifting = false;
      rival.driftDir = 0;
      rival.driftAngle = 0.0;
      rival.boostCharge = 0.85;
      rival.boostActive = 0.0;
      rival.isBraking = false;
      rival.rpmNorm = 0.15;
      rival.shiftTimer = 0.0;
      rival.curbRumble = 0.0;
      syncAiRivalPose(rival);
    }
    state.playerRacePosition = state.gameMode === 'multiplayer' ? 4 : 1;
  }

  let onLapCompleteCallback = null;
  let onModeChangeCallback = null;
  let onRaceFinishCallback = null;
  let onRailImpactCallback = null;

  function computeActiveKeysStr() {
    return (
      [keys.forward && 'W', keys.left && 'A', keys.backward && 'S', keys.right && 'D']
        .filter(Boolean)
        .join('+') || 'NONE'
    );
  }

  function computeRailZone(latOffset) {
    if (latOffset <= -0.0089) return 'L-RAIL';
    if (latOffset >= 0.0089) return 'R-RAIL';
    if (latOffset <= -0.0078) return 'L-CURB';
    if (latOffset >= 0.0078) return 'R-CURB';
    return 'TRACK';
  }

  /**
   * Updates 3D world position and right-handed basis quaternion (det = +1)
   * from the current spline arc-length `state.s`, `state.lateralOffset`, and `state.headingYaw`.
   */
  function syncPoseFromSpline() {
    const newFrame = sampleTrackAtArcLength(state.s);
    state.sector = newFrame.sector;
    state.bankDeg = newFrame.bankDeg;
    state.slope = newFrame.slope;
    state.curvature = Math.abs(newFrame.signedCurvature);
    state.signedCurvature = newFrame.signedCurvature;
    state.distToLeftRailMm = (state.lateralOffset - -0.0090) * 1000;
    state.distToRightRailMm = (0.0090 - state.lateralOffset) * 1000;
    state.railZone = computeRailZone(state.lateralOffset);
    state.activeKeysStr = computeActiveKeysStr();
    state.tangent.copy(newFrame.tangent);
    state.right.copy(newFrame.right);
    state.normal.copy(newFrame.normal);

    // Compute magnetic/aerodynamic downforce G-load (1.0G + speed^2 aero + banking G + vertical curvature compression)
    state.downforceG =
      1.0 +
      (state.speed * state.speed) / 0.24 +
      Math.abs(Math.sin(THREE.MathUtils.degToRad(newFrame.bankDeg))) * 0.68 +
      Math.max(-0.35, Math.min(0.65, (newFrame.slope - (state.prevSlope || 0)) * 8.0));

    // World 3D position = spline center + right * lateralOffset + normal * surfaceClearance
    const rumbleLift =
      state.curbRumble > 0
        ? Math.abs(Math.sin(state.s * 620.0)) * 0.00032 * state.curbRumble
        : 0.0;

    state.position
      .copy(newFrame.position)
      .addScaledVector(newFrame.right, state.lateralOffset)
      .addScaledVector(newFrame.normal, 0.0003 + rumbleLift);

    state.altitudeMm = Math.max(0, state.position.y * 1000.0);

    // Right-handed orthonormal basis: +X = left = normal x tangent, +Y = normal, +Z = tangent (det = +1)
    _left.crossVectors(newFrame.normal, newFrame.tangent).normalize();
    _rotMat.makeBasis(_left, newFrame.normal, newFrame.tangent);
    _baseQuat.setFromRotationMatrix(_rotMat);
    _yawQuat.setFromAxisAngle(newFrame.normal, state.headingYaw);
    state.quaternion.copy(_yawQuat.multiply(_baseQuat));
  }

  // Initialize exact right-handed pose at the Start/Finish gantry before frame 1
  syncPoseFromSpline();

  function setAutopilot(val) {
    const nextVal = Boolean(val);
    const changed = state.autopilot !== nextVal;
    state.autopilot = nextVal;
    if (nextVal) {
      state.victoryCruise = false;
      state.raceFinished = false;
      state.raceClockActive = false;
      state.totalRaceTime = 0.0;
      state.currentLapTime = 0.0;
      state.lapCount = 1;
      state.lapDistance = -0.025;
      state.lapCheckpointsMask = 0;
      state.lapTimes = [];
      state.finishTotalTime = null;
      state.cornerCleanTimer = 0.0;
      state.railImpactActive = false;
      state.railHitCooldown = 0.0;
      if (state.speed < 0.10) {
        state.speed = 0.187;
      }
    }
    if (changed && onModeChangeCallback) {
      onModeChangeCallback(nextVal);
    }
  }

  function teleportToSector(sectorNum) {
    const targetArc = sectorStartArcs[sectorNum] ?? sectorStartArcs[6] ?? 0.0;
    state.s = targetArc;
    if (sectorNum === 6 || sectorNum === undefined) {
      state.lapDistance = -0.025;
      state.lapCheckpointsMask = 0;
    } else {
      const fwdFromStart = ((targetArc - startFinishArc) % totalLength + totalLength) % totalLength;
      state.lapDistance = fwdFromStart;
      state.lapCheckpointsMask =
        (fwdFromStart >= totalLength * 0.20 ? 1 : 0) |
        (fwdFromStart >= totalLength * 0.45 ? 2 : 0) |
        (fwdFromStart >= totalLength * 0.70 ? 4 : 0);
    }
    state.lateralOffset =
      state.gameMode === 'multiplayer' && (sectorNum === 6 || sectorNum === undefined)
        ? 0.0034
        : 0.0;
    state.lateralVel = 0.0;
    state.headingYaw = 0.0;
    state.yawRate = 0.0;
    state.turnRight = 0.0;
    state.steerSmooth = 0.0;
    state.steerVel = 0.0;
    state.steerAngle = 0.0;
    state.steerInput = 0.0;
    state.throttleInput = 0.0;
    state.brakeInput = 0.0;
    state.isBraking = false;
    state.gear = 1;
    state.rpm = 1850;
    state.rpmNorm = 0.12;
    state.shiftTimer = 0.0;
    state.longitudinalG = 0.0;
    state.lateralG = 0.0;
    state.frontAxleLoad = 0.46;
    state.rearAxleLoad = 0.54;
    state.tireGrip = 1.0;
    state.slipAngleRad = 0.0;
    state.chassisPitch = 0.0;
    state.chassisPitchVel = 0.0;
    state.chassisRoll = 0.0;
    state.chassisRollVel = 0.0;
    state.wheelCompression = [0.0, 0.0, 0.0, 0.0];
    state.driftAngle = 0.0;
    state.isDrifting = false;
    state.driftDir = 0;
    state.driftChargeTimer = 0.0;
    state.cornerCleanTimer = 0.0;
    state.railImpactActive = false;
    state.railHitCooldown = 0.0;
    state.angledIntoRail = false;
    state.steeringAway = false;
    state.lastRoadTurnDeg = 0.0;
    state.lastSteerTurnDeg = 0.0;
    state.boostActive = 0.0;
    state.speed = state.autopilot || state.victoryCruise ? 0.187 : 0.0;
    state.prevSpeed = state.speed;
    syncPoseFromSpline();
    resetAiRivalsToGrid();
  }

  function setGameMode(mode) {
    const nextMode = mode === 'multiplayer' ? 'multiplayer' : 'single';
    state.gameMode = nextMode;
    resetAiRivalsToGrid();
    if (Math.abs(state.speed) < 0.005 && !state.raceClockActive) {
      state.lateralOffset = nextMode === 'multiplayer' ? 0.0034 : 0.0;
      syncPoseFromSpline();
    }
  }

  function resetToStart() {
    state.victoryCruise = false;
    state.raceFinished = false;
    state.totalRaceTime = 0.0;
    state.currentLapTime = 0.0;
    state.lapCount = 1;
    state.lapDistance = -0.025;
    state.lapCheckpointsMask = 0;
    state.lapTimes = [];
    state.finishTotalTime = null;
    state.raceClockActive = false;
    state.countdownLocked = false;
    state.wasCountdownLocked = false;
    state.launchWindowTimer = 0.0;
    state.cornerCleanTimer = 0.0;
    state.railImpactActive = false;
    state.railHitCooldown = 0.0;
    state.angledIntoRail = false;
    state.steeringAway = false;
    teleportToSector(6);
  }

  function notifyLightsOut() {
    state.countdownLocked = false;
    state.wasCountdownLocked = false;
    state.raceClockActive = true;
    state.launchWindowTimer = 0.30;
    if (!state.autopilot && !state.victoryCruise && keys.forward) {
      state.boostActive = Math.max(state.boostActive, 0.75);
      state.launchWindowTimer = 0.0;
    }
  }

  function syncCombinedKeys() {
    keys.forward = Boolean(kbKeys.forward || touchKeys.forward);
    keys.backward = Boolean(kbKeys.backward || touchKeys.backward);
    keys.left = Boolean(kbKeys.left || touchKeys.left);
    keys.right = Boolean(kbKeys.right || touchKeys.right);
    state.activeKeysStr = computeActiveKeysStr();
  }

  function setTouchKey(dir, isDown) {
    if (!(dir in touchKeys)) return;
    const nextDown = Boolean(isDown);
    touchKeys[dir] = nextDown;
    if (nextDown && state.autopilot) {
      setAutopilot(false);
    }
    syncCombinedKeys();
  }

  function clearTouchKeys() {
    touchKeys.forward = false;
    touchKeys.backward = false;
    touchKeys.left = false;
    touchKeys.right = false;
    syncCombinedKeys();
  }

  // Pure Grip Racing (W/A/S/D or Arrow Keys only, plus P for Autopilot and R for Reset)
  if (typeof window !== 'undefined' && window.addEventListener) {
    window.addEventListener('keydown', (e) => {
      if (!document.body.classList.contains('in-game-mode') || document.body.dataset.activeGame !== 'desk-racer') return;
      if (e.target && ['INPUT', 'TEXTAREA'].includes(e.target.tagName) && !e.target.readOnly) return;
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const code = e.code;
      if (code === 'KeyW' || code === 'ArrowUp') {
        kbKeys.forward = true;
        if (state.autopilot) setAutopilot(false);
      } else if (code === 'KeyS' || code === 'ArrowDown') {
        kbKeys.backward = true;
        if (state.autopilot) setAutopilot(false);
      } else if (code === 'KeyA' || code === 'ArrowLeft') {
        kbKeys.left = true;
        if (state.autopilot) setAutopilot(false);
      } else if (code === 'KeyD' || code === 'ArrowRight') {
        kbKeys.right = true;
        if (state.autopilot) setAutopilot(false);
      } else if (code === 'KeyP') {
        setAutopilot(!state.autopilot);
      } else if (code === 'KeyR') {
        resetToStart();
      }
      syncCombinedKeys();
    });

    window.addEventListener('keyup', (e) => {
      const code = e.code;
      if (code === 'KeyW' || code === 'ArrowUp') kbKeys.forward = false;
      else if (code === 'KeyS' || code === 'ArrowDown') kbKeys.backward = false;
      else if (code === 'KeyA' || code === 'ArrowLeft') kbKeys.left = false;
      else if (code === 'KeyD' || code === 'ArrowRight') kbKeys.right = false;
      syncCombinedKeys();
    });

    window.addEventListener('blur', () => {
      kbKeys.forward = false;
      kbKeys.backward = false;
      kbKeys.left = false;
      kbKeys.right = false;
      clearTouchKeys();
    });
  }

  // 5-Speed Sequential Kart Gear Speed Bands (in m/s at 1.0x multiplier)
  const GEAR_MAX_SPEEDS = [0.048, 0.088, 0.132, 0.172, 0.215];
  const GEAR_TORQUE_MULT = [1.34, 1.18, 1.06, 0.96, 0.88];

  // -------------------------------------------------------------------------
  // 60FPS REALISTIC VEHICLE DYNAMICS & SPLINE PHYSICS STEP
  // -------------------------------------------------------------------------
  function stepPhysics(dt) {
    const clampedDt = Math.min(dt, 0.05);
    const frame = sampleTrackAtArcLength(state.s);
    state.activeKeysStr = computeActiveKeysStr();
    state.signedCurvature = frame.signedCurvature;
    const prevSpeed = state.speed;

    // Calibrated speeds in real meters/second (1:150 N-scale: 0.204 m/s = 75 km/h scale speed)
    const manualMaxSpeed = 0.202 * state.topSpeedMultiplier;
    const boostMaxSpeed = 0.292 * state.topSpeedMultiplier;
    const autopilotCruiseSpeed = 0.204 * state.topSpeedMultiplier;
    const baseEngineAccel = 0.225; // Base engine acceleration before gear torque & drag

    if (state.railHitCooldown > 0) {
      state.railHitCooldown = Math.max(0.0, state.railHitCooldown - clampedDt);
    }
    if (state.shiftTimer > 0) {
      state.shiftTimer = Math.max(0.0, state.shiftTimer - clampedDt);
    }

    // Track F1 5-light countdown lights-out transition for F1 Grid Launch Surge (0.30s window)
    if (state.countdownLocked) {
      state.wasCountdownLocked = true;
      state.launchWindowTimer = 0.0;
    } else if (state.wasCountdownLocked) {
      state.wasCountdownLocked = false;
      state.launchWindowTimer = 0.30;
    }

    if (state.launchWindowTimer > 0) {
      if (!state.autopilot && !state.victoryCruise && keys.forward) {
        state.boostActive = Math.max(state.boostActive, 0.75);
        state.launchWindowTimer = 0.0;
      } else {
        state.launchWindowTimer = Math.max(0.0, state.launchWindowTimer - clampedDt);
      }
    }

    const isAiCruise = state.autopilot;
    let rawThrottle = 0.0;
    let rawBrake = 0.0;
    let turnRight = 0.0;

    if (isAiCruise) {
      // Smooth Cinematic AI Coaster Cruise (~75 km/h on straights, trail-braking smoothly into Cat & Lamp curves)
      rawThrottle = 1.0;
      const idealApexOffset = THREE.MathUtils.clamp(
        -frame.signedCurvature * 0.0005,
        -0.0014,
        0.0014
      );
      const latError = idealApexOffset - state.lateralOffset;
      turnRight = THREE.MathUtils.clamp(latError * 36.0, -0.35, 0.35);
      state.steerSmooth = turnRight;

      const targetAutoYaw = THREE.MathUtils.clamp(-turnRight * 0.14, -0.14, 0.14);
      const yawAlpha = 1.0 - Math.exp(-10.5 * clampedDt);
      const nextAutoYaw = THREE.MathUtils.lerp(state.headingYaw, targetAutoYaw, yawAlpha);
      state.yawRate = (nextAutoYaw - state.headingYaw) / Math.max(1e-4, clampedDt);
      state.headingYaw = nextAutoYaw;

      // Auto-drift with sparks inside the Cat 360° Helix (Sector 2), Lamp Corkscrew (Sector 4), and Mouse C-turn (Sector 5)
      const driftAlpha = 1.0 - Math.exp(-8.0 * clampedDt);
      if (Math.abs(frame.signedCurvature) > 0.52 && state.speed > 0.10) {
        state.isDrifting = true;
        state.driftDir = Math.sign(frame.signedCurvature) || 1;
        state.driftAngle = THREE.MathUtils.lerp(
          state.driftAngle,
          -state.driftDir * 0.20,
          driftAlpha
        );
        state.boostCharge = Math.min(1.0, state.boostCharge + clampedDt * 0.28);
      } else {
        state.isDrifting = false;
        state.driftDir = 0;
        state.driftAngle = THREE.MathUtils.lerp(state.driftAngle, 0.0, driftAlpha);
      }
      state.slipAngleRad = state.driftAngle;

      if (frame.sector === 6 && state.boostCharge > 0.45) {
        state.boostActive = 0.45;
        state.boostCharge = Math.max(0.2, state.boostCharge - clampedDt * 0.35);
      }
    } else if (state.raceFinished) {
      // Post-finish stop: gently apply brakes and straighten the car
      rawThrottle = 0.0;
      rawBrake = state.speed > 0.005 ? 0.65 : 0.0;
      turnRight = 0.0;
      state.boostActive = 0.0;
      state.isDrifting = false;
      state.driftDir = 0;
      const stopAlpha = 1.0 - Math.exp(-8.0 * clampedDt);
      state.headingYaw = THREE.MathUtils.lerp(state.headingYaw, 0.0, stopAlpha);
      state.yawRate = 0.0;
      state.driftAngle = THREE.MathUtils.lerp(state.driftAngle, 0.0, stopAlpha);
      state.slipAngleRad = state.driftAngle;
    } else {
      // Manual Player Control (W/Up = Throttle, S/Down = Brake / Reverse, A/D = Steer)
      if (keys.forward) rawThrottle = 1.0;
      if (keys.backward) rawBrake = 1.0;
      turnRight = (keys.right ? 1 : 0) - (keys.left ? 1 : 0);
    }

    // Progressive pedal response curves
    state.throttleInput = THREE.MathUtils.lerp(
      state.throttleInput,
      rawThrottle,
      1.0 - Math.exp(-18.0 * clampedDt)
    );
    state.brakeInput = THREE.MathUtils.lerp(
      state.brakeInput,
      rawBrake,
      1.0 - Math.exp(-22.0 * clampedDt)
    );

    if (state.boostActive > 0) {
      state.boostActive = Math.max(0.0, state.boostActive - clampedDt);
    } else if (!state.isDrifting) {
      state.boostCharge = Math.min(1.0, state.boostCharge + clampedDt * 0.06);
    }

    // -------------------------------------------------------------------------
    // 1. REALISTIC LONGITUDINAL PHYSICS: 5-SPEED GEARBOX, TORQUE CURVE,
    //    AERODYNAMIC DRAG, ROLLING RESISTANCE, GRAVITY SLOPE & TRAIL-BRAKING
    // -------------------------------------------------------------------------
    const sWrapped = ((state.s % totalLength) + totalLength) % totalLength;
    const curvatureNorm = THREE.MathUtils.clamp(Math.abs(frame.signedCurvature) / 1.25, 0.0, 1.0);
    const inCatEnvelope =
      THREE.MathUtils.smoothstep(sWrapped, 0.40, 0.56) *
      (1.0 - THREE.MathUtils.smoothstep(sWrapped, 1.20, 1.38));
    const inLampEnvelope =
      THREE.MathUtils.smoothstep(sWrapped, 1.46, 1.64) *
      (1.0 - THREE.MathUtils.smoothstep(sWrapped, 2.34, 2.52));
    const catProgress = THREE.MathUtils.clamp((sWrapped - 0.46) / 0.86, 0.0, 1.0);
    const catDynamicSlowdown =
      inCatEnvelope *
      (0.34 * Math.exp(-Math.pow((catProgress - 0.24) / 0.26, 2.0)) +
        0.14 * (1.0 - catProgress) +
        0.045 * Math.sin(catProgress * Math.PI * 3.0));
    const lampProgress = THREE.MathUtils.clamp((sWrapped - 1.50) / 0.98, 0.0, 1.0);
    const lampDynamicSlowdown =
      inLampEnvelope *
      (0.36 * Math.exp(-Math.pow((lampProgress - 0.38) / 0.28, 2.0)) +
        0.12 * (1.0 - lampProgress) +
        0.05 * Math.cos(lampProgress * Math.PI * 2.5));

    const throttleCadenceWave =
      0.032 * Math.sin(sWrapped * 11.2) + 0.021 * Math.cos(sWrapped * 18.7);
    const slopeSpeedDelta = THREE.MathUtils.clamp(
      frame.slope > 0 ? -frame.slope * 0.68 : -frame.slope * 0.42,
      -0.25,
      0.18
    );

    // Update 5-Speed Sequential Gearbox & Engine RPM
    const absSpeedForGear = Math.abs(state.speed) / Math.max(0.5, state.topSpeedMultiplier);
    if (state.countdownLocked) {
      state.gear = 1;
      const revTarget = keys.forward ? 8600 + Math.sin(performance.now() * 0.035) * 450 : 2100;
      state.rpm = THREE.MathUtils.lerp(state.rpm, revTarget, 1.0 - Math.exp(-14.0 * clampedDt));
    } else if (state.speed < -0.006) {
      state.gear = 'R';
      const revFrac = THREE.MathUtils.clamp(absSpeedForGear / 0.11, 0.0, 1.0);
      state.rpm = 2200 + revFrac * 6800;
    } else if (absSpeedForGear < 0.003 && rawThrottle === 0 && !isAiCruise) {
      state.gear = 'N';
      state.rpm = THREE.MathUtils.lerp(state.rpm, 1850, 1.0 - Math.exp(-10.0 * clampedDt));
    } else {
      let currentGearIdx = typeof state.gear === 'number' ? state.gear - 1 : 0;
      currentGearIdx = THREE.MathUtils.clamp(currentGearIdx, 0, 4);
      // Upshift / downshift hysteresis thresholds
      while (currentGearIdx < 4 && absSpeedForGear > GEAR_MAX_SPEEDS[currentGearIdx] * 0.94) {
        currentGearIdx++;
        state.shiftTimer = 0.085;
      }
      while (currentGearIdx > 0 && absSpeedForGear < GEAR_MAX_SPEEDS[currentGearIdx - 1] * 0.76) {
        currentGearIdx--;
        state.shiftTimer = 0.065;
      }
      state.gear = currentGearIdx + 1;
      const gearMinSpd = currentGearIdx === 0 ? 0.0 : GEAR_MAX_SPEEDS[currentGearIdx - 1] * 0.58;
      const gearMaxSpd =
        state.boostActive > 0 && currentGearIdx === 4
          ? GEAR_MAX_SPEEDS[4] * 1.36
          : GEAR_MAX_SPEEDS[currentGearIdx];
      const gearRatioFrac = THREE.MathUtils.clamp(
        (absSpeedForGear - gearMinSpd) / Math.max(0.01, gearMaxSpd - gearMinSpd),
        0.0,
        1.08
      );
      const targetRpm =
        3400 +
        gearRatioFrac * 7600 +
        (state.boostActive > 0 ? 750 : 0) +
        (state.isDrifting ? 450 : 0);
      state.rpm = THREE.MathUtils.lerp(state.rpm, targetRpm, 1.0 - Math.exp(-16.0 * clampedDt));
    }
    state.rpmNorm = THREE.MathUtils.clamp((state.rpm - 1850) / (11800 - 1850), 0.0, 1.0);

    if (isAiCruise) {
      const baseSlowdown = Math.max(
        catDynamicSlowdown,
        lampDynamicSlowdown,
        curvatureNorm * 0.24
      );
      const cornerSpeedFactor = THREE.MathUtils.clamp(
        1.0 - baseSlowdown + slopeSpeedDelta + throttleCadenceWave,
        0.56,
        1.12
      );

      const baseAutoSpeed = autopilotCruiseSpeed * cornerSpeedFactor;
      const targetAutoSpeed =
        state.boostActive > 0 && (frame.sector === 6 || state.victoryCruise)
          ? boostMaxSpeed * 0.88
          : baseAutoSpeed;
      const gravitySlopeAccel = -frame.slope * 0.16;
      const speedErr = targetAutoSpeed - state.speed;
      const autoAccel = THREE.MathUtils.clamp(speedErr * 4.2, -0.95, 0.48);
      state.isBraking = autoAccel < -0.18;
      state.speed += (autoAccel + gravitySlopeAccel) * clampedDt;
      state.speed = THREE.MathUtils.clamp(state.speed, 0.0, boostMaxSpeed);
    } else {
      // Realistic Manual Vehicle Longitudinal Forces:
      // 1. Gravity slope component along the track tangent (-g_eff * sin(slope))
      const gravitySlopeAccel = -frame.slope * 0.25;

      // 2. Aerodynamic drag (proportional to v * |v|) + rolling resistance + cornering tire scrub drag
      const aeroDragDecel = 3.2 * state.speed * Math.abs(state.speed);
      const rollingResistance = Math.sign(state.speed) * 0.048;
      const cornerScrubDecel =
        Math.sign(state.speed) *
        Math.abs(state.speed) *
        (Math.abs(state.slipAngleRad) * 1.15 + Math.abs(state.steerSmooth) * 0.18);

      const dynamicManualTopFactor = THREE.MathUtils.clamp(
        1.0 + slopeSpeedDelta * 0.48,
        0.86,
        1.14
      );
      const currentManualMaxSpeed =
        (state.boostActive > 0 ? boostMaxSpeed : manualMaxSpeed) * dynamicManualTopFactor;

      const gearIdx = typeof state.gear === 'number' ? THREE.MathUtils.clamp(state.gear - 1, 0, 4) : 0;
      // Engine torque curve peaks around 75% RPM and briefly dips during sequential gear shift
      const powerbandCurve = 0.82 + 0.26 * Math.sin(THREE.MathUtils.clamp(state.rpmNorm, 0.1, 0.95) * Math.PI);
      const shiftTorqueCut = state.shiftTimer > 0 ? 0.55 : 1.0;
      const gearTorque = GEAR_TORQUE_MULT[gearIdx] * powerbandCurve * shiftTorqueCut;

      state.isBraking = false;

      if (rawThrottle > 0 && rawBrake === 0) {
        // Accelerating forward (or braking from reverse first)
        if (state.speed < -0.008) {
          state.isBraking = true;
          state.speed += (1.45 * rawThrottle + gravitySlopeAccel) * clampedDt;
        } else {
          const driveAccel =
            (state.boostActive > 0 ? 0.39 : baseEngineAccel * gearTorque) * rawThrottle;
          const netAccel =
            driveAccel + gravitySlopeAccel - aeroDragDecel - rollingResistance - cornerScrubDecel;
          state.speed += netAccel * clampedDt;
          if (state.speed > currentManualMaxSpeed) {
            state.speed = THREE.MathUtils.lerp(
              state.speed,
              currentManualMaxSpeed,
              1.0 - Math.exp(-8.0 * clampedDt)
            );
          }
        }
      } else if (rawBrake > 0) {
        // Pressing S / Down: Active hydraulic disc braking when moving forward, or reversing when stopped
        if (state.speed > 0.006) {
          state.isBraking = true;
          const hydraulicBrakeDecel = 1.42 * rawBrake;
          const netBrake =
            -hydraulicBrakeDecel +
            gravitySlopeAccel -
            aeroDragDecel -
            rollingResistance -
            cornerScrubDecel;
          state.speed = Math.max(0.0, state.speed + netBrake * clampedDt);
        } else {
          // Engage Reverse gear smoothly
          const reverseAccel = -0.175 * rawBrake;
          state.speed += (reverseAccel + gravitySlopeAccel - aeroDragDecel) * clampedDt;
          state.speed = Math.max(-0.115 * state.topSpeedMultiplier, state.speed);
        }
      } else {
        // Off-Throttle Coasting: Realistic aerodynamic drag + engine compression braking + rolling resistance + slope gravity!
        const engineCompressionBrake = state.speed * 1.15;
        const netCoastAccel =
          gravitySlopeAccel -
          aeroDragDecel -
          rollingResistance -
          engineCompressionBrake -
          cornerScrubDecel;
        state.speed += netCoastAccel * clampedDt;

        // Smooth static friction hold only when nearly stopped on mild gradients
        if (Math.abs(state.speed) < 0.007 && Math.abs(frame.slope) < 0.045) {
          state.speed = 0.0;
        }
      }
    }

    if (state.countdownLocked) {
      state.speed = 0.0;
      state.isBraking = false;
    }

    // Compute longitudinal G-Force & Dynamic Front/Rear Axle Weight Transfer
    const rawLongAccel = (state.speed - prevSpeed) / Math.max(1e-4, clampedDt);
    state.prevSpeed = state.speed;
    state.longitudinalG = THREE.MathUtils.lerp(
      state.longitudinalG,
      THREE.MathUtils.clamp(rawLongAccel / 0.22, -2.4, 2.2),
      1.0 - Math.exp(-16.0 * clampedDt)
    );

    // Braking (-longitudinalG) transfers weight to the front axle (up to 68%), improving front turn-in grip (trail-braking!).
    // Accelerating (+longitudinalG) transfers weight to the rear axle (up to 72%), planting rear traction.
    const weightTransferDelta = THREE.MathUtils.clamp(-state.longitudinalG * 0.11, -0.20, 0.22);
    state.frontAxleLoad = THREE.MathUtils.clamp(0.46 + weightTransferDelta, 0.26, 0.68);
    state.rearAxleLoad = 1.0 - state.frontAxleLoad;

    const apexFactor = isAiCruise
      ? 1.0
      : THREE.MathUtils.clamp(
          1.0 - frame.signedCurvature * state.lateralOffset * 16.0,
          0.88,
          1.14
        );

    // -------------------------------------------------------------------------
    // 2. REALISTIC LATERAL TIRE SLIP, BANKED CORNERING & YAW INERTIA MODEL
    // -------------------------------------------------------------------------
    const bankRad = THREE.MathUtils.degToRad(frame.bankDeg);
    const speedRatio = THREE.MathUtils.clamp(Math.abs(state.speed) / manualMaxSpeed, 0.0, 1.25);

    if (!isAiCruise) {
      const prevYaw = state.headingYaw;

      // Speed-sensitive steering rack with progressive turn-in and self-centering return rate
      const highSpeedSteerDamp = THREE.MathUtils.lerp(1.0, 0.84, Math.min(1.0, speedRatio));
      const rackRate = turnRight !== 0 ? 14.5 * highSpeedSteerDamp : 19.0;
      state.steerSmooth = THREE.MathUtils.lerp(
        state.steerSmooth,
        turnRight,
        1.0 - Math.exp(-rackRate * clampedDt)
      );

      const steerSpeedFactor = THREE.MathUtils.clamp(Math.abs(state.speed) / 0.095, 0.22, 1.0);

      // Trail-braking front bite: loading the front axle under braking or lift-off increases front turn-in authority by up to +18%
      const trailBrakeTurnInBoost = THREE.MathUtils.clamp(
        1.0 + (state.frontAxleLoad - 0.46) * 0.85,
        0.90,
        1.20
      );

      // Banked track support: banked curves naturally counteract part of the centrifugal outward drift
      const bankSupport = Math.sin(bankRad) * 0.18;
      // Centrifugal outward drift caused by track curvature (scales with v^2, saturating smoothly via tanh)
      const centrifugalLoad =
        Math.tanh(frame.signedCurvature * 0.56) *
        0.30 *
        Math.max(0.22, speedRatio * (0.65 + 0.35 * speedRatio)) -
        bankSupport * Math.sign(frame.signedCurvature || 0);

      const isSteeringWithCorner = turnRight !== 0 && turnRight * frame.signedCurvature > 0.20;
      const isWrongWaySteer = turnRight !== 0 && turnRight * frame.signedCurvature < -0.20;

      // Inside-apex racing-line stabilizer + trail-braking turn-in authority
      const insideProgress = turnRight * state.lateralOffset;
      const apexTargetOffset = 0.0058; // 5.8mm ideal inside racing line (curb starts at 7.8mm)

      let targetYaw = 0.0;
      if (turnRight === 0) {
        // Coasting or accelerating straight in a curve without steering: centrifugal inertia pushes car toward outside line
        targetYaw = centrifugalLoad;
      } else if (isSteeringWithCorner) {
        const distToApex = apexTargetOffset - insideProgress;
        const apexSteerFactor = THREE.MathUtils.clamp(distToApex / 0.0045, -0.45, 1.0);
        const inwardCarveYaw =
          -state.steerSmooth *
          0.215 *
          steerSpeedFactor *
          trailBrakeTurnInBoost *
          apexSteerFactor;
        targetYaw = centrifugalLoad * (1.0 - Math.abs(state.steerSmooth)) + inwardCarveYaw;
      } else if (isWrongWaySteer) {
        targetYaw =
          centrifugalLoad -
          state.steerSmooth * 0.205 * steerSpeedFactor * trailBrakeTurnInBoost;
      } else {
        targetYaw =
          centrifugalLoad -
          state.steerSmooth * 0.19 * steerSpeedFactor * trailBrakeTurnInBoost;
      }

      targetYaw = THREE.MathUtils.clamp(targetYaw, -0.35, 0.35);

      // Second-order rotational inertia + tire self-aligning torque so yaw transitions feel physical and weighty
      const yawStiffness = turnRight !== 0 ? 135.0 : 120.0;
      const yawDamping = 21.5;
      const yawError = targetYaw - prevYaw;
      const yawAccel = yawError * yawStiffness - state.yawRate * yawDamping;
      state.yawRate += yawAccel * clampedDt;
      const nextYaw = THREE.MathUtils.clamp(prevYaw + state.yawRate * clampedDt, -0.42, 0.42);

      const roadOnlyYaw = THREE.MathUtils.lerp(
        prevYaw,
        centrifugalLoad,
        1.0 - Math.exp(-11.0 * clampedDt)
      );
      const roadStepRad = roadOnlyYaw - prevYaw;
      const steerStepRad = nextYaw - roadOnlyYaw;

      state.headingYaw = nextYaw;
      state.lastRoadTurnDeg = (roadStepRad * 180) / Math.PI;
      state.lastSteerTurnDeg = (steerStepRad * 180) / Math.PI;
    } else {
      state.lastRoadTurnDeg = 0.0;
      state.lastSteerTurnDeg = 0.0;
    }

    state.turnRight = turnRight;
    state.steerAngle = -(isAiCruise ? turnRight : state.steerSmooth) * 0.45; // +0.45 rad for Left (A), -0.45 rad for Right (D)
    state.steerInput = THREE.MathUtils.lerp(
      state.steerInput,
      turnRight,
      1.0 - Math.exp(-12.0 * clampedDt)
    );

    // Compute real Lateral Cornering G-Force (centripetal v^2 * curvature + steering yaw rate - banking support)
    const rawLatG =
      (state.speed * state.speed * frame.signedCurvature) / 0.022 +
      state.steerInput * speedRatio * 1.15 -
      Math.sin(bankRad) * 0.85;
    state.lateralG = THREE.MathUtils.lerp(
      state.lateralG,
      THREE.MathUtils.clamp(rawLatG, -3.2, 3.2),
      1.0 - Math.exp(-14.0 * clampedDt)
    );

    if (!isAiCruise) {
      // Dynamic Tire Slip Angle & Oversteer Drift Physics:
      // Triggered when cornering lateral G + steering load exceeds rear tire grip threshold,
      // or when trail-braking / power-sliding through a curve at speed.
      const rearGripCapacity = 0.32 * (state.rearAxleLoad / 0.54);
      const corneringDemand =
        Math.abs(state.steerInput) * (0.45 + 0.55 * Math.abs(frame.signedCurvature)) * speedRatio;

      if (
        corneringDemand > rearGripCapacity &&
        Math.abs(state.steerInput) > 0.28 &&
        Math.abs(frame.signedCurvature) > 0.26 &&
        state.speed > 0.095
      ) {
        state.isDrifting = true;
        state.driftDir = Math.sign(turnRight) || Math.sign(state.steerInput) || 1;
        const slipMagnitude = THREE.MathUtils.clamp(
          (corneringDemand - rearGripCapacity) * 0.52 + 0.10,
          0.08,
          0.24
        );
        state.driftAngle = THREE.MathUtils.lerp(
          state.driftAngle,
          -state.driftDir * slipMagnitude,
          1.0 - Math.exp(-10.5 * clampedDt)
        );
        state.tireGrip = THREE.MathUtils.lerp(state.tireGrip, 0.84, 1.0 - Math.exp(-8.0 * clampedDt));
        state.boostCharge = Math.min(1.0, state.boostCharge + clampedDt * 0.34);
      } else {
        state.isDrifting = false;
        state.driftDir = 0;
        state.driftAngle = THREE.MathUtils.lerp(
          state.driftAngle,
          0.0,
          1.0 - Math.exp(-11.5 * clampedDt)
        );
        state.tireGrip = THREE.MathUtils.lerp(state.tireGrip, 1.0, 1.0 - Math.exp(-10.0 * clampedDt));
      }
      state.slipAngleRad = state.driftAngle;

      // Clean Apex Exit Surge: reward carving a curve cleanly without hitting the guardrail
      if (
        state.railImpactActive ||
        state.speed <= 0.08 ||
        Math.abs(state.lateralOffset) >= 0.0089
      ) {
        state.cornerCleanTimer = 0.0;
      } else if (
        Math.abs(frame.signedCurvature) > 0.35 &&
        state.speed > 0.11 &&
        Math.abs(state.lateralOffset) < 0.0085 &&
        !state.railImpactActive
      ) {
        state.cornerCleanTimer += clampedDt;
      } else if (Math.abs(frame.signedCurvature) < 0.26) {
        if (state.cornerCleanTimer >= 0.42 && rawThrottle > 0) {
          state.boostActive = Math.max(state.boostActive, 0.65);
          state.cornerCleanTimer = 0.0;
        } else {
          state.cornerCleanTimer = Math.max(0.0, state.cornerCleanTimer - clampedDt * 2.0);
        }
      }
    }

    // 2b. Nose-Driven Lateral Velocity with Pacejka-style tire grip factor
    let lateralDot = 0.0;
    if (isAiCruise) {
      lateralDot =
        state.speed * (-Math.sin(state.headingYaw)) +
        turnRight * 0.024 * (0.35 + 0.65 * Math.min(1.0, Math.abs(state.speed) / 0.10));
    } else {
      lateralDot = state.speed * (-Math.sin(state.headingYaw)) * (0.80 + 0.06 * state.tireGrip);
    }
    state.lateralVel = lateralDot;
    state.lateralOffset += lateralDot * clampedDt;

    // 3. Two-Stage Curb Warning & Outside-Guardrail Impact / Pinning Stop
    state.curbRumble = 0.0;
    const absLat = Math.abs(state.lateralOffset);
    const signLatCurrent = Math.sign(state.lateralOffset) || 1;
    // Determine if this rail is the INSIDE apex of a corner (e.g. R-RAIL in a right turn, or L-RAIL in a left turn)
    const isInsideApexRail =
      Math.abs(frame.signedCurvature) > 0.35 &&
      signLatCurrent * frame.signedCurvature > 0;
    state.angledIntoRail =
      absLat >= 0.0078 &&
      !isInsideApexRail &&
      ((signLatCurrent > 0 && state.headingYaw < -0.05) ||
        (signLatCurrent < 0 && state.headingYaw > 0.05));
    state.steeringAway =
      absLat >= 0.0078 &&
      ((signLatCurrent > 0 && turnRight < 0) || (signLatCurrent < 0 && turnRight > 0));

    if (absLat < 0.0086) {
      state.railImpactActive = false;
    }

    if (absLat >= 0.0078 && absLat < 0.0090) {
      // Stage 1 — Red/White Curbs (0.0078 <= |lateralOffset| < 0.0090)
      state.curbRumble = THREE.MathUtils.clamp((absLat - 0.0078) / 0.0012, 0.0, 1.0);
      if (!isAiCruise && !isInsideApexRail) {
        state.speed *= 1.0 - 0.12 * state.curbRumble * clampedDt;
      }
    } else if (absLat >= 0.0090) {
      // Stage 2 — Guardrail Contact (|lateralOffset| >= 0.0090)
      const signLat = Math.sign(state.lateralOffset) || 1;
      state.lateralOffset = signLat * 0.0090;
      state.lateralVel = 0.0;

      if (!isAiCruise) {
        const insideApexContact =
          Math.abs(frame.signedCurvature) > 0.35 && signLat * frame.signedCurvature > 0;
        const steeringAway =
          (signLat > 0 && turnRight < 0) || (signLat < 0 && turnRight > 0);
        const steeringIntoWall =
          (signLat > 0 && turnRight > 0) || (signLat < 0 && turnRight < 0);

        if (insideApexContact && !steeringIntoWall) {
          // Gliding along the INSIDE apex of a corner: align nose parallel to the apex curb without stopping!
          state.lateralOffset = signLat * 0.0085;
          state.headingYaw = signLat > 0
            ? Math.max(0.0, state.headingYaw)
            : Math.min(0.0, state.headingYaw);
          state.yawRate *= 0.5;
          state.curbRumble = 0.5;
          state.angledIntoRail = false;
          state.steeringAway = steeringAway;
        } else {
          // Hitting the OUTSIDE guardrail or brushing a wall:
          // Distinguish between a Shallow Wall-Graze (< 9.5° / 0.165 rad) and a Hard Nose-In Crash (>= 9.5°):
          const wallIncidenceRad = -signLat * state.headingYaw;
          const hardCrashIntoWall =
            wallIncidenceRad >= 0.165 ||
            (steeringIntoWall && Math.abs(frame.signedCurvature) < 0.35);

          if (!hardCrashIntoWall && !steeringAway) {
            // Shallow Wall-Graze (< 9.5°): spark-throwing rail brush that bounces the nose ~3.7° back onto the lane!
            state.lateralOffset = signLat * 0.0084;
            state.headingYaw = signLat * 0.065;
            state.yawRate = signLat * 0.45;
            state.curbRumble = 0.85;
            state.isDrifting = true;
            state.driftDir = -signLat;
            state.angledIntoRail = false;
            state.steeringAway = false;
            if (state.railHitCooldown <= 0.0) {
              state.railHitCooldown = 0.22;
              state.speed *= 0.88;
              state.hopVel = Math.max(state.hopVel, 0.005);
              state.chassisRollVel += -signLat * 0.9;
              if (onRailImpactCallback) onRailImpactCallback(0.28);
            }
          } else {
            // Hard Nose-In Crash (>= 9.5° from failing to steer for a corner): heavy guardrail stop penalty
            state.boostActive = 0.0;
            state.cornerCleanTimer = 0.0;
            const angledIntoRail = hardCrashIntoWall;
            state.angledIntoRail = angledIntoRail;
            state.steeringAway = steeringAway;

            if (!state.railImpactActive && angledIntoRail && !steeringAway) {
              state.railImpactActive = true;
              state.railHitCooldown = 0.25;
              const impactSeverity = THREE.MathUtils.clamp(
                0.5 +
                  Math.abs(state.headingYaw) * 1.2 +
                  (Math.abs(state.speed) / manualMaxSpeed) * 0.4,
                0.4,
                1.0
              );
              state.speed *= 0.44;
              state.hopVel = Math.max(state.hopVel, 0.011);
              state.chassisPitchVel += 1.2 * impactSeverity;
              state.chassisRollVel += -signLat * 1.4 * impactSeverity;
              if (onRailImpactCallback) onRailImpactCallback(impactSeverity);
            }

            if (angledIntoRail && !steeringAway) {
              // Keep realistic 12.5° nose-in scrape angle and decelerate against barrier friction
              state.headingYaw = -signLat * THREE.MathUtils.clamp(Math.abs(state.headingYaw), 0.14, 0.22);
              state.yawRate = 0.0;
              state.speed = Math.max(0.0, state.speed - 0.55 * clampedDt);
              state.curbRumble = 1.0;
            } else if (steeringAway) {
              // Player pressed the inward steering key (D off L-RAIL, or A off R-RAIL): peel smoothly off the barrier!
              state.railImpactActive = false;
              state.headingYaw = signLat * 0.13; // Gentle 7.5° peel-away angle toward track center
              state.yawRate = signLat * 0.35;
              state.lateralOffset = signLat * 0.0083;
              state.speed = Math.max(state.speed, 0.085 * state.topSpeedMultiplier);
            }
          }
        }
      }
    }

    // Advance arc-length s along periodic loop projected by cos(headingYaw) and inside-apex racing line factor
    const prevS = state.s;
    const forwardProjection = isAiCruise ? 1.0 : Math.max(0.0, Math.cos(state.headingYaw));
    const ds = (state.speed * forwardProjection * clampedDt) / apexFactor;
    state.s = ((state.s + ds) % totalLength + totalLength) % totalLength;

    // Accumulate signed net forward distance along the current lap and validate sequential 25% / 50% / 75% loop checkpoints
    // so reversing and driving forward near the Start/Finish line can NEVER falsely complete a lap.
    state.lapDistance += ds;
    const progressFrac = state.lapDistance / totalLength;
    if (progressFrac < 0.18) {
      state.lapCheckpointsMask = 0;
    } else if (progressFrac < 0.42) {
      state.lapCheckpointsMask = (state.lapCheckpointsMask & 1) | 1;
    } else if (progressFrac < 0.68) {
      if (state.lapCheckpointsMask & 1) {
        state.lapCheckpointsMask = (state.lapCheckpointsMask & 3) | 2;
      }
    } else if (progressFrac < 0.96) {
      if ((state.lapCheckpointsMask & 3) === 3) {
        state.lapCheckpointsMask |= 4;
      }
    }

    // Continuous 3-Lap Total Race Clock & Lap Completion (Manual Mode only; NEVER advances in Autopilot P)
    if (state.autopilot) {
      state.raceClockActive = false;
      state.currentLapTime = 0.0;
      state.totalRaceTime = 0.0;
      state.lapCount = 1;
      state.lapDistance = -0.025;
      state.lapCheckpointsMask = 0;
    } else if (!state.victoryCruise && !state.raceFinished) {
      if (state.currentLapTime > 0 && state.totalRaceTime < state.currentLapTime) {
        state.totalRaceTime = state.currentLapTime;
      }
      if (!state.countdownLocked && Math.abs(state.speed) > 0.005) {
        state.raceClockActive = true;
      }
      if (!state.countdownLocked && state.raceClockActive) {
        state.currentLapTime += clampedDt;
        state.totalRaceTime += clampedDt;
      }
      if (
        state.speed > 0 &&
        ds > 0 &&
        state.currentLapTime > 2.5 &&
        state.lapDistance >= totalLength * 0.90 &&
        state.lapCheckpointsMask === 7
      ) {
        const distBefore =
          ((startFinishArc - prevS) % totalLength + totalLength) % totalLength;
        if (distBefore > 0 && distBefore <= ds * 1.5) {
          // Reset net lap distance & sequential checkpoints for the new lap
          let nextLapOvershoot =
            ((state.s - startFinishArc) % totalLength + totalLength) % totalLength;
          if (nextLapOvershoot > totalLength * 0.5) {
            nextLapOvershoot -= totalLength;
          }
          state.lapDistance = nextLapOvershoot;
          state.lapCheckpointsMask = 0;

          state.lastLapTime = state.currentLapTime;
          if (state.bestLapTime === null || state.lastLapTime < state.bestLapTime) {
            state.bestLapTime = state.lastLapTime;
          }
          state.lapTimes.push(state.lastLapTime);
          state.currentLapTime = 0.0;

          if (state.lapCount < 3) {
            const completedLap = state.lapCount;
            state.lapCount += 1;
            if (onLapCompleteCallback) {
              onLapCompleteCallback(
                state.lastLapTime,
                state.bestLapTime,
                completedLap,
                state.totalRaceTime,
                false
              );
            }
          } else {
            state.finishTotalTime = state.totalRaceTime;
            state.raceFinished = true;
            state.raceClockActive = false;
            state.victoryCruise = false;
            state.boostActive = 0.0;
            if (onLapCompleteCallback) {
              onLapCompleteCallback(
                state.lastLapTime,
                state.bestLapTime,
                3,
                state.finishTotalTime,
                true
              );
            }
            if (onRaceFinishCallback) {
              onRaceFinishCallback(
                state.finishTotalTime,
                state.lapTimes.slice(),
                state.bestLapTime
              );
            }
          }
        }
      }
    }

    // -------------------------------------------------------------------------
    // 4. 2ND-ORDER SPRING-DAMPER CHASSIS SUSPENSION (PITCH, ROLL, HEAVE & 4-WHEEL TRAVEL)
    // -------------------------------------------------------------------------
    // Vertical slope transition impulse (crests unload suspension, dips compress suspension)
    const slopeRate = (frame.slope - (state.prevSlope || frame.slope)) / Math.max(1e-4, clampedDt);
    state.prevSlope = frame.slope;
    if (Math.abs(state.speed) > 0.04 && Math.abs(slopeRate) > 0.08) {
      state.hopVel += THREE.MathUtils.clamp(-slopeRate * state.speed * 0.015, -0.004, 0.004);
    }

    // Vertical hop suspension spring-damper
    if (state.hopHeight > 0 || state.hopVel !== 0) {
      state.hopHeight += state.hopVel * clampedDt;
      state.hopVel -= (0.20 + state.hopHeight * 18.0) * clampedDt;
      if (state.hopHeight <= 0) {
        state.hopHeight = 0;
        state.hopVel = 0;
      }
    }

    // Longitudinal Pitch Spring-Damper (+pitch = nose dive on braking, -pitch = rear squat on acceleration/boost)
    const boostSquat = state.boostActive > 0 ? -0.028 : 0.0;
    const shiftPitchKick = state.shiftTimer > 0.04 ? -0.014 : 0.0;
    const targetPitch = THREE.MathUtils.clamp(
      -state.longitudinalG * 0.036 + boostSquat + shiftPitchKick,
      -0.085,
      0.095
    );
    const pitchAccel = (targetPitch - state.chassisPitch) * 140.0 - state.chassisPitchVel * 18.5;
    state.chassisPitchVel += pitchAccel * clampedDt;
    state.chassisPitch = THREE.MathUtils.clamp(
      state.chassisPitch + state.chassisPitchVel * clampedDt,
      -0.11,
      0.11
    );

    // Lateral Roll Spring-Damper (body lean from lateral G + curb vibration on left/right side)
    const curbSideSign = Math.sign(state.lateralOffset) || 0;
    const curbRollJitter =
      state.curbRumble > 0
        ? curbSideSign * Math.sin(state.s * 680.0) * 0.035 * state.curbRumble
        : 0.0;
    const targetRoll = THREE.MathUtils.clamp(
      state.lateralG * 0.046 + curbRollJitter,
      -0.13,
      0.13
    );
    const rollAccel = (targetRoll - state.chassisRoll) * 155.0 - state.chassisRollVel * 19.5;
    state.chassisRollVel += rollAccel * clampedDt;
    state.chassisRoll = THREE.MathUtils.clamp(
      state.chassisRoll + state.chassisRollVel * clampedDt,
      -0.15,
      0.15
    );

    // 4-Corner Wheel Suspension Compression [FL, FR, RL, RR] in meters
    const pitchComp = state.chassisPitch * 0.0042;
    const rollComp = state.chassisRoll * 0.0038;
    const leftCurbWave =
      state.lateralOffset < -0.0075
        ? Math.sin(state.s * 640.0) * 0.00035 * state.curbRumble
        : 0.0;
    const rightCurbWave =
      state.lateralOffset > 0.0075
        ? Math.sin(state.s * 640.0) * 0.00035 * state.curbRumble
        : 0.0;
    state.wheelCompression[0] = pitchComp - rollComp + leftCurbWave; // Front-Left
    state.wheelCompression[1] = pitchComp + rollComp + rightCurbWave; // Front-Right
    state.wheelCompression[2] = -pitchComp - rollComp + leftCurbWave; // Rear-Left
    state.wheelCompression[3] = -pitchComp + rollComp + rightCurbWave; // Rear-Right

    // Re-evaluate exact 3D pose & right-handed orientation quaternion on the banked spline
    syncPoseFromSpline();

    // -------------------------------------------------------------------------
    // 5. MULTIPLAYER 3 AUTOPILOT RIVAL CARS & LIVE 4-CAR RACE POSITION
    // -------------------------------------------------------------------------
    if (state.gameMode === 'multiplayer') {
      const playerTotalDist = (state.lapCount - 1) * totalLength + state.lapDistance;
      const aiActive =
        !state.countdownLocked &&
        (state.raceClockActive || state.autopilot || Math.abs(state.speed) > 0.003);

      let carsAheadOfPlayer = 0;

      for (let i = 0; i < state.aiRivals.length; i++) {
        const rival = state.aiRivals[i];
        const rFrame = sampleTrackAtArcLength(rival.s, _aiSampleOut);

        if (!aiActive) {
          rival.speed = 0.0;
          rival.prevSpeed = 0.0;
          rival.isBraking = false;
          rival.isDrifting = false;
          rival.boostActive = 0.0;
          rival.rpmNorm = state.countdownLocked ? 0.65 : 0.15;
          syncAiRivalPose(rival);
          if (rival.totalDistance > playerTotalDist) {
            carsAheadOfPlayer++;
          }
          continue;
        }

        // Compute Autopilot cornering & sector speed envelope for this AI rival
        const rWrapped = ((rival.s % totalLength) + totalLength) % totalLength;
        const rCurvNorm = THREE.MathUtils.clamp(Math.abs(rFrame.signedCurvature) / 1.25, 0.0, 1.0);
        const rInCat =
          THREE.MathUtils.smoothstep(rWrapped, 0.40, 0.56) *
          (1.0 - THREE.MathUtils.smoothstep(rWrapped, 1.20, 1.38));
        const rInLamp =
          THREE.MathUtils.smoothstep(rWrapped, 1.46, 1.64) *
          (1.0 - THREE.MathUtils.smoothstep(rWrapped, 2.34, 2.52));
        const rCatProg = THREE.MathUtils.clamp((rWrapped - 0.46) / 0.86, 0.0, 1.0);
        const rCatSlow =
          rInCat *
          (0.34 * Math.exp(-Math.pow((rCatProg - 0.24) / 0.26, 2.0)) +
            0.14 * (1.0 - rCatProg));
        const rLampProg = THREE.MathUtils.clamp((rWrapped - 1.50) / 0.98, 0.0, 1.0);
        const rLampSlow =
          rInLamp *
          (0.36 * Math.exp(-Math.pow((rLampProg - 0.38) / 0.28, 2.0)) +
            0.12 * (1.0 - rLampProg));

        const rCadence =
          0.025 * Math.sin(rWrapped * 10.5 + rival.cadencePhase) +
          0.018 * Math.cos(rWrapped * 17.3 - rival.cadencePhase);
        const rSlopeDelta = THREE.MathUtils.clamp(
          rFrame.slope > 0 ? -rFrame.slope * 0.62 : -rFrame.slope * 0.38,
          -0.22,
          0.16
        );
        const rBaseSlow = Math.max(rCatSlow, rLampSlow, rCurvNorm * 0.23);

        // Gentle rubber-banding so the 3 AI cars keep an exciting pack battle around the player
        const distGapToPlayer = rival.totalDistance - playerTotalDist;
        const rubberBandFactor = THREE.MathUtils.clamp(-distGapToPlayer * 0.14, -0.08, 0.09);

        const rSpeedFactor = THREE.MathUtils.clamp(
          (1.0 - rBaseSlow + rSlopeDelta + rCadence) * rival.paceMultiplier + rubberBandFactor,
          0.52,
          1.10
        );

        if (rival.boostActive > 0) {
          rival.boostActive = Math.max(0.0, rival.boostActive - clampedDt);
        }

        const rTargetSpeed =
          (rival.boostActive > 0 ? boostMaxSpeed * 0.84 : autopilotCruiseSpeed) * rSpeedFactor;
        const rSpeedErr = rTargetSpeed - rival.speed;
        const rAccel = THREE.MathUtils.clamp(rSpeedErr * 4.0, -0.88, 0.44);
        rival.prevSpeed = rival.speed;
        rival.isBraking = rAccel < -0.16;
        rival.speed = THREE.MathUtils.clamp(
          rival.speed + (rAccel - rFrame.slope * 0.15) * clampedDt,
          0.0,
          boostMaxSpeed * 0.94
        );
        rival.rpmNorm = THREE.MathUtils.clamp(rival.speed / (manualMaxSpeed * 1.05), 0.18, 0.98);

        // Autopilot Apex Steering + Preferred Lane Weaving
        const rApexIdeal = THREE.MathUtils.clamp(
          rival.preferredLaneOffset * (1.0 - rCurvNorm * 0.55) - rFrame.signedCurvature * 0.00055,
          -0.0052,
          0.0052
        );

        // Side-by-side lane avoidance with the player car so cars don't overlap on the roadbed
        let avoidOffset = 0.0;
        const longitudinalDist = Math.abs(rival.totalDistance - playerTotalDist);
        if (longitudinalDist < 0.022) {
          const latDiff = rival.lateralOffset - state.lateralOffset;
          if (Math.abs(latDiff) < 0.0046) {
            const pushDir = latDiff >= 0 ? 1 : -1;
            avoidOffset = pushDir * (0.0048 - Math.abs(latDiff)) * 0.85;
          }
        }

        const rLatErr = THREE.MathUtils.clamp(rApexIdeal + avoidOffset, -0.0068, 0.0068) - rival.lateralOffset;
        const rTurnRight = THREE.MathUtils.clamp(rLatErr * 34.0, -0.35, 0.35);
        rival.steerInput = THREE.MathUtils.lerp(
          rival.steerInput,
          rTurnRight,
          1.0 - Math.exp(-12.0 * clampedDt)
        );
        rival.steerAngle = -rival.steerInput * 0.45;
        rival.headingYaw = THREE.MathUtils.lerp(
          rival.headingYaw,
          THREE.MathUtils.clamp(-rTurnRight * 0.14, -0.14, 0.14),
          1.0 - Math.exp(-10.5 * clampedDt)
        );

        const rLatDot =
          rival.speed * (-Math.sin(rival.headingYaw)) +
          rTurnRight * 0.022 * (0.35 + 0.65 * Math.min(1.0, rival.speed / 0.10));
        rival.lateralOffset = THREE.MathUtils.clamp(
          rival.lateralOffset + rLatDot * clampedDt,
          -0.0072,
          0.0072
        );

        // Autopilot Corner Drift & Straightaway Boost Sparks
        const rDriftAlpha = 1.0 - Math.exp(-8.0 * clampedDt);
        if (Math.abs(rFrame.signedCurvature) > 0.52 && rival.speed > 0.10) {
          rival.isDrifting = true;
          rival.driftDir = Math.sign(rFrame.signedCurvature) || 1;
          rival.driftAngle = THREE.MathUtils.lerp(
            rival.driftAngle,
            -rival.driftDir * 0.19,
            rDriftAlpha
          );
          rival.boostCharge = Math.min(1.0, rival.boostCharge + clampedDt * 0.26);
        } else {
          rival.isDrifting = false;
          rival.driftDir = 0;
          rival.driftAngle = THREE.MathUtils.lerp(rival.driftAngle, 0.0, rDriftAlpha);
        }

        if (rFrame.sector === 6 && rival.boostCharge > 0.50) {
          rival.boostActive = 0.42;
          rival.boostCharge = Math.max(0.2, rival.boostCharge - clampedDt * 0.35);
        }

        // Suspension Pitch & Roll for AI Rival
        const rLongG = THREE.MathUtils.clamp(
          (rival.speed - rival.prevSpeed) / Math.max(1e-4, clampedDt * 0.22),
          -1.8,
          1.8
        );
        const rLatG = THREE.MathUtils.clamp(
          (rival.speed * rival.speed * rFrame.signedCurvature) / 0.022,
          -2.5,
          2.5
        );
        rival.chassisPitch = THREE.MathUtils.lerp(
          rival.chassisPitch,
          THREE.MathUtils.clamp(-rLongG * 0.032 + (rival.boostActive > 0 ? -0.024 : 0.0), -0.08, 0.08),
          1.0 - Math.exp(-14.0 * clampedDt)
        );
        rival.chassisRoll = THREE.MathUtils.lerp(
          rival.chassisRoll,
          THREE.MathUtils.clamp(rLatG * 0.042, -0.12, 0.12),
          1.0 - Math.exp(-14.0 * clampedDt)
        );

        // Advance AI rival arc-length & lap counter
        const rDs = rival.speed * clampedDt;
        rival.s = ((rival.s + rDs) % totalLength + totalLength) % totalLength;
        rival.lapDistance += rDs;
        if (rival.lapDistance >= totalLength) {
          rival.lapDistance -= totalLength;
          rival.lapCount += 1;
        }
        rival.totalDistance = (rival.lapCount - 1) * totalLength + rival.lapDistance;

        syncAiRivalPose(rival);

        if (rival.totalDistance > playerTotalDist) {
          carsAheadOfPlayer++;
        }
      }

      if (!state.raceFinished) {
        state.playerRacePosition = 1 + carsAheadOfPlayer;
      }
    } else {
      state.playerRacePosition = 1;
    }

    return state;
  }

  return {
    world,
    state,
    keys,
    stepPhysics,
    sampleTrackAtArcLength,
    teleportToSector,
    resetToStart,
    setAutopilot,
    setGameMode,
    setTouchKey,
    clearTouchKeys,
    notifyLightsOut,
    onLapComplete: (cb) => {
      onLapCompleteCallback = cb;
    },
    onModeChange: (cb) => {
      onModeChangeCallback = cb;
    },
    onRaceFinish: (cb) => {
      onRaceFinishCallback = cb;
    },
    onRailImpact: (cb) => {
      onRailImpactCallback = cb;
    },
  };
}
