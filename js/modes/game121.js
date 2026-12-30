/* ==========================================================================
   TRIPLE 20 — Mode 121 (Entraînement checkout progressif en Double-Out)
   ========================================================================== */

import { getCheckout, formatCheckoutCode } from '../core/checkout.js';
import { getActivePlayer } from '../core/state.js';

const DEFAULT_OPTIONS = {
  startScore: 121,
  dartsPerAttempt: 9,
  attempts: 15,
  safeHaven: true
};

function formatCheckoutChip(code) {
  const lbl = formatCheckoutCode(code);
  return /^S\d+$/.test(lbl) ? lbl.slice(1) : lbl;
}

export const game121Mode = {
  id: 'game121',
  name: '121',
  category: 'training',
  available: true,
  shortDesc: 'Sors 121 en 9 fléchettes. Réussi : +1 · raté : −1.',
  minPlayers: 1,
  maxPlayers: 1,
  supportsTeams: false,
  allowEarlyFinish: true,
  duration: '10–15 min',

  defaultOptions: { ...DEFAULT_OPTIONS },

  optionSchema: [
    {
      key: 'startScore',
      label: 'Score de départ',
      type: 'segmented',
      choices: [
        { value: 101, label: '101' },
        { value: 121, label: '121' },
        { value: 141, label: '141' }
      ],
      help: [
        { value: 101, title: '101', text: 'Idéal pour se lancer sur les checkouts à 2 ou 3 fléchettes.' },
        { value: 121, title: '121 (classique)', text: 'La référence historique des entraînements de fin de manche.' },
        { value: 141, title: '141', text: 'Niveau avancé : gros triples requis avant d’accéder au double.' }
      ]
    },
    {
      key: 'dartsPerAttempt',
      label: 'Fléchettes par essai',
      type: 'segmented',
      choices: [
        { value: 6, label: '6' },
        { value: 9, label: '9' },
        { value: 12, label: '12' }
      ],
      help: [
        { value: 6, title: '6 fléchettes (2 volées)', text: 'Rythme très exigeant, droit à l’erreur minimal.' },
        { value: 9, title: '9 fléchettes (classique)', text: '3 volées pour construire ta sortie et fermer au double.' },
        { value: 12, title: '12 fléchettes (4 volées)', text: 'Plus confortable pour prendre confiance sur les doubles.' }
      ]
    },
    {
      key: 'attempts',
      label: 'Nombre d’essais',
      type: 'segmented',
      choices: [
        { value: 10, label: '10' },
        { value: 15, label: '15' },
        { value: 20, label: '20' }
      ],
      help: 'Tu peux aussi arrêter la session à tout moment via le drapeau en haut (au moins 3 essais pour obtenir un grade).'
    },
    {
      key: 'safeHaven',
      label: 'Paliers de sécurité (×5)',
      type: 'switch',
      help: [
        { value: true, title: 'Activé', text: 'Dès que tu atteins un palier de 5 (125, 130, 135…), tu ne redescends plus en dessous.' },
        { value: false, title: 'Désactivé', text: 'Chaque échec te fait reculer de 1 (sans descendre sous le score de départ).' }
      ]
    }
  ],

  rules: {
    goal: 'Monter le plus haut possible en enchaînant des sorties en Double-Out.',
    howTo: [
      'Tu pars du score choisi (ex. 121) et tu dois atteindre 0 pile sur un double ou la bulle 50 dans le nombre de fléchettes imparti.',
      'Si tu dépasses ou tombes à 1, la volée est annulée (Bust) et le score revient à son niveau de début de volée.',
      'Essai réussi : la cible augmente de 1. Essai manqué : elle baisse de 1 (sans descendre sous le score de départ ni sous ton dernier palier de 5 si l’option est active).'
    ],
    win: 'Ton grade final (Débutant → Pro) est calculé sur ton pourcentage de sorties réussies.',
    schema: 'double_out'
  },

  initState(match) {
    const startScore = Number(match.options.startScore) || DEFAULT_OPTIONS.startScore;
    const dartsPerAttempt = Number(match.options.dartsPerAttempt) || DEFAULT_OPTIONS.dartsPerAttempt;
    const visitsPerAttempt = Math.max(1, Math.round(dartsPerAttempt / 3));
    const totalAttempts = Number(match.options.attempts) || DEFAULT_OPTIONS.attempts;
    const safeHaven = match.options.safeHaven !== false;

    return {
      startScore,
      dartsPerAttempt,
      visitsPerAttempt,
      totalAttempts,
      safeHaven,
      attempt: 1,
      visitInAttempt: 1,
      currentTarget: startScore,
      remaining: startScore,
      safeFloor: startScore,
      cleared: 0,
      failed: 0,
      maxCleared: 0,
      maxReached: startScore,
      totalPoints: 0,
      bestTurn: 0,
      bestCheckoutDarts: 0
    };
  },

  getOptionsSummary(options) {
    const opts = { ...DEFAULT_OPTIONS, ...(options || {}) };
    return `${opts.startScore} · ${opts.dartsPerAttempt} fl. · ${opts.attempts} essais`;
  },

  getSubtitle(match) {
    const ms = match.modeState;
    const att = Math.min(ms.attempt, ms.totalAttempts);
    return `Cible ${ms.currentTarget} · Essai ${att}/${ms.totalAttempts}`;
  },

  onDart(match, dart) {
    const ms = match.modeState;

    if (match.turn.darts.length === 1) {
      match.turn.meta = {
        target: ms.currentTarget,
        attempt: ms.attempt,
        visitInAttempt: ms.visitInAttempt,
        startRemaining: ms.remaining,
        startTotalPoints: ms.totalPoints,
        turnPoints: 0,
        outcome: 'ongoing', // 'ongoing' | 'cleared' | 'failed'
        checkoutDarts: 0
      };
    }
    const meta = match.turn.meta;
    const nextRem = ms.remaining - dart.score;
    const isBust = nextRem < 0 || nextRem === 1 || (nextRem === 0 && dart.multiplier !== 2);
    const isLastVisit = ms.visitInAttempt >= ms.visitsPerAttempt;
    const isLastAttempt = ms.attempt >= ms.totalAttempts;

    if (isBust) {
      ms.remaining = meta.startRemaining;
      ms.totalPoints = meta.startTotalPoints;
      meta.turnPoints = 0;

      if (isLastVisit) {
        meta.outcome = 'failed';
        return {
          bust: true,
          lockTurn: true,
          matchWon: isLastAttempt,
          slotClass: 'is-bust',
          slotLabel: 'BUST',
          sound: 'bust',
          fx: { text: 'ÉCHOUÉ !', variant: 'bust' }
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
    ms.totalPoints += dart.score;
    meta.turnPoints += dart.score;

    if (nextRem === 0) {
      meta.outcome = 'cleared';
      meta.checkoutDarts = (ms.visitInAttempt - 1) * 3 + match.turn.darts.length;
      return {
        pointsAdded: dart.score,
        lockTurn: true,
        matchWon: isLastAttempt,
        sound: isLastAttempt ? 'win' : 'ton',
        fx: { text: `${meta.target} SORTI !`, variant: 'big' }
      };
    }

    if (match.turn.darts.length === 3) {
      if (isLastVisit) {
        meta.outcome = 'failed';
        return {
          pointsAdded: dart.score,
          matchWon: isLastAttempt,
          sound: 'bust',
          fx: { text: 'RATÉ !', variant: 'bust' }
        };
      }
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
    const meta = match.turn.meta || {};
    const pts = Number(meta.turnPoints) || 0;
    const target = meta.target || ms.currentTarget;

    if (meta.outcome === 'cleared') {
      const cd = meta.checkoutDarts || 3;
      return {
        totalLabel: `+${pts}`,
        resultLabel: `✓ ${target}`,
        bannerText: `${target} sorti en ${cd} fl. ! → ${target + 1}`,
        bannerVariant: 'win',
        buttonTag: 'Sorti !',
        note: `${target} (${cd} fl.)`
      };
    }

    if (meta.outcome === 'failed') {
      const floor = ms.safeHaven ? ms.safeFloor : ms.startScore;
      const nextTarget = Math.max(floor, target - 1);
      return {
        totalLabel: match.turn.bust ? 'BUST' : String(pts),
        resultLabel: `✗ ${target}`,
        bannerText: `${target} manqué · reste ${ms.remaining} → ${nextTarget}`,
        bannerVariant: 'bust',
        buttonTag: 'Raté',
        note: `${target} raté`
      };
    }

    if (match.turn.bust) {
      return {
        totalLabel: 'BUST',
        resultLabel: `→ ${ms.remaining}`,
        bannerText: `BUST · retour à ${ms.remaining}`,
        bannerVariant: 'bust',
        buttonTag: 'BUST',
        note: `Cible ${target}`
      };
    }

    return {
      totalLabel: String(pts),
      resultLabel: `→ ${ms.remaining}`,
      bannerText: `Volée : ${pts} · reste ${ms.remaining}`,
      bannerVariant: pts >= 100 ? 'big' : '',
      buttonTag: String(pts),
      note: `Cible ${target} (V${meta.visitInAttempt || 1})`
    };
  },

  onTurnEnd(match) {
    const ms = match.modeState;
    const meta = match.turn.meta || {};
    const pts = match.turn.bust ? 0 : (Number(meta.turnPoints) || 0);
    const target = meta.target || ms.currentTarget;

    if (!match.turn.bust && pts > ms.bestTurn) {
      ms.bestTurn = pts;
    }

    const isLastAttempt = (meta.attempt || ms.attempt) >= ms.totalAttempts;

    if (meta.outcome === 'cleared') {
      ms.cleared += 1;
      if (target > ms.maxCleared) ms.maxCleared = target;
      const cd = meta.checkoutDarts || ms.dartsPerAttempt;
      if (ms.bestCheckoutDarts === 0 || cd < ms.bestCheckoutDarts) {
        ms.bestCheckoutDarts = cd;
      }

      const nextTarget = target + 1;
      let toast = null;
      if (ms.safeHaven) {
        const milestone = Math.floor(nextTarget / 5) * 5;
        if (milestone > ms.safeFloor) {
          ms.safeFloor = milestone;
          toast = `🔒 Palier de sécurité : ${milestone}`;
        }
      }

      if (isLastAttempt) {
        return { matchFinished: true, speech: `${target} sorti ! Session terminée.`, toast };
      }

      ms.currentTarget = nextTarget;
      if (nextTarget > ms.maxReached) ms.maxReached = nextTarget;
      ms.attempt += 1;
      ms.visitInAttempt = 1;
      ms.remaining = ms.currentTarget;
      return { speech: `${target} sorti ! Cible suivante ${ms.currentTarget}`, toast };
    }

    if (meta.outcome === 'failed') {
      ms.failed += 1;
      if (isLastAttempt) {
        return { matchFinished: true, speech: `Manqué. Session terminée.` };
      }

      const floor = ms.safeHaven ? ms.safeFloor : ms.startScore;
      ms.currentTarget = Math.max(floor, target - 1);
      ms.attempt += 1;
      ms.visitInAttempt = 1;
      ms.remaining = ms.currentTarget;
      return { speech: `Manqué. Cible suivante ${ms.currentTarget}` };
    }

    ms.visitInAttempt += 1;
    if (match.turn.bust) {
      return { speech: `Bust, reste ${ms.remaining}` };
    }
    return { speech: `${pts}, reste ${ms.remaining}` };
  },

  getActorDisplay(match) {
    const ms = match.modeState;
    const player = getActivePlayer(match);
    const done = ms.cleared + ms.failed;
    const metaParts = [`Cible ${ms.currentTarget}`, `${ms.cleared}/${done || 0} sorti${ms.cleared > 1 ? 's' : ''}`];
    if (ms.maxCleared > 0) metaParts.push(`Max ${ms.maxCleared}`);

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
      meta: metaParts.join(' · '),
      checkout
    };
  },

  renderExtraHud(match) {
    const ms = match.modeState;
    const att = Math.min(ms.attempt, ms.totalAttempts);
    const pct = Math.min(100, Math.round((att / ms.totalAttempts) * 100));
    const dartsUsed = (ms.visitInAttempt - 1) * 3 + (match.turn.darts?.length || 0);
    const dartsLeft = Math.max(0, ms.dartsPerAttempt - dartsUsed);

    const floorTag = ms.safeHaven && ms.safeFloor > ms.startScore
      ? `<span class="text-xs text-muted tabular">🔒 ${ms.safeFloor}</span>`
      : '';

    return (
      `<div style="display:flex;flex-direction:column;gap:5px;padding:6px 10px;border-radius:var(--radius-md);background:var(--bg-surface);border:1px solid var(--border);">` +
        `<div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;">` +
          `<span class="text-xs fw-bold tabular">Volée <span style="color:var(--accent);">${ms.visitInAttempt}/${ms.visitsPerAttempt}</span> · ${dartsLeft} fl. restante${dartsLeft > 1 ? 's' : ''}</span>` +
          `<div style="display:flex;align-items:center;gap:8px;">` +
            floorTag +
            `<span class="text-xs text-muted tabular">Essai ${att}/${ms.totalAttempts}</span>` +
          `</div>` +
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
    const rate = done > 0 ? Math.round((ms.cleared / done) * 100) : 0;
    const scoreText = ms.maxCleared > 0 ? String(ms.maxCleared) : '—';
    const detail = `${ms.cleared}/${done} sorti${ms.cleared > 1 ? 's' : ''} (${rate}%)`;
    return [{
      actorId: actor.id,
      rank: 1,
      isWinner: false,
      name: actor.name,
      emoji: actor.emoji,
      color: actor.color,
      score: scoreText,
      detail
    }];
  },

  getPlayerMatchStats(match) {
    const ms = match.modeState;
    const attemptsDone = ms.cleared + ms.failed;
    const clearRate = attemptsDone > 0 ? Math.round((ms.cleared / attemptsDone) * 100) : 0;
    return {
      startScore: ms.startScore,
      dartsPerAttempt: ms.dartsPerAttempt,
      cleared: ms.cleared,
      failed: ms.failed,
      attemptsDone,
      clearRate,
      maxCleared: ms.maxCleared,
      maxReached: ms.maxReached,
      bestCheckoutDarts: ms.bestCheckoutDarts,
      bestTurn: ms.bestTurn
    };
  },

  getPlayerStatBoxes(pl) {
    const m = pl.modeStats || {};
    return [
      { label: 'Plus haut sorti', value: m.maxCleared > 0 ? String(m.maxCleared) : '—' },
      { label: 'Réussite', value: `${m.cleared || 0}/${m.attemptsDone || 0} (${m.clearRate || 0}%)` },
      { label: 'Sortie la + rapide', value: m.bestCheckoutDarts > 0 ? `${m.bestCheckoutDarts} fl.` : '—' },
      { label: 'Meilleure volée', value: String(m.bestTurn || 0) }
    ];
  }
};
