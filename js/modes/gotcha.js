/* ==========================================================================
   TRIPLE 20 — Mode Gotcha! (Monte à X pile & renvoie tes adversaires à 0)
   ========================================================================== */

import { getCheckout, formatCheckoutCode } from '../core/checkout.js';
import { getActiveActor, getActivePlayer } from '../core/state.js';
import { escapeHTML } from '../ui/visuals.js';

const DEFAULT_OPTIONS = {
  targetScore: 301,
  outRule: 'straight'
};

function getTargetScore(options) {
  return Number(options?.targetScore) || DEFAULT_OPTIONS.targetScore;
}

function getOutRuleLabel(rule) {
  return rule === 'double' ? 'Double-Out' : 'Sortie libre';
}

function formatCheckoutChip(code) {
  const lbl = formatCheckoutCode(code);
  return /^S\d+$/.test(lbl) ? lbl.slice(1) : lbl;
}

function findBestSingleDart(diff) {
  if (diff <= 0 || diff > 60) return null;
  if (diff <= 20) return String(diff);
  if (diff === 25) return '25';
  if (diff === 50) return 'BULL';
  if (diff <= 40 && diff % 2 === 0) return `D${diff / 2}`;
  if (diff % 3 === 0 && diff / 3 <= 20) return `T${diff / 3}`;
  return null;
}

