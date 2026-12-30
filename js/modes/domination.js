/* ==========================================================================
   TRIPLE 20 — Mode Domination (Capture & colorie les secteurs de la cible)
   ========================================================================== */

import { getActiveActor, getActivePlayer, getActorForPlayer } from '../core/state.js';
import { escapeHTML } from '../ui/visuals.js';

const SECTORS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 25];
const TOTAL_SECTORS = SECTORS.length;
const MAJORITY = Math.floor(TOTAL_SECTORS / 2) + 1;

const DEFAULT_OPTIONS = {
  rounds: 8,
  stealRule: 'higher'
};

function getStealRuleLabel(rule) {
  if (rule === 'always') return 'Libre';
  if (rule === 'hits') return 'Usure';
  return 'Force';
}

function getMaxLevel(sector, stealRule) {
  if (stealRule === 'always') return 1;
  if (stealRule === 'higher') return sector === 25 ? 2 : 3;
  return 3; // 'hits'
}

function isCellLocked(cell, sector, stealRule) {
  return stealRule === 'higher' && cell.owner !== null && cell.level >= getMaxLevel(sector, stealRule);
}

function formatSectorShort(sector) {
  return sector === 25 ? 'B' : String(sector);
}

function formatSectorLong(sector) {
  return sector === 25 ? 'Bulle' : String(sector);
}

function countOwned(board, actorId) {
  let n = 0;
  for (const s of SECTORS) {
    if (board[s]?.owner === actorId) n += 1;
  }
  return n;
}

function countFree(board) {
  let n = 0;
  for (const s of SECTORS) {
    if (!board[s] || board[s].owner === null) n += 1;
  }
  return n;
}

function countLocked(board, actorId, stealRule) {
  if (stealRule !== 'higher') return 0;
  let n = 0;
  for (const s of SECTORS) {
    const cell = board[s];
    if (cell && cell.owner === actorId && isCellLocked(cell, s, stealRule)) n += 1;
  }
  return n;
}

function isAllLocked(board, stealRule) {
  if (stealRule !== 'higher') return false;
  return SECTORS.every((s) => isCellLocked(board[s], s, stealRule));
}

function sumPower(board, actorId) {
  let total = 0;
  for (const s of SECTORS) {
    const cell = board[s];
    if (cell && cell.owner === actorId) total += cell.level || 0;
  }
  return total;
}

function getLeaderInfo(match) {
  const board = match.modeState.board;
  let bestCount = -1;
  let leaders = [];
  for (const a of match.actors) {
    const c = countOwned(board, a.id);
    if (c > bestCount) {
      bestCount = c;
      leaders = [a];
    } else if (c === bestCount) {
      leaders.push(a);
    }
  }
  return { bestCount, leaders };
}

