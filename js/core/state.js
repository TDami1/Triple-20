/* ==========================================================================
   TRIPLE 20 — État de partie, Équipes, Pile Undo & Historique des volées
   ========================================================================== */

import {
  PLAYER_COLORS,
  TEAM_EMOJIS,
  generateId,
  saveActiveMatch,
  clearActiveMatch
} from './storage.js';
import {
  getModePrecisionConfig,
  resolveSuggestedTarget
} from './precision.js';

export const BOARD_ORDER = [20, 1, 18, 4, 13, 6, 10, 15, 2, 17, 3, 19, 7, 16, 8, 11, 14, 9, 12, 5];

const MAX_MEMORY_UNDO = 400;
const MAX_TURN_HISTORY = 250;

let currentMatch = null;
let undoStack = [];

function deepClone(obj) {
  if (typeof structuredClone === 'function') {
    try { return structuredClone(obj); } catch { /* fallback */ }
  }
  return JSON.parse(JSON.stringify(obj));
}

function ensureMatchShape(match) {
  if (!match || typeof match !== 'object') return match;
  if (!Array.isArray(match.turnHistory)) {
    match.turnHistory = [];
  }
  if (Array.isArray(match.players)) {
    for (const pl of match.players) {
      if (!pl) continue;
      if (!Array.isArray(pl.hitPoints)) pl.hitPoints = [];
      if (!Array.isArray(pl.relPoints)) pl.relPoints = [];
    }
  }
  return match;
}

/* ---------- Utilitaires fléchettes ---------- */
export function createDart(sector, multiplier, ring = null) {
  const sec = Number(sector) || 0;
  const mult = Number(multiplier) || 0;

  if (sec === 0 || mult === 0) {
    return { sector: 0, multiplier: 0, ring: 'miss', score: 0, code: 'MISS', label: 'Miss' };
  }

  if (sec === 25) {
    if (mult >= 2) {
      return { sector: 25, multiplier: 2, ring: 'bullseye', score: 50, code: 'DBULL', label: '50' };
    }
    return { sector: 25, multiplier: 1, ring: 'bull', score: 25, code: 'SBULL', label: '25' };
  }

  const clampedSec = Math.min(20, Math.max(1, Math.round(sec)));
  const clampedMult = Math.min(3, Math.max(1, Math.round(mult)));
  const prefix = clampedMult === 3 ? 'T' : clampedMult === 2 ? 'D' : 'S';
  const defaultRing = clampedMult === 3 ? 'triple' : clampedMult === 2 ? 'double' : 'single';
  const code = `${prefix}${clampedSec}`;

  return {
    sector: clampedSec,
    multiplier: clampedMult,
    ring: ring || defaultRing,
    score: clampedSec * clampedMult,
    code,
    label: clampedMult === 1 ? String(clampedSec) : code
  };
}

export function parseDartCode(code) {
  if (!code || code === 'MISS') return createDart(0, 0);
  if (code === 'DBULL' || code === 'BULL') return createDart(25, 2);
  if (code === 'SBULL') return createDart(25, 1);
  const match = /^([SDT])(\d{1,2})$/.exec(String(code).toUpperCase());
  if (!match) return createDart(0, 0);
  const mult = match[1] === 'T' ? 3 : match[1] === 'D' ? 2 : 1;
  return createDart(Number(match[2]), mult);
}

/* ---------- Accesseurs ---------- */
export function getMatch() {
  return currentMatch;
}

export function canUndo() {
  return undoStack.length > 0;
}

export function restoreMatch(savedBundle) {
  if (!savedBundle || !savedBundle.match) return null;
  currentMatch = ensureMatchShape(deepClone(savedBundle.match));
  undoStack = Array.isArray(savedBundle.undoStack) ? deepClone(savedBundle.undoStack) : [];
  return currentMatch;
}

export function clearMatch() {
  currentMatch = null;
  undoStack = [];
  clearActiveMatch();
}

export function persistMatch() {
  if (!currentMatch || currentMatch.status === 'finished') {
    clearActiveMatch();
    return;
  }
  saveActiveMatch(currentMatch, undoStack);
}

