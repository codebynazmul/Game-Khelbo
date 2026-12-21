(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  }
  if (root) {
    root.LevelHard = root.LevelHard || {};
    root.LevelHard.CHAPTERS = api.CHAPTERS;
    root.LevelHard.LEVELS = api.LEVELS;
    root.LevelHard.getChapterForLevel = api.getChapterForLevel;
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  const CHAPTERS = [
    {
      index: 0,
      code: '01',
      name: 'First Drop',
      range: [1, 10],
      description: 'Dodge moving diamonds, steer onto narrow ledges and link longer sequences of jumps.',
      palette: {
        skyTop: '#8f241c',
        skyMid: '#e05a26',
        skyBottom: '#ffb35c',
        sun: '#fff4cf',
        sunGlow: '#ffc478',
        skylineFar: '#eb7a42',
        skylineMid: '#943429',
        skylineNear: '#2a1219',
        terrainBody: '#16111c',
        terrainRim: '#fff4d2',
        windowLit: '#ffe8ad',
        hazard: '#ff4f28',
        hazardCore: '#fff2d6',
      },
    },
    {
      index: 1,
      code: '02',
      name: 'False Footing',
      range: [11, 20],
      description: 'React to proximity spikes as the warning before each extension gets shorter.',
      palette: {
        skyTop: '#310f24',
        skyMid: '#b52b45',
        skyBottom: '#ff7f6e',
        sun: '#ffe5d1',
        sunGlow: '#ff9b85',
        skylineFar: '#d14d61',
        skylineMid: '#6e1c34',
        skylineNear: '#240f1b',
        terrainBody: '#150f19',
        terrainRim: '#f5ded6',
        windowLit: '#ffcfab',
        hazard: '#ff4229',
        hazardCore: '#ffe0b5',
      },
    },
    {
      index: 2,
      code: '03',
      name: 'Crossfire',
      range: [21, 30],
      description: 'Time jumps between moving hazards and land safely between fixed spikes.',
      palette: {
        skyTop: '#0d2633',
        skyMid: '#1f6f78',
        skyBottom: '#78d5c7',
        sun: '#e2fff8',
        sunGlow: '#8ce8da',
        skylineFar: '#3ca3a0',
        skylineMid: '#1b4f5e',
        skylineNear: '#0e242e',
        terrainBody: '#0c161c',
        terrainRim: '#d9f2ee',
        windowLit: '#b8f7ec',
        hazard: '#ff5233',
        hazardCore: '#ffe3b3',
      },
    },
    {
      index: 3,
      code: '04',
      name: 'Split Second',
      range: [31, 40],
      description: 'Leave a collapsing tile as a moving hazard passes through the next jump.',
      palette: {
        skyTop: '#2b0d0b',
        skyMid: '#9e2618',
        skyBottom: '#ff7726',
        sun: '#ffefc2',
        sunGlow: '#ffa04d',
        skylineFar: '#cc4a25',
        skylineMid: '#691914',
        skylineNear: '#210b0b',
        terrainBody: '#140c0e',
        terrainRim: '#f7e0be',
        windowLit: '#ffd485',
        hazard: '#ff3b1f',
        hazardCore: '#fff0c4',
      },
    },
    {
      index: 4,
      code: '05',
      name: 'Shifting Ground',
      range: [41, 50],
      description: 'Catch moving platforms while the gaps between active spike cycles shrink.',
      palette: {
        skyTop: '#2e0b22',
        skyMid: '#8a183b',
        skyBottom: '#e04f64',
        sun: '#ffdbe0',
        sunGlow: '#f2798b',
        skylineFar: '#b83254',
        skylineMid: '#5c1229',
        skylineNear: '#1e0a14',
        terrainBody: '#130b12',
        terrainRim: '#f5d9df',
        windowLit: '#ffbac7',
        hazard: '#ff4824',
        hazardCore: '#ffe8bf',
      },
    },
    {
      index: 5,
      code: '06',
      name: 'Falling Line',
      range: [51, 60],
      description: 'Choose a landing before dropping through a route with increasingly narrow ledges.',
      palette: {
        skyTop: '#1c2b44',
        skyMid: '#4c6d9c',
        skyBottom: '#c9daf0',
        sun: '#ffffff',
        sunGlow: '#dceaff',
        skylineFar: '#7d9ac2',
        skylineMid: '#365078',
        skylineNear: '#182438',
        terrainBody: '#101520',
        terrainRim: '#eef3fa',
        windowLit: '#d8e9ff',
        hazard: '#ff4d2e',
        hazardCore: '#ffe2c2',
      },
    },
    {
      index: 6,
      code: '07',
      name: 'Lockstep',
      range: [61, 70],
      description: 'Pass several timed hazards during a shorter overlap between their safe intervals.',
      palette: {
        skyTop: '#122921',
        skyMid: '#356b4e',
        skyBottom: '#a7d68d',
        sun: '#f4ffdb',
        sunGlow: '#bfe89b',
        skylineFar: '#60996c',
        skylineMid: '#244a38',
        skylineNear: '#102119',
        terrainBody: '#0c1512',
        terrainRim: '#e3f2dc',
        windowLit: '#dcf7b5',
        hazard: '#ff4b2b',
        hazardCore: '#ffe8bd',
      },
    },
    {
      index: 7,
      code: '08',
      name: 'Chain Reaction',
      range: [71, 80],
      description: 'Trigger one trap on landing and reach the next platform before a second trap closes the route.',
      palette: {
        skyTop: '#361f2e',
        skyMid: '#a85a5e',
        skyBottom: '#f7c18d',
        sun: '#fff5de',
        sunGlow: '#ffd4a3',
        skylineFar: '#cc8374',
        skylineMid: '#6e3742',
        skylineNear: '#26141e',
        terrainBody: '#150f16',
        terrainRim: '#f7e6cf',
        windowLit: '#ffe1b5',
        hazard: '#ff4626',
        hazardCore: '#fff0c7',
      },
    },
    {
      index: 8,
      code: '09',
      name: 'No Margin',
      range: [81, 90],
      description: 'Link longer series of precision jumps with fewer places to stop between hazards.',
      palette: {
        skyTop: '#0b1838',
        skyMid: '#184b8a',
        skyBottom: '#5cc4ed',
        sun: '#e3f9ff',
        sunGlow: '#7ad8f5',
        skylineFar: '#2e7bb8',
        skylineMid: '#133261',
        skylineNear: '#09162e',
        terrainBody: '#090e1c',
        terrainRim: '#dbefff',
        windowLit: '#b0e8ff',
        hazard: '#ff4d2a',
        hazardCore: '#ffe5bd',
      },
    },
    {
      index: 9,
      code: '10',
      name: 'Final Run',
      range: [91, 100],
      description: 'Combine the earlier mechanics. Level 100 requires one continuous run through the final sequence.',
      palette: {
        skyTop: '#240f3b',
        skyMid: '#71267d',
        skyBottom: '#d95d89',
        sun: '#7ef2e2',
        sunGlow: '#a6fff0',
        skylineFar: '#46b5b0',
        skylineMid: '#4f1b5c',
        skylineNear: '#210f2e',
        terrainBody: '#150e1c',
        terrainRim: '#f5e2bd',
        windowLit: '#b3fff2',
        hazard: '#ff4824',
        hazardCore: '#ffe3b3',
      },
    },
  ];

  // Deterministic pseudo-random helper for repeatable variety
  function hash(n) {
    let x = (n * 2654435761) >>> 0;
    x = ((x ^ (x >>> 15)) * 2246822519) >>> 0;
    return (x ^ (x >>> 13)) >>> 0;
  }

  function pitSpikes(startX, endX, y) {
    const out = [];
    const w = endX - startX;
    if (w > 0) {
      out.push({ x: startX, y: y - 10, w, h: 10 });
    }
    return out;
  }

  function addFloorPit(platforms, spikes, startX, endX, pitY) {
    platforms.push({ x: startX, y: pitY, w: endX - startX, h: 360 - pitY });
    spikes.push(...pitSpikes(startX, endX, pitY));
  }

  // Exact Level 1 ("First Drop") layout matching SRS p.2 & p.4
  function buildLevel1() {
    return {
      id: 1,
      chapter: 0,
      name: 'First Drop',
      transition: null,
      spawn: { x: 24, y: 252 },
      platforms: [
        { x: 0, y: 266, w: 108, h: 94 },       // Starting ledge
        { x: 108, y: 312, w: 86, h: 48 },      // Pit floor 1
        { x: 194, y: 266, w: 16, h: 94 },      // First narrow landing (16 px)
        { x: 210, y: 312, w: 154, h: 48 },     // Pit floor 2
        { x: 364, y: 266, w: 16, h: 94 },      // Second narrow landing (16 px)
        { x: 380, y: 312, w: 66, h: 48 },      // Pit floor 3
        { x: 446, y: 248, w: 194, h: 112 },    // Exit plateau
      ],
      spikes: [
        { x: 108, y: 302, w: 86, h: 10 },
        { x: 210, y: 302, w: 154, h: 10 },
        { x: 380, y: 302, w: 66, h: 10 },
        // Two spike rows on the exit plateau with a safe landing pad between them
        { x: 466, y: 238, w: 28, h: 10 },
        { x: 526, y: 238, w: 28, h: 10 },
      ],
      proximitySpikes: [],
      crumblingTiles: [
        { x: 268, y: 252, w: 28, h: 10, warnMs: 150 },
      ],
      movingPlatforms: [],
      movingHazards: [
        { x1: 246, y1: 288, x2: 246, y2: 198, period: 2.3, phase: 0.15, size: 12 },
        { x1: 412, y1: 268, x2: 412, y2: 178, period: 2.1, phase: 0.65, size: 12 },
      ],
      timedHazards: [],
      exit: { x: 586, y: 220, w: 22, h: 28 },
    };
  }

  // Chapter 1 (2-10): First Drop — narrow ledges, moving diamonds, crumbling tile chains
  function buildCh1(id, s) {
    // s = 1..9 (level 2..10)
    const platforms = [];
    const spikes = [];
    const crumblingTiles = [];
    const movingHazards = [];
    const yBase = 264 - (s % 2) * 8;
    const ledgeW = Math.max(12, 24 - s); // narrows from 23px to 15px (and 12px on 10)
    const startW = 68;
    platforms.push({ x: 0, y: yBase, w: startW, h: 360 - yBase });

    let curX = startW;
    let curY = yBase;
    const count = 4 + (s >= 4 ? 1 : 0) + (s >= 8 ? 1 : 0);
    for (let i = 0; i < count; i++) {
      const gap = 46 + (i % 2) * 14 + Math.min(18, s * 2);
      const dy = i % 2 === 0 ? -10 - (s % 3) * 4 : 12 + (s % 2) * 4;
      const nextY = Math.max(186, Math.min(276, curY + dy));
      const pitY = 316;
      addFloorPit(platforms, spikes, curX, curX + gap, pitY);
      if (i === 1 || (s >= 5 && i === 3) || (s >= 8 && i === 2)) {
        const mhX = curX + Math.round(gap / 2);
        movingHazards.push({
          x1: mhX,
          y1: nextY + 28,
          x2: mhX,
          y2: nextY - 62,
          period: Math.max(1.35, 2.3 - s * 0.08),
          phase: ((i * 0.37 + s * 0.13) % 1),
          size: 12,
        });
      }
      const nextX = curX + gap;
      const isCrumble = (i === 2 && s >= 2) || (i === 4 && s >= 6);
      if (isCrumble) {
        const cw = Math.max(20, 30 - s);
        crumblingTiles.push({
          x: nextX,
          y: nextY,
          w: cw,
          h: 10,
          warnMs: Math.max(115, 200 - s * 8),
        });
        addFloorPit(platforms, spikes, nextX, nextX + cw, pitY);
        curX = nextX + cw;
      } else {
        const w = i === count - 1 ? 10 : ledgeW;
        const actualW = Math.max(12, w);
        platforms.push({ x: nextX, y: nextY, w: actualW, h: 360 - nextY });
        curX = nextX + actualW;
      }
      curY = nextY;
    }

    const exitGap = 44 + Math.min(18, s * 2);
    const exitY = Math.max(200, Math.min(262, curY - 4));
    addFloorPit(platforms, spikes, curX, curX + exitGap, 316);
    const exitPlatX = curX + exitGap;
    const exitPlatW = Math.max(66, 640 - exitPlatX);
    platforms.push({ x: exitPlatX, y: exitY, w: exitPlatW, h: 360 - exitY });
    if (exitPlatW > 95) {
      spikes.push({ x: exitPlatX + 18, y: exitY - 10, w: 20, h: 10 });
    }
    const exitX = Math.min(606, exitPlatX + exitPlatW - 36);

    return {
      id,
      chapter: 0,
      name: `First Drop ${id}`,
      transition: {
        demand: 'Narrower landing width and faster moving diamond',
        prevValue: `${Math.max(12, 24 - (s - 1))} px`,
        value: `${ledgeW} px / ${Math.max(1.35, 2.3 - s * 0.08).toFixed(2)} s`,
      },
      spawn: { x: 20, y: yBase - 14 },
      platforms,
      spikes,
      proximitySpikes: [],
      crumblingTiles,
      movingPlatforms: [],
      movingHazards,
      timedHazards: [],
      exit: { x: exitX, y: exitY - 28, w: 22, h: 28 },
    };
  }

  // Chapter 2 (11-20): False Footing — proximity spikes with shrinking warning
  function buildCh2(id, s) {
    // s = 0..9
    const warnMs = Math.max(160, 420 - s * 26);
    const activeMs = 700 + s * 40;
    const platforms = [];
    const spikes = [];
    const proximitySpikes = [];
    const yBase = 258;
    const startW = 64;
    platforms.push({ x: 0, y: yBase, w: startW, h: 360 - yBase });

    let curX = startW;
    let curY = yBase;
    const segs = 4 + (s >= 4 ? 1 : 0);
    for (let i = 0; i < segs; i++) {
      const gap = 42 + (i % 2) * 14 + Math.min(14, s);
      const nextY = Math.max(200, Math.min(272, curY + (i % 2 === 0 ? -12 : 12)));
      addFloorPit(platforms, spikes, curX, curX + gap, 318);
      const px = curX + gap;
      const pw = Math.max(54, 72 - s * 1.5);
      platforms.push({ x: px, y: nextY, w: Math.round(pw), h: 360 - nextY });
      // Place proximity spike patch inside the platform
      const sw = Math.min(34, Math.round(pw - 24));
      const sx = px + Math.round((pw - sw) / 2);
      proximitySpikes.push({
        x: sx,
        y: nextY - 10,
        w: sw,
        h: 10,
        triggerX: sx - 24,
        triggerY: nextY - 48,
        triggerW: sw + 48,
        triggerH: 52,
        warnMs,
        activeMs,
      });
      curX = px + Math.round(pw);
      curY = nextY;
    }

    const exitGap = 44;
    addFloorPit(platforms, spikes, curX, curX + exitGap, 318);
    const exX = curX + exitGap;
    const exW = Math.max(62, 640 - exX);
    platforms.push({ x: exX, y: 244, w: exW, h: 116 });
    return {
      id,
      chapter: 1,
      name: `False Footing ${id - 10}`,
      transition: {
        demand: 'Shorter proximity spike warning',
        prevValue: s === 0 ? 'No proximity spikes' : `${Math.max(160, 420 - (s - 1) * 26)} ms`,
        value: `${warnMs} ms`,
      },
      spawn: { x: 18, y: yBase - 14 },
      platforms,
      spikes,
      proximitySpikes,
      crumblingTiles: [],
      movingPlatforms: [],
      movingHazards: [],
      timedHazards: [],
      exit: { x: Math.min(606, exX + exW - 34), y: 216, w: 22, h: 28 },
    };
  }

  // Chapter 3 (21-30): Crossfire — moving hazards + fixed spikes between narrow pads
  function buildCh3(id, s) {
    const period = Math.max(1.2, 2.25 - s * 0.1);
    const platforms = [];
    const spikes = [];
    const movingHazards = [];
    const yBase = 256;
    platforms.push({ x: 0, y: yBase, w: 62, h: 360 - yBase });
    let curX = 62;
    let curY = yBase;
    const count = 4 + (s >= 5 ? 1 : 0);
    for (let i = 0; i < count; i++) {
      const gap = 50 + (i % 2) * 14;
      const nextY = Math.max(198, Math.min(272, curY + (i % 2 === 0 ? -16 : 16)));
      addFloorPit(platforms, spikes, curX, curX + gap, 318);
      // Alternating vertical & horizontal moving hazards
      if (i % 2 === 0) {
        movingHazards.push({
          x1: curX + Math.round(gap / 2),
          y1: nextY + 34,
          x2: curX + Math.round(gap / 2),
          y2: nextY - 64,
          period,
          phase: (i * 0.25 + s * 0.09) % 1,
          size: 12,
        });
      } else {
        movingHazards.push({
          x1: curX + 4,
          y1: nextY - 26,
          x2: curX + gap - 4,
          y2: nextY - 26,
          period: period * 1.1,
          phase: (i * 0.31 + s * 0.11) % 1,
          size: 12,
        });
      }
      const px = curX + gap;
      const pw = Math.max(40, 56 - s);
      platforms.push({ x: px, y: nextY, w: pw, h: 360 - nextY });
      if (i % 2 === 1 && pw >= 44) {
        spikes.push({ x: px + Math.round(pw / 2) - 8, y: nextY - 10, w: 16, h: 10 });
      }
      curX = px + pw;
      curY = nextY;
    }
    const exGap = 46;
    addFloorPit(platforms, spikes, curX, curX + exGap, 318);
    const exX = curX + exGap;
    const exW = Math.max(60, 640 - exX);
    platforms.push({ x: exX, y: 244, w: exW, h: 116 });
    return {
      id,
      chapter: 2,
      name: `Crossfire ${id - 20}`,
      transition: {
        demand: 'Faster moving hazards between fixed spike pads',
        prevValue: s === 0 ? 'Single-axis diamonds' : `${Math.max(1.2, 2.25 - (s - 1) * 0.1).toFixed(2)} s period`,
        value: `${period.toFixed(2)} s period`,
      },
      spawn: { x: 18, y: yBase - 14 },
      platforms,
      spikes,
      proximitySpikes: [],
      crumblingTiles: [],
      movingPlatforms: [],
      movingHazards,
      timedHazards: [],
      exit: { x: Math.min(606, exX + exW - 34), y: 216, w: 22, h: 28 },
    };
  }

  // Chapter 4 (31-40): Split Second — crumbling tiles + moving hazards through the jump
  function buildCh4(id, s) {
    const warnMs = Math.max(115, 195 - s * 8);
    const period = Math.max(1.25, 2.15 - s * 0.08);
    const platforms = [];
    const spikes = [];
    const crumblingTiles = [];
    const movingHazards = [];
    const yBase = 258;
    platforms.push({ x: 0, y: yBase, w: 60, h: 360 - yBase });
    let curX = 60;
    let curY = yBase;
    const count = 4 + (s >= 4 ? 1 : 0);
    for (let i = 0; i < count; i++) {
      const gap = 46 + (i % 2) * 12;
      const nextY = Math.max(198, Math.min(268, curY + (i % 2 === 0 ? -12 : 12)));
      addFloorPit(platforms, spikes, curX, curX + gap, 320);
      if (i > 0) {
        movingHazards.push({
          x1: curX + Math.round(gap / 2),
          y1: nextY + 26,
          x2: curX + Math.round(gap / 2),
          y2: nextY - 64,
          period,
          phase: ((i * 0.29 + s * 0.14) % 1),
          size: 12,
        });
      }
      const tx = curX + gap;
      const tw = Math.max(22, 34 - s);
      crumblingTiles.push({ x: tx, y: nextY, w: tw, h: 10, warnMs });
      addFloorPit(platforms, spikes, tx, tx + tw, 320);
      curX = tx + tw;
      curY = nextY;
    }
    const exGap = 48;
    addFloorPit(platforms, spikes, curX, curX + exGap, 320);
    const exX = curX + exGap;
    const exW = Math.max(64, 640 - exX);
    platforms.push({ x: exX, y: 242, w: exW, h: 118 });
    return {
      id,
      chapter: 3,
      name: `Split Second ${id - 30}`,
      transition: {
        demand: 'Shorter crumbling tile countdown with moving hazard',
        prevValue: s === 0 ? '150 ms isolated tile' : `${Math.max(115, 195 - (s - 1) * 8)} ms`,
        value: `${warnMs} ms`,
      },
      spawn: { x: 18, y: yBase - 14 },
      platforms,
      spikes,
      proximitySpikes: [],
      crumblingTiles,
      movingPlatforms: [],
      movingHazards,
      timedHazards: [],
      exit: { x: Math.min(606, exX + exW - 34), y: 214, w: 22, h: 28 },
    };
  }

  // Chapter 5 (41-50): Shifting Ground — moving platforms + timed hazards
  function buildCh5(id, s) {
    const mpPeriod = Math.max(1.5, 2.8 - s * 0.12);
    const safeMs = Math.max(700, 1250 - s * 55);
    const platforms = [];
    const spikes = [];
    const movingPlatforms = [];
    const timedHazards = [];
    const yBase = 256;
    platforms.push({ x: 0, y: yBase, w: 68, h: 360 - yBase });
    addFloorPit(platforms, spikes, 68, 560, 322);

    movingPlatforms.push({
      x1: 116,
      y1: 256,
      x2: 182,
      y2: 256,
      w: Math.max(30, 42 - s),
      h: 10,
      period: mpPeriod,
      phase: 0,
    });
    platforms.push({ x: 248, y: 242, w: 46, h: 118 });
    timedHazards.push({
      x: 263,
      y: 214,
      w: 16,
      h: 28,
      safeMs,
      warnMs: 420,
      activeMs: 520,
      phase: (s * 0.12) % 1,
    });
    movingPlatforms.push({
      x1: 336,
      y1: 256,
      x2: 336,
      y2: 212,
      w: Math.max(28, 40 - s),
      h: 10,
      period: mpPeriod * 1.1,
      phase: 0.35,
    });
    movingPlatforms.push({
      x1: 426,
      y1: 232,
      x2: 492,
      y2: 232,
      w: Math.max(28, 40 - s),
      h: 10,
      period: mpPeriod * 0.95,
      phase: 0.65,
    });
    if (s >= 4) {
      timedHazards.push({
        x: 454,
        y: 204,
        w: 14,
        h: 28,
        safeMs,
        warnMs: 400,
        activeMs: 520,
        phase: 0.45,
      });
    }
    platforms.push({ x: 560, y: 228, w: 80, h: 132 });
    return {
      id,
      chapter: 4,
      name: `Shifting Ground ${id - 40}`,
      transition: {
        demand: 'Faster moving platforms and shorter safe spike gap',
        prevValue: s === 0 ? 'Static ledges' : `${Math.max(700, 1250 - (s - 1) * 55)} ms safe`,
        value: `${safeMs} ms safe`,
      },
      spawn: { x: 20, y: yBase - 14 },
      platforms,
      spikes,
      proximitySpikes: [],
      crumblingTiles: [],
      movingPlatforms,
      movingHazards: [],
      timedHazards,
      exit: { x: 602, y: 200, w: 22, h: 28 },
    };
  }

  // Chapter 6 (51-60): Falling Line — descending narrow ledges with precision choices
  function buildCh6(id, s) {
    const ledgeW = Math.max(14, 28 - s);
    const platforms = [];
    const spikes = [];
    const movingHazards = [];
    platforms.push({ x: 0, y: 108, w: 74, h: 252 });
    addFloorPit(platforms, spikes, 74, 560, 336);

    let curX = 74;
    let curY = 108;
    const steps = 6;
    for (let i = 0; i < steps; i++) {
      const gap = 52 + (i % 2) * 14;
      const drop = 26 + ((i + s) % 2) * 10;
      const nextX = curX + gap;
      const nextY = Math.min(286, curY + drop);
      const w = Math.max(14, ledgeW + (i === 0 ? 4 : 0));
      platforms.push({ x: nextX, y: nextY, w, h: 14 });
      if (i >= 2 && (i + s) % 2 === 0) {
        movingHazards.push({
          x1: nextX - 24,
          y1: nextY - 26,
          x2: nextX + 24,
          y2: nextY - 26,
          period: Math.max(1.3, 2.1 - s * 0.07),
          phase: (i * 0.27) % 1,
          size: 12,
        });
      }
      curX = nextX + w;
      curY = nextY;
    }
    platforms.push({ x: 560, y: 274, w: 80, h: 86 });
    return {
      id,
      chapter: 5,
      name: `Falling Line ${id - 50}`,
      transition: {
        demand: 'Narrower descending catch ledges',
        prevValue: s === 0 ? 'Level route' : `${Math.max(14, 28 - (s - 1))} px`,
        value: `${ledgeW} px`,
      },
      spawn: { x: 20, y: 94 },
      platforms,
      spikes,
      proximitySpikes: [],
      crumblingTiles: [],
      movingPlatforms: [],
      movingHazards,
      timedHazards: [],
      exit: { x: 602, y: 246, w: 22, h: 28 },
    };
  }

  // Chapter 7 (61-70): Lockstep — multiple timed hazards with shrinking safe overlap
  function buildCh7(id, s) {
    const safeMs = Math.max(620, 1200 - s * 55);
    const warnMs = Math.max(300, 480 - s * 15);
    const activeMs = 520 + s * 25;
    const platforms = [];
    const spikes = [];
    const timedHazards = [];
    const yBase = 256;
    platforms.push({ x: 0, y: yBase, w: 64, h: 360 - yBase });
    addFloorPit(platforms, spikes, 64, 576, 320);

    const gates = 4 + (s >= 5 ? 1 : 0);
    const spacing = Math.floor(470 / gates);
    for (let i = 0; i < gates; i++) {
      const px = 98 + i * spacing;
      platforms.push({ x: px, y: 246 - (i % 2) * 14, w: 54, h: 360 - (246 - (i % 2) * 14) });
      timedHazards.push({
        x: px + 19,
        y: 246 - (i % 2) * 14 - 32,
        w: 16,
        h: 32,
        safeMs,
        warnMs,
        activeMs,
        phase: (i * 0.14 + s * 0.08) % 1,
      });
    }
    platforms.push({ x: 576, y: 240, w: 64, h: 120 });
    return {
      id,
      chapter: 6,
      name: `Lockstep ${id - 60}`,
      transition: {
        demand: 'Shorter safe overlap across timed gates',
        prevValue: s === 0 ? 'Unpaired hazards' : `${Math.max(620, 1200 - (s - 1) * 55)} ms`,
        value: `${safeMs} ms`,
      },
      spawn: { x: 18, y: yBase - 14 },
      platforms,
      spikes,
      proximitySpikes: [],
      crumblingTiles: [],
      movingPlatforms: [],
      movingHazards: [],
      timedHazards,
      exit: { x: 604, y: 212, w: 22, h: 28 },
    };
  }

  // Chapter 8 (71-80): Chain Reaction — crumbling tile + proximity spike combos
  function buildCh8(id, s) {
    const proxWarn = Math.max(180, 380 - s * 20);
    const crumbleWarn = Math.max(120, 185 - s * 6);
    const platforms = [];
    const spikes = [];
    const proximitySpikes = [];
    const crumblingTiles = [];
    const yBase = 258;
    platforms.push({ x: 0, y: yBase, w: 64, h: 360 - yBase });

    let curX = 64;
    let curY = yBase;
    for (let i = 0; i < 4; i++) {
      const gap = 46 + (i % 2) * 10;
      const nextY = curY + (i % 2 === 0 ? -12 : 12);
      addFloorPit(platforms, spikes, curX, curX + gap, 320);
      const x1 = curX + gap;
      if (i % 2 === 0) {
        crumblingTiles.push({ x: x1, y: nextY, w: 32, h: 10, warnMs: crumbleWarn });
        addFloorPit(platforms, spikes, x1, x1 + 32, 320);
        curX = x1 + 32;
      } else {
        platforms.push({ x: x1, y: nextY, w: 64, h: 360 - nextY });
        proximitySpikes.push({
          x: x1 + 18,
          y: nextY - 10,
          w: 28,
          h: 10,
          triggerX: x1 - 12,
          triggerY: nextY - 46,
          triggerW: 72,
          triggerH: 50,
          warnMs: proxWarn,
          activeMs: 750,
        });
        curX = x1 + 64;
      }
      curY = nextY;
    }
    const exGap = 44;
    addFloorPit(platforms, spikes, curX, curX + exGap, 320);
    const exX = curX + exGap;
    const exW = Math.max(66, 640 - exX);
    platforms.push({ x: exX, y: 242, w: exW, h: 118 });
    return {
      id,
      chapter: 7,
      name: `Chain Reaction ${id - 70}`,
      transition: {
        demand: 'Tighter crumble-to-proximity chain window',
        prevValue: s === 0 ? 'Isolated triggers' : `${Math.max(180, 380 - (s - 1) * 20)} ms`,
        value: `${proxWarn} ms / ${crumbleWarn} ms`,
      },
      spawn: { x: 18, y: yBase - 14 },
      platforms,
      spikes,
      proximitySpikes,
      crumblingTiles,
      movingPlatforms: [],
      movingHazards: [],
      timedHazards: [],
      exit: { x: Math.min(606, exX + exW - 34), y: 214, w: 22, h: 28 },
    };
  }

  // Chapter 9 (81-90): No Margin — uninterrupted narrow precision jumps
  function buildCh9(id, s) {
    const ledgeW = Math.max(12, 20 - Math.floor(s * 0.8));
    const platforms = [];
    const spikes = [];
    const movingHazards = [];
    const yBase = 264;
    platforms.push({ x: 0, y: yBase, w: 56, h: 360 - yBase });
    let curX = 56;
    let curY = yBase;
    const hops = 6 + (s >= 6 ? 1 : 0);
    for (let i = 0; i < hops; i++) {
      const gap = 52 + ((i + s) % 2) * 12;
      const nextY = Math.max(188, Math.min(272, curY + (i % 2 === 0 ? -18 : 16)));
      addFloorPit(platforms, spikes, curX, curX + gap, 322);
      if (i % 2 === 1) {
        movingHazards.push({
          x1: curX + Math.round(gap / 2),
          y1: nextY + 26,
          x2: curX + Math.round(gap / 2),
          y2: nextY - 62,
          period: Math.max(1.25, 1.95 - s * 0.06),
          phase: ((i * 0.22 + s * 0.15) % 1),
          size: 12,
        });
      }
      const lx = curX + gap;
      platforms.push({ x: lx, y: nextY, w: ledgeW, h: 360 - nextY });
      curX = lx + ledgeW;
      curY = nextY;
    }
    const exGap = 46;
    addFloorPit(platforms, spikes, curX, curX + exGap, 322);
    const exX = curX + exGap;
    const exW = Math.max(58, 640 - exX);
    platforms.push({ x: exX, y: 244, w: exW, h: 116 });
    return {
      id,
      chapter: 8,
      name: `No Margin ${id - 80}`,
      transition: {
        demand: 'More consecutive narrow hops with fewer rest pads',
        prevValue: s === 0 ? 'Wide chain pads' : `${Math.max(12, 20 - Math.floor((s - 1) * 0.8))} px`,
        value: `${ledgeW} px (${hops} hops)`,
      },
      spawn: { x: 16, y: yBase - 14 },
      platforms,
      spikes,
      proximitySpikes: [],
      crumblingTiles: [],
      movingPlatforms: [],
      movingHazards,
      timedHazards: [],
      exit: { x: Math.min(606, exX + exW - 32), y: 216, w: 22, h: 28 },
    };
  }

  // Chapter 10 (91-100): Final Run — combines every mechanic; Level 100 is the finale
  function buildCh10(id, s) {
    const isFinale = id === 100;
    const speedScale = Math.max(1.15, 1.9 - s * 0.075);
    const platforms = [];
    const spikes = [];
    const proximitySpikes = [];
    const crumblingTiles = [];
    const movingPlatforms = [];
    const movingHazards = [];
    const timedHazards = [];

    platforms.push({ x: 0, y: 264, w: 58, h: 96 });
    addFloorPit(platforms, spikes, 58, 566, 324);

    // 1. Narrow jump past moving diamond
    movingHazards.push({
      x1: 92,
      y1: 274,
      x2: 92,
      y2: 186,
      period: speedScale,
      phase: 0.2,
      size: 12,
    });
    platforms.push({ x: 122, y: 250, w: Math.max(14, 24 - s), h: 110 });

    // 2. Crumbling tile
    crumblingTiles.push({ x: 192, y: 238, w: 28, h: 10, warnMs: Math.max(115, 175 - s * 6) });

    // 3. Pad with proximity spikes
    platforms.push({ x: 266, y: 250, w: 58, h: 110 });
    proximitySpikes.push({
      x: 282,
      y: 240,
      w: 26,
      h: 10,
      triggerX: 254,
      triggerY: 204,
      triggerW: 72,
      triggerH: 50,
      warnMs: Math.max(170, 320 - s * 15),
      activeMs: 750,
    });

    // 4. Moving platform carrying under a timed hazard
    movingPlatforms.push({
      x1: 368,
      y1: 248,
      x2: 432,
      y2: 248,
      w: Math.max(28, 38 - s),
      h: 10,
      period: Math.max(1.5, 2.35 - s * 0.08),
      phase: 0.1,
    });
    timedHazards.push({
      x: 416,
      y: 204,
      w: 16,
      h: 30,
      safeMs: Math.max(680, 1150 - s * 45),
      warnMs: 360,
      activeMs: 520,
      phase: (s * 0.1) % 1,
    });

    // 5. Final narrow ledge or crumbling hop to gate
    if (isFinale) {
      crumblingTiles.push({ x: 502, y: 234, w: 22, h: 10, warnMs: 120 });
      movingHazards.push({
        x1: 546,
        y1: 252,
        x2: 546,
        y2: 168,
        period: 1.35,
        phase: 0.55,
        size: 12,
      });
    } else {
      platforms.push({ x: 500, y: 236, w: Math.max(14, 24 - s), h: 124 });
    }

    platforms.push({ x: 566, y: 228, w: 74, h: 132 });
    return {
      id,
      chapter: 9,
      name: isFinale ? 'Final Run' : `Final Run ${id - 90}`,
      transition: {
        demand: isFinale
          ? 'Continuous combined run ending in crumble + diamond finale'
          : 'Combined hazards with faster cycle speeds',
        prevValue: s === 0 ? 'Single-chapter focus' : `${Math.max(1.15, 1.9 - (s - 1) * 0.075).toFixed(2)} s cycle`,
        value: `${speedScale.toFixed(2)} s cycle`,
      },
      spawn: { x: 18, y: 250 },
      platforms,
      spikes,
      proximitySpikes,
      crumblingTiles,
      movingPlatforms,
      movingHazards,
      timedHazards,
      exit: { x: 602, y: 200, w: 22, h: 28 },
    };
  }

  function buildAllLevels() {
    const levels = [];
    for (let id = 1; id <= 100; id++) {
      if (id === 1) {
        levels.push(buildLevel1());
      } else if (id <= 10) {
        levels.push(buildCh1(id, id - 1));
      } else if (id <= 20) {
        levels.push(buildCh2(id, id - 11));
      } else if (id <= 30) {
        levels.push(buildCh3(id, id - 21));
      } else if (id <= 40) {
        levels.push(buildCh4(id, id - 31));
      } else if (id <= 50) {
        levels.push(buildCh5(id, id - 41));
      } else if (id <= 60) {
        levels.push(buildCh6(id, id - 51));
      } else if (id <= 70) {
        levels.push(buildCh7(id, id - 61));
      } else if (id <= 80) {
        levels.push(buildCh8(id, id - 71));
      } else if (id <= 90) {
        levels.push(buildCh9(id, id - 81));
      } else {
        levels.push(buildCh10(id, id - 91));
      }
    }
    return levels;
  }

  const LEVELS = buildAllLevels();

  function getChapterForLevel(levelId) {
    const idx = Math.max(0, Math.min(9, Math.floor((levelId - 1) / 10)));
    return CHAPTERS[idx];
  }

  return { CHAPTERS, LEVELS, getChapterForLevel };
});
