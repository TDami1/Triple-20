/* ==========================================================================
   TRIPLE 20 — Mode Le Sniper (Zones aléatoires & combos)
   ========================================================================== */

import { getActiveActor, getActivePlayer } from '../core/state.js';

const DEFAULT_OPTIONS = {
  difficulty: 'medium',
  format: 'rounds',
  rounds: 8,
  lives: 3
};

function getDifficultyLabel(diff) {
  if (diff === 'easy') return 'Facile';
  if (diff === 'hard') return 'Difficile';
  if (diff === 'mixed') return 'Mixte';
  return 'Moyen';
}

function makeTarget(kind, sector) {
  if (kind === 'sector') {
    return {
      code: `SECTOR_${sector}`,
      label: String(sector),
      spoken: `le ${sector}`,
      kind,
      sector,
      color: 'var(--accent)'
    };
  }
  if (kind === 'double') {
    return {
      code: `D${sector}`,
      label: `D${sector}`,
      spoken: `double ${sector}`,
      kind,
      sector,
      color: 'var(--info)'
    };
  }
  if (kind === 'triple') {
    return {
      code: `T${sector}`,
      label: `T${sector}`,
      spoken: `triple ${sector}`,
      kind,
      sector,
      color: 'var(--warning)'
    };
  }
  if (kind === 'bull') {
    return {
      code: 'ANY_BULL',
      label: 'Bulle',
      spoken: 'la bulle',
      kind,
      sector: 25,
      color: 'var(--info)'
    };
  }
  return {
    code: 'DBULL',
    label: 'BULL 50',
    spoken: 'le centre',
    kind: 'bullseye',
    sector: 25,
    color: 'var(--accent)'
  };
}

function randSector() {
  return Math.floor(Math.random() * 20) + 1;
}

function pickTarget(difficulty, excludeCode = null) {
  for (let attempt = 0; attempt < 24; attempt++) {
    let candidate;
    if (difficulty === 'easy') {
      const idx = Math.floor(Math.random() * 21);
      candidate = idx === 20 ? makeTarget('bull', 25) : makeTarget('sector', idx + 1);
    } else if (difficulty === 'hard') {
      const idx = Math.floor(Math.random() * 22);
      candidate = idx >= 20 ? makeTarget('bullseye', 25) : makeTarget('triple', idx + 1);
    } else if (difficulty === 'mixed') {
      const r = Math.random();
      if (r < 0.4) candidate = makeTarget('sector', randSector());
      else if (r < 0.7) candidate = makeTarget('double', randSector());
      else if (r < 0.9) candidate = makeTarget('triple', randSector());
      else if (r < 0.95) candidate = makeTarget('bull', 25);
      else candidate = makeTarget('bullseye', 25);
    } else {
      // 'medium'
      const idx = Math.floor(Math.random() * 22);
      candidate = idx >= 20 ? makeTarget('bull', 25) : makeTarget('double', idx + 1);
    }
    if (candidate.code !== excludeCode) return candidate;
  }
  return makeTarget('sector', 20);
}

function doesHitTarget(dart, target) {
  if (!target || dart.ring === 'miss') return false;
  if (target.kind === 'sector') return dart.sector === target.sector && dart.multiplier >= 1;
  if (target.kind === 'double') return dart.sector === target.sector && dart.multiplier === 2;
  if (target.kind === 'triple') return dart.sector === target.sector && dart.multiplier === 3;
  if (target.kind === 'bull') return dart.sector === 25;
  if (target.kind === 'bullseye') return dart.ring === 'bullseye';
  return false;
}

function getAliveActors(match) {
  return match.actors.filter((a) => !match.modeState.actors[a.id].eliminated);
}