export function getActiveActor(match = currentMatch) {
  if (!match) return null;
  return match.actors[match.activeActorIndex] || match.actors[0] || null;
}

export function getPlayerById(playerId, match = currentMatch) {
  if (!match) return null;
  return match.players.find((p) => p.id === playerId) || null;
}

export function getActorPlayers(actor, match = currentMatch) {
  if (!actor || !match) return [];
  return actor.playerIds.map((id) => getPlayerById(id, match)).filter(Boolean);
}

export function getActivePlayer(match = currentMatch) {
  const actor = getActiveActor(match);
  if (!actor) return null;
  const idx = actor.cursor % actor.playerIds.length;
  return getPlayerById(actor.playerIds[idx], match);
}

export function getActorForPlayer(playerId, match = currentMatch) {
  if (!match) return null;
  return match.actors.find((a) => a.playerIds.includes(playerId)) || null;
}

export function getLastTurnForActor(actorId, match = currentMatch) {
  if (!match || !Array.isArray(match.turnHistory) || match.turnHistory.length === 0) return null;
  const curLeg = match.modeState?.legNumber;
  const curSet = match.modeState?.setNumber;
  for (let i = match.turnHistory.length - 1; i >= 0; i--) {
    const t = match.turnHistory[i];
    if (t.actorId !== actorId) continue;
    if (curLeg !== undefined && t.leg !== curLeg) continue;
    if (curSet !== undefined && t.set !== curSet) continue;
    return t;
  }
  return null;
}

function pushUndo() {
  if (!currentMatch) return;
  undoStack.push(deepClone(currentMatch));
  if (undoStack.length > MAX_MEMORY_UNDO) {
    undoStack.shift();
  }
}

function appendTurnRecord(mode, match, activeActor, activePlayer) {
  if (!match || !match.turn || !Array.isArray(match.turn.darts) || match.turn.darts.length === 0) return;
  if (!Array.isArray(match.turnHistory)) match.turnHistory = [];

  const summary = typeof mode?.getTurnSummary === 'function'
    ? (mode.getTurnSummary(match) || {})
    : {};

  const afterDisplay = typeof mode?.getActorDisplay === 'function' && activeActor
    ? mode.getActorDisplay(match, activeActor)
    : null;

  const totalLabel = summary.totalLabel !== undefined
    ? String(summary.totalLabel)
    : (match.turn.bust ? 'BUST' : String(match.turn.pointsAdded || 0));

  const resultLabel = summary.resultLabel !== undefined
    ? String(summary.resultLabel)
    : (afterDisplay ? String(afterDisplay.score ?? '') : '');

  match.turnHistory.push({
    round: match.round,
    leg: match.modeState?.legNumber || 1,
    set: match.modeState?.setNumber || 1,
    actorId: activeActor?.id || '',
    actorName: activeActor?.name || '',
    actorColor: activeActor?.color || '',
    playerId: activePlayer?.id || '',
    playerName: activePlayer?.name || '',
    playerEmoji: activePlayer?.emoji || '🎯',
    playerColor: activePlayer?.color || '',
    darts: match.turn.darts.map((d) => ({
      code: d.code,
      label: d.slotLabel || d.label || d.code,
      ring: d.ring,
      score: d.score,
      slotClass: d.slotClass || ''
    })),
    totalLabel,
    resultLabel,
    bust: Boolean(match.turn.bust),
    note: summary.note || ''
  });

  if (match.turnHistory.length > MAX_TURN_HISTORY) {
    match.turnHistory.shift();
  }
}

