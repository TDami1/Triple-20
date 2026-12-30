/* ==========================================================================
   TRIPLE 20 — Mode Routine guidée (3 mini-exercices enchaînés · note /100)
   ========================================================================== */

import { getCheckout, formatCheckoutCode } from '../core/checkout.js';
import { getActivePlayer } from '../core/state.js';
import { escapeHTML } from '../ui/visuals.js';

const DEFAULT_OPTIONS = {
  preset: 'balanced'
};

function pickOne(list) {
  return list[Math.floor(Math.random() * list.length)];
}

function formatCheckoutChip(code) {
  const lbl = formatCheckoutCode(code);
  return /^S\d+$/.test(lbl) ? lbl.slice(1) : lbl;
}

function formatDoubleLabel(target) {
  return target === 25 ? 'BULL 50' : `D${target}`;
}

function buildSteps(preset) {
  if (preset === 'express') {
    return [
      {
        kind: 'sector',
        title: 'Échauffement',
        short: 'Échauff.',
        targets: [20, 20, 20],
        totalVisits: 3,
        goal: 14,
        earned: 0,
        hits: 0,
        done: false
      },
      {
        kind: 'doubles',
        title: 'Doubles',
        short: 'Doubles',
        targets: [20, 16, 8],
        totalVisits: 3,
        goal: 5,
        earned: 0,
        hits: 0,
        done: false
      },
      {
        kind: 'bull',
        title: 'Bulle',
        short: 'Bulle',
        totalVisits: 3,
        goal: 6,
        earned: 0,
        hits: 0,
        done: false
      }
    ];
  }

  if (preset === 'intense') {
    const checkouts = [
      pickOne([64, 68, 70, 72]),
      pickOne([76, 80, 81, 84]),
      pickOne([88, 92, 96, 100])
    ];
    return [
      {
        kind: 'sector',
        title: 'Scoring',
        short: 'Scoring',
        targets: [20, 20, 20, 20, 19, 19, 19],
        totalVisits: 7,
        goal: 31,
        earned: 0,
        hits: 0,
        done: false
      },
      {
        kind: 'doubles',
        title: 'Doubles',
        short: 'Doubles',
        targets: [20, 16, 10, 8, 12, 18, 25],
        totalVisits: 7,
        goal: 11,
        earned: 0,
        hits: 0,
        done: false
      },
      {
        kind: 'checkouts',
        title: 'Finitions',
        short: 'Finitions',
        targets: checkouts,
        totalVisits: 6,
        goal: 9,
        earned: 0,
        hits: 0,
        cleared: 0,
        failed: 0,
        done: false
      }
    ];
  }

  // 'balanced' (Complète)
  const checkouts = [
    pickOne([32, 36, 40]),
    pickOne([48, 52, 56, 60]),
    pickOne([64, 68, 72, 76])
  ];
  return [
    {
      kind: 'sector',
      title: 'Scoring',
      short: 'Scoring',
      targets: [20, 20, 20, 19, 19],
      totalVisits: 5,
      goal: 22,
      earned: 0,
      hits: 0,
      done: false
    },
    {
      kind: 'doubles',
      title: 'Doubles clés',
      short: 'Doubles',
      targets: [20, 16, 10, 8, 4],
      totalVisits: 5,
      goal: 8,
      earned: 0,
      hits: 0,
      done: false
    },
    {
      kind: 'checkouts',
      title: 'Finitions',
      short: 'Finitions',
      targets: checkouts,
      totalVisits: 6,
      goal: 9,
      earned: 0,
      hits: 0,
      cleared: 0,
      failed: 0,
      done: false
    }
  ];
}

function getPresetLabel(preset) {
  if (preset === 'express') return 'Express · 9 volées';
  if (preset === 'intense') return 'Intense · 20 volées';
  return 'Complète · 16 volées';
}

function computeStepPct(step) {
  if (!step || !step.goal) return 0;
  return Math.min(100, Math.round((step.earned / step.goal) * 100));
}

