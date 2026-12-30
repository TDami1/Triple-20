/* ==========================================================================
   TRIPLE 20 — Mode Halve-It (Remplis le contrat ou ton score est divisé par 2)
   ========================================================================== */

import { getActiveActor, getActivePlayer, getActorForPlayer } from '../core/state.js';

const DEFAULT_OPTIONS = {
  sequence: 'classic',
  startScore: 40
};

function makeSector(n) {
  return { type: 'sector', sector: n, label: String(n), short: String(n), spoken: `le ${n}` };
}

const CONTRACT_DOUBLE = { type: 'double', label: 'Double', short: 'DBL', spoken: 'un double' };
const CONTRACT_TRIPLE = { type: 'triple', label: 'Triple', short: 'TPL', spoken: 'un triple' };
const CONTRACT_BULL = { type: 'bull', label: 'Bulle', short: 'B', spoken: 'la bulle' };

function buildContracts(sequence) {
  if (sequence === 'short') {
    return [
      makeSector(20),
      makeSector(16),
      { ...CONTRACT_DOUBLE },
      makeSector(14),
      { ...CONTRACT_TRIPLE },
      { ...CONTRACT_BULL }
    ];
  }

  if (sequence === 'random') {
    const pool = [10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20];
    for (let i = pool.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [pool[i], pool[j]] = [pool[j], pool[i]];
    }
    const picked = pool.slice(0, 4).sort((a, b) => a - b);
    return [
      makeSector(picked[0]),
      makeSector(picked[1]),
      { ...CONTRACT_DOUBLE },
      makeSector(picked[2]),
      { ...CONTRACT_TRIPLE },
      makeSector(picked[3]),
      { ...CONTRACT_BULL }
    ];
  }

  // Classique (9 tours)
  return [
    makeSector(15),
    makeSector(16),
    { ...CONTRACT_DOUBLE },
    makeSector(17),
    makeSector(18),
    { ...CONTRACT_TRIPLE },
    makeSector(19),
    makeSector(20),
    { ...CONTRACT_BULL }
  ];
}

function getSequenceLabel(sequence) {
  if (sequence === 'short') return 'Express (6)';
  if (sequence === 'random') return 'Aléatoire (7)';
  return 'Classique (9)';
}

function getCurrentContract(match) {
  const list = match.modeState.contracts || [];
  const idx = Math.min(Math.max(0, (match.round || 1) - 1), Math.max(0, list.length - 1));
  return list[idx] || null;
}

function matchesContract(dart, contract) {
  if (!contract || dart.ring === 'miss') return false;
  if (contract.type === 'sector') return dart.sector === contract.sector;
  if (contract.type === 'double') return dart.multiplier === 2;
  if (contract.type === 'triple') return dart.multiplier === 3;
  if (contract.type === 'bull') return dart.sector === 25;
  return false;
}

function getContractSuggested(contract) {
  if (!contract) return [];
  if (contract.type === 'sector') return [`SECTOR_${contract.sector}`];
  if (contract.type === 'double') return ['ALL_DOUBLE'];
  if (contract.type === 'triple') return ['ALL_TRIPLE'];
  if (contract.type === 'bull') return ['ANY_BULL'];
  return [];
}