/* ---------- Création d'une partie ---------- */
export function startNewMatch(mode, { players, options = {}, isTeams = false, teamCount = 2, recordStats = true }) {
  const normalizedPlayers = players.map((p, i) => ({
    id: p.id || generateId('pl'),
    profileId: p.isGuest ? null : (p.profileId || p.id || null),
    isGuest: Boolean(p.isGuest),
    name: String(p.name || `Joueur ${i + 1}`).trim(),
    emoji: p.emoji || '🎯',
    color: p.color || PLAYER_COLORS[i % PLAYER_COLORS.length],
    teamIndex: typeof p.teamIndex === 'number' ? p.teamIndex : (i % Math.max(2, teamCount)),
    inputMode: p.inputMode === 'keypad' ? 'keypad' : 'board',
    checkoutAssist: p.checkoutAssist !== false,
    dartsThrown: 0,
    hitsByZone: {},
    hitPoints: [],
    relPoints: []
  }));

  const useTeams = Boolean(isTeams && mode.supportsTeams && normalizedPlayers.length >= 2);
  let actors = [];

  if (useTeams) {
    const groups = new Map();
    for (const pl of normalizedPlayers) {
      const tIdx = pl.teamIndex;
      if (!groups.has(tIdx)) groups.set(tIdx, []);
      groups.get(tIdx).push(pl);
    }
    const sortedKeys = Array.from(groups.keys()).sort((a, b) => a - b);
    actors = sortedKeys.map((tIdx, orderIdx) => {
      const members = groups.get(tIdx);
      const label = members.length <= 2
        ? members.map((m) => m.name).join(' & ')
        : `Équipe ${orderIdx + 1}`;
      return {
        id: `team_${orderIdx + 1}`,
        name: label,
        shortName: `Éq. ${orderIdx + 1}`,
        emoji: TEAM_EMOJIS[orderIdx % TEAM_EMOJIS.length],
        color: PLAYER_COLORS[orderIdx % PLAYER_COLORS.length],
        playerIds: members.map((m) => m.id),
        cursor: 0,
        isTeam: true
      };
    });
  } else {
    actors = normalizedPlayers.map((pl) => ({
      id: pl.id,
      name: pl.name,
      shortName: pl.name,
      emoji: pl.emoji,
      color: pl.color,
      playerIds: [pl.id],
      cursor: 0,
      isTeam: false
    }));
  }

  const mergedOptions = { ...(mode.defaultOptions || {}), ...(options || {}) };

  currentMatch = {
    id: generateId('m'),
    modeId: mode.id,
    modeName: mode.name,
    options: mergedOptions,
    isTeams: useTeams,
    recordStats: Boolean(recordStats),
    status: 'playing', // 'playing' | 'finished'
    startedAt: Date.now(),
    finishedAt: null,
    round: 1,
    activeActorIndex: 0,
    players: normalizedPlayers,
    actors,
    turn: {
      darts: [],
      locked: false,
      bust: false,
      legWon: false,
      matchWon: false,
      pointsAdded: 0,
      meta: {}
    },
    turnHistory: [],
    modeState: {}
  };

  currentMatch.modeState = mode.initState(currentMatch);
  undoStack = [];
  persistMatch();

  return currentMatch;
}

