/* ==========================================================================
   TRIPLE 20 — Mode Le Défi (Mini-épreuves express tirées au sort)
   ========================================================================== */

import { BOARD_ORDER, getActiveActor, getActivePlayer, getActorForPlayer } from '../core/state.js';
import { escapeHTML } from '../ui/visuals.js';

const DEFAULT_OPTIONS = {
  rounds: 5,
  difficulty: 'fun'
};

// Secteurs strictement au-dessus et en dessous de l'axe horizontal 11–6
const TOP_SECTORS = [12, 5, 20, 1, 18, 4, 13, 14, 9];
const BOTTOM_SECTORS = [10, 15, 2, 17, 3, 19, 7, 16, 8];
const EVEN_SECTORS = [2, 4, 6, 8, 10, 12, 14, 16, 18, 20];
const ODD_SECTORS = [1, 3, 5, 7, 9, 11, 13, 15, 17, 19];

function sumScore(darts) {
  return darts.reduce((acc, d) => acc + (Number(d.score) || 0), 0);
}

function hasMiss(darts) {
  return darts.some((d) => d.ring === 'miss');
}

function getZoneColor(dart) {
  if (!dart || dart.ring === 'miss') return null;
  if (dart.ring === 'bull') return 'green';
  if (dart.ring === 'bullseye') return 'red';
  const idx = BOARD_ORDER.indexOf(dart.sector);
  if (idx === -1) return null;
  const isEven = idx % 2 === 0;
  if (dart.multiplier === 1) return isEven ? 'dark' : 'light';
  return isEven ? 'red' : 'green';
}

function makeRangeChallenge({ id, tier, title, min, max }) {
  return {
    id,
    tier,
    title,
    desc: `Total compris entre ${min} et ${max} points inclus.`,
    evaluate(darts) {
      const total = sumScore(darts);
      return { passed: total >= min && total <= max, detail: `total ${total}` };
    },
    getProgress(darts) {
      const total = sumScore(darts);
      const left = 3 - darts.length;
      if (total > max) return { status: 'fail', text: `Trop haut (${total})` };
      if (total + left * 60 < min) return { status: 'fail', text: `Trop bas (${total})` };
      if (darts.length === 3) return { status: 'ok', text: `total ${total}` };
      return { status: 'pending', text: `${total} / ${min}–${max}` };
    }
  };
}

function makeMinChallenge({ id, tier, title, min }) {
  return {
    id,
    tier,
    title,
    desc: `Marque au moins ${min} points sur la volée.`,
    evaluate(darts) {
      const total = sumScore(darts);
      return { passed: total >= min, detail: `total ${total}` };
    },
    getProgress(darts) {
      const total = sumScore(darts);
      const left = 3 - darts.length;
      if (total >= min) return { status: 'ok', text: `${total}/${min}` };
      if (total + left * 60 < min) return { status: 'fail', text: `${total}/${min}` };
      return { status: 'pending', text: `${total}/${min}` };
    }
  };
}

function makeSectorSetChallenge({ id, tier, title, desc, sectors, unit = 'ok' }) {
  const set = new Set(sectors);
  const suggested = sectors.map((s) => `SECTOR_${s}`);
  return {
    id,
    tier,
    title,
    desc,
    suggested,
    evaluate(darts) {
      const ok = darts.filter((d) => set.has(d.sector)).length;
      return { passed: ok === 3, detail: `${ok}/3 ${unit}` };
    },
    getProgress(darts) {
      const ok = darts.filter((d) => set.has(d.sector)).length;
      if (ok < darts.length) return { status: 'fail', text: `${ok}/${darts.length}` };
      if (darts.length === 3) return { status: 'ok', text: `3/3` };
      return { status: 'pending', text: `${ok}/3` };
    }
  };
}

