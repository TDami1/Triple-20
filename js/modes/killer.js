/* ==========================================================================
   TRIPLE 20 — Mode Killer (Deviens Killer & élimine les vies des autres)
   ========================================================================== */

import { getActiveActor, getActivePlayer } from '../core/state.js';
import { escapeHTML } from '../ui/visuals.js';

const DEFAULT_OPTIONS = {
  lives: 5,
  ringRule: 'any',
  selfDamage: false
};

function getChargeNeeded(ringRule) {
  return ringRule === 'double' ? 1 : 3;
}

function getRingRuleLabel(ringRule) {
  if (ringRule === 'double') return 'Doubles';
  if (ringRule === 'single') return '1 par touche';
  return 'Tout (×1/×2/×3)';
}

function formatNumber(num, ringRule) {
  return ringRule === 'double' ? `D${num}` : String(num);
}

function getDartPower(dart, ringRule) {
  if (dart.ring === 'miss' || dart.sector < 1 || dart.sector > 20) return 0;
  if (ringRule === 'double') return dart.multiplier === 2 ? 1 : 0;
  if (ringRule === 'single') return dart.multiplier >= 1 ? 1 : 0;
  return dart.multiplier; // 1 simple, 2 double, 3 triple
}

function getAliveActors(match) {
  return match.actors.filter((a) => !match.modeState.actors[a.id].eliminated);
}

