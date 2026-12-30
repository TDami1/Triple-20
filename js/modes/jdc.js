/* ==========================================================================
   TRIPLE 20 — Mode JDC Challenge (Circuit officiel 19 volées / 57 fléchettes)
   ========================================================================== */

const DOUBLE_SEQUENCE = [
  1, 2, 3, 4, 5, 6, 7, 8, 9, 10,
  11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 25
];

function buildVisits() {
  const visits = [];

  // Phase 1 : Shanghai 10 -> 15 (6 volées)
  for (let n = 10; n <= 15; n++) {
    visits.push({ phase: 1, type: 'shanghai', target: n });
  }

  // Phase 2 : Doubles D1 -> D20 + Bulle 50 (7 volées, 1 fléchette par cible)
  for (let i = 0; i < DOUBLE_SEQUENCE.length; i += 3) {
    visits.push({ phase: 2, type: 'doubles', targets: DOUBLE_SEQUENCE.slice(i, i + 3) });
  }

  // Phase 3 : Shanghai 15 -> 20 (6 volées)
  for (let n = 15; n <= 20; n++) {
    visits.push({ phase: 3, type: 'shanghai', target: n });
  }

  return visits;
}

const VISITS = buildVisits();
const TOTAL_VISITS = VISITS.length; // 19 volées = 57 fléchettes

function getJdcColorLabel(score) {
  if (score >= 850) return 'Noir';
  if (score >= 600) return 'Bleu';
  if (score >= 400) return 'Rouge';
  if (score >= 200) return 'Vert';
  return 'Blanc';
}

function getPhaseBarColor(phase) {
  if (phase === 2) return 'var(--info)';
  if (phase === 3) return 'var(--accent)';
  return 'var(--warning)';
}

function formatDoubleTarget(target) {
  return target === 25 ? 'BULL' : `D${target}`;
}

