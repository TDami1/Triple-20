/* ==========================================================================
   TRIPLE 20 — Mode X01 (301 / 501 / 701 / personnalisé)
   ========================================================================== */

import { getCheckout, formatCheckoutCode } from '../core/checkout.js';
import { getActiveActor, getActivePlayer, getActorForPlayer } from '../core/state.js';

const DEFAULT_OPTIONS = {
  startScore: 501,
  customScore: 501,
  outRule: 'double',
  inRule: 'straight',
  format: 'single',
  legsToWin: 3,
  setsToWin: 2,
  legsPerSet: 3
};

function getTargetScore(options) {
  if (options?.startScore === 'custom') {
    const val = Math.round(Number(options.customScore) || 501);
    return Math.min(10001, Math.max(2, val));
  }
  return Number(options?.startScore) || 501;
}

function getOutRuleLabel(rule) {
  if (rule === 'double') return 'Double-Out';
  if (rule === 'master') return 'Master-Out';
  return 'Sortie libre';
}

function isDoubleCheckoutScore(score) {
  return score === 50 || (score >= 2 && score <= 40 && score % 2 === 0);
}

function formatCheckoutChip(code) {
  const lbl = formatCheckoutCode(code);
  return /^S\d+$/.test(lbl) ? lbl.slice(1) : lbl;
}

