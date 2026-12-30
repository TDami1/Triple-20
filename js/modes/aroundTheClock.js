/* ==========================================================================
   TRIPLE 20 — Mode Tour d'horloge (Around the Clock)
   ========================================================================== */

import { getActiveActor, getActivePlayer } from '../core/state.js';

const DEFAULT_OPTIONS = {
  ringRule: 'any',
  includeBull: false,
  skipBonus: false
};

function buildSequence(options) {
  const seq = [];
  for (let i = 1; i <= 20; i++) seq.push(i);
  if (options?.includeBull) seq.push(25);
  return seq;
}

function getRingLabel(ringRule) {
  if (ringRule === 'double') return 'Doubles';
  if (ringRule === 'triple') return 'Triples';
  return 'Tout le secteur';
}

function formatTarget(target, ringRule, compact = false) {
  if (target === 25) {
    if (ringRule === 'any') return compact ? 'B' : 'Bulle';
    return compact ? '50' : 'BULL 50';
  }
  if (ringRule === 'double') return `D${target}`;
  if (ringRule === 'triple') return `T${target}`;
  return String(target);
}

function doesHitTarget(dart, target, ringRule) {
  if (target === 25) {
    return ringRule === 'any' ? dart.sector === 25 : dart.ring === 'bullseye';
  }
  if (dart.sector !== target) return false;
  if (ringRule === 'double') return dart.multiplier === 2;
  if (ringRule === 'triple') return dart.multiplier === 3;
  return dart.multiplier >= 1;
}

function getSuggestedCodes(target, ringRule) {
  if (target === 25) {
    return [ringRule === 'any' ? 'ANY_BULL' : 'DBULL'];
  }
  if (ringRule === 'double') return [`D${target}`];
  if (ringRule === 'triple') return [`T${target}`];
  return [`SECTOR_${target}`];
}

