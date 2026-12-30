/* ==========================================================================
   TRIPLE 20 — Registre des modes de jeu & Catégories
   ========================================================================== */

import { x01Mode } from './x01.js';
import { cricketMode } from './cricket.js';
import { countUpMode } from './countUp.js';

import { aroundTheClockMode } from './aroundTheClock.js';
import { bobs27Mode } from './bobs27.js';
import { hundredDartsMode } from './hundredDarts.js';

import { shanghaiMode } from './shanghai.js';
import { killerMode } from './killer.js';
import { halveItMode } from './halveIt.js';
import { gotchaMode } from './gotcha.js';

import { dominationMode } from './domination.js';
import { sniperMode } from './sniper.js';
import { minefieldMode } from './minefield.js';
import { challengeMode } from './challenge.js';

import { freePlayMode } from './freePlay.js';

export const MODE_CATEGORIES = [
  { id: 'all', label: 'Tous' },
  { id: 'classic', label: 'Classiques' },
  { id: 'training', label: 'Entraînement' },
  { id: 'fun', label: 'Fun' },
  { id: 'custom', label: 'Créations' },
  { id: 'free', label: 'Libre' }
];

export const MODES = [
  // Classiques
  x01Mode,
  cricketMode,
  countUpMode,

  // Entraînement
  aroundTheClockMode,
  bobs27Mode,
  hundredDartsMode,

  // Fun
  shanghaiMode,
  killerMode,
  halveItMode,
  gotchaMode,

  // Créations
  dominationMode,
  sniperMode,
  minefieldMode,
  challengeMode,

  // Libre
  freePlayMode
];

const MODE_MAP = new Map(MODES.map((m) => [m.id, m]));

export function getAllModes() {
  return MODES;
}

export function getAvailableModes() {
  return MODES.filter((m) => m.available);
}

export function getModeById(id) {
  return MODE_MAP.get(id) || null;
}
