// Browser entry point for Karang Senja FC: parses ?seed= and ?shot= parameters,
// runs the fixed-timestep match loop, connects input, audio, world, and renderer.

import { createAudio } from './audio.js';
import { STEP } from './config.js';
import { createInput } from './input.js';
import { createRenderer, SCREEN_END, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { stageShot } from './shots.js';
import {
  createWorld,
  EVENT_FULLTIME,
  EVENT_GOAL,
  EVENT_PASS,
  EVENT_POST,
  EVENT_SHOT,
  EVENT_TACKLE,
  EVENT_WHISTLE,
  formatClock,
} from './world.js';

const canvas = document.getElementById('game');
const statusEl = document.getElementById('status');

const params = new URLSearchParams(window.location.search);
const seed = Number(params.get('seed')) || 1;
const shot = params.get('shot');

const world = createWorld(seed);
const renderer = createRenderer(canvas);
const audio = createAudio();

let screen = SCREEN_TITLE;

function announce(text) {
  if (statusEl) statusEl.textContent = text;
}

if (shot) {
  screen = stageShot(shot, world);
  renderer.render(world.state, screen);
  announce(`Karang Senja FC staged shot: ${shot}, score ${world.state.score.home}-${world.state.score.away}`);
} else {
  const input = createInput(canvas, () => audio.unlock());
  let lastTime = performance.now();
  let accumulator = 0;
  let lastClockText = '';

  function startNewMatch() {
    world.reset(seed);
    screen = SCREEN_PLAY;
    input.clearMoveTarget();
    audio.playKickoffWhistle();
    announce('Match started: Karang Senja vs Badai Utara');
  }

  function handleEvents(events) {
    if (events & EVENT_PASS) audio.playPass();
    if (events & EVENT_SHOT) audio.playShot(0.88);
    if (events & EVENT_POST) audio.playPostClang();
    if (events & EVENT_TACKLE) audio.playTackle();
    if (events & EVENT_WHISTLE) audio.playKickoffWhistle();
    if (events & EVENT_GOAL) {
      audio.playKickoffWhistle();
      audio.playCrowdRoar(1.0);
      announce(`Goal! Karang Senja ${world.state.score.home}, Badai Utara ${world.state.score.away}`);
    }
    if (events & EVENT_FULLTIME) {
      screen = SCREEN_END;
      audio.playFullTimeWhistle();
      audio.playCrowdRoar(0.8);
      announce(`Full time! Karang Senja ${world.state.score.home}, Badai Utara ${world.state.score.away}`);
    }
  }

  function frame(now) {
    const dt = Math.min(0.05, Math.max(0, (now - lastTime) / 1000));
    lastTime = now;
    accumulator += dt;

    while (accumulator >= STEP) {
      const cmd = input.sample(STEP);
      if (screen === SCREEN_TITLE || screen === SCREEN_END) {
        if (cmd.startPressed) {
          startNewMatch();
        } else if (screen === SCREEN_TITLE) {
          world.step(STEP, null, true);
        }
      } else {
        const events = world.step(STEP, cmd, false);
        handleEvents(events);
      }
      accumulator -= STEP;
    }

    const clockText = formatClock(world.state.clock);
    if (screen === SCREEN_PLAY && clockText !== lastClockText && world.state.clock % 15 < STEP) {
      lastClockText = clockText;
    }

    renderer.render(world.state, screen);
    requestAnimationFrame(frame);
  }

  // Pre-seed live motion behind the title screen.
  for (let i = 0; i < 120; i += 1) {
    world.step(STEP, null, true);
  }
  announce('Karang Senja FC ready. Press Enter or click to start.');
  requestAnimationFrame(frame);
}
