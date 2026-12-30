/* ==========================================================================
   TRIPLE 20 — Mode Champ de mines (Score en évitant les secteurs piégés)
   ========================================================================== */

import { getActiveActor, getActivePlayer, getActorForPlayer } from '../core/state.js';

const DEFAULT_OPTIONS = {
  rounds: 8,
  mineCount: 5,
  visibility: 'visible',
  penalty: 'minus25'
};

function pickMines(count) {
  const n = Math.min(15, Math.max(1, Number(count) || DEFAULT_OPTIONS.mineCount));
  const pool = Array.from({ length: 20 }, (_, i) => i + 1);
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  return pool.slice(0, n).sort((a, b) => a - b);
}

function getVisibilityLabel(vis) {
  if (vis === 'hidden') return 'Cachées';
  if (vis === 'shifting') return 'Mouvantes';
  return 'Visibles';
}

function getPenaltyLabel(pen) {
  if (pen === 'turn') return 'Volée à 0';
  if (pen === 'half') return 'Score ÷ 2';
  return '-25 pts';
}

function formatSigned(n) {
  return n > 0 ? `+${n}` : String(n);
}

export const minefieldMode = {
  id: 'minefield',
  name: 'Champ de mines',
  category: 'custom',
  available: true,
  shortDesc: 'Score un maximum en évitant les secteurs piégés.',
  minPlayers: 1,
  maxPlayers: 8,
  supportsTeams: true,
  allowEarlyFinish: false,
  duration: '10 min',

  defaultOptions: { ...DEFAULT_OPTIONS },

  optionSchema: [
    {
      key: 'rounds',
      label: 'Nombre de tours',
      type: 'segmented',
      choices: [
        { value: 6, label: '6' },
        { value: 8, label: '8' },
        { value: 10, label: '10' },
        { value: 12, label: '12' }
      ],
      help: 'Chaque joueur (ou équipe) lance ce nombre de volées de 3 fléchettes.'
    },
    {
      key: 'mineCount',
      label: 'Nombre de mines',
      type: 'segmented',
      choices: [
        { value: 3, label: '3' },
        { value: 5, label: '5' },
        { value: 8, label: '8' },
        { value: 10, label: '10' }
      ],
      help: 'Les mines sont tirées au sort parmi les secteurs 1 à 20. La Bulle est toujours sûre.'
    },
    {
      key: 'visibility',
      label: 'Visibilité',
      type: 'segmented',
      choices: [
        { value: 'visible', label: 'Visibles' },
        { value: 'hidden', label: 'Cachées' },
        { value: 'shifting', label: 'Mouvantes' }
      ],
      help: [
        { value: 'visible', title: 'Visibles', text: 'Les secteurs piégés sont affichés en rouge dès le début et ne bougent pas.' },
        { value: 'hidden', title: 'Cachées', text: 'Aucune mine n’est visible au départ. Dès qu’un joueur en touche une, elle reste révélée pour tout le monde.' },
        { value: 'shifting', title: 'Mouvantes', text: 'Visibles, mais les mines changent de position à chaque nouveau tour.' }
      ]
    },
    {
      key: 'penalty',
      label: 'Pénalité',
      type: 'segmented',
      choices: [
        { value: 'minus25', label: '-25 pts' },
        { value: 'turn', label: 'Volée à 0' },
        { value: 'half', label: 'Score ÷ 2' }
      ],
      help: [
        { value: 'minus25', title: '-25 pts', text: 'Retire 25 points à ton score (sans descendre sous 0). Tu continues ta volée.' },
        { value: 'turn', title: 'Volée à 0', text: 'Annule tous les points de la volée en cours et met fin immédiatement à ton tour.' },
        { value: 'half', title: 'Score ÷ 2', text: 'Divise ton score total par 2 (arrondi à l’inférieur). Tu continues ta volée.' }
      ]
    }
  ],

  rules: {
    goal: 'Cumuler le plus de points possible sans déclencher les secteurs piégés.',
    howTo: [
      'Des mines sont placées au hasard parmi les secteurs 1 à 20 (simple, double ou triple du secteur déclenche la mine).',
      'La Bulle (25 et 50) n’est jamais minée : c’est toujours un refuge sûr.',
      'Selon la variante, les mines sont visibles, cachées (révélées une fois touchées) ou déplacées à chaque nouveau tour.',
      'Toucher une mine applique la pénalité choisie (-25 pts, volée annulée ou score divisé par 2).'
    ],
    win: 'Le joueur ou l’équipe avec le plus haut score après le dernier tour remporte la partie.'
  },

  initState(match) {
    const totalRounds = Number(match.options.rounds) || DEFAULT_OPTIONS.rounds;
    const mineCount = Number(match.options.mineCount) || DEFAULT_OPTIONS.mineCount;
    const visibility = match.options.visibility || DEFAULT_OPTIONS.visibility;
    const penalty = match.options.penalty || DEFAULT_OPTIONS.penalty;
    const mines = pickMines(mineCount);
    const revealed = visibility === 'hidden' ? [] : [...mines];

    const actors = {};
    for (const actor of match.actors) {
      actors[actor.id] = {
        score: 0,
        minesHit: 0,
        pointsLost: 0
      };
    }

    const playerStats = {};
    for (const pl of match.players) {
      playerStats[pl.id] = {
        totalPoints: 0,
        bestTurn: 0,
        minesHit: 0,
        pointsLost: 0
      };
    }

    return {
      totalRounds,
      mineCount,
      visibility,
      penalty,
      mines,
      revealed,
      actors,
      playerStats
    };
  },

  getOptionsSummary(options) {
    const opts = { ...DEFAULT_OPTIONS, ...(options || {}) };
    return `${opts.rounds} tours · ${opts.mineCount} mines ${getVisibilityLabel(opts.visibility).toLowerCase()} · ${getPenaltyLabel(opts.penalty)}`;
  },

  getSubtitle(match) {
    const ms = match.modeState;
    const round = Math.min(match.round || 1, ms.totalRounds);
    return `Tour ${round}/${ms.totalRounds} · ${getPenaltyLabel(ms.penalty)}`;
  },

  onDart(match, dart) {
    const ms = match.modeState;
    const actor = getActiveActor(match);
    const player = getActivePlayer(match);
    const aState = ms.actors[actor.id];
    const pStat = ms.playerStats[player.id];

    if (match.turn.darts.length === 1) {
      match.turn.meta = {
        startScore: aState.score,
        startTotalPoints: pStat.totalPoints,
        turnPoints: 0,
        netDelta: 0,
        turnMines: 0,
        turnLost: 0,
        turnBusted: false,
        newlyRevealed: []
      };
    }
    const meta = match.turn.meta;

    // Vérifie si le secteur est miné (1 à 20 uniquement)
    const isMine = dart.ring !== 'miss' && dart.sector >= 1 && dart.sector <= 20 && ms.mines.includes(dart.sector);

    if (isMine) {
      if (ms.visibility === 'hidden' && !ms.revealed.includes(dart.sector)) {
        ms.revealed.push(dart.sector);
        ms.revealed.sort((a, b) => a - b);
        meta.newlyRevealed.push(dart.sector);
      }

      aState.minesHit += 1;
      pStat.minesHit += 1;
      meta.turnMines += 1;

      if (ms.penalty === 'turn') {
        const lost = meta.turnPoints;
        aState.score = meta.startScore;
        pStat.totalPoints = meta.startTotalPoints;
        aState.pointsLost += lost;
        pStat.pointsLost += lost;
        meta.turnPoints = 0;
        meta.netDelta = 0;
        meta.turnLost += lost;
        meta.turnBusted = true;

        return {
          pointsAdded: 0,
          bust: true,
          lockTurn: true,
          slotClass: 'is-bust',
          slotLabel: '💥',
          sound: 'bust',
          fx: { text: lost > 0 ? `BOOM ! -${lost}` : 'BOOM !', variant: 'bust' }
        };
      }

      const before = aState.score;
      const after = ms.penalty === 'half'
        ? Math.floor(before / 2)
        : Math.max(0, before - 25);
      const lost = before - after;

      aState.score = after;
      aState.pointsLost += lost;
      pStat.pointsLost += lost;
      meta.netDelta -= lost;
      meta.turnLost += lost;

      const fxText = ms.penalty === 'half'
        ? (lost > 0 ? 'BOOM ! ÷ 2' : 'BOOM !')
        : (lost > 0 ? `BOOM ! -${lost}` : 'BOOM !');

      return {
        pointsAdded: -lost,
        slotClass: 'is-bust',
        slotLabel: '💥',
        sound: 'bust',
        fx: { text: fxText, variant: 'bust' }
      };
    }

    // Secteur sûr
    const pts = dart.score;
    aState.score += pts;
    pStat.totalPoints += pts;
    meta.turnPoints += pts;
    meta.netDelta += pts;

    if (match.turn.darts.length === 3 && meta.turnMines === 0) {
      if (meta.turnPoints === 180) {
        return { pointsAdded: pts, sound: 'max180', fx: { text: '180 !', variant: 'big' } };
      }
      if (meta.turnPoints >= 140) {
        return { pointsAdded: pts, sound: 'ton', fx: { text: `${meta.turnPoints} !`, variant: 'big' } };
      }
      if (meta.turnPoints >= 100) {
        return { pointsAdded: pts, sound: 'ton', fx: { text: `${meta.turnPoints} !`, variant: 'triple' } };
      }
    }

    return { pointsAdded: pts };
  },

  getTurnSummary(match) {
    const actor = getActiveActor(match);
    const aState = match.modeState.actors[actor.id];
    const meta = match.turn.meta || {};
    const net = Number(meta.netDelta) || 0;
    const mines = Number(meta.turnMines) || 0;
    const lost = Number(meta.turnLost) || 0;

    if (meta.turnBusted) {
      return {
        totalLabel: '💥 0',
        resultLabel: `→ ${aState.score}`,
        bannerText: lost > 0 ? `💥 Volée annulée (-${lost})` : '💥 Volée annulée',
        bannerVariant: 'bust',
        buttonTag: '💥 0',
        note: 'Mine'
      };
    }

    const totalLabel = formatSigned(net);

    if (mines > 0) {
      const mTag = mines > 1 ? `×${mines}` : '';
      return {
        totalLabel,
        resultLabel: `→ ${aState.score}`,
        bannerText: `💥${mTag} · ${totalLabel} pt${Math.abs(net) > 1 ? 's' : ''}`,
        bannerVariant: net < 0 ? 'bust' : '',
        buttonTag: `💥 ${totalLabel}`,
        note: mines > 1 ? `${mines} mines` : 'Mine'
      };
    }

    return {
      totalLabel: net > 0 ? `+${net}` : '0',
      resultLabel: `→ ${aState.score}`,
      bannerText: net === 180 ? 'Volée : 180 !' : `Volée : ${net > 0 ? `+${net}` : '0'}`,
      bannerVariant: net >= 100 ? 'big' : '',
      buttonTag: net > 0 ? `+${net}` : '0',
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
    const net = Number(meta.netDelta) || 0;
    const mines = Number(meta.turnMines) || 0;

    if (!meta.turnBusted && net > pStat.bestTurn) {
      pStat.bestTurn = net;
    }

    const isLastActor = match.activeActorIndex === match.actors.length - 1;
    const isLastTurn = isLastActor && match.round >= ms.totalRounds;

    let toast = null;
    if (!isLastTurn && isLastActor && ms.visibility === 'shifting') {
      ms.mines = pickMines(ms.mineCount);
      ms.revealed = [...ms.mines];
      toast = '💣 Les mines ont bougé !';
    } else if ((meta.newlyRevealed || []).length > 0 && !isLastTurn) {
      const nums = meta.newlyRevealed.join(', ');
      toast = `💣 Mine révélée sur le ${nums}`;
    }

    let speech = '';
    if (meta.turnBusted) {
      speech = `Mine ! Volée annulée, total ${aState.score}`;
    } else if (mines > 0) {
      speech = `Mine touchée ! Total ${aState.score}`;
    } else {
      speech = `${net} point${net > 1 ? 's' : ''}, total ${aState.score}`;
    }

    return { speech, toast, matchFinished: isLastTurn };
  },

  getActorDisplay(match, actor) {
    const aState = match.modeState.actors[actor.id];
    let darts = 0;
    for (const pid of actor.playerIds) {
      const pl = match.players.find((p) => p.id === pid);
      if (pl) darts += pl.dartsThrown;
    }
    const avg3 = darts > 0 ? ((aState.score / darts) * 3).toFixed(1) : '0.0';
    const metaParts = [`Moy. ${avg3}`];
    if (aState.minesHit > 0) metaParts.push(`💥 ×${aState.minesHit}`);
    return {
      score: aState.score,
      meta: metaParts.join(' · ')
    };
  },

  renderExtraHud(match) {
    const ms = match.modeState;
    const round = Math.min(match.round || 1, ms.totalRounds);
    const pct = Math.min(100, Math.round((round / ms.totalRounds) * 100));
    const shown = ms.visibility === 'hidden' ? ms.revealed : ms.mines;
    const hiddenLeft = ms.visibility === 'hidden' ? Math.max(0, ms.mineCount - ms.revealed.length) : 0;

    const mineChips = shown.map((n) =>
      `<span class="tabular" style="padding:1px 7px;border-radius:999px;background:var(--danger-soft);border:1px solid color-mix(in srgb, var(--danger) 55%, transparent);color:var(--danger);font-size:0.72rem;font-weight:800;">${n}</span>`
    ).join('');

    const hiddenChip = hiddenLeft > 0
      ? `<span class="tabular" style="padding:1px 8px;border-radius:999px;background:var(--bg-surface-2);border:1px dashed var(--border-strong);color:var(--text-muted);font-size:0.7rem;font-weight:700;">${hiddenLeft} cachée${hiddenLeft > 1 ? 's' : ''}</span>`
      : '';

    const rightTag = ms.visibility === 'shifting'
      ? `Bougent · ${getPenaltyLabel(ms.penalty)}`
      : getPenaltyLabel(ms.penalty);

    return (
      `<div style="display:flex;flex-direction:column;gap:5px;padding:6px 10px;border-radius:var(--radius-md);background:var(--bg-surface);border:1px solid var(--border);">` +
        `<div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;">` +
          `<div style="display:flex;align-items:center;gap:4px;flex-wrap:wrap;">` +
            `<span class="text-xs fw-bold" style="margin-right:2px;">💣</span>` +
            mineChips +
            hiddenChip +
          `</div>` +
          `<span class="text-xs text-muted fw-bold tabular" style="flex-shrink:0;">${rightTag}</span>` +
        `</div>` +
        `<div style="height:4px;border-radius:999px;background:var(--bg-surface-3);overflow:hidden;">` +
          `<div style="height:100%;width:${pct}%;background:var(--danger);transition:width 180ms ease;"></div>` +
        `</div>` +
      `</div>`
    );
  },

  getBoardState(match) {
    const ms = match.modeState;
    return { mines: ms.visibility === 'hidden' ? ms.revealed : ms.mines };
  },

  getRankings(match) {
    const ms = match.modeState;
    const rows = match.actors.map((actor) => {
      const st = ms.actors[actor.id];
      const mineText = st.minesHit === 0
        ? '0 mine'
        : `${st.minesHit} mine${st.minesHit > 1 ? 's' : ''}`;
      return {
        actorId: actor.id,
        name: actor.name,
        emoji: actor.emoji,
        color: actor.color,
        scoreNum: st.score,
        minesHit: st.minesHit,
        score: String(st.score),
        detail: `${mineText}${st.pointsLost > 0 ? ` · -${st.pointsLost} pts` : ''}`
      };
    });

    rows.sort((a, b) => {
      if (b.scoreNum !== a.scoreNum) return b.scoreNum - a.scoreNum;
      return a.minesHit - b.minesHit;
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
      totalPoints: pStat.totalPoints || 0,
      bestTurn: pStat.bestTurn || 0,
      minesHit: pStat.minesHit || 0,
      pointsLost: pStat.pointsLost || 0
    };
  },

  getPlayerStatBoxes(pl) {
    const m = pl.modeStats || {};
    return [
      { label: 'Fléchettes', value: String(pl.dartsThrown || 0) },
      { label: 'Meilleure volée', value: String(m.bestTurn || 0) },
      { label: 'Mines touchées', value: String(m.minesHit || 0) },
      { label: 'Points perdus', value: m.pointsLost > 0 ? `-${m.pointsLost}` : '0' }
    ];
  }
};