function makeAtLeastOneChallenge({ id, tier, title, desc, suggested, check }) {
  return {
    id,
    tier,
    title,
    desc,
    suggested,
    evaluate(darts) {
      const hit = darts.find(check);
      return { passed: Boolean(hit), detail: hit ? (hit.label || hit.code) : 'aucun' };
    },
    getProgress(darts) {
      const hit = darts.find(check);
      if (hit) return { status: 'ok', text: hit.label || hit.code };
      if (darts.length === 3) return { status: 'fail', text: '0/3' };
      return { status: 'pending', text: `0/${darts.length}` };
    }
  };
}

/* ---------- Catalogue des 20 mini-défis (10 accessibles + 10 corsés) ---------- */
const CHALLENGES = [
  // Accessibles (10)
  {
    id: 'noMiss',
    tier: 'easy',
    title: 'Zéro déchet',
    desc: 'Plante les 3 fléchettes dans la cible (aucun Miss).',
    evaluate(darts) {
      const ok = !hasMiss(darts);
      const hits = darts.filter((d) => d.ring !== 'miss').length;
      return { passed: ok, detail: `${hits}/3 dans la cible` };
    },
    getProgress(darts) {
      if (hasMiss(darts)) return { status: 'fail', text: 'Miss' };
      if (darts.length === 3) return { status: 'ok', text: '3/3' };
      return { status: 'pending', text: `${darts.length}/3` };
    }
  },
  {
    id: 'scoreEven',
    tier: 'easy',
    title: 'Total pair',
    desc: 'Score total pair et supérieur à 0.',
    evaluate(darts) {
      const total = sumScore(darts);
      return { passed: total > 0 && total % 2 === 0, detail: `total ${total}` };
    },
    getProgress(darts) {
      const total = sumScore(darts);
      if (darts.length === 3) {
        return { status: total > 0 && total % 2 === 0 ? 'ok' : 'fail', text: `total ${total}` };
      }
      if (darts.length === 0) return { status: 'pending', text: 'pair > 0' };
      return { status: 'pending', text: `${total} (${total % 2 === 0 ? 'pair' : 'impair'})` };
    }
  },
  {
    id: 'scoreOdd',
    tier: 'easy',
    title: 'Total impair',
    desc: 'Obtiens un score total impair sur la volée.',
    evaluate(darts) {
      const total = sumScore(darts);
      return { passed: total % 2 === 1, detail: `total ${total}` };
    },
    getProgress(darts) {
      const total = sumScore(darts);
      if (darts.length === 3) {
        return { status: total % 2 === 1 ? 'ok' : 'fail', text: `total ${total}` };
      }
      if (darts.length === 0) return { status: 'pending', text: 'impair' };
      return { status: 'pending', text: `${total} (${total % 2 === 0 ? 'pair' : 'impair'})` };
    }
  },
  {
    id: 'allSmall',
    tier: 'easy',
    title: 'Tout petit',
    desc: '3 touches (sans Miss) pour un total de 20 points ou moins.',
    evaluate(darts) {
      const total = sumScore(darts);
      const ok = !hasMiss(darts) && total <= 20;
      return { passed: ok, detail: hasMiss(darts) ? 'Miss' : `total ${total}` };
    },
    getProgress(darts) {
      const total = sumScore(darts);
      const left = 3 - darts.length;
      if (hasMiss(darts)) return { status: 'fail', text: 'Miss' };
      if (total + left > 20) return { status: 'fail', text: `Trop haut (${total})` };
      if (darts.length === 3) return { status: 'ok', text: `total ${total}` };
      return { status: 'pending', text: `${total} / 20 max` };
    }
  },
  makeMinChallenge({ id: 'atLeast40', tier: 'easy', title: 'Cap des 40', min: 40 }),
  makeRangeChallenge({ id: 'between30And50', tier: 'easy', title: 'Dans la zone', min: 30, max: 50 }),
  {
    id: 'threeColors',
    tier: 'easy',
    title: 'Arc-en-ciel',
    desc: 'Touche 3 couleurs différentes (sans Miss).',
    evaluate(darts) {
      if (hasMiss(darts)) return { passed: false, detail: 'Miss' };
      const count = new Set(darts.map(getZoneColor).filter(Boolean)).size;
      return { passed: count === 3, detail: `${count}/3 couleurs` };
    },
    getProgress(darts) {
      if (hasMiss(darts)) return { status: 'fail', text: 'Miss' };
      const count = new Set(darts.map(getZoneColor).filter(Boolean)).size;
      if (count < darts.length) return { status: 'fail', text: `${count} couleur${count > 1 ? 's' : ''}` };
      if (darts.length === 3) return { status: 'ok', text: '3/3' };
      return { status: 'pending', text: `${count}/3` };
    }
  },
  {
    id: 'threeDiffSectors',
    tier: 'easy',
    title: '3 zones différentes',
    desc: 'Touche 3 numéros différents (sans Miss).',
    evaluate(darts) {
      if (hasMiss(darts)) return { passed: false, detail: 'Miss' };
      const count = new Set(darts.map((d) => d.sector)).size;
      return { passed: count === 3, detail: `${count}/3 zones` };
    },
    getProgress(darts) {
      if (hasMiss(darts)) return { status: 'fail', text: 'Miss' };
      const count = new Set(darts.map((d) => d.sector)).size;
      if (count < darts.length) return { status: 'fail', text: 'Doublon' };
      if (darts.length === 3) return { status: 'ok', text: '3/3' };
      return { status: 'pending', text: `${count}/3` };
    }
  },
  makeSectorSetChallenge({
    id: 'topHalf',
    tier: 'easy',
    title: 'En haut',
    desc: 'Les 3 fléchettes dans la moitié haute (au-dessus du 11–6).',
    sectors: TOP_SECTORS
  }),
  makeSectorSetChallenge({
    id: 'bottomHalf',
    tier: 'easy',
    title: 'En bas',
    desc: 'Les 3 fléchettes dans la moitié basse (sous le 11–6).',
    sectors: BOTTOM_SECTORS
  }),

  // Corsés (10)
  makeAtLeastOneChallenge({
    id: 'hitDouble',
    tier: 'hard',
    title: 'Un Double',
    desc: 'Touche au moins un anneau double (ou le centre 50).',
    suggested: ['ALL_DOUBLE'],
    check: (d) => d.multiplier === 2
  }),
  makeAtLeastOneChallenge({
    id: 'hitTriple',
    tier: 'hard',
    title: 'Un Triple',
    desc: 'Touche au moins un anneau triple.',
    suggested: ['ALL_TRIPLE'],
    check: (d) => d.multiplier === 3
  }),
  makeAtLeastOneChallenge({
    id: 'hitBull',
    tier: 'hard',
    title: 'Dans le mille',
    desc: 'Touche la Bulle (25 ou 50) au moins une fois.',
    suggested: ['ANY_BULL'],
    check: (d) => d.sector === 25
  }),
  makeSectorSetChallenge({
    id: 'allEvenSectors',
    tier: 'hard',
    title: '100 % pair',
    desc: 'Les 3 fléchettes sur des numéros pairs (2 à 20).',
    sectors: EVEN_SECTORS,
    unit: 'pairs'
  }),
  makeSectorSetChallenge({
    id: 'allOddSectors',
    tier: 'hard',
    title: '100 % impair',
    desc: 'Les 3 fléchettes sur des numéros impairs (1 à 19).',
    sectors: ODD_SECTORS,
    unit: 'impairs'
  }),
  makeMinChallenge({ id: 'atLeast70', tier: 'hard', title: 'Gros bras', min: 70 }),
  makeRangeChallenge({ id: 'between50And60', tier: 'hard', title: 'Chirurgical', min: 50, max: 60 }),
  {
    id: 'ascending',
    tier: 'hard',
    title: 'L’escalier',
    desc: '3 touches en ordre strictement croissant (sans Miss, ex. 5 → 12 → 20).',
    evaluate(darts) {
      if (hasMiss(darts)) return { passed: false, detail: 'Miss' };
      const ok = darts[0].score < darts[1].score && darts[1].score < darts[2].score;
      return { passed: ok, detail: darts.map((d) => d.score).join(' · ') };
    },
    getProgress(darts) {
      if (hasMiss(darts)) return { status: 'fail', text: 'Miss' };
      if (darts.length === 0) return { status: 'pending', text: 'a < b < c' };
      if (darts.length === 1) {
        if (darts[0].score >= 59) return { status: 'fail', text: 'Trop haut' };
        return { status: 'pending', text: `> ${darts[0].score}` };
      }
      if (darts.length === 2) {
        if (darts[1].score <= darts[0].score || darts[1].score >= 60) {
          return { status: 'fail', text: 'Ordre cassé' };
        }
        return { status: 'pending', text: `> ${darts[1].score}` };
      }
      const ok = darts[0].score < darts[1].score && darts[1].score < darts[2].score;
      return { status: ok ? 'ok' : 'fail', text: darts.map((d) => d.score).join(' < ') };
    }
  },
  {
    id: 'sameSector',
    tier: 'hard',
    title: 'Dans le même',
    desc: 'Les 3 fléchettes dans le même numéro (sans Miss).',
    getSuggested(darts) {
      if (!darts || darts.length === 0 || hasMiss(darts)) return [];
      const first = darts[0].sector;
      if (darts.some((d) => d.sector !== first)) return [];
      return [first === 25 ? 'ANY_BULL' : `SECTOR_${first}`];
    },
    evaluate(darts) {
      if (hasMiss(darts)) return { passed: false, detail: 'Miss' };
      const first = darts[0].sector;
      const ok = darts.every((d) => d.sector === first);
      const lbl = first === 25 ? 'Bulle' : String(first);
      return { passed: ok, detail: ok ? `3× sur ${lbl}` : 'Raté' };
    },
    getProgress(darts) {
      if (hasMiss(darts)) return { status: 'fail', text: 'Miss' };
      if (darts.length === 0) return { status: 'pending', text: 'Choisis un n°' };
      const first = darts[0].sector;
      if (darts.some((d) => d.sector !== first)) return { status: 'fail', text: 'Différent' };
      const lbl = first === 25 ? 'Bulle' : String(first);
      if (darts.length === 3) return { status: 'ok', text: `3× ${lbl}` };
      return { status: 'pending', text: `${darts.length}/3 (${lbl})` };
    }
  },
  {
    id: 'allColorRings',
    tier: 'hard',
    title: 'Sur les anneaux',
    desc: 'Les 3 fléchettes sur un double, un triple ou la Bulle.',
    suggested: ['ALL_DOUBLE', 'ALL_TRIPLE', 'ANY_BULL'],
    evaluate(darts) {
      const ok = darts.filter((d) => d.multiplier >= 2 || d.sector === 25).length;
      return { passed: ok === 3, detail: `${ok}/3` };
    },
    getProgress(darts) {
      const ok = darts.filter((d) => d.multiplier >= 2 || d.sector === 25).length;
      if (ok < darts.length) return { status: 'fail', text: `${ok}/${darts.length}` };
      if (darts.length === 3) return { status: 'ok', text: '3/3' };
      return { status: 'pending', text: `${ok}/3` };
    }
  }
];

