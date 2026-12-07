// Core match simulation for Karang Senja FC: teams, 3D ball physics (loft & curve),
// passing with lead, charged shooting, pressing/tackling, stamina, AI, and match rules.

import { BALL_SPEC, GOAL, MATCH, PITCH, PLAYER_SPEC, TEAMS } from './config.js';
import { createRng } from './random.js';

export const EVENT_PASS = 1 << 0;
export const EVENT_SHOT = 1 << 1;
export const EVENT_GOAL = 1 << 2;
export const EVENT_POST = 1 << 3;
export const EVENT_TACKLE = 1 << 4;
export const EVENT_WHISTLE = 1 << 5;
export const EVENT_FULLTIME = 1 << 6;

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

function normalize(x, y) {
  const len = Math.hypot(x, y);
  if (len < 1e-6) return { x: 0, y: 0, len: 0 };
  return { x: x / len, y: y / len, len };
}

export function formatClock(seconds) {
  const safe = Math.max(0, Math.ceil(seconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function formatMatchMinute(remainingSeconds) {
  const elapsed = clamp(MATCH.durationSeconds - remainingSeconds, 0, MATCH.durationSeconds);
  const minute = Math.max(1, Math.min(90, Math.ceil((elapsed / MATCH.durationSeconds) * 90)));
  return `${minute}'`;
}

export function createWorld(seed = 1) {
  let rng = createRng(seed);

  const state = {
    seed,
    time: 0,
    phase: 'kickoff',
    phaseTimer: MATCH.kickoffFreezeSeconds,
    kickoffTeam: 'home',
    clock: MATCH.durationSeconds,
    score: { home: 0, away: 0 },
    stats: createEmptyStats(),
    goalLog: [],
    players: [],
    ball: createInitialBall(),
    controlledId: 'home-4',
    passPreviewId: null,
    chargeRatio: 0,
    effects: {
      shake: 0,
      goalFlash: 0,
      goalBannerTimer: 0,
      lastGoalTeam: null,
      lastGoalScorer: '',
      lastGoalMinute: '',
      crowdExcitement: 0.15,
      crowdPhase: 0,
      netRipple: { left: 0, right: 0 },
      particles: [],
    },
  };

  function createEmptyStats() {
    return {
      shots: { home: 0, away: 0 },
      shotsOnTarget: { home: 0, away: 0 },
      passes: { home: 0, away: 0 },
      tackles: { home: 0, away: 0 },
      possessionTime: { home: 0.01, away: 0.01 },
    };
  }

  function createInitialBall() {
    return {
      x: PITCH.centerX,
      y: PITCH.centerY,
      z: 0,
      vx: 0,
      vy: 0,
      vz: 0,
      spin: 0,
      rotation: 0,
      ownerId: null,
      lastTouchId: null,
      lastTouchTeam: null,
      passTargetId: null,
      shotActive: false,
      shotTeam: null,
      trail: [],
    };
  }

  function buildPlayers() {
    const list = [];
    for (const teamKey of ['home', 'away']) {
      const team = TEAMS[teamKey];
      team.roster.forEach((entry, idx) => {
        const anchorX = PITCH.left + entry.anchorX * PITCH.width;
        const anchorY = PITCH.top + entry.anchorY * PITCH.height;
        list.push({
          id: `${teamKey}-${idx}`,
          team: teamKey,
          index: idx,
          number: entry.number,
          name: entry.name,
          role: entry.role,
          x: anchorX,
          y: anchorY,
          vx: 0,
          vy: 0,
          facing: team.attackDir > 0 ? 0 : Math.PI,
          stamina: PLAYER_SPEC.staminaMax,
          sprinting: false,
          tackleTimer: 0,
          tackleCooldown: 0,
          diveTimer: 0,
          diveCooldown: 0,
          passCooldown: 0,
          anchorX,
          anchorY,
          animPhase: idx * 1.1,
        });
      });
    }
    return list;
  }

  function placeKickoffFormation(kickoffTeam) {
    for (const p of state.players) {
      let x = p.anchorX;
      let y = p.anchorY;
      if (p.team === 'home' && x > PITCH.centerX - 24) {
        x = PITCH.centerX - 36;
      }
      if (p.team === 'away' && x < PITCH.centerX + 24) {
        x = PITCH.centerX + 36;
      }
      if (p.role === 'FWD' && p.team === kickoffTeam) {
        x = PITCH.centerX + (p.team === 'home' ? -18 : 18);
        y = PITCH.centerY;
      }
      if (p.role === 'MID' && p.team === kickoffTeam) {
        x = PITCH.centerX + (p.team === 'home' ? -76 : 76);
        y = PITCH.centerY - 46;
      }
      p.x = x;
      p.y = y;
      p.vx = 0;
      p.vy = 0;
      p.facing = p.team === 'home' ? 0 : Math.PI;
      p.sprinting = false;
      p.tackleTimer = 0;
      p.diveTimer = 0;
      p.passCooldown = 0;
    }

    const ball = state.ball;
    ball.x = PITCH.centerX;
    ball.y = PITCH.centerY;
    ball.z = 0;
    ball.vx = 0;
    ball.vy = 0;
    ball.vz = 0;
    ball.spin = 0;
    ball.ownerId = null;
    ball.passTargetId = null;
    ball.shotActive = false;
    ball.shotTeam = null;
    ball.trail.length = 0;

    state.controlledId = 'home-4';
    state.passPreviewId = 'home-3';
    state.chargeRatio = 0;
  }

  function reset(newSeed = state.seed) {
    state.seed = newSeed;
    rng = createRng(newSeed);
    state.time = 0;
    state.phase = 'kickoff';
    state.phaseTimer = MATCH.kickoffFreezeSeconds;
    state.kickoffTeam = 'home';
    state.clock = MATCH.durationSeconds;
    state.score = { home: 0, away: 0 };
    state.stats = createEmptyStats();
    state.goalLog = [];
    state.players = buildPlayers();
    state.ball = createInitialBall();
    state.effects.shake = 0;
    state.effects.goalFlash = 0;
    state.effects.goalBannerTimer = 0;
    state.effects.lastGoalTeam = null;
    state.effects.lastGoalScorer = '';
    state.effects.lastGoalMinute = '';
    state.effects.crowdExcitement = 0.2;
    state.effects.crowdPhase = 0;
    state.effects.netRipple.left = 0;
    state.effects.netRipple.right = 0;
    state.effects.particles = [];
    placeKickoffFormation('home');
  }

  function getPlayerById(id) {
    if (!id) return null;
    for (let i = 0; i < state.players.length; i += 1) {
      if (state.players[i].id === id) return state.players[i];
    }
    return null;
  }

  function getTeamPlayers(team) {
    const result = [];
    for (let i = 0; i < state.players.length; i += 1) {
      if (state.players[i].team === team) result.push(state.players[i]);
    }
    return result;
  }

  function spawnParticles(x, y, count, color, speedMin, speedMax, life = 0.55) {
    const list = state.effects.particles;
    for (let i = 0; i < count; i += 1) {
      if (list.length > 140) list.shift();
      const angle = rng.range(0, Math.PI * 2);
      const speed = rng.range(speedMin, speedMax);
      list.push({
        x,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        size: rng.range(2.5, 5.5),
        color,
        life,
        maxLife: life,
      });
    }
  }

  function findBestPassTarget(passer, aimX, aimY) {
    const teammates = getTeamPlayers(passer.team).filter((p) => p.id !== passer.id);
    const hasAim = Math.hypot(aimX, aimY) > 0.15;
    const dirX = hasAim ? aimX : Math.cos(passer.facing);
    const dirY = hasAim ? aimY : Math.sin(passer.facing);
    const normAim = normalize(dirX, dirY);

    let best = null;
    let bestScore = -Infinity;
    for (const mate of teammates) {
      const dx = mate.x - passer.x;
      const dy = mate.y - passer.y;
      const dist = Math.hypot(dx, dy);
      if (dist < 30) continue;
      const dot = (dx / dist) * normAim.x + (dy / dist) * normAim.y;
      const forwardBonus = ((mate.x - passer.x) * TEAMS[passer.team].attackDir) / PITCH.width;
      const distPenalty = Math.abs(dist - 230) / 560;
      const keeperPenalty = mate.role === 'GK' ? 0.55 : 0;
      const score = dot * 1.65 + forwardBonus * 0.45 - distPenalty - keeperPenalty;
      if (score > bestScore) {
        bestScore = score;
        best = mate;
      }
    }
    return best;
  }

  function passBall(passer, targetPlayer) {
    const ball = state.ball;
    const target = targetPlayer || findBestPassTarget(passer, Math.cos(passer.facing), Math.sin(passer.facing));
    if (!target) return 0;

    const rawDist = Math.hypot(target.x - passer.x, target.y - passer.y);
    const speed = clamp(rawDist * 1.55 + 220, BALL_SPEC.passSpeedMin, BALL_SPEC.passSpeedMax);
    const travelTime = clamp(rawDist / speed, 0.12, 0.62);

    // Lead the receiver along their current velocity vector.
    const leadX = clamp(target.x + target.vx * travelTime * 0.72, PITCH.left + 20, PITCH.right - 20);
    const leadY = clamp(target.y + target.vy * travelTime * 0.72, PITCH.top + 20, PITCH.bottom - 20);
    const dir = normalize(leadX - passer.x, leadY - passer.y);

    ball.ownerId = null;
    ball.lastTouchId = passer.id;
    ball.lastTouchTeam = passer.team;
    ball.passTargetId = target.id;
    ball.shotActive = false;
    ball.shotTeam = null;
    ball.x = passer.x + dir.x * (PLAYER_SPEC.radius + BALL_SPEC.radius + 2);
    ball.y = passer.y + dir.y * (PLAYER_SPEC.radius + BALL_SPEC.radius + 2);
    ball.z = 2;
    ball.vx = dir.x * speed;
    ball.vy = dir.y * speed;
    ball.vz = 58 + clamp(rawDist * 0.11, 0, 55);
    ball.spin = 0;

    passer.facing = Math.atan2(dir.y, dir.x);
    passer.passCooldown = PLAYER_SPEC.passCooldown;
    state.stats.passes[passer.team] += 1;

    if (passer.team === 'home' && target.role !== 'GK') {
      state.controlledId = target.id;
    }

    spawnParticles(ball.x, ball.y, 5, '#d9f99d', 40, 120, 0.3);
    return EVENT_PASS;
  }

  function shootBall(shooter, power, targetPoint = null) {
    const ball = state.ball;
    const clampedPower = clamp(power, 0.25, 1.0);
    const attackDir = TEAMS[shooter.team].attackDir;
    const goalX = attackDir > 0 ? PITCH.right + 16 : PITCH.left - 16;

    let aimX = goalX;
    let aimY = PITCH.centerY;
    if (targetPoint) {
      aimX = targetPoint.x;
      aimY = targetPoint.y;
    } else {
      // Aim toward the corner suggested by player's current facing/velocity.
      const yBias = clamp(Math.sin(shooter.facing) * 62 + shooter.vy * 0.14, -GOAL.width * 0.42, GOAL.width * 0.42);
      aimY = PITCH.centerY + yBias;
    }

    const dir = normalize(aimX - shooter.x, aimY - shooter.y);
    const speed = BALL_SPEC.shotSpeedMin + (BALL_SPEC.shotSpeedMax - BALL_SPEC.shotSpeedMin) * clampedPower;
    const loft = BALL_SPEC.shotLoftMin + (BALL_SPEC.shotLoftMax - BALL_SPEC.shotLoftMin) * clampedPower;

    // Curve based on lateral movement perpendicular to shot direction.
    const perpX = -dir.y;
    const perpY = dir.x;
    const lateralSpeed = shooter.vx * perpX + shooter.vy * perpY;
    const spin = clamp(lateralSpeed / 190, -1.2, 1.2) * (0.55 + clampedPower * 0.55);

    ball.ownerId = null;
    ball.lastTouchId = shooter.id;
    ball.lastTouchTeam = shooter.team;
    ball.passTargetId = null;
    ball.shotActive = true;
    ball.shotTeam = shooter.team;
    ball.x = shooter.x + dir.x * (PLAYER_SPEC.radius + BALL_SPEC.radius + 3);
    ball.y = shooter.y + dir.y * (PLAYER_SPEC.radius + BALL_SPEC.radius + 3);
    ball.z = 4;
    ball.vx = dir.x * speed;
    ball.vy = dir.y * speed;
    ball.vz = loft;
    ball.spin = spin;

    shooter.facing = Math.atan2(dir.y, dir.x);
    shooter.passCooldown = PLAYER_SPEC.passCooldown + 0.08;
    state.stats.shots[shooter.team] += 1;
    if (Math.abs(aimY - PITCH.centerY) <= GOAL.width * 0.55 && (aimX - shooter.x) * attackDir > 0) {
      state.stats.shotsOnTarget[shooter.team] += 1;
    }

    state.effects.shake = Math.max(state.effects.shake, 4 + clampedPower * 5);
    state.effects.crowdExcitement = Math.max(state.effects.crowdExcitement, 0.45 + clampedPower * 0.25);
    spawnParticles(ball.x, ball.y, 10, '#fde68a', 75, 220, 0.38);
    return EVENT_SHOT;
  }

  function attemptTackle(player) {
    if (player.tackleCooldown > 0 || player.tackleTimer > 0) return 0;
    const ball = state.ball;
    const dir = normalize(ball.x - player.x, ball.y - player.y);
    if (dir.len < 1) return 0;
    player.facing = Math.atan2(dir.y, dir.x);
    player.vx = dir.x * PLAYER_SPEC.tackleSpeed;
    player.vy = dir.y * PLAYER_SPEC.tackleSpeed;
    player.tackleTimer = PLAYER_SPEC.tackleDuration;
    player.tackleCooldown = PLAYER_SPEC.tackleCooldown;
    player.stamina = Math.max(0, player.stamina - 10);
    spawnParticles(player.x, player.y, 6, '#86efac', 40, 130, 0.35);
    return EVENT_TACKLE;
  }

  function switchControlledPlayer(preferNearest = false) {
    const homeOutfield = getTeamPlayers('home').filter((p) => p.role !== 'GK');
    const ball = state.ball;
    homeOutfield.sort((a, b) => Math.hypot(a.x - ball.x, a.y - ball.y) - Math.hypot(b.x - ball.x, b.y - ball.y));
    if (preferNearest || homeOutfield[0].id !== state.controlledId) {
      state.controlledId = homeOutfield[0].id;
    } else if (homeOutfield.length > 1) {
      state.controlledId = homeOutfield[1].id;
    }
  }

  function updatePlayerMovement(player, desiredVx, desiredVy, wantsSprint, dt) {
    const hasBall = state.ball.ownerId === player.id;
    const speedInput = Math.hypot(desiredVx, desiredVy);

    if (player.tackleTimer > 0) {
      player.tackleTimer = Math.max(0, player.tackleTimer - dt);
      player.x += player.vx * dt;
      player.y += player.vy * dt;
      player.vx *= Math.pow(0.2, dt);
      player.vy *= Math.pow(0.2, dt);
    } else if (player.diveTimer > 0) {
      player.diveTimer = Math.max(0, player.diveTimer - dt);
      player.x += player.vx * dt;
      player.y += player.vy * dt;
      player.vx *= Math.pow(0.35, dt);
      player.vy *= Math.pow(0.35, dt);
    } else {
      const canSprint = wantsSprint && speedInput > 10 && player.stamina > PLAYER_SPEC.lowStaminaThreshold;
      player.sprinting = canSprint;

      let maxSpeed = player.role === 'GK' ? PLAYER_SPEC.keeperSpeed : PLAYER_SPEC.baseSpeed;
      if (canSprint) {
        maxSpeed *= PLAYER_SPEC.sprintMultiplier;
        player.stamina = Math.max(0, player.stamina - PLAYER_SPEC.staminaDrainPerSec * dt);
      } else if (speedInput < 15) {
        player.stamina = Math.min(PLAYER_SPEC.staminaMax, player.stamina + PLAYER_SPEC.staminaRegenIdle * dt);
      } else {
        player.stamina = Math.min(PLAYER_SPEC.staminaMax, player.stamina + PLAYER_SPEC.staminaRegenJog * dt);
      }

      if (hasBall) {
        maxSpeed *= PLAYER_SPEC.dribbleSpeedFactor;
      }

      const norm = normalize(desiredVx, desiredVy);
      const targetVx = norm.len > 0 ? norm.x * Math.min(maxSpeed, speedInput) : 0;
      const targetVy = norm.len > 0 ? norm.y * Math.min(maxSpeed, speedInput) : 0;
      const blend = 1 - Math.exp(-PLAYER_SPEC.accel * dt);
      player.vx += (targetVx - player.vx) * blend;
      player.vy += (targetVy - player.vy) * blend;
      player.x += player.vx * dt;
      player.y += player.vy * dt;

      if (Math.hypot(player.vx, player.vy) > 18) {
        player.facing = Math.atan2(player.vy, player.vx);
        player.animPhase += dt * (canSprint ? 13 : 9);
      }
    }

    player.tackleCooldown = Math.max(0, player.tackleCooldown - dt);
    player.diveCooldown = Math.max(0, player.diveCooldown - dt);
    player.passCooldown = Math.max(0, player.passCooldown - dt);

    const pad = PLAYER_SPEC.radius;
    player.x = clamp(player.x, PITCH.left - 10 + pad, PITCH.right + 10 - pad);
    player.y = clamp(player.y, PITCH.top + pad, PITCH.bottom - pad);
  }

  function updateGoalkeeperAI(keeper, dt) {
    const ball = state.ball;
    const isHome = keeper.team === 'home';
    const goalLineX = isHome ? PITCH.left + 26 : PITCH.right - 26;

    if (ball.ownerId === keeper.id) {
      // Keeper quickly distributes to an open outfield teammate.
      if (keeper.passCooldown <= 0) {
        const mates = getTeamPlayers(keeper.team).filter((p) => p.role !== 'GK');
        mates.sort((a, b) => (b.x - a.x) * TEAMS[keeper.team].attackDir);
        const choice = mates[1] || mates[0];
        return passBall(keeper, choice);
      }
      updatePlayerMovement(keeper, 0, 0, false, dt);
      return 0;
    }

    // Track ball Y clamped inside the goal mouth.
    const ballTowardGoal = isHome ? ball.vx < -180 : ball.vx > 180;
    const distToGoal = Math.abs(ball.x - goalLineX);
    let targetY = clamp(ball.y, GOAL.top + 14, GOAL.bottom - 14);
    let targetX = goalLineX + (isHome ? 1 : -1) * clamp(28 - distToGoal * 0.04, 0, 26);

    if (ballTowardGoal && distToGoal < 360) {
      const timeToLine = Math.abs((goalLineX - ball.x) / (ball.vx || 1));
      const predictedY = clamp(ball.y + ball.vy * timeToLine, GOAL.top + 10, GOAL.bottom - 10);
      targetY = predictedY;

      if (
        keeper.diveCooldown <= 0 &&
        keeper.diveTimer <= 0 &&
        distToGoal < 210 &&
        Math.abs(predictedY - keeper.y) > 22
      ) {
        const diveDir = normalize(goalLineX - keeper.x, predictedY - keeper.y);
        keeper.vx = diveDir.x * PLAYER_SPEC.keeperDiveSpeed * 0.45;
        keeper.vy = diveDir.y * PLAYER_SPEC.keeperDiveSpeed;
        keeper.diveTimer = PLAYER_SPEC.keeperDiveDuration;
        keeper.diveCooldown = PLAYER_SPEC.keeperDiveCooldown;
        keeper.facing = Math.atan2(diveDir.y, diveDir.x);
      }
    }

    const dx = targetX - keeper.x;
    const dy = targetY - keeper.y;
    const dist = Math.hypot(dx, dy);
    const desiredSpeed = dist > 6 ? Math.min(PLAYER_SPEC.keeperSpeed, dist * 7) : 0;
    const dir = normalize(dx, dy);
    updatePlayerMovement(keeper, dir.x * desiredSpeed, dir.y * desiredSpeed, false, dt);
    return 0;
  }

  function updateOutfieldAI(player, isPresser, dt) {
    const ball = state.ball;
    const team = TEAMS[player.team];
    const attackDir = team.attackDir;
    const owner = getPlayerById(ball.ownerId);
    const teamHasBall = owner !== null && owner.team === player.team;
    const isBallCarrier = ball.ownerId === player.id;
    let events = 0;

    if (isBallCarrier) {
      const enemyGoalX = attackDir > 0 ? PITCH.right : PITCH.left;
      const enemyGoalY = PITCH.centerY;
      const distToGoal = Math.hypot(enemyGoalX - player.x, enemyGoalY - player.y);

      // Check nearest opponent pressure.
      const enemies = getTeamPlayers(player.team === 'home' ? 'away' : 'home');
      let nearestEnemyDist = Infinity;
      for (const e of enemies) {
        const d = Math.hypot(e.x - player.x, e.y - player.y);
        if (d < nearestEnemyDist) nearestEnemyDist = d;
      }

      // Shoot when inside striking distance with clear sight.
      if (distToGoal < 250 && player.passCooldown <= 0 && rng.next() < 0.045) {
        const power = clamp(0.55 + (1 - distToGoal / 280) * 0.4, 0.5, 0.94);
        const corner = rng.next() > 0.5 ? -1 : 1;
        const spread = rng.range(0.12, 0.52);
        const targetY = PITCH.centerY + corner * GOAL.width * spread;
        return shootBall(player, power, { x: enemyGoalX + attackDir * 12, y: targetY });
      }

      // Pass if pressed tightly or a forward teammate is ahead in space.
      if ((nearestEnemyDist < 78 || rng.next() < 0.022) && player.passCooldown <= 0) {
        const mate = findBestPassTarget(player, attackDir, (PITCH.centerY - player.y) * 0.004);
        if (mate && (mate.x - player.x) * attackDir > 15) {
          return passBall(player, mate);
        }
      }

      // Dribble toward goal with slight lane weaving.
      const goalDir = normalize(enemyGoalX - player.x, enemyGoalY - player.y + Math.sin(state.time * 2.1 + player.index) * 58);
      const wantsSprint = distToGoal > 180 && player.stamina > 38;
      updatePlayerMovement(player, goalDir.x * 260, goalDir.y * 260, wantsSprint, dt);
      return events;
    }

    // Incoming pass receiver moves onto the ball.
    if (ball.passTargetId === player.id && ball.ownerId === null) {
      const dx = ball.x + ball.vx * 0.16 - player.x;
      const dy = ball.y + ball.vy * 0.16 - player.y;
      const dir = normalize(dx, dy);
      updatePlayerMovement(player, dir.x * 260, dir.y * 260, true, dt);
      return events;
    }

    // Defending presser chases the ball or carrier.
    if (isPresser && !teamHasBall) {
      const dx = ball.x - player.x;
      const dy = ball.y - player.y;
      const dist = Math.hypot(dx, dy);
      const dir = normalize(dx, dy);
      const wantsSprint = dist > 55 && player.stamina > 25;
      updatePlayerMovement(player, dir.x * 265, dir.y * 265, wantsSprint, dt);
      if (owner && owner.team !== player.team && dist < 58 && player.tackleCooldown <= 0 && rng.next() < 0.06) {
        events |= attemptTackle(player);
      }
      return events;
    }

    // Dynamic formation anchor shifted by ball position + support runs when attacking.
    const ballNormX = (ball.x - PITCH.left) / PITCH.width;
    const shiftX = (ballNormX - 0.5) * 230;
    let targetX = clamp(player.anchorX + shiftX, PITCH.left + 85, PITCH.right - 85);
    let targetY = clamp(player.anchorY + (ball.y - PITCH.centerY) * 0.28, PITCH.top + 48, PITCH.bottom - 48);

    if (teamHasBall) {
      // Attacking support run into open space ahead of the ball.
      targetX = clamp(targetX + attackDir * (player.role === 'FWD' ? 145 : player.role === 'MID' ? 95 : 40), PITCH.left + 90, PITCH.right - 90);
      if (player.role === 'FWD' || player.role === 'MID') {
        const laneOffset = player.index % 2 === 0 ? -72 : 72;
        targetY = clamp(PITCH.centerY + laneOffset + Math.sin(state.time * 1.4 + player.index) * 34, PITCH.top + 54, PITCH.bottom - 54);
      }
    }

    const dx = targetX - player.x;
    const dy = targetY - player.y;
    const dist = Math.hypot(dx, dy);
    const dir = normalize(dx, dy);
    const speed = dist > 18 ? Math.min(PLAYER_SPEC.baseSpeed * 0.95, dist * 4.5) : 0;
    updatePlayerMovement(player, dir.x * speed, dir.y * speed, dist > 160 && teamHasBall, dt);
    return events;
  }

  function handleUserPlayer(player, command, dt) {
    const ball = state.ball;
    const hasBall = ball.ownerId === player.id;
    let events = 0;

    let moveX = command.moveX;
    let moveY = command.moveY;

    // Click handling: click on a teammate while holding ball = direct pass to that teammate.
    if (command.clickTarget && hasBall) {
      const mates = getTeamPlayers('home').filter((p) => p.id !== player.id);
      let clickedMate = null;
      let bestDist = 72;
      for (const mate of mates) {
        const d = Math.hypot(mate.x - command.clickTarget.x, mate.y - command.clickTarget.y);
        if (d < bestDist) {
          bestDist = d;
          clickedMate = mate;
        }
      }
      if (clickedMate) {
        events |= passBall(player, clickedMate);
        return events;
      }
    }

    // Mouse move target fallback when keyboard isn't pressed.
    if (moveX === 0 && moveY === 0 && command.moveTarget) {
      const dx = command.moveTarget.x - player.x;
      const dy = command.moveTarget.y - player.y;
      const dist = Math.hypot(dx, dy);
      if (dist > 14) {
        moveX = dx / dist;
        moveY = dy / dist;
      }
    }

    updatePlayerMovement(player, moveX * 290, moveY * 290, command.sprint, dt);

    if (hasBall) {
      const preview = findBestPassTarget(player, moveX, moveY);
      state.passPreviewId = preview ? preview.id : null;
      state.chargeRatio = command.chargeRatio || 0;

      if (command.shotPower > 0) {
        events |= shootBall(player, command.shotPower, command.shotTarget);
        state.chargeRatio = 0;
      } else if (command.passPressed) {
        events |= passBall(player, preview);
      }
    } else {
      state.passPreviewId = null;
      state.chargeRatio = 0;
      if (command.passPressed || command.shotPower > 0) {
        events |= attemptTackle(player);
      }
    }

    return events;
  }

  function resolvePlayerCollisions() {
    const minDist = PLAYER_SPEC.radius * 2.05;
    for (let i = 0; i < state.players.length; i += 1) {
      for (let j = i + 1; j < state.players.length; j += 1) {
        const a = state.players[i];
        const b = state.players[j];
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const dist = Math.hypot(dx, dy);
        if (dist > 0.01 && dist < minDist) {
          const overlap = (minDist - dist) * 0.5;
          const nx = dx / dist;
          const ny = dy / dist;
          a.x -= nx * overlap;
          a.y -= ny * overlap;
          b.x += nx * overlap;
          b.y += ny * overlap;
        }
      }
    }
  }

  function updateBallPhysics(dt) {
    const ball = state.ball;
    let events = 0;

    if (ball.ownerId) {
      const owner = getPlayerById(ball.ownerId);
      if (owner) {
        const dribbleDist = PLAYER_SPEC.radius + BALL_SPEC.radius + 1.5;
        ball.x = owner.x + Math.cos(owner.facing) * dribbleDist;
        ball.y = owner.y + Math.sin(owner.facing) * dribbleDist;
        ball.z = 0;
        ball.vx = owner.vx;
        ball.vy = owner.vy;
        ball.vz = 0;
        ball.spin = 0;
        ball.rotation += Math.hypot(owner.vx, owner.vy) * dt * 0.06;
        state.stats.possessionTime[owner.team] += dt;
      }
    } else {
      // Magnus curve while moving swiftly.
      const speed = Math.hypot(ball.vx, ball.vy);
      if (Math.abs(ball.spin) > 0.02 && speed > 140) {
        const perpX = -ball.vy / speed;
        const perpY = ball.vx / speed;
        const curveAccel = ball.spin * BALL_SPEC.curveFactor * 125;
        ball.vx += perpX * curveAccel * dt;
        ball.vy += perpY * curveAccel * dt;
        ball.spin *= Math.pow(0.55, dt);
      }

      ball.x += ball.vx * dt;
      ball.y += ball.vy * dt;
      ball.z += ball.vz * dt;
      ball.vz -= BALL_SPEC.gravity * dt;

      if (ball.z <= 0) {
        ball.z = 0;
        if (Math.abs(ball.vz) > 45) {
          ball.vz = -ball.vz * BALL_SPEC.bounceRestitution;
        } else {
          ball.vz = 0;
        }
        const drag = Math.pow(BALL_SPEC.groundFriction, dt * 60);
        ball.vx *= drag;
        ball.vy *= drag;
      } else {
        const airDrag = Math.pow(BALL_SPEC.airDrag, dt * 60);
        ball.vx *= airDrag;
        ball.vy *= airDrag;
      }

      ball.rotation += Math.hypot(ball.vx, ball.vy) * dt * 0.055;
    }

    // Record speed-based motion trail.
    const ballSpeed = Math.hypot(ball.vx, ball.vy);
    if (!ball.ownerId && ballSpeed >= BALL_SPEC.trailMinSpeed) {
      ball.trail.push({ x: ball.x, y: ball.y, z: ball.z, speed: ballSpeed });
      if (ball.trail.length > BALL_SPEC.trailMaxLength) {
        ball.trail.shift();
      }
    } else if (ball.trail.length > 0) {
      ball.trail.shift();
    }

    // Check goalpost collisions.
    const posts = [
      { x: PITCH.left, y: GOAL.top },
      { x: PITCH.left, y: GOAL.bottom },
      { x: PITCH.right, y: GOAL.top },
      { x: PITCH.right, y: GOAL.bottom },
    ];
    for (const post of posts) {
      const dx = ball.x - post.x;
      const dy = ball.y - post.y;
      const dist = Math.hypot(dx, dy);
      const minD = BALL_SPEC.radius + GOAL.postRadius;
      if (dist > 0.001 && dist < minD && ball.z < GOAL.crossbarHeight + 10) {
        const nx = dx / dist;
        const ny = dy / dist;
        ball.x = post.x + nx * minD;
        ball.y = post.y + ny * minD;
        const dot = ball.vx * nx + ball.vy * ny;
        if (dot < 0) {
          ball.vx = (ball.vx - 2 * dot * nx) * 0.78;
          ball.vy = (ball.vy - 2 * dot * ny) * 0.78;
          state.effects.shake = Math.max(state.effects.shake, 7);
          spawnParticles(post.x, post.y, 12, '#ffffff', 80, 220, 0.35);
          events |= EVENT_POST;
        }
      }
    }

    // Check goal detection during live play.
    const inGoalMouth = ball.y > GOAL.top + BALL_SPEC.radius * 0.4 && ball.y < GOAL.bottom - BALL_SPEC.radius * 0.4;
    if (state.phase === 'live' && inGoalMouth && ball.z <= GOAL.crossbarHeight) {
      if (ball.x > PITCH.right + BALL_SPEC.radius * 0.45) {
        events |= registerGoal('home');
        return events;
      }
      if (ball.x < PITCH.left - BALL_SPEC.radius * 0.45) {
        events |= registerGoal('away');
        return events;
      }
    }

    // Boundary containment (outside goal mouths, bounce softly off touchlines / back of net).
    if (ball.y - BALL_SPEC.radius < PITCH.top) {
      ball.y = PITCH.top + BALL_SPEC.radius;
      ball.vy = Math.abs(ball.vy) * BALL_SPEC.wallRestitution;
    } else if (ball.y + BALL_SPEC.radius > PITCH.bottom) {
      ball.y = PITCH.bottom - BALL_SPEC.radius;
      ball.vy = -Math.abs(ball.vy) * BALL_SPEC.wallRestitution;
    }

    const allowInsideGoal = inGoalMouth && (state.phase === 'goal' || ball.z <= GOAL.crossbarHeight);
    if (allowInsideGoal) {
      // Net back and side walls inside the goal.
      if (ball.x - BALL_SPEC.radius < PITCH.left - GOAL.depth) {
        ball.x = PITCH.left - GOAL.depth + BALL_SPEC.radius;
        ball.vx = Math.abs(ball.vx) * 0.28;
        ball.vy *= 0.45;
        state.effects.netRipple.left = 1.0;
      } else if (ball.x + BALL_SPEC.radius > PITCH.right + GOAL.depth) {
        ball.x = PITCH.right + GOAL.depth - BALL_SPEC.radius;
        ball.vx = -Math.abs(ball.vx) * 0.28;
        ball.vy *= 0.45;
        state.effects.netRipple.right = 1.0;
      }
    } else {
      if (ball.x - BALL_SPEC.radius < PITCH.left) {
        ball.x = PITCH.left + BALL_SPEC.radius;
        ball.vx = Math.abs(ball.vx) * BALL_SPEC.wallRestitution;
        if (inGoalMouth && ball.z > GOAL.crossbarHeight) events |= EVENT_POST;
      } else if (ball.x + BALL_SPEC.radius > PITCH.right) {
        ball.x = PITCH.right - BALL_SPEC.radius;
        ball.vx = -Math.abs(ball.vx) * BALL_SPEC.wallRestitution;
        if (inGoalMouth && ball.z > GOAL.crossbarHeight) events |= EVENT_POST;
      }
    }

    // Ball pickup and steals when live.
    if (state.phase === 'live') {
      events |= resolveBallOwnership();
    }

    return events;
  }

  function resolveBallOwnership() {
    const ball = state.ball;
    const owner = getPlayerById(ball.ownerId);

    for (const p of state.players) {
      if (p.passCooldown > 0) continue;
      if (owner && owner.id === p.id) continue;

      const dist = Math.hypot(ball.x - p.x, ball.y - p.y);
      const reach = p.role === 'GK' && p.diveTimer > 0
        ? PLAYER_SPEC.controlRadius + 20
        : p.role === 'GK'
          ? PLAYER_SPEC.controlRadius + 8
          : p.tackleTimer > 0
            ? PLAYER_SPEC.stealRadius + 6
            : PLAYER_SPEC.controlRadius;

      const maxHeight = p.role === 'GK' ? 54 : 24;
      if (dist > reach || ball.z > maxHeight) continue;

      if (!owner) {
        // Goalkeeper parry on scorching shots.
        const ballSpeed = Math.hypot(ball.vx, ball.vy);
        if (p.role === 'GK' && ball.shotActive && ballSpeed > 520) {
          const deflectX = TEAMS[p.team].attackDir * 290;
          const deflectY = (ball.y >= PITCH.centerY ? 1 : -1) * rng.range(160, 280);
          ball.vx = deflectX;
          ball.vy = deflectY;
          ball.vz = 110;
          ball.shotActive = false;
          ball.lastTouchId = p.id;
          ball.lastTouchTeam = p.team;
          p.passCooldown = 0.25;
          state.effects.shake = Math.max(state.effects.shake, 5);
          state.effects.crowdExcitement = Math.max(state.effects.crowdExcitement, 0.7);
          spawnParticles(ball.x, ball.y, 10, '#fef08a', 70, 190, 0.4);
          return EVENT_TACKLE;
        }

        ball.ownerId = p.id;
        ball.lastTouchId = p.id;
        ball.lastTouchTeam = p.team;
        ball.passTargetId = null;
        ball.shotActive = false;
        if (p.team === 'home' && p.role !== 'GK') {
          state.controlledId = p.id;
        }
        return 0;
      }

      // Steal from opponent carrier.
      if (owner.team !== p.team) {
        const stealChance = p.tackleTimer > 0 ? 0.95 : 0.42;
        if (rng.next() < stealChance) {
          owner.passCooldown = 0.42;
          ball.ownerId = p.id;
          ball.lastTouchId = p.id;
          ball.lastTouchTeam = p.team;
          ball.passTargetId = null;
          ball.shotActive = false;
          state.stats.tackles[p.team] += 1;
          if (p.team === 'home' && p.role !== 'GK') {
            state.controlledId = p.id;
          }
          spawnParticles(ball.x, ball.y, 8, '#bbf7d0', 55, 160, 0.35);
          return EVENT_TACKLE;
        }
      }
    }
    return 0;
  }

  function registerGoal(scoringTeam) {
    state.score[scoringTeam] += 1;
    state.phase = 'goal';
    state.phaseTimer = MATCH.goalCelebrationSeconds;
    state.kickoffTeam = scoringTeam === 'home' ? 'away' : 'home';
    state.ball.ownerId = null;
    state.ball.shotActive = false;
    state.ball.vx *= 0.26;
    state.ball.vy *= 0.35;

    const scorer = getPlayerById(state.ball.lastTouchId);
    const scorerPlayer = scorer && scorer.team === scoringTeam
      ? scorer
      : getTeamPlayers(scoringTeam).find((p) => p.role === 'FWD') || state.players[0];

    const minuteText = formatMatchMinute(state.clock);
    state.goalLog.push({
      team: scoringTeam,
      scorer: scorerPlayer.name,
      number: scorerPlayer.number,
      minute: minuteText,
    });

    state.effects.shake = 14;
    state.effects.goalFlash = 1.0;
    state.effects.goalBannerTimer = MATCH.goalCelebrationSeconds;
    state.effects.lastGoalTeam = scoringTeam;
    state.effects.lastGoalScorer = `#${scorerPlayer.number} ${scorerPlayer.name}`;
    state.effects.lastGoalMinute = minuteText;
    state.effects.crowdExcitement = 1.0;
    if (scoringTeam === 'home') {
      state.effects.netRipple.right = 1.0;
    } else {
      state.effects.netRipple.left = 1.0;
    }

    const colorA = TEAMS[scoringTeam].secondary;
    const colorB = TEAMS[scoringTeam].accent;
    spawnParticles(state.ball.x, state.ball.y, 26, colorA, 90, 320, 0.95);
    spawnParticles(state.ball.x, state.ball.y, 18, colorB, 70, 260, 0.9);
    return EVENT_GOAL;
  }

  function updateEffects(dt) {
    const fx = state.effects;
    fx.shake = Math.max(0, fx.shake - dt * 26);
    fx.goalFlash = Math.max(0, fx.goalFlash - dt * 1.35);
    fx.goalBannerTimer = Math.max(0, fx.goalBannerTimer - dt);
    fx.crowdExcitement = Math.max(0.14, fx.crowdExcitement - dt * 0.24);
    fx.crowdPhase += dt * (2.6 + fx.crowdExcitement * 9.5);
    fx.netRipple.left = Math.max(0, fx.netRipple.left - dt * 1.4);
    fx.netRipple.right = Math.max(0, fx.netRipple.right - dt * 1.4);

    for (let i = fx.particles.length - 1; i >= 0; i -= 1) {
      const pt = fx.particles[i];
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      pt.vx *= Math.pow(0.18, dt);
      pt.vy *= Math.pow(0.18, dt);
      pt.life -= dt;
      if (pt.life <= 0) {
        fx.particles.splice(i, 1);
      }
    }
  }

  function findClosestOutfield(team, excludeId = null) {
    let best = null;
    let bestDist = Infinity;
    for (const p of state.players) {
      if (p.team !== team || p.role === 'GK' || p.id === excludeId) continue;
      const d = Math.hypot(p.x - state.ball.x, p.y - state.ball.y);
      if (d < bestDist) {
        bestDist = d;
        best = p;
      }
    }
    return best;
  }

  function step(dt, command = null, demoMode = false) {
    let events = 0;
    state.time += dt;
    updateEffects(dt);

    if (state.phase === 'fulltime') {
      return events;
    }

    if (state.phase === 'kickoff') {
      state.phaseTimer -= dt;
      if (state.phaseTimer <= 0) {
        state.phase = 'live';
        // Give kickoff team immediate touch to start play cleanly.
        const kickoffFwd = getTeamPlayers(state.kickoffTeam).find((p) => p.role === 'FWD');
        if (kickoffFwd) {
          state.ball.ownerId = kickoffFwd.id;
          state.ball.lastTouchId = kickoffFwd.id;
          state.ball.lastTouchTeam = kickoffFwd.team;
          if (kickoffFwd.team === 'home') state.controlledId = kickoffFwd.id;
        }
        events |= EVENT_WHISTLE;
      }
      return events;
    }

    if (state.phase === 'goal') {
      state.phaseTimer -= dt;
      updateBallPhysics(dt);
      if (state.phaseTimer <= 0) {
        state.phase = 'kickoff';
        state.phaseTimer = MATCH.kickoffFreezeSeconds;
        placeKickoffFormation(state.kickoffTeam);
      }
      return events;
    }

    // Live match clock tick.
    if (!demoMode) {
      state.clock = Math.max(0, state.clock - dt);
      if (state.clock <= 0) {
        state.phase = 'fulltime';
        state.ball.ownerId = null;
        state.chargeRatio = 0;
        events |= EVENT_FULLTIME;
        return events;
      }
    }

    // Player switching for human side.
    if (!demoMode && command) {
      if (command.switchPressed) {
        switchControlledPlayer(false);
      } else {
        const owner = getPlayerById(state.ball.ownerId);
        if (!owner || owner.team !== 'home') {
          const controlled = getPlayerById(state.controlledId);
          const nearest = findClosestOutfield('home');
          if (
            controlled &&
            nearest &&
            nearest.id !== controlled.id &&
            Math.hypot(nearest.x - state.ball.x, nearest.y - state.ball.y) + 42 <
              Math.hypot(controlled.x - state.ball.x, controlled.y - state.ball.y)
          ) {
            state.controlledId = nearest.id;
          }
        }
      }
    }

    const homePresser = findClosestOutfield('home', demoMode ? null : state.controlledId);
    const awayPresser = findClosestOutfield('away');

    for (const p of state.players) {
      if (p.role === 'GK') {
        events |= updateGoalkeeperAI(p, dt);
      } else if (!demoMode && command && p.id === state.controlledId) {
        events |= handleUserPlayer(p, command, dt);
      } else {
        const isPresser = (p.team === 'home' && homePresser && p.id === homePresser.id) ||
          (p.team === 'away' && awayPresser && p.id === awayPresser.id);
        events |= updateOutfieldAI(p, isPresser, dt);
      }
    }

    resolvePlayerCollisions();
    events |= updateBallPhysics(dt);
    return events;
  }

  reset(seed);

  return {
    state,
    reset,
    step,
    passBall,
    shootBall,
    attemptTackle,
    findBestPassTarget,
    getPlayerById,
    placeKickoffFormation,
  };
}
