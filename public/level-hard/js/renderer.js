(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  }
  if (root) {
    root.LevelHard = root.LevelHard || {};
    root.LevelHard.createRenderer = api.createRenderer;
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  const W = 640;
  const H = 360;
  const RUNNER_W = 10;
  const RUNNER_H = 14;

  // Deterministic building generator per chapter so every chapter has a distinctive skyline
  function generateSkyline(chapterIdx, count, minH, maxH, minW, maxW, seedOffset) {
    const out = [];
    let x = -6;
    let i = 0;
    while (x < W + 20) {
      const hVal = Math.abs(Math.sin((chapterIdx * 31 + seedOffset + i * 17) * 1.37));
      const wVal = Math.abs(Math.cos((chapterIdx * 19 + seedOffset + i * 29) * 2.13));
      const w = Math.round(minW + wVal * (maxW - minW));
      const h = Math.round(minH + hVal * (maxH - minH));
      const hasAntenna = (i + chapterIdx) % 4 === 0 && h > (minH + maxH) * 0.55;
      out.push({ x, w, h, hasAntenna });
      x += w + (i % 3 === 0 ? 4 : 1);
      i++;
    }
    return out;
  }

  function createRenderer(canvas) {
    const ctx = canvas.getContext('2d');
    const skylineCache = new Map();
    const skyGradCache = new Map();

    function getSkylines(chIdx) {
      if (skylineCache.has(chIdx)) return skylineCache.get(chIdx);
      const data = {
        far: generateSkyline(chIdx, 28, 70, 175, 16, 36, 3),
        mid: generateSkyline(chIdx, 22, 60, 150, 20, 44, 91),
        near: generateSkyline(chIdx, 18, 40, 118, 22, 50, 211),
      };
      skylineCache.set(chIdx, data);
      return data;
    }

    function getSkyGradient(pal, chIdx) {
      let grad = skyGradCache.get(chIdx);
      if (!grad) {
        grad = ctx.createLinearGradient(0, 0, 0, H);
        grad.addColorStop(0, pal.skyTop);
        grad.addColorStop(0.55, pal.skyMid);
        grad.addColorStop(1, pal.skyBottom);
        skyGradCache.set(chIdx, grad);
      }
      return grad;
    }

    function drawSkyAndCity(pal, chIdx, runnerX, worldTime) {
      ctx.fillStyle = getSkyGradient(pal, chIdx);
      ctx.fillRect(0, 0, W, H);

      // Subtle stars in upper sky
      ctx.fillStyle = 'rgba(255,255,255,0.45)';
      for (let i = 0; i < 24; i++) {
        const sx = (i * 97 + chIdx * 53) % W;
        const sy = (i * 41 + chIdx * 17) % 92;
        const alpha = 0.25 + 0.35 * Math.sin(worldTime * 2.2 + i);
        ctx.globalAlpha = alpha;
        ctx.fillRect(sx, sy, i % 5 === 0 ? 2 : 1, i % 5 === 0 ? 2 : 1);
      }
      ctx.globalAlpha = 1;

      // Sun / Moon disc with soft halo
      const sunX = 320 + Math.round((runnerX - 320) * -0.02);
      const sunY = 170;
      ctx.fillStyle = pal.sunGlow;
      ctx.globalAlpha = 0.22;
      ctx.beginPath();
      ctx.arc(sunX, sunY, 86, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
      ctx.fillStyle = pal.sun;
      ctx.beginPath();
      ctx.arc(sunX, sunY, 56, 0, Math.PI * 2);
      ctx.fill();

      const skylines = getSkylines(chIdx);
      const pShiftFar = Math.round((runnerX - 320) * -0.015);
      const pShiftMid = Math.round((runnerX - 320) * -0.03);
      const pShiftNear = Math.round((runnerX - 320) * -0.05);

      // Far skyline
      ctx.fillStyle = pal.skylineFar;
      for (const b of skylines.far) {
        const bx = b.x + pShiftFar;
        ctx.fillRect(bx, H - b.h - 46, b.w, b.h + 46);
      }

      // Mid skyline with lit windows
      ctx.fillStyle = pal.skylineMid;
      for (const b of skylines.mid) {
        const bx = b.x + pShiftMid;
        const top = H - b.h - 26;
        ctx.fillRect(bx, top, b.w, b.h + 26);
        if (b.hasAntenna) {
          ctx.fillRect(bx + Math.floor(b.w / 2), top - 16, 2, 16);
        }
        ctx.fillStyle = pal.windowLit;
        ctx.globalAlpha = 0.35;
        for (let wy = top + 8; wy < H - 40; wy += 9) {
          for (let wx = bx + 4; wx < bx + b.w - 6; wx += 7) {
            if (((wx * 7 + wy * 13 + chIdx * 11) & 3) === 0) {
              ctx.fillRect(wx, wy, 2, 3);
            }
          }
        }
        ctx.globalAlpha = 1;
        ctx.fillStyle = pal.skylineMid;
      }

      // Crisp pixel-art birds flying across the upper-mid sky
      const birdRows = [
        { base: 64, speed: 14, big: true, phase: 0.0 },
        { base: 82, speed: 11, big: false, phase: 1.4 },
        { base: 96, speed: 16, big: true, phase: 2.7 },
        { base: 110, speed: 12, big: false, phase: 0.8 },
        { base: 72, speed: 18, big: true, phase: 3.9 },
        { base: 126, speed: 13, big: false, phase: 2.1 },
        { base: 138, speed: 15, big: true, phase: 4.5 },
        { base: 148, speed: 10, big: false, phase: 5.2 },
      ];
      for (let i = 0; i < birdRows.length; i++) {
        const b = birdRows[i];
        const bx = Math.round((((i * 86 + worldTime * b.speed + chIdx * 40) % (W + 48)) - 24));
        const by = Math.round(b.base + Math.sin(worldTime * 2.1 + b.phase) * 5);
        const flap = Math.round(Math.sin(worldTime * 6.5 + b.phase * 1.3)); // -1 up, 0 level, 1 down

        if (b.big) {
          // 11x5 crisp silhouette bird with subtle sun rim highlight
          const wy1 = flap < 0 ? -2 : flap > 0 ? 1 : -1;
          const wy2 = flap < 0 ? -3 : flap > 0 ? 2 : 0;
          ctx.fillStyle = pal.sun;
          ctx.fillRect(bx - 1, by - 1, 3, 1);
          ctx.fillRect(bx - 5, by + wy2 - 1, 2, 1);
          ctx.fillRect(bx + 4, by + wy2 - 1, 2, 1);

          ctx.fillStyle = '#120d16';
          ctx.fillRect(bx - 1, by, 3, 2); // body
          ctx.fillRect(bx - 3, by + wy1, 2, 2); // inner left wing
          ctx.fillRect(bx + 2, by + wy1, 2, 2); // inner right wing
          ctx.fillRect(bx - 5, by + wy2, 2, 1); // outer left wingtip
          ctx.fillRect(bx + 4, by + wy2, 2, 1); // outer right wingtip
        } else {
          // 7x3 distant crisp silhouette bird
          const wy = flap < 0 ? -1 : flap > 0 ? 1 : 0;
          ctx.fillStyle = pal.sun;
          ctx.fillRect(bx, by - 1, 1, 1);

          ctx.fillStyle = '#120d16';
          ctx.fillRect(bx - 1, by, 3, 1); // body
          ctx.fillRect(bx - 3, by + wy, 2, 1); // left wing
          ctx.fillRect(bx + 2, by + wy, 2, 1); // right wing
        }
      }

      // Near skyline silhouette
      ctx.fillStyle = pal.skylineNear;
      for (const b of skylines.near) {
        const bx = b.x + pShiftNear;
        ctx.fillRect(bx, H - b.h, b.w, b.h);
      }

      // Subtle utility cables for atmosphere
      ctx.strokeStyle = pal.skylineNear;
      ctx.globalAlpha = 0.55;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(0, 198);
      ctx.quadraticCurveTo(180, 232, 360, 206);
      ctx.quadraticCurveTo(500, 240, 640, 210);
      ctx.stroke();
      ctx.globalAlpha = 1;
    }

    function drawDottedPath(x1, y1, x2, y2, color) {
      ctx.fillStyle = color;
      const dx = x2 - x1;
      const dy = y2 - y1;
      const dist = Math.hypot(dx, dy);
      const step = 6;
      const count = Math.max(1, Math.floor(dist / step));
      for (let i = 0; i <= count; i++) {
        const t = i / count;
        const px = Math.round(x1 + dx * t);
        const py = Math.round(y1 + dy * t);
        ctx.fillRect(px - 1, py - 1, 2, 2);
      }
      // End caps for readability
      ctx.fillRect(Math.round(x1) - 3, Math.round(y1) - 1, 6, 2);
      ctx.fillRect(Math.round(x2) - 3, Math.round(y2) - 1, 6, 2);
    }

    function drawPlatform(p, pal) {
      ctx.fillStyle = pal.terrainBody;
      ctx.fillRect(Math.round(p.x), Math.round(p.y), Math.round(p.w), Math.round(p.h));

      // Subtle vertical masonry texture
      ctx.fillStyle = 'rgba(255,255,255,0.04)';
      for (let x = p.x + 6; x < p.x + p.w - 4; x += 12) {
        ctx.fillRect(Math.round(x), Math.round(p.y + 4), 1, Math.round(Math.min(p.h - 4, 80)));
      }

      // High-contrast solid top rim (NFR-03 grayscale readable)
      ctx.fillStyle = pal.terrainRim;
      ctx.fillRect(Math.round(p.x), Math.round(p.y), Math.round(p.w), 3);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(Math.round(p.x), Math.round(p.y), Math.round(p.w), 1);
      ctx.fillStyle = 'rgba(0,0,0,0.45)';
      ctx.fillRect(Math.round(p.x), Math.round(p.y + 3), Math.round(p.w), 1);
    }

    function drawSpikeRow(x, y, w, h, pal) {
      const toothW = 8;
      const count = Math.max(1, Math.floor(w / toothW));
      const actualW = w / count;
      for (let i = 0; i < count; i++) {
        const sx = x + i * actualW;
        const midX = sx + actualW / 2;
        ctx.fillStyle = pal.hazard;
        ctx.beginPath();
        ctx.moveTo(sx, y + h);
        ctx.lineTo(midX, y);
        ctx.lineTo(sx + actualW, y + h);
        ctx.closePath();
        ctx.fill();

        // Bright sharp left facet for grayscale tip legibility
        ctx.fillStyle = pal.hazardCore;
        ctx.beginPath();
        ctx.moveTo(sx + 1, y + h);
        ctx.lineTo(midX, y);
        ctx.lineTo(midX, y + h);
        ctx.closePath();
        ctx.fill();
      }
      // Solid dark base strip
      ctx.fillStyle = '#0c080d';
      ctx.fillRect(Math.round(x), Math.round(y + h - 1), Math.round(w), 2);
    }

    function drawProximitySpike(p, pal, worldTime) {
      if (p.state === 'active') {
        drawSpikeRow(p.x, p.y, p.w, p.h, pal);
      } else if (p.state === 'warning') {
        // Raised warning carets above base (safe to cross during warning)
        const pulse = Math.sin(worldTime * 36) > 0 ? '#ffffff' : pal.hazardCore;
        ctx.fillStyle = '#3b2429';
        ctx.fillRect(Math.round(p.x), Math.round(p.y + p.h - 2), Math.round(p.w), 2);
        const count = Math.max(1, Math.floor(p.w / 8));
        const step = p.w / count;
        ctx.strokeStyle = pulse;
        ctx.lineWidth = 1.5;
        for (let i = 0; i < count; i++) {
          const cx = p.x + i * step + step / 2;
          const topY = p.y + 1;
          ctx.beginPath();
          ctx.moveTo(cx - 2.5, topY + 4);
          ctx.lineTo(cx, topY);
          ctx.lineTo(cx + 2.5, topY + 4);
          ctx.stroke();
        }
      } else {
        // Idle recessed baseplate
        ctx.fillStyle = '#564348';
        ctx.fillRect(Math.round(p.x), Math.round(p.y + p.h - 2), Math.round(p.w), 2);
        ctx.fillStyle = pal.terrainRim;
        for (let x = p.x + 2; x < p.x + p.w - 2; x += 8) {
          ctx.fillRect(Math.round(x), Math.round(p.y + p.h - 3), 3, 1);
        }
      }
    }

    function drawCrumblingTile(c, pal, worldTime) {
      if (c.state === 'gone') return;
      const sx = Math.round(c.x + (c.state === 'shaking' ? c.shakeOffset : 0));
      const sy = Math.round(c.y);
      const sw = Math.round(c.w);
      const sh = Math.round(c.h);

      const shaking = c.state === 'shaking';
      const flash = shaking && Math.sin(worldTime * 48) > 0;
      ctx.fillStyle = flash ? '#ffe2bf' : '#a85124';
      ctx.fillRect(sx, sy, sw, sh);
      ctx.fillStyle = flash ? '#ffffff' : '#ffcf87';
      ctx.fillRect(sx, sy, sw, 3);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(sx, sy, sw, 1);

      // Distinct chevron/crack markings so crumbling tiles differ in grayscale
      ctx.strokeStyle = flash ? '#ff4824' : '#1f0c05';
      ctx.lineWidth = 1;
      for (let x = sx + 4; x < sx + sw - 3; x += 8) {
        ctx.beginPath();
        ctx.moveTo(x, sy + 2);
        ctx.lineTo(x + 2, sy + 6);
        ctx.lineTo(x - 1, sy + sh - 1);
        ctx.stroke();
      }
    }

    function lerp(prev, cur, alpha) {
      return prev === undefined ? cur : prev + (cur - prev) * alpha;
    }

    function syncBackingResolution() {
      const rect = typeof canvas.getBoundingClientRect === 'function' ? canvas.getBoundingClientRect() : null;
      const dpr = typeof window !== 'undefined' ? Math.min(window.devicePixelRatio || 1, 2) : 1;
      const targetW = rect && rect.width > 0 ? Math.round(rect.width * dpr) : W * 2;
      const targetH = rect && rect.height > 0 ? Math.round(rect.height * dpr) : H * 2;
      if (canvas.width !== targetW || canvas.height !== targetH) {
        canvas.width = targetW;
        canvas.height = targetH;
      }
      ctx.setTransform(canvas.width / W, 0, 0, canvas.height / H, 0, 0);
    }

    function drawMovingPlatform(mp, pal, alpha) {
      drawDottedPath(mp.x1 + mp.w / 2, mp.y1 + mp.h / 2, mp.x2 + mp.w / 2, mp.y2 + mp.h / 2, 'rgba(126,242,226,0.55)');
      const px = lerp(mp.prevX, mp.x, alpha);
      const py = lerp(mp.prevY, mp.y, alpha);
      ctx.fillStyle = '#1b2b34';
      ctx.fillRect(px, py, mp.w, mp.h);
      ctx.fillStyle = '#7ef2e2';
      ctx.fillRect(px, py, mp.w, 3);

      // Directional >>> chevrons
      ctx.fillStyle = '#d9fff9';
      for (let x = px + 6; x < px + mp.w - 6; x += 8) {
        ctx.fillRect(x, py + 5, 2, 1);
        ctx.fillRect(x + 1, py + 6, 2, 1);
        ctx.fillRect(x, py + 7, 2, 1);
      }
    }

    function drawMovingHazard(mh, pal, alpha) {
      drawDottedPath(mh.x1, mh.y1, mh.x2, mh.y2, 'rgba(255,224,181,0.5)');
      const cx = lerp(mh.prevX, mh.x, alpha);
      const cy = lerp(mh.prevY, mh.y, alpha);
      const r = (mh.size || 12) / 2;

      // Soft outer halo
      ctx.fillStyle = pal.hazard;
      ctx.globalAlpha = 0.28;
      ctx.beginPath();
      ctx.moveTo(cx, cy - r - 3);
      ctx.lineTo(cx + r + 3, cy);
      ctx.lineTo(cx, cy + r + 3);
      ctx.lineTo(cx - r - 3, cy);
      ctx.closePath();
      ctx.fill();
      ctx.globalAlpha = 1;

      // Solid diamond silhouette
      ctx.fillStyle = pal.hazard;
      ctx.beginPath();
      ctx.moveTo(cx, cy - r);
      ctx.lineTo(cx + r, cy);
      ctx.lineTo(cx, cy + r);
      ctx.lineTo(cx - r, cy);
      ctx.closePath();
      ctx.fill();

      // Bright core square
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(cx - 2, cy - 2, 4, 4);
      ctx.fillStyle = pal.hazardCore;
      ctx.fillRect(cx - 1, cy - 1, 2, 2);
    }

    function drawTimedHazard(th, pal, worldTime) {
      const x = Math.round(th.x);
      const y = Math.round(th.y);
      const w = Math.round(th.w);
      const h = Math.round(th.h);

      if (th.state === 'active') {
        ctx.fillStyle = pal.hazard;
        ctx.fillRect(x, y, w, h);
        // High-contrast diagonal hazard stripes (grayscale readable)
        ctx.strokeStyle = pal.hazardCore;
        ctx.lineWidth = 2;
        ctx.beginPath();
        for (let sy = y - w; sy < y + h + w; sy += 7) {
          ctx.moveTo(x, sy);
          ctx.lineTo(x + w, sy + w);
        }
        ctx.stroke();
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1;
        ctx.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
      } else if (th.state === 'warning') {
        const pulse = Math.sin(worldTime * 30) > 0;
        ctx.fillStyle = pulse ? 'rgba(255,87,51,0.32)' : 'rgba(255,214,165,0.18)';
        ctx.fillRect(x, y, w, h);
        ctx.strokeStyle = pulse ? '#ffffff' : pal.hazardCore;
        ctx.lineWidth = 2;
        ctx.setLineDash([4, 3]);
        ctx.strokeRect(x + 1, y + 1, w - 2, h - 2);
        ctx.setLineDash([]);
      } else {
        // Safe outlined slot
        ctx.strokeStyle = 'rgba(255,255,255,0.35)';
        ctx.lineWidth = 1;
        ctx.setLineDash([3, 4]);
        ctx.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
        ctx.setLineDash([]);
      }
    }

    function drawExitGate(ex) {
      const x = Math.round(ex.x);
      const y = Math.round(ex.y);
      const w = Math.round(ex.w);
      const h = Math.round(ex.h);

      // Subtle glow
      ctx.fillStyle = 'rgba(255,255,255,0.18)';
      ctx.fillRect(x - 4, y - 4, w + 8, h + 4);

      // Plain white doorway with dark frame (NFR-03)
      ctx.fillStyle = '#0d0f14';
      ctx.fillRect(x, y, w, h);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(x + 3, y + 3, w - 6, h - 3);
      // Inner subtle vertical door seam
      ctx.fillStyle = 'rgba(13,15,20,0.12)';
      ctx.fillRect(x + 5, y + 5, 2, h - 7);
    }

    function drawRunner(r, status, alpha) {
      if (status === 'dying') return;

      // Trailing red scarf (drawn behind runner)
      const scarf = r.scarf || [];
      if (scarf.length > 1) {
        for (let i = scarf.length - 1; i >= 1; i--) {
          const p = scarf[i];
          const sx = lerp(p.prevX, p.x, alpha);
          const sy = lerp(p.prevY, p.y, alpha);
          ctx.fillStyle = i % 2 === 0 ? '#e63946' : '#c1121f';
          const size = i >= scarf.length - 1 ? 2 : 3;
          ctx.fillRect(sx - size / 2, sy - 1, size, 2);
        }
      }

      const x = lerp(r.prevX, r.x, alpha);
      const y = lerp(r.prevY, r.y, alpha);
      const stride = r.onGround && Math.abs(r.vx) > 1 ? Math.sin(r.animTime) * 2 : 0;

      // Dark boots/legs
      ctx.fillStyle = '#181a24';
      ctx.fillRect(x + 2, y + 10 + (stride > 0.5 ? -1 : 0), 2, 4);
      ctx.fillRect(x + 6, y + 10 + (stride < -0.5 ? -1 : 0), 2, 4);

      // Torso + dark scarf wrap
      ctx.fillStyle = '#252938';
      ctx.fillRect(x + 2, y + 6, 6, 5);
      ctx.fillStyle = '#e63946';
      ctx.fillRect(x + 1, y + 5, 8, 2);

      // Cream helmet (SRS p.8 signature readability!)
      ctx.fillStyle = '#f5eedc';
      ctx.fillRect(x + 1, y, 8, 6);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(x + 2, y, 6, 2);

      // Dark visor facing direction
      ctx.fillStyle = '#11131a';
      if (r.facing >= 0) {
        ctx.fillRect(x + 6, y + 2, 3, 2);
      } else {
        ctx.fillRect(x + 1, y + 2, 3, 2);
      }
    }

    function drawParticles(particles, alpha) {
      for (let i = 0; i < particles.length; i++) {
        const pt = particles[i];
        const a = Math.max(0, Math.min(1, pt.life / pt.maxLife));
        ctx.globalAlpha = a;
        ctx.fillStyle = pt.color;
        ctx.fillRect(lerp(pt.prevX, pt.x, alpha), lerp(pt.prevY, pt.y, alpha), pt.size, pt.size);
      }
      ctx.globalAlpha = 1;
    }

    function render(engine, chapter) {
      const s = engine.state;
      const lvl = s.level;
      if (!lvl || !chapter) return;

      ctx.setTransform(canvas.width / W, 0, 0, canvas.height / H, 0, 0);
      ctx.imageSmoothingEnabled = false;
      const pal = chapter.palette;
      const alpha = typeof engine.getRenderAlpha === 'function' ? engine.getRenderAlpha() : 1;
      const runnerRenderX = lerp(s.runner.prevX, s.runner.x, alpha);

      drawSkyAndCity(pal, chapter.index, runnerRenderX, s.worldTime);

      // Platforms & terrain
      for (const p of lvl.platforms) drawPlatform(p, pal);
      for (const c of s.crumbleStates) drawCrumblingTile(c, pal, s.worldTime);
      for (const mp of s.movingPlatforms) drawMovingPlatform(mp, pal, alpha);

      // Hazards
      for (const sp of lvl.spikes) drawSpikeRow(sp.x, sp.y, sp.w, sp.h, pal);
      for (const ps of s.proxStates) drawProximitySpike(ps, pal, s.worldTime);
      for (const mh of s.movingHazards) drawMovingHazard(mh, pal, alpha);
      for (const th of s.timedHazards) drawTimedHazard(th, pal, s.worldTime);

      // Exit & Runner & FX
      drawExitGate(lvl.exit);
      drawRunner(s.runner, s.status, alpha);
      drawParticles(s.particles, alpha);
    }

    syncBackingResolution();

    return { render, resize: syncBackingResolution };
  }

  return { createRenderer };
});
