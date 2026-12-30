/* ==========================================================================
   TRIPLE 20 — Précision (x, y), Barycentre, Groupement & Diagnostic de dérive
   ========================================================================== */

export const BOARD_ORDER = [20, 1, 18, 4, 13, 6, 10, 15, 2, 17, 3, 19, 7, 16, 8, 11, 14, 9, 12, 5];

export const BOARD_SVG_SIZE = 500;
export const BOARD_CX = 250;
export const BOARD_CY = 250;

export const BOARD_RADII = {
  miss: 244,
  numbers: 216,
  doubleOut: 188,
  doubleIn: 172,
  tripleOut: 120,
  tripleIn: 104,
  bull: 24,
  bullseye: 11
};

// Rayon officiel du bord extérieur du double (utilisé pour l'échelle indicative en mm)
export const OFFICIAL_DOUBLE_OUT_MM = 170;
export const MIN_DIAGNOSTIC_POINTS = 5;

const PRIMARY_TARGET_IDS = ['T20', 'T19', 'T18', 'T17', 'BULL', 'D20', 'D16', 'D8'];
const TARGET_CACHE = new Map();

function round3(n) {
  return Math.round(n * 1000) / 1000;
}

function polarNormalized(radiusSvg, degFromTop) {
  const rad = ((degFromTop - 90) * Math.PI) / 180;
  const r = radiusSvg / BOARD_RADII.doubleOut;
  return {
    x: r * Math.cos(rad),
    y: r * Math.sin(rad)
  };
}

export function normalizeSvgPoint(svgX, svgY) {
  const nx = (Number(svgX) - BOARD_CX) / BOARD_RADII.doubleOut;
  const ny = (Number(svgY) - BOARD_CY) / BOARD_RADII.doubleOut;
  if (!Number.isFinite(nx) || !Number.isFinite(ny)) return null;
  return [round3(nx), round3(ny)];
}

export function denormalizePoint(pt) {
  if (!Array.isArray(pt) || pt.length < 2) return null;
  const x = Number(pt[0]);
  const y = Number(pt[1]);
  if (!Number.isFinite(x) || !Number.isFinite(y)) return null;
  return {
    x: BOARD_CX + x * BOARD_RADII.doubleOut,
    y: BOARD_CY + y * BOARD_RADII.doubleOut
  };
}

export function sanitizePoints(rawPoints) {
  if (!Array.isArray(rawPoints) || rawPoints.length === 0) return [];
  const out = [];
  for (const pt of rawPoints) {
    if (!Array.isArray(pt) || pt.length < 2) continue;
    const x = Number(pt[0]);
    const y = Number(pt[1]);
    if (!Number.isFinite(x) || !Number.isFinite(y)) continue;
    if (Math.abs(x) > 1.6 || Math.abs(y) > 1.6) continue;
    out.push([x, y]);
  }
  return out;
}

export function normalizedPointToZone(nx, ny) {
  const dist = Math.hypot(nx, ny) * BOARD_RADII.doubleOut;
  if (dist > BOARD_RADII.doubleOut) {
    return { code: 'MISS', sector: 0, multiplier: 0, ring: 'miss' };
  }
  if (dist <= BOARD_RADII.bullseye) {
    return { code: 'DBULL', sector: 25, multiplier: 2, ring: 'bullseye' };
  }
  if (dist <= BOARD_RADII.bull) {
    return { code: 'SBULL', sector: 25, multiplier: 1, ring: 'bull' };
  }

  let angle = (Math.atan2(ny, nx) * 180) / Math.PI + 90;
  if (angle < 0) angle += 360;
  const sectorIndex = Math.floor(((angle + 9) % 360) / 18);
  const sector = BOARD_ORDER[sectorIndex];

  if (dist >= BOARD_RADII.doubleIn) {
    return { code: `D${sector}`, sector, multiplier: 2, ring: 'double' };
  }
  if (dist >= BOARD_RADII.tripleIn && dist <= BOARD_RADII.tripleOut) {
    return { code: `T${sector}`, sector, multiplier: 3, ring: 'triple' };
  }
  return { code: `S${sector}`, sector, multiplier: 1, ring: 'single' };
}

