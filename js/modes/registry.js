/* ==========================================================================
   TRIPLE 20 — Registre des modes de jeu & Catégories (19 modes)
   ========================================================================== */

import { x01Mode } from './x01.js';
import { cricketMode } from './cricket.js';
import { countUpMode } from './countUp.js';
import { aroundTheClockMode } from './aroundTheClock.js';

import { shanghaiMode } from './shanghai.js';
import { killerMode } from './killer.js';
import { halveItMode } from './halveIt.js';
import { gotchaMode } from './gotcha.js';

import { dominationMode } from './domination.js';
import { sniperMode } from './sniper.js';
import { minefieldMode } from './minefield.js';
import { challengeMode } from './challenge.js';

import { freePlayMode } from './freePlay.js';

import { routineMode } from './routine.js';
import { game121Mode } from './game121.js';
import { catch40Mode } from './catch40.js';
import { jdcMode } from './jdc.js';
import { bobs27Mode } from './bobs27.js';
import { hundredDartsMode } from './hundredDarts.js';

// Reclassement du Tour d'horloge dans les Classiques sans modifier son fichier
const aroundTheClockClassic = {
  ...aroundTheClockMode,
  category: 'classic'
};

// Catégories affichées dans l'écran "Jouer" (hors Entraînement solo)
export const MODE_CATEGORIES = [
  { id: 'all', label: 'Tous' },
  { id: 'classic', label: 'Classiques' },
  { id: 'fun', label: 'Fun' },
  { id: 'custom', label: 'Créations' },
  { id: 'free', label: 'Libre' }
];

export const MODES = [
  // Classiques
  x01Mode,
  cricketMode,
  countUpMode,
  aroundTheClockClassic,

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
  freePlayMode,

  // Entraînement solo (affiché dans l'espace dédié depuis l'accueil)
  routineMode,
  game121Mode,
  catch40Mode,
  jdcMode,
  bobs27Mode,
  hundredDartsMode
];

const MODE_MAP = new Map(MODES.map((m) => [m.id, m]));

export function getAllModes() {
  return MODES;
}

export function getAvailableModes() {
  return MODES.filter((m) => m.available);
}

export function getGameModes() {
  return MODES.filter((m) => m.category !== 'training');
}

export function getTrainingModes() {
  return MODES.filter((m) => m.category === 'training');
}

export function getModeById(id) {
  return MODE_MAP.get(id) || null;
}