export const killerMode = {
  id: 'killer',
  name: 'Killer',
  category: 'fun',
  available: true,
  shortDesc: 'Deviens Killer et élimine les vies des autres.',
  minPlayers: 3,
  maxPlayers: 8,
  supportsTeams: false,
  allowEarlyFinish: false,
  duration: '15 min',

  defaultOptions: { ...DEFAULT_OPTIONS },

  optionSchema: [
    {
      key: 'lives',
      label: 'Nombre de vies',
      type: 'segmented',
      choices: [
        { value: 3, label: '3' },
        { value: 5, label: '5' },
        { value: 7, label: '7' }
      ],
      help: [
        { value: 3, label: '3', title: '3 vies', text: 'Partie rapide et tendue.' },
        { value: 5, title: '5 vies (classique)', text: 'Bon équilibre pour le mode ×1/×2/×3.' },
        { value: 7, title: '7 vies', text: 'Partie plus longue avec de beaux retournements.' }
      ]
    },
    {
      key: 'ringRule',
      label: 'Zones & puissance',
      type: 'segmented',
      choices: [
        { value: 'any', label: '×1/×2/×3' },
        { value: 'single', label: '1 par touche' },
        { value: 'double', label: 'Doubles' }
      ],
      help: [
        { value: 'any', title: 'Tout (×1/×2/×3)', text: 'Simple = 1, Double = 2, Triple = 3. Il faut 3 marques pour devenir Killer.' },
        { value: 'single', title: '1 par touche', text: 'Simple, double ou triple vaut toujours 1. Il faut 3 touches pour devenir Killer.' },
        { value: 'double', title: 'Doubles seuls (expert)', text: 'Seul l’anneau double compte. 1 double sur ton numéro suffit pour devenir Killer, puis 1 double = -1 vie.' }
      ],
      helpSchema: (val) => (val === 'double' ? 'double_out' : 'straight_out')
    },
    {
      key: 'selfDamage',
      label: 'Auto-dégâts',
      type: 'switch',
      help: [
        { value: false, title: 'Non', text: 'Une fois Killer, toucher ton propre numéro n’a aucun effet.' },
        { value: true, title: 'Oui', text: 'Une fois Killer, toucher ton propre numéro te retire des vies (tu peux t’éliminer !).' }
      ]
    }
  ],

  rules: {
    goal: 'Être le dernier joueur encore en vie.',
    howTo: [
      'En début de partie, chaque joueur reçoit un numéro personnel (affiché dans sa couleur sur la cible) et le même nombre de vies.',
      'Commence par toucher ton propre numéro pour devenir Killer (3 marques en mode normal, 1 double en mode Doubles seuls).',
      'Une fois Killer, vise les numéros des adversaires pour leur retirer des vies et les éliminer.',
      'Les joueurs à 0 vie sont éliminés et leur secteur s’éteint sur la cible.'
    ],
    win: 'Le dernier survivant remporte la partie.'
  },

  initState(match) {
    const lives = Number(match.options.lives) || DEFAULT_OPTIONS.lives;
    const chargeNeeded = getChargeNeeded(match.options.ringRule);

    // Attribution aléatoire d'un numéro unique (1 à 20) par joueur
    const pool = Array.from({ length: 20 }, (_, i) => i + 1);
    for (let i = pool.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [pool[i], pool[j]] = [pool[j], pool[i]];
    }

    const actors = {};
    match.actors.forEach((actor, idx) => {
      actors[actor.id] = {
        number: pool[idx],
        lives,
        charge: 0,
        isKiller: false,
        eliminated: false,
        eliminationOrder: 0,
        kills: 0,
        damageDealt: 0
      };
    });

    const playerStats = {};
    for (const pl of match.players) {
      playerStats[pl.id] = {
        kills: 0,
        damageDealt: 0,
        selfDamage: 0
      };
    }

    return {
      maxLives: lives,
      chargeNeeded,
      eliminationCounter: 0,
      actors,
      playerStats
    };
  },

  getOptionsSummary(options) {
    const opts = { ...DEFAULT_OPTIONS, ...(options || {}) };
    const parts = [`${opts.lives} vies`, getRingRuleLabel(opts.ringRule)];
    if (opts.selfDamage) parts.push('Auto-dégâts');
    return parts.join(' · ');
  },

  getSubtitle(match) {
    const alive = getAliveActors(match).length;
    const total = match.actors.length;
    return `${alive}/${total} en vie · Tour ${match.round}`;
  },

  onDart(match, dart) {
    const ms = match.modeState;
    const actor = getActiveActor(match);
    const player = getActivePlayer(match);
    const aState = ms.actors[actor.id];
    const pStat = ms.playerStats[player.id];
    const ringRule = match.options.ringRule;

    if (!aState || aState.eliminated) return { pointsAdded: 0, lockTurn: true };

    if (match.turn.darts.length === 1) {
      match.turn.meta = {
        turnCharge: 0,
        turnDamage: 0,
        turnKills: [],
        unlockedKiller: false,
        selfHit: 0,
        selfEliminated: false,
        survivorName: null
      };
    }
    const meta = match.turn.meta;

    const power = getDartPower(dart, ringRule);
    if (power === 0) {
      return {
        pointsAdded: 0,
        slotClass: 'is-miss',
        slotLabel: dart.ring === 'miss' ? 'Miss' : (dart.label || dart.code),
        fx: { text: dart.ring === 'miss' ? 'Miss' : '0', variant: 'miss' }
      };
    }

    const targetActor = match.actors.find((a) => ms.actors[a.id].number === dart.sector);
    if (!targetActor || ms.actors[targetActor.id].eliminated) {
      return {
        pointsAdded: 0,
        slotClass: 'is-miss',
        slotLabel: dart.label || dart.code,
        fx: { text: '0', variant: 'miss' }
      };
    }

    // 1. Touche sur son propre numéro
    if (targetActor.id === actor.id) {
      if (!aState.isKiller) {
        const prev = aState.charge;
        aState.charge = Math.min(ms.chargeNeeded, prev + power);
        const gained = aState.charge - prev;
        meta.turnCharge += gained;

        if (aState.charge >= ms.chargeNeeded) {
          aState.isKiller = true;
          meta.unlockedKiller = true;
          return {
            pointsAdded: gained,
            slotClass: 'is-bull',
            slotLabel: '☠️',
            sound: 'ton',
            fx: { text: 'KILLER !', variant: 'big' }
          };
        }

        return {
          pointsAdded: gained,
          slotClass: power === 2 ? 'is-double' : 'is-bull',
          slotLabel: `+${gained}`,
          sound: 'double',
          fx: { text: `${aState.charge}/${ms.chargeNeeded}`, variant: 'double' }
        };
      }

      // Déjà Killer : gestion auto-dégâts
      if (match.options.selfDamage) {
        const before = aState.lives;
        aState.lives = Math.max(0, before - power);
        const dmg = before - aState.lives;
        meta.selfHit += dmg;
        pStat.selfDamage += dmg;

        if (aState.lives <= 0) {
          aState.eliminated = true;
          ms.eliminationCounter += 1;
          aState.eliminationOrder = ms.eliminationCounter;
          meta.selfEliminated = true;

          const alive = getAliveActors(match);
          if (alive.length <= 1) {
            meta.survivorName = alive[0]?.name || '';
            return {
              pointsAdded: 0,
              bust: true,
              matchWon: true,
              lockTurn: true,
              slotClass: 'is-bust',
              slotLabel: 'KO',
              sound: 'bust',
              fx: { text: 'AUTO-KO !', variant: 'bust' }
            };
          }

          return {
            pointsAdded: 0,
            bust: true,
            lockTurn: true,
            slotClass: 'is-bust',
            slotLabel: 'KO',
            sound: 'bust',
            fx: { text: 'ÉLIMINÉ !', variant: 'bust' }
          };
        }

        return {
          pointsAdded: 0,
          slotClass: 'is-bust',
          slotLabel: `-${dmg}♥`,
          sound: 'bust',
          fx: { text: `-${dmg} ♥ (soi)`, variant: 'bust' }
        };
      }

      return {
        pointsAdded: 0,
        slotClass: 'is-miss',
        slotLabel: dart.label || dart.code,
        fx: { text: '0', variant: 'miss' }
      };
    }

    // 2. Touche sur le numéro d'un adversaire
    if (!aState.isKiller) {
      return {
        pointsAdded: 0,
        slotClass: 'is-miss',
        slotLabel: dart.label || dart.code,
        fx: { text: 'Pas Killer', variant: 'miss' }
      };
    }

    const oState = ms.actors[targetActor.id];
    const before = oState.lives;
    oState.lives = Math.max(0, before - power);
    const dmg = before - oState.lives;

    aState.damageDealt += dmg;
    pStat.damageDealt += dmg;
    meta.turnDamage += dmg;

    if (oState.lives <= 0) {
      oState.eliminated = true;
      ms.eliminationCounter += 1;
      oState.eliminationOrder = ms.eliminationCounter;
      aState.kills += 1;
      pStat.kills += 1;
      meta.turnKills.push(targetActor.name);

      const alive = getAliveActors(match);
      if (alive.length <= 1) {
        meta.survivorName = actor.name;
        return {
          pointsAdded: dmg,
          matchWon: true,
          lockTurn: true,
          slotClass: 'is-triple',
          slotLabel: 'KO',
          sound: 'win',
          fx: { text: 'VICTOIRE !', variant: 'big' }
        };
      }

      return {
        pointsAdded: dmg,
        slotClass: 'is-triple',
        slotLabel: 'KO',
        sound: 'max180',
        fx: { text: `${targetActor.name} KO !`, variant: 'big' }
      };
    }

    const slotClass = power === 3 ? 'is-triple' : power === 2 ? 'is-double' : 'is-bull';
    return {
      pointsAdded: dmg,
      slotClass,
      slotLabel: `-${dmg}♥`,
      sound: power >= 2 ? 'triple' : 'double',
      fx: {
        text: `-${dmg} ♥ ${targetActor.shortName || targetActor.name}`,
        variant: power >= 2 ? 'triple' : 'double'
      }
    };
  },

  getTurnSummary(match) {
    const ms = match.modeState;
    const actor = getActiveActor(match);
    const aState = ms.actors[actor.id];
    const meta = match.turn.meta || {};
    const kills = meta.turnKills || [];
    const dmg = Number(meta.turnDamage) || 0;
    const charge = Number(meta.turnCharge) || 0;
    const selfHit = Number(meta.selfHit) || 0;

    if (meta.selfEliminated) {
      const over = Boolean(match.turn.matchWon);
      return {
        totalLabel: 'KO',
        resultLabel: 'Auto-KO',
        bannerText: over
          ? `Auto-KO · ${meta.survivorName} gagne !`
          : 'Auto-KO · tu es éliminé !',
        bannerVariant: 'bust',
        buttonTag: 'KO',
        note: 'Auto-KO'
      };
    }

    if (match.turn.matchWon) {
      return {
        totalLabel: kills.length > 0 ? `KO ×${kills.length}` : `-${dmg}♥`,
        resultLabel: 'Gagné',
        bannerText: 'Victoire · dernier survivant !',
        bannerVariant: 'win',
        buttonTag: 'Gagné',
        note: kills.length > 0 ? `KO ${kills.join(', ')}` : ''
      };
    }

    if (kills.length > 0) {
      const names = kills.join(', ');
      return {
        totalLabel: `KO ×${kills.length}`,
        resultLabel: `${aState.lives}♥`,
        bannerText: `${names} éliminé${kills.length > 1 ? 's' : ''} !${dmg > 0 ? ` (-${dmg}♥)` : ''}`,
        bannerVariant: 'big',
        buttonTag: 'KO !',
        note: `KO ${names}`
      };
    }

    if (meta.unlockedKiller) {
      return {
        totalLabel: dmg > 0 ? `-${dmg}♥` : 'Killer',
        resultLabel: '☠️',
        bannerText: dmg > 0 ? `Tu es Killer ! (-${dmg}♥)` : 'Tu deviens Killer ! ☠️',
        bannerVariant: 'big',
        buttonTag: 'Killer',
        note: 'Killer'
      };
    }

    if (dmg > 0) {
      const selfNote = selfHit > 0 ? ` · -${selfHit} soi` : '';
      return {
        totalLabel: `-${dmg}♥`,
        resultLabel: `${aState.lives}♥`,
        bannerText: `-${dmg} vie${dmg > 1 ? 's' : ''} infligée${dmg > 1 ? 's' : ''}${selfNote}`,
        bannerVariant: dmg >= 3 ? 'big' : '',
        buttonTag: `-${dmg}♥`,
        note: selfHit > 0 ? `-${selfHit} soi` : ''
      };
    }

    if (selfHit > 0) {
      return {
        totalLabel: `-${selfHit}♥`,
        resultLabel: `${aState.lives}♥`,
        bannerText: `Auto-dégâts : -${selfHit} vie${selfHit > 1 ? 's' : ''}`,
        bannerVariant: 'bust',
        buttonTag: `-${selfHit}♥`,
        note: 'Soi'
      };
    }

    if (charge > 0) {
      return {
        totalLabel: `+${charge}`,
        resultLabel: `${aState.charge}/${ms.chargeNeeded}`,
        bannerText: `Charge : ${aState.charge}/${ms.chargeNeeded}`,
        bannerVariant: '',
        buttonTag: `${aState.charge}/${ms.chargeNeeded}`,
        note: `N° ${aState.number}`
      };
    }

    return {
      totalLabel: '0',
      resultLabel: aState.isKiller ? `${aState.lives}♥` : `${aState.charge}/${ms.chargeNeeded}`,
      bannerText: 'Aucune touche',
      bannerVariant: '',
      buttonTag: '0',
      note: ''
    };
  },

  onTurnEnd(match) {
    const ms = match.modeState;
    const meta = match.turn.meta || {};
    const kills = meta.turnKills || [];
    const dmg = Number(meta.turnDamage) || 0;

    let toast = null;
    if (kills.length > 0 && !match.turn.matchWon) {
      toast = `☠️ ${kills.join(' et ')} éliminé${kills.length > 1 ? 's' : ''}`;
    }

    let speech = '';
    if (match.turn.matchWon) {
      speech = meta.selfEliminated
        ? `Auto-élimination ! ${meta.survivorName} remporte la partie !`
        : `${kills.join(' et ')} éliminé, victoire !`;
      return { matchFinished: true, speech, toast };
    }

    if (meta.selfEliminated) {
      speech = 'Auto-élimination';
    } else if (kills.length > 0) {
      speech = `${kills.join(' et ')} éliminé${kills.length > 1 ? 's' : ''}`;
    } else if (meta.unlockedKiller) {
      speech = 'Tu es Killer !';
    } else if (dmg > 0) {
      speech = `Moins ${dmg} vie${dmg > 1 ? 's' : ''}`;
    } else if ((Number(meta.selfHit) || 0) > 0) {
      speech = `Moins ${meta.selfHit} sur toi-même`;
    } else {
      speech = 'Aucune touche';
    }

    const alive = getAliveActors(match);
    if (alive.length <= 1) {
      return { matchFinished: true, speech, toast };
    }

    const n = match.actors.length;
    const prevIdx = match.activeActorIndex;
    let nextIdx = -1;
    for (let offset = 1; offset <= n; offset++) {
      const idx = (prevIdx + offset) % n;
      if (!ms.actors[match.actors[idx].id].eliminated) {
        nextIdx = idx;
        break;
      }
    }

    if (nextIdx === -1) {
      return { matchFinished: true, speech, toast };
    }

    return {
      speech,
      toast,
      nextActorIndex: nextIdx,
      incrementRound: nextIdx <= prevIdx
    };
  },

  getActorDisplay(match, actor) {
    const ms = match.modeState;
    const aState = ms.actors[actor.id];
    const numLabel = formatNumber(aState.number, match.options.ringRule);

    if (aState.eliminated) {
      return { score: 'KO', meta: `N° ${numLabel} · Éliminé` };
    }

    const status = aState.isKiller
      ? '☠️ Killer'
      : `Charge ${aState.charge}/${ms.chargeNeeded}`;

    return {
      score: `${aState.lives} ♥`,
      meta: `N° ${numLabel} · ${status}`
    };
  },

  renderExtraHud(match) {
    const ms = match.modeState;
    const active = getActiveActor(match);
    if (!active) return '';
    const aState = ms.actors[active.id];
    const ringRule = match.options.ringRule;
    const myNum = formatNumber(aState.number, ringRule);

    let promptHTML = '';
    if (aState.eliminated) {
      promptHTML = `<span class="text-xs fw-bold" style="color:var(--danger);">Éliminé</span>`;
    } else if (!aState.isKiller) {
      const left = ms.chargeNeeded - aState.charge;
      promptHTML = ms.chargeNeeded === 1
        ? `<span class="text-xs fw-bold">Touche <span style="color:${escapeHTML(active.color)};">${myNum}</span> pour devenir Killer ☠️</span>`
        : `<span class="text-xs fw-bold">Vise <span style="color:${escapeHTML(active.color)};">${myNum}</span> · encore ${left} pour Killer ☠️</span>`;
    } else {
      const warn = match.options.selfDamage
        ? ` <span class="text-faint">(évite ${myNum})</span>`
        : '';
      promptHTML = `<span class="text-xs fw-bold">☠️ Killer · vise les adversaires${warn}</span>`;
    }

    const chips = match.actors.map((a) => {
      const st = ms.actors[a.id];
      const isMe = a.id === active.id;
      const lbl = formatNumber(st.number, ringRule);
      const name = escapeHTML(a.shortName || a.name);

      if (st.eliminated) {
        return (
          `<span class="tabular" style="display:inline-flex;align-items:center;gap:4px;padding:2px 7px;border-radius:999px;background:var(--bg-surface-2);border:1px solid var(--border);font-size:0.7rem;color:var(--text-muted);opacity:0.42;text-decoration:line-through;">` +
            `${lbl} ${name} · KO` +
          `</span>`
        );
      }

      const bg = isMe
        ? `color-mix(in srgb, ${escapeHTML(a.color)} 18%, var(--bg-surface-2))`
        : 'var(--bg-surface-2)';
      const border = isMe ? escapeHTML(a.color) : 'var(--border)';
      const badge = st.isKiller ? '☠️' : (ms.chargeNeeded > 1 ? `${st.charge}/${ms.chargeNeeded}` : '');
      const heartColor = st.lives === 1 ? 'var(--danger)' : 'var(--text-secondary)';

      return (
        `<span class="tabular" style="display:inline-flex;align-items:center;gap:4px;padding:2px 7px;border-radius:999px;background:${bg};border:1px solid ${border};font-size:0.7rem;font-weight:700;color:var(--text-primary);">` +
          `<i style="width:7px;height:7px;border-radius:50%;background:${escapeHTML(a.color)};display:inline-block;"></i>` +
          `<strong>${lbl}</strong>` +
          `<span style="max-width:62px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${name}</span>` +
          (badge ? `<span style="font-size:0.65rem;opacity:0.85;">${badge}</span>` : '') +
          `<span style="color:${heartColor};font-weight:800;">${st.lives}♥</span>` +
        `</span>`
      );
    }).join('');

    return (
      `<div style="display:flex;flex-direction:column;gap:5px;padding:6px 10px;border-radius:var(--radius-md);background:var(--bg-surface);border:1px solid var(--border);">` +
        `<div>${promptHTML}</div>` +
        `<div style="display:flex;flex-wrap:wrap;gap:4px;">${chips}</div>` +
      `</div>`
    );
  },

  getBoardState(match) {
    const ms = match.modeState;
    const active = getActiveActor(match);
    const ringRule = match.options.ringRule;
    const territories = {};
    const dimmedSectors = [];
    const suggested = [];

    for (const a of match.actors) {
      const st = ms.actors[a.id];
      if (st.eliminated) {
        dimmedSectors.push(st.number);
      } else {
        territories[st.number] = a.color;
      }
    }

    if (!match.turn.locked && active) {
      const aState = ms.actors[active.id];
      if (!aState.eliminated) {
        if (!aState.isKiller) {
          suggested.push(ringRule === 'double' ? `D${aState.number}` : `SECTOR_${aState.number}`);
        } else {
          for (const other of match.actors) {
            if (other.id === active.id) continue;
            const oState = ms.actors[other.id];
            if (!oState.eliminated) {
              suggested.push(ringRule === 'double' ? `D${oState.number}` : `SECTOR_${oState.number}`);
            }
          }
        }
      }
    }

    return { territories, dimmedSectors, suggested };
  },

  getRankings(match) {
    const ms = match.modeState;
    const ringRule = match.options.ringRule;
    const rows = match.actors.map((actor) => {
      const st = ms.actors[actor.id];
      const numLbl = formatNumber(st.number, ringRule);
      const detailParts = [`N° ${numLbl}`];
      if (st.kills > 0) detailParts.push(`${st.kills} KO`);
      if (st.damageDealt > 0) detailParts.push(`${st.damageDealt}♥ infl.`);
      return {
        actorId: actor.id,
        name: actor.name,
        emoji: actor.emoji,
        color: actor.color,
        eliminated: st.eliminated,
        eliminationOrder: st.eliminationOrder,
        lives: st.lives,
        isKiller: st.isKiller,
        charge: st.charge,
        kills: st.kills,
        score: st.eliminated ? 'KO' : `${st.lives} ♥`,
        detail: detailParts.join(' · ')
      };
    });

    rows.sort((a, b) => {
      if (a.eliminated !== b.eliminated) return a.eliminated ? 1 : -1;
      if (a.eliminated && b.eliminated) return b.eliminationOrder - a.eliminationOrder;
      if (b.lives !== a.lives) return b.lives - a.lives;
      if (a.isKiller !== b.isKiller) return a.isKiller ? -1 : 1;
      if (b.charge !== a.charge) return b.charge - a.charge;
      return b.kills - a.kills;
    });

    let rank = 1;
    const aliveCount = rows.filter((r) => !r.eliminated).length;
    return rows.map((row, i) => {
      if (i > 0) {
        const prev = rows[i - 1];
        const tied = row.eliminated === prev.eliminated &&
          (row.eliminated
            ? row.eliminationOrder === prev.eliminationOrder
            : row.lives === prev.lives && row.isKiller === prev.isKiller);
        if (!tied) rank = i + 1;
      }
      return {
        actorId: row.actorId,
        rank,
        isWinner: rank === 1 && (aliveCount <= 1 || !row.eliminated),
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
    return {
      number: aState.number,
      livesLeft: aState.lives || 0,
      isKiller: Boolean(aState.isKiller),
      eliminated: Boolean(aState.eliminated),
      kills: pStat.kills || 0,
      damageDealt: pStat.damageDealt || 0,
      selfDamage: pStat.selfDamage || 0
    };
  },

  getPlayerStatBoxes(pl) {
    const m = pl.modeStats || {};
    return [
      { label: 'Fléchettes', value: String(pl.dartsThrown || 0) },
      { label: 'Éliminations', value: String(m.kills || 0) },
      { label: 'Vies retirées', value: String(m.damageDealt || 0) },
      { label: 'Vies restantes', value: m.eliminated ? 'KO' : String(m.livesLeft || 0) }
    ];
  }
};