export const x01Mode = {
  id: 'x01',
  name: 'X01',
  category: 'classic',
  available: true,
  shortDesc: 'Descends à 0 pile depuis 301, 501 ou 701.',
  minPlayers: 1,
  maxPlayers: 8,
  supportsTeams: true,
  allowEarlyFinish: false,
  duration: '10–15 min',

  defaultOptions: { ...DEFAULT_OPTIONS },

  presets: [
    {
      id: '301-chill',
      label: '301 Détente',
      sub: 'Sortie libre',
      options: { startScore: 301, outRule: 'straight', inRule: 'straight', format: 'single' }
    },
    {
      id: '501-chill',
      label: '501 Détente',
      sub: 'Sortie libre',
      options: { startScore: 501, outRule: 'straight', inRule: 'straight', format: 'single' }
    },
    {
      id: '501-pro',
      label: '501 Officiel',
      sub: 'Double-Out',
      options: { startScore: 501, outRule: 'double', inRule: 'straight', format: 'single' }
    }
  ],

  optionSchema: [
    {
      key: 'startScore',
      label: 'Score de départ',
      type: 'segmented',
      choices: [
        { value: 301, label: '301' },
        { value: 501, label: '501' },
        { value: 701, label: '701' },
        { value: 'custom', label: 'Perso' }
      ],
      help: [
        { value: 301, title: '301', text: 'Rapide, idéal pour s’échauffer ou jouer à plusieurs.' },
        { value: 501, title: '501 (officiel)', text: 'Le format standard de compétition.' },
        { value: 701, title: '701', text: 'Partie plus longue, souvent jouée en équipe.' },
        { value: 'custom', title: 'Perso', text: 'Choisis librement un score entre 2 et 10 001.' }
      ]
    },
    {
      key: 'customScore',
      label: 'Score personnalisé',
      type: 'number',
      min: 2,
      max: 10001,
      step: 1,
      showIf: (opts) => opts.startScore === 'custom'
    },
    {
      key: 'outRule',
      label: 'Règle de sortie',
      type: 'segmented',
      choices: [
        { value: 'straight', label: 'Libre' },
        { value: 'double', label: 'Double' },
        { value: 'master', label: 'Master' }
      ],
      help: [
        { value: 'straight', title: 'Libre', text: 'N’importe quelle zone permet de finir à 0. Idéal pour débuter.' },
        { value: 'double', title: 'Double (officiel)', text: 'La dernière flèche doit toucher un anneau double ou la bulle 50.' },
        { value: 'master', title: 'Master', text: 'Finir sur un double, un triple ou la bulle 50.' }
      ],
      helpSchema: (val) => (val === 'double' ? 'double_out' : val === 'master' ? 'master_out' : 'straight_out')
    },
    {
      key: 'format',
      label: 'Format du match',
      type: 'segmented',
      choices: [
        { value: 'single', label: '1 manche' },
        { value: 'legs', label: 'Manches' },
        { value: 'sets', label: 'Sets' }
      ],
      help: [
        { value: 'single', title: '1 manche', text: 'Une seule descente à 0, le premier arrivé gagne.' },
        { value: 'legs', title: 'Manches', text: 'Le premier à remporter X manches gagne le match.' },
        { value: 'sets', title: 'Sets', text: 'Plusieurs manches forment un set, comme en tournoi.' }
      ]
    },
    {
      key: 'legsToWin',
      label: 'Manches pour gagner',
      type: 'segmented',
      choices: [
        { value: 2, label: '2' },
        { value: 3, label: '3' },
        { value: 5, label: '5' },
        { value: 7, label: '7' }
      ],
      showIf: (opts) => opts.format === 'legs'
    },
    {
      key: 'setsToWin',
      label: 'Sets pour gagner',
      type: 'segmented',
      choices: [
        { value: 2, label: '2' },
        { value: 3, label: '3' },
        { value: 5, label: '5' }
      ],
      showIf: (opts) => opts.format === 'sets'
    },
    {
      key: 'legsPerSet',
      label: 'Manches par set',
      type: 'segmented',
      advanced: true,
      choices: [
        { value: 2, label: '2' },
        { value: 3, label: '3' },
        { value: 5, label: '5' }
      ],
      showIf: (opts) => opts.format === 'sets',
      help: 'Nombre de manches à remporter pour décrocher un set.'
    },
    {
      key: 'inRule',
      label: 'Règle d’entrée',
      type: 'segmented',
      advanced: true,
      choices: [
        { value: 'straight', label: 'Libre' },
        { value: 'double', label: 'Double-In' }
      ],
      help: [
        { value: 'straight', title: 'Libre', text: 'Tous les points comptent dès la première fléchette.' },
        { value: 'double', title: 'Double-In', text: 'Tes points ne comptent qu’après avoir touché un double (ou la bulle 50).' }
      ],
      helpSchema: 'double_in'
    }
  ],

  rules: {
    goal: 'Être le premier à ramener son score exactement à 0.',
    howTo: [
      'Chaque joueur (ou équipe) part avec le même capital de points (ex. 501).',
      'À chaque volée de 3 fléchettes, les points marqués sont soustraits du score restant.',
      'Si tu dépasses 0 ou ne respectes pas la règle de sortie, c’est un « Bust » : ton score revient à celui du début du tour.',
      'Dès qu’une fin est possible, Triple 20 affiche la combinaison conseillée (checkout) et éclaire la zone à viser.'
    ],
    win: 'Le premier à atteindre 0 pile remporte la manche (puis le nombre de manches ou de sets choisi).',
    schema: 'x01_out'
  },

  initState(match) {
    const target = getTargetScore(match.options);
    const autoStart = match.options.inRule !== 'double';
    const actors = {};
    for (const actor of match.actors) {
      actors[actor.id] = {
        score: target,
        started: autoStart,
        legsWon: 0,
        setsWon: 0,
        totalLegsWon: 0,
        legDarts: 0
      };
    }

    const playerStats = {};
    for (const pl of match.players) {
      playerStats[pl.id] = {
        totalPoints: 0,
        bestTurn: 0,
        highestCheckout: 0,
        bestLegDarts: null,
        tons: 0,
        ton40: 0,
        max180: 0,
        doubleAttempts: 0,
        doubleHits: 0
      };
    }

    return {
      target,
      actors,
      playerStats,
      legStarterIndex: 0,
      legNumber: 1,
      setNumber: 1,
      setJustWon: false
    };
  },

  getOptionsSummary(options) {
    const opts = { ...DEFAULT_OPTIONS, ...(options || {}) };
    const parts = [String(getTargetScore(opts)), getOutRuleLabel(opts.outRule)];
    if (opts.inRule === 'double') parts.push('Double-In');
    if (opts.format === 'legs') parts.push(`Premier à ${opts.legsToWin} m.`);
    else if (opts.format === 'sets') parts.push(`${opts.setsToWin} sets (${opts.legsPerSet} m.)`);
    else parts.push('1 manche');
    return parts.join(' · ');
  },

  getSubtitle(match) {
    const target = getTargetScore(match.options);
    const parts = [String(target), getOutRuleLabel(match.options.outRule)];
    if (match.options.inRule === 'double') parts.push('Double-In');
    if (match.options.format === 'legs') parts.push(`FT${match.options.legsToWin}`);
    else if (match.options.format === 'sets') parts.push(`Sets FT${match.options.setsToWin}`);
    return parts.join(' · ');
  },

  onDart(match, dart) {
    const ms = match.modeState;
    const actor = getActiveActor(match);
    const player = getActivePlayer(match);
    const aState = ms.actors[actor.id];
    const pStat = ms.playerStats[player.id];
    const outRule = match.options.outRule;

    if (match.turn.darts.length === 1) {
      match.turn.meta = {
        startScore: aState.score,
        startStarted: aState.started,
        startTotalPoints: pStat.totalPoints,
        turnPoints: 0,
        checkoutScore: null
      };
    }

    const meta = match.turn.meta;
    const prevScore = aState.score;
    aState.legDarts += 1;

    if (aState.started && outRule === 'double' && isDoubleCheckoutScore(prevScore)) {
      pStat.doubleAttempts += 1;
    }

    // Gestion Double-In
    if (!aState.started) {
      if (dart.multiplier === 2) {
        aState.started = true;
      } else {
        const ref = dart.ring === 'bull' ? '25' : (dart.label || dart.code);
        return {
          pointsAdded: 0,
          slotClass: dart.ring === 'miss' ? 'is-miss' : 'is-miss is-compact',
          slotLabel: dart.ring === 'miss' ? 'Miss' : `0 (${ref})`,
          fx: { text: dart.ring === 'miss' ? 'Miss' : `0 (${ref})`, variant: 'miss' }
        };
      }
    }

    const nextScore = prevScore - dart.score;
    const isBust =
      nextScore < 0 ||
      ((outRule === 'double' || outRule === 'master') && nextScore === 1) ||
      (outRule === 'double' && nextScore === 0 && dart.multiplier !== 2) ||
      (outRule === 'master' && nextScore === 0 && dart.multiplier < 2);

    if (isBust) {
      aState.score = meta.startScore;
      aState.started = meta.startStarted;
      pStat.totalPoints = meta.startTotalPoints;
      meta.turnPoints = 0;
      return {
        bust: true,
        lockTurn: true,
        slotClass: 'is-bust',
        slotLabel: 'BUST',
        sound: 'bust',
        fx: { text: 'BUST !', variant: 'bust' }
      };
    }

    aState.score = nextScore;
    pStat.totalPoints += dart.score;
    meta.turnPoints += dart.score;

    if (nextScore === 0) {
      if (outRule === 'double' && dart.multiplier === 2) {
        pStat.doubleHits += 1;
      }
      meta.checkoutScore = meta.startScore;
      pStat.highestCheckout = Math.max(pStat.highestCheckout, meta.startScore);
      if (pStat.bestLegDarts === null || aState.legDarts < pStat.bestLegDarts) {
        pStat.bestLegDarts = aState.legDarts;
      }

      aState.legsWon += 1;
      aState.totalLegsWon += 1;

      let matchWon = false;
      ms.setJustWon = false;

      if (match.options.format === 'single') {
        matchWon = true;
      } else if (match.options.format === 'legs') {
        if (aState.legsWon >= (Number(match.options.legsToWin) || 3)) {
          matchWon = true;
        }
      } else if (match.options.format === 'sets') {
        if (aState.legsWon >= (Number(match.options.legsPerSet) || 3)) {
          aState.setsWon += 1;
          ms.setJustWon = true;
          if (aState.setsWon >= (Number(match.options.setsToWin) || 2)) {
            matchWon = true;
          }
        }
      }

      return {
        pointsAdded: dart.score,
        legWon: true,
        matchWon,
        lockTurn: true,
        sound: 'win',
        fx: {
          text: matchWon ? 'VICTOIRE !' : ms.setJustWon ? 'SET !' : 'MANCHE !',
          variant: 'big'
        }
      };
    }

    if (match.turn.darts.length === 3) {
      if (meta.turnPoints === 180) {
        return { pointsAdded: dart.score, sound: 'max180', fx: { text: '180 !', variant: 'big' } };
      }
      if (meta.turnPoints >= 140) {
        return { pointsAdded: dart.score, sound: 'ton', fx: { text: `${meta.turnPoints} !`, variant: 'big' } };
      }
      if (meta.turnPoints >= 100) {
        return { pointsAdded: dart.score, sound: 'ton', fx: { text: `${meta.turnPoints} !`, variant: 'triple' } };
      }
    }

    return { pointsAdded: dart.score };
  },

  getTurnSummary(match) {
    const ms = match.modeState;
    const actor = getActiveActor(match);
    const aState = ms.actors[actor.id];
    const meta = match.turn.meta || {};

    if (match.turn.bust) {
      return {
        totalLabel: 'BUST',
        resultLabel: `→ ${aState.score}`,
        bannerText: `BUST · reste ${aState.score}`,
        bannerVariant: 'bust',
        buttonTag: 'BUST',
        note: 'Bust'
      };
    }

    if (match.turn.matchWon || match.turn.legWon) {
      const out = Number(meta.checkoutScore ?? meta.turnPoints ?? 0);
      const prefix = match.turn.matchWon ? 'Victoire' : ms.setJustWon ? 'Set' : 'Manche';
      return {
        totalLabel: String(out),
        resultLabel: 'OUT',
        bannerText: `${prefix} · Checkout ${out} !`,
        bannerVariant: 'win',
        buttonTag: String(out),
        note: `Checkout ${out}`
      };
    }

    const pts = Number(meta.turnPoints) || 0;
    const waitingDouble = !aState.started;
    return {
      totalLabel: String(pts),
      resultLabel: `→ ${aState.score}`,
      bannerText: waitingDouble
        ? 'Volée : 0 · vise un double'
        : (pts === 180 ? 'Volée : 180 !' : `Volée : ${pts}`),
      bannerVariant: pts >= 100 ? 'big' : '',
      buttonTag: String(pts),
      note: waitingDouble ? 'Double-In' : ''
    };
  },

  onTurnEnd(match) {
    const ms = match.modeState;
    const actor = getActiveActor(match);
    const player = getActivePlayer(match);
    const aState = ms.actors[actor.id];
    const pStat = ms.playerStats[player.id];
    const meta = match.turn.meta || {};
    const pts = match.turn.bust ? 0 : (Number(meta.turnPoints) || 0);

    if (!match.turn.bust && pts > 0) {
      pStat.bestTurn = Math.max(pStat.bestTurn, pts);
      if (pts === 180) pStat.max180 += 1;
      else if (pts >= 140) pStat.ton40 += 1;
      else if (pts >= 100) pStat.tons += 1;
    }

    let speech = '';
    if (match.turn.bust) {
      speech = `Bust, il reste ${aState.score}`;
    } else if (match.turn.matchWon) {
      speech = `Checkout ${meta.checkoutScore}, victoire !`;
    } else if (match.turn.legWon) {
      speech = `Checkout ${meta.checkoutScore}, ${ms.setJustWon ? 'set remporté' : 'manche remportée'}`;
    } else if (pts === 180) {
      speech = `180 ! Il reste ${aState.score}`;
    } else if (!aState.started) {
      speech = 'Pas encore entré, vise un double';
    } else {
      speech = `${pts} point${pts > 1 ? 's' : ''}, il reste ${aState.score}`;
    }

    if (match.turn.matchWon) {
      return { matchFinished: true, speech };
    }

    if (match.turn.legWon) {
      const target = getTargetScore(match.options);
      const autoStart = match.options.inRule !== 'double';
      const resetLegs = ms.setJustWon;
      for (const a of match.actors) {
        ms.actors[a.id].score = target;
        ms.actors[a.id].started = autoStart;
        ms.actors[a.id].legDarts = 0;
        if (resetLegs) ms.actors[a.id].legsWon = 0;
      }
      ms.legStarterIndex = (ms.legStarterIndex + 1) % match.actors.length;
      ms.legNumber += 1;
      if (resetLegs) {
        ms.setNumber += 1;
        ms.setJustWon = false;
      }
      const starter = match.actors[ms.legStarterIndex];
      return {
        legStarted: true,
        nextActorIndex: ms.legStarterIndex,
        incrementRound: false,
        speech,
        toast: `${resetLegs ? `Set ${ms.setNumber}` : `Manche ${ms.legNumber}`} — ${starter.name} commence`
      };
    }

    return { speech };
  },

  getActorDisplay(match, actor) {
    const ms = match.modeState;
    const aState = ms.actors[actor.id];
    const activeActor = getActiveActor(match);
    const activePlayer = getActivePlayer(match);
    const isActive = activeActor && activeActor.id === actor.id;

    let pts = 0;
    let darts = 0;
    for (const pid of actor.playerIds) {
      pts += ms.playerStats[pid]?.totalPoints || 0;
      const pl = match.players.find((p) => p.id === pid);
      if (pl) darts += pl.dartsThrown;
    }
    const avg3 = darts > 0 ? ((pts / darts) * 3).toFixed(1) : '0.0';

    const metaParts = [];
    if (match.options.format === 'legs') {
      metaParts.push(`M: ${aState.legsWon}/${match.options.legsToWin}`);
    } else if (match.options.format === 'sets') {
      metaParts.push(`S: ${aState.setsWon}/${match.options.setsToWin} · M: ${aState.legsWon}`);
    }
    if (!aState.started) {
      metaParts.push('Attente Double-In');
    } else {
      metaParts.push(`Moy. ${avg3}`);
    }

    let checkout = null;
    if (isActive && !match.turn.locked && aState.started && activePlayer?.checkoutAssist !== false) {
      const dartsLeft = 3 - match.turn.darts.length;
      const path = getCheckout(aState.score, dartsLeft, match.options.outRule);
      if (path && path.length > 0) {
        checkout = path.map(formatCheckoutChip);
      }
    }

    return {
      score: aState.score,
      meta: metaParts.join(' · '),
      checkout
    };
  },

  getBoardState(match) {
    if (match.turn.locked) return {};
    const actor = getActiveActor(match);
    const player = getActivePlayer(match);
    const aState = match.modeState.actors[actor.id];
    if (!aState.started) {
      return { suggested: ['ALL_DOUBLE'] };
    }
    if (player?.checkoutAssist !== false) {
      const dartsLeft = 3 - match.turn.darts.length;
      const path = getCheckout(aState.score, dartsLeft, match.options.outRule);
      if (path && path.length > 0) {
        return { suggested: [path[0]] };
      }
    }
    return {};
  },

  getRankings(match) {
    const ms = match.modeState;
    const rows = match.actors.map((actor) => {
      const st = ms.actors[actor.id];
      const detailParts = [];
      if (match.options.format === 'sets') detailParts.push(`${st.setsWon} set${st.setsWon > 1 ? 's' : ''}`);
      if (match.options.format !== 'single') detailParts.push(`${st.totalLegsWon} manche${st.totalLegsWon > 1 ? 's' : ''}`);
      if (st.score > 0) detailParts.push(`reste ${st.score}`);
      return {
        actorId: actor.id,
        name: actor.name,
        emoji: actor.emoji,
        color: actor.color,
        setsWon: st.setsWon,
        totalLegsWon: st.totalLegsWon,
        remaining: st.score,
        score: String(st.score),
        detail: detailParts.join(' · ')
      };
    });

    rows.sort((a, b) => {
      if (b.setsWon !== a.setsWon) return b.setsWon - a.setsWon;
      if (b.totalLegsWon !== a.totalLegsWon) return b.totalLegsWon - a.totalLegsWon;
      return a.remaining - b.remaining;
    });

    let rank = 1;
    return rows.map((row, i) => {
      if (i > 0) {
        const prev = rows[i - 1];
        const tied =
          row.setsWon === prev.setsWon &&
          row.totalLegsWon === prev.totalLegsWon &&
          row.remaining === prev.remaining;
        if (!tied) rank = i + 1;
      }
      return {
        actorId: row.actorId,
        rank,
        isWinner: rank === 1,
        name: row.name,
        emoji: row.emoji,
        color: row.color,
        score: match.options.format === 'single'
          ? row.score
          : match.options.format === 'sets'
            ? `${row.setsWon}S`
            : `${row.totalLegsWon}M`,
        detail: row.detail
      };
    });
  },

  getPlayerMatchStats(match, player) {
    const pStat = match.modeState.playerStats[player.id] || {};
    const avg3 = player.dartsThrown > 0 ? (pStat.totalPoints / player.dartsThrown) * 3 : 0;
    const actor = getActorForPlayer(player.id, match);
    return {
      totalPoints: pStat.totalPoints || 0,
      avg3: Number(avg3.toFixed(2)),
      bestTurn: pStat.bestTurn || 0,
      highestCheckout: pStat.highestCheckout || 0,
      bestLegDarts: pStat.bestLegDarts || null,
      tons: pStat.tons || 0,
      ton40: pStat.ton40 || 0,
      max180: pStat.max180 || 0,
      doubleAttempts: pStat.doubleAttempts || 0,
      doubleHits: pStat.doubleHits || 0,
      remaining: actor ? match.modeState.actors[actor.id].score : 0
    };
  }
};
