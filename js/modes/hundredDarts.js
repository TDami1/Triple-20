/* ==========================================================================
   TRIPLE 20 — Mode 100 fléchettes (Régularité sur une zone unique)
   ========================================================================== */

import { getActiveActor, getActivePlayer } from '../core/state.js';

const DEFAULT_OPTIONS = {
  targetPreset: '20',
  customSector: 17,
  ringRule: 'any',
  bullRule: 'any',
  totalDarts: 100
};

function resolveTarget(options) {
  const opts = { ...DEFAULT_OPTIONS, ...(options || {}) };
  if (opts.targetPreset === '25') {
    const strict = opts.bullRule === 'double';
    return {
      sector: 25,
      isBull: true,
      strict,
      weighted: !strict,
      label: strict ? 'BULL 50' : 'Bulle',
      suggested: strict ? ['DBULL'] : ['ANY_BULL']
    };
  }

  const sector = opts.targetPreset === 'custom'
    ? Math.min(20, Math.max(1, Math.round(Number(opts.customSector) || 17)))
    : Number(opts.targetPreset) || 20;

  if (opts.ringRule === 'double') {
    return { sector, isBull: false, strict: true, weighted: false, ring: 'double', label: `D${sector}`, suggested: [`D${sector}`] };
  }
  if (opts.ringRule === 'triple') {
    return { sector, isBull: false, strict: true, weighted: false, ring: 'triple', label: `T${sector}`, suggested: [`T${sector}`] };
  }
  return { sector, isBull: false, strict: false, weighted: true, ring: 'any', label: String(sector), suggested: [`SECTOR_${sector}`] };
}

function evaluateDart(dart, target) {
  if (target.isBull) {
    if (target.strict) return dart.ring === 'bullseye' ? 1 : 0;
    if (dart.ring === 'bullseye') return 2;
    if (dart.ring === 'bull') return 1;
    return 0;
  }

  if (dart.sector !== target.sector) return 0;
  if (target.ring === 'double') return dart.multiplier === 2 ? 1 : 0;
  if (target.ring === 'triple') return dart.multiplier === 3 ? 1 : 0;
  return dart.multiplier; // 1 simple, 2 double, 3 triple
}