/* ---------- Saisie d'une fléchette ---------- */
export function recordDart(mode, dart) {
  if (!currentMatch || currentMatch.status !== 'playing') return null;
  if (currentMatch.turn.locked || currentMatch.turn.darts.length >= 3) return null;

  const player = getActivePlayer(currentMatch);
  if (!player) return null;

  // Lit la cible exacte AVANT d'enregistrer la fléchette (pour les modes à cible changeante)
  let hitPoint = null;
  let relPoint = null;
  if (Array.isArray(dart.point) && dart.point.length >= 2) {
    const px = Number(dart.point[0]);
    const py = Number(dart.point[1]);
    if (Number.isFinite(px) && Number.isFinite(py)) {
      hitPoint = [px, py];
      const cfg = getModePrecisionConfig(currentMatch.modeId);
      if (cfg.allowRelative && typeof mode.getBoardState === 'function') {
        try {
          const boardState = mode.getBoardState(currentMatch);
          const target = resolveSuggestedTarget(boardState?.suggested);
          if (target) {
            const dx = Math.round((px - target.cx) * 1000) / 1000;
            const dy = Math.round((py - target.cy) * 1000) / 1000;
            if (Number.isFinite(dx) && Number.isFinite(dy)) {
              relPoint = [dx, dy];
            }
          }
        } catch { /* ignoré */ }
      }
    }
  }

  pushUndo();

  const entry = {
    ...dart,
    playerId: player.id,
    slotClass: '',
    slotLabel: null
  };
  delete entry.point;

  player.dartsThrown += 1;
  player.hitsByZone[dart.code] = (player.hitsByZone[dart.code] || 0) + 1;

  if (hitPoint) {
    if (!Array.isArray(player.hitPoints)) player.hitPoints = [];
    player.hitPoints.push(hitPoint);
  }
  if (relPoint) {
    if (!Array.isArray(player.relPoints)) player.relPoints = [];
    player.relPoints.push(relPoint);
  }

  currentMatch.turn.darts.push(entry);

  const outcome = mode.onDart(currentMatch, entry) || {};

  if (outcome.slotClass) entry.slotClass = outcome.slotClass;
  if (outcome.slotLabel) entry.slotLabel = outcome.slotLabel;
  if (typeof outcome.pointsAdded === 'number') {
    currentMatch.turn.pointsAdded += outcome.pointsAdded;
  }
  if (outcome.bust) {
    currentMatch.turn.bust = true;
    currentMatch.turn.pointsAdded = 0;
  }
  if (outcome.legWon) currentMatch.turn.legWon = true;
  if (outcome.matchWon) currentMatch.turn.matchWon = true;

  const reachedThree = currentMatch.turn.darts.length >= 3;
  currentMatch.turn.locked = Boolean(outcome.lockTurn || outcome.bust || outcome.legWon || outcome.matchWon || reachedThree);

  let sound = outcome.sound;
  if (!sound) {
    if (outcome.bust) sound = 'bust';
    else if (dart.ring === 'miss') sound = 'miss';
    else if (dart.ring === 'bullseye') sound = 'bullseye';
    else if (dart.ring === 'bull') sound = 'bull';
    else if (dart.ring === 'triple') sound = 'triple';
    else if (dart.ring === 'double') sound = 'double';
    else sound = 'single';
  }

  persistMatch();

  return {
    dart: entry,
    sound,
    fx: outcome.fx || null,
    bust: Boolean(outcome.bust),
    legWon: Boolean(outcome.legWon),
    matchWon: Boolean(outcome.matchWon),
    locked: currentMatch.turn.locked
  };
}

/* ---------- Validation du tour ("Valider" / "Terminer") ---------- */
export function commitTurn(mode) {
  if (!currentMatch || currentMatch.status !== 'playing') return null;

  pushUndo();

  const activeActor = getActiveActor(currentMatch);
  const activePlayer = getActivePlayer(currentMatch);
  const prevIndex = currentMatch.activeActorIndex;

  // Enregistre la volée avant onTurnEnd (qui peut réinitialiser la manche suivante)
  appendTurnRecord(mode, currentMatch, activeActor, activePlayer);

  const outcome = mode.onTurnEnd(currentMatch) || {};

  let speech = '';
  if (outcome.speech) {
    const multi = currentMatch.players.length > 1;
    speech = multi && activePlayer ? `${activePlayer.name} : ${outcome.speech}` : outcome.speech;
  }

  if (outcome.matchFinished || currentMatch.turn.matchWon) {
    currentMatch.status = 'finished';
    currentMatch.finishedAt = Date.now();
    clearActiveMatch();
    return {
      speech,
      matchFinished: true,
      summary: buildMatchSummary(mode, currentMatch),
      toast: outcome.toast || null
    };
  }

  if (activeActor && activeActor.playerIds.length > 1) {
    activeActor.cursor = (activeActor.cursor + 1) % activeActor.playerIds.length;
  }

  if (typeof outcome.nextActorIndex === 'number' && outcome.nextActorIndex >= 0 && outcome.nextActorIndex < currentMatch.actors.length) {
    currentMatch.activeActorIndex = outcome.nextActorIndex;
  } else {
    currentMatch.activeActorIndex = (prevIndex + 1) % currentMatch.actors.length;
  }

  if (outcome.incrementRound === true || (outcome.incrementRound !== false && currentMatch.activeActorIndex <= prevIndex && !outcome.legStarted)) {
    currentMatch.round += 1;
  } else if (outcome.legStarted) {
    currentMatch.round = 1;
  }

  currentMatch.turn = {
    darts: [],
    locked: false,
    bust: false,
    legWon: false,
    matchWon: false,
    pointsAdded: 0,
    meta: {}
  };

  persistMatch();

  return {
    speech,
    matchFinished: false,
    legStarted: Boolean(outcome.legStarted),
    toast: outcome.toast || null
  };
}