export const jdcMode = {
  id: 'jdc',
  name: 'JDC Challenge',
  category: 'training',
  available: true,
  shortDesc: 'Circuit officiel : Shanghai 10→15, doubles, Shanghai 15→20.',
  minPlayers: 1,
  maxPlayers: 1,
  supportsTeams: false,
  allowEarlyFinish: true,
  duration: '10–15 min',

  defaultOptions: {},
  optionSchema: [],

  rules: {
    goal: 'Cumuler un maximum de points sur le circuit complet de 19 volées (57 fléchettes) pour décrocher ta couleur JDC.',
    howTo: [
      'Phase 1 — Shanghai 10 → 15 (6 volées) : seul le numéro du tour compte. Un Simple + Double + Triple dans la même volée rapporte +100 pts bonus.',
      'Phase 2 — Doubles 1 → 20 + centre 50 (7 volées) : 1 seule fléchette par cible, dans l’ordre. Chaque double réussi vaut +50 pts, le centre 50 vaut +100 pts.',
      'Phase 3 — Shanghai 15 → 20 (6 volées) : même principe que la phase 1 avec les plus gros numéros.'
    ],
    win: 'Termine les 19 volées pour obtenir ton grade et ta couleur officielle : Blanc (< 200), Vert (200+), Rouge (400+), Bleu (600+), Noir (850+).'
  },

  initState() {
    return {
      visitIndex: 0,
      visitsDone: 0,
      score: 0,
      phaseScores: [0, 0, 0],
      hits: 0,
      doublesHit: 0,
      bullHit: false,
      shanghais: 0,
      finished: false
    };
  },

  getOptionsSummary() {
    return 'Format officiel · 19 volées (57 fl.)';
  },

  getSubtitle(match) {
    const ms = match.modeState;
    const idx = Math.min(ms.visitIndex, TOTAL_VISITS - 1);
    const visit = VISITS[idx];
    const phaseLabel = visit.phase === 1
      ? 'Shanghai 10→15'
      : visit.phase === 2
        ? 'Doubles 1→B'
        : 'Shanghai 15→20';
    return `${phaseLabel} · ${idx + 1}/${TOTAL_VISITS}`;
  },

  onDart(match, dart) {
    const ms = match.modeState;
    const visit = VISITS[ms.visitIndex];
    if (!visit) return { pointsAdded: 0, lockTurn: true };

    const dartIdx = match.turn.darts.length - 1;
    const isThirdDart = match.turn.darts.length === 3;
    const isLastVisit = ms.visitIndex >= TOTAL_VISITS - 1;

    if (dartIdx === 0) {
      match.turn.meta = {
        phase: visit.phase,
        type: visit.type,
        target: visit.target ?? null,
        targets: visit.targets ? [...visit.targets] : null,
        hitRings: { 1: false, 2: false, 3: false },
        results: [null, null, null],
        turnPoints: 0,
        turnHits: 0,
        isShanghai: false
      };
    }
    const meta = match.turn.meta;

    // Phase 2 : Doubles (1 fléchette par cible)
    if (visit.type === 'doubles') {
      const target = visit.targets[dartIdx];
      const isBull = target === 25;
      const hit = isBull
        ? dart.ring === 'bullseye'
        : (dart.sector === target && dart.multiplier === 2);

      if (!hit) {
        meta.results[dartIdx] = 'miss';
        return {
          pointsAdded: 0,
          slotClass: 'is-miss',
          slotLabel: dart.ring === 'miss' ? 'Miss' : (dart.label || dart.code),
          fx: { text: dart.ring === 'miss' ? 'Miss' : '0', variant: 'miss' }
        };
      }

      const pts = isBull ? 100 : 50;
      ms.score += pts;
      ms.phaseScores[1] += pts;
      ms.hits += 1;
      ms.doublesHit += 1;
      if (isBull) ms.bullHit = true;

      meta.turnPoints += pts;
      meta.turnHits += 1;
      meta.results[dartIdx] = 'hit';

      const lbl = formatDoubleTarget(target);
      const isCleanSweep = isThirdDart && meta.turnHits === 3;
      const sound = isCleanSweep ? 'max180' : isBull ? 'bullseye' : 'double';

      return {
        pointsAdded: pts,
        slotClass: isBull ? 'is-bull' : 'is-double',
        slotLabel: lbl,
        sound,
        fx: {
          text: isCleanSweep ? `3/3 · +${meta.turnPoints} !` : `${lbl} · +${pts}`,
          variant: isBull || isCleanSweep ? 'big' : 'double'
        }
      };
    }

    // Phases 1 & 3 : Shanghai
    const target = visit.target;
    const pIdx = visit.phase === 1 ? 0 : 2;
    const isEnd = isLastVisit && isThirdDart;

    if (dart.sector !== target || dart.multiplier < 1) {
      if (isEnd) ms.finished = true;
      return {
        pointsAdded: 0,
        matchWon: isEnd,
        slotClass: 'is-miss',
        slotLabel: dart.ring === 'miss' ? 'Miss' : (dart.label || dart.code),
        fx: { text: dart.ring === 'miss' ? 'Miss' : '0', variant: 'miss' }
      };
    }

    const basePts = dart.score;
    if (dart.multiplier >= 1 && dart.multiplier <= 3) {
      meta.hitRings[dart.multiplier] = true;
    }

    const isShanghai = Boolean(!meta.isShanghai && meta.hitRings[1] && meta.hitRings[2] && meta.hitRings[3]);
    const bonus = isShanghai ? 100 : 0;
    const pts = basePts + bonus;

    ms.score += pts;
    ms.phaseScores[pIdx] += pts;
    ms.hits += 1;
    meta.turnPoints += pts;
    meta.turnHits += 1;

    if (isShanghai) {
      meta.isShanghai = true;
      ms.shanghais += 1;
    }
    if (isEnd) ms.finished = true;

    const slotClass = dart.multiplier === 3 ? 'is-triple' : dart.multiplier === 2 ? 'is-double' : '';

    if (isShanghai) {
      return {
        pointsAdded: pts,
        matchWon: isEnd,
        slotClass,
        sound: 'max180',
        fx: { text: 'SHANGHAI ! +100', variant: 'big' }
      };
    }

    if (isThirdDart && meta.turnPoints >= 100) {
      return {
        pointsAdded: pts,
        matchWon: isEnd,
        slotClass,
        sound: meta.turnPoints === 180 ? 'max180' : 'ton',
        fx: { text: `${meta.turnPoints} !`, variant: 'big' }
      };
    }

    // Laisse app.js déclencher son escalade dédiée sur le Triple 20 (T20 / 120 ! / 180 !)
    if (dart.code === 'T20') {
      return { pointsAdded: pts, matchWon: isEnd, slotClass };
    }

    const fx = dart.multiplier === 3
      ? { text: `T${target} · +${pts}`, variant: 'triple' }
      : dart.multiplier === 2
        ? { text: `D${target} · +${pts}`, variant: 'double' }
        : { text: `+${pts}`, variant: 'single' };

    return { pointsAdded: pts, matchWon: isEnd, slotClass, fx };
  },

  getTurnSummary(match) {
    const ms = match.modeState;
    const meta = match.turn.meta || {};
    const pts = Number(meta.turnPoints) || 0;
    const hits = Number(meta.turnHits) || 0;

    if (meta.type === 'doubles') {
      const labels = (meta.targets || []).map(formatDoubleTarget).join(' · ');
      return {
        totalLabel: pts > 0 ? `+${pts}` : '0',
        resultLabel: `→ ${ms.score}`,
        bannerText: hits > 0
          ? `${hits}/3 double${hits > 1 ? 's' : ''} · +${pts} pts`
          : `0/3 (${labels})`,
        bannerVariant: hits === 3 ? 'win' : hits >= 2 ? 'big' : '',
        buttonTag: pts > 0 ? `+${pts}` : '0',
        note: labels
      };
    }

    const target = meta.target ?? '';
    if (meta.isShanghai) {
      return {
        totalLabel: `+${pts}`,
        resultLabel: `→ ${ms.score}`,
        bannerText: `SHANGHAI sur le ${target} · +${pts} pts !`,
        bannerVariant: 'big',
        buttonTag: `+${pts}`,
        note: `Shanghai (${target})`
      };
    }

    return {
      totalLabel: pts > 0 ? `+${pts}` : '0',
      resultLabel: `→ ${ms.score}`,
      bannerText: pts > 0
        ? `Cible ${target} : +${pts} (${hits}/3)`
        : `0 pt sur le ${target}`,
      bannerVariant: hits === 3 || pts >= 100 ? 'big' : '',
      buttonTag: pts > 0 ? `+${pts}` : '0',
      note: `P${meta.phase || 1} · ${target}`
    };
  },

  onTurnEnd(match) {
    const ms = match.modeState;
    const meta = match.turn.meta || {};
    const pts = Number(meta.turnPoints) || 0;

    ms.visitsDone += 1;

    if (ms.visitIndex >= TOTAL_VISITS - 1) {
      ms.finished = true;
      return {
        matchFinished: true,
        speech: `JDC terminé ! Score final ${ms.score}`
      };
    }

    const prevPhase = VISITS[ms.visitIndex].phase;
    ms.visitIndex += 1;
    const nextVisit = VISITS[ms.visitIndex];

    let toast = null;
    if (nextVisit.phase === 2 && prevPhase === 1) {
      toast = '🎯 Phase 2/3 · Doubles (1 fl. par cible)';
    } else if (nextVisit.phase === 3 && prevPhase === 2) {
      toast = '🔥 Phase 3/3 · Shanghai 15 → 20';
    }

    const speech = meta.isShanghai
      ? `Shanghai ! Plus ${pts}, total ${ms.score}`
      : pts > 0
        ? `Plus ${pts}, total ${ms.score}`
        : `Zéro, total ${ms.score}`;

    return { speech, toast, matchFinished: false };
  },

  getActorDisplay(match) {
    const ms = match.modeState;
    const color = getJdcColorLabel(ms.score);
    const metaParts = [
      `Couleur ${color}`,
      `${ms.doublesHit} dbl`
    ];
    if (ms.shanghais > 0) metaParts.push(`SH ×${ms.shanghais}`);
    return {
      score: ms.score,
      meta: metaParts.join(' · ')
    };
  },

  renderExtraHud(match) {
    const ms = match.modeState;
    const idx = Math.min(ms.visitIndex, TOTAL_VISITS - 1);
    const visit = VISITS[idx];
    const pct = Math.min(100, Math.round(((idx + 1) / TOTAL_VISITS) * 100));
    const barColor = getPhaseBarColor(visit.phase);

    let leftHTML = '';
    let pillsHTML = '';

    if (visit.type === 'doubles') {
      const results = match.turn.meta?.results || [null, null, null];
      const nextIdx = match.turn.locked ? -1 : (match.turn.darts?.length || 0);
      leftHTML = `<span class="text-xs fw-bold">Phase 2/3 · <span style="color:var(--info);">Doubles</span></span>`;

      pillsHTML = visit.targets.map((t, i) => {
        const lbl = formatDoubleTarget(t);
        const res = results[i];
        const isCurrent = i === nextIdx;
        let style = 'padding:2px 8px;border-radius:999px;background:var(--bg-surface-2);color:var(--text-muted);font-weight:700;font-size:0.72rem;border:1px solid var(--border);';

        if (res === 'hit') {
          style = 'padding:2px 8px;border-radius:999px;background:var(--success);color:#fff;font-weight:800;font-size:0.72rem;';
        } else if (res === 'miss') {
          style = 'padding:2px 8px;border-radius:999px;background:var(--bg-surface-2);color:var(--text-muted);font-weight:700;font-size:0.72rem;border:1px solid var(--border);opacity:0.42;text-decoration:line-through;';
        } else if (isCurrent) {
          style = `padding:2px 9px;border-radius:999px;background:${t === 25 ? 'var(--accent)' : 'var(--info)'};color:#fff;font-weight:900;font-size:0.74rem;`;
        }
        return `<span class="tabular" style="${style}">${lbl}</span>`;
      }).join('');
    } else {
      const target = visit.target;
      const hitRings = match.turn.meta?.hitRings || { 1: false, 2: false, 3: false };
      leftHTML = `<span class="text-xs fw-bold">Phase ${visit.phase}/3 · Vise <span style="color:${barColor};">${target}</span> <span class="text-faint">(SH +100)</span></span>`;

      pillsHTML = [
        { mult: 1, label: String(target), color: 'var(--accent)' },
        { mult: 2, label: `D${target}`, color: 'var(--info)' },
        { mult: 3, label: `T${target}`, color: 'var(--warning)' }
      ].map((item) => {
        const done = Boolean(hitRings[item.mult]);
        const style = done
          ? `padding:2px 8px;border-radius:999px;background:${item.color};color:#fff;font-weight:800;font-size:0.72rem;`
          : 'padding:2px 8px;border-radius:999px;background:var(--bg-surface-2);color:var(--text-muted);font-weight:700;font-size:0.72rem;border:1px solid var(--border);';
        return `<span class="tabular" style="${style}">${item.label}</span>`;
      }).join('');
    }

    return (
      `<div style="display:flex;flex-direction:column;gap:5px;padding:6px 10px;border-radius:var(--radius-md);background:var(--bg-surface);border:1px solid var(--border);">` +
        `<div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;">` +
          leftHTML +
          `<div style="display:flex;align-items:center;gap:4px;">${pillsHTML}</div>` +
        `</div>` +
        `<div style="height:4px;border-radius:999px;background:var(--bg-surface-3);overflow:hidden;">` +
          `<div style="height:100%;width:${pct}%;background:${barColor};transition:width 180ms ease;"></div>` +
        `</div>` +
      `</div>`
    );
  },

  getBoardState(match) {
    if (match.turn.locked) return {};
    const visit = VISITS[match.modeState.visitIndex];
    if (!visit) return {};
    if (visit.type === 'shanghai') {
      return { suggested: [`SECTOR_${visit.target}`] };
    }
    const target = visit.targets[match.turn.darts.length];
    if (target === undefined) return {};
    return { suggested: [target === 25 ? 'DBULL' : `D${target}`] };
  },

  getRankings(match) {
    const ms = match.modeState;
    const actor = match.actors[0];
    const detail = ms.finished
      ? `Couleur ${getJdcColorLabel(ms.score)} · ${ms.doublesHit}/21 dbl${ms.shanghais > 0 ? ` · ${ms.shanghais} SH` : ''}`
      : `Interrompu (${ms.visitsDone}/${TOTAL_VISITS} volées)`;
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

  getPlayerMatchStats(match, player) {
    const ms = match.modeState;
    const darts = Number(player?.dartsThrown) || 0;
    const accuracy = darts > 0 ? Math.round((ms.hits / darts) * 100) : 0;
    return {
      finished: Boolean(ms.finished),
      score: ms.score,
      phase1: ms.phaseScores[0],
      phase2: ms.phaseScores[1],
      phase3: ms.phaseScores[2],
      hits: ms.hits,
      doublesHit: ms.doublesHit,
      bullHit: Boolean(ms.bullHit),
      shanghais: ms.shanghais,
      visitsDone: ms.visitsDone,
      accuracy
    };
  },

  getPlayerStatBoxes(pl) {
    const m = pl.modeStats || {};
    return [
      { label: 'Score', value: String(m.score || 0) },
      { label: 'Doubles', value: `${m.doublesHit || 0}/21` },
      { label: 'Shanghais', value: String(m.shanghais || 0) },
      { label: 'Phases (1·2·3)', value: `${m.phase1 || 0}·${m.phase2 || 0}·${m.phase3 || 0}` }
    ];
  }
};
