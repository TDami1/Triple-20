/* ==========================================================================
   TRIPLE 20 — Mode Jeu libre (sans règle ni limite)
   ========================================================================== */

import { getActiveActor, getActivePlayer } from '../core/state.js';

export const freePlayMode = {
  id: 'freePlay',
  name: 'Jeu libre',
  category: 'free',
  available: true,
  shortDesc: 'Lance sans règle pour suivre tes zones et ta heatmap.',
  minPlayers: 1,
  maxPlayers: 8,
  supportsTeams: false,
  allowEarlyFinish: true,
  duration: 'Libre',

  defaultOptions: {},
  presets: [],
  optionSchema: [],

  rules: {
    goal: 'Enregistrer tes fléchettes librement, sans score cible ni limite de tours.',
    howTo: [
      'Entre chaque fléchette comme dans une partie normale.',
      'Consulte ta répartition, tes volées et ta carte de chaleur à tout moment via l’icône Stats en haut.',
      'Quand tu as fini ta session, appuie sur le drapeau en haut ou « Terminer la session » dans le menu.'
    ],
    win: 'Aucun gagnant : ce mode sert à s’échauffer, s’amuser librement ou analyser ses zones touchées.',
    schema: 'straight_out'
  },

  initState(match) {
    const playerStats = {};
    for (const pl of match.players) {
      playerStats[pl.id] = { totalPoints: 0, bestTurn: 0 };
    }
    return { playerStats };
  },

  getOptionsSummary() {
    return 'Aucune limite · suivi libre';
  },

  getSubtitle(match) {
    const totalDarts = match.players.reduce((acc, p) => acc + (p.dartsThrown || 0), 0);
    return `Tour ${match.round} · ${totalDarts} fl.`;
  },

  onDart(match, dart) {
    const player = getActivePlayer(match);
    const pStat = match.modeState.playerStats[player.id];

    if (match.turn.darts.length === 1) {
      match.turn.meta = { turnPoints: 0 };
    }
    match.turn.meta.turnPoints += dart.score;
    pStat.totalPoints += dart.score;

    const total = match.turn.meta.turnPoints;
    if (match.turn.darts.length === 3 && total === 180) {
      return { pointsAdded: dart.score, sound: 'max180', fx: { text: '180 !', variant: 'big' } };
    }

    return { pointsAdded: dart.score };
  },

  getTurnSummary(match) {
    const actor = getActiveActor(match);
    const pl = match.players.find((p) => p.id === actor.playerIds[0]);
    const totalPoints = match.modeState.playerStats[pl?.id]?.totalPoints || 0;
    const pts = Number(match.turn.meta?.turnPoints) || 0;
    return {
      totalLabel: String(pts),
      resultLabel: `→ ${totalPoints}`,
      bannerText: pts === 180 ? 'Volée : 180 !' : `Volée : ${pts}`,
      bannerVariant: pts >= 100 ? 'big' : '',
      buttonTag: String(pts),
      note: ''
    };
  },

  onTurnEnd(match) {
    const player = getActivePlayer(match);
    const pStat = match.modeState.playerStats[player.id];
    const pts = Number(match.turn.meta?.turnPoints) || 0;
    if (pts > pStat.bestTurn) pStat.bestTurn = pts;
    return { speech: `${pts} point${pts > 1 ? 's' : ''}` };
  },

  getActorDisplay(match, actor) {
    const pl = match.players.find((p) => p.id === actor.playerIds[0]);
    const pStat = match.modeState.playerStats[pl?.id] || { totalPoints: 0 };
    const darts = pl?.dartsThrown || 0;
    const avg3 = darts > 0 ? ((pStat.totalPoints / darts) * 3).toFixed(1) : '0.0';
    return {
      score: pStat.totalPoints,
      meta: `${darts} fl. · Moy. ${avg3}`
    };
  },

  getBoardState() {
    return {};
  },

  getRankings(match) {
    const rows = match.actors.map((actor) => {
      const pl = match.players.find((p) => p.id === actor.playerIds[0]);
      const pStat = match.modeState.playerStats[pl?.id] || { totalPoints: 0 };
      return {
        actorId: actor.id,
        name: actor.name,
        emoji: actor.emoji,
        color: actor.color,
        points: pStat.totalPoints,
        darts: pl?.dartsThrown || 0
      };
    });

    rows.sort((a, b) => b.points - a.points);

    let rank = 1;
    return rows.map((row, i) => {
      if (i > 0 && row.points < rows[i - 1].points) rank = i + 1;
      return {
        actorId: row.actorId,
        rank,
        isWinner: false,
        name: row.name,
        emoji: row.emoji,
        color: row.color,
        score: String(row.points),
        detail: `${row.darts} fléchette${row.darts > 1 ? 's' : ''}`
      };
    });
  },

  getPlayerMatchStats(match, player) {
    const pStat = match.modeState.playerStats[player.id] || {};
    return {
      totalPoints: pStat.totalPoints || 0,
      bestTurn: pStat.bestTurn || 0
    };
  }
};
