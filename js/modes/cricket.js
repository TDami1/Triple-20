/* ==========================================================================
   TRIPLE 20 — Mode Cricket (Standard, Cut-Throat, Sans points)
   ========================================================================== */

import { getActiveActor, getActivePlayer } from '../core/state.js';
import { getCricketMarkSVG, escapeHTML } from '../ui/visuals.js';

const TARGETS = [20, 19, 18, 17, 16, 15, 25];

const DEFAULT_OPTIONS = {
  variant: 'standard'
};

function getVariantLabel(variant) {
  if (variant === 'cutthroat') return 'Cut-Throat';
  if (variant === 'nopoints') return 'Sans points';
  return 'Standard';
}

function isTargetDead(match, target) {
  return match.actors.every((a) => (match.modeState.actors[a.id].marks[target] || 0) >= 3);
}

function countClosed(actorState) {
  return TARGETS.reduce((acc, t) => acc + ((actorState.marks[t] || 0) >= 3 ? 1 : 0), 0);
}

export const cricketMode = {
  id: 'cricket',
  name: 'Cricket',
  category: 'classic',
  available: true,
  shortDesc: 'Ferme 15 à 20 et la Bulle en 3 touches.',
  minPlayers: 1,
  maxPlayers: 8,
  supportsTeams: true,
  allowEarlyFinish: false,
  duration: '15–20 min',

  defaultOptions: { ...DEFAULT_OPTIONS },

  presets: [
    {
      id: 'cricket-std',
      label: 'Standard',
      sub: 'Points pour soi',
      options: { variant: 'standard' }
    },
    {
      id: 'cricket-ct',
      label: 'Cut-Throat',
      sub: 'Points aux autres',
      options: { variant: 'cutthroat' }
    },
    {
      id: 'cricket-np',
      label: 'Sans points',
      sub: 'Fermer tout',
      options: { variant: 'nopoints' }
    }
  ],

  optionSchema: [
    {
      key: 'variant',
      label: 'Variante',
      type: 'segmented',
      choices: [
        { value: 'standard', label: 'Standard' },
        { value: 'cutthroat', label: 'Cut-Throat' },
        { value: 'nopoints', label: 'Sans points' }
      ],
      help: [
        { value: 'standard', title: 'Standard', text: 'Les touches en trop après fermeture te rapportent des points.' },
        { value: 'cutthroat', title: 'Cut-Throat', text: 'Les points vont aux adversaires qui n’ont pas fermé. Le plus bas score gagne.' },
        { value: 'nopoints', title: 'Sans points', text: 'Aucun point compté : le premier qui ferme les 7 zones gagne.' }
      ],
      helpSchema: (val) => (val === 'cutthroat' ? 'cricket_cutthroat' : 'cricket_zones')
    }
  ],

  rules: {
    goal: 'Fermer les 7 zones (20, 19, 18, 17, 16, 15 et la Bulle) tout en ayant le meilleur score.',
    howTo: [
      'Il faut 3 marques pour fermer un numéro : un simple vaut 1 marque (/), un double vaut 2 (X), un triple vaut 3 (⊗).',
      'La bulle externe (25) vaut 1 marque et le centre (50) vaut 2 marques.',
      'Une fois un numéro fermé, chaque touche supplémentaire marque des points tant qu’au moins un adversaire ne l’a pas fermé.',
      'En Cut-Throat, ces points sont infligés aux adversaires ouverts : il faut garder le score le plus bas.'
    ],
    win: 'Tu gagnes dès que tes 7 zones sont fermées et que ton score est au moins égal au meilleur (ou au plus bas en Cut-Throat).',
    schema: 'cricket_zones'
  },

  initState(match) {
    const actors = {};
    for (const actor of match.actors) {
      const marks = {};
      for (const t of TARGETS) marks[t] = 0;
      actors[actor.id] = { marks, points: 0 };
    }

    const playerStats = {};
    for (const pl of match.players) {
      playerStats[pl.id] = {
        totalMarks: 0,
        turns: 0,
        bestTurnMarks: 0,
        pointsScored: 0
      };
    }

    return { actors, playerStats };
  },

  getOptionsSummary(options) {
    const opts = { ...DEFAULT_OPTIONS, ...(options || {}) };
    return `Variante ${getVariantLabel(opts.variant)}`;
  },

  getSubtitle(match) {
    return getVariantLabel(match.options.variant);
  },

  onDart(match, dart) {
    const ms = match.modeState;
    const actor = getActiveActor(match);
    const player = getActivePlayer(match);
    const aState = ms.actors[actor.id];
    const pStat = ms.playerStats[player.id];
    const variant = match.options.variant;

    if (match.turn.darts.length === 1) {
      match.turn.meta = { turnMarks: 0, turnPoints: 0, closedList: [] };
    }
    const meta = match.turn.meta;

    const target = dart.sector;
    if (!TARGETS.includes(target) || isTargetDead(match, target)) {
      return {
        pointsAdded: 0,
        slotClass: 'is-miss',
        slotLabel: dart.ring === 'miss' ? 'Miss' : (dart.label || dart.code)
      };
    }

    const mult = dart.multiplier;
    const before = aState.marks[target] || 0;
    const needed = Math.max(0, 3 - before);
    const closeMarks = Math.min(mult, needed);
    const overflow = mult - closeMarks;

    aState.marks[target] = before + closeMarks;
    const justClosed = before < 3 && aState.marks[target] >= 3;
    if (justClosed) {
      meta.closedList.push(target === 25 ? 'Bulle' : String(target));
    }

    let scoringMarks = 0;
    let ptsGained = 0;

    if (overflow > 0 && variant !== 'nopoints' && match.actors.length > 1) {
      const openOpponents = match.actors.filter(
        (a) => a.id !== actor.id && (ms.actors[a.id].marks[target] || 0) < 3
      );
      if (openOpponents.length > 0) {
        scoringMarks = overflow;
        const pts = overflow * target;
        ptsGained = pts;
        if (variant === 'standard') {
          aState.points += pts;
        } else if (variant === 'cutthroat') {
          for (const opp of openOpponents) {
            ms.actors[opp.id].points += pts;
          }
        }
        pStat.pointsScored += pts;
      }
    }

    const effectiveMarks = closeMarks + scoringMarks;
    pStat.totalMarks += effectiveMarks;
    meta.turnMarks += effectiveMarks;
    meta.turnPoints += ptsGained;

    let matchWon = false;
    if (countClosed(aState) === TARGETS.length) {
      if (match.actors.length === 1 || variant === 'nopoints') {
        matchWon = true;
      } else {
        const others = match.actors.filter((a) => a.id !== actor.id);
        if (variant === 'standard') {
          const maxOther = Math.max(...others.map((o) => ms.actors[o.id].points));
          matchWon = aState.points >= maxOther;
        } else if (variant === 'cutthroat') {
          const minOther = Math.min(...others.map((o) => ms.actors[o.id].points));
          matchWon = aState.points <= minOther;
        }
      }
    }

    if (matchWon) {
      return {
        pointsAdded: ptsGained,
        matchWon: true,
        lockTurn: true,
        sound: 'win',
        fx: { text: 'VICTOIRE !', variant: 'big' }
      };
    }

    if (effectiveMarks === 0) {
      return { pointsAdded: 0, slotClass: 'is-miss', slotLabel: dart.label || dart.code };
    }

    let fx = null;
    if (justClosed) {
      fx = { text: `${target === 25 ? 'BULLE' : target} FERMÉ !`, variant: 'triple' };
    } else if (ptsGained > 0) {
      fx = {
        text: variant === 'cutthroat' ? `+${ptsGained} ADV.` : `+${ptsGained}`,
        variant: mult === 3 ? 'triple' : mult === 2 ? 'double' : 'bull'
      };
    }

    return {
      pointsAdded: ptsGained,
      slotClass: mult === 3 ? 'is-triple' : mult === 2 ? 'is-double' : '',
      fx
    };
  },

  getTurnSummary(match) {
    const actor = getActiveActor(match);
    const aState = match.modeState.actors[actor.id];
    const meta = match.turn.meta || {};
    const marks = Number(meta.turnMarks) || 0;
    const pts = Number(meta.turnPoints) || 0;
    const closedList = meta.closedList || [];
    const closedCount = countClosed(aState);
    const noPts = match.options.variant === 'nopoints' || match.actors.length === 1;
    const isCT = match.options.variant === 'cutthroat';

    const totalLabel = pts > 0 ? `${marks}m · +${pts}` : `${marks}m`;
    const resultLabel = noPts ? `${closedCount}/7` : `${aState.points} pts · ${closedCount}/7`;
    const closedNote = closedList.length > 0
      ? `${closedList.join(', ')} fermé${closedList.length > 1 ? 's' : ''}`
      : '';

    let bannerText = 'Aucune marque';
    if (match.turn.matchWon) {
      bannerText = 'Victoire !';
    } else if (marks > 0) {
      const mWord = marks > 1 ? 'marques' : 'marque';
      const pPart = pts > 0 ? (isCT ? ` · +${pts} adv.` : ` · +${pts}`) : '';
      const cPart = closedNote ? ` · ${closedNote}` : '';
      bannerText = `${marks} ${mWord}${pPart}${cPart}`;
    }

    return {
      totalLabel,
      resultLabel,
      bannerText,
      bannerVariant: match.turn.matchWon ? 'win' : marks >= 5 ? 'big' : '',
      buttonTag: totalLabel,
      note: closedNote
    };
  },

  onTurnEnd(match) {
    const player = getActivePlayer(match);
    const pStat = match.modeState.playerStats[player.id];
    const meta = match.turn.meta || {};
    const marks = Number(meta.turnMarks) || 0;
    const pts = Number(meta.turnPoints) || 0;
    const closed = meta.closedList || [];

    pStat.turns += 1;
    pStat.bestTurnMarks = Math.max(pStat.bestTurnMarks, marks);

    const parts = [];
    if (closed.length > 0) {
      parts.push(`${closed.join(' et ')} fermé${closed.length > 1 ? 's' : ''}`);
    }
    if (pts > 0) {
      parts.push(
        match.options.variant === 'cutthroat'
          ? `${pts} points envoyés`
          : `${pts} points`
      );
    }
    if (parts.length === 0) {
      parts.push(marks > 0 ? `${marks} marque${marks > 1 ? 's' : ''}` : 'Aucune marque');
    }

    if (match.turn.matchWon) {
      return { matchFinished: true, speech: `${parts.join(', ')}, victoire !` };
    }

    return { speech: parts.join(', ') };
  },

  getActorDisplay(match, actor) {
    const aState = match.modeState.actors[actor.id];
    const closed = countClosed(aState);
    const noPts = match.options.variant === 'nopoints' || match.actors.length === 1;
    return {
      score: noPts ? `${closed}/7` : aState.points,
      meta: noPts ? 'zones fermées' : `${closed}/7 fermés`
    };
  },

  renderExtraHud(match) {
    const active = getActiveActor(match);
    if (!active) return '';
    const ms = match.modeState;
    const activeMarks = ms.actors[active.id].marks;
    const others = match.actors.filter((a) => a.id !== active.id);

    return (
      `<div class="cricket-bar" aria-label="Tableau Cricket">` +
        TARGETS.map((t) => {
          const m = activeMarks[t] || 0;
          const closed = m >= 3;
          const dead = isTargetDead(match, t);
          const lbl = t === 25 ? 'B' : String(t);

          const dots = others
            .map((opp) => {
              const om = ms.actors[opp.id].marks[t] || 0;
              if (om <= 0) return '';
              const opacity = om >= 3 ? '1' : om === 2 ? '0.6' : '0.32';
              return `<span class="cricket-cell__dot" style="background:${escapeHTML(opp.color)};opacity:${opacity};" title="${escapeHTML(opp.name)} : ${om}/3"></span>`;
            })
            .join('');

          return (
            `<div class="cricket-cell${closed ? ' is-closed' : ''}${dead ? ' is-dead' : ''}">` +
              `<span class="cricket-cell__num tabular">${lbl}</span>` +
              getCricketMarkSVG(m) +
              `<div class="cricket-cell__dots">${dots}</div>` +
            `</div>`
          );
        }).join('') +
      `</div>`
    );
  },

  getBoardState(match) {
    const dimmedSectors = [];
    const suggested = [];
    const active = getActiveActor(match);
    const activeMarks = active ? match.modeState.actors[active.id].marks : {};

    for (const t of TARGETS) {
      if (isTargetDead(match, t)) {
        dimmedSectors.push(t);
      } else if (!match.turn.locked && (activeMarks[t] || 0) < 3) {
        suggested.push(t === 25 ? 'ANY_BULL' : `SECTOR_${t}`);
      }
    }

    return { dimmedSectors, suggested };
  },

  getRankings(match) {
    const ms = match.modeState;
    const variant = match.options.variant;
    const rows = match.actors.map((actor) => {
      const st = ms.actors[actor.id];
      const closed = countClosed(st);
      return {
        actorId: actor.id,
        name: actor.name,
        emoji: actor.emoji,
        color: actor.color,
        closed,
        points: st.points,
        allClosed: closed === TARGETS.length
      };
    });

    rows.sort((a, b) => {
      if (variant === 'nopoints' || match.actors.length === 1) {
        return b.closed - a.closed;
      }
      if (a.allClosed !== b.allClosed) {
        const leader = a.allClosed ? a : b;
        const other = a.allClosed ? b : a;
        const leaderWins = variant === 'cutthroat' ? leader.points <= other.points : leader.points >= other.points;
        if (leaderWins) return a.allClosed ? -1 : 1;
      }
      if (variant === 'cutthroat') {
        if (a.points !== b.points) return a.points - b.points;
        return b.closed - a.closed;
      }
      if (b.points !== a.points) return b.points - a.points;
      return b.closed - a.closed;
    });

    let rank = 1;
    const noPts = variant === 'nopoints' || match.actors.length === 1;
    return rows.map((row, i) => {
      if (i > 0) {
        const prev = rows[i - 1];
        const tied = row.closed === prev.closed && (noPts || row.points === prev.points);
        if (!tied) rank = i + 1;
      }
      return {
        actorId: row.actorId,
        rank,
        isWinner: rank === 1,
        name: row.name,
        emoji: row.emoji,
        color: row.color,
        score: noPts ? `${row.closed}/7` : String(row.points),
        detail: `${row.closed}/7 fermés`
      };
    });
  },

  getPlayerMatchStats(match, player) {
    const pStat = match.modeState.playerStats[player.id] || {};
    const turns = Number(pStat.turns) || 0;
    const totalMarks = Number(pStat.totalMarks) || 0;
    const mpr = turns > 0
      ? totalMarks / turns
      : (player.dartsThrown > 0 ? (totalMarks / player.dartsThrown) * 3 : 0);
    return {
      totalMarks,
      turns,
      bestTurnMarks: pStat.bestTurnMarks || 0,
      points: pStat.pointsScored || 0,
      mpr: Number(mpr.toFixed(2))
    };
  }
};
