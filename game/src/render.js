// Canvas2D renderer for Karang Senja FC (1280x720): stadium stands with reactive crowd,
// mowed pitch with marked areas, rippling goal nets, 3D-lofted ball with speed trail,
// readable kits & stamina/charge indicators, broadcast scoreboard, and match screens.

import { AD_BOARDS, BALL_SPEC, CANVAS, COLORS, GOAL, MATCH, PITCH, PLAYER_SPEC, TEAMS } from './config.js';
import { formatClock } from './world.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_END = 'end';

function buildCrowdSeats() {
  const seats = [];
  const palette = ['#14b8a6', '#0f766e', '#f59e0b', '#e2e8f0', '#ef4444', '#dc2626', '#38bdf8', '#94a3b8'];
  let seed = 0x51a7b3c9;
  const nextRand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };

  // Top stands (3 rows)
  for (let row = 0; row < 3; row += 1) {
    const y = 20 + row * 17;
    for (let x = 76; x <= CANVAS.width - 76; x += 18) {
      if (x > 420 && x < 860 && row < 2) continue; // Keep area behind scoreboard clean
      const bias = x < CANVAS.width * 0.5 ? (nextRand() < 0.65 ? 0 : 2) : (nextRand() < 0.65 ? 4 : 3);
      const color = palette[(bias + Math.floor(nextRand() * 3)) % palette.length];
      seats.push({ x: x + (nextRand() - 0.5) * 5, y, color, phase: nextRand() * Math.PI * 2, band: 'top' });
    }
  }

  // Bottom stands (2 rows)
  for (let row = 0; row < 2; row += 1) {
    const y = 674 + row * 17;
    for (let x = 86; x <= CANVAS.width - 86; x += 19) {
      if (x > 240 && x < 1040 && row === 1) continue; // Space for bottom HUD bar
      const bias = x < CANVAS.width * 0.5 ? 0 : 4;
      const color = palette[(bias + Math.floor(nextRand() * 4)) % palette.length];
      seats.push({ x: x + (nextRand() - 0.5) * 5, y, color, phase: nextRand() * Math.PI * 2, band: 'bottom' });
    }
  }

  return seats;
}

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  const crowdSeats = buildCrowdSeats();

  function drawRoundedRect(x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + w - r, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + r);
    ctx.lineTo(x + w, y + h - r);
    ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    ctx.lineTo(x + r, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - r);
    ctx.lineTo(x, y + r);
    ctx.quadraticCurveTo(x, y, x + r, y);
    ctx.closePath();
  }

  function drawStadiumAndCrowd(state) {
    ctx.fillStyle = COLORS.stadiumBg;
    ctx.fillRect(0, 0, CANVAS.width, CANVAS.height);

    // Concrete terraces behind touchlines
    ctx.fillStyle = COLORS.stadiumDeck;
    ctx.fillRect(36, 8, CANVAS.width - 72, 76);
    ctx.fillRect(36, 652, CANVAS.width - 72, 60);

    // Terrace step lines
    ctx.strokeStyle = 'rgba(255,255,255,0.06)';
    ctx.lineWidth = 1;
    for (const y of [28, 46, 64, 676, 694]) {
      ctx.beginPath();
      ctx.moveTo(42, y);
      ctx.lineTo(CANVAS.width - 42, y);
      ctx.stroke();
    }

    // Reactive spectators
    const excite = state.effects.crowdExcitement;
    const phase = state.effects.crowdPhase;
    for (let i = 0; i < crowdSeats.length; i += 1) {
      const s = crowdSeats[i];
      const jump = Math.abs(Math.sin(phase + s.phase)) * (1.2 + excite * 7.5);
      const y = s.y - jump;

      ctx.fillStyle = s.color;
      ctx.beginPath();
      ctx.arc(s.x, y, 4.4, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = 'rgba(255, 241, 214, 0.85)';
      ctx.beginPath();
      ctx.arc(s.x, y - 3.6, 2.2, 0, Math.PI * 2);
      ctx.fill();

      // Camera flashes in the stands during big moments
      if (excite > 0.55 && Math.sin(phase * 3.1 + i * 17.3) > 0.96) {
        ctx.fillStyle = 'rgba(255, 255, 255, 0.92)';
        ctx.beginPath();
        ctx.arc(s.x, y - 2, 5.5, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Perimeter LED advertising boards (top & bottom)
    drawAdBoards(82);
    drawAdBoards(644);
  }

  function drawAdBoards(y) {
    const startX = PITCH.left;
    const boardW = PITCH.width / AD_BOARDS.length;
    ctx.font = '700 10px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (let i = 0; i < AD_BOARDS.length; i += 1) {
      const bx = startX + i * boardW;
      ctx.fillStyle = i % 2 === 0 ? '#0d2630' : '#1e1b2e';
      ctx.fillRect(bx + 1, y, boardW - 2, 14);
      ctx.strokeStyle = i % 2 === 0 ? 'rgba(20, 184, 166, 0.45)' : 'rgba(245, 158, 11, 0.45)';
      ctx.lineWidth = 1;
      ctx.strokeRect(bx + 1, y, boardW - 2, 14);
      ctx.fillStyle = i % 2 === 0 ? '#99f6e4' : '#fde68a';
      ctx.fillText(AD_BOARDS[i], bx + boardW / 2, y + 7.5);
    }
  }

  function drawPitch() {
    // Outer grass apron
    ctx.fillStyle = COLORS.pitchBorder;
    ctx.fillRect(PITCH.left - 34, PITCH.top - 8, PITCH.width + 68, PITCH.height + 16);

    // Mowed grass stripes
    const stripeW = PITCH.width / PITCH.stripes;
    for (let i = 0; i < PITCH.stripes; i += 1) {
      ctx.fillStyle = i % 2 === 0 ? COLORS.pitchLight : COLORS.pitchDark;
      ctx.fillRect(PITCH.left + i * stripeW, PITCH.top, stripeW + 0.5, PITCH.height);
    }

    // Subtle stadium dusk floodlight glow from the 4 corners
    const corners = [
      [PITCH.left, PITCH.top, 'rgba(251, 191, 36, 0.11)'],
      [PITCH.right, PITCH.top, 'rgba(56, 189, 248, 0.08)'],
      [PITCH.left, PITCH.bottom, 'rgba(251, 191, 36, 0.09)'],
      [PITCH.right, PITCH.bottom, 'rgba(56, 189, 248, 0.08)'],
    ];
    for (const [cx, cy, color] of corners) {
      const grad = ctx.createRadialGradient(cx, cy, 20, cx, cy, 360);
      grad.addColorStop(0, color);
      grad.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = grad;
      ctx.fillRect(PITCH.left, PITCH.top, PITCH.width, PITCH.height);
    }

    // Pitch white markings
    ctx.strokeStyle = COLORS.lineWhite;
    ctx.fillStyle = COLORS.lineWhite;
    ctx.lineWidth = 2.5;

    // Outer boundary
    ctx.strokeRect(PITCH.left, PITCH.top, PITCH.width, PITCH.height);

    // Halfway line
    ctx.beginPath();
    ctx.moveTo(PITCH.centerX, PITCH.top);
    ctx.lineTo(PITCH.centerX, PITCH.bottom);
    ctx.stroke();

    // Centre circle and spot
    ctx.beginPath();
    ctx.arc(PITCH.centerX, PITCH.centerY, PITCH.centerRadius, 0, Math.PI * 2);
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(PITCH.centerX, PITCH.centerY, 4.5, 0, Math.PI * 2);
    ctx.fill();

    // Left penalty box & 6-yard box
    const penTop = PITCH.centerY - PITCH.penaltyHeight / 2;
    const goalAreaTop = PITCH.centerY - PITCH.goalAreaHeight / 2;
    ctx.strokeRect(PITCH.left, penTop, PITCH.penaltyWidth, PITCH.penaltyHeight);
    ctx.strokeRect(PITCH.left, goalAreaTop, PITCH.goalAreaWidth, PITCH.goalAreaHeight);

    // Right penalty box & 6-yard box
    ctx.strokeRect(PITCH.right - PITCH.penaltyWidth, penTop, PITCH.penaltyWidth, PITCH.penaltyHeight);
    ctx.strokeRect(PITCH.right - PITCH.goalAreaWidth, goalAreaTop, PITCH.goalAreaWidth, PITCH.goalAreaHeight);

    // Penalty spots
    const leftSpotX = PITCH.left + PITCH.penaltySpotOffset;
    const rightSpotX = PITCH.right - PITCH.penaltySpotOffset;
    ctx.beginPath();
    ctx.arc(leftSpotX, PITCH.centerY, 3.8, 0, Math.PI * 2);
    ctx.arc(rightSpotX, PITCH.centerY, 3.8, 0, Math.PI * 2);
    ctx.fill();

    // Penalty arcs (D-arcs outside boxes)
    const arcRadius = 68;
    const dxPen = PITCH.penaltyWidth - PITCH.penaltySpotOffset;
    const arcAngle = Math.acos(dxPen / arcRadius);
    ctx.beginPath();
    ctx.arc(leftSpotX, PITCH.centerY, arcRadius, -arcAngle, arcAngle);
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(rightSpotX, PITCH.centerY, arcRadius, Math.PI - arcAngle, Math.PI + arcAngle);
    ctx.stroke();

    // Corner arcs & flags
    const r = PITCH.cornerRadius;
    ctx.beginPath();
    ctx.arc(PITCH.left, PITCH.top, r, 0, Math.PI / 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(PITCH.right, PITCH.top, r, Math.PI / 2, Math.PI);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(PITCH.right, PITCH.bottom, r, Math.PI, Math.PI * 1.5);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(PITCH.left, PITCH.bottom, r, Math.PI * 1.5, Math.PI * 2);
    ctx.stroke();

    const flagCorners = [
      [PITCH.left, PITCH.top, '#f59e0b'],
      [PITCH.right, PITCH.top, '#ef4444'],
      [PITCH.left, PITCH.bottom, '#f59e0b'],
      [PITCH.right, PITCH.bottom, '#ef4444'],
    ];
    for (const [fx, fy, col] of flagCorners) {
      ctx.fillStyle = col;
      ctx.beginPath();
      ctx.moveTo(fx, fy);
      ctx.lineTo(fx + (fx < PITCH.centerX ? -9 : 9), fy - 5);
      ctx.lineTo(fx, fy - 10);
      ctx.closePath();
      ctx.fill();
    }
  }

  function drawGoal(side, ripple, time) {
    const isLeft = side === 'left';
    const lineX = isLeft ? PITCH.left : PITCH.right;
    const backX = isLeft ? PITCH.left - GOAL.depth : PITCH.right + GOAL.depth;
    const xMin = Math.min(lineX, backX);
    const wave = ripple * 9;

    // Goal interior turf shadow
    ctx.fillStyle = 'rgba(8, 22, 16, 0.36)';
    ctx.fillRect(xMin, GOAL.top, GOAL.depth, GOAL.width);

    // Rippling net grid
    ctx.strokeStyle = ripple > 0.1 ? 'rgba(255, 255, 255, 0.72)' : COLORS.goalNet;
    ctx.lineWidth = 1.25;

    // Vertical net chords
    const cols = 4;
    for (let c = 1; c <= cols; c += 1) {
      const t = c / cols;
      const nx = lineX + (backX - lineX) * t;
      ctx.beginPath();
      for (let y = GOAL.top; y <= GOAL.bottom; y += 12) {
        const offset = Math.sin((y - GOAL.top) * 0.11 + time * 24) * wave * t;
        if (y === GOAL.top) ctx.moveTo(nx + offset, y);
        else ctx.lineTo(nx + offset, y);
      }
      ctx.stroke();
    }

    // Horizontal net chords
    for (let y = GOAL.top + 14; y < GOAL.bottom; y += 14) {
      const midOffset = Math.sin(time * 22 + y * 0.14) * wave;
      ctx.beginPath();
      ctx.moveTo(lineX, y);
      ctx.quadraticCurveTo((lineX + backX) / 2, y + midOffset, backX + (isLeft ? -Math.abs(midOffset) * 0.6 : Math.abs(midOffset) * 0.6), y);
      ctx.stroke();
    }

    // Metal frame
    ctx.strokeStyle = COLORS.goalFrame;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(lineX, GOAL.top);
    ctx.lineTo(backX, GOAL.top);
    ctx.lineTo(backX, GOAL.bottom);
    ctx.lineTo(lineX, GOAL.bottom);
    ctx.stroke();

    // Goalposts
    for (const py of [GOAL.top, GOAL.bottom]) {
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(lineX, py, GOAL.postRadius, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#334155';
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }
  }

  function drawPassGuide(state) {
    const ball = state.ball;
    if (!ball.ownerId || !state.passPreviewId) return;
    const owner = state.players.find((p) => p.id === ball.ownerId);
    const target = state.players.find((p) => p.id === state.passPreviewId);
    if (!owner || !target || owner.team !== 'home') return;

    ctx.save();
    ctx.strokeStyle = 'rgba(250, 204, 21, 0.35)';
    ctx.lineWidth = 2;
    ctx.setLineDash([7, 7]);
    ctx.beginPath();
    ctx.moveTo(owner.x, owner.y);
    ctx.lineTo(target.x, target.y);
    ctx.stroke();

    // Target receiver ring
    ctx.strokeStyle = 'rgba(250, 204, 21, 0.75)';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.arc(target.x, target.y, PLAYER_SPEC.radius + 7, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  function drawPlayer(p, isControlled, chargeRatio, hasBall, time) {
    const team = TEAMS[p.team];
    const isKeeper = p.role === 'GK';
    const jersey = isKeeper ? team.keeperJersey : team.primary;
    const trim = isKeeper ? team.keeperAccent : team.accent;
    const r = PLAYER_SPEC.radius;

    // Ground shadow
    ctx.fillStyle = 'rgba(0, 0, 0, 0.32)';
    ctx.beginPath();
    ctx.ellipse(p.x + 2, p.y + 8, r * 0.95, r * 0.56, 0, 0, Math.PI * 2);
    ctx.fill();

    // Controlled player indicator ring + stamina arc + charge arc
    if (isControlled) {
      ctx.strokeStyle = COLORS.gold;
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.arc(p.x, p.y + 2, r + 7, 0, Math.PI * 2);
      ctx.stroke();

      // Overhead triangle pointer
      const bob = Math.sin(time * 6) * 2;
      ctx.fillStyle = COLORS.gold;
      ctx.beginPath();
      ctx.moveTo(p.x, p.y - r - 8 + bob);
      ctx.lineTo(p.x - 6, p.y - r - 17 + bob);
      ctx.lineTo(p.x + 6, p.y - r - 17 + bob);
      ctx.closePath();
      ctx.fill();

      // Small stamina bar under controlled player
      const barW = 30;
      const barH = 4;
      const bx = p.x - barW / 2;
      const by = p.y + r + 11;
      const stamRatio = Math.max(0, Math.min(1, p.stamina / PLAYER_SPEC.staminaMax));
      ctx.fillStyle = 'rgba(15, 23, 42, 0.8)';
      ctx.fillRect(bx - 1, by - 1, barW + 2, barH + 2);
      ctx.fillStyle = stamRatio > 0.35 ? '#22c55e' : stamRatio > 0.16 ? '#f59e0b' : '#ef4444';
      ctx.fillRect(bx, by, barW * stamRatio, barH);

      // Shot power charge arc
      if (hasBall && chargeRatio > 0.02) {
        const startA = -Math.PI / 2;
        const endA = startA + Math.PI * 2 * chargeRatio;
        ctx.strokeStyle = chargeRatio < 0.55 ? '#22c55e' : chargeRatio < 0.85 ? '#f59e0b' : '#ef4444';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.arc(p.x, p.y + 2, r + 12, startA, endA);
        ctx.stroke();
      }
    }

    // Animated boots / stride
    const speed = Math.hypot(p.vx, p.vy);
    const stride = speed > 20 ? Math.sin(p.animPhase) * 5.5 : 0;
    const cosF = Math.cos(p.facing);
    const sinF = Math.sin(p.facing);
    const perpX = -sinF;
    const perpY = cosF;

    ctx.fillStyle = '#0f172a';
    ctx.beginPath();
    ctx.arc(p.x + perpX * 6 + cosF * stride, p.y + perpY * 6 + sinF * stride + 3, 4.2, 0, Math.PI * 2);
    ctx.arc(p.x - perpX * 6 - cosF * stride, p.y - perpY * 6 - sinF * stride + 3, 4.2, 0, Math.PI * 2);
    ctx.fill();

    // Jersey torso & shoulders
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(p.facing);

    // Diving / tackling stretch
    const stretch = p.diveTimer > 0 || p.tackleTimer > 0 ? 1.24 : 1.0;
    ctx.scale(stretch, 1 / Math.sqrt(stretch));

    // Body ellipse
    ctx.fillStyle = jersey;
    ctx.beginPath();
    ctx.ellipse(0, 0, r * 0.86, r * 1.02, 0, 0, Math.PI * 2);
    ctx.fill();

    // Shoulder accent stripes
    ctx.fillStyle = trim;
    ctx.fillRect(-5, -r * 0.96, 10, 4);
    ctx.fillRect(-5, r * 0.96 - 4, 10, 4);

    // Crisp dark outline for high readability
    ctx.strokeStyle = 'rgba(15, 23, 42, 0.85)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(0, 0, r * 0.86, r * 1.02, 0, 0, Math.PI * 2);
    ctx.stroke();

    // Goalkeeper gloves
    if (isKeeper) {
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(r * 0.65, -r * 0.72, 4, 0, Math.PI * 2);
      ctx.arc(r * 0.65, r * 0.72, 4, 0, Math.PI * 2);
      ctx.fill();
    }

    // Head offset slightly forward
    ctx.fillStyle = '#d6a37a';
    ctx.beginPath();
    ctx.arc(4.5, 0, 6.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#1e293b';
    ctx.beginPath();
    ctx.arc(3.0, 0, 5.4, Math.PI * 0.45, Math.PI * 1.55);
    ctx.fill();
    ctx.restore();

    // Readable jersey number badge
    ctx.font = '800 11px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = isKeeper ? '#0f172a' : '#ffffff';
    ctx.fillText(String(p.number), p.x - cosF * 4.5, p.y - sinF * 4.5);
  }

  function drawBall(ball) {
    // Speed-based trail
    if (ball.trail.length > 1) {
      for (let i = 0; i < ball.trail.length; i += 1) {
        const pt = ball.trail[i];
        const ratio = (i + 1) / ball.trail.length;
        const py = pt.y - pt.z * 0.68;
        const radius = BALL_SPEC.radius * (0.35 + ratio * 0.65);
        ctx.fillStyle = pt.speed > 560
          ? `rgba(251, 191, 36, ${ratio * 0.48})`
          : `rgba(241, 245, 249, ${ratio * 0.34})`;
        ctx.beginPath();
        ctx.arc(pt.x, py, radius, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Ground shadow separates as ball rises (z > 0)
    const shadowScale = Math.max(0.45, 1 - ball.z * 0.0045);
    ctx.fillStyle = `rgba(0, 0, 0, ${Math.max(0.16, 0.4 - ball.z * 0.002)})`;
    ctx.beginPath();
    ctx.ellipse(ball.x + 2, ball.y + 4, BALL_SPEC.radius * 1.05 * shadowScale, BALL_SPEC.radius * 0.65 * shadowScale, 0, 0, Math.PI * 2);
    ctx.fill();

    // Lofted ball position and perspective scale
    const drawY = ball.y - ball.z * 0.68;
    const drawR = BALL_SPEC.radius * (1 + Math.min(0.45, ball.z * 0.0045));

    ctx.save();
    ctx.translate(ball.x, drawY);

    // Base sphere
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(0, 0, drawR, 0, Math.PI * 2);
    ctx.fill();

    // Rotating classic dark pentagon patches
    ctx.rotate(ball.rotation);
    ctx.fillStyle = '#1e293b';
    ctx.beginPath();
    ctx.arc(0, 0, drawR * 0.36, 0, Math.PI * 2);
    ctx.fill();
    for (let i = 0; i < 5; i += 1) {
      const a = (i * Math.PI * 2) / 5;
      ctx.beginPath();
      ctx.arc(Math.cos(a) * drawR * 0.78, Math.sin(a) * drawR * 0.78, drawR * 0.24, 0, Math.PI * 2);
      ctx.fill();
    }

    // Crisp rim outline
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(0, 0, drawR, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  function drawParticles(particles) {
    for (let i = 0; i < particles.length; i += 1) {
      const pt = particles[i];
      const alpha = Math.max(0, pt.life / pt.maxLife);
      ctx.globalAlpha = alpha;
      ctx.fillStyle = pt.color;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, pt.size, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  function drawScoreboard(state) {
    const w = 440;
    const h = 56;
    const x = (CANVAS.width - w) / 2;
    const y = 12;

    // Outer broadcast bar
    drawRoundedRect(x, y, w, h, 10);
    ctx.fillStyle = COLORS.hudPanel;
    ctx.fill();
    ctx.strokeStyle = COLORS.hudBorder;
    ctx.lineWidth = 1.5;
    ctx.stroke();

    // Home team badge (Teal)
    drawRoundedRect(x + 8, y + 8, 128, h - 16, 6);
    ctx.fillStyle = TEAMS.home.primary;
    ctx.fill();
    ctx.fillStyle = TEAMS.home.accent;
    ctx.fillRect(x + 8, y + 8, 6, h - 16);

    ctx.font = '800 15px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#ffffff';
    ctx.fillText(TEAMS.home.shortName, x + 22, y + h / 2 - 6);
    ctx.font = '600 9px system-ui, sans-serif';
    ctx.fillStyle = '#ccfbf1';
    ctx.fillText('KARANG SENJA', x + 22, y + h / 2 + 10);

    // Home score
    ctx.font = '900 28px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffffff';
    ctx.fillText(String(state.score.home), x + 158, y + h / 2 + 1);

    // Center clock block
    drawRoundedRect(x + 178, y + 7, 84, h - 14, 6);
    ctx.fillStyle = 'rgba(15, 23, 42, 0.95)';
    ctx.fill();
    ctx.font = '800 20px ui-monospace, SFMono-Regular, monospace';
    ctx.fillStyle = state.clock <= 15 && state.phase === 'live' ? '#f87171' : '#f8fafc';
    ctx.fillText(formatClock(state.clock), x + 220, y + 25);

    const phaseLabel = state.phase === 'goal'
      ? 'GOAL!'
      : state.phase === 'fulltime'
        ? 'FULL TIME'
        : state.phase === 'kickoff'
          ? 'KICK OFF'
          : state.clock > MATCH.durationSeconds / 2
            ? '1ST HALF'
            : '2ND HALF';
    ctx.font = '800 9px system-ui, sans-serif';
    ctx.fillStyle = state.phase === 'goal' ? COLORS.gold : COLORS.textMuted;
    ctx.fillText(phaseLabel, x + 220, y + 43);

    // Away score
    ctx.font = '900 28px system-ui, sans-serif';
    ctx.fillStyle = '#ffffff';
    ctx.fillText(String(state.score.away), x + 282, y + h / 2 + 1);

    // Away team badge (Red)
    drawRoundedRect(x + w - 136, y + 8, 128, h - 16, 6);
    ctx.fillStyle = TEAMS.away.primary;
    ctx.fill();
    ctx.fillStyle = TEAMS.away.accent;
    ctx.fillRect(x + w - 14, y + 8, 6, h - 16);

    ctx.font = '800 15px system-ui, sans-serif';
    ctx.textAlign = 'right';
    ctx.fillStyle = '#ffffff';
    ctx.fillText(TEAMS.away.shortName, x + w - 22, y + h / 2 - 6);
    ctx.font = '600 9px system-ui, sans-serif';
    ctx.fillStyle = '#fee2e2';
    ctx.fillText('BADAI UTARA', x + w - 22, y + h / 2 + 10);
  }

  function drawBottomHud(state) {
    const controlled = state.players.find((p) => p.id === state.controlledId);
    if (!controlled) return;

    const w = 780;
    const h = 34;
    const x = (CANVAS.width - w) / 2;
    const y = CANVAS.height - h - 10;

    drawRoundedRect(x, y, w, h, 8);
    ctx.fillStyle = COLORS.hudPanel;
    ctx.fill();
    ctx.strokeStyle = COLORS.hudBorder;
    ctx.lineWidth = 1;
    ctx.stroke();

    // Active player label
    ctx.font = '800 12px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = TEAMS.home.secondary;
    ctx.fillText(`#${controlled.number} ${controlled.name}`, x + 14, y + h / 2);

    // Stamina meter
    const sx = x + 146;
    const sw = 88;
    const ratio = Math.max(0, Math.min(1, controlled.stamina / PLAYER_SPEC.staminaMax));
    ctx.font = '700 9px system-ui, sans-serif';
    ctx.fillStyle = COLORS.textMuted;
    ctx.fillText('STAMINA', sx, y + 10);
    ctx.fillStyle = 'rgba(30, 41, 59, 0.95)';
    ctx.fillRect(sx, y + 17, sw, 7);
    ctx.fillStyle = ratio > 0.35 ? '#14b8a6' : ratio > 0.16 ? '#f59e0b' : '#ef4444';
    ctx.fillRect(sx, y + 17, sw * ratio, 7);

    // Controls hint
    ctx.font = '600 11px system-ui, sans-serif';
    ctx.textAlign = 'right';
    ctx.fillStyle = '#cbd5e1';
    ctx.fillText('WASD/Arrows Move • Shift Sprint • Space/J Pass • Hold/K Shoot • Q Switch • Click', x + w - 14, y + h / 2);
  }

  function drawGoalCelebration(state) {
    const fx = state.effects;
    if (fx.goalFlash > 0.01 && fx.lastGoalTeam) {
      const rgb = fx.lastGoalTeam === 'home' ? '20, 184, 166' : '239, 68, 68';
      ctx.fillStyle = `rgba(${rgb}, ${fx.goalFlash * 0.28})`;
      ctx.fillRect(0, 0, CANVAS.width, CANVAS.height);
    }

    if (fx.goalBannerTimer > 0.01 && fx.lastGoalTeam) {
      const team = TEAMS[fx.lastGoalTeam];
      const bw = 490;
      const bh = 98;
      const bx = (CANVAS.width - bw) / 2;
      const by = 114;

      drawRoundedRect(bx, by, bw, bh, 14);
      ctx.fillStyle = 'rgba(9, 17, 25, 0.92)';
      ctx.fill();
      ctx.strokeStyle = team.secondary;
      ctx.lineWidth = 3;
      ctx.stroke();

      ctx.font = '900 40px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = COLORS.gold;
      ctx.fillText('GOAL!', CANVAS.width / 2, by + 36);

      ctx.font = '800 16px system-ui, sans-serif';
      ctx.fillStyle = '#ffffff';
      ctx.fillText(`${team.name}  •  ${fx.lastGoalScorer} (${fx.lastGoalMinute})`, CANVAS.width / 2, by + 74);
    }
  }

  function drawTitleOverlay() {
    ctx.fillStyle = 'rgba(7, 13, 20, 0.56)';
    ctx.fillRect(0, 0, CANVAS.width, CANVAS.height);

    const cw = 640;
    const ch = 410;
    const cx = (CANVAS.width - cw) / 2;
    const cy = (CANVAS.height - ch) / 2 + 12;

    drawRoundedRect(cx, cy, cw, ch, 18);
    ctx.fillStyle = 'rgba(11, 20, 30, 0.93)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(20, 184, 166, 0.65)';
    ctx.lineWidth = 2.5;
    ctx.stroke();

    // Accent top stripe
    ctx.fillStyle = TEAMS.home.secondary;
    ctx.fillRect(cx + 24, cy, cw - 48, 5);

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    ctx.font = '700 13px system-ui, sans-serif';
    ctx.fillStyle = COLORS.gold;
    ctx.fillText('STADION KARANG SENJA  •  PIALA NUSANTARA 5v5', CANVAS.width / 2, cy + 40);

    ctx.font = '900 54px system-ui, sans-serif';
    ctx.fillStyle = '#ffffff';
    ctx.fillText('KARANG SENJA FC', CANVAS.width / 2, cy + 98);

    // Matchup badges
    const midY = cy + 168;
    drawRoundedRect(cx + 58, midY - 26, 224, 52, 10);
    ctx.fillStyle = TEAMS.home.primary;
    ctx.fill();
    ctx.font = '800 18px system-ui, sans-serif';
    ctx.fillStyle = '#ffffff';
    ctx.fillText('KARANG SENJA', cx + 170, midY - 4);
    ctx.font = '700 11px system-ui, sans-serif';
    ctx.fillStyle = '#fde68a';
    ctx.fillText('HOME • TEAL & GOLD', cx + 170, midY + 14);

    ctx.font = '900 20px system-ui, sans-serif';
    ctx.fillStyle = COLORS.textMuted;
    ctx.fillText('VS', CANVAS.width / 2, midY);

    drawRoundedRect(cx + cw - 282, midY - 26, 224, 52, 10);
    ctx.fillStyle = TEAMS.away.primary;
    ctx.fill();
    ctx.font = '800 18px system-ui, sans-serif';
    ctx.fillStyle = '#ffffff';
    ctx.fillText('BADAI UTARA', cx + cw - 170, midY - 4);
    ctx.font = '700 11px system-ui, sans-serif';
    ctx.fillStyle = '#fee2e2';
    ctx.fillText('AWAY • CRIMSON RED', cx + cw - 170, midY + 14);

    // Controls summary box
    drawRoundedRect(cx + 26, cy + 220, cw - 52, 88, 10);
    ctx.fillStyle = 'rgba(15, 23, 42, 0.85)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.22)';
    ctx.lineWidth = 1;
    ctx.stroke();

    ctx.font = '700 11.5px system-ui, sans-serif';
    ctx.fillStyle = '#e2e8f0';
    ctx.fillText('KEYBOARD: WASD / Arrows Move • Shift Sprint • Space / J Pass • Hold Space / K Shoot • Q Switch', CANVAS.width / 2, cy + 248);
    ctx.fillStyle = '#94a3b8';
    ctx.fillText('MOUSE: Click Pitch to Move • Click Teammate to Pass • Hold Click to Charge Rising Shot', CANVAS.width / 2, cy + 278);

    // CTA button
    drawRoundedRect(cx + 155, cy + 332, cw - 310, 52, 12);
    ctx.fillStyle = COLORS.gold;
    ctx.fill();
    ctx.font = '900 18px system-ui, sans-serif';
    ctx.fillStyle = '#0f172a';
    ctx.fillText('KICK OFF  (ENTER / CLICK)', CANVAS.width / 2, cy + 358);
  }

  function drawFullTimeOverlay(state) {
    ctx.fillStyle = 'rgba(7, 13, 20, 0.68)';
    ctx.fillRect(0, 0, CANVAS.width, CANVAS.height);

    const cw = 660;
    const ch = 468;
    const cx = (CANVAS.width - cw) / 2;
    const cy = (CANVAS.height - ch) / 2 + 12;

    drawRoundedRect(cx, cy, cw, ch, 18);
    ctx.fillStyle = 'rgba(11, 20, 30, 0.95)';
    ctx.fill();
    ctx.strokeStyle = COLORS.gold;
    ctx.lineWidth = 2.5;
    ctx.stroke();

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    const winnerText = state.score.home > state.score.away
      ? 'KARANG SENJA VICTORY!'
      : state.score.away > state.score.home
        ? 'BADAI UTARA VICTORY'
        : 'FULL TIME DRAW';

    ctx.font = '800 14px system-ui, sans-serif';
    ctx.fillStyle = COLORS.gold;
    ctx.fillText('FULL TIME  •  STADION KARANG SENJA', CANVAS.width / 2, cy + 36);

    ctx.font = '900 32px system-ui, sans-serif';
    ctx.fillStyle = '#ffffff';
    ctx.fillText(winnerText, CANVAS.width / 2, cy + 74);

    // Final score panel
    drawRoundedRect(cx + 46, cy + 102, cw - 92, 74, 12);
    ctx.fillStyle = 'rgba(15, 23, 42, 0.92)';
    ctx.fill();

    ctx.font = '800 20px system-ui, sans-serif';
    ctx.fillStyle = TEAMS.home.secondary;
    ctx.textAlign = 'left';
    ctx.fillText('KARANG SENJA', cx + 70, cy + 139);

    ctx.font = '900 44px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffffff';
    ctx.fillText(`${state.score.home}  -  ${state.score.away}`, CANVAS.width / 2, cy + 140);

    ctx.font = '800 20px system-ui, sans-serif';
    ctx.fillStyle = TEAMS.away.secondary;
    ctx.textAlign = 'right';
    ctx.fillText('BADAI UTARA', cx + cw - 70, cy + 139);

    // Goal scorers line
    ctx.textAlign = 'center';
    ctx.font = '600 12px system-ui, sans-serif';
    ctx.fillStyle = '#cbd5e1';
    const goalSummary = state.goalLog.length > 0
      ? state.goalLog.slice(-4).map((g) => `${TEAMS[g.team].shortName} ${g.scorer} ${g.minute}`).join('   •   ')
      : 'No goals scored in regulation time';
    ctx.fillText(goalSummary, CANVAS.width / 2, cy + 198);

    // Match statistics
    const totalPoss = state.stats.possessionTime.home + state.stats.possessionTime.away;
    const homePoss = Math.round((state.stats.possessionTime.home / totalPoss) * 100);
    const awayPoss = 100 - homePoss;
    const rows = [
      ['POSSESSION', `${homePoss}%`, `${awayPoss}%`, homePoss, awayPoss],
      ['SHOTS', String(state.stats.shots.home), String(state.stats.shots.away), state.stats.shots.home, state.stats.shots.away],
      ['ON TARGET', String(state.stats.shotsOnTarget.home), String(state.stats.shotsOnTarget.away), state.stats.shotsOnTarget.home, state.stats.shotsOnTarget.away],
      ['PASSES', String(state.stats.passes.home), String(state.stats.passes.away), state.stats.passes.home, state.stats.passes.away],
      ['TACKLES', String(state.stats.tackles.home), String(state.stats.tackles.away), state.stats.tackles.home, state.stats.tackles.away],
    ];

    let ry = cy + 234;
    for (const [label, hText, aText, hVal, aVal] of rows) {
      ctx.font = '800 14px system-ui, sans-serif';
      ctx.textAlign = 'left';
      ctx.fillStyle = '#99f6e4';
      ctx.fillText(hText, cx + 68, ry);

      ctx.font = '700 12px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = COLORS.textMuted;
      ctx.fillText(label, CANVAS.width / 2, ry);

      ctx.font = '800 14px system-ui, sans-serif';
      ctx.textAlign = 'right';
      ctx.fillStyle = '#fecaca';
      ctx.fillText(aText, cx + cw - 68, ry);

      // Dual comparison bar
      const barY = ry + 12;
      const barW = cw - 136;
      const barX = cx + 68;
      const sum = Math.max(1, hVal + aVal);
      const splitW = (hVal / sum) * barW;
      ctx.fillStyle = TEAMS.home.secondary;
      ctx.fillRect(barX, barY, splitW, 4);
      ctx.fillStyle = TEAMS.away.secondary;
      ctx.fillRect(barX + splitW, barY, barW - splitW, 4);

      ry += 32;
    }

    // Play again CTA
    drawRoundedRect(cx + 165, cy + ch - 66, cw - 330, 48, 12);
    ctx.fillStyle = COLORS.gold;
    ctx.fill();
    ctx.textAlign = 'center';
    ctx.font = '900 17px system-ui, sans-serif';
    ctx.fillStyle = '#0f172a';
    ctx.fillText('PLAY AGAIN  (ENTER / CLICK)', CANVAS.width / 2, cy + ch - 42);
  }

  function render(state, screen) {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const rect = canvas.getBoundingClientRect();
    const cssW = Math.max(1, Math.round(rect.width || CANVAS.width));
    const cssH = Math.max(1, Math.round(rect.height || CANVAS.height));
    const targetW = Math.round(cssW * dpr);
    const targetH = Math.round(cssH * dpr);
    if (canvas.width !== targetW || canvas.height !== targetH) {
      canvas.width = targetW;
      canvas.height = targetH;
    }

    ctx.save();
    ctx.fillStyle = COLORS.stadiumBg;
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    const scale = Math.min(canvas.width / CANVAS.width, canvas.height / CANVAS.height);
    const offsetX = (canvas.width - CANVAS.width * scale) / 2;
    const offsetY = (canvas.height - CANVAS.height * scale) / 2;
    ctx.translate(offsetX, offsetY);
    ctx.scale(scale, scale);

    // Apply camera shake on goals / shots / post hits
    if (state.effects.shake > 0.1) {
      const s = state.effects.shake;
      const sx = Math.sin(state.time * 57) * s;
      const sy = Math.cos(state.time * 63) * s;
      ctx.translate(sx, sy);
    }

    drawStadiumAndCrowd(state);
    drawPitch();
    drawGoal('left', state.effects.netRipple.left, state.time);
    drawGoal('right', state.effects.netRipple.right, state.time);

    if (screen === SCREEN_PLAY) {
      drawPassGuide(state);
    }

    // Draw players sorted by Y for natural 3/4 overlap
    const sorted = [...state.players].sort((a, b) => a.y - b.y);
    for (let i = 0; i < sorted.length; i += 1) {
      const p = sorted[i];
      const isCtrl = screen === SCREEN_PLAY && p.id === state.controlledId;
      const hasBall = state.ball.ownerId === p.id;
      drawPlayer(p, isCtrl, state.chargeRatio, hasBall, state.time);
    }

    drawBall(state.ball);
    drawParticles(state.effects.particles);
    drawScoreboard(state);

    if (screen === SCREEN_PLAY) {
      drawBottomHud(state);
      drawGoalCelebration(state);
    } else if (screen === SCREEN_TITLE) {
      drawTitleOverlay();
    } else if (screen === SCREEN_END) {
      drawFullTimeOverlay(state);
    }

    ctx.restore();
  }

  return { render };
}
