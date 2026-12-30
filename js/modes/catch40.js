/* ==========================================================================
   TRIPLE 20 — Mode Catch 40 (Checkouts 61 à 100 en 6 fléchettes max)
   ========================================================================== */

import { getCheckout, formatCheckoutCode } from '../core/checkout.js';
import { getActivePlayer } from '../core/state.js';

const DEFAULT_OPTIONS = {
  format: 'full'
};

function formatCheckoutChip(code) {
  const lbl = formatCheckoutCode(code);
  return /^S\d+$/.test(lbl) ? lbl.slice(1) : lbl;
}

function buildTargets(format) {
  if (format === 'low') {
    return Array.from({ length: 20 }, (_, i) => 61 + i);
  }
  if (format === 'high') {
    return Array.from({ length: 20 }, (_, i) => 81 + i);
  }
  if (format === 'random20') {
    const pool = Array.from({ length: 40 }, (_, i) => 61 + i);
    for (let i = pool.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [pool[i], pool[j]] = [pool[j], pool[i]];
    }
    return pool.slice(0, 20);
  }
  return Array.from({ length: 40 }, (_, i) => 61 + i);
}

function getFormatLabel(format) {
  if (format === 'low') return '61 → 80 (20)';
  if (format === 'high') return '81 → 100 (20)';
  if (format === 'random20') return 'Aléatoire (20)';
  return '61 → 100 (40)';
}

function pointsForDarts(dartsUsed) {
  if (dartsUsed <= 2) return 3;
  if (dartsUsed === 3) return 2;
  if (dartsUsed <= 6) return 1;
  return 0;
}