function computeOverallScore(steps) {
  if (!Array.isArray(steps) || steps.length === 0) return 0;
  const sum = steps.reduce((acc, s) => acc + computeStepPct(s), 0);
  return Math.round(sum / steps.length);
}

function getStepColor(kind) {
  if (kind === 'doubles') return 'var(--info)';
  if (kind === 'bull') return 'var(--accent)';
  if (kind === 'checkouts') return 'var(--success)';
  return 'var(--warning)';
}

function getProgressPercent(match) {
  const ms = match.modeState;
  const total = ms.totalPlannedVisits || 1;
  let done = 0;
  for (let i = 0; i < ms.stepIndex && i < ms.steps.length; i++) {
    done += ms.steps[i].totalVisits;
  }
  const step = ms.steps[ms.stepIndex];
  if (step) {
    const bump = match.turn.locked ? 1 : 0;
    if (step.kind === 'checkouts') {
      done += ms.subIndex * 2 + (ms.visitInTarget - 1) + bump;
    } else {
      done += ms.subIndex + bump;
    }
  }
  return Math.min(100, Math.round((Math.max(0.4, done) / total) * 100));
}

export const routineMode = {
  id: 'routine',
  name: 'Routine guidée',
  category: 'training',
  available: true,
  shortDesc: '3 mini-exercices enchaînés pour s’échauffer et progresser.',
  minPlayers: 1,
  maxPlayers: 1,
  supportsTeams: false,
  allowEarlyFinish: true,
  duration: '5–15 min',

  defaultOptions: { ...DEFAULT_OPTIONS },

  optionSchema: [
    {
      key: 'preset',
      label: 'Type de séance',
      type: 'segmented',
      choices: [
        { value: 'express', label: 'Express (5 min)' },
        { value: 'balanced', label: 'Complète (12 min)' },
        { value: 'intense', label: 'Intense (15 min)' }
      ],
      help: [
        { value: 'express', title: 'Express (9 volées · 27 fl.)', text: 'Échauffement sur le 20 (3 v.), Doubles D20/D16/D8 (3 v.), puis Bulle (3 v.).' },
        { value: 'balanced', title: 'Complète (16 volées · ~48 fl.)', text: 'Scoring 20 & 19 (5 v.), Doubles clés D20→D4 (5 v.), puis 3 finitions en Double-Out (6 fl. max chacune).' },
        { value: 'intense', title: 'Intense (20 volées · ~60 fl.)', text: 'Scoring 20 & 19 (7 v.), 7 doubles avec centre 50 (7 v.), puis 3 finitions hautes de 64 à 100 (6 fl. max chacune).' }
      ]
    }
  ],

  rules: {
    goal: 'Enchaîner 3 mini-exercices complémentaires et viser la meilleure note globale sur 100.',
    howTo: [
      'Scoring : chaque touche dans le numéro demandé rapporte 1 marque (Simple), 2 (Double) ou 3 (Triple).',
      'Doubles : 3 fléchettes sur chaque double indiqué (1 pt par touche). Bulle : 25 = 1 pt, centre 50 = 2 pts.',
      'Finitions : 6 fléchettes max (2 volées) par cible en Double-Out. Sortie en 1–3 fl. = 3 pts, en 4–6 fl. = 2 pts, raté = 0 pt.'
    ],
    win: 'Chaque étape est notée sur 100 puis moyennée pour te donner ton score final et ton grade (Débutant → Pro).'
  },

  initState(match) {
    const preset = match.options.preset || DEFAULT_OPTIONS.preset;
    const steps = buildSteps(preset);
    const totalPlannedVisits = steps.reduce((acc, s) => acc + s.totalVisits, 0);

    return {
      preset,
      steps,
      totalPlannedVisits,
      stepIndex: 0,
      subIndex: 0,
      visitInTarget: 1,
      remaining: steps[0]?.kind === 'checkouts' ? steps[0].targets[0] : 0,
      hits: 0,
      finished: false
    };
  },

  getOptionsSummary(options) {
    return getPresetLabel(options?.preset);
  },

  getSubtitle(match) {
    const ms = match.modeState;
    const idx = Math.min(ms.stepIndex, ms.steps.length - 1);
    const step = ms.steps[idx];
    return `Étape ${idx + 1}/${ms.steps.length} · ${step.title}`;
  },

  onDart(match, dart) {
    const ms = match.modeState;
    const step = ms.steps[ms.stepIndex];
    if (!step) return { pointsAdded: 0, lockTurn: true };

    const isThirdDart = match.turn.darts.length === 3;
    const isLastStep = ms.stepIndex >= ms.steps.length - 1;

    if (match.turn.darts.length === 1) {
      match.turn.meta = {
        stepIndex: ms.stepIndex,
        stepShort: step.short,
        kind: step.kind,
        target: step.targets ? step.targets[ms.subIndex] : 25,
        startRemaining: ms.remaining,
        turnEarned: 0,
        turnHits: 0,
        turnScore: 0,
        checkoutOutcome: 'ongoing', // 'ongoing' | 'cleared' | 'failed'
        awarded: 0,
        dartsUsed: 0
      };
    }
    const meta = match.turn.meta;
    const target = meta.target;

    // 1. Finitions (Double-Out, 2 volées max par cible)
    if (step.kind === 'checkouts') {
      const nextRem = ms.remaining - dart.score;
      const isBust = nextRem < 0 || nextRem === 1 || (nextRem === 0 && dart.multiplier !== 2);
      const isLastVisitOfTarget = ms.visitInTarget >= 2;
      const isLastTarget = ms.subIndex >= step.targets.length - 1;

      if (isBust) {
        ms.remaining = meta.startRemaining;
        meta.turnScore = 0;

        if (isLastVisitOfTarget) {
          meta.checkoutOutcome = 'failed';
          const isEnd = isLastStep && isLastTarget;
          if (isEnd) {
            step.done = true;
            ms.finished = true;
          }
          return {
            bust: true,
            lockTurn: true,
            matchWon: isEnd,
            slotClass: 'is-bust',
            slotLabel: 'BUST',
            sound: 'bust',
            fx: { text: 'RATÉ !', variant: 'bust' }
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
      meta.turnScore += dart.score;

      if (nextRem === 0) {
        const dartsUsed = (ms.visitInTarget - 1) * 3 + match.turn.darts.length;
        const awarded = ms.visitInTarget === 1 ? 3 : 2;
        step.earned += awarded;
        step.hits += 1;
        step.cleared = (step.cleared || 0) + 1;
        ms.hits += 1;

        meta.checkoutOutcome = 'cleared';
        meta.dartsUsed = dartsUsed;
        meta.awarded = awarded;

        const isEnd = isLastStep && isLastTarget;
        if (isEnd) {
          step.done = true;
          ms.finished = true;
        }

        return {
          pointsAdded: dart.score,
          lockTurn: true,
          matchWon: isEnd,
          sound: isEnd ? 'win' : awarded === 3 ? 'max180' : 'ton',
          fx: { text: `${target} SORTI !`, variant: 'big' }
        };
      }

      if (isThirdDart && isLastVisitOfTarget) {
        meta.checkoutOutcome = 'failed';
        const isEnd = isLastStep && isLastTarget;
        if (isEnd) {
          step.done = true;
          ms.finished = true;
        }
        return {
          pointsAdded: dart.score,
          matchWon: isEnd,
          sound: 'bust',
          fx: { text: 'RATÉ !', variant: 'bust' }
        };
      }

      return { pointsAdded: dart.score };
    }

    const isLastVisitOfStep = ms.subIndex >= step.totalVisits - 1;
    const isEnd = isLastStep && isLastVisitOfStep && isThirdDart;

    // 2. Scoring sur secteur (marques ×1 / ×2 / ×3)
    if (step.kind === 'sector') {
      if (dart.sector !== target || dart.multiplier < 1) {
        if (isEnd) {
          step.done = true;
          ms.finished = true;
        }
        return {
          pointsAdded: 0,
          matchWon: isEnd,
          slotClass: 'is-miss',
          slotLabel: dart.ring === 'miss' ? 'Miss' : (dart.label || dart.code),
          fx: { text: dart.ring === 'miss' ? 'Miss' : '0', variant: 'miss' }
        };
      }

      const pts = dart.multiplier;
      step.earned += pts;
      step.hits += 1;
      ms.hits += 1;
      meta.turnEarned += pts;
      meta.turnHits += 1;

      if (isEnd) {
        step.done = true;
        ms.finished = true;
      }

      const slotClass = pts === 3 ? 'is-triple' : pts === 2 ? 'is-double' : '';
      if (dart.code === 'T20') {
        return { pointsAdded: pts, matchWon: isEnd, slotClass };
      }

      const fx = pts === 3
        ? { text: `T${target} · +3`, variant: 'triple' }
        : pts === 2
          ? { text: `D${target} · +2`, variant: 'double' }
          : { text: '+1', variant: 'single' };

      return { pointsAdded: pts, matchWon: isEnd, slotClass, fx };
    }

    // 3. Doubles (1 pt par touche sur le double ciblé)
    if (step.kind === 'doubles') {
      const isBull = target === 25;
      const hit = isBull
        ? dart.ring === 'bullseye'
        : (dart.sector === target && dart.multiplier === 2);

      if (!hit) {
        if (isEnd) {
          step.done = true;
          ms.finished = true;
        }
        return {
          pointsAdded: 0,
          matchWon: isEnd,
          slotClass: 'is-miss',
          slotLabel: dart.ring === 'miss' ? 'Miss' : (dart.label || dart.code),
          fx: { text: dart.ring === 'miss' ? 'Miss' : '0', variant: 'miss' }
        };
      }

      step.earned += 1;
      step.hits += 1;
      ms.hits += 1;
      meta.turnEarned += 1;
      meta.turnHits += 1;

      if (isEnd) {
        step.done = true;
        ms.finished = true;
      }

      const lbl = formatDoubleLabel(target);
      const sound = isEnd ? 'win' : meta.turnHits === 3 ? 'max180' : isBull ? 'bullseye' : 'double';

      return {
        pointsAdded: 1,
        matchWon: isEnd,
        slotClass: isBull ? 'is-bull' : 'is-double',
        sound,
        fx: {
          text: meta.turnHits === 3 ? `${lbl} ×3 !` : `${lbl} ✓`,
          variant: meta.turnHits >= 2 || isBull ? 'big' : 'double'
        }
      };
    }

    // 4. Bulle (25 = 1 pt, 50 = 2 pts)
    const isInner = dart.ring === 'bullseye';
    const isOuter = dart.ring === 'bull';

    if (!isInner && !isOuter) {
      if (isEnd) {
        step.done = true;
        ms.finished = true;
      }
      return {
        pointsAdded: 0,
        matchWon: isEnd,
        slotClass: 'is-miss',
        slotLabel: dart.ring === 'miss' ? 'Miss' : (dart.label || dart.code),
        fx: { text: dart.ring === 'miss' ? 'Miss' : '0', variant: 'miss' }
      };
    }

    const pts = isInner ? 2 : 1;
    step.earned += pts;
    step.hits += 1;
    ms.hits += 1;
    meta.turnEarned += pts;
    meta.turnHits += 1;

    if (isEnd) {
      step.done = true;
      ms.finished = true;
    }

    return {
      pointsAdded: pts,
      matchWon: isEnd,
      slotClass: 'is-bull',
      sound: isEnd ? 'win' : isInner ? 'bullseye' : 'bull',
      fx: { text: isInner ? 'BULL · +2' : '25 · +1', variant: isInner ? 'big' : 'bull' }
    };
  },

  getTurnSummary(match) {
    const ms = match.modeState;
    const meta = match.turn.meta || {};
    const step = ms.steps[meta.stepIndex ?? ms.stepIndex];
    const target = meta.target;

    if (meta.kind === 'checkouts') {
      if (meta.checkoutOutcome === 'cleared') {
        const a = meta.awarded || 2;
        const d = meta.dartsUsed || 3;
        return {
          totalLabel: `+${a} pts`,
          resultLabel: `${step.earned}/${step.goal}`,
          bannerText: `${target} sorti en ${d} fl. · +${a} pts !`,
          bannerVariant: a === 3 ? 'big' : 'win',
          buttonTag: `+${a} pts`,
          note: `${target} (${d} fl.)`
        };
      }
      if (meta.checkoutOutcome === 'failed') {
        return {
          totalLabel: match.turn.bust ? 'BUST' : '0 pt',
          resultLabel: `✗ ${target}`,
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
      const pts = Number(meta.turnScore) || 0;
      return {
        totalLabel: String(pts),
        resultLabel: `→ ${ms.remaining}`,
        bannerText: `Reste ${ms.remaining} · 3 fléchettes restantes`,
        bannerVariant: '',
        buttonTag: String(pts),
        note: `Cible ${target} (V1)`
      };
    }

    const earned = Number(meta.turnEarned) || 0;
    const hits = Number(meta.turnHits) || 0;

    if (meta.kind === 'sector') {
      return {
        totalLabel: earned > 0 ? `+${earned} m.` : '0',
        resultLabel: `${step.earned}/${step.goal}`,
        bannerText: earned > 0 ? `Cible ${target} : +${earned} marque${earned > 1 ? 's' : ''} (${hits}/3)` : `0 touche sur le ${target}`,
        bannerVariant: earned >= 5 ? 'big' : '',
        buttonTag: earned > 0 ? `+${earned} m.` : '0',
        note: `Scoring ${target}`
      };
    }

    if (meta.kind === 'doubles') {
      const lbl = formatDoubleLabel(target);
      return {
        totalLabel: earned > 0 ? `+${earned}` : '0',
        resultLabel: `${step.earned}/${step.goal}`,
        bannerText: earned > 0 ? `${lbl} : ${earned}/3 touche${earned > 1 ? 's' : ''} !` : `0/3 sur ${lbl}`,
        bannerVariant: earned >= 2 ? 'big' : '',
        buttonTag: earned > 0 ? `+${earned}` : '0',
        note: lbl
      };
    }

    return {
      totalLabel: earned > 0 ? `+${earned} pt${earned > 1 ? 's' : ''}` : '0',
      resultLabel: `${step.earned}/${step.goal}`,
      bannerText: earned > 0 ? `Bulle : +${earned} pt${earned > 1 ? 's' : ''} (${hits}/3)` : '0 touche dans la bulle',
      bannerVariant: earned >= 4 ? 'big' : '',
      buttonTag: earned > 0 ? `+${earned}` : '0',
      note: 'Bulle'
    };
  },

  onTurnEnd(match) {
    const ms = match.modeState;
    const meta = match.turn.meta || {};
    const step = ms.steps[ms.stepIndex];
    if (!step) return { matchFinished: true };

    let stepFinished = false;
    let speech = '';

    if (step.kind === 'checkouts') {
      if (meta.checkoutOutcome === 'ongoing') {
        ms.visitInTarget = 2;
        return {
          speech: match.turn.bust ? `Bust, reste ${ms.remaining}` : `Reste ${ms.remaining}`,
          matchFinished: false
        };
      }
      if (meta.checkoutOutcome === 'failed') {
        step.failed = (step.failed || 0) + 1;
        speech = 'Manqué.';
      } else {
        speech = `${meta.target} sorti !`;
      }

      ms.subIndex += 1;
      ms.visitInTarget = 1;
      if (ms.subIndex >= step.targets.length) {
        stepFinished = true;
      } else {
        ms.remaining = step.targets[ms.subIndex];
        speech += ` Cible suivante ${ms.remaining}`;
      }
    } else {
      const earned = Number(meta.turnEarned) || 0;
      speech = earned > 0 ? `Plus ${earned}` : 'Zéro';
      ms.subIndex += 1;
      if (ms.subIndex >= step.totalVisits) {
        stepFinished = true;
      }
    }

    if (!stepFinished) {
      return { speech, matchFinished: false };
    }

    step.done = true;
    const stepPct = computeStepPct(step);
    ms.stepIndex += 1;
    ms.subIndex = 0;

    if (ms.stepIndex >= ms.steps.length) {
      ms.finished = true;
      const overall = computeOverallScore(ms.steps);
      return {
        matchFinished: true,
        speech: `Routine terminée ! Score ${overall} sur 100`
      };
    }

    const nextStep = ms.steps[ms.stepIndex];
    if (nextStep.kind === 'checkouts') {
      ms.remaining = nextStep.targets[0];
      ms.visitInTarget = 1;
    } else {
      ms.remaining = 0;
    }

    const toast = `✓ ${step.short} ${stepPct}% · Étape ${ms.stepIndex + 1}/3 : ${nextStep.title}`;
    return {
      speech: `${step.title} terminé. Étape suivante : ${nextStep.title}`,
      toast,
      matchFinished: false
    };
  },

  getActorDisplay(match) {
    const ms = match.modeState;
    const player = getActivePlayer(match);
    const step = ms.steps[Math.min(ms.stepIndex, ms.steps.length - 1)];
    const overall = computeOverallScore(ms.steps);

    if (step.kind === 'checkouts') {
      const target = step.targets[Math.min(ms.subIndex, step.targets.length - 1)];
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
        meta: `Cible ${target} · Global ${overall}/100`,
        checkout
      };
    }

    const pct = computeStepPct(step);
    return {
      score: `${step.earned}/${step.goal}`,
      meta: `${step.short} ${pct}% · Global ${overall}/100`
    };
  },

  renderExtraHud(match) {
    const ms = match.modeState;
    const curIdx = Math.min(ms.stepIndex, ms.steps.length - 1);
    const step = ms.steps[curIdx];
    const barColor = getStepColor(step.kind);
    const pct = getProgressPercent(match);

    const pillsHTML = ms.steps.map((s, i) => {
      const isDone = s.done;
      const isCur = i === curIdx && !isDone;
      const col = getStepColor(s.kind);
      let style = 'padding:2px 7px;border-radius:999px;background:var(--bg-surface-2);color:var(--text-muted);font-weight:700;font-size:0.68rem;border:1px solid var(--border);white-space:nowrap;';
      let label = `${i + 1}. ${escapeHTML(s.short)}`;

      if (isDone) {
        style = 'padding:2px 7px;border-radius:999px;background:var(--success-soft);color:var(--success);font-weight:800;font-size:0.68rem;border:1px solid color-mix(in srgb, var(--success) 45%, transparent);white-space:nowrap;';
        label = `✓ ${escapeHTML(s.short)} ${computeStepPct(s)}%`;
      } else if (isCur) {
        style = `padding:2px 8px;border-radius:999px;background:${col};color:#fff;font-weight:800;font-size:0.68rem;white-space:nowrap;`;
      }
      return `<span class="tabular" style="${style}">${label}</span>`;
    }).join('');

    let promptLeft = '';
    let promptRight = '';

    if (step.kind === 'checkouts') {
      const pos = Math.min(ms.subIndex + 1, step.targets.length);
      const target = step.targets[Math.min(ms.subIndex, step.targets.length - 1)];
      const dartsUsed = (ms.visitInTarget - 1) * 3 + (match.turn.darts?.length || 0);
      const dartsLeft = Math.max(0, 6 - dartsUsed);
      promptLeft = `<span class="text-xs fw-bold">Sors <span style="color:${barColor};">${target}</span> · ${dartsLeft} fl.</span>`;
      promptRight = `<span class="text-xs text-muted tabular">Cible ${pos}/${step.targets.length} · 3/2 pts</span>`;
    } else if (step.kind === 'sector') {
      const pos = Math.min(ms.subIndex + 1, step.totalVisits);
      const target = step.targets[Math.min(ms.subIndex, step.targets.length - 1)];
      promptLeft = `<span class="text-xs fw-bold">Vise le <span style="color:${barColor};">${target}</span> <span class="text-faint">(×1/×2/×3)</span></span>`;
      promptRight = `<span class="text-xs text-muted tabular">Volée ${pos}/${step.totalVisits}</span>`;
    } else if (step.kind === 'doubles') {
      const pos = Math.min(ms.subIndex + 1, step.totalVisits);
      const target = step.targets[Math.min(ms.subIndex, step.targets.length - 1)];
      promptLeft = `<span class="text-xs fw-bold">Vise <span style="color:${barColor};">${formatDoubleLabel(target)}</span></span>`;
      promptRight = `<span class="text-xs text-muted tabular">Volée ${pos}/${step.totalVisits}</span>`;
    } else {
      const pos = Math.min(ms.subIndex + 1, step.totalVisits);
      promptLeft = `<span class="text-xs fw-bold">Vise la <span style="color:${barColor};">Bulle</span> <span class="text-faint">(25=1 · 50=2)</span></span>`;
      promptRight = `<span class="text-xs text-muted tabular">Volée ${pos}/${step.totalVisits}</span>`;
    }

    return (
      `<div style="display:flex;flex-direction:column;gap:5px;padding:6px 10px;border-radius:var(--radius-md);background:var(--bg-surface);border:1px solid var(--border);">` +
        `<div style="display:flex;align-items:center;gap:4px;overflow-x:auto;scrollbar-width:none;">${pillsHTML}</div>` +
        `<div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;">` +
          promptLeft +
          promptRight +
        `</div>` +
        `<div style="height:4px;border-radius:999px;background:var(--bg-surface-3);overflow:hidden;">` +
          `<div style="height:100%;width:${pct}%;background:${barColor};transition:width 180ms ease;"></div>` +
        `</div>` +
      `</div>`
    );
  },

  getBoardState(match) {
    if (match.turn.locked) return {};
    const ms = match.modeState;
    const step = ms.steps[ms.stepIndex];
    if (!step) return {};

    if (step.kind === 'sector') {
      const t = step.targets[ms.subIndex];
      return t !== undefined ? { suggested: [`SECTOR_${t}`] } : {};
    }
    if (step.kind === 'doubles') {
      const t = step.targets[ms.subIndex];
      return t !== undefined ? { suggested: [t === 25 ? 'DBULL' : `D${t}`] } : {};
    }
    if (step.kind === 'bull') {
      return { suggested: ['ANY_BULL'] };
    }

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
    const overall = computeOverallScore(ms.steps);
    const detail = ms.steps.map((s) => `${s.short} ${computeStepPct(s)}%`).join(' · ');
    return [{
      actorId: actor.id,
      rank: 1,
      isWinner: false,
      name: actor.name,
      emoji: actor.emoji,
      color: actor.color,
      score: `${overall}/100`,
      detail
    }];
  },

  getPlayerMatchStats(match, player) {
    const ms = match.modeState;
    const darts = Number(player?.dartsThrown) || 0;
    const stepsDone = ms.steps.filter((s) => s.done).length;
    const score = computeOverallScore(ms.steps);
    return {
      preset: ms.preset,
      finished: Boolean(ms.finished),
      stepsDone,
      score,
      stepScores: ms.steps.map((s) => ({
        short: s.short,
        title: s.title,
        pct: computeStepPct(s),
        earned: s.earned,
        goal: s.goal
      })),
      hits: ms.hits,
      dartsThrown: darts
    };
  },

  getPlayerStatBoxes(pl) {
    const m = pl.modeStats || {};
    const boxes = [{ label: 'Score global', value: `${m.score || 0}/100` }];
    if (Array.isArray(m.stepScores) && m.stepScores.length > 0) {
      for (const s of m.stepScores) {
        boxes.push({ label: s.short || s.title, value: `${s.pct || 0}%` });
      }
      return boxes;
    }
    boxes.push(
      { label: 'Étapes', value: `${m.stepsDone || 0}/3` },
      { label: 'Fléchettes', value: String(pl.dartsThrown || 0) }
    );
    return boxes;
  }
};
