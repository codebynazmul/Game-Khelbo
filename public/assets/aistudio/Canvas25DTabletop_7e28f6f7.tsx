import React, { useEffect, useRef } from 'react';
import { MatchState, PLAYER_AVATAR_URLS, Role, RoundPhase } from '../game/engine';
import { Language } from '../game/i18n';

interface Canvas25DTabletopProps {
  shellState: 'title' | 'playing' | 'paused' | 'gameover';
  matchState: MatchState;
  myPlayerId: number;
  isHoldingPeek: boolean;
  isSheetCollapsed: boolean;
  isModalOpen?: boolean;
  language: Language;
  onSelectSuspectFromCanvas: (suspectPlayerId: number) => void;
  onToggleHoldPeekFromCanvas: (holding: boolean) => void;
}

interface HitZone {
  playerId: number;
  x: number;
  y: number;
  radius: number;
  kind: 'chit' | 'player';
}

interface ConfettiParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  rotation: number;
  vRot: number;
  color: string;
}

const MAX_CONFETTI = 40; // Strictly capped at 40 per specification
const CONFETTI_COLORS = ['#F59E0B', '#10B981', '#3B82F6', '#EF4444', '#FDE68A'];

export const Canvas25DTabletop: React.FC<Canvas25DTabletopProps> = ({
  shellState,
  matchState,
  myPlayerId,
  isHoldingPeek,
  isSheetCollapsed,
  isModalOpen = false,
  language,
  onSelectSuspectFromCanvas,
  onToggleHoldPeekFromCanvas,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const stateRef = useRef({
    shellState,
    matchState,
    myPlayerId,
    isHoldingPeek,
    isSheetCollapsed,
    isModalOpen,
    language,
    onSelectSuspectFromCanvas,
    onToggleHoldPeekFromCanvas,
  });

  useEffect(() => {
    stateRef.current = {
      shellState,
      matchState,
      myPlayerId,
      isHoldingPeek,
      isSheetCollapsed,
      isModalOpen,
      language,
      onSelectSuspectFromCanvas,
      onToggleHoldPeekFromCanvas,
    };
  }, [
    shellState,
    matchState,
    myPlayerId,
    isHoldingPeek,
    isSheetCollapsed,
    isModalOpen,
    language,
    onSelectSuspectFromCanvas,
    onToggleHoldPeekFromCanvas,
  ]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    // Preload the 4 custom character icon images uploaded by the user
    const avatarImages: Record<string, HTMLImageElement> = {};
    for (const [avatarKey, url] of Object.entries(PLAYER_AVATAR_URLS)) {
      const img = new Image();
      img.src = url;
      avatarImages[avatarKey] = img;
    }

    // Pre-allocate 40 confetti particles (zero per-frame allocations)
    const confettiPool: ConfettiParticle[] = Array.from({ length: MAX_CONFETTI }, (_, i) => ({
      x: (i / MAX_CONFETTI) * 400,
      y: (i * 29) % 600,
      vx: ((i % 5) - 2) * 18,
      vy: 35 + (i % 4) * 16,
      size: 6 + (i % 3) * 2,
      rotation: i * 0.4,
      vRot: (i % 2 === 0 ? 1 : -1) * 2.2,
      color: CONFETTI_COLORS[i % CONFETTI_COLORS.length],
    }));

    // Per-player chit flip progress (0 = face down with red seal, 1 = face up showing role)
    const chitFlipProgress = [0, 0, 0, 0];
    let rippleX = 0;
    let rippleY = 0;
    let rippleProgress = 1;

    const hitZones: HitZone[] = [];

    const resizeCanvas = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = window.innerWidth;
      const h = window.innerHeight;
      canvas.width = Math.floor(w * dpr);
      canvas.height = Math.floor(h * dpr);
      canvas.style.width = `${w}px`;
      canvas.style.height = `${h}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    resizeCanvas();
    window.addEventListener('resize', resizeCanvas);

    const findHitPlayer = (clientX: number, clientY: number): number | null => {
      const rect = canvas.getBoundingClientRect();
      const px = clientX - rect.left;
      const py = clientY - rect.top;
      for (const zone of hitZones) {
        const dx = px - zone.x;
        const dy = py - zone.y;
        if (dx * dx + dy * dy <= zone.radius * zone.radius) {
          return zone.playerId;
        }
      }
      return null;
    };

    const onPointerDown = (e: PointerEvent) => {
      const { shellState: sState, matchState: mState, myPlayerId: myPid } = stateRef.current;
      if (sState !== 'playing') return;

      const hitPid = findHitPlayer(e.clientX, e.clientY);
      if (hitPid === null) return;

      const activePeekPid =
        mState.mode === 'PASS_AND_PLAY' ? mState.activePassPlayerIndex : myPid;

      if (mState.phase === RoundPhase.PEEKING && hitPid === activePeekPid) {
        stateRef.current.onToggleHoldPeekFromCanvas(true);
      } else if (
        mState.phase === RoundPhase.POLICE_GUESS &&
        mState.suspectPlayerIds.includes(hitPid)
      ) {
        const policePlayer = mState.players[mState.policePlayerId];
        const canHumanGuess =
          !policePlayer?.isBot &&
          (mState.mode !== 'ONLINE_MULTIPLAYER' || mState.policePlayerId === myPid);
        if (canHumanGuess) {
          const zone = hitZones.find((z) => z.playerId === hitPid);
          if (zone) {
            rippleX = zone.x;
            rippleY = zone.y;
            rippleProgress = 0;
          }
          stateRef.current.onSelectSuspectFromCanvas(hitPid);
        }
      }
    };

    const onPointerUpOrCancel = () => {
      if (stateRef.current.isHoldingPeek) {
        stateRef.current.onToggleHoldPeekFromCanvas(false);
      }
    };

    canvas.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointerup', onPointerUpOrCancel);
    window.addEventListener('pointercancel', onPointerUpOrCancel);

    let animId = 0;
    let lastTime = performance.now();

    const drawRoleVectorIcon = (
      c: CanvasRenderingContext2D,
      role: Role,
      cx: number,
      cy: number,
      r: number
    ) => {
      c.save();
      if (role === Role.BABU) {
        c.fillStyle = '#1E1B18';
        c.beginPath();
        c.roundRect(cx - r * 0.55, cy - r * 0.65, r * 1.1, r * 0.85, 3);
        c.fill();
        c.fillStyle = '#F59E0B';
        c.fillRect(cx - r * 0.55, cy + r * 0.02, r * 1.1, r * 0.18);
        c.strokeStyle = '#1E1B18';
        c.lineWidth = 3;
        c.beginPath();
        c.moveTo(cx - r * 0.85, cy + r * 0.22);
        c.lineTo(cx + r * 0.85, cy + r * 0.22);
        c.stroke();
      } else if (role === Role.POLICE) {
        c.fillStyle = '#1D4ED8';
        c.beginPath();
        c.moveTo(cx - r * 0.75, cy + r * 0.15);
        c.lineTo(cx - r * 0.5, cy - r * 0.55);
        c.lineTo(cx + r * 0.5, cy - r * 0.55);
        c.lineTo(cx + r * 0.75, cy + r * 0.15);
        c.closePath();
        c.fill();
        c.fillStyle = '#FBBF24';
        c.beginPath();
        c.arc(cx, cy - r * 0.15, r * 0.22, 0, Math.PI * 2);
        c.fill();
      } else if (role === Role.DAKAT) {
        c.fillStyle = '#DC2626';
        c.beginPath();
        c.arc(cx, cy - r * 0.1, r * 0.6, Math.PI, 0);
        c.fill();
        c.strokeStyle = '#1C1917';
        c.lineWidth = 2.5;
        c.beginPath();
        c.moveTo(cx - r * 0.6, cy + r * 0.3);
        c.quadraticCurveTo(cx, cy + r * 0.05, cx + r * 0.6, cy + r * 0.3);
        c.stroke();
      } else {
        c.fillStyle = '#047857';
        c.beginPath();
        c.arc(cx, cy + r * 0.1, r * 0.58, 0, Math.PI * 2);
        c.fill();
        c.fillStyle = '#FEF3C7';
        c.font = `bold ${Math.round(r * 0.75)}px sans-serif`;
        c.textAlign = 'center';
        c.textBaseline = 'middle';
        c.fillText('৳', cx, cy + r * 0.14);
      }
      c.restore();
    };

    const drawPlayerFigurine = (
      c: CanvasRenderingContext2D,
      pid: number,
      x: number,
      y: number,
      scale: number,
      name: string,
      avatarId: string,
      isBot: boolean,
      isMe: boolean,
      role: Role,
      isRoleRevealed: boolean,
      isSuspect: boolean,
      elapsed: number
    ) => {
      c.save();
      const bob = Math.sin(elapsed * 2.2 + pid * 1.6) * 2.0;
      c.translate(x, y + bob);

      // Suspect highlight ring if Police is choosing
      if (isSuspect) {
        const pulse = 1 + Math.sin(elapsed * 6) * 0.08;
        c.save();
        c.strokeStyle = '#F59E0B';
        c.lineWidth = 3;
        c.setLineDash([6, 4]);
        c.beginPath();
        c.arc(0, -2 * scale, 33 * scale * pulse, 0, Math.PI * 2);
        c.stroke();
        c.restore();
      }

      const ringColors = ['#F59E0B', '#38BDF8', '#34D399', '#FB7185'];
      const bgFills = ['#F5EFE1', '#FFFFFF', '#FDF8F0', '#83ACA6'];
      const ringColor = ringColors[pid] ?? '#F59E0B';
      const avatarBg = bgFills[pid] ?? '#F5EFE1';

      // Wooden pedestal shadow
      c.fillStyle = 'rgba(10, 5, 2, 0.55)';
      c.beginPath();
      c.ellipse(0, 22 * scale, 23 * scale, 9 * scale, 0, 0, Math.PI * 2);
      c.fill();

      // Circular Character Icon Medallion (draws one of the 4 uploaded character icons)
      const avatarRadius = 22 * scale;
      const avatarCenterY = -2 * scale;

      c.save();
      c.beginPath();
      c.arc(0, avatarCenterY, avatarRadius, 0, Math.PI * 2);
      c.closePath();
      c.fillStyle = avatarBg;
      c.fill();
      c.clip();

      const img = avatarImages[avatarId] ?? avatarImages.zamindar;
      if (img && img.complete && img.naturalWidth > 0) {
        c.drawImage(
          img,
          -avatarRadius,
          avatarCenterY - avatarRadius,
          avatarRadius * 2,
          avatarRadius * 2
        );
      }
      c.restore();

      // Gold + Player Accent Collar Frame around the Character Icon
      c.strokeStyle = isMe ? '#FDE68A' : ringColor;
      c.lineWidth = (isMe ? 3.5 : 2.8) * scale;
      c.beginPath();
      c.arc(0, avatarCenterY, avatarRadius, 0, Math.PI * 2);
      c.stroke();

      // Outer thin gold rim
      c.strokeStyle = '#F59E0B';
      c.lineWidth = 1.2 * scale;
      c.beginPath();
      c.arc(0, avatarCenterY, avatarRadius + 2.5 * scale, 0, Math.PI * 2);
      c.stroke();

      // Small AI or YOU indicator badge on top-right of character medallion
      const tagText = isMe ? 'YOU' : isBot ? 'AI' : 'P' + (pid + 1);
      c.save();
      c.font = `bold ${Math.max(8, Math.round(8.5 * scale))}px "Plus Jakarta Sans", sans-serif`;
      const tagW = c.measureText(tagText).width + 8 * scale;
      const tagH = 13 * scale;
      const tagX = avatarRadius * 0.72;
      const tagY = avatarCenterY - avatarRadius * 0.75;
      c.fillStyle = isMe ? '#F59E0B' : isBot ? '#1E293B' : '#059669';
      c.strokeStyle = '#FEF3C7';
      c.lineWidth = 1;
      c.beginPath();
      c.roundRect(tagX - tagW / 2, tagY - tagH / 2, tagW, tagH, 4);
      c.fill();
      c.stroke();
      c.fillStyle = isMe ? '#1C0D06' : '#FAF3E8';
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.fillText(tagText, tagX, tagY + 0.5);
      c.restore();

      // Role Headgear / Crest above Medallion when Revealed
      if (isRoleRevealed) {
        const crestY = avatarCenterY - avatarRadius - 10 * scale;
        const roleColors: Record<Role, string> = {
          [Role.BABU]: '#F59E0B',
          [Role.POLICE]: '#2563EB',
          [Role.DAKAT]: '#DC2626',
          [Role.CHOR]: '#059669',
        };
        c.save();
        c.fillStyle = '#1A0F0A';
        c.strokeStyle = roleColors[role];
        c.lineWidth = 2;
        c.beginPath();
        c.arc(0, crestY, 10 * scale, 0, Math.PI * 2);
        c.fill();
        c.stroke();
        drawRoleVectorIcon(c, role, 0, crestY, 7.5 * scale);
        c.restore();
      }

      // Player Name Plaque Below Character Icon
      c.font = `600 ${Math.max(11, Math.round(11.5 * scale))}px "Plus Jakarta Sans", "Noto Sans Bengali", sans-serif`;
      const textWidth = c.measureText(name).width;
      const pillW = textWidth + 14;
      const pillH = 18 * scale;
      c.fillStyle = 'rgba(22, 12, 7, 0.92)';
      c.strokeStyle = isSuspect ? '#F59E0B' : isMe ? '#FDE68A' : 'rgba(245, 158, 11, 0.4)';
      c.lineWidth = isMe ? 1.6 : 1.2;
      c.beginPath();
      c.roundRect(-pillW / 2, 22 * scale, pillW, pillH, 6);
      c.fill();
      c.stroke();

      c.fillStyle = '#FEF3C7';
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.fillText(name, 0, 22 * scale + pillH / 2);

      c.restore();
    };

    let hasPaintedOnce = false;

    const renderFrame = (now: number) => {
      const dt = Math.min((now - lastTime) / 1000, 0.05);
      lastTime = now;
      const elapsed = now / 1000;

      const {
        shellState: curShell,
        matchState: curMatch,
        myPlayerId: curMyPid,
        isHoldingPeek: holdingPeek,
        isSheetCollapsed: sheetCollapsed,
        isModalOpen: modalOpen,
        language: curLang,
      } = stateRef.current;

      if (modalOpen && hasPaintedOnce) {
        animId = requestAnimationFrame(renderFrame);
        return;
      }
      hasPaintedOnce = true;

      const w = window.innerWidth;
      const h = window.innerHeight;

      // 1. Warm Dark Brown Background (`#1A0F0A`) with Radial Center Glow
      const bgGrad = ctx.createRadialGradient(
        w * 0.5,
        h * 0.42,
        20,
        w * 0.5,
        h * 0.45,
        Math.max(w, h) * 0.75
      );
      bgGrad.addColorStop(0, '#3B1F12');
      bgGrad.addColorStop(0.55, '#22120B');
      bgGrad.addColorStop(1, '#120905');
      ctx.fillStyle = bgGrad;
      ctx.fillRect(0, 0, w, h);

      // 2. Compute Responsive Portrait Layout Bounds
      const topSafeY = curShell === 'playing' ? 96 : 64;
      const bottomSheetRatio = curShell === 'playing' ? (sheetCollapsed ? 0.08 : 0.27) : 0.14;
      const bottomSafeY = h * (1 - bottomSheetRatio);
      const availableH = Math.max(220, bottomSafeY - topSafeY);

      const centerX = w * 0.5;
      const centerY = topSafeY + availableH * 0.51;

      const maxRadiusByW = w * 0.33;
      const maxRadiusByH = availableH * 0.34;
      const tableRx = Math.max(88, Math.min(maxRadiusByW, maxRadiusByH, 230));
      const tiltRatio = 0.84;
      const tableRy = tableRx * tiltRatio;
      const unitScale = Math.max(0.72, Math.min(1.15, tableRx / 145));

      hitZones.length = 0;

      // 3. Draw 2.5D Circular Table
      ctx.save();
      ctx.translate(centerX, centerY);

      ctx.fillStyle = 'rgba(0, 0, 0, 0.55)';
      ctx.beginPath();
      ctx.ellipse(0, 14 * unitScale, tableRx * 1.06, tableRy * 1.06, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#2A1107';
      ctx.beginPath();
      ctx.ellipse(0, 9 * unitScale, tableRx * 1.02, tableRy * 1.02, 0, 0, Math.PI * 2);
      ctx.fill();

      const goldRimGrad = ctx.createLinearGradient(-tableRx, -tableRy, tableRx, tableRy);
      goldRimGrad.addColorStop(0, '#FDE68A');
      goldRimGrad.addColorStop(0.5, '#F59E0B');
      goldRimGrad.addColorStop(1, '#B45309');
      ctx.fillStyle = goldRimGrad;
      ctx.beginPath();
      ctx.ellipse(0, 0, tableRx * 1.02, tableRy * 1.02, 0, 0, Math.PI * 2);
      ctx.fill();

      const surfaceGrad = ctx.createRadialGradient(0, 0, tableRx * 0.08, 0, 0, tableRx);
      surfaceGrad.addColorStop(0, '#7C361B');
      surfaceGrad.addColorStop(0.55, '#4A1E0E');
      surfaceGrad.addColorStop(1, '#2D1107');
      ctx.fillStyle = surfaceGrad;
      ctx.beginPath();
      ctx.ellipse(0, 0, tableRx * 0.96, tableRy * 0.96, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.save();
      ctx.scale(1, tiltRatio);
      ctx.strokeStyle = 'rgba(253, 224, 71, 0.34)';
      ctx.lineWidth = 1.6;
      for (const ringFrac of [0.26, 0.48, 0.72, 0.89]) {
        ctx.beginPath();
        ctx.arc(0, 0, tableRx * ringFrac, 0, Math.PI * 2);
        ctx.stroke();
      }

      for (let i = 0; i < 12; i++) {
        const ang = (i / 12) * Math.PI * 2;
        ctx.save();
        ctx.rotate(ang);
        ctx.beginPath();
        ctx.moveTo(0, -tableRx * 0.26);
        ctx.quadraticCurveTo(tableRx * 0.11, -tableRx * 0.5, 0, -tableRx * 0.72);
        ctx.quadraticCurveTo(-tableRx * 0.11, -tableRx * 0.5, 0, -tableRx * 0.26);
        ctx.stroke();
        ctx.restore();
      }

      for (const diagAng of [Math.PI * 0.25, Math.PI * 0.75, Math.PI * 1.25, Math.PI * 1.75]) {
        const cx = Math.cos(diagAng) * tableRx * 0.74;
        const cy = Math.sin(diagAng) * tableRx * 0.74;
        ctx.fillStyle = '#B45309';
        ctx.beginPath();
        ctx.arc(cx, cy, 7.5 * unitScale, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#F59E0B';
        ctx.beginPath();
        ctx.arc(cx, cy, 5 * unitScale, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
      ctx.restore();

      // 4. Seat Positions Around the Table
      const seatOffsets: Record<number, { px: number; py: number; cx: number; cy: number }> = {
        2: {
          px: centerX,
          py: centerY - tableRy - 28 * unitScale,
          cx: centerX,
          cy: centerY - tableRy * 0.58,
        },
        1: {
          px: centerX - tableRx - 22 * unitScale,
          py: centerY - 4 * unitScale,
          cx: centerX - tableRx * 0.58,
          cy: centerY,
        },
        3: {
          px: centerX + tableRx + 22 * unitScale,
          py: centerY - 4 * unitScale,
          cx: centerX + tableRx * 0.58,
          cy: centerY,
        },
        0: {
          px: centerX,
          py: centerY + tableRy + 22 * unitScale,
          cx: centerX,
          cy: centerY + tableRy * 0.58,
        },
      };

      const activePeekPid =
        curMatch.mode === 'PASS_AND_PLAY' ? curMatch.activePassPlayerIndex : curMyPid;

      for (let pid = 0; pid < 4; pid++) {
        const role = curMatch.currentRoles[pid] ?? Role.BABU;
        const isPubliclyRevealed =
          curMatch.phase === RoundPhase.ROUND_RESULT ||
          curMatch.phase === RoundPhase.SCOREBOARD ||
          curMatch.phase === RoundPhase.MATCH_OVER ||
          (curMatch.phase === RoundPhase.BABU_COMMAND && role === Role.BABU) ||
          (curMatch.phase === RoundPhase.POLICE_GUESS &&
            (role === Role.BABU || role === Role.POLICE));

        const isPrivatelyPeeking =
          curMatch.phase === RoundPhase.PEEKING && holdingPeek && pid === activePeekPid;

        const targetFlip = isPubliclyRevealed || isPrivatelyPeeking ? 1 : 0;
        const speed = 10 * dt;
        if (chitFlipProgress[pid] < targetFlip) {
          chitFlipProgress[pid] = Math.min(1, chitFlipProgress[pid] + speed);
        } else if (chitFlipProgress[pid] > targetFlip) {
          chitFlipProgress[pid] = Math.max(0, chitFlipProgress[pid] - speed);
        }
      }

      // Draw Top, Left, Right Players first
      for (const pid of [2, 1, 3]) {
        const player = curMatch.players[pid];
        const role = curMatch.currentRoles[pid] ?? Role.BABU;
        const isRevealed = chitFlipProgress[pid] > 0.65;
        const isSuspect =
          curMatch.phase === RoundPhase.POLICE_GUESS &&
          curMatch.suspectPlayerIds.includes(pid);
        const pos = seatOffsets[pid];
        const pName = curLang === 'bn' ? player.nameBn : player.name;

        drawPlayerFigurine(
          ctx,
          pid,
          pos.px,
          pos.py,
          unitScale,
          pName,
          player.avatarId,
          player.isBot,
          pid === curMyPid,
          role,
          isRevealed,
          isSuspect,
          elapsed
        );

        hitZones.push({
          playerId: pid,
          x: pos.px,
          y: pos.py,
          radius: Math.max(36, 38 * unitScale),
          kind: 'player',
        });
      }

      // 5. Draw 4 Paper Chits on the Table
      const roleLabels: Record<Role, { bn: string; en: string; pts: string; color: string }> = {
        [Role.BABU]: { bn: 'বাবু', en: 'Babu', pts: '1000', color: '#B45309' },
        [Role.POLICE]: { bn: 'পুলিশ', en: 'Police', pts: '800', color: '#1D4ED8' },
        [Role.DAKAT]: { bn: 'ডাকাত', en: 'Dakat', pts: '500', color: '#B91C1C' },
        [Role.CHOR]: { bn: 'চোর', en: 'Chor', pts: '0/800', color: '#047857' },
      };

      for (let pid = 0; pid < 4; pid++) {
        const pos = seatOffsets[pid];
        const role = curMatch.currentRoles[pid] ?? Role.BABU;
        const flip = chitFlipProgress[pid];
        const flipScaleX = Math.max(0.08, Math.abs(1 - flip * 2));
        const showRoleFace = flip >= 0.5;
        const isSuspect =
          curMatch.phase === RoundPhase.POLICE_GUESS &&
          curMatch.suspectPlayerIds.includes(pid);
        const isOwnPeekable =
          curMatch.phase === RoundPhase.PEEKING && pid === activePeekPid;

        const chitW = 54 * unitScale;
        const chitH = 42 * unitScale;

        ctx.save();
        ctx.translate(pos.cx, pos.cy - (showRoleFace ? 4 * unitScale : 0));

        if (isSuspect || isOwnPeekable) {
          ctx.strokeStyle = '#F59E0B';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.roundRect(-chitW * 0.58, -chitH * 0.58, chitW * 1.16, chitH * 1.16, 8);
          ctx.stroke();
        }

        ctx.scale(flipScaleX, 1);

        ctx.fillStyle = 'rgba(0,0,0,0.4)';
        ctx.beginPath();
        ctx.roundRect(-chitW / 2 + 2, -chitH / 2 + 3, chitW, chitH, 6);
        ctx.fill();

        ctx.fillStyle = '#FDF6E2';
        ctx.strokeStyle = showRoleFace ? roleLabels[role].color : '#D6C7B2';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.roundRect(-chitW / 2, -chitH / 2, chitW, chitH, 6);
        ctx.fill();
        ctx.stroke();

        if (!showRoleFace) {
          ctx.strokeStyle = 'rgba(180, 140, 90, 0.25)';
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.moveTo(-chitW / 2, 0);
          ctx.lineTo(chitW / 2, 0);
          ctx.moveTo(0, -chitH / 2);
          ctx.lineTo(0, chitH / 2);
          ctx.stroke();

          ctx.fillStyle = '#DC2626';
          ctx.beginPath();
          ctx.arc(0, 0, 6.5 * unitScale, 0, Math.PI * 2);
          ctx.fill();
        } else {
          const info = roleLabels[role];
          drawRoleVectorIcon(ctx, role, 0, -6 * unitScale, 11 * unitScale);
          ctx.fillStyle = '#1C1917';
          ctx.font = `bold ${Math.max(9, Math.round(10 * unitScale))}px "Plus Jakarta Sans", "Noto Sans Bengali", sans-serif`;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(curLang === 'bn' ? info.bn : info.en, 0, chitH * 0.28);
        }

        ctx.restore();

        hitZones.push({
          playerId: pid,
          x: pos.cx,
          y: pos.cy,
          radius: Math.max(32, 34 * unitScale),
          kind: 'chit',
        });
      }

      // 6. Center Golden Bell / Hurricane Lamp
      ctx.save();
      ctx.translate(centerX, centerY);
      const glowRadius = tableRx * (0.34 + Math.sin(elapsed * 5) * 0.02);
      const lampGlow = ctx.createRadialGradient(0, -6 * unitScale, 2, 0, 0, glowRadius);
      lampGlow.addColorStop(0, 'rgba(253, 224, 71, 0.55)');
      lampGlow.addColorStop(0.5, 'rgba(245, 158, 11, 0.18)');
      lampGlow.addColorStop(1, 'rgba(245, 158, 11, 0)');
      ctx.fillStyle = lampGlow;
      ctx.beginPath();
      ctx.arc(0, 0, glowRadius, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#D97706';
      ctx.beginPath();
      ctx.ellipse(0, 6 * unitScale, 18 * unitScale, 9 * unitScale, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#FEF3C7';
      ctx.beginPath();
      ctx.arc(0, -3 * unitScale, 8 * unitScale, 0, Math.PI * 2);
      ctx.fill();

      const capGrad = ctx.createLinearGradient(-16 * unitScale, -18 * unitScale, 16 * unitScale, 0);
      capGrad.addColorStop(0, '#FDE68A');
      capGrad.addColorStop(0.5, '#F59E0B');
      capGrad.addColorStop(1, '#B45309');
      ctx.fillStyle = capGrad;
      ctx.beginPath();
      ctx.moveTo(0, -22 * unitScale);
      ctx.lineTo(17 * unitScale, -5 * unitScale);
      ctx.quadraticCurveTo(0, 1 * unitScale, -17 * unitScale, -5 * unitScale);
      ctx.closePath();
      ctx.fill();

      ctx.strokeStyle = '#FDE68A';
      ctx.lineWidth = 2.2 * unitScale;
      ctx.beginPath();
      ctx.arc(0, -24 * unitScale, 3.5 * unitScale, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();

      // 7. Draw Bottom Player (Player 0) in Foreground
      {
        const pid = 0;
        const player = curMatch.players[pid];
        const role = curMatch.currentRoles[pid] ?? Role.BABU;
        const isRevealed = chitFlipProgress[pid] > 0.65;
        const isSuspect =
          curMatch.phase === RoundPhase.POLICE_GUESS &&
          curMatch.suspectPlayerIds.includes(pid);
        const pos = seatOffsets[pid];
        const pName = curLang === 'bn' ? player.nameBn : player.name;

        drawPlayerFigurine(
          ctx,
          pid,
          pos.px,
          pos.py,
          unitScale,
          pName,
          player.avatarId,
          player.isBot,
          pid === curMyPid,
          role,
          isRevealed,
          isSuspect,
          elapsed
        );

        hitZones.push({
          playerId: pid,
          x: pos.px,
          y: pos.py,
          radius: Math.max(36, 38 * unitScale),
          kind: 'player',
        });
      }

      // 8. Confirmation Ripple
      if (rippleProgress < 1) {
        rippleProgress = Math.min(1, rippleProgress + dt * 2.6);
        ctx.save();
        ctx.strokeStyle = `rgba(245, 158, 11, ${1 - rippleProgress})`;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(rippleX, rippleY, 16 + rippleProgress * 48, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      // 9. Capped 40-Particle Confetti Burst
      const showConfetti =
        curMatch.phase === RoundPhase.ROUND_RESULT || curShell === 'gameover';
      if (showConfetti) {
        for (let i = 0; i < MAX_CONFETTI; i++) {
          const p = confettiPool[i];
          p.x += p.vx * dt;
          p.y += p.vy * dt;
          p.rotation += p.vRot * dt;
          if (p.y > h) {
            p.y = -10;
            p.x = (i * 73) % Math.max(300, w);
          }
          ctx.save();
          ctx.translate(p.x % w, p.y);
          ctx.rotate(p.rotation);
          ctx.fillStyle = p.color;
          ctx.fillRect(-p.size / 2, -p.size / 2, p.size, p.size * 0.65);
          ctx.restore();
        }
      }

      animId = requestAnimationFrame(renderFrame);
    };

    animId = requestAnimationFrame(renderFrame);

    return () => {
      cancelAnimationFrame(animId);
      window.removeEventListener('resize', resizeCanvas);
      canvas.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointerup', onPointerUpOrCancel);
      window.removeEventListener('pointercancel', onPointerUpOrCancel);
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      data-testid="tabletop-25d-canvas"
      className="fixed inset-0 w-screen h-screen block z-0 touch-none"
      aria-label="2.5D Village Mela Tabletop Canvas"
    />
  );
};
