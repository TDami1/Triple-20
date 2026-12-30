/* ==========================================================================
   TRIPLE 20 — Statistiques par mode, Heatmaps, Grades & Courbes d'évolution
   ========================================================================== */

import { isTrainingMode, evaluateTrainingGrade } from './training.js';
import {
  computePrecisionStats,
  computeRelativeStats,
  getModePrecisionConfig,
  getDefaultTargetForMode
} from './precision.js';

export function classifyZone(code) {
  if (!code || code === 'MISS') return 'miss';
  if (code === 'DBULL') return 'bullseye';
  if (code === 'SBULL') return 'bull';
  if (code.startsWith('T')) return 'triple';
  if (code.startsWith('D')) return 'double';
  if (code.startsWith('S')) return 'single';
  return 'miss';
}

export function formatZoneLabel(code) {
  if (!code || code === 'MISS') return 'Miss';
  if (code === 'DBULL') return 'Bulle (50)';
  if (code === 'SBULL') return 'Bulle ext. (25)';
  return code;
}

export function mergeZoneHits(target, source) {
  if (!source || typeof source !== 'object') return target;
  for (const [zone, count] of Object.entries(source)) {
    const val = Number(count) || 0;
    if (val > 0) {
      target[zone] = (target[zone] || 0) + val;
    }
  }
  return target;
}

export function mergeHitPoints(target, source, maxAbs = 1.6) {
  if (!Array.isArray(source) || source.length === 0) return target;
  for (const pt of source) {
    if (!Array.isArray(pt) || pt.length < 2) continue;
    const x = Number(pt[0]);
    const y = Number(pt[1]);
    if (!Number.isFinite(x) || !Number.isFinite(y)) continue;
    if (Math.abs(x) > maxAbs || Math.abs(y) > maxAbs) continue;
    target.push([x, y]);
  }
  return target;
}

export function mergeRelPoints(target, source) {
  return mergeHitPoints(target, source, 2.6);
}

export function computeDistribution(hitsByZone) {
  const counts = { single: 0, double: 0, triple: 0, bull: 0, bullseye: 0, miss: 0 };
  if (hitsByZone && typeof hitsByZone === 'object') {
    for (const [zone, raw] of Object.entries(hitsByZone)) {
      const n = Number(raw) || 0;
      if (n <= 0) continue;
      const cat = classifyZone(zone);
      if (cat === 'bullseye') {
        counts.bull += n;
        counts.bullseye += n;
      } else {
        counts[cat] += n;
      }
    }
  }

  const total = counts.single + counts.double + counts.triple + counts.bull + counts.miss;
  const pct = (v) => (total > 0 ? Math.round((v / total) * 100) : 0);

  return {
    ...counts,
    total,
    pct: {
      single: pct(counts.single),
      double: pct(counts.double),
      triple: pct(counts.triple),
      bull: pct(counts.bull),
      miss: pct(counts.miss)
    }
  };
}

export function buildZoneHeatmapData(hitsByZone) {
  const counts = {};
  let max = 0;
  let total = 0;
  let topZone = null;
  let topCount = 0;

  if (hitsByZone && typeof hitsByZone === 'object') {
    for (const [zone, raw] of Object.entries(hitsByZone)) {
      const n = Number(raw) || 0;
      if (n <= 0) continue;
      counts[zone] = n;
      total += n;
      if (n > max) max = n;
      if (zone !== 'MISS' && n > topCount) {
        topCount = n;
        topZone = zone;
      }
    }
  }

  if (!topZone && counts.MISS) {
    topZone = 'MISS';
    topCount = counts.MISS;
  }

  return { counts, max, total, topZone, topCount };
}

export function getHeatColor(ratio) {
  const r = Math.min(1, Math.max(0, Number(ratio) || 0));
  if (r <= 0) return 'transparent';
  if (r < 0.35) {
    const alpha = 0.25 + (r / 0.35) * 0.45;
    return `rgba(56, 189, 248, ${alpha.toFixed(2)})`;
  }
  if (r < 0.7) {
    const t = (r - 0.35) / 0.35;
    const red = Math.round(56 + (245 - 56) * t);
    const green = Math.round(189 + (158 - 189) * t);
    const blue = Math.round(248 + (11 - 248) * t);
    return `rgba(${red}, ${green}, ${blue}, 0.76)`;
  }
  const t = (r - 0.7) / 0.3;
  const red = Math.round(245 + (239 - 245) * t);
  const green = Math.round(158 + (68 - 158) * t);
  const blue = Math.round(11 + (68 - 11) * t);
  return `rgba(${red}, ${green}, ${blue}, 0.88)`;
}