/* ---------- Fin anticipée (ex. Jeu libre) ---------- */
export function finishMatchEarly(mode) {
  if (!currentMatch) return null;
  if (currentMatch.turn?.darts?.length > 0) {
    const activeActor = getActiveActor(currentMatch);
    const activePlayer = getActivePlayer(currentMatch);
    appendTurnRecord(mode, currentMatch, activeActor, activePlayer);
  }
  currentMatch.status = 'finished';
  currentMatch.finishedAt = Date.now();
  const summary = buildMatchSummary(mode, currentMatch);
  clearActiveMatch();
  return summary;
}

/* ---------- Annulation (Undo complet) ---------- */
export function undoLastAction() {
  if (undoStack.length === 0) return null;
  currentMatch = ensureMatchShape(undoStack.pop());
  persistMatch();
  return currentMatch;
}

/* ---------- Préférences joueur en cours de match ---------- */
export function setPlayerInputMode(playerId, inputMode) {
  const player = getPlayerById(playerId);
  if (!player) return;
  player.inputMode = inputMode === 'keypad' ? 'keypad' : 'board';
  persistMatch();
}

export function setPlayerCheckoutAssist(playerId, enabled) {
  const player = getPlayerById(playerId);
  if (!player) return;
  player.checkoutAssist = Boolean(enabled);
  persistMatch();
}

/* ---------- Résumé d'historique ---------- */
export function buildMatchSummary(mode, match = currentMatch) {
  const rankings = mode.getRankings(match) || [];
  const winnerActorIds = new Set(rankings.filter((r) => r.isWinner).map((r) => r.actorId));
  const rankByActor = new Map(rankings.map((r) => [r.actorId, r.rank]));

  const playerSummaries = match.players.map((pl) => {
    const actor = getActorForPlayer(pl.id, match);
    const actorId = actor ? actor.id : pl.id;
    const display = actor ? mode.getActorDisplay(match, actor) : { score: '—' };
    const hitPoints = Array.isArray(pl.hitPoints) && pl.hitPoints.length > 0
      ? deepClone(pl.hitPoints)
      : [];
    const relPoints = Array.isArray(pl.relPoints) && pl.relPoints.length > 0
      ? deepClone(pl.relPoints)
      : [];
    return {
      id: pl.id,
      profileId: pl.profileId,
      isGuest: pl.isGuest,
      name: pl.name,
      emoji: pl.emoji,
      color: pl.color,
      actorId,
      actorName: actor ? actor.name : pl.name,
      rank: rankByActor.get(actorId) || 1,
      isWinner: winnerActorIds.has(actorId),
      displayScore: String(display.score ?? '—'),
      dartsThrown: pl.dartsThrown,
      hitsByZone: deepClone(pl.hitsByZone),
      ...(hitPoints.length > 0 ? { hitPoints } : {}),
      ...(relPoints.length > 0 ? { relPoints } : {}),
      modeStats: mode.getPlayerMatchStats(match, pl) || {}
    };
  });

  const finishedAt = match.finishedAt || Date.now();

  return {
    id: match.id,
    modeId: match.modeId,
    modeName: match.modeName,
    subtitle: mode.getSubtitle(match),
    options: deepClone(match.options),
    isTeams: match.isTeams,
    recordStats: match.recordStats,
    startedAt: match.startedAt,
    finishedAt,
    durationMs: Math.max(0, finishedAt - match.startedAt),
    rankings,
    players: playerSummaries,
    turnHistory: deepClone(Array.isArray(match.turnHistory) ? match.turnHistory : [])
  };
}
