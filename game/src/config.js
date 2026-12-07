// Core configuration for Karang Senja FC: logical canvas, pitch geometry,
// team identities, player rosters, ball physics, and match timing.

export const STEP = 1 / 60;

export const CANVAS = {
  width: 1280,
  height: 720,
};

export const PITCH = {
  left: 96,
  right: 1184,
  top: 104,
  bottom: 636,
  width: 1088,
  height: 532,
  centerX: 640,
  centerY: 370,
  centerRadius: 74,
  penaltyWidth: 162,
  penaltyHeight: 308,
  goalAreaWidth: 62,
  goalAreaHeight: 176,
  penaltySpotOffset: 116,
  cornerRadius: 16,
  stripes: 12,
};

export const GOAL = {
  depth: 42,
  width: 138,
  top: PITCH.centerY - 69,
  bottom: PITCH.centerY + 69,
  postRadius: 6,
  crossbarHeight: 54,
};

export const MATCH = {
  durationSeconds: 120,
  kickoffFreezeSeconds: 0.85,
  goalCelebrationSeconds: 2.4,
  passHoldThreshold: 0.17,
  maxChargeSeconds: 0.78,
};

export const PLAYER_SPEC = {
  radius: 16,
  baseSpeed: 222,
  sprintMultiplier: 1.38,
  dribbleSpeedFactor: 0.89,
  keeperSpeed: 215,
  keeperDiveSpeed: 385,
  keeperDiveDuration: 0.38,
  keeperDiveCooldown: 0.95,
  accel: 12.5,
  staminaMax: 100,
  staminaDrainPerSec: 34,
  staminaRegenIdle: 24,
  staminaRegenJog: 11,
  lowStaminaThreshold: 14,
  tackleSpeed: 365,
  tackleDuration: 0.24,
  tackleCooldown: 0.85,
  controlRadius: 25,
  stealRadius: 27,
  passCooldown: 0.22,
};

export const BALL_SPEC = {
  radius: 9,
  gravity: 880,
  groundFriction: 0.985,
  airDrag: 0.994,
  bounceRestitution: 0.56,
  wallRestitution: 0.72,
  passSpeedMin: 430,
  passSpeedMax: 650,
  shotSpeedMin: 560,
  shotSpeedMax: 920,
  shotLoftMin: 125,
  shotLoftMax: 340,
  curveFactor: 2.35,
  trailMaxLength: 18,
  trailMinSpeed: 310,
};

export const TEAMS = {
  home: {
    id: 'home',
    name: 'KARANG SENJA',
    shortName: 'KSJ',
    primary: '#0f766e',
    secondary: '#14b8a6',
    accent: '#f59e0b',
    shorts: '#0a2e36',
    keeperJersey: '#eab308',
    keeperAccent: '#1e293b',
    attackDir: 1,
    roster: [
      { number: 1, name: 'B. SANTOSO', role: 'GK', anchorX: 0.045, anchorY: 0.5 },
      { number: 4, name: 'A. WIJAYA', role: 'DEF', anchorX: 0.25, anchorY: 0.28 },
      { number: 5, name: 'D. KUSUMA', role: 'DEF', anchorX: 0.25, anchorY: 0.72 },
      { number: 8, name: 'R. PRATAMA', role: 'MID', anchorX: 0.44, anchorY: 0.5 },
      { number: 10, name: 'F. MAULANA', role: 'FWD', anchorX: 0.62, anchorY: 0.44 },
    ],
  },
  away: {
    id: 'away',
    name: 'BADAI UTARA',
    shortName: 'BDU',
    primary: '#dc2626',
    secondary: '#ef4444',
    accent: '#f8fafc',
    shorts: '#271419',
    keeperJersey: '#9333ea',
    keeperAccent: '#f8fafc',
    attackDir: -1,
    roster: [
      { number: 1, name: 'H. GUNAWAN', role: 'GK', anchorX: 0.955, anchorY: 0.5 },
      { number: 3, name: 'T. HAKIM', role: 'DEF', anchorX: 0.75, anchorY: 0.28 },
      { number: 6, name: 'S. NUGROHO', role: 'DEF', anchorX: 0.75, anchorY: 0.72 },
      { number: 7, name: 'K. PUTRA', role: 'MID', anchorX: 0.56, anchorY: 0.5 },
      { number: 9, name: 'M. ARIFIN', role: 'FWD', anchorX: 0.38, anchorY: 0.56 },
    ],
  },
};

export const COLORS = {
  stadiumBg: '#0b141c',
  stadiumDeck: '#14222e',
  pitchLight: '#2d7a47',
  pitchDark: '#266b3d',
  pitchBorder: '#1f5732',
  lineWhite: 'rgba(244, 250, 246, 0.92)',
  goalFrame: '#f1f5f9',
  goalNet: 'rgba(226, 232, 240, 0.42)',
  sunsetGlow: 'rgba(245, 158, 11, 0.14)',
  hudPanel: 'rgba(9, 17, 25, 0.88)',
  hudBorder: 'rgba(148, 163, 184, 0.28)',
  gold: '#f59e0b',
  textLight: '#f8fafc',
  textMuted: '#94a3b8',
};

export const AD_BOARDS = [
  'KARANG SENJA FC',
  'PIALA NUSANTARA',
  'STADION KARANG SENJA',
  'SENJA CUP 2026',
  'BADAI UTARA',
  'FAIR PLAY',
];