export const dominationMode = {
  id: 'domination',
  name: 'Domination',
  category: 'custom',
  available: true,
  shortDesc: 'Capture et colorie les secteurs de la cible.',
  minPlayers: 2,
  maxPlayers: 8,
  supportsTeams: true,
  allowEarlyFinish: false,
  duration: '10–15 min',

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
      help: 'Chaque joueur (ou équipe) joue ce nombre de volées de 3 fléchettes.'
    },
    {
      key: 'stealRule',
      label: 'Règle de capture',
      type: 'segmented',
      choices: [
        { value: 'always', label: 'Libre' },
        { value: 'higher', label: 'Force' },
        { value: 'hits', label: 'Usure' }
      ],
      help: [
        { value: 'always', title: 'Libre', text: 'Chaque touche capture ou vole immédiatement le secteur, quel que soit l’anneau.' },
        { value: 'higher', title: 'Force (×1/×2/×3)', text: 'Pour voler, il faut un multiplicateur strictement supérieur. Tu peux renforcer tes propres zones. Un Triple (ou 50 pour la Bulle) verrouille la zone.' },
        { value: 'hits', title: 'Usure (défense)', text: 'Simple = 1, Double = 2, Triple = 3 (max 3). Toucher une zone adverse réduit sa défense ; le surplus la capture.' }
      ]
    }
  ],

  rules: {
    goal: 'Contrôler le plus grand nombre de secteurs (1 à 20 + la Bulle, soit 21 zones) à la fin des tours.',
    howTo: [
      'Touche un secteur libre pour le capturer : il prend directement ta couleur sur la cible.',
      'Selon la règle choisie, tu peux voler une zone adverse librement, en posant un multiplicateur supérieur (Force) ou en réduisant sa défense à zéro (Usure).',
      'En mode Force, un Triple (ou le centre 50 pour la Bulle) verrouille définitivement la zone. Si un camp verrouille 11 zones ou plus, il gagne immédiatement.'
    ],
    win: 'Le joueur ou l’équipe qui possède le plus de territoires à la fin du dernier tour remporte la partie.'
  },

  initState(match) {
    const totalRounds = Number(match.options.rounds) || DEFAULT_OPTIONS.rounds;
    const stealRule = match.options.stealRule || DEFAULT_OPTIONS.stealRule;

    const board = {};
    for (const s of SECTORS) {
      board[s] = { owner: null, level: 0 };
    }

    const actors = {};
    for (const actor of match.actors) {
      actors[actor.id] = { captures: 0, steals: 0, upgrades: 0 };
    }

    const playerStats = {};
    for (const pl of match.players) {
      playerStats[pl.id] = { captures: 0, steals: 0, upgrades: 0, bestTurnTaken: 0 };
    }

    return {
      board,
      totalRounds,
      stealRule,
      endedByLock: false,
      actors,
      playerStats
    };
  },

  getOptionsSummary(options) {
    const opts = { ...DEFAULT_OPTIONS, ...(options || {}) };
    return `${opts.rounds} tours · ${getStealRuleLabel(opts.stealRule)}`;
  },

  getSubtitle(match) {
    const ms = match.modeState;
    const round = Math.min(match.round || 1, ms.totalRounds);
    return `Tour ${round}/${ms.totalRounds} · ${getStealRuleLabel(ms.stealRule)}`;
  },

  onDart(match, dart) {
    const ms = match.modeState;
    const actor = getActiveActor(match);
    const player = getActivePlayer(match);
    const aState = ms.actors[actor.id];
    const pStat = ms.playerStats[player.id];
    const rule = ms.stealRule;

    if (match.turn.darts.length === 1) {
      match.turn.meta = {
        turnCaptures: 0,
        turnSteals: 0,
        turnUpgrades: 0,
        turnDamages: 0,
        turnFreed: 0,
        endedByLock: false
      };
    }
    const meta = match.turn.meta;

    if (dart.ring === 'miss' || !ms.board[dart.sector]) {
      return {
        pointsAdded: 0,
        slotClass: 'is-miss',
        slotLabel: 'Miss',
        fx: { text: 'Miss', variant: 'miss' }
      };
    }

    const sector = dart.sector;
    const cell = ms.board[sector];
    const mult = Math.max(1, dart.multiplier);
    const maxLvl = getMaxLevel(sector, rule);
    const secLbl = formatSectorLong(sector);
    const slotBase = sector === 25 ? (mult === 2 ? '50' : '25') : (dart.label || dart.code);
    const prevOwner = cell.owner;

    let action = 'none';
    let justLocked = false;
    let delta = 0;

    if (rule === 'always') {
      if (prevOwner === actor.id) {
        return {
          pointsAdded: 0,
          slotClass: 'is-miss',
          slotLabel: slotBase,
          fx: { text: 'Déjà à toi', variant: 'miss' }
        };
      }
      cell.owner = actor.id;
      cell.level = 1;
      action = prevOwner === null ? 'capture' : 'steal';
    } else if (rule === 'higher') {
      if (prevOwner === null) {
        cell.owner = actor.id;
        cell.level = Math.min(maxLvl, mult);
        justLocked = cell.level >= maxLvl;
        action = 'capture';
      } else if (prevOwner === actor.id) {
        if (mult > cell.level) {
          cell.level = Math.min(maxLvl, mult);
          justLocked = cell.level >= maxLvl;
          action = 'upgrade';
        } else {
          return {
            pointsAdded: 0,
            slotClass: 'is-miss',
            slotLabel: slotBase,
            fx: { text: cell.level >= maxLvl ? 'Verrouillé' : 'Déjà à toi', variant: 'miss' }
          };
        }
      } else {
        if (mult > cell.level) {
          cell.owner = actor.id;
          cell.level = Math.min(maxLvl, mult);
          justLocked = cell.level >= maxLvl;
          action = 'steal';
        } else {
          return {
            pointsAdded: 0,
            slotClass: 'is-miss',
            slotLabel: slotBase,
            fx: { text: cell.level >= maxLvl ? 'Verrouillé' : 'Trop faible', variant: 'miss' }
          };
        }
      }
    } else {
      // 'hits' (Usure)
      if (prevOwner === null) {
        cell.owner = actor.id;
        cell.level = Math.min(maxLvl, mult);
        action = 'capture';
      } else if (prevOwner === actor.id) {
        if (cell.level < maxLvl) {
          const next = Math.min(maxLvl, cell.level + mult);
          delta = next - cell.level;
          cell.level = next;
          action = 'upgrade';
        } else {
          return {
            pointsAdded: 0,
            slotClass: 'is-miss',
            slotLabel: slotBase,
            fx: { text: 'Max (3/3)', variant: 'miss' }
          };
        }
      } else {
        if (mult < cell.level) {
          cell.level -= mult;
          delta = mult;
          action = 'damage';
        } else if (mult === cell.level) {
          cell.owner = null;
          cell.level = 0;
          action = 'freed';
        } else {
          cell.owner = actor.id;
          cell.level = Math.min(maxLvl, mult - cell.level);
          action = 'steal';
        }
      }
    }

    if (action === 'capture') {
      aState.captures += 1;
      pStat.captures += 1;
      meta.turnCaptures += 1;
    } else if (action === 'steal') {
      aState.steals += 1;
      pStat.steals += 1;
      meta.turnSteals += 1;
    } else if (action === 'upgrade') {
      aState.upgrades += 1;
      pStat.upgrades += 1;
      meta.turnUpgrades += 1;
    } else if (action === 'damage') {
      meta.turnDamages += delta;
    } else if (action === 'freed') {
      meta.turnFreed += 1;
    }

    const pointsAdded = action === 'capture' || action === 'steal' ? 1 : 0;

    // Vérifie une victoire/clôture mathématique par verrouillage en mode Force
    if (justLocked) {
      const actorLocked = countLocked(ms.board, actor.id, rule);
      if (actorLocked >= MAJORITY || isAllLocked(ms.board, rule)) {
        ms.endedByLock = true;
        meta.endedByLock = true;
        const { leaders } = getLeaderInfo(match);
        const actorWins = leaders.length === 1 && leaders[0].id === actor.id;
        return {
          pointsAdded,
          matchWon: true,
          lockTurn: true,
          slotClass: 'is-triple',
          slotLabel: `${slotBase}★`,
          sound: 'win',
          fx: { text: actorWins ? 'DOMINATION !' : 'VERROUILLÉ !', variant: 'big' }
        };
      }
    }

    if (action === 'steal') {
      const label = justLocked ? `${slotBase}★` : slotBase;
      const text = justLocked ? `${secLbl} VOLÉ ★` : `${secLbl} VOLÉ !`;
      return {
        pointsAdded,
        slotClass: 'is-triple',
        slotLabel: label,
        sound: meta.turnSteals >= 2 ? 'max180' : 'ton',
        fx: { text, variant: 'big' }
      };
    }

    if (action === 'capture') {
      const label = justLocked ? `${slotBase}★` : slotBase;
      const text = justLocked
        ? `${secLbl} ★`
        : sector === 25
          ? 'BULLE PRISE !'
          : `${secLbl} pris !`;
      return {
        pointsAdded,
        slotClass: justLocked ? 'is-triple' : 'is-bull',
        slotLabel: label,
        sound: justLocked ? 'triple' : 'double',
        fx: { text, variant: justLocked ? 'triple' : 'bull' }
      };
    }

    if (action === 'upgrade') {
      const text = justLocked
        ? `${secLbl} ★`
        : rule === 'hits'
          ? `+${delta} déf.`
          : `Niv. ${cell.level}`;
      return {
        pointsAdded: 0,
        slotClass: justLocked ? 'is-triple' : 'is-double',
        slotLabel: justLocked ? `${slotBase}★` : slotBase,
        sound: justLocked ? 'triple' : 'double',
        fx: { text, variant: justLocked ? 'triple' : 'double' }
      };
    }

    if (action === 'freed') {
      return {
        pointsAdded: 0,
        slotClass: 'is-double',
        slotLabel: slotBase,
        sound: 'double',
        fx: { text: `${secLbl} libéré !`, variant: 'double' }
      };
    }

    // 'damage'
    return {
      pointsAdded: 0,
      slotClass: 'is-double',
      slotLabel: `-${delta}`,
      sound: 'single',
      fx: { text: `-${delta} déf.`, variant: 'double' }
    };
  },

  getTurnSummary(match) {
    const ms = match.modeState;
    const actor = getActiveActor(match);
    const meta = match.turn.meta || {};
    const caps = Number(meta.turnCaptures) || 0;
    const steals = Number(meta.turnSteals) || 0;
    const upgrades = Number(meta.turnUpgrades) || 0;
    const freed = Number(meta.turnFreed) || 0;
    const damages = Number(meta.turnDamages) || 0;
    const taken = caps + steals;
    const owned = countOwned(ms.board, actor.id);

    if (meta.endedByLock || match.turn.matchWon) {
      const { leaders } = getLeaderInfo(match);
      const leaderText = leaders.length === 1
        ? `${leaders[0].name} remporte la cible !`
        : 'Cible verrouillée · égalité !';
      return {
        totalLabel: taken > 0 ? `+${taken}` : '★',
        resultLabel: `${owned}/${TOTAL_SECTORS}`,
        bannerText: leaderText,
        bannerVariant: 'win',
        buttonTag: 'Fini',
        note: 'Verrouillage'
      };
    }

    if (taken > 0) {
      const details = [];
      if (caps > 0) details.push(`${caps} pris`);
      if (steals > 0) details.push(`${steals} volé${steals > 1 ? 's' : ''}`);
      return {
        totalLabel: `+${taken}`,
        resultLabel: `→ ${owned}`,
        bannerText: `+${taken} zone${taken > 1 ? 's' : ''} (${details.join(', ')})`,
        bannerVariant: steals >= 2 || taken === 3 ? 'big' : '',
        buttonTag: `+${taken}`,
        note: steals > 0 ? `${steals} vol${steals > 1 ? 's' : ''}` : ''
      };
    }

    if (freed > 0) {
      return {
        totalLabel: `-${freed}`,
        resultLabel: `→ ${owned}`,
        bannerText: `${freed} zone${freed > 1 ? 's' : ''} libérée${freed > 1 ? 's' : ''}`,
        bannerVariant: '',
        buttonTag: 'Libéré',
        note: 'Libéré'
      };
    }

    if (upgrades > 0 || damages > 0) {
      const parts = [];
      if (upgrades > 0) parts.push(`${upgrades} renfort${upgrades > 1 ? 's' : ''}`);
      if (damages > 0) parts.push(`-${damages} déf.`);
      return {
        totalLabel: '0',
        resultLabel: `→ ${owned}`,
        bannerText: parts.join(' · '),
        bannerVariant: '',
        buttonTag: '0',
        note: parts.join(' · ')
      };
    }

    return {
      totalLabel: '0',
      resultLabel: `→ ${owned}`,
      bannerText: 'Aucune capture',
      bannerVariant: '',
      buttonTag: '0',
      note: ''
    };
  },

  onTurnEnd(match) {
    const ms = match.modeState;
    const actor = getActiveActor(match);
    const player = getActivePlayer(match);
    const pStat = ms.playerStats[player.id];
    const meta = match.turn.meta || {};
    const caps = Number(meta.turnCaptures) || 0;
    const steals = Number(meta.turnSteals) || 0;
    const taken = caps + steals;
    const owned = countOwned(ms.board, actor.id);

    if (taken > pStat.bestTurnTaken) pStat.bestTurnTaken = taken;

    if (match.turn.matchWon || ms.endedByLock) {
      const { leaders } = getLeaderInfo(match);
      const speech = leaders.length === 1
        ? `Cible verrouillée, victoire de ${leaders[0].name} !`
        : 'Cible verrouillée, partie terminée !';
      return { matchFinished: true, speech };
    }

    const isLastTurn = match.activeActorIndex === match.actors.length - 1 && match.round >= ms.totalRounds;
    let speech = '';
    if (taken > 0) {
      speech = steals > 0
        ? `Plus ${taken}, dont ${steals} volé${steals > 1 ? 's' : ''}. Total ${owned}`
        : `Plus ${taken}, total ${owned}`;
    } else if ((Number(meta.turnUpgrades) || 0) > 0) {
      speech = `Renforcé, total ${owned}`;
    } else {
      speech = `Aucune capture, total ${owned}`;
    }

    return { speech, matchFinished: isLastTurn };
  },

  getActorDisplay(match, actor) {
    const ms = match.modeState;
    const aState = ms.actors[actor.id];
    const owned = countOwned(ms.board, actor.id);
    const metaParts = [];

    if (ms.stealRule === 'higher') {
      const locked = countLocked(ms.board, actor.id, ms.stealRule);
      if (locked > 0) metaParts.push(`${locked}★`);
    } else if (ms.stealRule === 'hits' && owned > 0) {
      metaParts.push(`déf. ${sumPower(ms.board, actor.id)}`);
    }
    if (aState.steals > 0) metaParts.push(`${aState.steals} vol${aState.steals > 1 ? 's' : ''}`);
    if (metaParts.length === 0) {
      metaParts.push(`${owned}/${TOTAL_SECTORS}`);
    }

    return {
      score: owned,
      meta: metaParts.join(' · ')
    };
  },

  renderExtraHud(match) {
    const ms = match.modeState;
    const rule = ms.stealRule;
    const free = countFree(ms.board);
    const colorById = new Map(match.actors.map((a) => [a.id, a.color]));

    const cellsHTML = SECTORS.map((s) => {
      const cell = ms.board[s];
      const lbl = formatSectorShort(s);
      if (!cell || cell.owner === null) {
        return (
          `<span class="tabular" style="display:flex;align-items:center;justify-content:center;gap:1px;height:20px;border-radius:5px;background:var(--bg-surface-2);border:1px solid var(--border);font-size:0.68rem;font-weight:700;color:var(--text-muted);">` +
            `${lbl}` +
          `</span>`
        );
      }

      const col = escapeHTML(colorById.get(cell.owner) || 'var(--accent)');
      const locked = isCellLocked(cell, s, rule);
      let badge = '';
      if (rule === 'higher') {
        if (locked) badge = '★';
        else if (cell.level === 2) badge = 'D';
      } else if (rule === 'hits') {
        badge = String(cell.level);
      }

      const border = locked ? '1.5px solid rgba(255,255,255,0.85)' : `1px solid ${col}`;
      return (
        `<span class="tabular" style="display:flex;align-items:center;justify-content:center;gap:2px;height:20px;border-radius:5px;background:color-mix(in srgb, ${col} 82%, #000);border:${border};font-size:0.68rem;font-weight:800;color:#fff;text-shadow:0 1px 1px rgba(0,0,0,0.45);">` +
          `<span>${lbl}</span>` +
          (badge ? `<span style="font-size:0.56rem;opacity:0.92;">${badge}</span>` : '') +
        `</span>`
      );
    }).join('');

    const rightHint = rule === 'higher'
      ? `★ = verrouillé (${MAJORITY} pour KO)`
      : rule === 'hits'
        ? '1–3 = défense'
        : '1 touche = capture';

    return (
      `<div style="display:flex;flex-direction:column;gap:5px;padding:6px 8px;border-radius:var(--radius-md);background:var(--bg-surface);border:1px solid var(--border);">` +
        `<div style="display:flex;align-items:center;justify-content:space-between;gap:8px;font-size:0.7rem;color:var(--text-muted);padding:0 2px;">` +
          `<span class="tabular"><strong style="color:var(--text-primary);">${free}</strong> libre${free > 1 ? 's' : ''} / ${TOTAL_SECTORS}</span>` +
          `<span>${rightHint}</span>` +
        `</div>` +
        `<div style="display:grid;grid-template-columns:repeat(7,minmax(0,1fr));gap:3px;">${cellsHTML}</div>` +
      `</div>`
    );
  },

  getBoardState(match) {
    const ms = match.modeState;
    const colorById = new Map(match.actors.map((a) => [a.id, a.color]));
    const territories = {};
    for (const s of SECTORS) {
      const cell = ms.board[s];
      if (cell && cell.owner !== null) {
        const col = colorById.get(cell.owner);
        if (col) territories[s] = col;
      }
    }
    return { territories };
  },

  getRankings(match) {
    const ms = match.modeState;
    const rows = match.actors.map((actor) => {
      const st = ms.actors[actor.id];
      const count = countOwned(ms.board, actor.id);
      const power = sumPower(ms.board, actor.id);
      const locked = countLocked(ms.board, actor.id, ms.stealRule);
      const detailParts = [];
      if (ms.stealRule === 'higher' && locked > 0) detailParts.push(`${locked} verrouillé${locked > 1 ? 's' : ''}`);
      if (ms.stealRule === 'hits') detailParts.push(`déf. ${power}`);
      if (st.steals > 0) detailParts.push(`${st.steals} vol${st.steals > 1 ? 's' : ''}`);
      if (detailParts.length === 0) detailParts.push(`${count} secteur${count > 1 ? 's' : ''}`);
      return {
        actorId: actor.id,
        name: actor.name,
        emoji: actor.emoji,
        color: actor.color,
        count,
        power,
        steals: st.steals,
        score: String(count),
        detail: detailParts.join(' · ')
      };
    });

    rows.sort((a, b) => {
      if (b.count !== a.count) return b.count - a.count;
      if (b.power !== a.power) return b.power - a.power;
      return b.steals - a.steals;
    });

    let rank = 1;
    return rows.map((row, i) => {
      if (i > 0 && row.count < rows[i - 1].count) rank = i + 1;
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
    return {
      territories: actor ? countOwned(ms.board, actor.id) : 0,
      captures: pStat.captures || 0,
      steals: pStat.steals || 0,
      upgrades: pStat.upgrades || 0,
      bestTurnTaken: pStat.bestTurnTaken || 0,
      stealRule: ms.stealRule
    };
  },

  getPlayerStatBoxes(pl) {
    const m = pl.modeStats || {};
    return [
      { label: 'Fléchettes', value: String(pl.dartsThrown || 0) },
      { label: 'Captures', value: String(m.captures || 0) },
      { label: 'Vols', value: String(m.steals || 0) },
      m.stealRule === 'always'
        ? { label: 'Meilleur tour', value: `+${m.bestTurnTaken || 0}` }
        : { label: 'Renforts', value: String(m.upgrades || 0) }
    ];
  }
};
