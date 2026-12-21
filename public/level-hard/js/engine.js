(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  }
  if (root) {
    root.LevelHard = root.LevelHard || {};
    Object.assign(root.LevelHard, api);
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  const LOGICAL_W = 640;
  const LOGICAL_H = 360;
  const FIXED_DT = 1 / 240;
  const SPEED = 150;
  const JUMP_VEL = -294;
  const GRAVITY = 840;
  const RUNNER_W = 10;
  const RUNNER_H = 14;
  const DEATH_DELAY_TICKS = 53; // ~221 ms, well under the 500 ms NFR-02 budget
  const SCARF_LEN = 5;

  function aabbOverlap(ax, ay, aw, ah, bx, by, bw, bh) {
    return ax < bx + bw && ax + aw > bx && ay < by + bh && ay + ah > by;
  }

  function pingPongPos(obj, timeSec) {
    const period = obj.period !== undefined ? obj.period : 2.0;
    const phase = obj.phase !== undefined ? obj.phase : 0;
    const u = ((timeSec / period) + phase) % 1;
    const frac = u < 0 ? u + 1 : u;
    const t = frac <= 0.5 ? frac * 2 : (1 - frac) * 2;
    return {
      x: obj.x1 + (obj.x2 - obj.x1) * t,
      y: obj.y1 + (obj.y2 - obj.y1) * t,
    };
  }

  function timedHazardState(obj, timeSec) {
    const safeSec = (obj.safeMs !== undefined ? obj.safeMs : 1000) / 1000;
    const warnSec = (obj.warnMs !== undefined ? obj.warnMs : 500) / 1000;
    const activeSec = (obj.activeMs !== undefined ? obj.activeMs : 700) / 1000;
    const total = safeSec + warnSec + activeSec;
    if (total <= 0) return 'active';
    const phaseOffset = ((obj.phase || 0) % 1 + 1) % 1;
    const t = ((timeSec + phaseOffset * total) % total + total) % total;
    if (t < safeSec) return 'safe';
    if (t < safeSec + warnSec) return 'warning';
    return 'active';
  }

  function createEngine(levelData, callbacks) {
    const emit = (callbacks && callbacks.onEvent) || function () {};
    let pausedFrom = 'playing';

    const state = {
      level: null,
      tick: 0,
      attemptTicks: 0,
      accumulator: 0,
      deaths: 0,
      status: 'playing', // 'playing' | 'dying' | 'paused' | 'cleared'
      deathTimerTicks: 0,
      requireJumpRelease: false,
      standingPlatformIdx: -1,
      input: { left: false, right: false, jump: false },
      runner: {
        x: 0,
        y: 0,
        prevX: 0,
        prevY: 0,
        vx: 0,
        vy: 0,
        onGround: false,
        facing: 1,
        animTime: 0,
        scarf: [],
      },
      crumbleStates: [],
      proxStates: [],
      movingPlatforms: [],
      movingHazards: [],
      timedHazards: [],
      particles: [],
      worldTime: 0,
    };

    function initScarf(x, y) {
      const arr = [];
      for (let i = 0; i < SCARF_LEN; i++) {
        const sx = x - i * 3;
        const sy = y + 4;
        arr.push({ x: sx, y: sy, prevX: sx, prevY: sy });
      }
      return arr;
    }

    function spawnParticles(cx, cy, count, color, speedMin, speedMax, lifeMin, lifeMax, grav) {
      for (let i = 0; i < count; i++) {
        const ang = (Math.PI * 2 * i) / count + ((state.tick + i * 17) % 11) * 0.09;
        const spd = speedMin + (((i * 37 + state.attemptTicks * 13) % 100) / 100) * (speedMax - speedMin);
        const life = lifeMin + (((i * 53 + state.attemptTicks * 7) % 100) / 100) * (lifeMax - lifeMin);
        state.particles.push({
          x: cx,
          y: cy,
          prevX: cx,
          prevY: cy,
          vx: Math.cos(ang) * spd,
          vy: Math.sin(ang) * spd - (grav > 0 ? 25 : 0),
          life,
          maxLife: life,
          color,
          size: i % 3 === 0 ? 3 : 2,
          grav,
        });
      }
    }

    function resetDynamicObjects() {
      const lvl = state.level;
      state.crumbleStates = (lvl.crumblingTiles || []).map((t) => ({
        ...t,
        state: 'intact', // 'intact' | 'shaking' | 'gone'
        timer: 0,
        shakeOffset: 0,
      }));
      state.proxStates = (lvl.proximitySpikes || []).map((p) => ({
        ...p,
        state: 'idle', // 'idle' | 'warning' | 'active'
        timer: 0,
      }));
      state.movingPlatforms = (lvl.movingPlatforms || []).map((mp) => {
        const pos = pingPongPos(mp, 0);
        return { ...mp, x: pos.x, y: pos.y, prevX: pos.x, prevY: pos.y, dx: 0, dy: 0 };
      });
      state.movingHazards = (lvl.movingHazards || []).map((mh) => {
        const pos = pingPongPos(mh, 0);
        return { ...mh, x: pos.x, y: pos.y, prevX: pos.x, prevY: pos.y };
      });
      state.timedHazards = (lvl.timedHazards || []).map((th) => ({
        ...th,
        state: timedHazardState(th, 0),
      }));
    }

    function resetAttempt(keepDeaths, preserveAccumulator) {
      if (!state.level) return;
      if (!keepDeaths) state.deaths = 0;
      state.attemptTicks = 0;
      if (!preserveAccumulator) state.accumulator = 0;
      state.deathTimerTicks = 0;
      state.status = 'playing';
      pausedFrom = 'playing';
      state.standingPlatformIdx = -1;
      state.requireJumpRelease = !!state.input.jump;
      state.particles = [];

      const sp = state.level.spawn;
      state.runner.x = sp.x;
      state.runner.y = sp.y;
      state.runner.prevX = sp.x;
      state.runner.prevY = sp.y;
      state.runner.vx = 0;
      state.runner.vy = 0;
      state.runner.onGround = false;
      state.runner.facing = 1;
      state.runner.animTime = 0;
      state.runner.scarf = initScarf(sp.x, sp.y);

      resetDynamicObjects();
    }

    function enterLevel(levelData) {
      state.level = levelData;
      resetAttempt(false);
    }

    function restartByKey() {
      if (!state.level) return;
      if (state.status === 'playing' || state.status === 'dying' || state.status === 'paused') {
        resetAttempt(true);
        emit('restart');
      }
    }

    function setInput(partial) {
      if ('left' in partial) state.input.left = !!partial.left;
      if ('right' in partial) state.input.right = !!partial.right;
      if ('jump' in partial) {
        const nextJump = !!partial.jump;
        if (!nextJump) state.requireJumpRelease = false;
        state.input.jump = nextJump;
      }
    }

    function clearInputs() {
      state.input.left = false;
      state.input.right = false;
      state.input.jump = false;
      state.requireJumpRelease = false;
    }

    function pause(shouldClearKeys) {
      if (shouldClearKeys) clearInputs();
      if (state.status === 'playing' || state.status === 'dying') {
        pausedFrom = state.status;
        state.status = 'paused';
        emit('pause');
      }
    }

    function resume() {
      if (state.status === 'paused') {
        state.status = pausedFrom;
        state.accumulator = 0;
        emit('resume');
      }
    }

    function togglePause() {
      if (state.status === 'paused') {
        resume();
      } else if (state.status === 'playing' || state.status === 'dying') {
        pause(false);
      }
    }

    function collectSolidRects() {
      const solids = [];
      const plats = state.level.platforms || [];
      for (let i = 0; i < plats.length; i++) {
        const p = plats[i];
        solids.push({ x: p.x, y: p.y, w: p.w, h: p.h, kind: 'platform', idx: i });
      }
      for (let i = 0; i < state.crumbleStates.length; i++) {
        const c = state.crumbleStates[i];
        if (c.state !== 'gone') {
          solids.push({ x: c.x, y: c.y, w: c.w, h: c.h, kind: 'crumble', idx: i });
        }
      }
      for (let i = 0; i < state.movingPlatforms.length; i++) {
        const mp = state.movingPlatforms[i];
        solids.push({ x: mp.x, y: mp.y, w: mp.w, h: mp.h, kind: 'moving', idx: i });
      }
      return solids;
    }

    function updateParticles(dt) {
      for (let i = state.particles.length - 1; i >= 0; i--) {
        const pt = state.particles[i];
        pt.life -= dt;
        if (pt.life <= 0) {
          state.particles.splice(i, 1);
          continue;
        }
        pt.prevX = pt.x;
        pt.prevY = pt.y;
        pt.vy += (pt.grav || 0) * dt;
        pt.x += pt.vx * dt;
        pt.y += pt.vy * dt;
      }
    }

    function updateScarf(dt) {
      const r = state.runner;
      const headX = r.x + RUNNER_W / 2 - r.facing * 2;
      const headY = r.y + 4;
      const scarf = r.scarf;
      if (scarf.length === 0) return;
      scarf[0].prevX = scarf[0].x;
      scarf[0].prevY = scarf[0].y;
      scarf[0].x = headX;
      scarf[0].y = headY;
      for (let i = 1; i < scarf.length; i++) {
        const prev = scarf[i - 1];
        const cur = scarf[i];
        cur.prevX = cur.x;
        cur.prevY = cur.y;
        const targetX = prev.x - r.facing * 3 - r.vx * 0.012;
        const targetY = prev.y + Math.sin(state.worldTime * 12 + i * 1.1) * 0.9;
        cur.x += (targetX - cur.x) * Math.min(1, dt * 28);
        cur.y += (targetY - cur.y) * Math.min(1, dt * 24);
      }
    }

    function triggerDeath() {
      state.deaths += 1;
      state.status = 'dying';
      state.deathTimerTicks = DEATH_DELAY_TICKS;
      spawnParticles(
        state.runner.x + RUNNER_W / 2,
        state.runner.y + RUNNER_H / 2,
        14,
        '#ff5733',
        40,
        140,
        0.16,
        0.34,
        360
      );
      emit('death');
    }

    function checkHazards() {
      const r = state.runner;
      if (r.y > LOGICAL_H + 16) return true;

      // Slightly forgiving inner hitbox inside visual spike triangles
      const spikes = state.level.spikes || [];
      for (let i = 0; i < spikes.length; i++) {
        const s = spikes[i];
        if (aabbOverlap(r.x + 1, r.y + 1, RUNNER_W - 2, RUNNER_H - 1, s.x + 1, s.y + 2, s.w - 2, s.h - 2)) {
          return true;
        }
      }

      for (let i = 0; i < state.proxStates.length; i++) {
        const p = state.proxStates[i];
        if (p.state === 'active') {
          if (aabbOverlap(r.x + 1, r.y + 1, RUNNER_W - 2, RUNNER_H - 1, p.x + 1, p.y + 2, p.w - 2, p.h - 2)) {
            return true;
          }
        }
      }

      for (let i = 0; i < state.movingHazards.length; i++) {
        const mh = state.movingHazards[i];
        const half = (mh.size || 12) * 0.42;
        if (aabbOverlap(r.x + 1, r.y + 1, RUNNER_W - 2, RUNNER_H - 2, mh.x - half, mh.y - half, half * 2, half * 2)) {
          return true;
        }
      }

      for (let i = 0; i < state.timedHazards.length; i++) {
        const th = state.timedHazards[i];
        if (th.state === 'active') {
          if (aabbOverlap(r.x + 1, r.y + 1, RUNNER_W - 2, RUNNER_H - 2, th.x + 1, th.y + 1, th.w - 2, th.h - 2)) {
            return true;
          }
        }
      }

      return false;
    }

    function stepTick() {
      if (!state.level) return;
      if (state.status === 'paused' || state.status === 'cleared') return;

      state.tick += 1;
      state.worldTime += FIXED_DT;

      if (state.status === 'dying') {
        updateParticles(FIXED_DT);
        state.deathTimerTicks -= 1;
        if (state.deathTimerTicks <= 0) {
          resetAttempt(true, true);
        }
        return;
      }

      state.attemptTicks += 1;
      const tSec = state.attemptTicks * FIXED_DT;

      // Snapshot previous tick positions for smooth render interpolation
      state.runner.prevX = state.runner.x;
      state.runner.prevY = state.runner.y;

      // 1. Update moving platforms & carry runner if standing on one
      for (let i = 0; i < state.movingPlatforms.length; i++) {
        const mp = state.movingPlatforms[i];
        mp.prevX = mp.x;
        mp.prevY = mp.y;
        const prevX = mp.x;
        const prevY = mp.y;
        const next = pingPongPos(mp, tSec);
        mp.x = next.x;
        mp.y = next.y;
        mp.dx = next.x - prevX;
        mp.dy = next.y - prevY;
      }
      const r = state.runner;
      if (state.standingPlatformIdx >= 0 && r.onGround) {
        const mp = state.movingPlatforms[state.standingPlatformIdx];
        if (mp) {
          r.x += mp.dx;
          r.y += mp.dy;
        }
      }

      // 2. Update crumbling tiles
      for (let i = 0; i < state.crumbleStates.length; i++) {
        const c = state.crumbleStates[i];
        if (c.state === 'shaking') {
          c.timer -= FIXED_DT;
          c.shakeOffset = Math.sin(state.attemptTicks * 0.8) * 1.5;
          if (c.timer <= 0) {
            c.state = 'gone';
            c.shakeOffset = 0;
            spawnParticles(c.x + c.w / 2, c.y + c.h / 2, 7, '#d97736', 20, 70, 0.14, 0.3, 300);
          }
        }
      }

      // 3. Update proximity spikes
      for (let i = 0; i < state.proxStates.length; i++) {
        const p = state.proxStates[i];
        if (p.state === 'idle') {
          const tx = p.triggerX !== undefined ? p.triggerX : p.x - 24;
          const ty = p.triggerY !== undefined ? p.triggerY : p.y - 36;
          const tw = p.triggerW !== undefined ? p.triggerW : p.w + 48;
          const th = p.triggerH !== undefined ? p.triggerH : p.h + 40;
          if (aabbOverlap(r.x, r.y, RUNNER_W, RUNNER_H, tx, ty, tw, th)) {
            p.state = 'warning';
            p.timer = (p.warnMs || 350) / 1000;
            emit('warn');
          }
        } else if (p.state === 'warning') {
          p.timer -= FIXED_DT;
          if (p.timer <= 0) {
            p.state = 'active';
            p.timer = (p.activeMs || 900) / 1000;
          }
        } else if (p.state === 'active') {
          p.timer -= FIXED_DT;
          if (p.timer <= 0) {
            p.state = 'idle';
            p.timer = 0;
          }
        }
      }

      // 4. Update moving hazards & timed hazards
      for (let i = 0; i < state.movingHazards.length; i++) {
        const mh = state.movingHazards[i];
        mh.prevX = mh.x;
        mh.prevY = mh.y;
        const next = pingPongPos(mh, tSec);
        mh.x = next.x;
        mh.y = next.y;
      }
      for (let i = 0; i < state.timedHazards.length; i++) {
        const th = state.timedHazards[i];
        th.state = timedHazardState(th, tSec);
      }

      // 5. Horizontal steering & jump logic
      const moveDir = (state.input.right ? 1 : 0) - (state.input.left ? 1 : 0);
      r.vx = moveDir * SPEED;
      if (moveDir !== 0) r.facing = moveDir;

      const wasOnGround = r.onGround;
      if (!state.input.jump) {
        state.requireJumpRelease = false;
      }
      if (r.onGround && state.input.jump && !state.requireJumpRelease) {
        r.vy = JUMP_VEL;
        r.onGround = false;
        state.standingPlatformIdx = -1;
        emit('jump');
        spawnParticles(r.x + RUNNER_W / 2, r.y + RUNNER_H, 4, '#f5eedc', 15, 45, 0.08, 0.16, 40);
      }

      // 6. Gravity & axis-separated AABB resolution
      r.vy += GRAVITY * FIXED_DT;
      const solids = collectSolidRects();

      // Move X
      r.x += r.vx * FIXED_DT;
      if (r.x < 0) r.x = 0;
      if (r.x + RUNNER_W > LOGICAL_W) r.x = LOGICAL_W - RUNNER_W;
      for (let i = 0; i < solids.length; i++) {
        const s = solids[i];
        if (aabbOverlap(r.x, r.y, RUNNER_W, RUNNER_H, s.x, s.y, s.w, s.h)) {
          if (r.vx > 0) {
            r.x = s.x - RUNNER_W;
          } else if (r.vx < 0) {
            r.x = s.x + s.w;
          }
        }
      }

      // Move Y
      r.y += r.vy * FIXED_DT;
      let landedSolid = null;
      let onGroundNow = false;
      let standingMovingIdx = -1;
      for (let i = 0; i < solids.length; i++) {
        const s = solids[i];
        if (aabbOverlap(r.x, r.y, RUNNER_W, RUNNER_H, s.x, s.y, s.w, s.h)) {
          if (r.vy >= 0) {
            r.y = s.y - RUNNER_H;
            r.vy = 0;
            onGroundNow = true;
            landedSolid = s;
            if (s.kind === 'moving') standingMovingIdx = s.idx;
          } else if (r.vy < 0) {
            r.y = s.y + s.h;
            r.vy = 0;
          }
        }
      }

      r.onGround = onGroundNow;
      state.standingPlatformIdx = standingMovingIdx;

      if (!wasOnGround && onGroundNow) {
        spawnParticles(r.x + RUNNER_W / 2, r.y + RUNNER_H, 5, '#e8dfd1', 15, 55, 0.1, 0.22, 60);
      }

      // Trigger crumbling tile when standing on it (first landing starts countdown)
      if (onGroundNow && landedSolid && landedSolid.kind === 'crumble') {
        const c = state.crumbleStates[landedSolid.idx];
        if (c && c.state === 'intact') {
          c.state = 'shaking';
          c.timer = (c.warnMs || 150) / 1000;
          emit('crumble');
        }
      }

      if (moveDir !== 0 && onGroundNow) {
        r.animTime += FIXED_DT * 12;
      }

      // 7. Exit check
      const ex = state.level.exit;
      if (ex && aabbOverlap(r.x, r.y, RUNNER_W, RUNNER_H, ex.x, ex.y, ex.w, ex.h)) {
        state.status = 'cleared';
        spawnParticles(ex.x + ex.w / 2, ex.y + ex.h / 2, 16, '#4ee6a8', 35, 130, 0.2, 0.45, 90);
        emit('clear');
        return;
      }

      // 8. Hazard & fall check
      if (checkHazards()) {
        triggerDeath();
        return;
      }

      updateScarf(FIXED_DT);
      updateParticles(FIXED_DT);
    }

    function stepFrame(frameDtSec) {
      if (state.status === 'paused' || state.status === 'cleared') return;
      const clamped = Math.max(0, Math.min(0.05, frameDtSec));
      state.accumulator += clamped;
      while (state.accumulator >= FIXED_DT - 1e-12) {
        state.accumulator -= FIXED_DT;
        stepTick();
        if (state.status === 'paused' || state.status === 'cleared') {
          state.accumulator = 0;
          break;
        }
      }
    }

    function getAttemptTimeSec() {
      return state.attemptTicks * FIXED_DT;
    }

    function getRenderAlpha() {
      if (state.status === 'paused' || state.status === 'cleared') return 1;
      return Math.max(0, Math.min(1, state.accumulator / FIXED_DT));
    }

    if (levelData) enterLevel(levelData);

    return {
      state,
      enterLevel,
      resetAttempt,
      restartByKey,
      setInput,
      clearInputs,
      pause,
      resume,
      togglePause,
      stepTick,
      stepFrame,
      getAttemptTimeSec,
      getRenderAlpha,
    };
  }

  return {
    LOGICAL_W,
    LOGICAL_H,
    FIXED_DT,
    SPEED,
    JUMP_VEL,
    GRAVITY,
    RUNNER_W,
    RUNNER_H,
    DEATH_DELAY_TICKS,
    pingPongPos,
    timedHazardState,
    createEngine,
  };
});