export const halveItMode = {
  id: 'halveIt',
  name: 'Halve-It',
  category: 'fun',
  available: true,
  shortDesc: 'Remplis le contrat du tour ou ton score est divisé par 2.',
  minPlayers: 1,
  maxPlayers: 8,
  supportsTeams: true,
  allowEarlyFinish: false,
  duration: '10 min',

  defaultOptions: { ...DEFAULT_OPTIONS },

  optionSchema: [
    {
      key: 'sequence',
      label: 'Série de contrats',
      type: 'segmented',
      choices: [
        { value: 'short', label: 'Express (6)' },
        { value: 'classic', label: 'Classique (9)' },
        { value: 'random', label: 'Aléatoire (7)' }
      ],
      help: [
        { value: 'short', title: 'Express (6 tours)', text: '20, 16, Double, 14, Triple, Bulle.' },
        { value: 'classic', title: 'Classique (9 tours)', text: '15, 16, Double, 17, 18, Triple, 19, 20, Bulle.' },
        { value: 'random', title: 'Aléatoire (7 tours)', text: '4 numéros tirés au sort (entre 10 et 20), plus Double, Triple et Bulle.' }
      ]
    },
    {
      key: 'startScore',
      label: 'Score de départ',
      type: 'segmented',
      choices: [
        { value: 0, label: '0' },
        { value: 20, label: '20' },
        { value: 40, label: '40' }
      ],
      help: [
        { value: 0, title: '0', text: 'Démarrage en douceur : rater le 1ᵉʳ tour ne fait rien perdre.' },
        { value: 20, title: '20', text: 'Petit capital de départ avec une pression légère.' },
        { value: 40, title: '40 (classique)', text: 'Un vrai enjeu dès la toute première volée.' }
      ]
    }
  ],

  rules: {
    goal: 'Finir avec le plus haut score malgré la menace de la division par 2 à chaque tour.',
    howTo: [
      'Chaque tour impose un contrat commun à tous les joueurs (un numéro, n’importe quel Double, n’importe quel Triple ou la Bulle).',
      'Chaque fléchette qui réussit le contrat ajoute sa valeur normale à ton score (la bulle 50 compte aussi comme un Double).',
      'Si tes 3 fléchettes ratent le contrat, ton score total est divisé par 2 (arrondi à l’entier inférieur).'
    ],
    win: 'Le joueur ou l’équipe avec le plus haut score après le dernier contrat remporte la partie.'
  },

  initState(match) {
    const contracts = buildContracts(match.options.sequence);
    const startScore = Number(match.options.startScore) || 0;

    const actors = {};
    for (const actor of match.actors) {
      actors[actor.id] = {
        score: startScore,
        contractsCleared: 0,
        halves: 0
      };
    }

    const playerStats = {};
    for (const pl of match.players) {
      playerStats[pl.id] = {
        totalPoints: 0,
        hits: 0,
        bestTurn: 0,
        contractsCleared: 0,
        halves: 0
      };
    }

    return { contracts, startScore, actors, playerStats };
  },

  getOptionsSummary(options) {
    const opts = { ...DEFAULT_OPTIONS, ...(options || {}) };
    return `${getSequenceLabel(opts.sequence)} · départ ${Number(opts.startScore) || 0}`;
  },

  getSubtitle(match) {
    const total = match.modeState.contracts.length;
    const round = Math.min(match.round || 1, total);
    const contract = getCurrentContract(match);
    return `${contract ? contract.label : '—'} · Tour ${round}/${total}`;
  },

  onDart(match, dart) {
    const ms = match.modeState;
    const actor = getActiveActor(match);
    const player = getActivePlayer(match);
    const aState = ms.actors[actor.id];
    const pStat = ms.playerStats[player.id];
    const contract = getCurrentContract(match);

    if (!contract) return { pointsAdded: 0, lockTurn: true };

    if (match.turn.darts.length === 1) {
      match.turn.meta = {
        contractLabel: contract.label,
        contractShort: contract.short,
        turnHits: 0,
        turnPoints: 0,
        halved: false,
        lost: 0,
        beforeHalve: aState.score
      };
    }
    const meta = match.turn.meta;

    if (matchesContract(dart, contract)) {
      const pts = dart.score;
      aState.score += pts;
      pStat.totalPoints += pts;
      pStat.hits += 1;
      meta.turnHits += 1;
      meta.turnPoints += pts;

      const slotClass = dart.ring === 'bull' || dart.ring === 'bullseye'
        ? 'is-bull'
        : dart.multiplier === 3
          ? 'is-triple'
          : dart.multiplier === 2
            ? 'is-double'
            : '';

      if (match.turn.darts.length === 3 && meta.turnPoints >= 100) {
        return {
          pointsAdded: pts,
          slotClass,
          sound: meta.turnPoints === 180 ? 'max180' : 'ton',
          fx: { text: `${meta.turnPoints} !`, variant: 'big' }
        };
      }

      const fx = dart.ring === 'bullseye'
        ? { text: 'BULL · +50', variant: 'bull' }
        : dart.ring === 'bull'
          ? { text: '+25', variant: 'bull' }
          : dart.multiplier === 3
            ? { text: `${dart.code} · +${pts}`, variant: 'triple' }
            : dart.multiplier === 2
              ? { text: `${dart.code} · +${pts}`, variant: 'double' }
              : { text: `+${pts}`, variant: 'single' };

      return { pointsAdded: pts, slotClass, fx };
    }

    // 3ᵉ flèche ratée sans aucune touche sur le contrat : division par 2
    if (match.turn.darts.length === 3 && meta.turnHits === 0) {
      const before = aState.score;
      const after = Math.floor(before / 2);
      const lost = before - after;
      aState.score = after;
      meta.beforeHalve = before;
      meta.lost = lost;
      meta.halved = lost > 0;

      if (lost > 0) {
        return {
          pointsAdded: 0,
          bust: true,
          slotClass: 'is-bust',
          slotLabel: dart.ring === 'miss' ? 'Miss' : (dart.label || dart.code),
          sound: 'bust',
          fx: { text: '÷ 2 !', variant: 'bust' }
        };
      }

      return {
        pointsAdded: 0,
        slotClass: 'is-miss',
        slotLabel: dart.ring === 'miss' ? 'Miss' : (dart.label || dart.code),
        fx: { text: 'Raté', variant: 'miss' }
      };
    }

    return {
      pointsAdded: 0,
      slotClass: 'is-miss',
      slotLabel: dart.ring === 'miss' ? 'Miss' : (dart.label || dart.code),
      fx: { text: dart.ring === 'miss' ? 'Miss' : '0', variant: 'miss' }
    };
  },

  getTurnSummary(match) {
    const actor = getActiveActor(match);
    const aState = match.modeState.actors[actor.id];
    const meta = match.turn.meta || {};
    const hits = Number(meta.turnHits) || 0;
    const pts = Number(meta.turnPoints) || 0;
    const short = meta.contractShort || '';

    if (hits === 0) {
      if (meta.halved && meta.lost > 0) {
        return {
          totalLabel: '÷ 2',
          resultLabel: `→ ${aState.score}`,
          bannerText: `÷ 2 · -${meta.lost} pts (reste ${aState.score})`,
          bannerVariant: 'bust',
          buttonTag: '÷ 2',
          note: `${short} · -${meta.lost}`
        };
      }
      return {
        totalLabel: '0',
        resultLabel: `→ ${aState.score}`,
        bannerText: `Contrat manqué · reste ${aState.score}`,
        bannerVariant: 'bust',
        buttonTag: '0',
        note: short
      };
    }

    return {
      totalLabel: `+${pts}`,
      resultLabel: `→ ${aState.score}`,
      bannerText: `Validé ! +${pts} (${hits}/3)`,
      bannerVariant: hits === 3 || pts >= 100 ? 'big' : '',
      buttonTag: `+${pts}`,
      note: short
    };
  },

  onTurnEnd(match) {
    const ms = match.modeState;
    const actor = getActiveActor(match);
    const player = getActivePlayer(match);
    const aState = ms.actors[actor.id];
    const pStat = ms.playerStats[player.id];
    const meta = match.turn.meta || {};
    const hits = Number(meta.turnHits) || 0;
    const pts = Number(meta.turnPoints) || 0;

    if (hits > 0) {
      aState.contractsCleared += 1;
      pStat.contractsCleared += 1;
      if (pts > pStat.bestTurn) pStat.bestTurn = pts;
    } else if (meta.halved) {
      aState.halves += 1;
      pStat.halves += 1;
    }

    const totalRounds = ms.contracts.length;
    const isLastTurn = match.activeActorIndex === match.actors.length - 1 && match.round >= totalRounds;

    let speech = '';
    if (hits === 0 && meta.halved) {
      speech = `Score divisé par deux, reste ${aState.score}`;
    } else if (hits === 0) {
      speech = `Contrat manqué, total ${aState.score}`;
    } else {
      speech = `Plus ${pts}, total ${aState.score}`;
    }

    return { speech, matchFinished: isLastTurn };
  },

  getActorDisplay(match, actor) {
    const aState = match.modeState.actors[actor.id];
    const metaParts = [`${aState.contractsCleared} réussi${aState.contractsCleared > 1 ? 's' : ''}`];
    if (aState.halves > 0) metaParts.push(`÷2 ×${aState.halves}`);
    return {
      score: aState.score,
      meta: metaParts.join(' · ')
    };
  },

  renderExtraHud(match) {
    const ms = match.modeState;
    const total = ms.contracts.length;
    const idx = Math.min(Math.max(0, (match.round || 1) - 1), total - 1);
    const pct = Math.min(100, Math.round(((idx + 1) / total) * 100));
    const clearedNow = (Number(match.turn.meta?.turnHits) || 0) > 0;

    const upcoming = ms.contracts.slice(idx, idx + 6);
    const chips = upcoming.map((c, i) => {
      const isCur = i === 0;
      const style = isCur
        ? `padding:2px 9px;border-radius:999px;background:${clearedNow ? 'var(--success)' : 'var(--warning)'};color:#fff;font-weight:800;font-size:0.74rem;`
        : 'padding:2px 6px;border-radius:999px;background:var(--bg-surface-2);color:var(--text-muted);font-weight:700;font-size:0.72rem;border:1px solid var(--border);';
      return `<span class="tabular" style="${style}">${c.short}</span>`;
    }).join('');

    const statusHTML = clearedNow
      ? `<span class="text-xs fw-bold" style="color:var(--success);flex-shrink:0;">✓ Validé</span>`
      : `<span class="text-xs fw-bold tabular" style="color:var(--danger);flex-shrink:0;">÷ 2 si 0/3</span>`;

    return (
      `<div style="display:flex;flex-direction:column;gap:5px;padding:6px 10px;border-radius:var(--radius-md);background:var(--bg-surface);border:1px solid var(--border);">` +
        `<div style="display:flex;align-items:center;justify-content:space-between;gap:8px;">` +
          `<div style="display:flex;align-items:center;gap:4px;overflow:hidden;">${chips}</div>` +
          statusHTML +
        `</div>` +
        `<div style="height:4px;border-radius:999px;background:var(--bg-surface-3);overflow:hidden;">` +
          `<div style="height:100%;width:${pct}%;background:${clearedNow ? 'var(--success)' : 'var(--warning)'};transition:width 180ms ease;"></div>` +
        `</div>` +
      `</div>`
    );
  },

  getBoardState(match) {
    if (match.turn.locked) return {};
    return { suggested: getContractSuggested(getCurrentContract(match)) };
  },

  getRankings(match) {
    const ms = match.modeState;
    const total = ms.contracts.length;
    const rows = match.actors.map((actor) => {
      const st = ms.actors[actor.id];
      const detailParts = [`${st.contractsCleared}/${total} contrats`];
      if (st.halves > 0) detailParts.push(`${st.halves} ÷2`);
      return {
        actorId: actor.id,
        name: actor.name,
        emoji: actor.emoji,
        color: actor.color,
        scoreNum: st.score,
        cleared: st.contractsCleared,
        score: String(st.score),
        detail: detailParts.join(' · ')
      };
    });

    rows.sort((a, b) => {
      if (b.scoreNum !== a.scoreNum) return b.scoreNum - a.scoreNum;
      return b.cleared - a.cleared;
    });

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
        score: row.score,
        detail: row.detail
      };
    });
  },

  getPlayerMatchStats(match, player) {
    const pStat = match.modeState.playerStats[player.id] || {};
    const actor = getActorForPlayer(player.id, match);
    return {
      score: actor ? match.modeState.actors[actor.id].score : 0,
      hits: pStat.hits || 0,
      bestTurn: pStat.bestTurn || 0,
      contractsCleared: pStat.contractsCleared || 0,
      halves: pStat.halves || 0
    };
  },

  getPlayerStatBoxes(pl) {
    const m = pl.modeStats || {};
    return [
      { label: 'Fléchettes', value: String(pl.dartsThrown || 0) },
      { label: 'Contrats', value: String(m.contractsCleared || 0) },
      { label: 'Meilleure volée', value: String(m.bestTurn || 0) },
      { label: 'Divisions (÷2)', value: String(m.halves || 0) }
    ];
  }
};
