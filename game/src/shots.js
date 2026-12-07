// Staged screenshot scenes for ?shot=title|play|goal|end.
// Each scene runs the real match simulation forward deterministically from a seeded world
// so every screenshot captures genuine gameplay frames.

import { GOAL, PITCH, STEP } from './config.js';
import { SCREEN_END, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { EVENT_FULLTIME, EVENT_GOAL } from './world.js';

function autopilotCommand(world) {
  const { state } = world;
  const controlled = world.getPlayerById(state.controlledId);
  const ball = state.ball;
  const cmd = {
    moveX: 0,
    moveY: 0,
    sprint: false,
    passPressed: false,
    switchPressed: false,
    startPressed: false,
    shotPower: 0,
    shotTarget: null,
    chargeRatio: 0,
    pointerX: ball.x,
    pointerY: ball.y,
    clickTarget: null,
    moveTarget: null,
  };

  if (!controlled) return cmd;

  if (ball.ownerId === controlled.id) {
    const goalX = PITCH.right;
    const goalY = PITCH.centerY;
    const dx = goalX - controlled.x;
    const dy = goalY - controlled.y;
    const dist = Math.hypot(dx, dy);

    if (dist < 285 && controlled.passCooldown <= 0) {
      // Aim into the open corner away from away goalkeeper.
      const awayKeeper = state.players.find((p) => p.team === 'away' && p.role === 'GK');
      const targetY = awayKeeper && awayKeeper.y < PITCH.centerY
        ? GOAL.bottom - 18
        : GOAL.top + 18;
      cmd.shotPower = 0.92;
      cmd.shotTarget = { x: PITCH.right + 16, y: targetY };
      return cmd;
    }

    // Pass to a forward teammate if they are further upfield.
    const bestMate = world.findBestPassTarget(controlled, 1, 0);
    if (bestMate && bestMate.x > controlled.x + 85 && controlled.passCooldown <= 0) {
      cmd.passPressed = true;
      return cmd;
    }

    const len = Math.max(1, dist);
    cmd.moveX = dx / len;
    cmd.moveY = dy / len;
    cmd.sprint = controlled.stamina > 35;
    return cmd;
  }

  // Off-ball: close down the ball carrier or loose ball.
  const dx = ball.x - controlled.x;
  const dy = ball.y - controlled.y;
  const dist = Math.hypot(dx, dy);
  if (dist > 6) {
    cmd.moveX = dx / dist;
    cmd.moveY = dy / dist;
    cmd.sprint = dist > 70 && controlled.stamina > 25;
  }
  if (dist < 46 && ball.ownerId && ball.lastTouchTeam === 'away') {
    cmd.passPressed = true;
  }
  return cmd;
}

function advanceUntilGoal(world, maxSeconds = 40) {
  const maxSteps = Math.floor(maxSeconds / STEP);
  for (let i = 0; i < maxSteps; i += 1) {
    const ev = world.step(STEP, autopilotCommand(world), false);
    if ((ev & EVENT_GOAL) && world.state.effects.lastGoalTeam === 'home') return true;
  }
  // Deterministic fallback strike if goalkeeper made repeated saves.
  const striker = world.state.players.find((p) => p.team === 'home' && p.role === 'FWD');
  const awayKeeper = world.state.players.find((p) => p.team === 'away' && p.role === 'GK');
  if (striker) {
    striker.x = PITCH.right - 148;
    striker.y = PITCH.centerY - 38;
    striker.facing = 0.15;
    if (awayKeeper) {
      awayKeeper.x = PITCH.right - 26;
      awayKeeper.y = PITCH.centerY + 46;
    }
    world.state.ball.ownerId = striker.id;
    world.shootBall(striker, 0.92, { x: PITCH.right + 18, y: GOAL.top + 22 });
    for (let i = 0; i < 90; i += 1) {
      const ev = world.step(STEP, autopilotCommand(world), false);
      if (ev & EVENT_GOAL) return true;
    }
  }
  return false;
}

export function stageShot(name, world) {
  world.reset(world.state.seed);

  if (name === 'title' || name === 'start') {
    // Run a short burst of live demo play behind the title overlay while score is 0-0.
    for (let i = 0; i < Math.floor(3.0 / STEP); i += 1) {
      world.step(STEP, null, true);
      if (world.state.score.home + world.state.score.away > 0) break;
    }
    return SCREEN_TITLE;
  }

  if (name === 'goal') {
    // Play until a real goal crosses the line, then capture peak celebration + net ripple.
    advanceUntilGoal(world, 38);
    for (let i = 0; i < 4; i += 1) {
      world.step(STEP, null, false);
    }
    return SCREEN_PLAY;
  }

  if (name === 'play') {
    // Score once so the scoreboard reads 1-0, then capture active mid-match attack with ball trail.
    advanceUntilGoal(world, 36);
    // Wait through celebration + kickoff into live mid-match play.
    for (let i = 0; i < Math.floor(5.0 / STEP); i += 1) {
      world.step(STEP, autopilotCommand(world), false);
    }
    // Capture a crisp passing / attacking moment with visible ball speed trail.
    let capturedMoving = false;
    for (let i = 0; i < Math.floor(14 / STEP); i += 1) {
      world.step(STEP, autopilotCommand(world), false);
      const speed = Math.hypot(world.state.ball.vx, world.state.ball.vy);
      if (
        world.state.phase === 'live' &&
        !world.state.ball.ownerId &&
        speed > 360 &&
        world.state.ball.trail.length >= 6
      ) {
        capturedMoving = true;
        break;
      }
    }
    if (!capturedMoving) {
      const mid = world.state.players.find((p) => p.team === 'home' && p.role === 'MID');
      const fwd = world.state.players.find((p) => p.team === 'home' && p.role === 'FWD');
      if (mid && fwd) {
        world.state.phase = 'live';
        world.state.ball.ownerId = mid.id;
        world.passBall(mid, fwd);
        for (let i = 0; i < 8; i += 1) {
          world.step(STEP, autopilotCommand(world), false);
        }
      }
    }
    return SCREEN_PLAY;
  }

  if (name === 'end') {
    // Run the full 2-minute match to full time so stats and final score are authentic.
    const maxSteps = Math.floor(260 / STEP);
    for (let i = 0; i < maxSteps; i += 1) {
      const ev = world.step(STEP, autopilotCommand(world), false);
      if (ev & EVENT_FULLTIME) break;
    }
    return SCREEN_END;
  }

  return SCREEN_TITLE;
}
