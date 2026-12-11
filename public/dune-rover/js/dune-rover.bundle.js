/**
 * Dune Rover - Complete Self-Contained Bundle
 * Designed to work seamlessly in both file:// and http:// contexts.
 */
(function() {
  'use strict';

  // ================= NOISE.JS =================
  /**
   * Dune Rover - Math & Noise Utilities
   */
  class SimplexNoise {
    constructor(seed = 1337) {
      this.seed = seed;
      this.p = new Uint8Array(256);
      this.perm = new Uint8Array(512);
      this.permMod12 = new Uint8Array(512);
      this.init(seed);
    }

    init(seed) {
      // Linear congruential generator for seed
      let s = seed % 2147483647;
      if (s <= 0) s += 2147483646;
      const nextRandom = () => {
        s = (s * 16807) % 2147483647;
        return (s - 1) / 2147483646;
      };

      for (let i = 0; i < 256; i++) {
        this.p[i] = i;
      }
      // Shuffle
      for (let i = 255; i > 0; i--) {
        const j = Math.floor(nextRandom() * (i + 1));
        const temp = this.p[i];
        this.p[i] = this.p[j];
        this.p[j] = temp;
      }
      for (let i = 0; i < 512; i++) {
        this.perm[i] = this.p[i & 255];
        this.permMod12[i] = this.perm[i] % 12;
      }
    }

    // 1D Perlin/Cosine Noise
    noise1D(x) {
      const xi = Math.floor(x);
      const xf = x - xi;
      const s = xf * xf * (3 - 2 * xf); // Smoothstep

      const g0 = ((this.perm[xi & 255] / 255) * 2 - 1);
      const g1 = ((this.perm[(xi + 1) & 255] / 255) * 2 - 1);

      return g0 * (1 - s) + g1 * s;
    }

    // 2D Simplex Noise
    noise2D(xin, yin) {
      const F2 = 0.5 * (Math.sqrt(3.0) - 1.0);
      const G2 = (3.0 - Math.sqrt(3.0)) / 6.0;
      let n0, n1, n2;

      const s = (xin + yin) * F2;
      const i = Math.floor(xin + s);
      const j = Math.floor(yin + s);
      const t = (i + j) * G2;
      const X0 = i - t;
      const Y0 = j - t;
      const x0 = xin - X0;
      const y0 = yin - Y0;

      let i1, j1;
      if (x0 > y0) {
        i1 = 1;
        j1 = 0;
      } else {
        i1 = 0;
        j1 = 1;
      }

      const x1 = x0 - i1 + G2;
      const y1 = y0 - j1 + G2;
      const x2 = x0 - 1.0 + 2.0 * G2;
      const y2 = y0 - 1.0 + 2.0 * G2;

      const ii = i & 255;
      const jj = j & 255;
      const gi0 = this.permMod12[ii + this.perm[jj]];
      const gi1 = this.permMod12[ii + i1 + this.perm[jj + j1]];
      const gi2 = this.permMod12[ii + 1 + this.perm[jj + 1]];

      const grad3 = [
        [1,1],[ -1,1],[1,-1],[ -1,-1],
        [1,0],[ -1,0],[1,0],[ -1,0],
        [0,1],[0,-1],[0,1],[0,-1]
      ];

      let t0 = 0.5 - x0 * x0 - y0 * y0;
      if (t0 < 0) n0 = 0.0;
      else {
        t0 *= t0;
        n0 = t0 * t0 * (grad3[gi0][0] * x0 + grad3[gi0][1] * y0);
      }

      let t1 = 0.5 - x1 * x1 - y1 * y1;
      if (t1 < 0) n1 = 0.0;
      else {
        t1 *= t1;
        n1 = t1 * t1 * (grad3[gi1][0] * x1 + grad3[gi1][1] * y1);
      }

      let t2 = 0.5 - x2 * x2 - y2 * y2;
      if (t2 < 0) n2 = 0.0;
      else {
        t2 *= t2;
        n2 = t2 * t2 * (grad3[gi2][0] * x2 + grad3[gi2][1] * y2);
      }

      return 70.0 * (n0 + n1 + n2);
    }
  }


  // ================= TERRAIN.JS =================
  /**
   * Dune Rover - Procedural Terrain & Biome Generator
   * 
   * 100m chunks streaming with slope clamping (max 50 degrees)
   * Biomes:
   *  - Dunes (0 - 1000m): friction 0.9, soft rolling hills, desert props
   *  - Canyon (1000 - 3000m): friction 0.8, steep ledges, gaps & rope bridges, rock spires
   *  - Salt Flats (> 3000m): friction 0.5, low grip, long ramps/jumps, wind gusts
   */

  const PIXELS_PER_METER = 40;
  const CHUNK_SIZE_METERS = 100;
  const CHUNK_WIDTH = CHUNK_SIZE_METERS * PIXELS_PER_METER; // 4000 px per chunk
  const MAX_SLOPE_RAD = (50 * Math.PI) / 180; // 50 deg max slope
  const MAX_SLOPE_TAN = Math.tan(MAX_SLOPE_RAD); // ~1.1917

  const BIOMES = {
    DUNES: {
      id: 'dunes',
      name: 'DUNES',
      startMeters: 0,
      endMeters: 1000,
      friction: 0.9,
      skyTop: '#1b0c36',
      skyMid: '#c85028',
      skyBottom: '#f59e42',
      sunColor: '#ffe494',
      bgDuneFar: '#7b2e41',
      bgDuneNear: '#b24438',
      terrainSurface: '#e6933c',
      terrainDeep: '#742f1b',
      terrainUnder: '#41150c',
      propColors: {
        cactus: '#2e7d32',
        rock: '#8d6e63',
        wood: '#5d4037'
      }
    },
    CANYON: {
      id: 'canyon',
      name: 'RED ROCK CANYON',
      startMeters: 1000,
      endMeters: 3000,
      friction: 0.8,
      skyTop: '#240d2b',
      skyMid: '#862939',
      skyBottom: '#e0653d',
      sunColor: '#ffb366',
      bgDuneFar: '#4a152d',
      bgDuneNear: '#731e2a',
      terrainSurface: '#bd3a2a',
      terrainDeep: '#5e1b1d',
      terrainUnder: '#330f14',
      propColors: {
        cactus: '#1b5e20',
        rock: '#4e342e',
        wood: '#3e2723'
      }
    },
    SALT_FLATS: {
      id: 'salt_flats',
      name: 'SALT FLATS',
      startMeters: 3000,
      endMeters: Infinity,
      friction: 0.5,
      skyTop: '#0a1d37',
      skyMid: '#225577',
      skyBottom: '#68b0c8',
      sunColor: '#cceeff',
      bgDuneFar: '#1d405b',
      bgDuneNear: '#306987',
      terrainSurface: '#e8f4f8',
      terrainDeep: '#8cb5c4',
      terrainUnder: '#496f84',
      propColors: {
        cactus: '#455a64',
        rock: '#78909c',
        wood: '#37474f'
      }
    }
  };

  class TerrainManager {
    constructor(seed = 4242) {
      this.noise = new SimplexNoise(seed);
      this.chunks = new Map(); // chunkIndex -> ChunkData
      this.activeChunkIndices = [];
      this.highestGeneratedChunk = -1;
      this.levelConfig = null;
    }

    reset(seed = Math.floor(Math.random() * 100000), levelConfig = null) {
      this.noise = new SimplexNoise(seed);
      this.chunks.clear();
      this.activeChunkIndices = [];
      this.highestGeneratedChunk = -1;
      this.levelConfig = levelConfig;
    }

    getBiomeAt(meters) {
      if (this.levelConfig && this.levelConfig.biomeId) {
        if (this.levelConfig.biomeId === 'canyon') return BIOMES.CANYON;
        if (this.levelConfig.biomeId === 'salt_flats') return BIOMES.SALT_FLATS;
        return BIOMES.DUNES;
      }
      if (meters < 1000) return BIOMES.DUNES;
      if (meters < 3000) return BIOMES.CANYON;
      return BIOMES.SALT_FLATS;
    }

    getBiomeAtPixel(x) {
      const meters = Math.max(0, x / PIXELS_PER_METER);
      return this.getBiomeAt(meters);
    }

    // Raw procedural height without slope clamp
    getRawHeight(x) {
      if (x <= 400) {
        // Gentle flat starting pad for the rover spawn
        return 450;
      }

      const meters = x / PIXELS_PER_METER;
      const biome = this.getBiomeAt(meters);

      let baseH = 500;
      let elevation = 0;

      if (biome.id === 'dunes') {
        // Rolling smooth dunes: large waves + medium bumps + small ripples
        const w1 = Math.sin(x * 0.0012) * 120;
        const w2 = this.noise.noise1D(x * 0.003) * 60;
        const w3 = this.noise.noise1D(x * 0.01) * 15;
        elevation = w1 + w2 + w3;
      } else if (biome.id === 'canyon') {
        // Steeper plateaus, canyon steps, undulating drops
        const w1 = Math.sin(x * 0.0015) * 160;
        const plateau = Math.tanh(Math.sin(x * 0.002) * 3) * 90;
        const w2 = this.noise.noise1D(x * 0.004) * 80;
        const w3 = this.noise.noise1D(x * 0.015) * 10;
        elevation = w1 + plateau + w2 + w3;
      } else {
        // Salt flats: vast flat high-speed expanses interrupted by massive launch ramps
        const flatBase = Math.sin(x * 0.0005) * 60;
        const ramp = Math.max(0, Math.sin(x * 0.0025)) * 140;
        const ripples = this.noise.noise1D(x * 0.02) * 8;
        elevation = flatBase + ramp + ripples;
      }

      // Scale elevation by level difficulty if in Campaign mode
      if (this.levelConfig && this.levelConfig.hillScale) {
        elevation *= this.levelConfig.hillScale;
      }

      // Smooth transition from spawn pad (first 1000 px)
      if (x < 1200) {
        const blend = Math.max(0, (x - 400) / 800);
        elevation *= blend * blend;
      }

      // Smooth flat landing strip around Finish Line in Level Mode
      if (this.levelConfig && this.levelConfig.targetMeters) {
        const targetX = this.levelConfig.targetMeters * PIXELS_PER_METER;
        const distToFinish = Math.abs(x - targetX);
        if (distToFinish < 220) {
          const finishBlend = Math.max(0, (distToFinish - 60) / 160);
          elevation *= finishBlend * finishBlend;
        }
      }

      return baseH - elevation;
    }

    // Generate a chunk with slope clamping pass
    generateChunk(chunkIndex) {
      if (this.chunks.has(chunkIndex)) {
        return this.chunks.get(chunkIndex);
      }

      const startX = chunkIndex * CHUNK_WIDTH;
      const endX = startX + CHUNK_WIDTH;
      const step = 20; // Resolution: 20 pixels per point
      const pointsCount = Math.floor(CHUNK_WIDTH / step) + 1;
      const points = [];

      // Prior chunk last height to maintain continuity
      let prevY = 450;
      if (chunkIndex > 0 && this.chunks.has(chunkIndex - 1)) {
        const prevChunk = this.chunks.get(chunkIndex - 1);
        prevY = prevChunk.points[prevChunk.points.length - 1].y;
      } else if (chunkIndex > 0) {
        prevY = this.getRawHeight(startX);
      }

      // Step 1: sample raw heights
      for (let i = 0; i < pointsCount; i++) {
        const x = startX + i * step;
        let y = this.getRawHeight(x);
        points.push({ x, y });
      }

      // Step 2: Forward Slope-clamping pass to guarantee every hill can be climbed (< 50 deg)
      const maxDeltaY = step * MAX_SLOPE_TAN; // max vertical change between steps

      if (chunkIndex === 0) {
        points[0].y = 450;
      } else {
        points[0].y = prevY;
      }

      for (let i = 1; i < points.length; i++) {
        const delta = points[i].y - points[i - 1].y;
        if (Math.abs(delta) > maxDeltaY) {
          points[i].y = points[i - 1].y + Math.sign(delta) * maxDeltaY;
        }
      }

      // Step 4: Special features (Bridges in Canyon biome)
      const chunkMeters = (chunkIndex * CHUNK_WIDTH) / PIXELS_PER_METER;
      const biome = this.getBiomeAt(chunkMeters);
      const bridges = [];

      if (biome.id === 'canyon' && chunkIndex % 2 === 1) {
        // Create a 6m-8m chasm with a hanging wooden bridge
        const gapMeters = 6.5;
        const gapPx = gapMeters * PIXELS_PER_METER; // ~260 px
        const bridgeStart = startX + CHUNK_WIDTH * 0.45;
        const bridgeEnd = bridgeStart + gapPx;

        const yStart = this.samplePointsHeight(points, bridgeStart);
        const yEnd = this.samplePointsHeight(points, bridgeEnd);

        // Carve chasm below bridge
        for (let p of points) {
          if (p.x >= bridgeStart && p.x <= bridgeEnd) {
            const t = (p.x - bridgeStart) / gapPx;
            const bridgeSurfaceY = yStart + (yEnd - yStart) * t + Math.sin(t * Math.PI) * 12; // slight sag
            p.chasmY = p.y + 140; // drop the canyon floor down
            p.bridgeY = bridgeSurfaceY;
          }
        }

        bridges.push({
          startX: bridgeStart,
          endX: bridgeEnd,
          startY: yStart,
          endY: yEnd
        });
      }

      // Step 5: Generate Collectibles & Props
      const collectibles = [];
      const props = [];

      // Fuel cans: one every 120 - 180 meters (~4800 - 7200 px)
      // We place roughly one fuel can per chunk, with variance
      if (chunkIndex > 0) {
        const fuelX = startX + 800 + (this.noise.noise1D(chunkIndex * 19.3) * 0.5 + 0.5) * 2400;
        const fuelY = this.samplePointsHeight(points, fuelX) - 25;
        collectibles.push({
          type: 'fuel',
          x: fuelX,
          y: fuelY,
          radius: 18,
          collected: false
        });
      }

      // Checkpoint flag every 500m (every 500 * 40 = 20,000 px = every 5th chunk)
      const checkpointMeters = Math.floor(chunkMeters / 500) * 500;
      const checkpointX = checkpointMeters * PIXELS_PER_METER;
      if (checkpointX >= startX && checkpointX < endX && checkpointMeters > 0) {
        props.push({
          type: 'checkpoint',
          x: checkpointX,
          y: this.samplePointsHeight(points, checkpointX),
          meters: checkpointMeters,
          active: false
        });
      }

      // Coin clusters on hill crests / jumps
      for (let i = 2; i < points.length - 2; i += 3) {
        const p = points[i];
        // Check if this point is a hillcrest (local peak, lower y value in canvas)
        const prev = points[i - 1];
        const next = points[i + 1];
        if (p.y < prev.y && p.y < next.y) {
          // Peak! Place an arc of 4-6 coins above the crest
          const coinCount = 5;
          const arcSpread = 160;
          for (let c = 0; c < coinCount; c++) {
            const t = c / (coinCount - 1);
            const cx = p.x - arcSpread / 2 + t * arcSpread;
            const cy = p.y - 35 - Math.sin(t * Math.PI) * 45;
            collectibles.push({
              type: 'coin',
              x: cx,
              y: cy,
              radius: 12,
              value: 1,
              collected: false
            });
          }
        }
      }

      // Decorative props (cacti, desert rocks, dried trees, bones)
      const propCount = 6 + Math.floor(Math.abs(this.noise.noise1D(chunkIndex * 7.1)) * 5);
      for (let k = 0; k < propCount; k++) {
        const px = startX + 150 + k * (CHUNK_WIDTH / propCount) + (this.noise.noise1D(chunkIndex * 13 + k) * 80);
        if (px < startX || px > endX) continue;
        const py = this.samplePointsHeight(points, px);

        let propType = 'cactus';
        if (biome.id === 'dunes') {
          propType = (k % 3 === 0) ? 'cactus' : (k % 3 === 1 ? 'rock' : 'shrub');
        } else if (biome.id === 'canyon') {
          propType = (k % 3 === 0) ? 'rock_spire' : (k % 3 === 1 ? 'bones' : 'sign');
        } else {
          propType = (k % 2 === 0) ? 'salt_crystal' : 'marker_flag';
        }

        props.push({
          type: propType,
          x: px,
          y: py,
          scale: 0.7 + (Math.abs(this.noise.noise1D(px * 0.05)) * 0.6)
        });
      }

      const chunkData = {
        index: chunkIndex,
        startX,
        endX,
        points,
        bridges,
        collectibles,
        props,
        biome
      };

      this.chunks.set(chunkIndex, chunkData);
      return chunkData;
    }

    samplePointsHeight(points, x) {
      if (x <= points[0].x) return points[0].y;
      if (x >= points[points.length - 1].x) return points[points.length - 1].y;

      const step = 20;
      const idx = Math.floor((x - points[0].x) / step);
      const i = Math.min(Math.max(0, idx), points.length - 2);
      const p1 = points[i];
      const p2 = points[i + 1];
      const t = (x - p1.x) / (p2.x - p1.x);

      // If bridge sag is active
      if (p1.bridgeY !== undefined && p2.bridgeY !== undefined) {
        return p1.bridgeY + (p2.bridgeY - p1.bridgeY) * t;
      }

      return p1.y + (p2.y - p1.y) * t;
    }

    // Update streamed chunks based on rover position
    // Requirement: Generate 3 chunks ahead, delete chunks 2 behind
    updateStreaming(roverX) {
      const currentChunk = Math.floor(roverX / CHUNK_WIDTH);
      const minChunk = Math.max(0, currentChunk - 2);
      const maxChunk = currentChunk + 3;

      // Prune old chunks behind
      for (const [idx] of this.chunks) {
        if (idx < minChunk) {
          this.chunks.delete(idx);
        }
      }

      // Ensure active chunks exist
      this.activeChunkIndices = [];
      for (let c = minChunk; c <= maxChunk; c++) {
        if (!this.chunks.has(c)) {
          this.generateChunk(c);
        }
        this.activeChunkIndices.push(c);
      }
    }

    // Precise continuous height query at any world x
    getHeightAt(x) {
      if (x < 0) x = 0;
      const chunkIdx = Math.floor(x / CHUNK_WIDTH);
      let chunk = this.chunks.get(chunkIdx);
      if (!chunk) {
        chunk = this.generateChunk(chunkIdx);
      }
      return this.samplePointsHeight(chunk.points, x);
    }

    // Surface slope angle and normal vector
    getSlopeAndNormal(x) {
      const delta = 2.0;
      const y1 = this.getHeightAt(x - delta);
      const y2 = this.getHeightAt(x + delta);
      const dx = delta * 2;
      const dy = y2 - y1;
      const angle = Math.atan2(dy, dx);

      // Normal is perpendicular to tangent (dx, dy) pointing UP into the air (negative canvas Y)
      const len = Math.hypot(dx, dy) || 1.0;
      const nx = dy / len;
      const ny = -dx / len;

      return {
        angle,
        slope: dy / dx,
        normal: { x: nx, y: ny }
      };
    }

    // Get active collectibles in range of rover
    getCollectiblesNear(x, radius = 800) {
      const results = [];
      for (const idx of this.activeChunkIndices) {
        const chunk = this.chunks.get(idx);
        if (!chunk) continue;
        for (const item of chunk.collectibles) {
          if (!item.collected && Math.abs(item.x - x) < radius) {
            results.push(item);
          }
        }
      }
      return results;
    }

    // Checkpoints
    getCheckpointsNear(x, radius = 800) {
      const results = [];
      for (const idx of this.activeChunkIndices) {
        const chunk = this.chunks.get(idx);
        if (!chunk) continue;
        for (const p of chunk.props) {
          if (p.type === 'checkpoint' && Math.abs(p.x - x) < radius) {
            results.push(p);
          }
        }
      }
      return results;
    }
  }


  // ================= PHYSICS.JS =================
  /**
   * Dune Rover - Vehicle Physics Engine
   * 
   * Rock-solid 2D Raycast & Spring-Damper Suspension Physics
   * 100% stable, jitter-free, tuned for Hill-Climb style gameplay.
   */

  const ROVER_BODIES = [
    {
      id: 'dune_buggy',
      name: 'Dune Buggy',
      desc: 'Balanced all-rounder with responsive suspension.',
      mass: 1.0,
      cogY: 6,
      wheelbase: 68,
      wheelRadius: 18,
      suspensionLength: 32,
      suspensionStiffness: 65,
      suspensionDamping: 8.5,
      bodyColor: '#e65100',
      accentColor: '#ffb74d',
      wheelColor: '#263238',
      rimColor: '#ff9800',
      rollCage: true
    },
    {
      id: 'sand_hopper',
      name: 'Sand Hopper',
      desc: 'Ultra-lightweight and nimble. Easy to flip and launch.',
      mass: 0.8,
      cogY: 4,
      wheelbase: 56,
      wheelRadius: 16,
      suspensionLength: 36,
      suspensionStiffness: 55,
      suspensionDamping: 7.0,
      bodyColor: '#00897b',
      accentColor: '#4db6ac',
      wheelColor: '#212121',
      rimColor: '#80cbc4',
      rollCage: true
    },
    {
      id: 'desert_tank',
      name: 'Desert Tank',
      desc: 'Heavy and grounded. Unstoppable climber that crushes steep dunes.',
      mass: 1.4,
      cogY: 10,
      wheelbase: 78,
      wheelRadius: 22,
      suspensionLength: 28,
      suspensionStiffness: 95,
      suspensionDamping: 13.0,
      bodyColor: '#5d4037',
      accentColor: '#8d6e63',
      wheelColor: '#1a1a1a',
      rimColor: '#d7ccc8',
      rollCage: false
    },
    {
      id: 'baja_truck',
      name: 'Baja Trophy',
      desc: 'Long-travel suspension built for massive jumps and soft landings.',
      mass: 1.1,
      cogY: 8,
      wheelbase: 72,
      wheelRadius: 20,
      suspensionLength: 42,
      suspensionStiffness: 60,
      suspensionDamping: 8.0,
      bodyColor: '#1565c0',
      accentColor: '#64b5f6',
      wheelColor: '#263238',
      rimColor: '#90caf9',
      rollCage: true
    },
    {
      id: 'solar_speedster',
      name: 'Solar Speedster',
      desc: 'Aerodynamic carbon wedge. High top speed and swift air control.',
      mass: 0.85,
      cogY: 2,
      wheelbase: 64,
      wheelRadius: 17,
      suspensionLength: 30,
      suspensionStiffness: 70,
      suspensionDamping: 8.0,
      bodyColor: '#f57f17',
      accentColor: '#fff59d',
      wheelColor: '#212121',
      rimColor: '#ffee58',
      rollCage: false
    },
    {
      id: 'cyber_cruiser',
      name: 'Cyber Cruiser',
      desc: 'Low center of gravity with aggressive neon stabilizers.',
      mass: 1.25,
      cogY: 12,
      wheelbase: 76,
      wheelRadius: 19,
      suspensionLength: 34,
      suspensionStiffness: 85,
      suspensionDamping: 11.0,
      bodyColor: '#4a148c',
      accentColor: '#ea80fc',
      wheelColor: '#121212',
      rimColor: '#00e5ff',
      rollCage: true
    },
    {
      id: 'overland_4x4',
      name: 'Overland 4x4',
      desc: 'Expedition off-roader with roof rack, jerrycan, snorkel & rear spare.',
      mass: 1.2,
      cogY: 8,
      wheelbase: 76,
      wheelRadius: 21,
      suspensionLength: 36,
      suspensionStiffness: 75,
      suspensionDamping: 9.5,
      bodyColor: '#d32f2f',
      accentColor: '#b71c1c',
      wheelColor: '#1c1c1c',
      rimColor: '#424242',
      rollCage: false,
      imageSrc: 'assets/overland_suv.jpg'
    }
  ];

  class Rover {
    constructor(bodyConfig = ROVER_BODIES[0], upgrades = { engine: 1, tires: 1, suspension: 1, fuel: 1 }) {
      this.bodyConfig = bodyConfig;
      this.upgrades = upgrades;
      this.init();
    }

    init() {
      this.x = 200;
      this.y = 400;
      this.vx = 0;
      this.vy = 0;
      this.angle = 0;
      this.omega = 0;

      // Upgrades
      this.engineMultiplier = 1.0 + (this.upgrades.engine - 1) * 0.12;
      this.tireGripMultiplier = 1.0 + (this.upgrades.tires - 1) * 0.10;
      this.suspensionMultiplier = 1.0 + (this.upgrades.suspension - 1) * 0.12;
      this.maxFuel = 60 * (1.0 + (this.upgrades.fuel - 1) * 0.15);
      this.fuel = this.maxFuel;

      this.mass = this.bodyConfig.mass;
      // Rotational inertia in pixel coordinates (lively, realistic pitch and wheelie torque)
      this.inertia = this.mass * 2400;

      const halfW = this.bodyConfig.wheelbase * 0.5;
      this.rearMountLocal = { x: -halfW, y: this.bodyConfig.cogY };
      this.frontMountLocal = { x: halfW, y: this.bodyConfig.cogY };

      this.rearWheel = {
        x: this.x - halfW,
        y: this.y + this.bodyConfig.suspensionLength,
        vx: 0,
        vy: 0,
        radius: this.bodyConfig.wheelRadius,
        grounded: false,
        compression: 0,
        angularVelocity: 0
      };

      this.frontWheel = {
        x: this.x + halfW,
        y: this.y + this.bodyConfig.suspensionLength,
        vx: 0,
        vy: 0,
        radius: this.bodyConfig.wheelRadius,
        grounded: false,
        compression: 0,
        angularVelocity: 0
      };

      this.headLocal = { x: -6, y: -26 };
      this.headRadius = 13;
      this.headWorld = { x: this.x - 6, y: this.y - 26 };

      this.airborne = false;
      this.airTime = 0;
      this.cumulativeAirRotation = 0;
      this.lastAirAngle = 0;
      this.pendingFlips = 0;
      this.boostTimer = 0;

      this.isCrashed = false;
      this.isOutOfFuel = false;
      this.stoppedTime = 0;
      this.speed = 0;
      this.throttle = 0;
      this.airTilt = 0;
      this.lastFlipEvent = null;
    }

    setInputs(throttle, airTilt = 0) {
      this.throttle = throttle;
      this.airTilt = airTilt;
    }

    update(dt, terrain) {
      if (this.isCrashed) {
        // Crash dynamics: chassis tumbles and skids ALONG the terrain!
        this.vy += 980 * dt;
        this.x += this.vx * dt;
        this.y += this.vy * dt;
        this.angle += this.omega * dt;

        // Ground collision prevents chassis from sinking into the dirt
        const groundY = terrain.getHeightAt(this.x);
        const chassisRadius = 16;
        if (this.y + chassisRadius >= groundY) {
          this.y = groundY - chassisRadius;
          if (this.vy > 0) {
            this.vy = -this.vy * 0.3; // bounce
          }
          // Surface skidding friction
          this.vx *= 0.93;
          this.omega *= 0.86;
          // Ground tumble torque
          this.omega += (this.vx * 0.003);
        } else {
          this.vx *= 0.99;
          this.omega *= 0.99;
        }

        // Update detached flying debris (wheels, ejected driver, roof rack gear)
        if (this.crashDebris) {
          for (const p of this.crashDebris) {
            p.vy += 980 * dt;
            p.x += p.vx * dt;
            p.y += p.vy * dt;
            p.angle += p.omega * dt;

            const pGroundY = terrain.getHeightAt(p.x);
            const pRadius = p.radius || 14;
            if (p.y + pRadius >= pGroundY) {
              p.y = pGroundY - pRadius;
              if (p.vy > 0) p.vy = -p.vy * 0.45;
              p.vx *= 0.94;
              p.omega = p.vx / pRadius; // roll along slope
            }
          }
        }
        return;
      }

      const subSteps = 4;
      const subDt = dt / subSteps;
      for (let s = 0; s < subSteps; s++) {
        this.subStep(subDt, terrain);
      }

      if (this.fuel > 0) {
        const burnRate = 1.0 + Math.abs(this.throttle || 0) * 0.4;
        this.fuel = Math.max(0, this.fuel - burnRate * dt);
      }

      const speedMps = this.vx / PIXELS_PER_METER;
      this.speed = Math.abs(speedMps) * 3.6;

      if (this.boostTimer > 0) {
        this.boostTimer -= dt;
        this.vx += 350 * dt;
      }

      if (this.fuel <= 0) {
        if (Math.abs(this.vx) < 15 && Math.abs(this.vy) < 15 && (this.rearWheel.grounded || this.frontWheel.grounded)) {
          this.stoppedTime += dt;
          if (this.stoppedTime >= 1.2) {
            this.isOutOfFuel = true;
          }
        } else {
          this.stoppedTime = 0;
        }
      }

      this.updateFlipTracking(dt);
    }

    triggerCrashDebris() {
      this.crashDebris = [];
      const cosA = Math.cos(this.angle);
      const sinA = Math.sin(this.angle);

      // 1. Detached Rear Wheel
      this.crashDebris.push({
        type: 'wheel',
        x: this.rearWheel.x,
        y: this.rearWheel.y,
        vx: this.vx * 0.7 - 70 + (Math.random() - 0.5) * 80,
        vy: this.vy - 160 - Math.random() * 120,
        radius: this.rearWheel.radius,
        angle: 0,
        omega: (Math.random() - 0.5) * 16,
        color: this.bodyConfig.wheelColor,
        rimColor: this.bodyConfig.rimColor
      });

      // 2. Detached Front Wheel
      this.crashDebris.push({
        type: 'wheel',
        x: this.frontWheel.x,
        y: this.frontWheel.y,
        vx: this.vx * 1.1 + 90 + (Math.random() - 0.5) * 80,
        vy: this.vy - 210 - Math.random() * 140,
        radius: this.frontWheel.radius,
        angle: 0,
        omega: (Math.random() - 0.5) * 16,
        color: this.bodyConfig.wheelColor,
        rimColor: this.bodyConfig.rimColor
      });

      // 3. Ejected Ragdoll Driver
      this.crashDebris.push({
        type: 'driver',
        x: this.headWorld.x,
        y: this.headWorld.y,
        vx: this.vx * 0.9 + 50 + (Math.random() - 0.5) * 80,
        vy: this.vy - 240 - Math.random() * 100,
        radius: this.headRadius,
        angle: this.angle,
        omega: (Math.random() - 0.5) * 18
      });

      // 4. Overland 4x4 expedition gear (Jerrycan & Bedroll pop off roof rack!)
      if (this.bodyConfig.id === 'overland_4x4') {
        this.crashDebris.push({
          type: 'jerrycan',
          x: this.x + 2 * cosA - (-28) * sinA,
          y: this.y + 2 * sinA + (-28) * cosA,
          vx: this.vx * 0.9 - 50 + (Math.random() - 0.5) * 60,
          vy: this.vy - 200 - Math.random() * 80,
          radius: 8,
          angle: this.angle,
          omega: (Math.random() - 0.5) * 14
        });
        this.crashDebris.push({
          type: 'bedroll',
          x: this.x + 16 * cosA - (-27) * sinA,
          y: this.y + 16 * sinA + (-27) * cosA,
          vx: this.vx * 1.05 + 80 + (Math.random() - 0.5) * 60,
          vy: this.vy - 180 - Math.random() * 80,
          radius: 8,
          angle: this.angle,
          omega: (Math.random() - 0.5) * 12
        });
      }
    }

    subStep(dt, terrain) {
      const gravity = 980;
      const cosA = Math.cos(this.angle);
      const sinA = Math.sin(this.angle);

      const rearMount = {
        x: this.x + this.rearMountLocal.x * cosA - this.rearMountLocal.y * sinA,
        y: this.y + this.rearMountLocal.x * sinA + this.rearMountLocal.y * cosA
      };
      const frontMount = {
        x: this.x + this.frontMountLocal.x * cosA - this.frontMountLocal.y * sinA,
        y: this.y + this.frontMountLocal.x * sinA + this.frontMountLocal.y * cosA
      };

      this.headWorld = {
        x: this.x + this.headLocal.x * cosA - this.headLocal.y * sinA,
        y: this.y + this.headLocal.x * sinA + this.headLocal.y * cosA
      };

      // Check driver head collision (crash when rover rolls over or flips upside down)
      const terrainHeightAtHead = terrain.getHeightAt(this.headWorld.x);
      const isPastRollLimit = Math.abs(Math.atan2(Math.sin(this.angle), Math.cos(this.angle))) > (75 * Math.PI / 180);
      if ((this.headWorld.y + this.headRadius >= terrainHeightAtHead) && (isPastRollLimit || this.headWorld.y >= terrainHeightAtHead)) {
        this.isCrashed = true;
        this.triggerCrashDebris();
        this.omega = (Math.random() - 0.5) * 14;
        this.vy = -180;
        return;
      }

      const restLen = this.bodyConfig.suspensionLength;
      const kSusp = this.bodyConfig.suspensionStiffness * this.suspensionMultiplier;
      const cSusp = this.bodyConfig.suspensionDamping * this.suspensionMultiplier;

      let totalForceX = 0;
      let totalForceY = this.mass * gravity;
      let totalTorque = 0;

      const wheels = [
        { wheel: this.rearWheel, mount: rearMount, torqueShare: 0.65 },
        { wheel: this.frontWheel, mount: frontMount, torqueShare: 0.35 }
      ];

      for (const { wheel, mount, torqueShare } of wheels) {
        // Suspension extends downwards relative to chassis
        const suspDirX = -sinA;
        const suspDirY = cosA;

        // Unconstrained wheel position at rest length
        const restWheelX = mount.x + suspDirX * restLen;
        const restWheelY = mount.y + suspDirY * restLen;

        // Ground height at this X
        const groundY = terrain.getHeightAt(restWheelX);
        const groundInfo = terrain.getSlopeAndNormal(restWheelX);
        const biome = terrain.getBiomeAtPixel(restWheelX);
        const effectiveFriction = biome.friction * this.tireGripMultiplier;

        // Contact check: bottom of fully extended wheel touching ground
        const wheelBottomY = restWheelY + wheel.radius;
        const penetration = wheelBottomY - groundY;

        if (penetration > 0) {
          wheel.grounded = true;
          // Compression along strut
          const compression = Math.min(restLen, penetration);
          wheel.compression = compression;

          // Position wheel on ground surface
          wheel.x = restWheelX;
          wheel.y = groundY - wheel.radius;

          // Mount velocity
          const mountVx = this.vx - this.omega * (mount.y - this.y);
          const mountVy = this.vy + this.omega * (mount.x - this.x);

          // Compression rate along suspension strut
          const strutVel = mountVx * suspDirX + mountVy * suspDirY;

          // Progressive spring rate: plush on small bumps, firm on hard landings
          let springForce = compression * kSusp + strutVel * cSusp;
          if (compression > restLen * 0.6) {
            const extra = compression - restLen * 0.6;
            springForce += extra * extra * 12; // Progressive bump stop
          }
          springForce = Math.max(0, springForce);

          // Apply normal force to chassis along terrain normal
          const fnX = groundInfo.normal.x * springForce;
          const fnY = groundInfo.normal.y * springForce;

          totalForceX += fnX;
          totalForceY += fnY;

          // Torque on chassis
          const rx = mount.x - this.x;
          const ry = mount.y - this.y;
          totalTorque += (rx * fnY - ry * fnX);

          // Traction & Motor Drive
          const tangentX = -groundInfo.normal.y;
          const tangentY = groundInfo.normal.x;

          // Velocity along surface tangent
          const vt = mountVx * tangentX + mountVy * tangentY;

          let driveForce = 0;
          if (this.fuel > 0) {
            const maxSpeed = 750 + (this.upgrades.engine - 1) * 80;
            const baseTorque = 1800 * this.engineMultiplier * torqueShare;

            if (this.throttle > 0) {
              const speedFactor = Math.max(0, 1 - (vt / maxSpeed));
              driveForce = this.throttle * baseTorque * speedFactor;
            } else if (this.throttle < 0) {
              // Player actively pressing Brake / Reverse
              if (vt > 15) {
                // Moving forward: firm braking against forward momentum
                driveForce = -baseTorque * 1.5;
              } else {
                // Stopped or rolling backwards: REVERSE DRIVE with authority!
                const maxRevSpeed = maxSpeed * 0.5;
                const revFactor = Math.max(0, 1 - (-vt / maxRevSpeed));
                driveForce = this.throttle * baseTorque * 0.75 * revFactor;
              }
            } else {
              // Idle (no throttle, no brake):
              // Natural free-rolling with gentle tire drag: gravity pulls rover down hills!
              const rollingDrag = Math.min(Math.abs(vt) * 0.4, 25) * Math.sign(vt);
              driveForce = -rollingDrag;
            }
          } else {
            // Out of fuel: rolls down hills under gravity with light rolling drag
            driveForce = -Math.sign(vt) * Math.min(Math.abs(vt) * 0.8, 40);
          }

          // Traction force clamped by surface friction
          const maxTraction = Math.max(30, springForce * effectiveFriction * 1.5);
          const appliedTraction = Math.max(-maxTraction, Math.min(maxTraction, driveForce));

          totalForceX += tangentX * appliedTraction;
          totalForceY += tangentY * appliedTraction;
          totalTorque += (rx * (tangentY * appliedTraction) - ry * (tangentX * appliedTraction));

          // Wheel visual spin
          wheel.angularVelocity = vt / wheel.radius;
        } else {
          // Airborne: wheel hangs naturally at rest length
          wheel.grounded = false;
          wheel.compression = 0;
          wheel.x = restWheelX;
          wheel.y = restWheelY;
          wheel.angularVelocity *= 0.99;
        }
      }

      // In-air aerodynamic stabilization and flips
      const rearOff = !this.rearWheel.grounded;
      const frontOff = !this.frontWheel.grounded;
      if (rearOff && frontOff) {
        let airTorqueVal = 0;
        if (this.airTilt !== 0) {
          airTorqueVal = this.airTilt * 48000;
        } else if (this.throttle !== 0) {
          // throttle > 0 (Right/Gas): pitch down/forward (+torque, front down)
          // throttle < 0 (Left/Brake): pitch up/backflip (-torque, front up)
          airTorqueVal = this.throttle * 38000;
        }
        totalTorque += airTorqueVal;
        totalTorque -= this.omega * 800;
      } else if (frontOff && this.throttle > 0) {
        // Pop wheelie when accelerating hard
        totalTorque -= 3500;
      }

      // Chassis integration
      const ax = totalForceX / this.mass;
      const ay = totalForceY / this.mass;
      const alpha = totalTorque / this.inertia;

      this.vx += ax * dt;
      this.vy += ay * dt;
      this.omega += alpha * dt;

      // Aerodynamic and rolling drag
      const airDrag = 0.0006 * this.vx * Math.abs(this.vx);
      this.vx -= airDrag * dt;
      this.vx *= 0.9996;
      this.vy *= 0.9996;
      this.omega *= 0.994;

      this.x += this.vx * dt;
      this.y += this.vy * dt;
      this.angle += this.omega * dt;

      // Prevent reversing past the start-line barrier
      if (this.x < 45) {
        this.x = 45;
        if (this.vx < 0) this.vx = 0;
      }
    }

    updateFlipTracking(dt) {
      const isAirborneNow = !this.rearWheel.grounded && !this.frontWheel.grounded;

      if (isAirborneNow) {
        if (!this.airborne) {
          this.airborne = true;
          this.airTime = 0;
          this.cumulativeAirRotation = 0;
          this.lastAirAngle = this.angle;
        }
        this.airTime += dt;

        let angleDelta = this.angle - this.lastAirAngle;
        while (angleDelta > Math.PI) angleDelta -= Math.PI * 2;
        while (angleDelta < -Math.PI) angleDelta += Math.PI * 2;
        this.cumulativeAirRotation += angleDelta;
        this.lastAirAngle = this.angle;
      } else {
        if (this.airborne) {
          // Wrap to [-PI, PI]: '%' keeps the sign, so -355deg read as 355deg tilted
          const isUpright = Math.abs(Math.atan2(Math.sin(this.angle), Math.cos(this.angle))) < (70 * Math.PI / 180);
          if (!this.isCrashed && isUpright) {
            const flips = Math.floor(Math.abs(this.cumulativeAirRotation) / (Math.PI * 2 - 0.2));
            if (flips >= 1) {
              const flipType = this.cumulativeAirRotation < 0 ? 'BACKFLIP' : 'FRONTFLIP';
              this.pendingFlips += flips;
              this.boostTimer = 0.8;
              this.lastFlipEvent = {
                type: flipType,
                count: flips,
                coins: flips * 100,
                time: Date.now()
              };
            }
          }
          this.airborne = false;
          this.cumulativeAirRotation = 0;
        }
      }
    }

    consumeFlipEvents() {
      if (this.lastFlipEvent) {
        const evt = this.lastFlipEvent;
        this.lastFlipEvent = null;
        return evt;
      }
      return null;
    }

    addFuel(amount = 15) {
      this.fuel = Math.min(this.maxFuel, this.fuel + amount);
    }

    reviveAt(checkpointX, checkpointY) {
      // Full reset, so air-flip progress from before the crash is not paid on landing
      this.init();
      this.crashDebris = null;
      this.x = checkpointX;
      this.y = checkpointY - 50;
      this.vx = 80;
      this.fuel = Math.max(30, this.maxFuel * 0.5);
    }
  }


  // ================= AUDIO.JS =================
  /**
   * Dune Rover - Web Audio Procedural Sound & Music Engine
   * 
   * 95 BPM laid-back desert groove with dynamic drum layer on high speed.
   * Synthesized engine loop with pitch modulation, landing crunch,
   * flip whoosh, coin chime, fuel refill, and crash sound.
   */
  class SoundEngine {
    constructor() {
      this.ctx = null;
      this.muted = false;
      this.initialized = false;

      // Volume nodes
      this.masterGain = null;
      this.musicGain = null;
      this.sfxGain = null;

      // Engine sound synth nodes
      this.engineOsc = null;
      this.engineSubOsc = null;
      this.engineFilter = null;
      this.engineGain = null;
      this.engineRunning = false;

      // Music sequencer state
      this.bpm = 95;
      this.beatInterval = 60 / this.bpm; // ~0.6315s per beat
      this.stepInterval = this.beatInterval / 4; // 16th note ~0.158s
      this.isPlayingMusic = false;
      this.musicTimer = null;
      this.currentStep = 0;
      this.drumIntensity = 0.0; // crossfades in when rover goes fast

      // Chords: Em9, Gmaj7, Cmaj7, Dadd9
      this.chordProgression = [
        [164.81, 196.00, 246.94, 293.66, 329.63], // E3, G3, B3, D4, E4
        [196.00, 246.94, 293.66, 369.99, 392.00], // G3, B3, D4, F#4, G4
        [130.81, 164.81, 196.00, 246.94, 261.63], // C3, E3, G3, B3, C4
        [146.83, 220.00, 293.66, 329.63, 440.00]  // D3, A3, D4, E4, A4
      ];
    }

    init() {
      if (this.initialized) return;
      const AudioContextClass = window.AudioContext || window.webkitAudioContext;
      if (!AudioContextClass) return;

      this.ctx = new AudioContextClass();

      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.setValueAtTime(0.85, this.ctx.currentTime);
      this.masterGain.connect(this.ctx.destination);

      this.musicGain = this.ctx.createGain();
      this.musicGain.gain.setValueAtTime(0.45, this.ctx.currentTime);
      this.musicGain.connect(this.masterGain);

      this.sfxGain = this.ctx.createGain();
      this.sfxGain.gain.setValueAtTime(0.7, this.ctx.currentTime);
      this.sfxGain.connect(this.masterGain);

      this.initialized = true;
      this.setupEngineSynth();
    }

    ensureContext() {
      if (!this.initialized) this.init();
      if (this.ctx && this.ctx.state === 'suspended') {
        this.ctx.resume();
      }
    }

    toggleMute() {
      this.muted = !this.muted;
      if (this.masterGain && this.ctx) {
        this.masterGain.gain.setValueAtTime(this.muted ? 0 : 0.85, this.ctx.currentTime);
      }
      return this.muted;
    }

    // --- Dynamic Engine Sound ---
    setupEngineSynth() {
      if (!this.ctx) return;

      // Sawtooth oscillator for combustion buzz
      this.engineOsc = this.ctx.createOscillator();
      this.engineOsc.type = 'sawtooth';
      this.engineOsc.frequency.setValueAtTime(45, this.ctx.currentTime);

      // Triangle sub-oscillator for deep engine rumble
      this.engineSubOsc = this.ctx.createOscillator();
      this.engineSubOsc.type = 'triangle';
      this.engineSubOsc.frequency.setValueAtTime(22.5, this.ctx.currentTime);

      // Filter to shape raw buzzing into rumbling motor
      this.engineFilter = this.ctx.createBiquadFilter();
      this.engineFilter.type = 'lowpass';
      this.engineFilter.frequency.setValueAtTime(140, this.ctx.currentTime);
      this.engineFilter.Q.setValueAtTime(4.0, this.ctx.currentTime);

      // Engine volume
      this.engineGain = this.ctx.createGain();
      this.engineGain.gain.setValueAtTime(0, this.ctx.currentTime);

      this.engineOsc.connect(this.engineFilter);
      this.engineSubOsc.connect(this.engineFilter);
      this.engineFilter.connect(this.engineGain);
      this.engineGain.connect(this.sfxGain);

      this.engineOsc.start();
      this.engineSubOsc.start();
    }

    updateEngine(speedKmh, throttle, fuelRemaining) {
      if (!this.ctx || !this.engineGain) return;
      if (this.muted || fuelRemaining <= 0) {
        this.engineGain.gain.setTargetAtTime(0.001, this.ctx.currentTime, 0.05);
        return;
      }

      const t = this.ctx.currentTime;
      const absSpeed = Math.abs(speedKmh);
      const isAccelerating = Math.abs(throttle) > 0.1;

      // Pitch rises with speed and throttle load
      const baseFreq = 40;
      const targetFreq = baseFreq + Math.min(180, absSpeed * 2.2) + (isAccelerating ? 25 : 0);
      const filterFreq = 120 + Math.min(800, absSpeed * 10) + (isAccelerating ? 150 : 0);
      const targetVol = 0.08 + Math.min(0.18, absSpeed * 0.003) + (isAccelerating ? 0.06 : 0);

      this.engineOsc.frequency.setTargetAtTime(targetFreq, t, 0.08);
      this.engineSubOsc.frequency.setTargetAtTime(targetFreq * 0.5, t, 0.08);
      this.engineFilter.frequency.setTargetAtTime(filterFreq, t, 0.08);
      this.engineGain.gain.setTargetAtTime(targetVol, t, 0.05);

      // Update drum intensity in music based on speed
      this.drumIntensity = Math.min(1.0, Math.max(0, (absSpeed - 18) / 35));
    }

    stopEngine() {
      if (this.engineGain && this.ctx) {
        this.engineGain.gain.setTargetAtTime(0.001, this.ctx.currentTime, 0.05);
      }
    }

    // --- Music Sequencer (95 BPM Desert Groove) ---
    startMusic() {
      this.ensureContext();
      if (this.isPlayingMusic || !this.ctx) return;
      this.isPlayingMusic = true;
      this.currentStep = 0;
      this.scheduleNextStep();
    }

    stopMusic() {
      this.isPlayingMusic = false;
      if (this.musicTimer) {
        clearTimeout(this.musicTimer);
        this.musicTimer = null;
      }
    }

    scheduleNextStep() {
      if (!this.isPlayingMusic || !this.ctx) return;

      this.playStep(this.currentStep);
      this.currentStep = (this.currentStep + 1) % 64; // 4 measures of 16 steps

      const delay = this.stepInterval * 1000;
      this.musicTimer = setTimeout(() => this.scheduleNextStep(), delay);
    }

    playStep(step) {
      if (this.muted) return;
      const now = this.ctx.currentTime;

      const measure = Math.floor(step / 16);
      const beatInMeasure = Math.floor((step % 16) / 4);
      const subStep = step % 4; // 16th note

      const chord = this.chordProgression[measure % 4];

      // Bassline on beats 0, 2, 3.5
      if (subStep === 0 && (beatInMeasure === 0 || beatInMeasure === 2)) {
        this.playBassNote(chord[0] * 0.5, now, 0.35);
      } else if (beatInMeasure === 3 && subStep === 2) {
        this.playBassNote(chord[1] * 0.5, now, 0.2);
      }

      // Desert Guitar / Pluck arpeggios
      const arpeggioPattern = [0, 2, 1, 3, 2, 4, 3, 1];
      const noteIdx = arpeggioPattern[(step % 8)];
      const freq = chord[noteIdx % chord.length];

      if (subStep === 0 || subStep === 2) {
        this.playPluckNote(freq, now, 0.22, 0.12);
      }

      // Drum Layer (Kick, Snare, Hi-hat) - dynamically scales with speed!
      if (this.drumIntensity > 0.05) {
        const vol = this.drumIntensity * 0.6;

        // Kick on beats 0 and 2
        if (subStep === 0 && (beatInMeasure === 0 || beatInMeasure === 2)) {
          this.playKick(now, vol);
        }

        // Snare on beats 1 and 3
        if (subStep === 0 && (beatInMeasure === 1 || beatInMeasure === 3)) {
          this.playSnare(now, vol * 0.8);
        }

        // Hi-hat on every 8th note
        if (subStep === 0 || subStep === 2) {
          this.playHiHat(now, vol * 0.45);
        }
      }
    }

    playPluckNote(freq, time, duration = 0.3, volume = 0.15) {
      const osc = this.ctx.createOscillator();
      const filter = this.ctx.createBiquadFilter();
      const gain = this.ctx.createGain();

      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, time);

      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(freq * 3.5, time);
      filter.frequency.exponentialRampToValueAtTime(180, time + duration);

      gain.gain.setValueAtTime(volume, time);
      gain.gain.exponentialRampToValueAtTime(0.001, time + duration);

      osc.connect(filter);
      filter.connect(gain);
      gain.connect(this.musicGain);

      osc.start(time);
      osc.stop(time + duration);
    }

    playBassNote(freq, time, duration = 0.4) {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();

      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, time);

      gain.gain.setValueAtTime(0.24, time);
      gain.gain.exponentialRampToValueAtTime(0.001, time + duration);

      osc.connect(gain);
      gain.connect(this.musicGain);

      osc.start(time);
      osc.stop(time + duration);
    }

    playKick(time, volume = 0.5) {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();

      osc.frequency.setValueAtTime(130, time);
      osc.frequency.exponentialRampToValueAtTime(35, time + 0.12);

      gain.gain.setValueAtTime(volume, time);
      gain.gain.exponentialRampToValueAtTime(0.001, time + 0.15);

      osc.connect(gain);
      gain.connect(this.musicGain);

      osc.start(time);
      osc.stop(time + 0.15);
    }

    playSnare(time, volume = 0.4) {
      // Noise buffer
      const bufferSize = this.ctx.sampleRate * 0.12;
      const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < bufferSize; i++) {
        data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (bufferSize * 0.3));
      }

      const noise = this.ctx.createBufferSource();
      noise.buffer = buffer;

      const filter = this.ctx.createBiquadFilter();
      filter.type = 'highpass';
      filter.frequency.setValueAtTime(900, time);

      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(volume * 0.4, time);
      gain.gain.exponentialRampToValueAtTime(0.001, time + 0.12);

      noise.connect(filter);
      filter.connect(gain);
      gain.connect(this.musicGain);

      noise.start(time);
    }

    playHiHat(time, volume = 0.2) {
      const bufferSize = this.ctx.sampleRate * 0.04;
      const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < bufferSize; i++) {
        data[i] = Math.random() * 2 - 1;
      }

      const noise = this.ctx.createBufferSource();
      noise.buffer = buffer;

      const filter = this.ctx.createBiquadFilter();
      filter.type = 'highpass';
      filter.frequency.setValueAtTime(7000, time);

      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(volume * 0.25, time);
      gain.gain.exponentialRampToValueAtTime(0.001, time + 0.04);

      noise.connect(filter);
      filter.connect(gain);
      gain.connect(this.musicGain);

      noise.start(time);
    }

    // --- Sound Effects ---

    // Coin pickup chime
    playCoin() {
      this.ensureContext();
      if (this.muted || !this.ctx) return;
      const t = this.ctx.currentTime;

      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();

      osc.type = 'sine';
      osc.frequency.setValueAtTime(987.77, t); // B5
      osc.frequency.setValueAtTime(1318.51, t + 0.06); // E6

      gain.gain.setValueAtTime(0.25, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.25);

      osc.connect(gain);
      gain.connect(this.sfxGain);

      osc.start(t);
      osc.stop(t + 0.25);
    }

    // Fuel canister collected
    playFuel() {
      this.ensureContext();
      if (this.muted || !this.ctx) return;
      const t = this.ctx.currentTime;

      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();

      osc.type = 'sine';
      osc.frequency.setValueAtTime(320, t);
      osc.frequency.exponentialRampToValueAtTime(640, t + 0.2);

      gain.gain.setValueAtTime(0.3, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.25);

      osc.connect(gain);
      gain.connect(this.sfxGain);

      osc.start(t);
      osc.stop(t + 0.25);
    }

    // Stunt whoosh in air
    playWhoosh() {
      this.ensureContext();
      if (this.muted || !this.ctx) return;
      const t = this.ctx.currentTime;

      const bufferSize = this.ctx.sampleRate * 0.35;
      const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < bufferSize; i++) {
        data[i] = Math.random() * 2 - 1;
      }

      const noise = this.ctx.createBufferSource();
      noise.buffer = buffer;

      const filter = this.ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(350, t);
      filter.frequency.exponentialRampToValueAtTime(1400, t + 0.18);
      filter.frequency.exponentialRampToValueAtTime(400, t + 0.35);
      filter.Q.setValueAtTime(3.0, t);

      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(0.2, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.35);

      noise.connect(filter);
      filter.connect(gain);
      gain.connect(this.sfxGain);

      noise.start(t);
    }

    // Flip fanfare / cash-in sound
    playFlipSuccess() {
      this.ensureContext();
      if (this.muted || !this.ctx) return;
      const t = this.ctx.currentTime;

      const notes = [523.25, 659.25, 783.99, 1046.50]; // C5, E5, G5, C6
      notes.forEach((freq, i) => {
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();

        osc.type = 'triangle';
        osc.frequency.setValueAtTime(freq, t + i * 0.05);

        gain.gain.setValueAtTime(0.28, t + i * 0.05);
        gain.gain.exponentialRampToValueAtTime(0.001, t + i * 0.05 + 0.22);

        osc.connect(gain);
        gain.connect(this.sfxGain);

        osc.start(t + i * 0.05);
        osc.stop(t + i * 0.05 + 0.22);
      });
    }

    // Suspension crunch on hard landing
    playLanding(impactVelocity) {
      this.ensureContext();
      if (this.muted || !this.ctx) return;
      const t = this.ctx.currentTime;
      const intensity = Math.min(1.0, Math.max(0.1, Math.abs(impactVelocity) / 300));

      // Low punch
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();

      osc.type = 'sine';
      osc.frequency.setValueAtTime(90, t);
      osc.frequency.exponentialRampToValueAtTime(30, t + 0.15);

      gain.gain.setValueAtTime(intensity * 0.4, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.15);

      osc.connect(gain);
      gain.connect(this.sfxGain);

      osc.start(t);
      osc.stop(t + 0.15);
    }

    // Crash sound
    playCrash() {
      this.ensureContext();
      if (this.muted || !this.ctx) return;
      const t = this.ctx.currentTime;

      // Metal dissonance + impact noise
      const bufferSize = this.ctx.sampleRate * 0.6;
      const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < bufferSize; i++) {
        data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (bufferSize * 0.35));
      }

      const noise = this.ctx.createBufferSource();
      noise.buffer = buffer;

      const filter = this.ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(1200, t);
      filter.frequency.exponentialRampToValueAtTime(200, t + 0.5);

      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(0.65, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.6);

      noise.connect(filter);
      filter.connect(gain);
      gain.connect(this.sfxGain);

      noise.start(t);
    }

    // Button click
    playClick() {
      this.ensureContext();
      if (this.muted || !this.ctx) return;
      const t = this.ctx.currentTime;

      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();

      osc.type = 'sine';
      osc.frequency.setValueAtTime(600, t);
      osc.frequency.exponentialRampToValueAtTime(300, t + 0.05);

      gain.gain.setValueAtTime(0.15, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.05);

      osc.connect(gain);
      gain.connect(this.sfxGain);

      osc.start(t);
      osc.stop(t + 0.05);
    }
  }


  // ================= PARTICLES.JS =================
  /**
   * Dune Rover - Particle Effects System
   * 
   * Sand spray, exhaust smoke, landing dust, coin sparkles,
   * flip celebration confetti, and crash debris.
   */
  class ParticleSystem {
    constructor() {
      this.particles = [];
    }

    reset() {
      this.particles = [];
    }

    // Sand spray from tires
    emitTireSpray(x, y, vx, vy, color = '#e6933c', count = 2) {
      for (let i = 0; i < count; i++) {
        this.particles.push({
          x: x + (Math.random() - 0.5) * 6,
          y: y + (Math.random() - 0.5) * 4,
          vx: vx * 0.4 - Math.random() * 80 - 20,
          vy: vy * 0.2 - Math.random() * 60 - 20,
          radius: 2 + Math.random() * 3,
          color,
          alpha: 0.85,
          decay: 1.8 + Math.random() * 1.5,
          gravity: 300
        });
      }
    }

    // Exhaust puff
    emitExhaust(x, y, isBoosting = false) {
      this.particles.push({
        x,
        y,
        vx: -40 - Math.random() * 40,
        vy: -15 + (Math.random() - 0.5) * 20,
        radius: isBoosting ? 6 : 3,
        color: isBoosting ? '#00e5ff' : '#aaaaaa',
        alpha: 0.7,
        decay: isBoosting ? 2.5 : 1.2,
        gravity: -20 // rises
      });
    }

    // Landing dust cloud
    emitLandingDust(x, y, intensity = 1.0, color = '#d4883b') {
      const count = Math.floor(10 * intensity);
      for (let i = 0; i < count; i++) {
        const angle = Math.PI + (Math.random() - 0.5) * Math.PI;
        const speed = 40 + Math.random() * 100 * intensity;
        this.particles.push({
          x: x + (Math.random() - 0.5) * 16,
          y: y - 2,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed * 0.5 - 20,
          radius: 3 + Math.random() * 5 * intensity,
          color,
          alpha: 0.6,
          decay: 1.5,
          gravity: 40
        });
      }
    }

    // Sparkles on coin pickup
    emitCoinSparkles(x, y) {
      const colors = ['#ffd700', '#fff176', '#ffb300', '#ffffff'];
      for (let i = 0; i < 16; i++) {
        const angle = (Math.PI * 2 * i) / 16 + (Math.random() - 0.5) * 0.2;
        const speed = 60 + Math.random() * 100;
        this.particles.push({
          x,
          y,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed,
          radius: 2.5 + Math.random() * 2.5,
          color: colors[i % colors.length],
          alpha: 1.0,
          decay: 2.0,
          gravity: 80
        });
      }
    }

    // Fuel collection droplets
    emitFuelSplash(x, y) {
      const colors = ['#e53935', '#ff5252', '#ff8a80', '#ffffff'];
      for (let i = 0; i < 14; i++) {
        const angle = Math.random() * Math.PI * 2;
        const speed = 50 + Math.random() * 80;
        this.particles.push({
          x,
          y,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed,
          radius: 3 + Math.random() * 3,
          color: colors[i % colors.length],
          alpha: 0.9,
          decay: 1.8,
          gravity: 120
        });
      }
    }

    // Confetti / stars on flip stunt
    emitFlipCelebration(x, y) {
      const colors = ['#ffeb3b', '#ff4081', '#00e5ff', '#76ff03', '#ffffff'];
      for (let i = 0; i < 28; i++) {
        const angle = Math.random() * Math.PI * 2;
        const speed = 80 + Math.random() * 160;
        this.particles.push({
          x,
          y,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed - 40,
          radius: 3 + Math.random() * 3.5,
          color: colors[Math.floor(Math.random() * colors.length)],
          alpha: 1.0,
          decay: 1.2,
          gravity: 100
        });
      }
    }

    // High-impact dramatic crash explosion
    emitCrash(x, y) {
      this.emitCrashExplosion(x, y);
    }

    emitCrashExplosion(x, y) {
      // 1. Fiery explosion sparks & fireballs
      for (let i = 0; i < 45; i++) {
        const angle = Math.random() * Math.PI * 2;
        const speed = 120 + Math.random() * 320;
        const colors = ['#ff1744', '#ff5722', '#ffab00', '#ffd600', '#ffffff'];
        this.particles.push({
          x,
          y,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed - 100,
          radius: 3 + Math.random() * 6,
          color: colors[Math.floor(Math.random() * colors.length)],
          alpha: 1.0,
          decay: 1.2 + Math.random() * 0.8,
          gravity: 340
        });
      }

      // 2. Billowing dark smoke clouds
      for (let i = 0; i < 25; i++) {
        const angle = Math.random() * Math.PI * 2;
        const speed = 30 + Math.random() * 110;
        this.particles.push({
          x: x + (Math.random() - 0.5) * 20,
          y: y + (Math.random() - 0.5) * 20,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed - 60,
          radius: 8 + Math.random() * 14,
          color: i % 2 === 0 ? '#263238' : '#37474f',
          alpha: 0.85,
          decay: 0.7,
          gravity: -50 // rises upward into sky
        });
      }

      // 3. Sharp metal shrapnel
      for (let i = 0; i < 20; i++) {
        const angle = Math.random() * Math.PI * 2;
        const speed = 150 + Math.random() * 260;
        this.particles.push({
          x,
          y,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed - 120,
          radius: 2 + Math.random() * 3,
          color: '#b0bec5',
          alpha: 1.0,
          decay: 0.9,
          gravity: 500
        });
      }
    }

    // Continuous billowing smoke and sparks from tumbling wreckage
    emitWreckageSmoke(x, y) {
      if (Math.random() < 0.75) {
        this.particles.push({
          x: x + (Math.random() - 0.5) * 16,
          y: y + (Math.random() - 0.5) * 12,
          vx: (Math.random() - 0.5) * 40,
          vy: -40 - Math.random() * 60,
          radius: 6 + Math.random() * 10,
          color: Math.random() < 0.3 ? '#ff5722' : '#212121',
          alpha: 0.8,
          decay: 1.1,
          gravity: -30
        });
      }
    }

    update(dt) {
      for (let i = this.particles.length - 1; i >= 0; i--) {
        const p = this.particles[i];
        p.vy += p.gravity * dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.alpha -= p.decay * dt;

        if (p.alpha <= 0) {
          this.particles.splice(i, 1);
        }
      }
    }

    render(ctx) {
      for (const p of this.particles) {
        ctx.save();
        ctx.globalAlpha = Math.max(0, p.alpha);
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    }
  }


  // ================= RENDERER.JS =================
  /**
   * Dune Rover - Canvas 2D World & Rover Renderer
   * 
   * Parallax sunset desert backgrounds, layered terrain strata,
   * animated driver with helmet & scarf, custom rover body styling,
   * Overland 4x4 expedition SUV, suspension struts, rotating wheels, props & collectibles.
   */

  class WorldRenderer {
    constructor(canvas) {
      this.canvas = canvas;
      this.ctx = canvas.getContext('2d');

      // Camera state
      this.cameraX = 0;
      this.cameraY = 0;
      this.targetCameraX = 0;
      this.targetCameraY = 0;
      this.zoom = 1.0;
      this.targetZoom = 1.0;

      // Time tracking for animations (scarf, coins, flags)
      this.time = 0;

      // Dynamic screen shake and impact effects
      this.screenShake = 0;
      this.crashFlash = 0;
      this.shakeOffsetX = 0;
      this.shakeOffsetY = 0;
    }

    resize(width, height) {
      this.canvas.width = width;
      this.canvas.height = height;
    }

    triggerScreenShake(intensity = 24) {
      this.screenShake = intensity;
    }

    triggerCrashFlash() {
      this.crashFlash = 1.0;
    }

    updateCamera(rover, dt) {
      this.time += dt;

      const lookAheadPx = rover.vx * 0.25;
      this.targetCameraX = rover.x + Math.max(80, lookAheadPx);
      this.targetCameraY = rover.y - 40;

      const smoothFactor = Math.min(1.0, dt * 6.0);
      this.cameraX += (this.targetCameraX - this.cameraX) * smoothFactor;
      this.cameraY += (this.targetCameraY - this.cameraY) * smoothFactor;

      const speedRatio = Math.min(1.0, rover.speed / 100);
      this.targetZoom = 1.0 - speedRatio * 0.18;
      this.zoom += (this.targetZoom - this.zoom) * (dt * 3.0);

      // Decay screen shake
      if (this.screenShake > 0) {
        this.screenShake = Math.max(0, this.screenShake - dt * 45);
        this.shakeOffsetX = (Math.random() - 0.5) * this.screenShake;
        this.shakeOffsetY = (Math.random() - 0.5) * this.screenShake;
      } else {
        this.shakeOffsetX = 0;
        this.shakeOffsetY = 0;
      }
    }

    render(rover, terrain, particles, slowMoFactor = 1.0) {
      const ctx = this.ctx;
      const w = this.canvas.width;
      const h = this.canvas.height;
      const biome = terrain.getBiomeAtPixel(rover.x);

      ctx.clearRect(0, 0, w, h);

      // 1. Draw Background Sky & Parallax
      this.drawSkyAndParallax(ctx, w, h, biome);

      // 2. World transformation with camera shake
      ctx.save();
      ctx.translate(w * 0.35 + (this.shakeOffsetX || 0), h * 0.55 + (this.shakeOffsetY || 0));
      ctx.scale(this.zoom, this.zoom);
      ctx.translate(-this.cameraX, -this.cameraY);

      // 3. Draw Terrain (Bridges, Ground Strata, Surface)
      this.drawTerrain(ctx, terrain, biome);

      // 4. Draw Props (Cacti, signs, checkpoints)
      this.drawProps(ctx, terrain);

      // 4b. Draw Level Finish Arch (if in 50-Level Mode)
      this.drawFinishLine(ctx, terrain);

      // 5. Draw Collectibles (Coins, Fuel Cans)
      this.drawCollectibles(ctx, terrain);

      // 6. Draw Rover (Suspension, Wheels, Chassis, Driver)
      this.drawRover(ctx, rover);

      // 7. Draw Particles
      particles.render(ctx);

      ctx.restore();

      // 8. Vignette & Sunset atmosphere overlay
      this.drawVignette(ctx, w, h, biome);
    }

    drawSkyAndParallax(ctx, w, h, biome) {
      const skyGrad = ctx.createLinearGradient(0, 0, 0, h);
      skyGrad.addColorStop(0, biome.skyTop);
      skyGrad.addColorStop(0.55, biome.skyMid);
      skyGrad.addColorStop(1, biome.skyBottom);
      ctx.fillStyle = skyGrad;
      ctx.fillRect(0, 0, w, h);

      const sunScreenX = w * 0.75 - (this.cameraX * 0.02) % (w * 1.5);
      const sunScreenY = h * 0.35;
      const sunGrad = ctx.createRadialGradient(sunScreenX, sunScreenY, 10, sunScreenX, sunScreenY, 180);
      sunGrad.addColorStop(0, biome.sunColor);
      sunGrad.addColorStop(0.3, 'rgba(255, 200, 120, 0.4)');
      sunGrad.addColorStop(1, 'rgba(255, 160, 80, 0)');
      ctx.fillStyle = sunGrad;
      ctx.beginPath();
      ctx.arc(sunScreenX, sunScreenY, 180, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = biome.bgDuneFar;
      this.drawParallaxHills(ctx, w, h, this.cameraX * 0.05, h * 0.48, 110, 500, 0.6);

      ctx.fillStyle = biome.bgDuneNear;
      this.drawParallaxHills(ctx, w, h, this.cameraX * 0.15, h * 0.58, 80, 320, 0.75);
    }

    drawParallaxHills(ctx, w, h, scrollX, baseHeight, amplitude, period, opacity = 1.0) {
      ctx.save();
      ctx.globalAlpha = opacity;
      ctx.beginPath();
      ctx.moveTo(0, h);
      for (let x = 0; x <= w + 40; x += 30) {
        const worldX = x + scrollX;
        const y = baseHeight + Math.sin(worldX / period) * amplitude + Math.cos(worldX / (period * 0.45)) * (amplitude * 0.35);
        ctx.lineTo(x, y);
      }
      ctx.lineTo(w, h);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    drawTerrain(ctx, terrain, biome) {
      const viewLeft = this.cameraX - (this.canvas.width / this.zoom);
      const viewRight = this.cameraX + (this.canvas.width / this.zoom);

      const chunksToDraw = [];
      for (const idx of terrain.activeChunkIndices) {
        const chunk = terrain.chunks.get(idx);
        if (chunk && chunk.endX >= viewLeft && chunk.startX <= viewRight) {
          chunksToDraw.push(chunk);
        }
      }

      if (chunksToDraw.length === 0) return;

      ctx.save();

      // Draw extended starting road behind x = 0 so there's never an empty cliff drop-off
      if (viewLeft < 0) {
        const startGroundY = 450;
        const extLeft = Math.min(-1200, viewLeft - 200);

        ctx.beginPath();
        ctx.moveTo(extLeft, startGroundY);
        ctx.lineTo(0, startGroundY);
        ctx.lineTo(0, startGroundY + 1200);
        ctx.lineTo(extLeft, startGroundY + 1200);
        ctx.closePath();

        const extGrad = ctx.createLinearGradient(0, startGroundY, 0, startGroundY + 600);
        extGrad.addColorStop(0, biome.terrainSurface);
        extGrad.addColorStop(0.12, biome.terrainDeep);
        extGrad.addColorStop(1, biome.terrainUnder);
        ctx.fillStyle = extGrad;
        ctx.fill();

        ctx.beginPath();
        ctx.moveTo(extLeft, startGroundY);
        ctx.lineTo(0, startGroundY);
        ctx.lineWidth = 6;
        ctx.strokeStyle = biome.id === 'salt_flats' ? '#ffffff' : '#ffd08a';
        ctx.stroke();

        // Start-line guardrail barrier at x = 0
        ctx.fillStyle = '#5d4037';
        ctx.fillRect(-10, startGroundY - 58, 12, 58);
        ctx.fillStyle = '#ff6d00';
        ctx.fillRect(-16, startGroundY - 56, 24, 16);
        ctx.fillStyle = '#ffffff';
        ctx.font = 'bold 9px system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('START', -4, startGroundY - 45);
      }

      for (const chunk of chunksToDraw) {
        ctx.beginPath();
        const firstPt = chunk.points[0];
        ctx.moveTo(firstPt.x, firstPt.y);

        for (let i = 1; i < chunk.points.length; i++) {
          const pt = chunk.points[i];
          ctx.lineTo(pt.x, pt.y);
        }

        const lastPt = chunk.points[chunk.points.length - 1];
        ctx.lineTo(lastPt.x, lastPt.y + 1200);
        ctx.lineTo(firstPt.x, firstPt.y + 1200);
        ctx.closePath();

        const groundGrad = ctx.createLinearGradient(0, firstPt.y, 0, firstPt.y + 600);
        groundGrad.addColorStop(0, biome.terrainSurface);
        groundGrad.addColorStop(0.12, biome.terrainDeep);
        groundGrad.addColorStop(1, biome.terrainUnder);
        ctx.fillStyle = groundGrad;
        ctx.fill();

        ctx.strokeStyle = 'rgba(0, 0, 0, 0.08)';
        ctx.lineWidth = 4;
        ctx.beginPath();
        for (let i = 0; i < chunk.points.length; i += 2) {
          const pt = chunk.points[i];
          ctx.moveTo(pt.x, pt.y + 35);
          ctx.lineTo(pt.x + 18, pt.y + 35);
          ctx.moveTo(pt.x, pt.y + 90);
          ctx.lineTo(pt.x + 24, pt.y + 90);
        }
        ctx.stroke();

        if (chunk.bridges && chunk.bridges.length > 0) {
          for (const b of chunk.bridges) {
            this.drawBridge(ctx, b);
          }
        }

        ctx.beginPath();
        ctx.moveTo(chunk.points[0].x, chunk.points[0].y);
        for (let i = 1; i < chunk.points.length; i++) {
          ctx.lineTo(chunk.points[i].x, chunk.points[i].y);
        }
        ctx.lineWidth = 6;
        ctx.strokeStyle = biome.id === 'salt_flats' ? '#ffffff' : '#ffd08a';
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.stroke();
      }
      ctx.restore();
    }

    drawBridge(ctx, bridge) {
      ctx.save();
      const { startX, endX, startY, endY } = bridge;
      const len = endX - startX;
      const plankCount = Math.floor(len / 16);

      ctx.strokeStyle = '#4e342e';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(startX, startY);
      ctx.quadraticCurveTo(startX + len * 0.5, startY + (endY - startY) * 0.5 + 24, endX, endY);
      ctx.stroke();

      ctx.fillStyle = '#8d6e63';
      ctx.strokeStyle = '#5d4037';
      ctx.lineWidth = 1.5;

      for (let i = 0; i < plankCount; i++) {
        const t = i / plankCount;
        const px = startX + t * len;
        const py = startY + (endY - startY) * t + Math.sin(t * Math.PI) * 12;

        ctx.save();
        ctx.translate(px, py);
        ctx.fillRect(-6, -4, 12, 8);
        ctx.strokeRect(-6, -4, 12, 8);
        ctx.restore();
      }

      ctx.fillStyle = '#3e2723';
      ctx.fillRect(startX - 6, startY - 20, 12, 28);
      ctx.fillRect(endX - 6, endY - 20, 12, 28);
      ctx.restore();
    }

    drawFinishLine(ctx, terrain) {
      if (!terrain.levelConfig || !terrain.levelConfig.targetMeters) return;

      const finishX = terrain.levelConfig.targetMeters * PIXELS_PER_METER;
      const viewLeft = this.cameraX - (this.canvas.width / this.zoom) - 200;
      const viewRight = this.cameraX + (this.canvas.width / this.zoom) + 200;
      if (finishX < viewLeft || finishX > viewRight) return;

      const groundY = terrain.getHeightAt(finishX);
      const t = performance.now() * 0.005;

      ctx.save();
      ctx.translate(finishX, groundY);

      // Twin metallic pillars
      ctx.fillStyle = '#37474f';
      ctx.fillRect(-10, -170, 12, 170);
      ctx.fillStyle = '#eceff1';
      ctx.fillRect(-8, -170, 4, 170);

      // Checkered flag banner at top
      const cols = 10;
      const rows = 3;
      const cellW = 12;
      const cellH = 12;
      const bannerX = -60;
      const bannerY = -168;

      ctx.fillStyle = '#111111';
      ctx.fillRect(bannerX - 4, bannerY - 4, cols * cellW + 8, rows * cellH + 8);

      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          ctx.fillStyle = (r + c) % 2 === 0 ? '#ffffff' : '#111111';
          ctx.fillRect(bannerX + c * cellW, bannerY + r * cellH, cellW, cellH);
        }
      }

      // Glowing "FINISH" badge
      ctx.fillStyle = '#ffab00';
      ctx.fillRect(-52, -124, 104, 24);
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2;
      ctx.strokeRect(-52, -124, 104, 24);

      ctx.fillStyle = '#12051d';
      ctx.font = 'bold 14px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(`FINISH • LV ${terrain.levelConfig.id}`, 0, -112);

      // Waving pennant on top
      const wave = Math.sin(t) * 5;
      ctx.fillStyle = '#00e676';
      ctx.beginPath();
      ctx.moveTo(-4, -170);
      ctx.lineTo(36, -182 + wave);
      ctx.lineTo(-4, -192);
      ctx.closePath();
      ctx.fill();

      ctx.restore();
    }

    drawProps(ctx, terrain) {
      const viewLeft = this.cameraX - (this.canvas.width / this.zoom);
      const viewRight = this.cameraX + (this.canvas.width / this.zoom);

      for (const idx of terrain.activeChunkIndices) {
        const chunk = terrain.chunks.get(idx);
        if (!chunk) continue;

        for (const p of chunk.props) {
          if (p.x < viewLeft - 50 || p.x > viewRight + 50) continue;

          ctx.save();
          ctx.translate(p.x, p.y);
          ctx.scale(p.scale || 1.0, p.scale || 1.0);

          if (p.type === 'cactus') {
            this.drawCactus(ctx);
          } else if (p.type === 'rock') {
            this.drawRock(ctx);
          } else if (p.type === 'rock_spire') {
            this.drawRockSpire(ctx);
          } else if (p.type === 'bones') {
            this.drawBones(ctx);
          } else if (p.type === 'salt_crystal') {
            this.drawSaltCrystal(ctx);
          } else if (p.type === 'checkpoint') {
            this.drawCheckpointFlag(ctx, p);
          }

          ctx.restore();
        }
      }
    }

    drawCactus(ctx) {
      ctx.fillStyle = '#2e7d32';
      ctx.strokeStyle = '#1b5e20';
      ctx.lineWidth = 2;
      ctx.fillRect(-6, -40, 12, 40);
      ctx.strokeRect(-6, -40, 12, 40);
      ctx.fillRect(-18, -26, 14, 8);
      ctx.fillRect(-18, -36, 8, 12);
      ctx.fillRect(4, -20, 14, 8);
      ctx.fillRect(10, -32, 8, 14);
    }

    drawRock(ctx) {
      ctx.fillStyle = '#8d6e63';
      ctx.beginPath();
      ctx.moveTo(-16, 0);
      ctx.lineTo(-8, -14);
      ctx.lineTo(8, -16);
      ctx.lineTo(16, -6);
      ctx.lineTo(14, 0);
      ctx.closePath();
      ctx.fill();
    }

    drawRockSpire(ctx) {
      ctx.fillStyle = '#5d4037';
      ctx.beginPath();
      ctx.moveTo(-12, 0);
      ctx.lineTo(-4, -60);
      ctx.lineTo(2, -62);
      ctx.lineTo(10, -10);
      ctx.lineTo(14, 0);
      ctx.closePath();
      ctx.fill();
    }

    drawBones(ctx) {
      ctx.fillStyle = '#e0e0e0';
      ctx.beginPath();
      ctx.arc(-8, -4, 5, 0, Math.PI * 2);
      ctx.arc(8, -4, 5, 0, Math.PI * 2);
      ctx.fillRect(-6, -7, 12, 6);
      ctx.fill();
    }

    drawSaltCrystal(ctx) {
      ctx.fillStyle = '#e0f7fa';
      ctx.strokeStyle = '#80deea';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(0, -35);
      ctx.lineTo(12, -10);
      ctx.lineTo(8, 0);
      ctx.lineTo(-8, 0);
      ctx.lineTo(-12, -10);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }

    drawCheckpointFlag(ctx, prop) {
      ctx.fillStyle = '#cfd8dc';
      ctx.fillRect(-2, -65, 4, 65);

      const wave = Math.sin(this.time * 6 + prop.meters) * 4;
      ctx.save();
      ctx.translate(2, -65);

      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.quadraticCurveTo(16, wave, 34, wave * 0.5);
      ctx.lineTo(34, 24 + wave * 0.5);
      ctx.quadraticCurveTo(16, 24 + wave, 0, 24);
      ctx.closePath();
      ctx.fillStyle = prop.active ? '#00e676' : '#ff9100';
      ctx.fill();

      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 9px sans-serif';
      ctx.fillText(`${prop.meters}m`, 4, 16);
      ctx.restore();
    }

    drawCollectibles(ctx, terrain) {
      const viewLeft = this.cameraX - (this.canvas.width / this.zoom);
      const viewRight = this.cameraX + (this.canvas.width / this.zoom);

      for (const idx of terrain.activeChunkIndices) {
        const chunk = terrain.chunks.get(idx);
        if (!chunk) continue;

        for (const item of chunk.collectibles) {
          if (item.collected || item.x < viewLeft - 30 || item.x > viewRight + 30) continue;

          ctx.save();
          ctx.translate(item.x, item.y);

          if (item.type === 'coin') {
            const spinScale = Math.cos(this.time * 6 + item.x * 0.05);
            ctx.scale(spinScale, 1.0);

            ctx.fillStyle = '#ffb300';
            ctx.beginPath();
            ctx.arc(0, 0, 12, 0, Math.PI * 2);
            ctx.fill();

            ctx.fillStyle = '#ffd54f';
            ctx.beginPath();
            ctx.arc(0, 0, 9, 0, Math.PI * 2);
            ctx.fill();

            ctx.fillStyle = '#ff8f00';
            ctx.font = 'bold 11px sans-serif';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText('★', 0, 1);
          } else if (item.type === 'fuel') {
            const bob = Math.sin(this.time * 4 + item.x) * 4;
            ctx.translate(0, bob);

            ctx.fillStyle = '#d32f2f';
            ctx.strokeStyle = '#b71c1c';
            ctx.lineWidth = 2;
            ctx.fillRect(-12, -14, 24, 28);
            ctx.strokeRect(-12, -14, 24, 28);
            ctx.strokeRect(-8, -20, 16, 6);

            ctx.fillStyle = '#424242';
            ctx.fillRect(6, -22, 5, 8);

            ctx.fillStyle = '#ffffff';
            ctx.font = 'bold 10px sans-serif';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText('F', 0, 0);
          }

          ctx.restore();
        }
      }
    }

    drawRover(ctx, rover) {
      const config = rover.bodyConfig;
      const cosA = Math.cos(rover.angle);
      const sinA = Math.sin(rover.angle);

      // If crashed, render the dramatic destroyed rover & flying debris!
      if (rover.isCrashed) {
        this.drawCrashedRover(ctx, rover, config);
        return;
      }

      const rearMount = {
        x: rover.x + rover.rearMountLocal.x * cosA - rover.rearMountLocal.y * sinA,
        y: rover.y + rover.rearMountLocal.x * sinA + rover.rearMountLocal.y * cosA
      };
      const frontMount = {
        x: rover.x + rover.frontMountLocal.x * cosA - rover.frontMountLocal.y * sinA,
        y: rover.y + rover.frontMountLocal.x * sinA + rover.frontMountLocal.y * cosA
      };

      this.drawStrut(ctx, rearMount, rover.rearWheel);
      this.drawStrut(ctx, frontMount, rover.frontWheel);

      this.drawWheel(ctx, rover.rearWheel, config);
      this.drawWheel(ctx, rover.frontWheel, config);

      ctx.save();
      ctx.translate(rover.x, rover.y);
      ctx.rotate(rover.angle);

      // Driver
      this.drawDriver(ctx, rover);

      // Rover Chassis Body
      this.drawChassisBody(ctx, rover, config);

      // Boost flame
      if (rover.boostTimer > 0) {
        this.drawThrusterFlame(ctx);
      }

      ctx.restore();
    }

    // Dramatic crash state: detached bouncing wheels, ejected ragdoll driver, tumbling gear, damaged chassis
    drawCrashedRover(ctx, rover, config) {
      // 1. Draw all flying / bouncing detached debris
      if (rover.crashDebris) {
        for (const p of rover.crashDebris) {
          ctx.save();
          ctx.translate(p.x, p.y);
          ctx.rotate(p.angle);

          if (p.type === 'wheel') {
            this.drawWheel(ctx, { x: 0, y: 0, radius: p.radius, angularVelocity: p.omega }, config);
          } else if (p.type === 'driver') {
            // Ejected tumbling driver with comic X_X eyes & flailing limbs
            ctx.strokeStyle = '#e65100';
            ctx.lineWidth = 4;
            ctx.beginPath();
            ctx.moveTo(-10, 6);
            ctx.lineTo(-18, 14);
            ctx.moveTo(10, 6);
            ctx.lineTo(16, -8);
            ctx.moveTo(-6, 12);
            ctx.lineTo(-12, 22);
            ctx.moveTo(6, 12);
            ctx.lineTo(10, 24);
            ctx.stroke();

            // Orange suit torso
            ctx.fillStyle = '#ff5722';
            ctx.fillRect(-8, -4, 16, 16);

            // Tumbling Pink/Orange Scarf
            ctx.strokeStyle = '#e91e63';
            ctx.lineWidth = 3.5;
            ctx.beginPath();
            ctx.moveTo(0, -6);
            ctx.quadraticCurveTo(-15, -14, -26, -8);
            ctx.stroke();

            // White Helmet
            ctx.fillStyle = '#ffffff';
            ctx.beginPath();
            ctx.arc(0, -12, rover.headRadius, 0, Math.PI * 2);
            ctx.fill();

            // Dark visor with comic X_X eyes!
            ctx.fillStyle = '#212121';
            ctx.beginPath();
            ctx.arc(2, -12, 6, 0, Math.PI * 2);
            ctx.fill();

            // X X dizzy red eyes
            ctx.strokeStyle = '#ff1744';
            ctx.lineWidth = 1.8;
            ctx.beginPath();
            ctx.moveTo(0, -15); ctx.lineTo(3, -12);
            ctx.moveTo(3, -15); ctx.lineTo(0, -12);
            ctx.moveTo(4, -15); ctx.lineTo(7, -12);
            ctx.moveTo(7, -15); ctx.lineTo(4, -12);
            ctx.stroke();
          } else if (p.type === 'jerrycan') {
            // Green military fuel can tumbling
            ctx.fillStyle = '#2e7d32';
            ctx.strokeStyle = '#1b5e20';
            ctx.lineWidth = 1.5;
            ctx.fillRect(-6, -8, 12, 16);
            ctx.strokeRect(-6, -8, 12, 16);
            ctx.strokeRect(-4, -11, 8, 3);
            ctx.fillStyle = '#eeeeee';
            ctx.fillRect(1, -12, 3, 3);
          } else if (p.type === 'bedroll') {
            // Rolled canvas tent tumbling
            ctx.fillStyle = '#8d6e63';
            ctx.strokeStyle = '#5d4037';
            ctx.lineWidth = 1.5;
            ctx.beginPath();
            if (ctx.roundRect) ctx.roundRect(-10, -6, 20, 12, 4);
            else ctx.rect(-10, -6, 20, 12);
            ctx.fill();
            ctx.stroke();
            // Straps
            ctx.strokeStyle = '#212121';
            ctx.lineWidth = 1.8;
            ctx.beginPath();
            ctx.moveTo(-5, -6); ctx.lineTo(-5, 6);
            ctx.moveTo(5, -6); ctx.lineTo(5, 6);
            ctx.stroke();
          }
          ctx.restore();
        }
      }

      // 2. Draw damaged tumbling chassis (bent struts, crack lines, smoking engine)
      ctx.save();
      ctx.translate(rover.x, rover.y);
      ctx.rotate(rover.angle);

      // Broken bent suspension stubs
      ctx.strokeStyle = '#455a64';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(rover.rearMountLocal.x, rover.rearMountLocal.y);
      ctx.lineTo(rover.rearMountLocal.x - 6, rover.rearMountLocal.y + 10);
      ctx.moveTo(rover.frontMountLocal.x, rover.frontMountLocal.y);
      ctx.lineTo(rover.frontMountLocal.x + 8, rover.frontMountLocal.y + 12);
      ctx.stroke();

      // Chassis body
      this.drawChassisBody(ctx, rover, config);

      // Crack lines on windshield and dent marks
      ctx.strokeStyle = '#212121';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(-10, -18);
      ctx.lineTo(-4, -12);
      ctx.lineTo(2, -19);
      ctx.lineTo(8, -14);
      ctx.moveTo(15, -6);
      ctx.lineTo(22, -12);
      ctx.stroke();

      // Fire sparks from engine bay
      ctx.fillStyle = '#ff3d00';
      ctx.beginPath();
      ctx.arc(22 + (Math.random() - 0.5) * 6, -4 + (Math.random() - 0.5) * 6, 3.5, 0, Math.PI * 2);
      ctx.fill();

      ctx.restore();
    }

    drawStrut(ctx, mount, wheel) {
      ctx.save();
      ctx.strokeStyle = '#455a64';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(mount.x, mount.y);
      ctx.lineTo(wheel.x, wheel.y);
      ctx.stroke();

      ctx.strokeStyle = '#cfd8dc';
      ctx.lineWidth = 2.5;
      const dx = wheel.x - mount.x;
      const dy = wheel.y - mount.y;
      const dist = Math.hypot(dx, dy);
      const coils = 5;

      ctx.beginPath();
      for (let c = 0; c <= coils; c++) {
        const t = c / coils;
        const sx = mount.x + dx * t;
        const sy = mount.y + dy * t;
        const side = (c % 2 === 0 ? 1 : -1) * 6;
        const nx = -dy / dist;
        const ny = dx / dist;
        if (c === 0) ctx.moveTo(sx, sy);
        else ctx.lineTo(sx + nx * side, sy + ny * side);
      }
      ctx.stroke();
      ctx.restore();
    }

    drawWheel(ctx, wheel, config) {
      ctx.save();
      ctx.translate(wheel.x, wheel.y);
      const rot = (wheel.x / wheel.radius);
      ctx.rotate(rot);

      // Tire body
      ctx.fillStyle = config.wheelColor;
      ctx.beginPath();
      ctx.arc(0, 0, wheel.radius, 0, Math.PI * 2);
      ctx.fill();

      // Aggressive Mud-Terrain Tread Notches
      const notches = config.id === 'overland_4x4' ? 10 : 8;
      ctx.fillStyle = '#37474f';
      for (let i = 0; i < notches; i++) {
        const a = (i * Math.PI * 2) / notches;
        ctx.fillRect(Math.cos(a) * (wheel.radius - 3.5), Math.sin(a) * (wheel.radius - 3.5), 3.5, 3.5);
      }

      // Heavy Rim / Beadlock
      ctx.fillStyle = config.rimColor;
      ctx.beginPath();
      ctx.arc(0, 0, wheel.radius * 0.55, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = '#1a1a1a';
      ctx.lineWidth = 2;
      for (let i = 0; i < 4; i++) {
        const a = (i * Math.PI) / 2;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(Math.cos(a) * wheel.radius * 0.5, Math.sin(a) * wheel.radius * 0.5);
        ctx.stroke();
      }

      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(0, 0, 3, 0, Math.PI * 2);
      ctx.fill();

      ctx.restore();
    }

    drawDriver(ctx, rover) {
      const hx = rover.headLocal.x;
      const hy = rover.headLocal.y;

      const speedRatio = Math.min(1.5, Math.abs(rover.vx) / 160);
      const wave = Math.sin(this.time * 18) * 6;
      ctx.strokeStyle = '#e91e63';
      ctx.lineWidth = 4;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(hx - 2, hy + 10);
      ctx.quadraticCurveTo(hx - 16 - speedRatio * 16, hy + 12 + wave, hx - 30 - speedRatio * 20, hy + 8 - wave);
      ctx.stroke();

      ctx.fillStyle = '#ff5722';
      ctx.fillRect(hx - 10, hy + 10, 18, 14);

      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(hx, hy, rover.headRadius, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = '#00e5ff';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(hx, hy, rover.headRadius - 1, -Math.PI * 0.8, -Math.PI * 0.2);
      ctx.stroke();

      ctx.fillStyle = '#212121';
      ctx.beginPath();
      ctx.arc(hx + 4, hy + 1, 6, -Math.PI * 0.4, Math.PI * 0.4);
      ctx.fill();

      ctx.fillStyle = '#80d8ff';
      ctx.beginPath();
      ctx.arc(hx + 5, hy - 1, 2.5, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#212121';
      ctx.beginPath();
      ctx.arc(hx + 14, hy + 14, 3, 0, Math.PI * 2);
      ctx.fill();
    }

    drawChassisBody(ctx, rover, config) {
      const halfW = config.wheelbase * 0.5;

      ctx.save();

      // Specific renderer for Overland 4x4
      if (config.id === 'overland_4x4') {
        this.drawOverlandSUV(ctx, rover, config);
        ctx.restore();
        return;
      }

      ctx.fillStyle = config.bodyColor;
      ctx.strokeStyle = '#212121';
      ctx.lineWidth = 2.5;

      if (config.id === 'sand_hopper') {
        ctx.beginPath();
        ctx.moveTo(-halfW + 4, 10);
        ctx.lineTo(-halfW + 8, -6);
        ctx.lineTo(0, -10);
        ctx.lineTo(halfW - 2, 4);
        ctx.lineTo(halfW + 6, 12);
        ctx.lineTo(-halfW + 4, 12);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      } else if (config.id === 'desert_tank') {
        ctx.beginPath();
        ctx.moveTo(-halfW - 6, 14);
        ctx.lineTo(-halfW - 4, -4);
        ctx.lineTo(-halfW * 0.3, -12);
        ctx.lineTo(halfW * 0.4, -12);
        ctx.lineTo(halfW + 10, 2);
        ctx.lineTo(halfW + 10, 14);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      } else if (config.id === 'solar_speedster') {
        ctx.beginPath();
        ctx.moveTo(-halfW - 8, -6);
        ctx.lineTo(-halfW + 2, -14);
        ctx.lineTo(halfW * 0.2, -8);
        ctx.lineTo(halfW + 14, 8);
        ctx.lineTo(-halfW - 8, 12);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      } else {
        ctx.beginPath();
        ctx.moveTo(-halfW - 4, 12);
        ctx.lineTo(-halfW, -4);
        ctx.lineTo(-12, -8);
        ctx.lineTo(halfW * 0.5, -4);
        ctx.lineTo(halfW + 10, 8);
        ctx.lineTo(halfW + 6, 12);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      }

      ctx.fillStyle = config.accentColor;
      ctx.beginPath();
      ctx.moveTo(-halfW + 10, 4);
      ctx.lineTo(halfW * 0.4, 4);
      ctx.lineTo(halfW * 0.3, 8);
      ctx.lineTo(-halfW + 6, 8);
      ctx.closePath();
      ctx.fill();

      if (config.rollCage) {
        ctx.strokeStyle = '#37474f';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(-halfW * 0.5, 0);
        ctx.lineTo(-halfW * 0.2, -26);
        ctx.lineTo(halfW * 0.3, -24);
        ctx.lineTo(halfW * 0.55, 0);
        ctx.stroke();
      }

      ctx.fillStyle = '#fff59d';
      ctx.beginPath();
      ctx.arc(halfW + 6, 8, 4, 0, Math.PI * 2);
      ctx.fill();

      ctx.restore();
    }

    drawOverlandSUV(ctx, rover, config) {
      // 1. Rear Whip Antenna with Animated Fluttering Orange Flag
      const flagWave = Math.sin(this.time * 20) * 3.5;
      ctx.strokeStyle = '#90a4ae';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(-46, 0);
      ctx.quadraticCurveTo(-52, -22, -56, -42);
      ctx.stroke();

      // Orange Safety Flag (pennant)
      ctx.fillStyle = '#ff6d00';
      ctx.strokeStyle = '#d84315';
      ctx.lineWidth = 1.0;
      ctx.beginPath();
      ctx.moveTo(-56, -42);
      ctx.lineTo(-44 + flagWave, -38);
      ctx.lineTo(-55, -34);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // 2. Main Red SUV Body Shell
      ctx.fillStyle = config.bodyColor;
      ctx.strokeStyle = '#1e1e1e';
      ctx.lineWidth = 2.4;
      ctx.lineJoin = 'round';

      ctx.beginPath();
      ctx.moveTo(-48, 10);
      ctx.lineTo(-48, -4);
      ctx.lineTo(-46, -18);
      ctx.lineTo(-42, -22);
      ctx.lineTo(12, -22);
      ctx.lineTo(26, -6);
      ctx.lineTo(48, -4);
      ctx.lineTo(50, 4);
      ctx.lineTo(48, 10);
      ctx.lineTo(28, 10);
      ctx.lineTo(-24, 10);
      ctx.lineTo(-48, 10);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // 3. Side Windows & Tinted Glass
      ctx.fillStyle = 'rgba(238, 246, 252, 0.88)';
      ctx.strokeStyle = '#1a1a1a';
      ctx.lineWidth = 2.0;

      // Rear cargo window
      ctx.beginPath();
      ctx.moveTo(-39, -19);
      ctx.lineTo(-22, -19);
      ctx.lineTo(-22, -8);
      ctx.lineTo(-37, -8);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Rear passenger window
      ctx.beginPath();
      ctx.moveTo(-18, -19);
      ctx.lineTo(-3, -19);
      ctx.lineTo(-3, -8);
      ctx.lineTo(-18, -8);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Front driver window
      ctx.beginPath();
      ctx.moveTo(1, -19);
      ctx.lineTo(10, -19);
      ctx.lineTo(22, -8);
      ctx.lineTo(1, -8);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Window gloss reflection line
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.7)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(7, -18);
      ctx.lineTo(16, -9);
      ctx.stroke();

      // 4. Door Seams & Red Side Mirror
      ctx.strokeStyle = '#b71c1c';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(-20, -8);
      ctx.lineTo(-20, 10);
      ctx.moveTo(-1, -8);
      ctx.lineTo(-1, 10);
      ctx.stroke();

      // Black door handles
      ctx.fillStyle = '#212121';
      ctx.fillRect(-14, -4, 4, 1.8);
      ctx.fillRect(4, -4, 4, 1.8);

      // Red Side Mirror
      ctx.fillStyle = '#b71c1c';
      ctx.strokeStyle = '#1a1a1a';
      ctx.lineWidth = 1.5;
      ctx.fillRect(21, -10, 5, 4);
      ctx.strokeRect(21, -10, 5, 4);

      // 5. Heavy-Duty Steel Bullbar Bumper
      ctx.fillStyle = '#212121';
      ctx.strokeStyle = '#111111';
      ctx.lineWidth = 2.0;
      ctx.beginPath();
      ctx.moveTo(46, 8);
      ctx.lineTo(54, 8);
      ctx.lineTo(56, 4);
      ctx.lineTo(54, 2);
      ctx.lineTo(46, 2);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(50, 2);
      ctx.lineTo(56, -4);
      ctx.lineTo(57, 4);
      ctx.stroke();

      // Headlight with warm glow
      ctx.fillStyle = '#fff9c4';
      ctx.strokeStyle = '#333333';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(48, -1, 3.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Orange corner marker indicator
      ctx.fillStyle = '#ff9800';
      ctx.fillRect(44, 1, 3, 2.5);

      // 6. Black Snorkel along A-Pillar
      ctx.strokeStyle = '#212121';
      ctx.lineWidth = 3.2;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(30, -3);
      ctx.lineTo(25, -6);
      ctx.lineTo(13, -20);
      ctx.stroke();

      ctx.fillStyle = '#212121';
      ctx.beginPath();
      ctx.arc(13, -22, 3.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillRect(11, -25, 4, 4);

      // 7. Roof Rack Basket & Expedition Gear
      ctx.fillStyle = '#263238';
      ctx.fillRect(-22, -24, 4, 3);
      ctx.fillRect(4, -24, 4, 3);

      ctx.strokeStyle = '#263238';
      ctx.lineWidth = 2.0;
      ctx.strokeRect(-24, -27, 32, 4);

      // Green Jerrycan (metal fuel can)
      ctx.fillStyle = '#2e7d32';
      ctx.strokeStyle = '#1b5e20';
      ctx.lineWidth = 1.5;
      ctx.fillRect(-20, -38, 10, 11);
      ctx.strokeRect(-20, -38, 10, 11);
      ctx.strokeRect(-18, -40, 6, 2.5);
      ctx.fillStyle = '#e0e0e0';
      ctx.fillRect(-14, -40, 2, 2);

      // Rolled Canvas Tent / Bedroll
      ctx.fillStyle = '#8d6e63';
      ctx.strokeStyle = '#5d4037';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      if (ctx.roundRect) ctx.roundRect(-8, -36, 18, 9, 3);
      else ctx.rect(-8, -36, 18, 9);
      ctx.fill();
      ctx.stroke();

      // Black tie-down straps on tent
      ctx.strokeStyle = '#212121';
      ctx.lineWidth = 2.0;
      ctx.beginPath();
      ctx.moveTo(-4, -36);
      ctx.lineTo(-4, -27);
      ctx.moveTo(5, -36);
      ctx.lineTo(5, -27);
      ctx.stroke();

      // 8. Rear Spare Tire (mounted on tailgate)
      ctx.fillStyle = '#1c1c1c';
      ctx.strokeStyle = '#000000';
      ctx.lineWidth = 2.0;
      ctx.beginPath();
      if (ctx.roundRect) ctx.roundRect(-56, -14, 11, 26, 4);
      else ctx.rect(-56, -14, 11, 26);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#37474f';
      for (let t = -12; t <= 10; t += 5) {
        ctx.fillRect(-57, t, 2, 2.5);
      }

      // 9. Black Rock Sliders along bottom
      ctx.fillStyle = '#212121';
      ctx.fillRect(-25, 9, 52, 3.5);
    }

    drawThrusterFlame(ctx) {
      const flicker = Math.sin(this.time * 45) * 8;
      const flameLen = 35 + flicker;

      const grad = ctx.createLinearGradient(-35, 8, -35 - flameLen, 8);
      grad.addColorStop(0, '#ffffff');
      grad.addColorStop(0.3, '#00e5ff');
      grad.addColorStop(0.7, '#2979ff');
      grad.addColorStop(1, 'rgba(41, 121, 255, 0)');

      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(-35, 2);
      ctx.lineTo(-35 - flameLen, 8);
      ctx.lineTo(-35, 14);
      ctx.closePath();
      ctx.fill();
    }

    drawVignette(ctx, w, h, biome) {
      const grad = ctx.createRadialGradient(w * 0.5, h * 0.5, w * 0.35, w * 0.5, h * 0.5, w * 0.7);
      grad.addColorStop(0, 'rgba(0, 0, 0, 0)');
      grad.addColorStop(1, 'rgba(20, 5, 25, 0.45)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);

      // Red crash impact flash
      if (this.crashFlash > 0) {
        ctx.save();
        ctx.fillStyle = `rgba(255, 23, 68, ${this.crashFlash * 0.38})`;
        ctx.fillRect(0, 0, w, h);
        ctx.restore();
        this.crashFlash = Math.max(0, this.crashFlash - 0.035);
      }
    }
  }


  // ================= STORAGE.JS =================
  /**
   * Dune Rover - LocalStorage & State Persistence with Checksum Guard
   */
  class SaveManager {
    static STORAGE_KEY = 'dune_rover_savedata_v1';

    static getDefaultData() {
      return {
        coins: 200, // Starter coins so player can immediately test an upgrade!
        bestDistance: 0,
        selectedBodyId: 'overland_4x4',
        unlockedBodies: ['overland_4x4', 'dune_buggy'],
        unlockedLevel: 1,
        levelStars: {},
        upgrades: {
          engine: 1,
          tires: 1,
          suspension: 1,
          fuel: 1
        },
        stats: {
          totalRuns: 0,
          totalFlips: 0,
          totalCoinsEarned: 0
        }
      };
    }

    // Simple Fletcher32 / Adler checksum to guard against save corruption
    static calculateChecksum(str) {
      let sum1 = 0xffff;
      let sum2 = 0xffff;
      for (let i = 0; i < str.length; i++) {
        sum1 = (sum1 + str.charCodeAt(i)) % 65535;
        sum2 = (sum2 + sum1) % 65535;
      }
      return (sum2 << 16) | sum1;
    }

    static load() {
      try {
        const raw = localStorage.getItem(this.STORAGE_KEY);
        if (!raw) return this.getDefaultData();

        const parsed = JSON.parse(raw);
        if (!parsed.data || parsed.checksum === undefined) {
          return this.getDefaultData();
        }

        const expectedChecksum = this.calculateChecksum(JSON.stringify(parsed.data));
        if (expectedChecksum !== parsed.checksum) {
          console.warn('Dune Rover: Save file checksum mismatch! Reverting to defaults.');
          return this.getDefaultData();
        }

        // Merge with default in case of new fields
        const defaults = this.getDefaultData();
        const unlocked = Array.isArray(parsed.data.unlockedBodies) ? [...parsed.data.unlockedBodies] : [];
        if (!unlocked.includes('overland_4x4')) unlocked.push('overland_4x4');
        if (!unlocked.includes('dune_buggy')) unlocked.push('dune_buggy');

        // If user was on the old default dune_buggy, auto-equip the new overland_4x4
        let selected = parsed.data.selectedBodyId || 'overland_4x4';
        if (selected === 'dune_buggy' && !parsed.data.hasManuallyChosenBuggy) {
          selected = 'overland_4x4';
        }

        return {
          ...defaults,
          ...parsed.data,
          unlockedBodies: unlocked,
          selectedBodyId: selected,
          unlockedLevel: Math.max(1, Math.min(50, parsed.data.unlockedLevel || 1)),
          levelStars: { ...(parsed.data.levelStars || {}) },
          upgrades: { ...defaults.upgrades, ...(parsed.data.upgrades || {}) },
          stats: { ...defaults.stats, ...(parsed.data.stats || {}) }
        };
      } catch (e) {
        console.warn('Error loading save data:', e);
        return this.getDefaultData();
      }
    }

    static save(data) {
      try {
        const dataStr = JSON.stringify(data);
        const checksum = this.calculateChecksum(dataStr);
        const payload = {
          checksum,
          data
        };
        localStorage.setItem(this.STORAGE_KEY, JSON.stringify(payload));
      } catch (e) {
        console.warn('Error saving game data:', e);
      }
    }
  }


  // ================= LEVELS.JS =================
  /**
   * Dune Rover - 50-Level Campaign Definitions
   */
  const LEVEL_NAMES = [
    // Dunes (1-17)
    'First Tracks', 'Warmup Ridge', 'Sunset Slope', 'Sand Roller', 'Camelback',
    'Oasis Run', 'Dusty Trail', 'Golden Crest', 'Scorpion Pass', 'Mirage Valley',
    'Sunburst Jump', 'Dune Hopper', 'Windy Drift', 'Amber Peak', 'Heatwave',
    'Sandstorm', 'Dune Master',
    // Canyon (18-34)
    'Canyon Gate', 'Red Ledge', 'Mesa Climb', 'Rope Crossing', 'Rattlesnake Gap',
    'Echo Gorge', 'Boulder Run', 'Copper Ridge', 'Cliffhanger', 'Shattered Bridge',
    'Ravine Dash', 'Crimson Drop', 'Ironwood Pass', 'Deadwood Gulch', 'Gorge Jumper',
    'Badlands Fury', 'Canyon King',
    // Salt Flats (35-50)
    'Salt Entry', 'White Horizon', 'Slipstream', 'Crystal Flats', 'Ice Drift',
    'Mirage Speed', 'Gale Force', 'Nitro Runway', 'Zero Grip', 'Sky Launch',
    'Sonic Salt', 'Hyper Ramp', 'Turbo Flats', 'Storm Chaser', 'Final Horizon',
    'Apex Legend'
  ];

  const TOTAL_LEVELS = 50;

  const LEVELS = Array.from({ length: TOTAL_LEVELS }, (_, idx) => {
    const id = idx + 1;
    let biomeId = 'dunes';
    let targetMeters = 250;
    let hillScale = 1.0;

    if (id <= 17) {
      biomeId = 'dunes';
      targetMeters = Math.round((250 + (id - 1) * 55) / 10) * 10;
      hillScale = 0.72 + (id - 1) * 0.022;
    } else if (id <= 34) {
      biomeId = 'canyon';
      const local = id - 18;
      targetMeters = Math.round((900 + local * 65) / 10) * 10;
      hillScale = 0.85 + local * 0.02;
    } else {
      biomeId = 'salt_flats';
      const local = id - 35;
      targetMeters = Math.round((1500 + local * 100) / 10) * 10;
      hillScale = 0.90 + local * 0.022;
    }

    return {
      id,
      name: LEVEL_NAMES[idx] || `Stage ${id}`,
      biomeId,
      targetMeters,
      seed: 104729 + id * 7919,
      hillScale: Number(hillScale.toFixed(3)),
      rewardCoins: 50 + id * 15
    };
  });

  function getLevelById(id) {
    return LEVELS.find(l => l.id === id) || LEVELS[0];
  }


  // ================= GAME.JS =================
  /**
   * Dune Rover - Main Game Controller & State Machine
   */







  const UPGRADE_PRICES = [100, 200, 400, 800, 1600, 2500, 3500, 5000];
  const MAX_LEVEL = 8;

  const BODY_PRICES = {
    overland_4x4: 0,
    dune_buggy: 0,
    sand_hopper: 600,
    desert_tank: 1200,
    baja_truck: 2000,
    solar_speedster: 3200,
    cyber_cruiser: 4500
  };

  class Game {
    constructor() {
      this.canvas = document.getElementById('gameCanvas');
      this.saveData = SaveManager.load();

      this.terrain = new TerrainManager();
      this.sound = new SoundEngine();
      this.particles = new ParticleSystem();
      this.renderer = new WorldRenderer(this.canvas);

      // Current State: 'TITLE' | 'GARAGE' | 'PLAYING' | 'CRASHED_SLOWMO' | 'RESULTS' | 'PAUSED'
      this.state = 'TITLE';

      // Active Run Stats
      this.currentLevel = null;
      this.levelCompleted = false;
      this.levelEarnedStars = 0;
      this.distanceMeters = 0;
      this.runCoins = 0;
      this.runFlips = 0;
      this.activeCheckpoint = null;
      this.adDoubleClaimed = false;
      this.adReviveClaimed = false;

      // Biome banner tracking
      this.lastBiomeId = 'dunes';
      this.biomeBannerTimer = 0;
      this.biomeBannerText = '';

      // Floating notifications
      this.floatingTexts = [];

      // Slow-mo handling
      this.slowMoTimer = 0;
      this.timeScale = 1.0;
      this.resultsDelayTimer = 0;

      // Physics accumulator for fixed 60Hz step
      this.fixedStep = 1 / 60;
      this.accumulator = 0;
      this.lastTime = performance.now();

      // Inputs
      this.keys = {
        gas: false,
        brake: false,
        tiltUp: false,
        tiltDown: false
      };

      this.touchInputs = {
        gas: false,
        brake: false
      };

      this.setupRover();
      this.setupEvents();
      this.setupUI();
      this.handleResize();

      // Initial terrain stream
      this.terrain.updateStreaming(this.rover.x);

      // Start render loop
      requestAnimationFrame((t) => this.loop(t));
    }

    setupRover() {
      const bodyConfig = ROVER_BODIES.find(b => b.id === this.saveData.selectedBodyId) || ROVER_BODIES[0];
      this.rover = new Rover(bodyConfig, this.saveData.upgrades);
    }

    handleResize() {
      const w = window.innerWidth;
      const h = window.innerHeight;
      this.renderer.resize(w, h);
    }

    setupEvents() {
      window.addEventListener('resize', () => this.handleResize());

      // Keyboard inputs: physical key (e.code) or typed key (e.key) -> this.keys field
      const keyAction = (e) => {
        if (e.code === 'ArrowRight' || e.key === 'ArrowRight' || e.key === 'Right' || e.code === 'KeyD' || e.key === 'd' || e.key === 'D') return 'gas';
        if (e.code === 'ArrowLeft' || e.key === 'ArrowLeft' || e.key === 'Left' || e.code === 'KeyA' || e.key === 'a' || e.key === 'A') return 'brake';
        if (e.code === 'ArrowUp' || e.key === 'ArrowUp' || e.key === 'Up' || e.code === 'KeyW' || e.key === 'w' || e.key === 'W') return 'tiltDown';
        if (e.code === 'ArrowDown' || e.key === 'ArrowDown' || e.key === 'Down' || e.code === 'KeyS' || e.key === 's' || e.key === 'S') return 'tiltUp';
        return null;
      };

      window.addEventListener('keydown', (e) => {
        this.sound.ensureContext();

        const action = keyAction(e);
        if (action || e.code === 'Space' || e.key === ' ') {
          e.preventDefault();
        }

        if (e.repeat) return;
        if (action) this.keys[action] = true;

        if (e.code === 'KeyP' || e.key === 'p' || e.key === 'P' || e.code === 'Escape' || e.key === 'Escape') {
          if (this.state === 'PLAYING' || this.state === 'PAUSED') this.togglePause();
        }
      });

      window.addEventListener('keyup', (e) => {
        const action = keyAction(e);
        if (action) this.keys[action] = false;
      });

      window.addEventListener('blur', () => {
        this.keys.gas = false;
        this.keys.brake = false;
        this.keys.tiltDown = false;
        this.keys.tiltUp = false;
        this.touchInputs.gas = false;
        this.touchInputs.brake = false;
      });

      // Touch controls (virtual pedals)
      const pedalBrake = document.getElementById('pedalBrake');
      const pedalGas = document.getElementById('pedalGas');

      const bindTouch = (el, onStart, onEnd) => {
        el.addEventListener('touchstart', (e) => {
          e.preventDefault();
          this.sound.ensureContext();
          onStart();
        }, { passive: false });
        el.addEventListener('touchend', (e) => {
          e.preventDefault();
          onEnd();
        }, { passive: false });
        el.addEventListener('touchcancel', (e) => {
          e.preventDefault();
          onEnd();
        }, { passive: false });
        el.addEventListener('mousedown', () => {
          this.sound.ensureContext();
          onStart();
        });
        el.addEventListener('mouseup', () => onEnd());
        el.addEventListener('mouseleave', () => onEnd());
      };

      if (pedalBrake && pedalGas) {
        bindTouch(pedalBrake, () => { this.touchInputs.brake = true; }, () => { this.touchInputs.brake = false; });
        bindTouch(pedalGas, () => { this.touchInputs.gas = true; }, () => { this.touchInputs.gas = false; });
      }
    }

    // --- UI Screen Controllers ---
    setupUI() {
      // Title Screen buttons
      document.getElementById('btnTitleLevels')?.addEventListener('click', () => {
        this.sound.playClick();
        this.openLevels();
      });

      document.getElementById('btnTitleDrive')?.addEventListener('click', () => {
        this.sound.playClick();
        this.startRun(null);
      });

      document.getElementById('btnTitleGarage')?.addEventListener('click', () => {
        this.sound.playClick();
        this.openGarage();
      });

      document.getElementById('btnSoundToggle')?.addEventListener('click', () => {
        const isMuted = this.sound.toggleMute();
        const btn = document.getElementById('btnSoundToggle');
        if (btn) btn.textContent = isMuted ? '🔇 Sound: OFF' : '🔊 Sound: ON';
      });

      // Level Select buttons
      document.getElementById('btnLevelsBack')?.addEventListener('click', () => {
        this.sound.playClick();
        this.openTitle();
      });

      document.getElementById('btnLevelsPlayNext')?.addEventListener('click', () => {
        this.sound.playClick();
        this.startRun(getLevelById(this.saveData.unlockedLevel));
      });

      // Garage buttons
      document.getElementById('btnGarageBack')?.addEventListener('click', () => {
        this.sound.playClick();
        this.openTitle();
      });

      document.getElementById('btnGarageDrive')?.addEventListener('click', () => {
        this.sound.playClick();
        this.startRun(this.currentLevel);
      });

      // HUD buttons
      document.getElementById('btnPause')?.addEventListener('click', () => {
        this.togglePause();
      });

      document.getElementById('btnResume')?.addEventListener('click', () => {
        this.togglePause();
      });

      document.getElementById('btnQuitToMenu')?.addEventListener('click', () => {
        this.sound.playClick();
        this.openTitle();
      });

      // Results Screen buttons
      document.getElementById('btnResultsNextLevel')?.addEventListener('click', () => {
        this.sound.playClick();
        if (this.currentLevel && this.currentLevel.id < TOTAL_LEVELS) {
          this.startRun(getLevelById(this.currentLevel.id + 1));
        } else {
          this.openLevels();
        }
      });

      document.getElementById('btnResultsRetry')?.addEventListener('click', () => {
        this.sound.playClick();
        this.startRun(this.currentLevel);
      });

      document.getElementById('btnResultsLevels')?.addEventListener('click', () => {
        this.sound.playClick();
        this.openLevels();
      });

      document.getElementById('btnResultsGarage')?.addEventListener('click', () => {
        this.sound.playClick();
        this.openGarage();
      });

      document.getElementById('btnWatchAdDouble')?.addEventListener('click', () => {
        this.watchRewardedAdForDouble();
      });

      document.getElementById('btnWatchAdRevive')?.addEventListener('click', () => {
        this.watchRewardedAdForRevive();
      });

      this.updateTitleScreenUI();
    }

    updateTitleScreenUI() {
      const elBest = document.getElementById('titleBestDistance');
      if (elBest) elBest.textContent = `${Math.floor(this.saveData.bestDistance)} m`;
      const elCoins = document.getElementById('titleCoins');
      if (elCoins) elCoins.textContent = `${this.saveData.coins}`;
      const btnLevels = document.getElementById('btnTitleLevels');
      if (btnLevels) {
        btnLevels.textContent = `50 LEVELS CAMPAIGN (LV ${this.saveData.unlockedLevel}/50)`;
      }
    }

    startRun(levelConfig = this.currentLevel) {
      this.currentLevel = levelConfig || null;
      this.levelCompleted = false;
      this.levelEarnedStars = 0;
      this.state = 'PLAYING';
      this.distanceMeters = 0;
      this.runCoins = 0;
      this.runFlips = 0;
      // Part of runCoins/runFlips already added to the save (a revive ends the run twice)
      this.bankedCoins = 0;
      this.bankedFlips = 0;
      this.activeCheckpoint = null;
      this.adDoubleClaimed = false;
      this.adReviveClaimed = false;
      this.lastBiomeId = this.currentLevel ? this.currentLevel.biomeId : 'dunes';
      this.floatingTexts = [];
      this.timeScale = 1.0;
      this.slowMoTimer = 0;

      const seed = this.currentLevel ? this.currentLevel.seed : Math.floor(Math.random() * 100000);
      this.terrain.reset(seed, this.currentLevel);
      this.setupRover();
      this.particles.reset();

      // Start background music and sound
      this.sound.startMusic();

      // Switch UI Screens
      this.hideAllScreens();
      document.getElementById('screenHUD')?.classList.remove('hidden');
      document.getElementById('touchPedals')?.classList.remove('hidden');

      const levelBadge = document.getElementById('hudLevelBadge');
      if (levelBadge) {
        if (this.currentLevel) {
          levelBadge.textContent = `LEVEL ${this.currentLevel.id} • ${this.currentLevel.name.toUpperCase()}`;
          levelBadge.classList.remove('hidden');
        } else {
          levelBadge.classList.add('hidden');
        }
      }

      // Blur active buttons so arrow keys don't trigger button clicks or accessibility focus
      if (document.activeElement && document.activeElement.blur) {
        document.activeElement.blur();
      }
    }

    openLevels() {
      this.state = 'LEVELS';
      this.sound.stopEngine();
      this.hideAllScreens();
      document.getElementById('screenLevels')?.classList.remove('hidden');
      document.getElementById('touchPedals')?.classList.add('hidden');
      this.renderLevels();
    }

    renderLevels() {
      const grid = document.getElementById('levelsGrid');
      const progressEl = document.getElementById('levelsProgressText');
      const starsEl = document.getElementById('levelsTotalStars');
      const playNextBtn = document.getElementById('btnLevelsPlayNext');

      const unlockedLevel = this.saveData.unlockedLevel || 1;
      const levelStars = this.saveData.levelStars || {};
      const totalStars = Object.values(levelStars).reduce((sum, s) => sum + (s || 0), 0);

      if (progressEl) progressEl.textContent = `Unlocked: ${unlockedLevel} / ${TOTAL_LEVELS}`;
      if (starsEl) starsEl.textContent = `${totalStars} / ${TOTAL_LEVELS * 3}`;
      if (playNextBtn) playNextBtn.textContent = `PLAY LEVEL ${unlockedLevel} ▶`;

      if (!grid) return;
      grid.innerHTML = '';

      for (const lvl of LEVELS) {
        const isUnlocked = lvl.id <= unlockedLevel;
        const isCurrent = lvl.id === unlockedLevel;
        const earned = levelStars[lvl.id] || 0;

        const card = document.createElement('div');
        card.className = 'level-card';
        if (!isUnlocked) card.classList.add('locked');
        else if (earned > 0) card.classList.add('completed');
        if (isCurrent) card.classList.add('current');

        const biomeLabel = lvl.biomeId === 'salt_flats' ? 'Salt Flats' : (lvl.biomeId === 'canyon' ? 'Canyon' : 'Dunes');

        let starsHtml = '';
        if (!isUnlocked) {
          starsHtml = '🔒';
        } else {
          for (let s = 1; s <= 3; s++) {
            starsHtml += s <= earned ? '★' : '<span class="star-empty">★</span>';
          }
        }

        card.innerHTML = `
          <div class="level-num">${lvl.id}</div>
          <span class="level-biome-tag ${lvl.biomeId}">${biomeLabel}</span>
          <div class="level-name" title="${lvl.name}">${lvl.name}</div>
          <div class="level-dist">${lvl.targetMeters} m</div>
          <div class="level-stars">${starsHtml}</div>
        `;

        if (isUnlocked) {
          card.addEventListener('click', () => {
            this.sound.playClick();
            this.startRun(lvl);
          });
        }

        grid.appendChild(card);
      }
    }

    openTitle() {
      this.state = 'TITLE';
      this.currentLevel = null; // Title > Garage > Drive Now means endless, not the last level
      this.sound.stopEngine();
      this.sound.stopMusic();
      this.hideAllScreens();
      document.getElementById('screenTitle')?.classList.remove('hidden');
      document.getElementById('touchPedals')?.classList.add('hidden');
      this.updateTitleScreenUI();
    }

    openGarage() {
      this.state = 'GARAGE';
      this.sound.stopEngine();
      this.hideAllScreens();
      document.getElementById('screenGarage')?.classList.remove('hidden');
      document.getElementById('touchPedals')?.classList.add('hidden');
      this.renderGarage();
    }

    togglePause() {
      if (this.state === 'PLAYING') {
        this.state = 'PAUSED';
        this.sound.stopEngine();
        document.getElementById('screenPause')?.classList.remove('hidden');
      } else if (this.state === 'PAUSED') {
        this.state = 'PLAYING';
        document.getElementById('screenPause')?.classList.add('hidden');
      }
    }

    hideAllScreens() {
      document.getElementById('screenTitle')?.classList.add('hidden');
      document.getElementById('screenLevels')?.classList.add('hidden');
      document.getElementById('screenGarage')?.classList.add('hidden');
      document.getElementById('screenHUD')?.classList.add('hidden');
      document.getElementById('screenPause')?.classList.add('hidden');
      document.getElementById('screenResults')?.classList.add('hidden');
      const ad = document.getElementById('modalAd');
      if (ad) {
        ad.classList.add('hidden');
        ad.style.display = 'none';
      }
    }

    // --- Garage UI & Upgrade Logic ---
    renderGarage() {
      const coinEl = document.getElementById('garageCoins');
      if (coinEl) coinEl.textContent = `${this.saveData.coins}`;

      // Render 4 upgrade tracks (Engine, Tires, Suspension, Fuel Tank)
      const tracksContainer = document.getElementById('garageTracks');
      if (tracksContainer) {
        tracksContainer.innerHTML = '';
        const tracks = [
          { key: 'engine', name: 'Engine Torque', desc: '+12% climb power per level' },
          { key: 'tires', name: 'Grip Tires', desc: '+10% friction & surface traction' },
          { key: 'suspension', name: 'Suspension', desc: '+12% spring travel & damping' },
          { key: 'fuel', name: 'Fuel Tank', desc: '+15% fuel volume capacity' }
        ];

        for (const t of tracks) {
          const currentLvl = this.saveData.upgrades[t.key] || 1;
          const isMax = currentLvl >= MAX_LEVEL;
          const price = isMax ? 'MAX' : UPGRADE_PRICES[currentLvl - 1];
          const canAfford = !isMax && this.saveData.coins >= price;

          const row = document.createElement('div');
          row.className = 'upgrade-track';

          // Pips HTML
          let pipsHtml = '<div class="upgrade-pips">';
          for (let i = 1; i <= MAX_LEVEL; i++) {
            pipsHtml += `<div class="pip ${i <= currentLvl ? 'active' : ''}"></div>`;
          }
          pipsHtml += '</div>';

          row.innerHTML = `
            <div class="track-info">
              <div class="track-name">${t.name} <span class="track-lvl">Lvl ${currentLvl}/${MAX_LEVEL}</span></div>
              <div class="track-desc">${t.desc}</div>
              ${pipsHtml}
            </div>
            <button class="btn btn-upgrade ${canAfford ? '' : 'disabled'}" data-track="${t.key}" ${isMax ? 'disabled' : ''}>
              ${isMax ? 'MAX' : `Upgrade<br><b>★ ${price}</b>`}
            </button>
          `;

          const btn = row.querySelector('.btn-upgrade');
          btn?.addEventListener('click', () => this.buyUpgrade(t.key));

          tracksContainer.appendChild(row);
        }
      }

      // Render 6 Rover Bodies
      const bodiesContainer = document.getElementById('garageBodies');
      if (bodiesContainer) {
        bodiesContainer.innerHTML = '';
        for (const body of ROVER_BODIES) {
          const isUnlocked = this.saveData.unlockedBodies.includes(body.id);
          const isSelected = this.saveData.selectedBodyId === body.id;
          const price = BODY_PRICES[body.id] || 0;
          const canAfford = this.saveData.coins >= price;

          const imgPreview = body.imageSrc ? `
            <div class="body-preview-container">
              <img src="${body.imageSrc}" alt="${body.name}" class="body-preview-img">
            </div>
          ` : '';

          const card = document.createElement('div');
          card.className = `body-card ${isSelected ? 'selected' : ''} ${isUnlocked ? 'unlocked' : 'locked'}`;
          card.innerHTML = `
            <div class="body-header">
              <span class="body-name">${body.name}</span>
              <span class="body-mass">Mass ${body.mass}</span>
            </div>
            ${imgPreview}
            <div class="body-desc">${body.desc}</div>
            <div class="body-action">
              ${isSelected ? '<span class="badge-selected">EQUIPPED</span>' :
                (isUnlocked ? `<button class="btn btn-select" data-id="${body.id}">SELECT</button>` :
                `<button class="btn btn-buy ${canAfford ? '' : 'disabled'}" data-id="${body.id}">BUY ★ ${price}</button>`)}
            </div>
          `;

          card.querySelector('.btn-select')?.addEventListener('click', () => {
            this.sound.playClick();
            this.saveData.selectedBodyId = body.id;
            SaveManager.save(this.saveData);
            this.setupRover();
            this.renderGarage();
          });

          card.querySelector('.btn-buy')?.addEventListener('click', () => {
            if (canAfford) {
              this.sound.playCoin();
              this.saveData.coins -= price;
              this.saveData.unlockedBodies.push(body.id);
              this.saveData.selectedBodyId = body.id;
              SaveManager.save(this.saveData);
              this.setupRover();
              this.renderGarage();
            }
          });

          bodiesContainer.appendChild(card);
        }
      }
    }

    buyUpgrade(trackKey) {
      const currentLvl = this.saveData.upgrades[trackKey] || 1;
      if (currentLvl >= MAX_LEVEL) return;
      const price = UPGRADE_PRICES[currentLvl - 1];

      if (this.saveData.coins >= price) {
        this.sound.playCoin();
        this.saveData.coins -= price;
        this.saveData.upgrades[trackKey] = currentLvl + 1;
        SaveManager.save(this.saveData);
        this.setupRover();
        this.renderGarage();
      }
    }

    // --- Rewarded Ad Simulation ---
    watchRewardedAdForDouble() {
      if (this.adDoubleClaimed) return;
      this.adDoubleClaimed = true; // set now: a second click during the ad must not pay again
      this.showAdModal('Multiplying Coins x2...', () => {
        const extraCoins = this.runCoins;
        this.runCoins *= 2;
        this.bankedCoins += extraCoins;
        this.saveData.coins += extraCoins;
        SaveManager.save(this.saveData);
        this.sound.playFlipSuccess();
        this.updateResultsScreen();
      });
    }

    watchRewardedAdForRevive() {
      if (this.adReviveClaimed || !this.activeCheckpoint || this.levelCompleted) return;
      this.adReviveClaimed = true;
      this.showAdModal('Refueling at Checkpoint...', () => {
        this.sound.playFuel();
        this.hideAllScreens();
        document.getElementById('screenHUD')?.classList.remove('hidden');
        document.getElementById('touchPedals')?.classList.remove('hidden');
        this.rover.reviveAt(this.activeCheckpoint.x, this.activeCheckpoint.y);
        this.state = 'PLAYING';
      });
    }

    showAdModal(title, onReward) {
      const modal = document.getElementById('modalAd');
      const adTitle = document.getElementById('adModalTitle');
      const adTimer = document.getElementById('adCountdown');
      if (!modal) {
        onReward();
        return;
      }

      modal.classList.remove('hidden');
      modal.style.display = 'flex';
      if (adTitle) adTitle.textContent = title;

      let seconds = 3;
      if (adTimer) adTimer.textContent = `${seconds}s`;

      const interval = setInterval(() => {
        seconds--;
        if (adTimer) adTimer.textContent = `${seconds}s`;
        if (seconds <= 0) {
          clearInterval(interval);
          modal.classList.add('hidden');
          modal.style.display = 'none';
          onReward();
        }
      }, 1000);
    }

    // --- Main Game Update & Render Loop ---
    loop(currentTime) {
      const frameDt = Math.min(0.1, (currentTime - this.lastTime) / 1000);
      this.lastTime = currentTime;

      // Apply slow-mo effect on crash or big flip
      if (this.slowMoTimer > 0) {
        this.slowMoTimer -= frameDt;
        this.timeScale = 0.25;
        if (this.slowMoTimer <= 0) {
          this.timeScale = 1.0;
        }
      } else {
        this.timeScale = 1.0;
      }

      const effectiveDt = frameDt * this.timeScale;

      // Fixed step physics update
      if (this.state === 'PLAYING' || this.state === 'CRASHED_SLOWMO') {
        this.accumulator += effectiveDt;
        while (this.accumulator >= this.fixedStep) {
          this.updatePhysics(this.fixedStep);
          this.accumulator -= this.fixedStep;
        }

        this.updateGameLogic(effectiveDt);
      }

      // Camera and particles render
      this.renderer.updateCamera(this.rover, frameDt);
      this.particles.update(frameDt);
      this.renderer.render(this.rover, this.terrain, this.particles, this.timeScale);

      // Update HUD and Floating Texts
      this.renderHUD();

      requestAnimationFrame((t) => this.loop(t));
    }

    updatePhysics(dt) {
      // Collect active input
      let throttle = 0;
      if (this.keys.gas || this.touchInputs.gas) throttle += 1;
      if (this.keys.brake || this.touchInputs.brake) throttle -= 1;

      let airTilt = 0;
      if (this.keys.tiltDown) airTilt += 1;
      if (this.keys.tiltUp) airTilt -= 1;

      this.rover.setInputs(throttle, airTilt);
      this.rover.update(dt, this.terrain);

      // Stream terrain
      this.terrain.updateStreaming(this.rover.x);

      // Tire spray particles
      if (this.rover.rearWheel.grounded && Math.abs(throttle) > 0.1) {
        const biome = this.terrain.getBiomeAtPixel(this.rover.rearWheel.x);
        this.particles.emitTireSpray(
          this.rover.rearWheel.x,
          this.rover.rearWheel.y + this.rover.rearWheel.radius - 2,
          this.rover.rearWheel.vx,
          this.rover.rearWheel.vy,
          biome.terrainSurface,
          2
        );
      }

      // Exhaust puff
      if (Math.abs(throttle) > 0.1 && Math.random() < 0.35) {
        this.particles.emitExhaust(this.rover.x - 32, this.rover.y + 10, this.rover.boostTimer > 0);
      }

      // Update dynamic engine sound
      this.sound.updateEngine(this.rover.speed, throttle, this.rover.fuel);
    }

    updateGameLogic(dt) {
      // Live distance
      this.distanceMeters = Math.max(0, Math.floor(this.rover.x / PIXELS_PER_METER));

      // Biome boundary transition check
      const currentBiome = this.terrain.getBiomeAtPixel(this.rover.x);
      if (currentBiome.id !== this.lastBiomeId) {
        this.lastBiomeId = currentBiome.id;
        this.showBiomeBanner(currentBiome.name);
      }

      if (this.biomeBannerTimer > 0) {
        this.biomeBannerTimer -= dt;
      }

      // Collectibles pick-up detection
      const collectibles = this.terrain.getCollectiblesNear(this.rover.x, 200);
      for (const c of collectibles) {
        const distRear = Math.hypot(this.rover.rearWheel.x - c.x, this.rover.rearWheel.y - c.y);
        const distFront = Math.hypot(this.rover.frontWheel.x - c.x, this.rover.frontWheel.y - c.y);
        const distBody = Math.hypot(this.rover.x - c.x, this.rover.y - c.y);

        if (distRear < c.radius + this.rover.rearWheel.radius ||
            distFront < c.radius + this.rover.frontWheel.radius ||
            distBody < c.radius + 35) {
          c.collected = true;

          if (c.type === 'coin') {
            this.runCoins += c.value;
            this.sound.playCoin();
            this.particles.emitCoinSparkles(c.x, c.y);
          } else if (c.type === 'fuel') {
            this.rover.addFuel(15);
            this.sound.playFuel();
            this.particles.emitFuelSplash(c.x, c.y);
            this.addFloatingText('+15s FUEL', this.rover.x, this.rover.y - 45, '#00e676');
          }
        }
      }

      // Checkpoints detection
      const checkpoints = this.terrain.getCheckpointsNear(this.rover.x, 300);
      for (const cp of checkpoints) {
        if (!cp.active && this.rover.x >= cp.x) {
          cp.active = true;
          this.activeCheckpoint = cp;
          this.sound.playFlipSuccess();
          this.addFloatingText(`CHECKPOINT! ${cp.meters}m`, cp.x, cp.y - 80, '#ff9100');
        }
      }

      // Stunt / Flip event consumption
      const flipEvt = this.rover.consumeFlipEvents();
      if (flipEvt) {
        this.runCoins += flipEvt.coins;
        this.runFlips += flipEvt.count;
        this.sound.playFlipSuccess();
        this.particles.emitFlipCelebration(this.rover.x, this.rover.y);
        this.addFloatingText(`${flipEvt.type}! +${flipEvt.coins}★`, this.rover.x, this.rover.y - 60, '#ffd700');
        // Slow-mo for 0.5s on big flip (GDD spec)
        this.slowMoTimer = 0.5;
      }

      // Level completion detection (50-Level Mode)
      if (this.currentLevel && !this.levelCompleted && this.state === 'PLAYING') {
        if (this.distanceMeters >= this.currentLevel.targetMeters) {
          this.levelCompleted = true;
          const fuelRatio = this.rover.maxFuel > 0 ? (this.rover.fuel / this.rover.maxFuel) : 0;
          let stars = 1;
          if (fuelRatio >= 0.25 || this.runFlips >= 1) stars = 2;
          if (fuelRatio >= 0.45 || this.runFlips >= 2) stars = 3;
          this.levelEarnedStars = stars;

          this.runCoins += this.currentLevel.rewardCoins;
          if (this.currentLevel.id >= this.saveData.unlockedLevel && this.currentLevel.id < TOTAL_LEVELS) {
            this.saveData.unlockedLevel = this.currentLevel.id + 1;
          }
          const prevStars = this.saveData.levelStars[this.currentLevel.id] || 0;
          this.saveData.levelStars[this.currentLevel.id] = Math.max(prevStars, stars);

          this.sound.playFlipSuccess();
          this.particles.emitFlipCelebration(this.rover.x, this.rover.y);
          this.addFloatingText(`🏁 LEVEL ${this.currentLevel.id} COMPLETE! +${this.currentLevel.rewardCoins}★`, this.rover.x, this.rover.y - 60, '#00e676');
          this.state = 'CRASHED_SLOWMO';
          this.slowMoTimer = 0.4;
          this.resultsDelayTimer = 1.1;
        }
      }

      // Crash detection reaction: dramatic explosion, screen shake, red vignette, wrecked banner
      if (this.rover.isCrashed && this.state === 'PLAYING') {
        this.state = 'CRASHED_SLOWMO';
        this.sound.playCrash();
        this.particles.emitCrashExplosion(this.rover.headWorld.x, this.rover.headWorld.y);
        this.renderer.triggerScreenShake(26);
        this.renderer.triggerCrashFlash();
        this.addFloatingText('💥 WRECKED!', this.rover.headWorld.x, this.rover.headWorld.y - 45, '#ff1744', 'bold 30px sans-serif');
        this.slowMoTimer = 0.6; // slow-mo crash impact
        this.resultsDelayTimer = 1.8; // results screen delay for full crash drama
      }

      // Out of fuel reaction
      if (this.rover.isOutOfFuel && this.state === 'PLAYING') {
        this.state = 'CRASHED_SLOWMO';
        this.resultsDelayTimer = 1.2;
      }

      // Transition to results modal after crash delay & continuous wreckage smoke
      if (this.state === 'CRASHED_SLOWMO') {
        if (this.rover.isCrashed) {
          this.particles.emitWreckageSmoke(this.rover.x, this.rover.y);
        }
        this.resultsDelayTimer -= dt;
        if (this.resultsDelayTimer <= 0) {
          this.finishRun();
        }
      }

      // Update floating texts
      for (let i = this.floatingTexts.length - 1; i >= 0; i--) {
        const ft = this.floatingTexts[i];
        ft.y -= 30 * dt;
        ft.alpha -= 0.8 * dt;
        if (ft.alpha <= 0) {
          this.floatingTexts.splice(i, 1);
        }
      }
    }

    showBiomeBanner(text) {
      this.biomeBannerText = text;
      this.biomeBannerTimer = 2.0; // 2-second banner (GDD spec)
      const el = document.getElementById('biomeBanner');
      if (el) {
        el.textContent = text;
        el.classList.remove('hidden');
        el.classList.add('banner-pop');
        setTimeout(() => {
          el.classList.remove('banner-pop');
          el.classList.add('hidden');
        }, 2000);
      }
    }

    addFloatingText(text, x, y, color = '#ffd700') {
      this.floatingTexts.push({ text, x, y, color, alpha: 1.0 });
    }

    finishRun() {
      this.state = 'RESULTS';
      this.sound.stopEngine();

      // Commit only what this run earned since it was last banked
      const newCoins = this.runCoins - this.bankedCoins;
      const newFlips = this.runFlips - this.bankedFlips;
      this.bankedCoins = this.runCoins;
      this.bankedFlips = this.runFlips;
      this.saveData.coins += newCoins;
      if (!this.adReviveClaimed) this.saveData.stats.totalRuns += 1;
      this.saveData.stats.totalFlips += newFlips;
      this.saveData.stats.totalCoinsEarned += newCoins;

      const isNewRecord = this.distanceMeters > this.saveData.bestDistance;
      if (isNewRecord) {
        this.saveData.bestDistance = this.distanceMeters;
      }
      SaveManager.save(this.saveData);

      this.updateResultsScreen(isNewRecord);
      this.hideAllScreens();
      document.getElementById('screenResults')?.classList.remove('hidden');
    }

    updateResultsScreen(isNewRecord = false) {
      const elTitle = document.getElementById('resultsTitle');
      const elStars = document.getElementById('resultsStars');
      const btnNext = document.getElementById('btnResultsNextLevel');
      const btnLevels = document.getElementById('btnResultsLevels');
      const btnRetry = document.getElementById('btnResultsRetry');

      if (this.currentLevel) {
        if (elTitle) {
          elTitle.textContent = this.levelCompleted
            ? `🏁 LEVEL ${this.currentLevel.id} COMPLETE!`
            : `LEVEL ${this.currentLevel.id} FAILED`;
        }
        if (elStars) {
          if (this.levelCompleted) {
            let starsHtml = '';
            for (let s = 1; s <= 3; s++) {
              starsHtml += s <= this.levelEarnedStars ? '★' : '<span class="star-empty">★</span>';
            }
            elStars.innerHTML = starsHtml;
            elStars.classList.remove('hidden');
          } else {
            elStars.classList.add('hidden');
          }
        }
        if (btnNext) {
          if (this.levelCompleted && this.currentLevel.id < TOTAL_LEVELS) {
            btnNext.classList.remove('hidden');
            btnNext.textContent = `NEXT: LEVEL ${this.currentLevel.id + 1} ▶`;
          } else {
            btnNext.classList.add('hidden');
          }
        }
        if (btnLevels) btnLevels.classList.remove('hidden');
        if (btnRetry) btnRetry.textContent = this.levelCompleted ? 'REPLAY LEVEL' : 'RETRY LEVEL';
      } else {
        if (elTitle) elTitle.textContent = 'RUN FINISHED';
        if (elStars) elStars.classList.add('hidden');
        if (btnNext) btnNext.classList.add('hidden');
        if (btnLevels) btnLevels.classList.add('hidden');
        if (btnRetry) btnRetry.textContent = 'DRIVE AGAIN';
      }

      const elDist = document.getElementById('resultsDistance');
      if (elDist) {
        elDist.textContent = this.currentLevel
          ? `${this.distanceMeters} / ${this.currentLevel.targetMeters} m`
          : `${this.distanceMeters} m`;
      }

      const elBest = document.getElementById('resultsBest');
      if (elBest) elBest.textContent = `${Math.floor(this.saveData.bestDistance)} m`;

      const elCoins = document.getElementById('resultsCoins');
      if (elCoins) elCoins.textContent = `★ ${this.runCoins}`;

      const elFlips = document.getElementById('resultsFlips');
      if (elFlips) elFlips.textContent = `${this.runFlips}`;

      const elNewRecordBadge = document.getElementById('resultsNewRecordBadge');
      if (elNewRecordBadge) {
        elNewRecordBadge.style.display = isNewRecord ? 'inline-block' : 'none';
      }

      const btnDouble = document.getElementById('btnWatchAdDouble');
      if (btnDouble) {
        btnDouble.disabled = this.adDoubleClaimed;
        btnDouble.textContent = this.adDoubleClaimed ? '✓ Coins Doubled!' : '🎬 Double Coins (Watch Ad)';
      }

      const btnRevive = document.getElementById('btnWatchAdRevive');
      if (btnRevive) {
        if (this.activeCheckpoint && !this.adReviveClaimed && !this.levelCompleted) {
          btnRevive.classList.remove('hidden');
          btnRevive.textContent = `⚡ Continue from ${this.activeCheckpoint.meters}m (Watch Ad)`;
        } else {
          btnRevive.classList.add('hidden');
        }
      }
    }

    renderHUD() {
      if (this.state !== 'PLAYING' && this.state !== 'CRASHED_SLOWMO') return;

      // Fuel Bar
      const fuelPercent = Math.max(0, Math.min(100, (this.rover.fuel / this.rover.maxFuel) * 100));
      const fuelBar = document.getElementById('hudFuelBar');
      if (fuelBar) {
        fuelBar.style.width = `${fuelPercent}%`;
        fuelBar.className = fuelPercent < 25 ? 'fuel-bar warning' : 'fuel-bar';
      }

      const fuelText = document.getElementById('hudFuelText');
      if (fuelText) {
        fuelText.textContent = `${Math.ceil(this.rover.fuel)}s`;
      }

      // Distance
      const distText = document.getElementById('hudDistance');
      if (distText) {
        distText.textContent = this.currentLevel
          ? `${this.distanceMeters} / ${this.currentLevel.targetMeters} m`
          : `${this.distanceMeters} m`;
      }

      // Coins
      const coinsText = document.getElementById('hudCoins');
      if (coinsText) {
        coinsText.textContent = `★ ${this.runCoins}`;
      }

      // Speedometer
      const speedText = document.getElementById('hudSpeed');
      if (speedText) {
        speedText.textContent = `${Math.round(this.rover.speed)} km/h`;
      }

      // Draw Floating Stunt Texts in World Coordinates
      const ctx = this.renderer.ctx;
      for (const ft of this.floatingTexts) {
        ctx.save();
        // Project world to screen
        const screenX = (ft.x - this.renderer.cameraX) * this.renderer.zoom + this.canvas.width * 0.35;
        const screenY = (ft.y - this.renderer.cameraY) * this.renderer.zoom + this.canvas.height * 0.55;

        ctx.globalAlpha = Math.max(0, ft.alpha);
        ctx.fillStyle = ft.color;
        ctx.strokeStyle = '#000000';
        ctx.lineWidth = 3;
        ctx.font = 'bold 22px system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.strokeText(ft.text, screenX, screenY);
        ctx.fillText(ft.text, screenX, screenY);
        ctx.restore();
      }
    }
  }

  // Bootstrap game when DOM is loaded
  window.addEventListener('DOMContentLoaded', () => {
    window.gameInstance = new Game();
  });

  // Lets tests/bundle.test.js load the bundle in Node; no effect in the browser
  if (typeof module !== 'undefined') module.exports = { Rover, SaveManager };


})();
