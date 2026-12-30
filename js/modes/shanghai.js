/* ==========================================================================
   TRIPLE 20 — Mode Shanghai (Un numéro par tour · S + D + T = KO)
   ========================================================================== */

import { getActiveActor, getActivePlayer } from '../core/state.js';

const DEFAULT_OPTIONS = {
  rounds: 7,
  instantWin: true
};

function getTotalRounds(options) {
  return Number(options?.rounds) || DEFAULT_OPTIONS.rounds;
}

function getCurrentTarget(match) {
  return Math.min(match.round || 1, getTotalRounds(match.options));
}

export const shanghaiMode = {
  id: 'shanghai',
  name: 'Shanghai',
  category: 'fun',
  available: true,
  shortDesc: 'Un numéro par tour. Simple + Double + Triple = KO.',
  minPlayers: 1,
  maxPlayers: 8,
  supportsTeams: false,
  allowEarlyFinish: false,
  duration: '10 min',

  defaultOptions: { ...DEFAULT_OPTIONS },

  optionSchema: [
    {
      key: 'rounds',
      label: 'Nombre de tours',
      type: 'segmented',
      choices: [
        { value: 7, label: '7 (1→7)' },
        { value: 10, label: '10 (1→10)' },
        { value: 20, label: '20 (1→20)' }
      ],
      help: [
        { value: 7, title: '7 tours (classique)', text: 'Du 1 au 7 — rapide et nerveux.' },
        { value: 10, title: '10 tours', text: 'Du 1 au 10 — format intermédiaire.' },
        { value: 20, title: '20 tours', text: 'Toute la cible du 1 au 20 — gros scores à la fin.' }
      ]
    },
    {
      key: 'instantWin',
      label: 'Victoire immédiate (KO)',
      type: 'switch',
      help: [
        { value: true, title: 'Oui (officiel)', text: 'Un Shanghai (Simple + Double + Triple du numéro) te fait gagner sur-le-champ.' },
        { value: false, title: 'Non', text: 'Le Shanghai est salué mais la partie continue jusqu’au dernier tour.' }
      ]
    }
  ],

  rules: {
    goal: 'Marquer le plus de points à la fin des tours — ou réussir un Shanghai pour gagner immédiatement.',
    howTo: [
      'Au tour 1, seul le 1 compte ; au tour 2, seul le 2, et ainsi de suite.',
      'Simple, double et triple du numéro du tour rapportent leur valeur habituelle (toutes les autres zones valent 0).',
      'Toucher un Simple, un Double et un Triple du numéro dans la même volée (peu importe l’ordre) déclenche un « Shanghai ».'
    ],
    win: 'Victoire immédiate sur un Shanghai (si l’option KO est activée), sinon le plus haut score après le dernier tour.'
  },

  initState(match) {
    const actors = {};
    for (const actor of match.actors) {
      actors[actor.id] = {
        score: 0,
        hits: 0,
        shanghais: 0,
        shanghaiWin: false,
        shanghaiRound: null
      };
    }

    const playerStats = {};
    for (const pl of match.players) {
      playerStats[pl.id] = {
        totalPoints: 0,
        hits: 0,
        bestTurn: 0,
        shanghais: 0
      };
    }

    return { actors, playerStats };
  },

  getOptionsSummary(options) {
    const rounds = getTotalRounds(options);
    const instant = options?.instantWin !== false;
    return `1 → ${rounds} · ${instant ? 'KO actif' : 'Sans KO'}`;
  },

  getSubtitle(match) {
    const total = getTotalRounds(match.options);
    const target = getCurrentTarget(match);
    return `Cible ${target} · Tour ${target}/${total}`;
  },

  onDart(match, dart) {
    const ms = match.modeState;
    const actor = getActiveActor(match);
    const player = getActivePlayer(match);
    const aState = ms.actors[actor.id];
    const pStat = ms.playerStats[player.id];
    const target = getCurrentTarget(match);

    if (match.turn.darts.length === 1) {
      match.turn.meta = {
        target,
        turnPoints: 0,
        turnHits: 0,
        hitRings: { 1: false, 2: false, 3: false },
        isShanghai: false
      };
    }
    const meta = match.turn.meta;

    if (dart.sector !== target) {
      return {
        pointsAdded: 0,
        slotClass: 'is-miss',
        slotLabel: dart.ring === 'miss' ? 'Miss' : (dart.label || dart.code),
        fx: { text: dart.ring === 'miss' ? 'Miss' : '0', variant: 'miss' }
      };
    }

    const pts = dart.score;
    aState.score += pts;
    aState.hits += 1;
    pStat.totalPoints += pts;
    pStat.hits += 1;
    meta.turnPoints += pts;
    meta.turnHits += 1;
    if (dart.multiplier >= 1 && dart.multiplier <= 3) {
      meta.hitRings[dart.multiplier] = true;
    }

    const slotClass = dart.multiplier === 3 ? 'is-triple' : dart.multiplier === 2 ? 'is-double' : '';
    const isShanghai = Boolean(meta.hitRings[1] && meta.hitRings[2] && meta.hitRings[3]);

    if (isShanghai) {
      meta.isShanghai = true;
      aState.shanghais += 1;
      pStat.shanghais += 1;

      if (match.options.instantWin !== false) {
        aState.shanghaiWin = true;
        aState.shanghaiRound = target;
        return {
          pointsAdded: pts,
          slotClass,
          matchWon: true,
          lockTurn: true,
          sound: 'win',
          fx: { text: 'SHANGHAI !', variant: 'big' }
        };
      }

      return {
        pointsAdded: pts,
        slotClass,
        sound: 'max180',
        fx: { text: 'SHANGHAI !', variant: 'big' }
      };
    }

    if (match.turn.darts.length === 3 && meta.turnPoints >= 100) {
      return {
        pointsAdded: pts,
        slotClass,
        sound: 'ton',
        fx: { text: `${meta.turnPoints} !`, variant: 'big' }
      };
    }

    const fx = dart.multiplier === 3
      ? { text: `T${target} · +${pts}`, variant: 'triple' }
      : dart.multiplier === 2
        ? { text: `D${target} · +${pts}`, variant: 'double' }
        : { text: `+${pts}`, variant: 'single' };

    return { pointsAdded: pts, slotClass, fx };
  },

  getTurnSummary(match) {
    const actor = getActiveActor(match);
    const aState = match.modeState.actors[actor.id];
    const meta = match.turn.meta || {};
    const pts = Number(meta.turnPoints) || 0;
    const hits = Number(meta.turnHits) || 0;
    const target = meta.target || getCurrentTarget(match);

    if (meta.isShanghai) {
      const ko = Boolean(match.turn.matchWon);
      return {
        totalLabel: `+${pts}`,
        resultLabel: ko ? 'KO' : `→ ${aState.score}`,
        bannerText: ko
          ? `SHANGHAI sur le ${target} · Victoire KO !`
          : `SHANGHAI sur le ${target} · +${pts} !`,
        bannerVariant: ko ? 'win' : 'big',
        buttonTag: ko ? 'KO' : `+${pts}`,
        note: `Shanghai (${target})`
      };
    }

    return {
      totalLabel: pts > 0 ? `+${pts}` : '0',
      resultLabel: `→ ${aState.score}`,
      bannerText: pts > 0 ? `Volée : +${pts} (${hits}/3 sur ${target})` : `0 point sur le ${target}`,
      bannerVariant: hits === 3 || pts >= 100 ? 'big' : '',
      buttonTag: pts > 0 ? `+${pts}` : '0',
      note: `Cible ${target}`
    };
  },

  onTurnEnd(match) {
    const ms = match.modeState;
    const actor = getActiveActor(match);
    const player = getActivePlayer(match);
    const aState = ms.actors[actor.id];
    const pStat = ms.playerStats[player.id];
    const meta = match.turn.meta || {};
    const pts = Number(meta.turnPoints) || 0;

    if (pts > pStat.bestTurn) pStat.bestTurn = pts;

    if (match.turn.matchWon) {
      return {
        matchFinished: true,
        speech: `Shanghai ! Victoire immédiate !`
      };
    }

    const totalRounds = getTotalRounds(match.options);
    const isLastTurn = match.activeActorIndex === match.actors.length - 1 && match.round >= totalRounds;
    const speech = meta.isShanghai
      ? `Shanghai ! Plus ${pts}, total ${aState.score}`
      : pts > 0
        ? `Plus ${pts}, total ${aState.score}`
        : `Zéro, total ${aState.score}`;

    return { speech, matchFinished: isLastTurn };
  },

  getActorDisplay(match, actor) {
    const aState = match.modeState.actors[actor.id];
    const pl = match.players.find((p) => p.id === actor.playerIds[0]);
    const darts = pl?.dartsThrown || 0;
    const avg3 = darts > 0 ? ((aState.score / darts) * 3).toFixed(1) : '0.0';
    const metaParts = [`Moy. ${avg3}`];
    if (aState.shanghais > 0) metaParts.push(`SH ×${aState.shanghais}`);
    return {
      score: aState.score,
      meta: metaParts.join(' · ')
    };
  },

  renderExtraHud(match) {
    const total = getTotalRounds(match.options);
    const target = getCurrentTarget(match);
    const pct = Math.min(100, Math.round((target / total) * 100));
    const hitRings = match.turn.meta?.hitRings || { 1: false, 2: false, 3: false };

    const pills = [
      { mult: 1, label: String(target), color: 'var(--accent)' },
      { mult: 2, label: `D${target}`, color: 'var(--info)' },
      { mult: 3, label: `T${target}`, color: 'var(--warning)' }
    ].map((item) => {
      const done = Boolean(hitRings[item.mult]);
      const style = done
        ? `padding:2px 9px;border-radius:999px;background:${item.color};color:#fff;font-weight:800;font-size:0.74rem;`
        : 'padding:2px 9px;border-radius:999px;background:var(--bg-surface-2);color:var(--text-muted);font-weight:700;font-size:0.74rem;border:1px solid var(--border);';
      return `<span class="tabular" style="${style}">${item.label}</span>`;
    }).join('');

    return (
      `<div style="display:flex;flex-direction:column;gap:5px;padding:6px 10px;border-radius:var(--radius-md);background:var(--bg-surface);border:1px solid var(--border);">` +
        `<div style="display:flex;align-items:center;justify-content:space-between;gap:8px;">` +
          `<span class="text-xs fw-bold">Vise le <span style="color:var(--accent);">${target}</span></span>` +
          `<div style="display:flex;align-items:center;gap:5px;">${pills}</div>` +
        `</div>` +
        `<div style="height:4px;border-radius:999px;background:var(--bg-surface-3);overflow:hidden;">` +
          `<div style="height:100%;width:${pct}%;background:var(--warning);transition:width 180ms ease;"></div>` +
        `</div>` +
      `</div>`
    );
  },

  getBoardState(match) {
    if (match.turn.locked) return {};
    return { suggested: [`SECTOR_${getCurrentTarget(match)}`] };
  },

  getRankings(match) {
    const ms = match.modeState;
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
        shanghaiWin: st.shanghaiWin,
        scoreNum: st.score,
        hits: st.hits,
        score: st.shanghaiWin ? 'KO' : String(st.score),
        detail: st.shanghaiWin
          ? `Shanghai sur le ${st.shanghaiRound} · ${st.score} pts`
          : `${st.hits} touche${st.hits > 1 ? 's' : ''} · ${pct}%${st.shanghais > 0 ? ` · ${st.shanghais} SH` : ''}`
      };
    });

    rows.sort((a, b) => {
      if (a.shanghaiWin !== b.shanghaiWin) return a.shanghaiWin ? -1 : 1;
      if (b.scoreNum !== a.scoreNum) return b.scoreNum - a.scoreNum;
      return b.hits - a.hits;
    });

    let rank = 1;
    return rows.map((row, i) => {
      if (i > 0) {
        const prev = rows[i - 1];
        const tied = row.shanghaiWin === prev.shanghaiWin && row.scoreNum === prev.scoreNum;
        if (!tied) rank = i + 1;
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
    const pStat = match.modeState.playerStats[player.id] || {};
    const accuracy = player.dartsThrown > 0 ? Math.round((pStat.hits / player.dartsThrown) * 100) : 0;
    return {
      score: pStat.totalPoints || 0,
      hits: pStat.hits || 0,
      bestTurn: pStat.bestTurn || 0,
      shanghais: pStat.shanghais || 0,
      accuracy
    };
  },

  getPlayerStatBoxes(pl) {
    const m = pl.modeStats || {};
    return [
      { label: 'Fléchettes', value: String(pl.dartsThrown || 0) },
      { label: 'Touches', value: `${m.hits || 0} (${m.accuracy || 0}%)` },
      { label: 'Meilleure volée', value: String(m.bestTurn || 0) },
      { label: 'Shanghais', value: String(m.shanghais || 0) }
    ];
  }
};