export const aroundTheClockMode = {
  id: 'aroundTheClock',
  name: 'Tour d’horloge',
  category: 'training',
  available: true,
  shortDesc: 'Touche tous les numéros de 1 à 20 dans l’ordre.',
  minPlayers: 1,
  maxPlayers: 8,
  supportsTeams: false,
  allowEarlyFinish: true,
  duration: '10 min',

  defaultOptions: { ...DEFAULT_OPTIONS },

  optionSchema: [
    {
      key: 'ringRule',
      label: 'Zones acceptées',
      type: 'segmented',
      choices: [
        { value: 'any', label: 'Tout' },
        { value: 'double', label: 'Doubles' },
        { value: 'triple', label: 'Triples' }
      ],
      help: [
        { value: 'any', title: 'Tout', text: 'Simple, double ou triple valide le numéro.' },
        { value: 'double', title: 'Doubles', text: 'Seul l’anneau double (et le centre 50 pour la Bulle) compte.' },
        { value: 'triple', title: 'Triples', text: 'Seul l’anneau triple (et le centre 50 pour la Bulle) compte.' }
      ],
      helpSchema: (val) => (val === 'double' ? 'double_out' : val === 'triple' ? 'master_out' : 'straight_out')
    },
    {
      key: 'includeBull',
      label: 'Terminer par la Bulle',
      type: 'switch',
      help: 'Ajoute la Bulle comme dernière étape après avoir validé le 20.'
    },
    {
      key: 'skipBonus',
      label: 'Bonus de saut (×2 / ×3)',
      type: 'switch',
      showIf: (opts) => opts.ringRule === 'any',
      help: 'Un double te fait avancer de 2 numéros, un triple de 3 numéros.'
    }
  ],

  rules: {
    goal: 'Parcourir la cible du 1 au 20 dans l’ordre (avec la Bulle en option).',
    howTo: [
      'Chaque joueur commence sur le 1. La zone à viser est éclairée sur la cible.',
      'Dès que tu touches la cible demandée, tu passes immédiatement au numéro suivant dans la même volée.',
      'Si le bonus de saut est activé, un double fait avancer de 2 cases et un triple de 3 cases.'
    ],
    win: 'Le premier à valider le 20 (ou la Bulle) remporte la partie.'
  },

  initState(match) {
    const sequence = buildSequence(match.options);
    const actors = {};
    for (const actor of match.actors) {
      actors[actor.id] = {
        index: 0,
        hits: 0,
        dartsToFinish: null,
        finished: false
      };
    }

    const playerStats = {};
    for (const pl of match.players) {
      playerStats[pl.id] = {
        hits: 0,
        stepsGained: 0,
        bestTurnSteps: 0
      };
    }

    return { sequence, actors, playerStats };
  },

  getOptionsSummary(options) {
    const opts = { ...DEFAULT_OPTIONS, ...(options || {}) };
    const parts = [opts.includeBull ? '1 → Bulle' : '1 → 20', getRingLabel(opts.ringRule)];
    if (opts.ringRule === 'any' && opts.skipBonus) parts.push('Saut ×2/×3');
    return parts.join(' · ');
  },

  getSubtitle(match) {
    const opts = match.options;
    const parts = [opts.includeBull ? '1 → Bulle' : '1 → 20'];
    if (opts.ringRule !== 'any') parts.push(getRingLabel(opts.ringRule));
    if (opts.ringRule === 'any' && opts.skipBonus) parts.push('Saut');
    return parts.join(' · ');
  },

  onDart(match, dart) {
    const ms = match.modeState;
    const actor = getActiveActor(match);
    const player = getActivePlayer(match);
    const aState = ms.actors[actor.id];
    const pStat = ms.playerStats[player.id];
    const ringRule = match.options.ringRule;
    const skipBonus = ringRule === 'any' && Boolean(match.options.skipBonus);

    if (match.turn.darts.length === 1) {
      match.turn.meta = { turnHits: 0, turnSteps: 0, lastHit: null };
    }
    const meta = match.turn.meta;

    const target = ms.sequence[aState.index];
    if (target === undefined) return { pointsAdded: 0, lockTurn: true };

    if (!doesHitTarget(dart, target, ringRule)) {
      return {
        pointsAdded: 0,
        slotClass: 'is-miss',
        slotLabel: dart.ring === 'miss' ? 'Miss' : (dart.label || dart.code),
        fx: { text: dart.ring === 'miss' ? 'Miss' : 'Raté', variant: 'miss' }
      };
    }

    const step = skipBonus ? Math.max(1, dart.multiplier) : 1;
    const prevIdx = aState.index;
    aState.index = Math.min(ms.sequence.length, prevIdx + step);
    const gained = aState.index - prevIdx;

    aState.hits += 1;
    pStat.hits += 1;
    pStat.stepsGained += gained;
    meta.turnHits += 1;
    meta.turnSteps += gained;
    meta.lastHit = formatTarget(target, ringRule);

    const slotCls = dart.multiplier === 3 ? 'is-triple' : dart.multiplier === 2 ? 'is-double' : 'is-bull';

    if (aState.index >= ms.sequence.length) {
      aState.finished = true;
      aState.dartsToFinish = player.dartsThrown;
      return {
        pointsAdded: gained,
        slotClass: slotCls,
        matchWon: true,
        lockTurn: true,
        sound: 'win',
        fx: { text: match.actors.length > 1 ? 'VICTOIRE !' : 'TERMINÉ !', variant: 'big' }
      };
    }

    const fxText = gained > 1
      ? `${dart.code} · +${gained}`
      : `${formatTarget(target, ringRule)} ✓`;
    const fxVariant = gained === 3 ? 'triple' : gained === 2 ? 'double' : 'bull';

    return {
      pointsAdded: gained,
      slotClass: slotCls,
      fx: { text: fxText, variant: fxVariant }
    };
  },

  getTurnSummary(match) {
    const ms = match.modeState;
    const actor = getActiveActor(match);
    const aState = ms.actors[actor.id];
    const meta = match.turn.meta || {};
    const steps = Number(meta.turnSteps) || 0;
    const hits = Number(meta.turnHits) || 0;
    const total = ms.sequence.length;
    const nextTarget = ms.sequence[aState.index];

    if (match.turn.matchWon) {
      return {
        totalLabel: `+${steps}`,
        resultLabel: 'Fini',
        bannerText: `Terminé en ${aState.dartsToFinish} fléchettes !`,
        bannerVariant: 'win',
        buttonTag: 'Fini',
        note: `${total}/${total}`
      };
    }

    const nextLabel = nextTarget !== undefined
      ? formatTarget(nextTarget, match.options.ringRule, true)
      : 'Fini';

    return {
      totalLabel: steps > 0 ? `+${steps}` : '0',
      resultLabel: `→ ${nextLabel}`,
      bannerText: steps > 0
        ? `Avancée : +${steps} · cap sur ${formatTarget(nextTarget, match.options.ringRule)}`
        : `Aucune touche · reste sur ${formatTarget(nextTarget, match.options.ringRule)}`,
      bannerVariant: hits === 3 || steps >= 4 ? 'big' : '',
      buttonTag: steps > 0 ? `+${steps}` : '0',
      note: `${aState.index}/${total}`
    };
  },

  onTurnEnd(match) {
    const ms = match.modeState;
    const actor = getActiveActor(match);
    const player = getActivePlayer(match);
    const aState = ms.actors[actor.id];
    const pStat = ms.playerStats[player.id];
    const steps = Number(match.turn.meta?.turnSteps) || 0;

    if (steps > pStat.bestTurnSteps) pStat.bestTurnSteps = steps;

    if (match.turn.matchWon) {
      return {
        matchFinished: true,
        speech: match.actors.length > 1
          ? `Tour terminé en ${aState.dartsToFinish} fléchettes, victoire !`
          : `Tour terminé en ${aState.dartsToFinish} fléchettes !`
      };
    }

    const nextTarget = ms.sequence[aState.index];
    const nextSpoken = nextTarget === 25 ? 'la bulle' : `le ${nextTarget}`;
    const speech = steps > 0
      ? `Plus ${steps}, suivant ${nextSpoken}`
      : `Aucune touche, toujours ${nextSpoken}`;

    return { speech };
  },

  getActorDisplay(match, actor) {
    const ms = match.modeState;
    const aState = ms.actors[actor.id];
    const pl = match.players.find((p) => p.id === actor.playerIds[0]);
    const darts = pl?.dartsThrown || 0;
    const total = ms.sequence.length;

    if (aState.finished) {
      return {
        score: '✓',
        meta: `Terminé · ${aState.dartsToFinish} fl.`
      };
    }

    const target = ms.sequence[aState.index];
    const pct = darts > 0 ? Math.round((aState.hits / darts) * 100) : null;
    const metaParts = [`${aState.index}/${total}`];
    if (pct !== null) metaParts.push(`${pct}%`);

    return {
      score: formatTarget(target, match.options.ringRule),
      meta: metaParts.join(' · ')
    };
  },

  renderExtraHud(match) {
    const ms = match.modeState;
    const actor = getActiveActor(match);
    if (!actor) return '';
    const aState = ms.actors[actor.id];
    const total = ms.sequence.length;
    const pct = Math.min(100, Math.round((aState.index / total) * 100));
    const ringRule = match.options.ringRule;

    const upcoming = ms.sequence.slice(aState.index, aState.index + 6);
    const chips = upcoming.map((t, idx) => {
      const isCur = idx === 0;
      const style = isCur
        ? 'padding:2px 8px;border-radius:999px;background:var(--accent);color:var(--text-on-accent);font-weight:800;font-size:0.74rem;'
        : 'padding:2px 6px;border-radius:999px;background:var(--bg-surface-2);color:var(--text-muted);font-weight:700;font-size:0.72rem;border:1px solid var(--border);';
      return `<span class="tabular" style="${style}">${formatTarget(t, ringRule, true)}</span>`;
    }).join('');

    return (
      `<div style="display:flex;flex-direction:column;gap:5px;padding:6px 10px;border-radius:var(--radius-md);background:var(--bg-surface);border:1px solid var(--border);">` +
        `<div style="display:flex;align-items:center;justify-content:space-between;gap:8px;">` +
          `<div style="display:flex;align-items:center;gap:4px;overflow:hidden;">${chips || '<span class="text-xs fw-bold" style="color:var(--success);">Parcours terminé</span>'}</div>` +
          `<span class="text-xs text-muted fw-bold tabular" style="flex-shrink:0;">${aState.index}/${total}</span>` +
        `</div>` +
        `<div style="height:4px;border-radius:999px;background:var(--bg-surface-3);overflow:hidden;">` +
          `<div style="height:100%;width:${pct}%;background:var(--accent);transition:width 180ms ease;"></div>` +
        `</div>` +
      `</div>`
    );
  },

  getBoardState(match) {
    if (match.turn.locked) return {};
    const ms = match.modeState;
    const actor = getActiveActor(match);
    const aState = ms.actors[actor.id];
    const target = ms.sequence[aState.index];
    if (target === undefined) return {};
    return { suggested: getSuggestedCodes(target, match.options.ringRule) };
  },

  getRankings(match) {
    const ms = match.modeState;
    const total = ms.sequence.length;
    const ringRule = match.options.ringRule;
    const rows = match.actors.map((actor) => {
      const st = ms.actors[actor.id];
      const pl = match.players.find((p) => p.id === actor.playerIds[0]);
      const darts = pl?.dartsThrown || 0;
      const pct = darts > 0 ? Math.round((st.hits / darts) * 100) : 0;
      const next = ms.sequence[st.index];
      return {
        actorId: actor.id,
        name: actor.name,
        emoji: actor.emoji,
        color: actor.color,
        finished: st.finished,
        dartsToFinish: st.dartsToFinish ?? Infinity,
        index: st.index,
        hits: st.hits,
        score: st.finished ? `${st.dartsToFinish} fl.` : `${st.index}/${total}`,
        detail: st.finished
          ? `Terminé · ${pct}%`
          : `Sur ${formatTarget(next, ringRule)} · ${pct}%`
      };
    });

    rows.sort((a, b) => {
      if (a.finished !== b.finished) return a.finished ? -1 : 1;
      if (a.finished && a.dartsToFinish !== b.dartsToFinish) return a.dartsToFinish - b.dartsToFinish;
      if (b.index !== a.index) return b.index - a.index;
      return b.hits - a.hits;
    });

    let rank = 1;
    const someoneFinished = rows.some((r) => r.finished);
    return rows.map((row, i) => {
      if (i > 0) {
        const prev = rows[i - 1];
        const tied = row.finished === prev.finished &&
          row.dartsToFinish === prev.dartsToFinish &&
          row.index === prev.index;
        if (!tied) rank = i + 1;
      }
      return {
        actorId: row.actorId,
        rank,
        isWinner: rank === 1 && (match.actors.length > 1 ? someoneFinished || row.index > 0 : row.finished),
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
    const total = match.modeState.sequence.length;
    const accuracy = player.dartsThrown > 0 ? Math.round((pStat.hits / player.dartsThrown) * 100) : 0;
    return {
      hits: pStat.hits || 0,
      stepsGained: aState.index || 0,
      totalTargets: total,
      bestTurnSteps: pStat.bestTurnSteps || 0,
      finished: Boolean(aState.finished),
      dartsToFinish: aState.dartsToFinish || null,
      accuracy
    };
  },

  getPlayerStatBoxes(pl) {
    const m = pl.modeStats || {};
    return [
      { label: 'Fléchettes', value: String(pl.dartsThrown || 0) },
      { label: 'Touches', value: String(m.hits || 0) },
      { label: 'Précision', value: `${m.accuracy || 0}%` },
      { label: 'Parcours', value: m.finished ? 'Terminé' : `${m.stepsGained || 0}/${m.totalTargets || 20}` }
    ];
  }
};