export const sniperMode = {
  id: 'sniper',
  name: 'Le Sniper',
  category: 'custom',
  available: true,
  shortDesc: 'Zones aléatoires à toucher selon ta difficulté.',
  minPlayers: 1,
  maxPlayers: 8,
  supportsTeams: false,
  allowEarlyFinish: true,
  duration: '5–10 min',

  defaultOptions: { ...DEFAULT_OPTIONS },

  optionSchema: [
    {
      key: 'difficulty',
      label: 'Difficulté',
      type: 'segmented',
      choices: [
        { value: 'easy', label: 'Facile' },
        { value: 'medium', label: 'Moyen' },
        { value: 'hard', label: 'Difficile' },
        { value: 'mixed', label: 'Mixte' }
      ],
      help: [
        { value: 'easy', title: 'Facile', text: 'Secteur entier au hasard (1 à 20 ou Bulle).' },
        { value: 'medium', title: 'Moyen', text: 'Doubles (D1 à D20) ou Bulle (25/50).' },
        { value: 'hard', title: 'Difficile', text: 'Triples (T1 à T20) ou centre rouge (50).' },
        { value: 'mixed', title: 'Mixte', text: 'Mélange aléatoire de secteurs, doubles, triples et bulles.' }
      ]
    },
    {
      key: 'format',
      label: 'Format',
      type: 'segmented',
      choices: [
        { value: 'rounds', label: 'Tours' },
        { value: 'survival', label: 'Survie' }
      ],
      help: [
        { value: 'rounds', title: 'Tours', text: 'Un nombre fixe de volées ; le plus grand nombre de cibles touchées gagne.' },
        { value: 'survival', title: 'Survie', text: 'Tu pars avec un capital de vies. Rater tes 3 fléchettes sur une volée retire 1 vie.' }
      ]
    },
    {
      key: 'rounds',
      label: 'Nombre de tours',
      type: 'segmented',
      showIf: (opts) => opts.format === 'rounds',
      choices: [
        { value: 6, label: '6' },
        { value: 8, label: '8' },
        { value: 10, label: '10' },
        { value: 15, label: '15' }
      ]
    },
    {
      key: 'lives',
      label: 'Nombre de vies',
      type: 'segmented',
      showIf: (opts) => opts.format === 'survival',
      choices: [
        { value: 3, label: '3' },
        { value: 5, label: '5' },
        { value: 7, label: '7' }
      ]
    }
  ],

  rules: {
    goal: 'Enchaîner un maximum de contrats aléatoires allumés sur la cible.',
    howTo: [
      'À chaque instant, une zone tirée au sort s’illumine sur la cible (selon la difficulté choisie).',
      'Dès que tu la touches, tu marques 1 point, ton combo grimpe et une nouvelle cible apparaît immédiatement.',
      'En mode Survie, si tes 3 fléchettes ratent le contrat sur la même volée, tu perds 1 vie.'
    ],
    win: 'Le meilleur score à la fin des tours, ou le dernier joueur encore en vie en mode Survie.'
  },

  initState(match) {
    const difficulty = match.options.difficulty || DEFAULT_OPTIONS.difficulty;
    const format = match.options.format || DEFAULT_OPTIONS.format;
    const totalRounds = Number(match.options.rounds) || DEFAULT_OPTIONS.rounds;
    const maxLives = Number(match.options.lives) || DEFAULT_OPTIONS.lives;

    const actors = {};
    for (const actor of match.actors) {
      actors[actor.id] = {
        hits: 0,
        streak: 0,
        bestStreak: 0,
        lives: maxLives,
        eliminated: false,
        eliminationOrder: 0,
        currentTarget: pickTarget(difficulty)
      };
    }

    const playerStats = {};
    for (const pl of match.players) {
      playerStats[pl.id] = {
        hits: 0,
        bestStreak: 0,
        bestTurn: 0
      };
    }

    return {
      difficulty,
      format,
      totalRounds,
      maxLives,
      eliminationCounter: 0,
      actors,
      playerStats
    };
  },

  getOptionsSummary(options) {
    const opts = { ...DEFAULT_OPTIONS, ...(options || {}) };
    const diff = getDifficultyLabel(opts.difficulty);
    if (opts.format === 'survival') return `${diff} · Survie (${opts.lives} vies)`;
    return `${diff} · ${opts.rounds} tours`;
  },

  getSubtitle(match) {
    const ms = match.modeState;
    const diff = getDifficultyLabel(ms.difficulty);
    if (ms.format === 'survival') {
      if (match.actors.length === 1) {
        const aState = ms.actors[match.actors[0].id];
        return `${diff} · ${aState.lives}♥ · Tour ${match.round}`;
      }
      const alive = getAliveActors(match).length;
      return `${diff} · ${alive}/${match.actors.length} en vie`;
    }
    const round = Math.min(match.round || 1, ms.totalRounds);
    return `${diff} · Tour ${round}/${ms.totalRounds}`;
  },

  onDart(match, dart) {
    const ms = match.modeState;
    const actor = getActiveActor(match);
    const player = getActivePlayer(match);
    const aState = ms.actors[actor.id];
    const pStat = ms.playerStats[player.id];

    if (!aState || aState.eliminated) return { pointsAdded: 0, lockTurn: true };

    if (match.turn.darts.length === 1) {
      match.turn.meta = {
        turnHits: 0,
        hitLabels: [],
        lostLife: false,
        eliminated: false,
        survivorName: null
      };
    }
    const meta = match.turn.meta;
    const target = aState.currentTarget;

    if (doesHitTarget(dart, target)) {
      aState.hits += 1;
      aState.streak += 1;
      if (aState.streak > aState.bestStreak) aState.bestStreak = aState.streak;

      pStat.hits += 1;
      if (aState.streak > pStat.bestStreak) pStat.bestStreak = aState.streak;

      meta.turnHits += 1;
      meta.hitLabels.push(target.label);

      // Tire immédiatement la cible suivante
      aState.currentTarget = pickTarget(ms.difficulty, target.code);

      const slotClass = target.kind === 'triple'
        ? 'is-triple'
        : target.kind === 'double'
          ? 'is-double'
          : 'is-bull';

      if (match.turn.darts.length === 3 && meta.turnHits === 3) {
        const combo = aState.streak >= 3 ? ` · 🔥×${aState.streak}` : '';
        return {
          pointsAdded: 1,
          slotClass,
          sound: aState.streak >= 6 ? 'max180' : 'ton',
          fx: { text: `3/3${combo} !`, variant: 'big' }
        };
      }

      if (aState.streak >= 3) {
        return {
          pointsAdded: 1,
          slotClass,
          sound: 'triple',
          fx: { text: `${target.label} · 🔥×${aState.streak}`, variant: 'triple' }
        };
      }

      return {
        pointsAdded: 1,
        slotClass,
        sound: 'double',
        fx: { text: `${target.label} ✓`, variant: target.kind === 'double' ? 'double' : 'bull' }
      };
    }

    // Raté : remet le combo à zéro
    aState.streak = 0;

    // Mode Survie : perte d'une vie à 0/3 sur la volée
    if (ms.format === 'survival' && match.turn.darts.length === 3 && meta.turnHits === 0) {
      aState.lives = Math.max(0, aState.lives - 1);
      meta.lostLife = true;

      if (aState.lives <= 0) {
        aState.eliminated = true;
        ms.eliminationCounter += 1;
        aState.eliminationOrder = ms.eliminationCounter;
        meta.eliminated = true;

        if (match.actors.length > 1) {
          const alive = getAliveActors(match);
          if (alive.length <= 1) {
            meta.survivorName = alive[0]?.name || '';
            return {
              pointsAdded: 0,
              bust: true,
              matchWon: true,
              lockTurn: true,
              slotClass: 'is-bust',
              slotLabel: dart.ring === 'miss' ? 'Miss' : (dart.label || dart.code),
              sound: 'bust',
              fx: { text: 'ÉLIMINÉ !', variant: 'bust' }
            };
          }
        }

        return {
          pointsAdded: 0,
          bust: true,
          slotClass: 'is-bust',
          slotLabel: dart.ring === 'miss' ? 'Miss' : (dart.label || dart.code),
          sound: 'bust',
          fx: { text: 'ÉLIMINÉ !', variant: 'bust' }
        };
      }

      return {
        pointsAdded: 0,
        slotClass: 'is-bust',
        slotLabel: dart.ring === 'miss' ? 'Miss' : (dart.label || dart.code),
        sound: 'bust',
        fx: { text: '-1 ♥', variant: 'bust' }
      };
    }

    return {
      pointsAdded: 0,
      slotClass: 'is-miss',
      slotLabel: dart.ring === 'miss' ? 'Miss' : (dart.label || dart.code),
      fx: { text: dart.ring === 'miss' ? 'Miss' : 'Raté', variant: 'miss' }
    };
  },

  getTurnSummary(match) {
    const ms = match.modeState;
    const actor = getActiveActor(match);
    const aState = ms.actors[actor.id];
    const meta = match.turn.meta || {};
    const hits = Number(meta.turnHits) || 0;
    const hitLabels = meta.hitLabels || [];
    const hitNote = hitLabels.join(', ');

    if (meta.eliminated) {
      const over = Boolean(match.turn.matchWon && meta.survivorName);
      return {
        totalLabel: 'KO',
        resultLabel: `${aState.hits} pts`,
        bannerText: over
          ? `Éliminé · ${meta.survivorName} gagne !`
          : `Éliminé · ${aState.hits} cible${aState.hits > 1 ? 's' : ''}`,
        bannerVariant: 'bust',
        buttonTag: 'KO',
        note: 'KO'
      };
    }

    if (meta.lostLife) {
      return {
        totalLabel: '-1♥',
        resultLabel: `${aState.lives}♥`,
        bannerText: `0/3 · -1 vie (reste ${aState.lives}♥)`,
        bannerVariant: 'bust',
        buttonTag: '-1♥',
        note: `${aState.lives}♥`
      };
    }

    if (hits > 0) {
      const combo = aState.streak >= 2 ? ` · 🔥×${aState.streak}` : '';
      return {
        totalLabel: `+${hits}`,
        resultLabel: `→ ${aState.hits}`,
        bannerText: `${hits}/3${combo}`,
        bannerVariant: hits === 3 || aState.streak >= 3 ? 'big' : '',
        buttonTag: `+${hits}`,
        note: hitNote
      };
    }

    return {
      totalLabel: '0',
      resultLabel: `→ ${aState.hits}`,
      bannerText: `0/3 · toujours ${aState.currentTarget?.label || ''}`,
      bannerVariant: '',
      buttonTag: '0',
      note: ''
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

    if (hits > pStat.bestTurn) pStat.bestTurn = hits;

    if (ms.format === 'rounds') {
      const isLastTurn = match.activeActorIndex === match.actors.length - 1 && match.round >= ms.totalRounds;
      const speech = hits > 0
        ? `${hits} touche${hits > 1 ? 's' : ''}, total ${aState.hits}`
        : `Aucune touche, total ${aState.hits}`;
      return { speech, matchFinished: isLastTurn };
    }

    // Mode Survie
    const alive = getAliveActors(match);
    const isSoloOver = match.actors.length === 1 && alive.length === 0;
    const isMultiOver = match.actors.length > 1 && alive.length <= 1;

    if (isSoloOver) {
      return {
        matchFinished: true,
        speech: `Éliminé, score final ${aState.hits}`
      };
    }

    if (isMultiOver) {
      const winnerName = alive[0]?.name || meta.survivorName || '';
      return {
        matchFinished: true,
        speech: winnerName ? `Éliminé ! Victoire de ${winnerName}` : 'Partie terminée'
      };
    }

    let speech = '';
    if (meta.eliminated) speech = 'Éliminé';
    else if (meta.lostLife) speech = `Moins une vie, il en reste ${aState.lives}`;
    else speech = `${hits} touche${hits > 1 ? 's' : ''}, total ${aState.hits}`;

    const toast = meta.eliminated ? `💀 ${actor.name} est éliminé` : null;

    const n = match.actors.length;
    const prevIdx = match.activeActorIndex;
    let nextIdx = -1;
    for (let offset = 1; offset <= n; offset++) {
      const idx = (prevIdx + offset) % n;
      if (!ms.actors[match.actors[idx].id].eliminated) {
        nextIdx = idx;
        break;
      }
    }

    if (nextIdx === -1) {
      return { matchFinished: true, speech, toast };
    }

    return {
      speech,
      toast,
      nextActorIndex: nextIdx,
      incrementRound: nextIdx <= prevIdx
    };
  },

  getActorDisplay(match, actor) {
    const ms = match.modeState;
    const aState = ms.actors[actor.id];
    const pl = match.players.find((p) => p.id === actor.playerIds[0]);
    const darts = pl?.dartsThrown || 0;

    if (aState.eliminated) {
      return {
        score: 'KO',
        meta: `${aState.hits} touche${aState.hits > 1 ? 's' : ''}`
      };
    }

    const metaParts = [];
    if (ms.format === 'survival') metaParts.push(`${aState.lives}♥`);
    if (aState.streak >= 2) {
      metaParts.push(`🔥 ×${aState.streak}`);
    } else if (darts > 0) {
      metaParts.push(`${Math.round((aState.hits / darts) * 100)}%`);
    } else {
      metaParts.push(`Cible ${aState.currentTarget?.label || ''}`);
    }

    return {
      score: aState.hits,
      meta: metaParts.join(' · ')
    };
  },

  renderExtraHud(match) {
    const ms = match.modeState;
    const actor = getActiveActor(match);
    if (!actor) return '';
    const aState = ms.actors[actor.id];
    const target = aState.currentTarget;
    const safeNow = (Number(match.turn.meta?.turnHits) || 0) > 0;

    let leftHTML = '';
    if (aState.eliminated) {
      leftHTML = `<span class="text-xs fw-bold" style="color:var(--danger);">Éliminé</span>`;
    } else if (target) {
      leftHTML =
        `<span style="display:inline-flex;align-items:center;gap:6px;font-size:0.8rem;">` +
          `<span class="fw-bold text-muted">Cible</span>` +
          `<span class="tabular" style="padding:2px 10px;border-radius:999px;background:${target.color};color:#fff;font-weight:900;font-size:0.82rem;">${target.label}</span>` +
        `</span>`;
    }

    const rightParts = [];
    if (aState.streak >= 2) {
      rightParts.push(`<span class="text-xs fw-bold tabular" style="color:var(--warning);">🔥 ×${aState.streak}</span>`);
    }
    if (ms.format === 'survival' && !aState.eliminated) {
      const hearts = '♥'.repeat(aState.lives) + '♡'.repeat(Math.max(0, ms.maxLives - aState.lives));
      const hColor = aState.lives === 1 ? 'var(--danger)' : 'var(--accent)';
      rightParts.push(`<span class="text-xs fw-bold" style="color:${hColor};letter-spacing:1px;">${hearts}</span>`);
      rightParts.push(
        safeNow
          ? `<span class="text-xs fw-bold" style="color:var(--success);">✓</span>`
          : `<span class="text-xs text-muted">-1 si 0/3</span>`
      );
    } else if (ms.format === 'rounds') {
      const round = Math.min(match.round || 1, ms.totalRounds);
      rightParts.push(`<span class="text-xs text-muted tabular">Tour ${round}/${ms.totalRounds}</span>`);
    }

    const pct = ms.format === 'survival'
      ? Math.min(100, Math.round((aState.lives / ms.maxLives) * 100))
      : Math.min(100, Math.round((Math.min(match.round || 1, ms.totalRounds) / ms.totalRounds) * 100));

    const barColor = ms.format === 'survival'
      ? (aState.lives <= 1 ? 'var(--danger)' : safeNow ? 'var(--success)' : 'var(--accent)')
      : (target?.color || 'var(--accent)');

    return (
      `<div style="display:flex;flex-direction:column;gap:5px;padding:6px 10px;border-radius:var(--radius-md);background:var(--bg-surface);border:1px solid var(--border);">` +
        `<div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;">` +
          leftHTML +
          `<div style="display:flex;align-items:center;gap:8px;">${rightParts.join('')}</div>` +
        `</div>` +
        `<div style="height:4px;border-radius:999px;background:var(--bg-surface-3);overflow:hidden;">` +
          `<div style="height:100%;width:${pct}%;background:${barColor};transition:width 180ms ease;"></div>` +
        `</div>` +
      `</div>`
    );
  },

  getBoardState(match) {
    if (match.turn.locked) return {};
    const actor = getActiveActor(match);
    const aState = actor ? match.modeState.actors[actor.id] : null;
    if (!aState || aState.eliminated || !aState.currentTarget) return {};
    return { suggested: [aState.currentTarget.code] };
  },

  getRankings(match) {
    const ms = match.modeState;
    const isSurvival = ms.format === 'survival';
    const rows = match.actors.map((actor) => {
      const st = ms.actors[actor.id];
      const pl = match.players.find((p) => p.id === actor.playerIds[0]);
      const darts = pl?.dartsThrown || 0;
      const pct = darts > 0 ? Math.round((st.hits / darts) * 100) : 0;
      const detailParts = [`${pct}%`];
      if (st.bestStreak >= 2) detailParts.push(`combo ×${st.bestStreak}`);
      if (isSurvival) detailParts.push(st.eliminated ? 'Éliminé' : `${st.lives}♥`);
      return {
        actorId: actor.id,
        name: actor.name,
        emoji: actor.emoji,
        color: actor.color,
        eliminated: st.eliminated,
        eliminationOrder: st.eliminationOrder,
        lives: st.lives,
        hits: st.hits,
        bestStreak: st.bestStreak,
        score: String(st.hits),
        detail: detailParts.join(' · ')
      };
    });

    rows.sort((a, b) => {
      if (isSurvival) {
        if (a.eliminated !== b.eliminated) return a.eliminated ? 1 : -1;
        if (a.eliminated && b.eliminated && b.eliminationOrder !== a.eliminationOrder) {
          return b.eliminationOrder - a.eliminationOrder;
        }
        if (!a.eliminated && b.lives !== a.lives) return b.lives - a.lives;
      }
      if (b.hits !== a.hits) return b.hits - a.hits;
      return b.bestStreak - a.bestStreak;
    });

    let rank = 1;
    return rows.map((row, i) => {
      if (i > 0) {
        const prev = rows[i - 1];
        const tied = isSurvival
          ? row.eliminated === prev.eliminated &&
            (row.eliminated ? row.eliminationOrder === prev.eliminationOrder : row.lives === prev.lives && row.hits === prev.hits)
          : row.hits === prev.hits;
        if (!tied) rank = i + 1;
      }
      return {
        actorId: row.actorId,
        rank,
        isWinner: rank === 1 && (!isSurvival || !row.eliminated),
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
    const aState = match.modeState.actors[player.id] || {};
    const accuracy = player.dartsThrown > 0 ? Math.round((pStat.hits / player.dartsThrown) * 100) : 0;
    return {
      hits: pStat.hits || 0,
      bestStreak: pStat.bestStreak || 0,
      bestTurn: pStat.bestTurn || 0,
      livesLeft: aState.lives || 0,
      eliminated: Boolean(aState.eliminated),
      accuracy
    };
  },

  getPlayerStatBoxes(pl) {
    const m = pl.modeStats || {};
    return [
      { label: 'Fléchettes', value: String(pl.dartsThrown || 0) },
      { label: 'Cibles', value: `${m.hits || 0} (${m.accuracy || 0}%)` },
      { label: 'Meilleur combo', value: m.bestStreak > 0 ? `×${m.bestStreak}` : '—' },
      { label: 'Meilleur tour', value: `${m.bestTurn || 0}/3` }
    ];
  }
};
