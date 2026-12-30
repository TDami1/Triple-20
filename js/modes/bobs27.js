/* ==========================================================================
   TRIPLE 20 — Mode Bob's 27 (Entraînement aux doubles)
   ========================================================================== */

import { getActiveActor, getActivePlayer } from '../core/state.js';

const START_SCORE = 27;

const DEFAULT_OPTIONS = {
  includeBull: false,
  allowNegative: false
};

function buildTargets(options) {
  const list = [];
  for (let i = 1; i <= 20; i++) {
    list.push({ code: `D${i}`, label: `D${i}`, sector: i, value: i * 2 });
  }
  if (options?.includeBull) {
    list.push({ code: 'DBULL', label: 'BULL 50', sector: 25, value: 50 });
  }
  return list;
}

function isTargetHit(dart, target) {
  if (target.sector === 25) return dart.ring === 'bullseye';
  return dart.sector === target.sector && dart.multiplier === 2;
}

function formatSigned(n) {
  return n > 0 ? `+${n}` : String(n);
}

export const bobs27Mode = {
  id: 'bobs27',
  name: 'Bob’s 27',
  category: 'training',
  available: true,
  shortDesc: 'L’entraînement culte dédié aux doubles.',
  minPlayers: 1,
  maxPlayers: 8,
  supportsTeams: false,
  allowEarlyFinish: true,
  duration: '10 min',

  defaultOptions: { ...DEFAULT_OPTIONS },

  optionSchema: [
    {
      key: 'includeBull',
      label: 'Ajouter le centre (50)',
      type: 'switch',
      help: 'Ajoute un 21ᵉ tour sur la bulle rouge (+50 par touche, -50 si raté).'
    },
    {
      key: 'allowNegative',
      label: 'Continuer sous 0',
      type: 'switch',
      help: [
        { value: false, title: 'Non (officiel)', text: 'Si ton score passe sous 0, tu es éliminé.' },
        { value: true, title: 'Oui', text: 'Tu joues les 20 doubles jusqu’au bout, même avec un score négatif.' }
      ],
      helpSchema: 'double_out'
    }
  ],

  rules: {
    goal: 'Terminer la série du Double 1 au Double 20 avec le plus haut score sans passer sous 0.',
    howTo: [
      'Tu démarres avec 27 points. Tour 1 : vise le D1 ; tour 2 : le D2, et ainsi de suite jusqu’au D20.',
      'Chaque double touché ajoute sa valeur (ex. 2 touches sur D10 = +40 points).',
      'Si tes 3 fléchettes ratent le double, tu perds sa valeur (ex. 0 touche sur D10 = -20 points).'
    ],
    win: 'Atteins le bout des doubles avec le score le plus élevé.',
    schema: 'double_out'
  },

  initState(match) {
    const targets = buildTargets(match.options);
    const actors = {};
    for (const actor of match.actors) {
      actors[actor.id] = {
        score: START_SCORE,
        targetIndex: 0,
        eliminated: false,
        eliminatedAt: null,
        finished: false,
        hits: 0
      };
    }

    const playerStats = {};
    for (const pl of match.players) {
      playerStats[pl.id] = {
        hits: 0,
        bestTurn: 0,
        turnsCleared: 0,
        turnsMissed: 0
      };
    }

    return { targets, actors, playerStats };
  },

  getOptionsSummary(options) {
    const opts = { ...DEFAULT_OPTIONS, ...(options || {}) };
    const parts = [opts.includeBull ? 'D1 → BULL' : 'D1 → D20'];
    parts.push(opts.allowNegative ? 'Score libre' : 'Élimination < 0');
    return parts.join(' · ');
  },

  getSubtitle(match) {
    const ms = match.modeState;
    const actor = getActiveActor(match);
    const aState = actor ? ms.actors[actor.id] : null;
    const total = ms.targets.length;
    if (!aState) return `D1 → D${total}`;
    const idx = Math.min(aState.targetIndex, total - 1);
    const target = ms.targets[idx];
    return `${target.label} (±${target.value}) · ${idx + 1}/${total}`;
  },

  onDart(match, dart) {
    const ms = match.modeState;
    const actor = getActiveActor(match);
    const player = getActivePlayer(match);
    const aState = ms.actors[actor.id];
    const pStat = ms.playerStats[player.id];
    const target = ms.targets[aState.targetIndex];

    if (!target) return { pointsAdded: 0, lockTurn: true };

    if (match.turn.darts.length === 1) {
      match.turn.meta = {
        targetLabel: target.label,
        targetValue: target.value,
        turnHits: 0,
        turnPoints: 0,
        delta: 0,
        eliminated: false
      };
    }
    const meta = match.turn.meta;
    const isHit = isTargetHit(dart, target);

    if (isHit) {
      aState.score += target.value;
      aState.hits += 1;
      pStat.hits += 1;
      meta.turnHits += 1;
      meta.turnPoints += target.value;
      meta.delta = meta.turnPoints;

      if (match.turn.darts.length === 3 && meta.turnHits === 3) {
        return {
          pointsAdded: target.value,
          slotClass: 'is-double',
          sound: 'ton',
          fx: { text: `3/3 · +${meta.turnPoints} !`, variant: 'big' }
        };
      }

      return {
        pointsAdded: target.value,
        slotClass: target.sector === 25 ? 'is-bull' : 'is-double',
        fx: { text: `${target.label} · +${target.value}`, variant: 'double' }
      };
    }

    // 3ᵉ flèche ratée et aucune touche sur la volée : pénalité
    if (match.turn.darts.length === 3 && meta.turnHits === 0) {
      aState.score -= target.value;
      meta.delta = -target.value;

      if (!match.options.allowNegative && aState.score < 0) {
        aState.eliminated = true;
        aState.eliminatedAt = target.label;
        meta.eliminated = true;
        return {
          pointsAdded: 0,
          slotClass: 'is-bust',
          slotLabel: dart.ring === 'miss' ? 'Miss' : (dart.label || dart.code),
          sound: 'bust',
          fx: { text: 'ÉLIMINÉ !', variant: 'bust' }
        };
      }

      return {
        pointsAdded: 0,
        slotClass: 'is-miss',
        slotLabel: dart.ring === 'miss' ? 'Miss' : (dart.label || dart.code),
        sound: 'bust',
        fx: { text: `-${target.value}`, variant: 'bust' }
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
    const actor = getActiveActor(match);
    const aState = match.modeState.actors[actor.id];
    const meta = match.turn.meta || {};
    const hits = Number(meta.turnHits) || 0;
    const delta = Number(meta.delta) || 0;
    const tLabel = meta.targetLabel || '';
    const totalLabel = formatSigned(delta);

    if (meta.eliminated) {
      return {
        totalLabel,
        resultLabel: 'KO',
        bannerText: `Éliminé · score ${aState.score}`,
        bannerVariant: 'bust',
        buttonTag: 'KO',
        note: `${tLabel} · KO`
      };
    }

    if (hits === 0) {
      return {
        totalLabel,
        resultLabel: `→ ${aState.score}`,
        bannerText: `Raté · ${totalLabel} (score ${aState.score})`,
        bannerVariant: 'bust',
        buttonTag: totalLabel,
        note: tLabel
      };
    }

    return {
      totalLabel,
      resultLabel: `→ ${aState.score}`,
      bannerText: `${hits}/3 sur ${tLabel} · ${totalLabel}`,
      bannerVariant: hits === 3 ? 'big' : '',
      buttonTag: totalLabel,
      note: tLabel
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
    const delta = Number(meta.delta) || 0;

    if (hits > 0) {
      pStat.turnsCleared += 1;
      if (delta > pStat.bestTurn) pStat.bestTurn = delta;
    } else {
      pStat.turnsMissed += 1;
    }

    if (!aState.eliminated) {
      aState.targetIndex += 1;
      if (aState.targetIndex >= ms.targets.length) {
        aState.finished = true;
      }
    }

    const speech = aState.eliminated
      ? `Moins ${Math.abs(delta)}, éliminé`
      : hits > 0
        ? `Plus ${delta}, total ${aState.score}`
        : `Raté, moins ${Math.abs(delta)}, reste ${aState.score}`;

    // Cherche le prochain joueur encore en course
    const n = match.actors.length;
    const prevIdx = match.activeActorIndex;
    let nextIdx = -1;
    for (let offset = 1; offset <= n; offset++) {
      const idx = (prevIdx + offset) % n;
      const st = ms.actors[match.actors[idx].id];
      if (!st.eliminated && !st.finished) {
        nextIdx = idx;
        break;
      }
    }

    if (nextIdx === -1) {
      return { matchFinished: true, speech };
    }

    return {
      speech,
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
        meta: `Éliminé (${aState.eliminatedAt})`
      };
    }

    if (aState.finished) {
      return {
        score: aState.score,
        meta: `Terminé · ${aState.hits} dbl`
      };
    }

    const target = ms.targets[aState.targetIndex];
    const pct = darts > 0 ? Math.round((aState.hits / darts) * 100) : null;
    const metaParts = [target.label, `${aState.targetIndex + 1}/${ms.targets.length}`];
    if (pct !== null) metaParts.push(`${pct}%`);

    return {
      score: aState.score,
      meta: metaParts.join(' · ')
    };
  },

  renderExtraHud(match) {
    const ms = match.modeState;
    const actor = getActiveActor(match);
    if (!actor) return '';
    const aState = ms.actors[actor.id];
    const total = ms.targets.length;
    const idx = Math.min(aState.targetIndex, total - 1);
    const target = ms.targets[idx];
    const done = aState.finished ? total : aState.targetIndex;
    const pct = Math.min(100, Math.round((done / total) * 100));

    return (
      `<div style="display:flex;flex-direction:column;gap:5px;padding:6px 10px;border-radius:var(--radius-md);background:var(--bg-surface);border:1px solid var(--border);">` +
        `<div style="display:flex;align-items:center;justify-content:space-between;gap:8px;font-size:0.78rem;">` +
          `<span class="fw-bold">Vise <span style="color:var(--info);">${target.label}</span></span>` +
          `<span class="tabular text-muted"><strong style="color:var(--success);">+${target.value}</strong> / fl. · <strong style="color:var(--danger);">-${target.value}</strong> si 0/3</span>` +
        `</div>` +
        `<div style="height:4px;border-radius:999px;background:var(--bg-surface-3);overflow:hidden;">` +
          `<div style="height:100%;width:${pct}%;background:var(--info);transition:width 180ms ease;"></div>` +
        `</div>` +
      `</div>`
    );
  },

  getBoardState(match) {
    if (match.turn.locked) return {};
    const ms = match.modeState;
    const actor = getActiveActor(match);
    const aState = ms.actors[actor.id];
    if (aState.eliminated || aState.finished) return {};
    const target = ms.targets[aState.targetIndex];
    return target ? { suggested: [target.code] } : {};
  },

  getRankings(match) {
    const ms = match.modeState;
    const total = ms.targets.length;
    const rows = match.actors.map((actor) => {
      const st = ms.actors[actor.id];
      const pl = match.players.find((p) => p.id === actor.playerIds[0]);
      const darts = pl?.dartsThrown || 0;
      const pct = darts > 0 ? Math.round((st.hits / darts) * 100) : 0;
      return {
        actorId: actor.id,
        name: actor.name,
        emoji: actor.emoji,
        color: actor.color,
        eliminated: st.eliminated,
        finished: st.finished,
        targetIndex: st.targetIndex,
        scoreNum: st.score,
        hits: st.hits,
        score: String(st.score),
        detail: st.eliminated
          ? `Éliminé à ${st.eliminatedAt} · ${pct}%`
          : st.finished
            ? `Terminé · ${st.hits} doubles (${pct}%)`
            : `${st.targetIndex}/${total} · ${pct}%`
      };
    });

    rows.sort((a, b) => {
      if (a.eliminated !== b.eliminated) return a.eliminated ? 1 : -1;
      if (a.eliminated && b.eliminated && b.targetIndex !== a.targetIndex) {
        return b.targetIndex - a.targetIndex;
      }
      if (b.scoreNum !== a.scoreNum) return b.scoreNum - a.scoreNum;
      return b.hits - a.hits;
    });

    let rank = 1;
    return rows.map((row, i) => {
      if (i > 0) {
        const prev = rows[i - 1];
        const tied = row.eliminated === prev.eliminated &&
          (!row.eliminated || row.targetIndex === prev.targetIndex) &&
          row.scoreNum === prev.scoreNum;
        if (!tied) rank = i + 1;
      }
      return {
        actorId: row.actorId,
        rank,
        isWinner: rank === 1 && (match.actors.length > 1 || (!row.eliminated && row.finished)),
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
      score: aState.score ?? START_SCORE,
      hits: pStat.hits || 0,
      bestTurn: pStat.bestTurn || 0,
      turnsCleared: pStat.turnsCleared || 0,
      eliminated: Boolean(aState.eliminated),
      finished: Boolean(aState.finished),
      accuracy
    };
  },

  getPlayerStatBoxes(pl) {
    const m = pl.modeStats || {};
    return [
      { label: 'Fléchettes', value: String(pl.dartsThrown || 0) },
      { label: 'Doubles', value: String(m.hits || 0) },
      { label: 'Précision', value: `${m.accuracy || 0}%` },
      { label: 'Meilleur tour', value: m.bestTurn > 0 ? `+${m.bestTurn}` : '—' }
    ];
  }
};