export const hundredDartsMode = {
  id: 'hundredDarts',
  name: '100 fléchettes',
  category: 'training',
  available: true,
  shortDesc: 'Travaille la régularité sur une seule zone choisie.',
  minPlayers: 1,
  maxPlayers: 8,
  supportsTeams: false,
  allowEarlyFinish: true,
  duration: '15 min',

  defaultOptions: { ...DEFAULT_OPTIONS },

  optionSchema: [
    {
      key: 'targetPreset',
      label: 'Zone à travailler',
      type: 'segmented',
      choices: [
        { value: '20', label: '20' },
        { value: '19', label: '19' },
        { value: '18', label: '18' },
        { value: '25', label: 'Bulle' },
        { value: 'custom', label: 'Autre' }
      ],
      help: 'Choisis le secteur sur lequel tu vas lancer toute ta série.'
    },
    {
      key: 'customSector',
      label: 'Numéro du secteur',
      type: 'number',
      min: 1,
      max: 20,
      step: 1,
      showIf: (opts) => opts.targetPreset === 'custom'
    },
    {
      key: 'ringRule',
      label: 'Précision demandée',
      type: 'segmented',
      showIf: (opts) => opts.targetPreset !== '25',
      choices: [
        { value: 'any', label: 'Tout' },
        { value: 'double', label: 'Double' },
        { value: 'triple', label: 'Triple' }
      ],
      help: [
        { value: 'any', title: 'Tout', text: 'Barème classique : simple = 1 pt, double = 2 pts, triple = 3 pts.' },
        { value: 'double', title: 'Double', text: 'Seul l’anneau double compte (+1 par touche).' },
        { value: 'triple', title: 'Triple', text: 'Seul l’anneau triple compte (+1 par touche).' }
      ]
    },
    {
      key: 'bullRule',
      label: 'Zone de la Bulle',
      type: 'segmented',
      showIf: (opts) => opts.targetPreset === '25',
      choices: [
        { value: 'any', label: '25 ou 50' },
        { value: 'double', label: '50 seul' }
      ],
      help: [
        { value: 'any', title: '25 ou 50', text: 'Bulle verte = 1 pt, centre rouge = 2 pts.' },
        { value: 'double', title: '50 seul', text: 'Seul le centre rouge compte (+1 par touche).' }
      ]
    },
    {
      key: 'totalDarts',
      label: 'Nombre de fléchettes',
      type: 'segmented',
      choices: [
        { value: 30, label: '30' },
        { value: 50, label: '50' },
        { value: 100, label: '100' }
      ],
      help: [
        { value: 30, title: '30 fléchettes', text: '10 volées — échauffement rapide.' },
        { value: 50, title: '50 fléchettes', text: '17 volées — format intermédiaire.' },
        { value: 100, title: '100 fléchettes', text: '34 volées — le défi de régularité complet.' }
      ]
    }
  ],

  rules: {
    goal: 'Obtenir le meilleur score et le meilleur pourcentage de réussite sur une seule zone.',
    howTo: [
      'Toutes tes fléchettes visent la même cible (ex. le 20, le T20 ou la Bulle).',
      'En mode « Tout », un simple rapporte 1 pt, un double 2 pts et un triple 3 pts (25 = 1, 50 = 2 pour la Bulle).',
      'En mode Double, Triple ou 50 seul, chaque touche exacte rapporte 1 pt.',
      'La dernière volée s’arrête pile au nombre de fléchettes choisi (tu peux aussi clôturer avant via le drapeau).'
    ],
    win: 'Bats ton record personnel ou réalise le meilleur score du groupe.'
  },

  initState(match) {
    const target = resolveTarget(match.options);
    const totalDarts = Number(match.options.totalDarts) || 100;
    const actors = {};
    for (const actor of match.actors) {
      actors[actor.id] = {
        score: 0,
        hits: 0,
        dartsCount: 0,
        finished: false
      };
    }

    const playerStats = {};
    for (const pl of match.players) {
      playerStats[pl.id] = {
        score: 0,
        hits: 0,
        bestTurn: 0
      };
    }

    return { target, totalDarts, actors, playerStats };
  },

  getOptionsSummary(options) {
    const target = resolveTarget(options);
    const total = Number(options?.totalDarts) || 100;
    return `Cible ${target.label} · ${total} fléchettes`;
  },

  getSubtitle(match) {
    const ms = match.modeState;
    return `Cible ${ms.target.label} · ${ms.totalDarts} fl.`;
  },

  onDart(match, dart) {
    const ms = match.modeState;
    const actor = getActiveActor(match);
    const player = getActivePlayer(match);
    const aState = ms.actors[actor.id];
    const pStat = ms.playerStats[player.id];

    if (match.turn.darts.length === 1) {
      match.turn.meta = { turnPoints: 0, turnHits: 0 };
    }
    const meta = match.turn.meta;

    aState.dartsCount += 1;
    const pts = evaluateDart(dart, ms.target);
    const reachedLimit = aState.dartsCount >= ms.totalDarts;
    if (reachedLimit) aState.finished = true;

    if (pts > 0) {
      aState.score += pts;
      aState.hits += 1;
      pStat.score += pts;
      pStat.hits += 1;
      meta.turnPoints += pts;
      meta.turnHits += 1;

      const slotCls = dart.multiplier === 3 ? 'is-triple' : dart.multiplier === 2 ? 'is-double' : 'is-bull';
      const fxText = ms.target.weighted && pts > 1 ? `+${pts}` : '✓';
      const fxVariant = pts === 3 ? 'triple' : pts === 2 ? 'double' : 'single';

      return {
        pointsAdded: pts,
        slotClass: slotCls,
        lockTurn: reachedLimit,
        fx: { text: fxText, variant: fxVariant }
      };
    }

    return {
      pointsAdded: 0,
      slotClass: 'is-miss',
      slotLabel: dart.ring === 'miss' ? 'Miss' : (dart.label || dart.code),
      lockTurn: reachedLimit,
      fx: { text: dart.ring === 'miss' ? 'Miss' : '0', variant: 'miss' }
    };
  },

  getTurnSummary(match) {
    const ms = match.modeState;
    const actor = getActiveActor(match);
    const aState = ms.actors[actor.id];
    const meta = match.turn.meta || {};
    const pts = Number(meta.turnPoints) || 0;
    const hits = Number(meta.turnHits) || 0;
    const thrown = match.turn.darts.length;
    const unit = ms.target.weighted ? (pts > 1 ? 'pts' : 'pt') : (hits > 1 ? 'touches' : 'touche');
    const totalLabel = pts > 0 ? `+${pts}` : '0';

    const bannerText = aState.finished
      ? `Série terminée · total ${aState.score}`
      : pts > 0
        ? `${hits}/${thrown} · ${totalLabel} ${unit}`
        : `0/${thrown}`;

    return {
      totalLabel,
      resultLabel: `→ ${aState.score}`,
      bannerText,
      bannerVariant: aState.finished ? 'win' : (hits === 3 && (!ms.target.weighted || pts >= 5) ? 'big' : ''),
      buttonTag: totalLabel,
      note: `${aState.dartsCount}/${ms.totalDarts}`
    };
  },

  onTurnEnd(match) {
    const ms = match.modeState;
    const actor = getActiveActor(match);
    const player = getActivePlayer(match);
    const aState = ms.actors[actor.id];
    const pStat = ms.playerStats[player.id];
    const pts = Number(match.turn.meta?.turnPoints) || 0;

    if (pts > pStat.bestTurn) pStat.bestTurn = pts;

    const allDone = match.actors.every((a) => ms.actors[a.id].dartsCount >= ms.totalDarts);
    const speech = pts > 0
      ? `Plus ${pts}, total ${aState.score}`
      : `Zéro, total ${aState.score}`;

    return { speech, matchFinished: allDone };
  },

  getActorDisplay(match, actor) {
    const ms = match.modeState;
    const aState = ms.actors[actor.id];
    const pct = aState.dartsCount > 0 ? Math.round((aState.hits / aState.dartsCount) * 100) : 0;
    const meta = aState.dartsCount > 0
      ? `${aState.hits}/${aState.dartsCount} · ${pct}%`
      : `0/${ms.totalDarts} fl.`;

    return {
      score: aState.score,
      meta
    };
  },

  renderExtraHud(match) {
    const ms = match.modeState;
    const actor = getActiveActor(match);
    if (!actor) return '';
    const aState = ms.actors[actor.id];
    const remaining = Math.max(0, ms.totalDarts - aState.dartsCount);
    const pct = Math.min(100, Math.round((aState.dartsCount / ms.totalDarts) * 100));

    return (
      `<div style="display:flex;flex-direction:column;gap:5px;padding:6px 10px;border-radius:var(--radius-md);background:var(--bg-surface);border:1px solid var(--border);">` +
        `<div style="display:flex;align-items:center;justify-content:space-between;gap:8px;font-size:0.78rem;">` +
          `<span class="fw-bold">Cible <span style="color:var(--success);">${ms.target.label}</span></span>` +
          `<span class="tabular text-muted"><strong style="color:var(--text-primary);">${aState.dartsCount}</strong>/${ms.totalDarts} fl. · reste ${remaining}</span>` +
        `</div>` +
        `<div style="height:4px;border-radius:999px;background:var(--bg-surface-3);overflow:hidden;">` +
          `<div style="height:100%;width:${pct}%;background:var(--success);transition:width 180ms ease;"></div>` +
        `</div>` +
      `</div>`
    );
  },

  getBoardState(match) {
    if (match.turn.locked) return {};
    return { suggested: match.modeState.target.suggested };
  },

  getRankings(match) {
    const ms = match.modeState;
    const rows = match.actors.map((actor) => {
      const st = ms.actors[actor.id];
      const pct = st.dartsCount > 0 ? Math.round((st.hits / st.dartsCount) * 100) : 0;
      return {
        actorId: actor.id,
        name: actor.name,
        emoji: actor.emoji,
        color: actor.color,
        scoreNum: st.score,
        hits: st.hits,
        score: String(st.score),
        detail: `${st.hits}/${st.dartsCount} touches · ${pct}%`
      };
    });

    rows.sort((a, b) => {
      if (b.scoreNum !== a.scoreNum) return b.scoreNum - a.scoreNum;
      return b.hits - a.hits;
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
    const ms = match.modeState;
    const pStat = ms.playerStats[player.id] || {};
    const accuracy = player.dartsThrown > 0 ? Math.round((pStat.hits / player.dartsThrown) * 100) : 0;
    return {
      score: pStat.score || 0,
      hits: pStat.hits || 0,
      bestTurn: pStat.bestTurn || 0,
      weighted: ms.target.weighted,
      targetLabel: ms.target.label,
      accuracy
    };
  },

  getPlayerStatBoxes(pl) {
    const m = pl.modeStats || {};
    return [
      { label: 'Fléchettes', value: String(pl.dartsThrown || 0) },
      { label: m.weighted ? 'Score' : 'Touches', value: String(m.weighted ? (m.score || 0) : (m.hits || 0)) },
      { label: 'Réussite', value: `${m.accuracy || 0}%` },
      { label: 'Meilleure volée', value: String(m.bestTurn || 0) }
    ];
  }
};