function getCountUpRounds(entry, player) {
  const raw = Number(entry.options?.rounds);
  if (Number.isFinite(raw) && raw > 0) return Math.round(raw);
  if (typeof entry.subtitle === 'string') {
    const slashMatch = entry.subtitle.match(/\/\s*(\d+)/);
    if (slashMatch) return Number(slashMatch[1]);
    const wordMatch = entry.subtitle.match(/(\d+)\s*tours?/i);
    if (wordMatch) return Number(wordMatch[1]);
  }
  const fromDarts = Math.round((Number(player.dartsThrown) || 0) / 3);
  return fromDarts > 0 ? fromDarts : 8;
}

/**
 * Résumé léger d'un profil (aucune moyenne globale entre modes).
 */
export function getProfileSummary(history, profileId) {
  let matchesPlayed = 0;
  let totalDarts = 0;
  const modesSet = new Set();

  for (const entry of history) {
    if (entry.recordStats === false) continue;
    const p = entry.players?.find((pl) => pl.profileId === profileId && !pl.isGuest);
    if (!p) continue;
    matchesPlayed++;
    totalDarts += Number(p.dartsThrown) || 0;
    modesSet.add(entry.modeId);
  }

  return {
    matchesPlayed,
    totalDarts,
    modesPlayed: Array.from(modesSet)
  };
}

/**
 * Statistiques complètes d'un profil pour UN mode donné.
 * @param {Array} history Liste triée du plus récent au plus ancien
 * @param {string} profileId
 * @param {string} modeId
 * @param {'all'|'10'|'1'} heatmapScope
 * @param {string} precisionFocus Cible d'analyse ('auto', 'none', 'T20', 'BULL', etc.)
 * @param {number|'ALL'|null} targetFilter Filtre de cible pour 100 fléchettes
 */
export function computeProfileModeStats(
  history,
  profileId,
  modeId,
  heatmapScope = 'all',
  precisionFocus = 'auto',
  targetFilter = null
) {
  const allEntries = [];
  for (const entry of history) {
    if (entry.recordStats === false || entry.modeId !== modeId) continue;
    const p = entry.players?.find((pl) => pl.profileId === profileId && !pl.isGuest);
    if (p) allEntries.push({ entry, player: p });
  }

  if (allEntries.length === 0) {
    return null;
  }

  // Filtre par cible pour 100 fléchettes (évite de mélanger les nuages de numéros différents)
  let availableModeTargets = [];
  let activeTargetFilter = null;
  let entries = allEntries;

  if (modeId === 'hundredDarts') {
    const countsByTarget = new Map();
    for (const { entry } of allEntries) {
      const t = Number(entry.options?.target);
      if (!Number.isFinite(t) || t <= 0) continue;
      countsByTarget.set(t, (countsByTarget.get(t) || 0) + 1);
    }
    availableModeTargets = Array.from(countsByTarget.entries())
      .sort((a, b) => b[1] - a[1] || a[0] - b[0])
      .map(([value, count]) => ({
        value,
        label: value === 25 ? 'Bulle' : String(value),
        count
      }));

    if (availableModeTargets.length > 1) {
      const reqNum = Number(targetFilter);
      if (targetFilter === 'ALL') {
        activeTargetFilter = null;
      } else if (targetFilter !== null && targetFilter !== '' && Number.isFinite(reqNum) && countsByTarget.has(reqNum)) {
        activeTargetFilter = reqNum;
      } else {
        const latestTarget = Number(allEntries[0]?.entry?.options?.target);
        activeTargetFilter = Number.isFinite(latestTarget) && countsByTarget.has(latestTarget)
          ? latestTarget
          : availableModeTargets[0].value;
      }
      if (activeTargetFilter !== null) {
        entries = allEntries.filter(({ entry }) => Number(entry.options?.target) === activeTargetFilter);
      }
    } else if (availableModeTargets.length === 1) {
      activeTargetFilter = availableModeTargets[0].value;
    }
  }

  let multiMatches = 0;
  let multiWins = 0;
  let totalDarts = 0;
  let durationSum = 0;
  let durationCount = 0;

  for (const { entry, player } of entries) {
    const competitorCount = Array.isArray(entry.rankings) && entry.rankings.length > 0
      ? entry.rankings.length
      : (entry.players || []).length;
    if (modeId !== 'freePlay' && competitorCount > 1) {
      multiMatches++;
      if (player.isWinner) multiWins++;
    }
    totalDarts += Number(player.dartsThrown) || 0;
    const dur = Number(entry.durationMs) || 0;
    if (dur > 0) {
      durationSum += dur;
      durationCount++;
    }
  }

  // Grades d'entraînement (meilleur et dernier, calculés à la volée)
  let bestGrade = null;
  let lastGrade = null;
  if (isTrainingMode(modeId)) {
    for (const { entry, player } of entries) {
      const grade = evaluateTrainingGrade(modeId, player.modeStats, entry.options);
      if (!grade) continue;
      if (!lastGrade) lastGrade = grade;
      if (
        !bestGrade ||
        grade.level > bestGrade.level ||
        (grade.level === bestGrade.level && grade.metricValue > bestGrade.metricValue)
      ) {
        bestGrade = grade;
      }
    }
  }

  // Répartition, heatmap par zones, impacts précis et décalages relatifs filtrés
  const sliceCount = heatmapScope === '1' ? 1 : heatmapScope === '10' ? 10 : entries.length;
  const scopedLimit = Math.min(sliceCount, entries.length);
  const scopedHits = {};
  const scopedPoints = [];
  const scopedRelPoints = [];

  for (let i = 0; i < scopedLimit; i++) {
    mergeZoneHits(scopedHits, entries[i].player.hitsByZone);
  }
  for (let i = scopedLimit - 1; i >= 0; i--) {
    mergeHitPoints(scopedPoints, entries[i].player.hitPoints);
    mergeRelPoints(scopedRelPoints, entries[i].player.relPoints);
  }

  const precisionConfig = getModePrecisionConfig(modeId);
  let precisionOptions = entries[0]?.entry?.options || {};
  let preferredTarget = null;

  if (modeId === 'hundredDarts') {
    if (activeTargetFilter !== null) {
      precisionOptions = { target: activeTargetFilter };
      preferredTarget = getDefaultTargetForMode(modeId, precisionOptions);
    } else {
      precisionOptions = { __mixedTargets: true };
      preferredTarget = null;
    }
  } else {
    preferredTarget = getDefaultTargetForMode(modeId, precisionOptions);
  }

  const distribution = computeDistribution(scopedHits);
  const heatmap = buildZoneHeatmapData(scopedHits);
  const precision = computePrecisionStats(scopedPoints, {
    modeId,
    options: precisionOptions,
    focus: precisionFocus,
    preferredTarget
  });
  const relativePrecision = precisionConfig.allowRelative || scopedRelPoints.length > 0
    ? computeRelativeStats(scopedRelPoints)
    : null;

  // Ordre chronologique (ancien -> récent) pour les courbes d'évolution
  const chrono = [...entries].reverse();
  const recent = chrono.slice(-15);

  const { specific, trend } = buildModeSpecificStats(modeId, entries, recent, heatmap, totalDarts);
  const winRate = multiMatches > 0 ? Math.round((multiWins / multiMatches) * 100) : 0;

  return {
    modeId,
    matchesPlayed: entries.length,
    totalModeMatches: allEntries.length,
    multiMatches,
    multiWins,
    wins: multiWins,
    winRate,
    totalDarts,
    avgDurationMs: durationCount > 0 ? Math.round(durationSum / durationCount) : 0,
    bestGrade,
    lastGrade,
    distribution,
    heatmap,
    precisionConfig,
    hitPoints: scopedPoints,
    relPoints: scopedRelPoints,
    precision,
    relativePrecision,
    availableModeTargets,
    activeTargetFilter,
    specific,
    trend
  };
}