export const catch40Mode = {
  id: 'catch40',
  name: 'Catch 40',
  category: 'training',
  available: true,
  shortDesc: 'Les 40 checkouts clés (61 à 100) en 6 fléchettes max.',
  minPlayers: 1,
  maxPlayers: 1,
  supportsTeams: false,
  allowEarlyFinish: true,
  duration: '10–20 min',

  defaultOptions: { ...DEFAULT_OPTIONS },

  optionSchema: [
    {
      key: 'format',
      label: 'Série de cibles',
      type: 'segmented',
      choices: [
        { value: 'full', label: '61→100 (40)' },
        { value: 'low', label: '61→80 (20)' },
        { value: 'high', label: '81→100 (20)' },
        { value: 'random20', label: 'Aléa. (20)' }
      ],
      help: [
        { value: 'full', title: '61 → 100 (officiel)', text: 'Les 40 checkouts complets dans l’ordre croissant.' },
        { value: 'low', title: '61 → 80 (20 cibles)', text: 'La première moitié, plus accessible.' },
        { value: 'high', title: '81 → 100 (20 cibles)', text: 'La seconde moitié, plus exigeante.' },
        { value: 'random20', title: 'Aléatoire (20 cibles)', text: '20 cibles tirées au sort entre 61 et 100.' }
      ]
    }
  ],

  rules: {
    goal: 'Marquer un maximum de points en sortant les cibles comprises entre 61 et 100.',
    howTo: [
      'Pour chaque cible, tu disposes de 6 fléchettes (2 volées) pour finir à 0 pile en Double-Out.',
      'Barème officiel par cible : 3 pts en 2 fléchettes, 2 pts en 3 fléchettes, 1 pt en 4 à 6 fléchettes, 0 pt si raté.',
      'En cas de Bust, la volée en cours est annulée et ton score revient à celui du début de la volée.'
    ],
    win: 'Ton grade final (Débutant → Pro) est calculé sur ton total de points (ramené à 40 cibles pour les séries courtes).',
    schema: 'double_out'
  },

  initState(match) {
    const format = match.options.format || DEFAULT_OPTIONS.format;
    const targets = buildTargets(format);

    return {
      format,
      targets,
      totalTargets: targets.length,
      index: 0,
      visitInTarget: 1, // 1 | 2
      remaining: targets[0],
      score: 0,
      cleared: 0,
      failed: 0,
      twoDartOuts: 0,
      threeDartOuts: 0,
      lateOuts: 0
    };
  },

  getOptionsSummary(options) {
    return `${getFormatLabel(options?.format)} · 6 fl./cible`;
  },

  getSubtitle(match) {
    const ms = match.modeState;
    const pos = Math.min(ms.index + 1, ms.totalTargets);
    const target = ms.targets[ms.index] ?? ms.targets[ms.totalTargets - 1];
    return `Cible ${target} · ${pos}/${ms.totalTargets}`;
  },

  onDart(match, dart) {
    const ms = match.modeState;
    const target = ms.targets[ms.index];
    if (target === undefined) return { pointsAdded: 0, lockTurn: true };

    if (match.turn.darts.length === 1) {
      match.turn.meta = {
        target,
        index: ms.index,
        visitInTarget: ms.visitInTarget,
        startRemaining: ms.remaining,
        turnPoints: 0,
        outcome: 'ongoing', // 'ongoing' | 'cleared' | 'failed'
        awarded: 0,
        dartsUsed: 0
      };
    }
    const meta = match.turn.meta;
    const nextRem = ms.remaining - dart.score;
    const isBust = nextRem < 0 || nextRem === 1 || (nextRem === 0 && dart.multiplier !== 2);
    const isLastVisit = ms.visitInTarget >= 2;
    const isLastTarget = ms.index >= ms.totalTargets - 1;

    if (isBust) {
      ms.remaining = meta.startRemaining;
      meta.turnPoints = 0;

      if (isLastVisit) {
        meta.outcome = 'failed';
        return {
          bust: true,
          lockTurn: true,
          matchWon: isLastTarget,
          slotClass: 'is-bust',
          slotLabel: 'BUST',
          sound: 'bust',
          fx: { text: '0 PT', variant: 'bust' }
        };
      }

      return {
        bust: true,
        lockTurn: true,
        slotClass: 'is-bust',
        slotLabel: 'BUST',
        sound: 'bust',
        fx: { text: 'BUST !', variant: 'bust' }
      };
    }

    ms.remaining = nextRem;
    meta.turnPoints += dart.score;

    if (nextRem === 0) {
      const dartsUsed = (ms.visitInTarget - 1) * 3 + match.turn.darts.length;
      const awarded = pointsForDarts(dartsUsed);
      meta.outcome = 'cleared';
      meta.dartsUsed = dartsUsed;
      meta.awarded = awarded;

      return {
        pointsAdded: dart.score,
        lockTurn: true,
        matchWon: isLastTarget,
        sound: isLastTarget ? 'win' : awarded === 3 ? 'max180' : 'ton',
        fx: { text: `+${awarded} PT${awarded > 1 ? 'S' : ''} !`, variant: awarded >= 2 ? 'big' : 'triple' }
      };
    }

    if (match.turn.darts.length === 3 && isLastVisit) {
      meta.outcome = 'failed';
      return {
        pointsAdded: dart.score,
        matchWon: isLastTarget,
        sound: 'bust',
        fx: { text: '0 PT', variant: 'bust' }
      };
    }

    return { pointsAdded: dart.score };
  },

  getTurnSummary(match) {
    const ms = match.modeState;
    const meta = match.turn.meta || {};
    const target = meta.target ?? ms.targets[ms.index];
    const pts = Number(meta.turnPoints) || 0;

    if (meta.outcome === 'cleared') {
      const a = meta.awarded || 1;
      const d = meta.dartsUsed || 3;
      return {
        totalLabel: `+${a} pt${a > 1 ? 's' : ''}`,
        resultLabel: `→ ${ms.score + a}`,
        bannerText: `${target} sorti en ${d} fl. · +${a} pt${a > 1 ? 's' : ''} !`,
        bannerVariant: a === 3 ? 'big' : 'win',
        buttonTag: `+${a} pt${a > 1 ? 's' : ''}`,
        note: `${target} (${d} fl.)`
      };
    }

    if (meta.outcome === 'failed') {
      return {
        totalLabel: '0 pt',
        resultLabel: `→ ${ms.score}`,
        bannerText: `${target} manqué (reste ${ms.remaining}) · 0 pt`,
        bannerVariant: 'bust',
        buttonTag: '0 pt',
        note: `${target} raté`
      };
    }

    if (match.turn.bust) {
      return {
        totalLabel: 'BUST',
        resultLabel: `→ ${ms.remaining}`,
        bannerText: `BUST · reste ${ms.remaining} (1 volée restante)`,
        bannerVariant: 'bust',
        buttonTag: 'BUST',
        note: `Cible ${target}`
      };
    }

    return {
      totalLabel: String(pts),
      resultLabel: `→ ${ms.remaining}`,
      bannerText: `Reste ${ms.remaining} · 3 fléchettes restantes`,
      bannerVariant: '',
      buttonTag: String(pts),
      note: `Cible ${target} (V1)`
    };
  },

  onTurnEnd(match) {
    const ms = match.modeState;
    const meta = match.turn.meta || {};
    const target = meta.target ?? ms.targets[ms.index];
    const isLastTarget = (meta.index ?? ms.index) >= ms.totalTargets - 1;

    if (meta.outcome === 'cleared') {
      const awarded = Number(meta.awarded) || 1;
      ms.score += awarded;
      ms.cleared += 1;
      if (meta.dartsUsed <= 2) ms.twoDartOuts += 1;
      else if (meta.dartsUsed === 3) ms.threeDartOuts += 1;
      else ms.lateOuts += 1;

      if (isLastTarget) {
        return { matchFinished: true, speech: `Plus ${awarded}, total ${ms.score}. Terminé !` };
      }

      ms.index += 1;
      ms.visitInTarget = 1;
      ms.remaining = ms.targets[ms.index];
      return { speech: `Plus ${awarded}. Cible suivante ${ms.remaining}` };
    }

    if (meta.outcome === 'failed') {
      ms.failed += 1;
      if (isLastTarget) {
        return { matchFinished: true, speech: `Manqué, total ${ms.score}. Terminé !` };
      }

      ms.index += 1;
      ms.visitInTarget = 1;
      ms.remaining = ms.targets[ms.index];
      return { speech: `Zéro point. Cible suivante ${ms.remaining}` };
    }

    ms.visitInTarget = 2;
    if (match.turn.bust) {
      return { speech: `Bust, reste ${ms.remaining}` };
    }
    return { speech: `Reste ${ms.remaining}` };
  },

  getActorDisplay(match) {
    const ms = match.modeState;
    const player = getActivePlayer(match);
    const done = ms.cleared + ms.failed;
    const meta = `Score ${ms.score} pt${ms.score > 1 ? 's' : ''} · ${ms.cleared}/${done} sorti${ms.cleared > 1 ? 's' : ''}`;

    let checkout = null;
    if (!match.turn.locked && ms.remaining > 0 && ms.remaining <= 170 && player?.checkoutAssist !== false) {
      const dartsLeft = 3 - match.turn.darts.length;
      const path = getCheckout(ms.remaining, dartsLeft, 'double');
      if (path && path.length > 0) {
        checkout = path.map(formatCheckoutChip);
      }
    }

    return {
      score: ms.remaining,
      meta,
      checkout
    };
  },

  renderExtraHud(match) {
    const ms = match.modeState;
    const pos = Math.min(ms.index + 1, ms.totalTargets);
    const pct = Math.min(100, Math.round((pos / ms.totalTargets) * 100));
    const dartsUsed = (ms.visitInTarget - 1) * 3 + (match.turn.darts?.length || 0);
    const dartsLeft = Math.max(0, 6 - dartsUsed);

    return (
      `<div style="display:flex;flex-direction:column;gap:5px;padding:6px 10px;border-radius:var(--radius-md);background:var(--bg-surface);border:1px solid var(--border);">` +
        `<div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;">` +
          `<span class="text-xs fw-bold tabular">Volée <span style="color:var(--accent);">${ms.visitInTarget}/2</span> · ${dartsLeft} fl.</span>` +
          `<span class="text-xs text-muted tabular">2 fl.=3 · 3 fl.=2 · 4–6 fl.=1</span>` +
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
    const player = getActivePlayer(match);
    if (ms.remaining > 0 && ms.remaining <= 170 && player?.checkoutAssist !== false) {
      const dartsLeft = 3 - match.turn.darts.length;
      const path = getCheckout(ms.remaining, dartsLeft, 'double');
      if (path && path.length > 0) {
        return { suggested: [path[0]] };
      }
    }
    return {};
  },

  getRankings(match) {
    const ms = match.modeState;
    const actor = match.actors[0];
    const done = ms.cleared + ms.failed;
    const detail = `${ms.cleared}/${done} sorti${ms.cleared > 1 ? 's' : ''}${ms.twoDartOuts > 0 ? ` · ${ms.twoDartOuts}× en 2 fl.` : ''}`;
    return [{
      actorId: actor.id,
      rank: 1,
      isWinner: false,
      name: actor.name,
      emoji: actor.emoji,
      color: actor.color,
      score: String(ms.score),
      detail
    }];
  },

  getPlayerMatchStats(match) {
    const ms = match.modeState;
    const targetsDone = ms.cleared + ms.failed;
    const normalizedScore = targetsDone > 0 ? Math.round((ms.score / targetsDone) * 40) : 0;
    return {
      format: ms.format,
      score: ms.score,
      normalizedScore,
      targetsDone,
      totalTargets: ms.totalTargets,
      cleared: ms.cleared,
      twoDartOuts: ms.twoDartOuts,
      threeDartOuts: ms.threeDartOuts,
      lateOuts: ms.lateOuts
    };
  },

  getPlayerStatBoxes(pl) {
    const m = pl.modeStats || {};
    return [
      { label: 'Score', value: String(m.score || 0) },
      { label: 'Sorties', value: `${m.cleared || 0}/${m.targetsDone || 0}` },
      { label: 'En 2 fl. (3 pts)', value: String(m.twoDartOuts || 0) },
      { label: 'En 3 fl. (2 pts)', value: String(m.threeDartOuts || 0) }
    ];
  }
};