export const gotchaMode = {
  id: 'gotcha',
  name: 'Gotcha!',
  category: 'fun',
  available: true,
  shortDesc: 'Monte à 301 pile et renvoie tes adversaires à 0.',
  minPlayers: 2,
  maxPlayers: 8,
  supportsTeams: false,
  allowEarlyFinish: false,
  duration: '10–15 min',

  defaultOptions: { ...DEFAULT_OPTIONS },

  optionSchema: [
    {
      key: 'targetScore',
      label: 'Score à atteindre',
      type: 'segmented',
      choices: [
        { value: 101, label: '101' },
        { value: 201, label: '201' },
        { value: 301, label: '301' },
        { value: 501, label: '501' }
      ],
      help: [
        { value: 101, title: '101', text: 'Partie express, idéale à 4 joueurs ou plus.' },
        { value: 201, title: '201', text: 'Format court et dynamique.' },
        { value: 301, title: '301 (classique)', text: 'Le bon équilibre entre course au score et coups bas.' },
        { value: 501, title: '501', text: 'Partie plus longue avec de gros retours à zéro.' }
      ]
    },
    {
      key: 'outRule',
      label: 'Règle de sortie',
      type: 'segmented',
      choices: [
        { value: 'straight', label: 'Libre' },
        { value: 'double', label: 'Double' }
      ],
      help: [
        { value: 'straight', title: 'Libre', text: 'N’importe quelle zone pour atteindre le score exact.' },
        { value: 'double', title: 'Double', text: 'La dernière flèche doit être un double ou la bulle 50.' }
      ],
      helpSchema: (val) => (val === 'double' ? 'double_out' : 'straight_out')
    }
  ],

  rules: {
    goal: 'Être le premier à atteindre exactement le score cible (ex. 301) en partant de 0.',
    howTo: [
      'Tes points s’additionnent à chaque volée. Si tu dépasses la cible (ou rates le double en Double-Out), c’est un « Bust » : ton score revient à celui du début du tour.',
      'Si une fléchette te fait tomber sur le score exact d’un adversaire (au-dessus de 0), il retombe immédiatement à 0 !',
      'La barre sous ton score te signale quand un adversaire est à portée d’une seule flèche.'
    ],
    win: 'Le premier à atteindre le score exact remporte la partie.'
  },

  initState(match) {
    const target = getTargetScore(match.options);
    const actors = {};
    for (const actor of match.actors) {
      actors[actor.id] = {
        score: 0,
        gotchasDealt: 0,
        gotchasTaken: 0
      };
    }

    const playerStats = {};
    for (const pl of match.players) {
      playerStats[pl.id] = {
        totalPoints: 0,
        bestTurn: 0,
        gotchasDealt: 0,
        gotchasTaken: 0
      };
    }

    return { target, actors, playerStats };
  },

  getOptionsSummary(options) {
    const target = getTargetScore(options);
    return `${target} pile · ${getOutRuleLabel(options?.outRule)}`;
  },

  getSubtitle(match) {
    const target = getTargetScore(match.options);
    const parts = [`Objectif ${target}`];
    if (match.options.outRule === 'double') parts.push('Double-Out');
    return parts.join(' · ');
  },

  onDart(match, dart) {
    const ms = match.modeState;
    const actor = getActiveActor(match);
    const player = getActivePlayer(match);
    const aState = ms.actors[actor.id];
    const pStat = ms.playerStats[player.id];
    const target = ms.target;
    const outRule = match.options.outRule;

    if (match.turn.darts.length === 1) {
      match.turn.meta = {
        startScore: aState.score,
        startTotalPoints: pStat.totalPoints,
        turnPoints: 0,
        gotchaVictims: []
      };
    }
    const meta = match.turn.meta;
    const nextScore = aState.score + dart.score;
    const remaining = target - nextScore;

    const isBust =
      remaining < 0 ||
      (outRule === 'double' && remaining === 1) ||
      (outRule === 'double' && remaining === 0 && dart.multiplier !== 2);

    if (isBust) {
      aState.score = meta.startScore;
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

    if (nextScore === target) {
      return {
        pointsAdded: dart.score,
        matchWon: true,
        lockTurn: true,
        sound: 'win',
        fx: { text: 'VICTOIRE !', variant: 'big' }
      };
    }

    // Vérification Gotcha (uniquement si score > 0 et points marqués)
    if (dart.score > 0 && nextScore > 0) {
      const victims = [];
      for (const other of match.actors) {
        if (other.id === actor.id) continue;
        const oState = ms.actors[other.id];
        if (oState.score === nextScore) {
          oState.score = 0;
          oState.gotchasTaken += 1;
          const oStat = ms.playerStats[other.id];
          if (oStat) oStat.gotchasTaken += 1;
          aState.gotchasDealt += 1;
          pStat.gotchasDealt += 1;
          victims.push({ name: other.name, lost: nextScore });
        }
      }

      if (victims.length > 0) {
        meta.gotchaVictims.push(...victims);
        return {
          pointsAdded: dart.score,
          slotClass: 'is-bull',
          sound: meta.gotchaVictims.length >= 2 ? 'max180' : 'ton',
          fx: { text: 'GOTCHA !', variant: 'big' }
        };
      }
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
    const victims = meta.gotchaVictims || [];

    if (match.turn.bust) {
      return {
        totalLabel: 'BUST',
        resultLabel: `→ ${aState.score}`,
        bannerText: `BUST · retour à ${aState.score}`,
        bannerVariant: 'bust',
        buttonTag: 'BUST',
        note: victims.length > 0 ? `Bust · Gotcha ×${victims.length}` : 'Bust'
      };
    }

    if (match.turn.matchWon) {
      const pts = Number(meta.turnPoints) || 0;
      return {
        totalLabel: `+${pts}`,
        resultLabel: `${ms.target}`,
        bannerText: `Victoire · ${ms.target} pile !`,
        bannerVariant: 'win',
        buttonTag: 'Gagné',
        note: 'Objectif atteint'
      };
    }

    const pts = Number(meta.turnPoints) || 0;
    if (victims.length > 0) {
      const names = victims.map((v) => v.name).join(', ');
      return {
        totalLabel: `+${pts}`,
        resultLabel: `→ ${aState.score}`,
        bannerText: `GOTCHA ! ${names} → 0`,
        bannerVariant: 'big',
        buttonTag: `+${pts}`,
        note: `Gotcha (${names})`
      };
    }

    return {
      totalLabel: pts > 0 ? `+${pts}` : '0',
      resultLabel: `→ ${aState.score}`,
      bannerText: pts === 180 ? 'Volée : 180 !' : `Volée : +${pts}`,
      bannerVariant: pts >= 100 ? 'big' : '',
      buttonTag: pts > 0 ? `+${pts}` : '0',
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
    const pts = match.turn.bust ? 0 : (Number(meta.turnPoints) || 0);
    const victims = meta.gotchaVictims || [];

    if (!match.turn.bust && pts > pStat.bestTurn) {
      pStat.bestTurn = pts;
    }

    let toast = null;
    if (victims.length > 0) {
      const names = victims.map((v) => v.name).join(' et ');
      toast = `🎯 Gotcha ! ${names} repart à 0`;
    }

    if (match.turn.matchWon) {
      return { matchFinished: true, speech: `${ms.target} pile, victoire !`, toast };
    }

    if (match.turn.bust) {
      return { speech: `Bust, retour à ${aState.score}`, toast };
    }

    const gotchaSpeech = victims.length > 0
      ? `Gotcha sur ${victims.map((v) => v.name).join(' et ')} ! `
      : '';
    return { speech: `${gotchaSpeech}${pts} point${pts > 1 ? 's' : ''}, total ${aState.score}`, toast };
  },

  getActorDisplay(match, actor) {
    const ms = match.modeState;
    const aState = ms.actors[actor.id];
    const activeActor = getActiveActor(match);
    const activePlayer = getActivePlayer(match);
    const isActive = activeActor && activeActor.id === actor.id;
    const remaining = Math.max(0, ms.target - aState.score);

    const metaParts = [`reste ${remaining}`];
    if (aState.gotchasDealt > 0) metaParts.push(`🎯 ×${aState.gotchasDealt}`);

    let checkout = null;
    if (isActive && !match.turn.locked && remaining > 0 && activePlayer?.checkoutAssist !== false) {
      const dartsLeft = 3 - match.turn.darts.length;
      const path = getCheckout(remaining, dartsLeft, match.options.outRule);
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

  renderExtraHud(match) {
    const ms = match.modeState;
    const actor = getActiveActor(match);
    if (!actor) return '';
    const aState = ms.actors[actor.id];
    const remaining = Math.max(0, ms.target - aState.score);
    const pct = Math.min(100, Math.round((aState.score / ms.target) * 100));

    // Adversaires atteignables en 1 seule flèche
    const inRange = [];
    if (!match.turn.locked) {
      for (const other of match.actors) {
        if (other.id === actor.id) continue;
        const diff = ms.actors[other.id].score - aState.score;
        const dartLabel = findBestSingleDart(diff);
        if (dartLabel) {
          inRange.push({ name: other.shortName || other.name, color: other.color, diff, dartLabel });
        }
      }
      inRange.sort((a, b) => a.diff - b.diff);
    }

    const targetsHTML = inRange.slice(0, 2).map((t) =>
      `<span class="tabular" style="padding:2px 8px;border-radius:999px;background:var(--accent-soft);border:1px solid color-mix(in srgb, var(--accent) 45%, transparent);color:var(--accent);font-size:0.72rem;font-weight:800;white-space:nowrap;">` +
        `🎯 ${escapeHTML(t.name)} · ${t.dartLabel}` +
      `</span>`
    ).join('');

    return (
      `<div style="display:flex;flex-direction:column;gap:5px;padding:6px 10px;border-radius:var(--radius-md);background:var(--bg-surface);border:1px solid var(--border);">` +
        `<div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;">` +
          `<span class="text-xs text-muted tabular">Objectif <strong style="color:var(--text-primary);">${ms.target}</strong> · reste <strong style="color:var(--accent);">${remaining}</strong></span>` +
          (targetsHTML
            ? `<div style="display:flex;align-items:center;gap:4px;">${targetsHTML}</div>`
            : `<span class="text-xs text-faint">${pct}%</span>`) +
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
    const player = getActivePlayer(match);
    const remaining = ms.target - ms.actors[actor.id].score;
    if (remaining > 0 && player?.checkoutAssist !== false) {
      const dartsLeft = 3 - match.turn.darts.length;
      const path = getCheckout(remaining, dartsLeft, match.options.outRule);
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
      if (st.score === ms.target) detailParts.push('Objectif atteint');
      else detailParts.push(`reste ${ms.target - st.score}`);
      if (st.gotchasDealt > 0) detailParts.push(`${st.gotchasDealt} Gotcha`);
      return {
        actorId: actor.id,
        name: actor.name,
        emoji: actor.emoji,
        color: actor.color,
        scoreNum: st.score,
        gotchasDealt: st.gotchasDealt,
        score: String(st.score),
        detail: detailParts.join(' · ')
      };
    });

    rows.sort((a, b) => {
      if (b.scoreNum !== a.scoreNum) return b.scoreNum - a.scoreNum;
      return b.gotchasDealt - a.gotchasDealt;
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
    const aState = match.modeState.actors[player.id] || {};
    const avg3 = player.dartsThrown > 0 ? (pStat.totalPoints / player.dartsThrown) * 3 : 0;
    return {
      score: aState.score || 0,
      avg3: Number(avg3.toFixed(1)),
      bestTurn: pStat.bestTurn || 0,
      gotchasDealt: pStat.gotchasDealt || 0,
      gotchasTaken: pStat.gotchasTaken || 0
    };
  },

  getPlayerStatBoxes(pl) {
    const m = pl.modeStats || {};
    return [
      { label: 'Fléchettes', value: String(pl.dartsThrown || 0) },
      { label: 'Moy. 3 fl.', value: (Number(m.avg3) || 0).toFixed(1) },
      { label: 'Gotcha !', value: String(m.gotchasDealt || 0) },
      { label: 'Subis', value: String(m.gotchasTaken || 0) }
    ];
  }
};