function buildModeSpecificStats(modeId, entries, recent, heatmap, totalDarts) {
  const specific = [];
  let trend = null;

  if (modeId === 'x01') {
    let totalPoints = 0;
    let bestTurn = 0;
    let highestCheckout = 0;
    let bestLeg = Infinity;
    let tons = 0;
    let ton40 = 0;
    let max180 = 0;
    let doubleAttempts = 0;
    let doubleHits = 0;

    for (const { player } of entries) {
      const m = player.modeStats || {};
      totalPoints += Number(m.totalPoints) || 0;
      bestTurn = Math.max(bestTurn, Number(m.bestTurn) || 0);
      highestCheckout = Math.max(highestCheckout, Number(m.highestCheckout) || 0);
      if (m.bestLegDarts && m.bestLegDarts < bestLeg) bestLeg = m.bestLegDarts;
      tons += Number(m.tons) || 0;
      ton40 += Number(m.ton40) || 0;
      max180 += Number(m.max180) || 0;
      doubleAttempts += Number(m.doubleAttempts) || 0;
      doubleHits += Number(m.doubleHits) || 0;
    }

    const avg1 = totalDarts > 0 ? totalPoints / totalDarts : 0;
    const avg3 = avg1 * 3;
    const doublePct = doubleAttempts > 0 ? `${Math.round((doubleHits / doubleAttempts) * 100)}%` : '—';

    specific.push(
      { label: 'Moy. 3 flèches', value: avg3.toFixed(1) },
      { label: 'Moy. 1 flèche', value: avg1.toFixed(1) },
      { label: 'Meilleure volée', value: String(bestTurn) },
      { label: 'Plus haut checkout', value: highestCheckout > 0 ? String(highestCheckout) : '—' },
      { label: 'Meilleure manche', value: bestLeg < Infinity ? `${bestLeg} fl.` : '—' },
      { label: 'Réussite doubles', value: doublePct },
      { label: '100+ / 140+', value: `${tons} / ${ton40}` },
      { label: '180', value: String(max180) }
    );

    trend = {
      label: 'Évolution de la moyenne (3 flèches)',
      points: recent.map(({ entry, player }) => ({
        value: Number((player.modeStats?.avg3 ?? 0).toFixed(1)),
        date: entry.finishedAt
      }))
    };
  } else if (modeId === 'cricket') {
    let totalMarks = 0;
    let totalTurns = 0;
    let bestTurnMarks = 0;
    let bestScore = 0;

    for (const { player } of entries) {
      const m = player.modeStats || {};
      totalMarks += Number(m.totalMarks) || 0;
      totalTurns += Number(m.turns) || 0;
      bestTurnMarks = Math.max(bestTurnMarks, Number(m.bestTurnMarks) || 0);
      bestScore = Math.max(bestScore, Number(m.points) || 0);
    }

    const mpr = totalTurns > 0 ? totalMarks / totalTurns : 0;
    specific.push(
      { label: 'MPR (marques/tour)', value: mpr.toFixed(2) },
      { label: 'Total marques', value: String(totalMarks) },
      { label: 'Meilleur tour', value: `${bestTurnMarks} m.` },
      { label: 'Meilleur score', value: String(bestScore) }
    );

    trend = {
      label: 'Évolution du MPR (marques par tour)',
      points: recent.map(({ entry, player }) => ({
        value: Number((player.modeStats?.mpr ?? 0).toFixed(2)),
        date: entry.finishedAt
      }))
    };
  } else if (modeId === 'countUp') {
    let bestScore = 0;
    let sumScores = 0;
    let bestTurn = 0;
    const byRounds = new Map();

    for (const { entry, player } of entries) {
      const m = player.modeStats || {};
      const sc = Number(m.score) || 0;
      sumScores += sc;
      bestScore = Math.max(bestScore, sc);
      bestTurn = Math.max(bestTurn, Number(m.bestTurn) || 0);

      const rounds = getCountUpRounds(entry, player);
      const group = byRounds.get(rounds) || { sum: 0, count: 0, best: 0 };
      group.sum += sc;
      group.count += 1;
      group.best = Math.max(group.best, sc);
      byRounds.set(rounds, group);
    }

    const avg3 = totalDarts > 0 ? (sumScores / totalDarts) * 3 : 0;
    const roundKeys = Array.from(byRounds.keys()).sort((a, b) => a - b);

    if (roundKeys.length <= 1) {
      const onlyRounds = roundKeys[0] || 8;
      const avgScore = Math.round(sumScores / entries.length);
      specific.push(
        { label: `Meilleur (${onlyRounds} t.)`, value: String(bestScore) },
        { label: 'Score moyen', value: String(avgScore) },
        { label: 'Moy. 3 flèches', value: avg3.toFixed(1) },
        { label: 'Meilleure volée', value: String(bestTurn) }
      );
      trend = {
        label: `Évolution du score (${onlyRounds} tours)`,
        points: recent.map(({ entry, player }) => ({
          value: Number(player.modeStats?.score) || 0,
          date: entry.finishedAt
        }))
      };
    } else {
      specific.push(
        { label: 'Moy. 3 flèches', value: avg3.toFixed(1) },
        { label: 'Meilleure volée', value: String(bestTurn) }
      );
      for (const r of roundKeys) {
        const g = byRounds.get(r);
        specific.push({
          label: `Moy. ${r} t. (max ${g.best})`,
          value: String(Math.round(g.sum / g.count))
        });
      }
      trend = {
        label: 'Évolution de la moyenne (3 flèches)',
        points: recent.map(({ entry, player }) => {
          const darts = Number(player.dartsThrown) || 0;
          const sc = Number(player.modeStats?.score) || 0;
          return {
            value: darts > 0 ? Number(((sc / darts) * 3).toFixed(1)) : 0,
            date: entry.finishedAt
          };
        })
      };
    }
  } else if (modeId === 'game121') {
    let maxCleared = 0;
    let totalCleared = 0;
    let totalAttempts = 0;
    let bestCheckoutDarts = Infinity;
    let bestTurn = 0;

    for (const { player } of entries) {
      const m = player.modeStats || {};
      maxCleared = Math.max(maxCleared, Number(m.maxCleared) || 0);
      totalCleared += Number(m.cleared) || 0;
      const done = Number(m.attemptsDone ?? ((Number(m.cleared) || 0) + (Number(m.failed) || 0))) || 0;
      totalAttempts += done;
      if (m.bestCheckoutDarts && m.bestCheckoutDarts < bestCheckoutDarts) {
        bestCheckoutDarts = m.bestCheckoutDarts;
      }
      bestTurn = Math.max(bestTurn, Number(m.bestTurn) || 0);
    }

    const rate = totalAttempts > 0 ? Math.round((totalCleared / totalAttempts) * 100) : 0;
    specific.push(
      { label: 'Plus haut sorti', value: maxCleared > 0 ? String(maxCleared) : '—' },
      { label: 'Réussite', value: `${rate}% (${totalCleared}/${totalAttempts})` },
      { label: 'Sortie la + rapide', value: bestCheckoutDarts < Infinity ? `${bestCheckoutDarts} fl.` : '—' },
      { label: 'Meilleure volée', value: String(bestTurn) }
    );

    trend = {
      label: 'Évolution de la réussite (%)',
      points: recent.map(({ entry, player }) => ({
        value: Number(player.modeStats?.clearRate) || 0,
        date: entry.finishedAt
      }))
    };
  } else if (modeId === 'catch40') {
    let bestRaw = 0;
    let sumRaw = 0;
    let bestNorm = 0;
    let sumNorm = 0;
    let validCount = 0;
    let totalCleared = 0;
    let totalDone = 0;
    let twoDartOuts = 0;
    let allFull = true;

    for (const { entry, player } of entries) {
      const m = player.modeStats || {};
      const sc = Number(m.score) || 0;
      const done = Number(m.targetsDone) || 0;
      const isFull = (m.format || entry.options?.format) === 'full' && done === 40;
      if (!isFull) allFull = false;

      bestRaw = Math.max(bestRaw, sc);
      sumRaw += sc;
      totalCleared += Number(m.cleared) || 0;
      totalDone += done;
      twoDartOuts += Number(m.twoDartOuts) || 0;

      if (done > 0) {
        const norm = Number(m.normalizedScore ?? Math.round((sc / done) * 40)) || 0;
        bestNorm = Math.max(bestNorm, norm);
        sumNorm += norm;
        validCount++;
      }
    }

    const avgRaw = Math.round(sumRaw / entries.length);
    const avgNorm = validCount > 0 ? Math.round(sumNorm / validCount) : 0;
    const rate = totalDone > 0 ? Math.round((totalCleared / totalDone) * 100) : 0;

    specific.push(
      allFull
        ? { label: 'Meilleur score', value: String(bestRaw) }
        : { label: 'Record (éq. 40)', value: String(bestNorm) },
      allFull
        ? { label: 'Score moyen', value: String(avgRaw) }
        : { label: 'Moyenne (éq. 40)', value: String(avgNorm) },
      { label: 'Sorties réussies', value: `${rate}% (${totalCleared}/${totalDone})` },
      { label: 'Sorties en 2 fl.', value: String(twoDartOuts) }
    );

    trend = {
      label: allFull ? 'Évolution du score final' : 'Évolution du score (éq. 40)',
      points: recent.map(({ entry, player }) => {
        const m = player.modeStats || {};
        const sc = Number(m.score) || 0;
        const done = Number(m.targetsDone) || 0;
        const val = allFull
          ? sc
          : (done > 0 ? (Number(m.normalizedScore ?? Math.round((sc / done) * 40)) || 0) : 0);
        return { value: val, date: entry.finishedAt };
      })
    };
  } else if (modeId === 'jdc') {
    const finishedEntries = entries.filter(({ player }) => player.modeStats?.finished !== false);
    const pool = finishedEntries.length > 0 ? finishedEntries : entries;

    let bestScore = 0;
    let sumScore = 0;
    for (const { player } of pool) {
      const sc = Number(player.modeStats?.score) || 0;
      bestScore = Math.max(bestScore, sc);
      sumScore += sc;
    }

    let totalDoubles = 0;
    let totalShanghais = 0;
    for (const { player } of entries) {
      const m = player.modeStats || {};
      totalDoubles += Number(m.doublesHit) || 0;
      totalShanghais += Number(m.shanghais) || 0;
    }

    const avgScore = Math.round(sumScore / pool.length);
    specific.push(
      { label: 'Meilleur score', value: String(bestScore) },
      { label: 'Score moyen', value: finishedEntries.length > 0 ? String(avgScore) : '—' },
      { label: 'Doubles touchés', value: String(totalDoubles) },
      { label: 'Shanghais', value: String(totalShanghais) }
    );

    const recentFinished = recent.filter(({ player }) => player.modeStats?.finished !== false);
    const trendPool = recentFinished.length >= 2 ? recentFinished : recent;
    trend = {
      label: 'Évolution du score JDC',
      points: trendPool.map(({ entry, player }) => ({
        value: Number(player.modeStats?.score) || 0,
        date: entry.finishedAt
      }))
    };
  } else if (modeId === 'routine') {
    let bestScore = 0;
    let sumScore = 0;
    let finishedCount = 0;

    const finishedEntries = entries.filter(({ player }) => Boolean(player.modeStats?.finished));
    const pool = finishedEntries.length > 0 ? finishedEntries : entries;

    for (const { player } of pool) {
      const sc = Number(player.modeStats?.score) || 0;
      bestScore = Math.max(bestScore, sc);
      sumScore += sc;
    }
    finishedCount = finishedEntries.length;

    const avgScore = Math.round(sumScore / pool.length);
    const avgDarts = Math.round(totalDarts / entries.length);

    specific.push(
      { label: 'Meilleur score', value: `${bestScore}/100` },
      { label: 'Score moyen', value: `${avgScore}/100` },
      { label: 'Terminées', value: `${finishedCount}/${entries.length}` },
      { label: 'Fl. / séance', value: String(avgDarts) }
    );

    trend = {
      label: 'Évolution du score (/100)',
      points: recent.map(({ entry, player }) => ({
        value: Number(player.modeStats?.score) || 0,
        date: entry.finishedAt
      }))
    };
  } else if (modeId === 'aroundTheClock') {
    let totalHits = 0;
    let finishedCount = 0;
    let bestDarts = Infinity;
    let bestTurnSteps = 0;

    for (const { player } of entries) {
      const m = player.modeStats || {};
      totalHits += Number(m.hits) || 0;
      if (m.finished) {
        finishedCount += 1;
        if (m.dartsToFinish && m.dartsToFinish < bestDarts) {
          bestDarts = m.dartsToFinish;
        }
      }
      bestTurnSteps = Math.max(bestTurnSteps, Number(m.bestTurnSteps) || 0);
    }

    const accuracy = totalDarts > 0 ? Math.round((totalHits / totalDarts) * 100) : 0;
    specific.push(
      { label: 'Précision', value: `${accuracy}%` },
      { label: 'Terminés', value: `${finishedCount}/${entries.length}` },
      { label: 'Meilleur chrono', value: bestDarts < Infinity ? `${bestDarts} fl.` : '—' },
      { label: 'Meilleur tour', value: bestTurnSteps > 0 ? `+${bestTurnSteps}` : '0' }
    );

    trend = {
      label: 'Évolution de la précision (%)',
      points: recent.map(({ entry, player }) => ({
        value: Number(player.modeStats?.accuracy) || 0,
        date: entry.finishedAt
      }))
    };
  } else if (modeId === 'bobs27') {
    let bestScore = -Infinity;
    let sumScores = 0;
    let totalHits = 0;
    let finishedCount = 0;

    for (const { player } of entries) {
      const m = player.modeStats || {};
      const sc = Number(m.score ?? 27);
      bestScore = Math.max(bestScore, sc);
      sumScores += sc;
      totalHits += Number(m.hits) || 0;
      if (m.finished) finishedCount += 1;
    }

    const avgScore = Math.round(sumScores / entries.length);
    const accuracy = totalDarts > 0 ? Math.round((totalHits / totalDarts) * 100) : 0;
    specific.push(
      { label: 'Meilleur score', value: bestScore > -Infinity ? String(bestScore) : '—' },
      { label: 'Score moyen', value: String(avgScore) },
      { label: 'Précision doubles', value: `${accuracy}%` },
      { label: 'Terminées', value: `${finishedCount}/${entries.length}` }
    );

    trend = {
      label: 'Évolution du score final',
      points: recent.map(({ entry, player }) => ({
        value: Number(player.modeStats?.score ?? 27),
        date: entry.finishedAt
      }))
    };
  } else if (modeId === 'hundredDarts') {
    let bestScore = 0;
    let totalHits = 0;
    let bestTurn = 0;

    for (const { player } of entries) {
      const m = player.modeStats || {};
      bestScore = Math.max(bestScore, Number(m.score) || 0);
      totalHits += Number(m.hits) || 0;
      bestTurn = Math.max(bestTurn, Number(m.bestTurn) || 0);
    }

    const accuracy = totalDarts > 0 ? Math.round((totalHits / totalDarts) * 100) : 0;
    specific.push(
      { label: 'Meilleur score', value: String(bestScore) },
      { label: 'Total touches', value: String(totalHits) },
      { label: 'Réussite', value: `${accuracy}%` },
      { label: 'Meilleure volée', value: String(bestTurn) }
    );

    trend = {
      label: 'Évolution de la réussite (%)',
      points: recent.map(({ entry, player }) => ({
        value: Number(player.modeStats?.accuracy) || 0,
        date: entry.finishedAt
      }))
    };
  } else if (modeId === 'shanghai') {
    let bestScore = 0;
    let totalHits = 0;
    let bestTurn = 0;
    let shanghais = 0;

    for (const { player } of entries) {
      const m = player.modeStats || {};
      bestScore = Math.max(bestScore, Number(m.score) || 0);
      totalHits += Number(m.hits) || 0;
      bestTurn = Math.max(bestTurn, Number(m.bestTurn) || 0);
      shanghais += Number(m.shanghais) || 0;
    }

    const accuracy = totalDarts > 0 ? Math.round((totalHits / totalDarts) * 100) : 0;
    specific.push(
      { label: 'Meilleur score', value: String(bestScore) },
      { label: 'Meilleure volée', value: String(bestTurn) },
      { label: 'Précision', value: `${accuracy}%` },
      { label: 'Shanghais', value: String(shanghais) }
    );

    trend = {
      label: 'Évolution du score final',
      points: recent.map(({ entry, player }) => ({
        value: Number(player.modeStats?.score) || 0,
        date: entry.finishedAt
      }))
    };
  } else if (modeId === 'gotcha') {
    let weightedAvg3Sum = 0;
    let bestTurn = 0;
    let gotchasDealt = 0;
    let gotchasTaken = 0;

    for (const { player } of entries) {
      const m = player.modeStats || {};
      const darts = Number(player.dartsThrown) || 0;
      weightedAvg3Sum += (Number(m.avg3) || 0) * darts;
      bestTurn = Math.max(bestTurn, Number(m.bestTurn) || 0);
      gotchasDealt += Number(m.gotchasDealt) || 0;
      gotchasTaken += Number(m.gotchasTaken) || 0;
    }

    const avg3 = totalDarts > 0 ? weightedAvg3Sum / totalDarts : 0;
    specific.push(
      { label: 'Moy. 3 flèches', value: avg3.toFixed(1) },
      { label: 'Meilleure volée', value: String(bestTurn) },
      { label: 'Gotcha ! infligés', value: String(gotchasDealt) },
      { label: 'Gotcha ! subis', value: String(gotchasTaken) }
    );

    trend = {
      label: 'Évolution de la moyenne (3 flèches)',
      points: recent.map(({ entry, player }) => ({
        value: Number((player.modeStats?.avg3 ?? 0).toFixed(1)),
        date: entry.finishedAt
      }))
    };
  } else if (modeId === 'halveIt') {
    let bestScore = 0;
    let sumScores = 0;
    let contractsCleared = 0;
    let halves = 0;

    for (const { player } of entries) {
      const m = player.modeStats || {};
      const sc = Number(m.score) || 0;
      bestScore = Math.max(bestScore, sc);
      sumScores += sc;
      contractsCleared += Number(m.contractsCleared) || 0;
      halves += Number(m.halves) || 0;
    }

    const avgScore = Math.round(sumScores / entries.length);
    specific.push(
      { label: 'Meilleur score', value: String(bestScore) },
      { label: 'Score moyen', value: String(avgScore) },
      { label: 'Contrats réussis', value: String(contractsCleared) },
      { label: 'Divisions (÷2)', value: String(halves) }
    );

    trend = {
      label: 'Évolution du score final',
      points: recent.map(({ entry, player }) => ({
        value: Number(player.modeStats?.score) || 0,
        date: entry.finishedAt
      }))
    };
  } else if (modeId === 'killer') {
    let kills = 0;
    let damageDealt = 0;
    let selfDamage = 0;
    let killerCount = 0;

    for (const { player } of entries) {
      const m = player.modeStats || {};
      kills += Number(m.kills) || 0;
      damageDealt += Number(m.damageDealt) || 0;
      selfDamage += Number(m.selfDamage) || 0;
      if (m.isKiller) killerCount += 1;
    }

    specific.push(
      { label: 'Éliminations', value: String(kills) },
      { label: 'Vies retirées', value: String(damageDealt) },
      { label: 'Killer atteint', value: `${killerCount}/${entries.length}` },
      { label: 'Auto-dégâts', value: String(selfDamage) }
    );

    trend = {
      label: 'Évolution des vies retirées',
      points: recent.map(({ entry, player }) => ({
        value: Number(player.modeStats?.damageDealt) || 0,
        date: entry.finishedAt
      }))
    };
  } else if (modeId === 'domination') {
    let bestTerritories = 0;
    let captures = 0;
    let steals = 0;
    let upgrades = 0;

    for (const { player } of entries) {
      const m = player.modeStats || {};
      bestTerritories = Math.max(bestTerritories, Number(m.territories) || 0);
      captures += Number(m.captures) || 0;
      steals += Number(m.steals) || 0;
      upgrades += Number(m.upgrades) || 0;
    }

    specific.push(
      { label: 'Record secteurs', value: `${bestTerritories}/21` },
      { label: 'Total captures', value: String(captures) },
      { label: 'Total vols', value: String(steals) },
      { label: 'Renforts', value: String(upgrades) }
    );

    trend = {
      label: 'Évolution des secteurs contrôlés',
      points: recent.map(({ entry, player }) => ({
        value: Number(player.modeStats?.territories) || 0,
        date: entry.finishedAt
      }))
    };
  } else if (modeId === 'sniper') {
    let totalHits = 0;
    let bestStreak = 0;
    let bestGame = 0;

    for (const { player } of entries) {
      const m = player.modeStats || {};
      const h = Number(m.hits) || 0;
      totalHits += h;
      bestGame = Math.max(bestGame, h);
      bestStreak = Math.max(bestStreak, Number(m.bestStreak) || 0);
    }

    const accuracy = totalDarts > 0 ? Math.round((totalHits / totalDarts) * 100) : 0;
    specific.push(
      { label: 'Cibles touchées', value: String(totalHits) },
      { label: 'Précision', value: `${accuracy}%` },
      { label: 'Meilleur combo', value: bestStreak > 0 ? `×${bestStreak}` : '—' },
      { label: 'Record / partie', value: String(bestGame) }
    );

    trend = {
      label: 'Évolution de la précision (%)',
      points: recent.map(({ entry, player }) => ({
        value: Number(player.modeStats?.accuracy) || 0,
        date: entry.finishedAt
      }))
    };
  } else if (modeId === 'minefield') {
    let bestScore = 0;
    let sumScores = 0;
    let minesHit = 0;
    let pointsLost = 0;

    for (const { player } of entries) {
      const m = player.modeStats || {};
      const sc = Number(m.score) || 0;
      bestScore = Math.max(bestScore, sc);
      sumScores += sc;
      minesHit += Number(m.minesHit) || 0;
      pointsLost += Number(m.pointsLost) || 0;
    }

    const avgScore = Math.round(sumScores / entries.length);
    specific.push(
      { label: 'Meilleur score', value: String(bestScore) },
      { label: 'Score moyen', value: String(avgScore) },
      { label: 'Mines touchées', value: String(minesHit) },
      { label: 'Points perdus', value: pointsLost > 0 ? `-${pointsLost}` : '0' }
    );

    trend = {
      label: 'Évolution du score final',
      points: recent.map(({ entry, player }) => ({
        value: Number(player.modeStats?.score) || 0,
        date: entry.finishedAt
      }))
    };
  } else if (modeId === 'challenge') {
    let totalCleared = 0;
    let totalTurns = 0;
    let bestStreak = 0;
    let rawPoints = 0;

    for (const { player } of entries) {
      const m = player.modeStats || {};
      totalCleared += Number(m.cleared) || 0;
      totalTurns += Number(m.turns) || 0;
      bestStreak = Math.max(bestStreak, Number(m.bestStreak) || 0);
      rawPoints += Number(m.rawPoints) || 0;
    }

    const rate = totalTurns > 0 ? Math.round((totalCleared / totalTurns) * 100) : 0;
    specific.push(
      { label: 'Défis réussis', value: `${totalCleared}/${totalTurns}` },
      { label: 'Taux de réussite', value: `${rate}%` },
      { label: 'Meilleure série', value: bestStreak > 0 ? `×${bestStreak}` : '—' },
      { label: 'Cumul points', value: String(rawPoints) }
    );

    trend = {
      label: 'Évolution des défis réussis (%)',
      points: recent.map(({ entry, player }) => {
        const m = player.modeStats || {};
        const turns = Number(m.turns) || 0;
        const cleared = Number(m.cleared) || 0;
        return {
          value: turns > 0 ? Math.round((cleared / turns) * 100) : 0,
          date: entry.finishedAt
        };
      })
    };
  } else if (modeId === 'freePlay') {
    let totalPoints = 0;
    let bestTurn = 0;
    for (const { player } of entries) {
      const m = player.modeStats || {};
      totalPoints += Number(m.totalPoints) || 0;
      bestTurn = Math.max(bestTurn, Number(m.bestTurn) || 0);
    }
    const avg3 = totalDarts > 0 ? (totalPoints / totalDarts) * 3 : 0;
    specific.push(
      { label: 'Sessions', value: String(entries.length) },
      { label: 'Cumul points', value: String(totalPoints) },
      { label: 'Moy. 3 flèches', value: avg3.toFixed(1) },
      { label: 'Zone favorite', value: heatmap.topZone ? formatZoneLabel(heatmap.topZone) : '—' },
      { label: 'Meilleure volée', value: String(bestTurn) }
    );
  } else {
    // Fallback générique pour d'éventuels modes ajoutés plus tard
    let bestMetric = -Infinity;
    let bestLabel = 'Meilleur score';
    const pts = [];

    for (const { entry, player } of recent) {
      const m = player.modeStats || {};
      if (typeof m.primaryValue === 'number') {
        if (m.primaryLabel) bestLabel = m.primaryLabel;
        bestMetric = Math.max(bestMetric, m.primaryValue);
        pts.push({ value: m.primaryValue, date: entry.finishedAt });
      }
    }

    if (bestMetric > -Infinity) {
      specific.push({ label: bestLabel, value: String(bestMetric) });
    }
    specific.push({
      label: 'Zone favorite',
      value: heatmap.topZone ? formatZoneLabel(heatmap.topZone) : '—'
    });

    if (pts.length >= 2) {
      trend = { label: `Évolution — ${bestLabel}`, points: pts };
    }
  }

  return { specific, trend };
}

export function formatShortDate(ts) {
  if (!ts) return '';
  try {
    return new Intl.DateTimeFormat('fr-FR', {
      day: '2-digit',
      month: '2-digit',
      hour: '2-digit',
      minute: '2-digit'
    }).format(new Date(ts));
  } catch {
    return '';
  }
}

export function formatDuration(ms) {
  const totalSec = Math.max(0, Math.floor((Number(ms) || 0) / 1000));
  const min = Math.floor(totalSec / 60);
  const sec = totalSec % 60;
  if (min < 60) return `${min} min ${String(sec).padStart(2, '0')} s`;
  const h = Math.floor(min / 60);
  const remMin = min % 60;
  return `${h} h ${String(remMin).padStart(2, '0')}`;
}