const CHALLENGE_MAP = new Map(CHALLENGES.map((c) => [c.id, c]));

function getDifficultyLabel(diff) {
  if (diff === 'spicy') return 'Corsé';
  if (diff === 'mixed') return 'Mixte';
  return 'Accessible';
}

function drawChallengeIds(count, difficulty) {
  const n = Math.max(1, Number(count) || DEFAULT_OPTIONS.rounds);
  let pool = CHALLENGES;
  if (difficulty === 'fun') pool = CHALLENGES.filter((c) => c.tier === 'easy');
  else if (difficulty === 'spicy') pool = CHALLENGES.filter((c) => c.tier === 'hard');

  const shuffled = pool.map((c) => c.id);
  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
  }
  return shuffled.slice(0, Math.min(n, shuffled.length));
}

function getCurrentChallenge(match) {
  const ids = match.modeState.challengeIds || [];
  const idx = Math.min(Math.max(0, (match.round || 1) - 1), Math.max(0, ids.length - 1));
  return CHALLENGE_MAP.get(ids[idx]) || CHALLENGES[0];
}

export const challengeMode = {
  id: 'challenge',
  name: 'Le Défi',
  category: 'custom',
  available: true,
  shortDesc: '5 mini-épreuves express tirées au sort.',
  minPlayers: 1,
  maxPlayers: 8,
  supportsTeams: true,
  allowEarlyFinish: false,
  duration: '5–10 min',

  defaultOptions: { ...DEFAULT_OPTIONS },

  optionSchema: [
    {
      key: 'rounds',
      label: 'Nombre de défis',
      type: 'segmented',
      choices: [
        { value: 5, label: '5' },
        { value: 7, label: '7' },
        { value: 10, label: '10' }
      ],
      help: 'Tous les joueurs relèvent le même défi à chaque tour, sans répétition.'
    },
    {
      key: 'difficulty',
      label: 'Niveau',
      type: 'segmented',
      choices: [
        { value: 'fun', label: 'Accessible' },
        { value: 'mixed', label: 'Mixte' },
        { value: 'spicy', label: 'Corsé' }
      ],
      help: [
        { value: 'fun', title: 'Accessible', text: 'Idéal entre amis : zéro Miss, total pair/impair, 3 couleurs, moitié haute/basse…' },
        { value: 'mixed', title: 'Mixte', text: 'Un mélange aléatoire des 20 défis accessibles et corsés.' },
        { value: 'spicy', title: 'Corsé', text: 'Pour joueurs précis : double, triple, bulle, escalier, 100 % pair, même numéro…' }
      ]
    }
  ],

  rules: {
    goal: 'Remporter un maximum des mini-défis tirés au sort.',
    howTo: [
      'À chaque tour, un même défi est proposé à tous les joueurs (ou équipes).',
      'La barre sous ton score suit ta progression en direct au fil de tes 3 fléchettes.',
      'Réussir le défi rapporte 1 point. Le total de points bruts marqués sert uniquement à départager les égalités.'
    ],
    win: 'Le joueur ou l’équipe qui valide le plus de défis remporte la partie.'
  },

  initState(match) {
    const difficulty = match.options.difficulty || DEFAULT_OPTIONS.difficulty;
    const challengeIds = drawChallengeIds(match.options.rounds, difficulty);

    const actors = {};
    for (const actor of match.actors) {
      actors[actor.id] = {
        score: 0,
        rawPoints: 0,
        streak: 0,
        bestStreak: 0
      };
    }

    const playerStats = {};
    for (const pl of match.players) {
      playerStats[pl.id] = {
        cleared: 0,
        rawPoints: 0,
        turns: 0
      };
    }

    return {
      difficulty,
      challengeIds,
      actors,
      playerStats
    };
  },

  getOptionsSummary(options) {
    const opts = { ...DEFAULT_OPTIONS, ...(options || {}) };
    return `${opts.rounds} défis · ${getDifficultyLabel(opts.difficulty)}`;
  },

  getSubtitle(match) {
    const total = match.modeState.challengeIds.length;
    const round = Math.min(match.round || 1, total);
    return `Défi ${round}/${total} · ${getDifficultyLabel(match.modeState.difficulty)}`;
  },

  onDart(match, dart) {
    const ms = match.modeState;
    const actor = getActiveActor(match);
    const player = getActivePlayer(match);
    const aState = ms.actors[actor.id];
    const pStat = ms.playerStats[player.id];
    const ch = getCurrentChallenge(match);

    if (match.turn.darts.length === 1) {
      match.turn.meta = {
        challengeTitle: ch.title,
        turnScore: 0,
        passed: false,
        detail: ''
      };
    }
    const meta = match.turn.meta;

    aState.rawPoints += dart.score;
    pStat.rawPoints += dart.score;
    meta.turnScore += dart.score;

    // Évaluation finale sur la 3ᵉ flèche
    if (match.turn.darts.length === 3) {
      const res = ch.evaluate(match.turn.darts);
      meta.passed = Boolean(res.passed);
      meta.detail = res.detail || '';

      if (meta.passed) {
        aState.score += 1;
        aState.streak += 1;
        if (aState.streak > aState.bestStreak) aState.bestStreak = aState.streak;
        pStat.cleared += 1;

        return {
          pointsAdded: dart.score,
          sound: aState.streak >= 3 ? 'max180' : 'ton',
          fx: { text: 'DÉFI RÉUSSI !', variant: 'big' }
        };
      }

      aState.streak = 0;
      return {
        pointsAdded: 0,
        bust: true,
        sound: 'bust',
        fx: { text: 'RATÉ !', variant: 'bust' }
      };
    }

    return { pointsAdded: dart.score };
  },

  getTurnSummary(match) {
    const actor = getActiveActor(match);
    const aState = match.modeState.actors[actor.id];
    const meta = match.turn.meta || {};
    const passed = Boolean(meta.passed);
    const detail = meta.detail ? ` · ${meta.detail}` : '';

    return {
      totalLabel: passed ? '+1' : '0',
      resultLabel: `→ ${aState.score}`,
      bannerText: passed ? `Défi réussi ! (+1)${detail}` : `Défi manqué${detail}`,
      bannerVariant: passed ? 'win' : 'bust',
      buttonTag: passed ? '✓ +1' : 'Raté',
      note: meta.challengeTitle || ''
    };
  },

  onTurnEnd(match) {
    const ms = match.modeState;
    const actor = getActiveActor(match);
    const player = getActivePlayer(match);
    const aState = ms.actors[actor.id];
    const pStat = ms.playerStats[player.id];
    const passed = Boolean(match.turn.meta?.passed);

    pStat.turns += 1;

    const total = ms.challengeIds.length;
    const isLastActor = match.activeActorIndex === match.actors.length - 1;
    const isLastTurn = isLastActor && match.round >= total;

    let toast = null;
    if (!isLastTurn && isLastActor) {
      const nextCh = CHALLENGE_MAP.get(ms.challengeIds[match.round]);
      if (nextCh) {
        toast = `🎲 Défi ${match.round + 1} : ${nextCh.title}`;
      }
    }

    const speech = passed
      ? `Défi réussi ! Total ${aState.score}`
      : `Défi manqué, total ${aState.score}`;

    return { speech, toast, matchFinished: isLastTurn };
  },

  getActorDisplay(match, actor) {
    const aState = match.modeState.actors[actor.id];
    const metaParts = [`${aState.rawPoints} pts`];
    if (aState.streak >= 2) metaParts.push(`🔥 ×${aState.streak}`);
    return {
      score: aState.score,
      meta: metaParts.join(' · ')
    };
  },

  renderExtraHud(match) {
    const ms = match.modeState;
    const total = ms.challengeIds.length;
    const round = Math.min(match.round || 1, total);
    const pct = Math.min(100, Math.round((round / total) * 100));
    const ch = getCurrentChallenge(match);
    const progress = ch.getProgress(match.turn.darts || []);

    let pillBg = 'var(--bg-surface-2)';
    let pillBorder = 'var(--border)';
    let pillColor = 'var(--text-secondary)';
    let barColor = 'var(--accent)';
    let prefix = '';

    if (progress.status === 'ok') {
      pillBg = 'var(--success-soft)';
      pillBorder = 'color-mix(in srgb, var(--success) 50%, transparent)';
      pillColor = 'var(--success)';
      barColor = 'var(--success)';
      prefix = '✓ ';
    } else if (progress.status === 'fail') {
      pillBg = 'var(--danger-soft)';
      pillBorder = 'color-mix(in srgb, var(--danger) 50%, transparent)';
      pillColor = 'var(--danger)';
      barColor = 'var(--danger)';
      prefix = '✗ ';
    }

    return (
      `<div style="display:flex;flex-direction:column;gap:5px;padding:7px 10px;border-radius:var(--radius-md);background:var(--bg-surface);border:1px solid var(--border);">` +
        `<div style="display:flex;align-items:center;justify-content:space-between;gap:8px;">` +
          `<span class="text-xs fw-bold" style="font-size:0.82rem;">🎲 ${escapeHTML(ch.title)}</span>` +
          `<span class="tabular" style="padding:2px 8px;border-radius:999px;background:${pillBg};border:1px solid ${pillBorder};color:${pillColor};font-size:0.7rem;font-weight:800;white-space:nowrap;">${prefix}${escapeHTML(progress.text)}</span>` +
        `</div>` +
        `<div class="text-xs text-muted" style="line-height:1.3;">${escapeHTML(ch.desc)}</div>` +
        `<div style="height:4px;border-radius:999px;background:var(--bg-surface-3);overflow:hidden;">` +
          `<div style="height:100%;width:${pct}%;background:${barColor};transition:width 180ms ease;"></div>` +
        `</div>` +
      `</div>`
    );
  },

  getBoardState(match) {
    if (match.turn.locked) return {};
    const ch = getCurrentChallenge(match);
    if (typeof ch.getSuggested === 'function') {
      return { suggested: ch.getSuggested(match.turn.darts || []) };
    }
    if (Array.isArray(ch.suggested)) {
      return { suggested: ch.suggested };
    }
    return {};
  },

  getRankings(match) {
    const ms = match.modeState;
    const total = ms.challengeIds.length;
    const rows = match.actors.map((actor) => {
      const st = ms.actors[actor.id];
      return {
        actorId: actor.id,
        name: actor.name,
        emoji: actor.emoji,
        color: actor.color,
        scoreNum: st.score,
        rawPoints: st.rawPoints,
        score: `${st.score}/${total}`,
        detail: `${st.rawPoints} pts${st.bestStreak >= 2 ? ` · série ×${st.bestStreak}` : ''}`
      };
    });

    rows.sort((a, b) => {
      if (b.scoreNum !== a.scoreNum) return b.scoreNum - a.scoreNum;
      return b.rawPoints - a.rawPoints;
    });

    let rank = 1;
    return rows.map((row, i) => {
      if (i > 0) {
        const prev = rows[i - 1];
        if (row.scoreNum !== prev.scoreNum || row.rawPoints !== prev.rawPoints) {
          rank = i + 1;
        }
      }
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
    const actor = getActorForPlayer(player.id, match);
    const turns = Number(pStat.turns) || 0;
    const cleared = Number(pStat.cleared) || 0;
    return {
      score: actor ? ms.actors[actor.id].score : cleared,
      totalChallenges: ms.challengeIds.length,
      cleared,
      turns,
      rawPoints: pStat.rawPoints || 0,
      bestStreak: actor ? ms.actors[actor.id].bestStreak : 0
    };
  },

  getPlayerStatBoxes(pl) {
    const m = pl.modeStats || {};
    const rate = m.turns > 0 ? Math.round((m.cleared / m.turns) * 100) : 0;
    return [
      { label: 'Fléchettes', value: String(pl.dartsThrown || 0) },
      { label: 'Défis réussis', value: `${m.cleared || 0}/${m.turns || 0}` },
      { label: 'Réussite', value: `${rate}%` },
      { label: 'Points bruts', value: String(m.rawPoints || 0) }
    ];
  }
};