export function getTargetSpec(targetId) {
  if (!targetId) return null;
  const key = String(targetId).toUpperCase();
  if (TARGET_CACHE.has(key)) return TARGET_CACHE.get(key);

  let spec = null;

  if (key === 'BULL' || key === 'DBULL' || key === 'SBULL') {
    spec = {
      id: 'BULL',
      label: 'Bulle',
      article: 'la ',
      sector: 25,
      multiplier: 0,
      ring: 'bull',
      cx: 0,
      cy: 0,
      radius: 0.38
    };
  } else {
    const match = /^([TD])(\d{1,2})$/.exec(key);
    if (match) {
      const prefix = match[1];
      const sector = Number(match[2]);
      const idx = BOARD_ORDER.indexOf(sector);
      if (idx !== -1) {
        const isTriple = prefix === 'T';
        const midR = isTriple
          ? (BOARD_RADII.tripleIn + BOARD_RADII.tripleOut) / 2
          : (BOARD_RADII.doubleIn + BOARD_RADII.doubleOut) / 2;
        const pos = polarNormalized(midR, idx * 18);
        spec = {
          id: `${prefix}${sector}`,
          label: `${prefix}${sector}`,
          article: 'le ',
          sector,
          multiplier: isTriple ? 3 : 2,
          ring: isTriple ? 'triple' : 'double',
          cx: pos.x,
          cy: pos.y,
          radius: isTriple ? 0.42 : 0.36
        };
      }
    }
  }

  if (spec) TARGET_CACHE.set(key, spec);
  return spec;
}

export function getDefaultTargetForMode(modeId, options = {}) {
  if (modeId === 'x01' || modeId === 'countUp' || modeId === 'gotcha') return 'T20';
  if (modeId === 'hundredDarts') {
    const t = Number(options?.target);
    if (t === 25) return 'BULL';
    if (t >= 1 && t <= 20) return `T${t}`;
  }
  return null;
}

function isHitOnTarget(zone, spec) {
  if (!zone || !spec) return false;
  if (spec.id === 'BULL') {
    return zone.ring === 'bull' || zone.ring === 'bullseye';
  }
  return zone.sector === spec.sector && zone.multiplier === spec.multiplier;
}

function filterNearTarget(points, spec) {
  const r2 = spec.radius * spec.radius;
  const out = [];
  for (const pt of points) {
    const dx = pt[0] - spec.cx;
    const dy = pt[1] - spec.cy;
    if (dx * dx + dy * dy <= r2) {
      out.push(pt);
    }
  }
  return out;
}

function describeOffset(dx, dy, offsetMm) {
  if (offsetMm < 6) return { short: 'Centré', phrase: '' };
  const h = dx < 0 ? 'gauche' : 'droite';
  const v = dy < 0 ? 'haut' : 'bas';
  const ax = Math.abs(dx);
  const ay = Math.abs(dy);

  if (ax > ay * 1.75) {
    return { short: `~${offsetMm} mm ${h}`, phrase: dx < 0 ? 'à gauche' : 'à droite' };
  }
  if (ay > ax * 1.75) {
    return { short: `~${offsetMm} mm ${v}`, phrase: dy < 0 ? 'en haut' : 'en bas' };
  }
  return { short: `~${offsetMm} mm ${v}-${h}`, phrase: `en ${v} à ${h}` };
}

function getTopSectorTag(sectorMap, targetSector) {
  let bestKey = null;
  let bestCount = 0;
  let total = 0;
  for (const [k, count] of Object.entries(sectorMap)) {
    total += count;
    if (count > bestCount) {
      bestCount = count;
      bestKey = k;
    }
  }
  if (!bestKey || total === 0 || bestCount / total < 0.4) return '';
  if (bestKey === 'MISS') return ' (hors cible)';
  const num = Number(bestKey);
  if (num === targetSector) return '';
  return ` (${bestKey})`;
}

