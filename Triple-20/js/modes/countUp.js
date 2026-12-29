/* ==========================================================================
   TRIPLE 20 — Mode Count-Up (Score maximal)
   ========================================================================== */

import { getActiveActor, getActivePlayer, getActorForPlayer } from '../core/state.js';

export const countUpMode = {
  id: 'countUp',
  name: 'Count-Up',
  category: 'classic',
  available: true,
  shortDesc: 'Marque un maximum de points en X tours.',
  minPlayers: 1,
  maxPlayers: 8,
  supportsTeams: true,
  allowEarlyFinish: false,
  duration: '5–10 min',

  defaultOptions: {
    rounds: 8
  },

  optionSchema: [
    {
      key: 'rounds',
      label: 'Nombre de tours',
      type: 'segmented',
      choices: [
        { value: 6, label: '6' },
        { value: 8, label: '8' },
        { value: 10, label: '10' },
        { value: 12, label: '12' },
        { value: 15, label: '15' }
      ],
      help: 'Chaque joueur (ou équipe) lance ce nombre de volées de 3 fléchettes. 8 tours = 24 fléchettes.'
    }
  ],

  rules: {
    goal: 'Cumuler le plus grand nombre de points possible avant la fin des tours.',
    howTo: [
      'Tout le monde part à 0.',
      'À chaque tour, tu lances 3 fléchettes et leur total s’ajoute à ton score.',
      'Aucune contrainte de zone : chaque point compte.'
    ],
    win: 'Après le dernier tour, le joueur (ou l’équipe) avec le score le plus élevé gagne.',
    schema: 'straight_out'
  },

  initState(match) {
    const actors = {};
    for (const actor of match.actors) {
      actors[actor.id] = { score: 0 };
    }
    const playerStats = {};
    for (const pl of match.players) {
      playerStats[pl.id] = { bestTurn: 0, totalPoints: 0 };
    }
    return { actors, playerStats };
  },

  getSubtitle(match) {
    const total = Number(match.options.rounds) || 8;
    const current = Math.min(match.round, total);
    return `Tour ${current} / ${total}`;
  },

  onDart(match, dart) {
    const ms = match.modeState;
    const actor = getActiveActor(match);
    const player = getActivePlayer(match);

    if (match.turn.darts.length === 1) {
      match.turn.meta = { turnPoints: 0 };
    }
    match.turn.meta.turnPoints += dart.score;
    ms.actors[actor.id].score += dart.score;
    ms.playerStats[player.id].totalPoints += dart.score;

    const total = match.turn.meta.turnPoints;
    if (match.turn.darts.length === 3) {
      if (total === 180) {
        return { pointsAdded: dart.score, sound: 'max180', fx: { text: '180 !', variant: 'big' } };
      }
      if (total >= 140) {
        return { pointsAdded: dart.score, sound: 'ton', fx: { text: `${total} !`, variant: 'big' } };
      }
      if (total >= 100) {
        return { pointsAdded: dart.score, sound: 'ton', fx: { text: `${total} !`, variant: 'triple' } };
      }
    }

    return { pointsAdded: dart.score };
  },

  onTurnEnd(match) {
    const ms = match.modeState;
    const actor = getActiveActor(match);
    const player = getActivePlayer(match);
    const pts = Number(match.turn.meta?.turnPoints) || 0;
    const pStat = ms.playerStats[player.id];

    if (pts > pStat.bestTurn) pStat.bestTurn = pts;

    const totalScore = ms.actors[actor.id].score;
    const maxRounds = Number(match.options.rounds) || 8;
    const isLastTurn = match.activeActorIndex === match.actors.length - 1 && match.round >= maxRounds;

    const speech = `${pts} point${pts > 1 ? 's' : ''}, total ${totalScore}`;
    return { speech, matchFinished: isLastTurn };
  },

  getActorDisplay(match, actor) {
    const score = match.modeState.actors[actor.id].score;
    let darts = 0;
    for (const pid of actor.playerIds) {
      const pl = match.players.find((p) => p.id === pid);
      if (pl) darts += pl.dartsThrown;
    }
    const avg3 = darts > 0 ? ((score / darts) * 3).toFixed(1) : '0.0';
    return {
      score,
      meta: `Moy. ${avg3}`
    };
  },

  getBoardState() {
    return {};
  },

  getRankings(match) {
    const rows = match.actors.map((actor) => ({
      actorId: actor.id,
      name: actor.name,
      emoji: actor.emoji,
      color: actor.color,
      scoreNum: match.modeState.actors[actor.id].score
    }));

    rows.sort((a, b) => b.scoreNum - a.scoreNum);

    let rank = 1;
    return rows.map((row, i) => {
      if (i > 0 && row.scoreNum < rows[i - 1].scoreNum) rank = i + 1;
      return {
        actorId: row.actorId,
        rank,
        isWinner: rank === 1,
        name: row.name,
        emoji: row.emoji,
        color: row.color,
        score: String(row.scoreNum),
        detail: `${match.options.rounds} tours`
      };
    });
  },

  getPlayerMatchStats(match, player) {
    const pStat = match.modeState.playerStats[player.id] || {};
    const actor = getActorForPlayer(player.id, match);
    return {
      score: actor ? match.modeState.actors[actor.id].score : (pStat.totalPoints || 0),
      totalPoints: pStat.totalPoints || 0,
      bestTurn: pStat.bestTurn || 0
    };
  }
};