/**
 * Calcule le barycentre, le rayon de groupement et le diagnostic de dérive.
 * @param {Array<[number, number]>} rawPoints Coordonnées normalisées
 * @param {{ focus?: string, preferredTarget?: string|null }} opts
 */
export function computePrecisionStats(rawPoints, { focus = 'auto', preferredTarget = null } = {}) {
  const all = sanitizePoints(rawPoints);
  const total = all.length;

  if (total === 0) {
    return {
      total: 0,
      sampleCount: 0,
      hasDiagnostic: false,
      minRequired: MIN_DIAGNOSTIC_POINTS,
      focus: 'all',
      target: null,
      availableTargets: [],
      summary: ''
    };
  }

  const candidateIds = new Set(PRIMARY_TARGET_IDS);
  if (preferredTarget) candidateIds.add(String(preferredTarget).toUpperCase());

  const buckets = new Map();
  const availableTargets = [];
  for (const id of candidateIds) {
    const spec = getTargetSpec(id);
    if (!spec) continue;
    const near = filterNearTarget(all, spec);
    buckets.set(spec.id, { spec, points: near });
    if (near.length >= MIN_DIAGNOSTIC_POINTS) {
      availableTargets.push({ id: spec.id, label: spec.label, count: near.length });
    }
  }

  availableTargets.sort((a, b) => b.count - a.count);
  if (availableTargets.length > 5) {
    availableTargets.length = 5;
  }

  let resolvedFocus = focus || 'auto';
  let target = null;
  let sample = all;

  if (resolvedFocus === 'all') {
    target = null;
    sample = all;
  } else if (resolvedFocus !== 'auto') {
    const upper = String(resolvedFocus).toUpperCase();
    const spec = getTargetSpec(upper);
    if (spec) {
      target = spec;
      sample = buckets.has(spec.id) ? buckets.get(spec.id).points : filterNearTarget(all, spec);
      resolvedFocus = spec.id;
    } else {
      resolvedFocus = 'all';
    }
  } else {
    const prefId = preferredTarget ? String(preferredTarget).toUpperCase() : null;
    const prefBucket = prefId ? buckets.get(prefId) : null;
    if (prefBucket && prefBucket.points.length >= MIN_DIAGNOSTIC_POINTS) {
      target = prefBucket.spec;
      sample = prefBucket.points;
      resolvedFocus = target.id;
    } else if (availableTargets.length > 0) {
      const top = buckets.get(availableTargets[0].id);
      target = top.spec;
      sample = top.points;
      resolvedFocus = target.id;
    } else {
      target = null;
      sample = all;
      resolvedFocus = 'all';
    }
  }

  if (sample.length < MIN_DIAGNOSTIC_POINTS) {
    const scopeHint = target ? ` autour de ${target.article}${target.label}` : '';
    return {
      total,
      sampleCount: sample.length,
      hasDiagnostic: false,
      minRequired: MIN_DIAGNOSTIC_POINTS,
      focus: resolvedFocus,
      target,
      availableTargets,
      summary: `Il faut au moins ${MIN_DIAGNOSTIC_POINTS} impacts précis${scopeHint} pour calculer le barycentre et le diagnostic (${sample.length}/${MIN_DIAGNOSTIC_POINTS}).`
    };
  }

  // Barycentre
  let sumX = 0;
  let sumY = 0;
  for (const pt of sample) {
    sumX += pt[0];
    sumY += pt[1];
  }
  const bx = sumX / sample.length;
  const by = sumY / sample.length;

  // Rayon de groupement RMS (~63 % des impacts sur une dispersion 2D symétrique)
  let sumSq = 0;
  const dists = [];
  for (const pt of sample) {
    const d = Math.hypot(pt[0] - bx, pt[1] - by);
    dists.push(d);
    sumSq += d * d;
  }
  dists.sort((a, b) => a - b);
  const rms = Math.sqrt(sumSq / sample.length);
  const r50 = dists[Math.floor((dists.length - 1) * 0.5)] || 0;
  const groupRadiusMm = Math.round(rms * OFFICIAL_DOUBLE_OUT_MM);
  const groupMedianMm = Math.round(r50 * OFFICIAL_DOUBLE_OUT_MM);

  if (!target) {
    return {
      total,
      sampleCount: sample.length,
      hasDiagnostic: true,
      focus: 'all',
      target: null,
      availableTargets,
      barycenter: [round3(bx), round3(by)],
      groupRadius: round3(rms),
      groupRadiusMm,
      groupMedianMm,
      offsetMm: null,
      offsetLabel: '—',
      hitRate: null,
      directions: null,
      summary: `Groupement global sur ${sample.length} impacts précis (rayon ~${groupRadiusMm} mm). Choisis une cible dès qu’elle rassemble ${MIN_DIAGNOSTIC_POINTS} impacts pour analyser ta dérive.`
    };
  }

  // Décalage par rapport à la cible
  const dx = bx - target.cx;
  const dy = by - target.cy;
  const offsetMm = Math.round(Math.hypot(dx, dy) * OFFICIAL_DOUBLE_OUT_MM);
  const offsetInfo = describeOffset(dx, dy, offsetMm);

  // Répartition des ratés autour de la cible
  let hits = 0;
  let misses = 0;
  const dirCounts = { left: 0, right: 0, up: 0, down: 0 };
  const dirSectors = { left: {}, right: {}, up: {}, down: {} };

  for (const pt of sample) {
    const zone = normalizedPointToZone(pt[0], pt[1]);
    if (isHitOnTarget(zone, target)) {
      hits += 1;
      continue;
    }
    misses += 1;
    const mdx = pt[0] - target.cx;
    const mdy = pt[1] - target.cy;
    let dir;
    if (Math.abs(mdx) >= Math.abs(mdy)) {
      dir = mdx < 0 ? 'left' : 'right';
    } else {
      dir = mdy < 0 ? 'up' : 'down';
    }
    dirCounts[dir] += 1;
    const secKey = zone.ring === 'miss' ? 'MISS' : String(zone.sector);
    dirSectors[dir][secKey] = (dirSectors[dir][secKey] || 0) + 1;
  }

  const hitRate = Math.round((hits / sample.length) * 100);
  const dirLabels = {
    left: 'à gauche',
    right: 'à droite',
    up: 'au-dessus',
    down: 'en dessous'
  };

  const directions = misses > 0
    ? ['left', 'right', 'up', 'down']
        .map((id) => ({
          id,
          count: dirCounts[id],
          pct: Math.round((dirCounts[id] / misses) * 100),
          text: `${dirLabels[id]}${getTopSectorTag(dirSectors[id], target.sector)}`
        }))
        .sort((a, b) => b.count - a.count)
    : [];

  const targetRef = `${target.article}${target.label}`;
  let summary = '';

  if (misses === 0) {
    summary = `Plein centre : ${hits}/${sample.length} impacts directement dans ${targetRef} !`;
  } else if (misses < 3) {
    summary = `Groupement à ~${groupRadiusMm} mm autour de ${targetRef} (${hitRate} % de réussite). Ajoute quelques impacts pour affiner la dérive.`;
  } else {
    const firstSentence = offsetMm < 6
      ? `Ton barycentre est bien centré sur ${targetRef}.`
      : `Barycentre décalé de ~${offsetMm} mm ${offsetInfo.phrase} par rapport à ${targetRef}.`;
    const top1 = directions[0];
    const top2 = directions[1];
    const secondSentence = top2 && top2.pct >= 20
      ? `Quand tu rates ${targetRef}, tu pars ${top1.pct} % du temps ${top1.text} et ${top2.pct} % ${top2.text}.`
      : `Quand tu rates ${targetRef}, tu pars surtout ${top1.text} (${top1.pct} %).`;
    summary = `${firstSentence} ${secondSentence}`;
  }

  return {
    total,
    sampleCount: sample.length,
    hasDiagnostic: true,
    focus: target.id,
    target,
    availableTargets,
    barycenter: [round3(bx), round3(by)],
    groupRadius: round3(rms),
    groupRadiusMm,
    groupMedianMm,
    offsetMm,
    offsetLabel: offsetInfo.short,
    hits,
    misses,
    hitRate,
    directions,
    summary
  };
}
