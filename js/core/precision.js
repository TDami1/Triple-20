/* ==========================================================================
   TRIPLE 20 — Précision (x, y), Barycentre, Groupement & Dérive relative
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

// Seuil d'écart relatif (~153 mm) au-delà duquel on ignore un clic (ex. changement volontaire de cible)
const MAX_RELATIVE_OUTLIER_NORM = 0.9;

const RELATIVE_MODE_IDS = new Set([
  'aroundTheClock',
  'bobs27',
  'shanghai',
  'halveIt',
  'sniper',
  'jdc',
  'routine',
  'game121',
  'catch40'
]);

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

export function sanitizePoints(rawPoints, maxAbs = 1.6) {
  if (!Array.isArray(rawPoints) || rawPoints.length === 0) return [];
  const out = [];
  for (const pt of rawPoints) {
    if (!Array.isArray(pt) || pt.length < 2) continue;
    const x = Number(pt[0]);
    const y = Number(pt[1]);
    if (!Number.isFinite(x) || !Number.isFinite(y)) continue;
    if (Math.abs(x) > maxAbs || Math.abs(y) > maxAbs) continue;
    out.push([x, y]);
  }
  return out;
}

/**
 * Définit le comportement de la vue Précision et du Viseur selon le mode.
 * - single   : cible unique imposée (100 fléchettes)
 * - scoring  : diagnostic T20 par défaut + puces utiles + Carte seule
 * - multi    : Carte seule par défaut + puces discrètes optionnelles
 * - changing : Carte seule (aucun diagnostic parasite sur la cible) + Viseur si guidé
 */
export function getModePrecisionConfig(modeId) {
  if (modeId === 'hundredDarts') {
    return {
      kind: 'single',
      defaultFocus: 'auto',
      targets: null,
      showFocusChips: false,
      allowRelative: false
    };
  }
  if (modeId === 'x01' || modeId === 'countUp' || modeId === 'gotcha') {
    return {
      kind: 'scoring',
      defaultFocus: 'T20',
      targets: ['T20', 'T19', 'T18', 'BULL'],
      showFocusChips: true,
      allowRelative: false
    };
  }
  if (modeId === 'cricket') {
    return {
      kind: 'multi',
      defaultFocus: 'none',
      targets: ['T20', 'T19', 'T18', 'T17', 'T16', 'T15', 'BULL'],
      showFocusChips: true,
      allowRelative: false
    };
  }
  if (modeId === 'freePlay') {
    return {
      kind: 'multi',
      defaultFocus: 'none',
      targets: ['T20', 'T19', 'BULL'],
      showFocusChips: true,
      allowRelative: false
    };
  }
  return {
    kind: 'changing',
    defaultFocus: 'none',
    targets: [],
    showFocusChips: false,
    allowRelative: RELATIVE_MODE_IDS.has(modeId)
  };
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

  if (key === 'BULL' || key === 'DBULL' || key === 'SBULL' || key === 'ANY_BULL') {
    spec = {
      id: 'BULL',
      label: 'Bulle',
      article: 'la ',
      sector: 25,
      multiplier: 0,
      ring: 'bull',
      cx: 0,
      cy: 0,
      radius: 0.38,
      isSector: false
    };
  } else {
    const sectorMatch = /^SECTOR_(\d{1,2})$/.exec(key);
    if (sectorMatch) {
      const sector = Number(sectorMatch[1]);
      if (sector === 25) {
        spec = getTargetSpec('BULL');
      } else {
        const idx = BOARD_ORDER.indexOf(sector);
        if (idx !== -1) {
          const midR = (BOARD_RADII.tripleOut + BOARD_RADII.doubleIn) / 2;
          const pos = polarNormalized(midR, idx * 18);
          spec = {
            id: `SECTOR_${sector}`,
            label: String(sector),
            article: 'le ',
            sector,
            multiplier: 0,
            ring: 'sector',
            cx: pos.x,
            cy: pos.y,
            radius: 0.44,
            isSector: true
          };
        }
      }
    } else {
      const match = /^([SDT])(\d{1,2})$/.exec(key);
      if (match) {
        const prefix = match[1];
        const sector = Number(match[2]);
        const idx = BOARD_ORDER.indexOf(sector);
        if (idx !== -1) {
          const isTriple = prefix === 'T';
          const isDouble = prefix === 'D';
          const midR = isTriple
            ? (BOARD_RADII.tripleIn + BOARD_RADII.tripleOut) / 2
            : isDouble
              ? (BOARD_RADII.doubleIn + BOARD_RADII.doubleOut) / 2
              : (BOARD_RADII.tripleOut + BOARD_RADII.doubleIn) / 2;
          const pos = polarNormalized(midR, idx * 18);
          spec = {
            id: `${prefix}${sector}`,
            label: `${prefix}${sector}`,
            article: 'le ',
            sector,
            multiplier: isTriple ? 3 : isDouble ? 2 : 1,
            ring: isTriple ? 'triple' : isDouble ? 'double' : 'single',
            cx: pos.x,
            cy: pos.y,
            radius: isTriple ? 0.42 : isDouble ? 0.36 : 0.44,
            isSector: prefix === 'S'
          };
        }
      }
    }
  }

  if (spec) TARGET_CACHE.set(key, spec);
  return spec;
}

/**
 * Résout une cible unique depuis `mode.getBoardState(match).suggested`.
 * Retourne null s'il y a 0 ou plusieurs cibles, ou un anneau complet (ALL_DOUBLE / ALL_TRIPLE).
 */
export function resolveSuggestedTarget(suggested) {
  if (!Array.isArray(suggested) || suggested.length !== 1) return null;
  const item = String(suggested[0] || '').toUpperCase();
  if (!item || item === 'ALL_DOUBLE' || item === 'ALL_TRIPLE') return null;

  if (item === 'DBULL' || item === 'SBULL' || item === 'ANY_BULL' || item === 'BULL') {
    return { id: item, cx: 0, cy: 0, isSector: false };
  }
  const spec = getTargetSpec(item);
  if (!spec) return null;
  return { id: spec.id, cx: spec.cx, cy: spec.cy, isSector: Boolean(spec.isSector) };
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
  if (spec.ring === 'sector') {
    return zone.sector === spec.sector && zone.multiplier >= 1;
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
 * Calcule le barycentre, le rayon de groupement et le diagnostic de dérive sur la cible complète.
 * En mode 'none' (Carte seule), aucun barycentre ni cercle n'est affiché.
 */
export function computePrecisionStats(rawPoints, {
  modeId = null,
  options = null,
  focus = 'auto',
  preferredTarget = null
} = {}) {
  const config = getModePrecisionConfig(modeId);
  const all = sanitizePoints(rawPoints, 1.6);
  const total = all.length;

  if (total === 0) {
    return {
      total: 0,
      sampleCount: 0,
      hasDiagnostic: false,
      minRequired: MIN_DIAGNOSTIC_POINTS,
      kind: config.kind,
      showFocusChips: false,
      focus: 'none',
      target: null,
      availableTargets: [],
      summary: ''
    };
  }

  const normalizedPref = preferredTarget ? String(preferredTarget).toUpperCase() : null;
  let candidateIds = [];
  if (config.kind === 'single') {
    const pref = normalizedPref !== null
      ? normalizedPref
      : (preferredTarget === undefined || preferredTarget === null && !options?.__mixedTargets
          ? getDefaultTargetForMode(modeId, options)
          : null);
    if (pref) candidateIds = [pref];
  } else if (Array.isArray(config.targets)) {
    candidateIds = [...config.targets];
  }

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

  const reqFocus = focus === 'all' ? 'none' : (focus || 'auto');
  let resolvedFocus = 'none';
  let target = null;

  if (config.kind === 'changing') {
    resolvedFocus = 'none';
    target = null;
  } else if (config.kind === 'single') {
    const singleId = candidateIds[0] || null;
    if (singleId) {
      resolvedFocus = singleId;
      target = getTargetSpec(singleId);
    }
  } else {
    // scoring ou multi
    if (reqFocus === 'none') {
      resolvedFocus = 'none';
      target = null;
    } else if (reqFocus !== 'auto') {
      const upper = String(reqFocus).toUpperCase();
      if (candidateIds.includes(upper)) {
        const spec = getTargetSpec(upper);
        if (spec) {
          resolvedFocus = spec.id;
          target = spec;
        }
      }
    }

    if (reqFocus === 'auto' || (reqFocus !== 'none' && !target)) {
      if (config.defaultFocus === 'none') {
        resolvedFocus = 'none';
        target = null;
      } else {
        const defId = normalizedPref || config.defaultFocus;
        const defBucket = defId ? buckets.get(defId) : null;
        if (defBucket && defBucket.points.length >= MIN_DIAGNOSTIC_POINTS) {
          resolvedFocus = defBucket.spec.id;
          target = defBucket.spec;
        } else if (availableTargets.length > 0) {
          const top = buckets.get(availableTargets[0].id);
          resolvedFocus = top.spec.id;
          target = top.spec;
        } else {
          resolvedFocus = 'none';
          target = null;
        }
      }
    }
  }

  const showFocusChips = Boolean(config.showFocusChips && availableTargets.length > 0);

  if (!target) {
    let summary = '';
    if (config.kind === 'scoring' && availableTargets.length === 0) {
      summary = `Il faut au moins ${MIN_DIAGNOSTIC_POINTS} impacts précis autour d’une cible (T20, T19, T18 ou Bulle) pour afficher le barycentre et le diagnostic.`;
    }
    return {
      total,
      sampleCount: 0,
      hasDiagnostic: false,
      minRequired: MIN_DIAGNOSTIC_POINTS,
      kind: config.kind,
      showFocusChips,
      focus: 'none',
      target: null,
      availableTargets,
      summary
    };
  }

  const sample = buckets.has(target.id) ? buckets.get(target.id).points : filterNearTarget(all, target);

  if (sample.length < MIN_DIAGNOSTIC_POINTS) {
    return {
      total,
      sampleCount: sample.length,
      hasDiagnostic: false,
      minRequired: MIN_DIAGNOSTIC_POINTS,
      kind: config.kind,
      showFocusChips,
      focus: resolvedFocus,
      target,
      availableTargets,
      summary: `Il faut au moins ${MIN_DIAGNOSTIC_POINTS} impacts précis autour de ${target.article}${target.label} pour calculer le barycentre (${sample.length}/${MIN_DIAGNOSTIC_POINTS}).`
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
    kind: config.kind,
    showFocusChips,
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

/**
 * Calcule le barycentre, le groupement et la tendance de dérive relative (dx, dy)
 * dans le repère de l'écran (haut/bas/gauche/droite), toutes cibles confondues.
 */
export function computeRelativeStats(rawRelPoints) {
  const all = sanitizePoints(rawRelPoints, 2.6);
  const rawTotal = all.length;

  if (rawTotal === 0) {
    return {
      total: 0,
      sampleCount: 0,
      outliers: 0,
      hasDiagnostic: false,
      minRequired: MIN_DIAGNOSTIC_POINTS,
      points: [],
      summary: ''
    };
  }

  const inliers = [];
  for (const pt of all) {
    if (Math.hypot(pt[0], pt[1]) <= MAX_RELATIVE_OUTLIER_NORM) {
      inliers.push(pt);
    }
  }
  const outliers = rawTotal - inliers.length;

  if (inliers.length < MIN_DIAGNOSTIC_POINTS) {
    return {
      total: rawTotal,
      sampleCount: inliers.length,
      outliers,
      hasDiagnostic: false,
      minRequired: MIN_DIAGNOSTIC_POINTS,
      points: inliers,
      summary: `Il faut au moins ${MIN_DIAGNOSTIC_POINTS} impacts précis sur cible imposée pour afficher le diagnostic (${inliers.length}/${MIN_DIAGNOSTIC_POINTS}).`
    };
  }

  let sumX = 0;
  let sumY = 0;
  for (const pt of inliers) {
    sumX += pt[0];
    sumY += pt[1];
  }
  const bx = sumX / inliers.length;
  const by = sumY / inliers.length;

  let sumSq = 0;
  const dists = [];
  const dirCounts = { left: 0, right: 0, up: 0, down: 0 };
  let dirTotal = 0;

  for (const pt of inliers) {
    const d = Math.hypot(pt[0] - bx, pt[1] - by);
    dists.push(d);
    sumSq += d * d;

    // Ignore les impacts quasi pile au centre (< ~4 mm) pour le calcul directionnel
    if (Math.hypot(pt[0], pt[1]) >= 0.024) {
      dirTotal += 1;
      if (Math.abs(pt[0]) >= Math.abs(pt[1])) {
        dirCounts[pt[0] < 0 ? 'left' : 'right'] += 1;
      } else {
        dirCounts[pt[1] < 0 ? 'up' : 'down'] += 1;
      }
    }
  }

  dists.sort((a, b) => a - b);
  const rms = Math.sqrt(sumSq / inliers.length);
  const r50 = dists[Math.floor((dists.length - 1) * 0.5)] || 0;
  const groupRadiusMm = Math.round(rms * OFFICIAL_DOUBLE_OUT_MM);
  const groupMedianMm = Math.round(r50 * OFFICIAL_DOUBLE_OUT_MM);
  const offsetMm = Math.round(Math.hypot(bx, by) * OFFICIAL_DOUBLE_OUT_MM);
  const offsetInfo = describeOffset(bx, by, offsetMm);

  const dirLabels = {
    left: 'à gauche',
    right: 'à droite',
    up: 'en haut',
    down: 'en bas'
  };

  const directions = dirTotal > 0
    ? ['left', 'right', 'up', 'down']
        .map((id) => ({
          id,
          count: dirCounts[id],
          pct: Math.round((dirCounts[id] / dirTotal) * 100),
          text: dirLabels[id]
        }))
        .sort((a, b) => b.count - a.count)
    : [];

  const firstSentence = offsetMm < 6
    ? 'Ton barycentre est bien centré sur les cibles visées.'
    : `Barycentre décalé de ~${offsetMm} mm ${offsetInfo.phrase} par rapport aux cibles visées.`;

  let secondSentence = '';
  if (dirTotal >= 4 && directions.length > 0) {
    const top1 = directions[0];
    const top2 = directions[1];
    secondSentence = top2 && top2.pct >= 22
      ? ` Tu as surtout tendance à dériver ${top1.text} (${top1.pct} %) et ${top2.text} (${top2.pct} %).`
      : ` Tu as surtout tendance à dériver ${top1.text} (${top1.pct} %).`;
  }

  return {
    total: rawTotal,
    sampleCount: inliers.length,
    outliers,
    hasDiagnostic: true,
    points: inliers,
    barycenter: [round3(bx), round3(by)],
    groupRadius: round3(rms),
    groupRadiusMm,
    groupMedianMm,
    offsetMm,
    offsetLabel: offsetInfo.short,
    directions,
    summary: firstSentence + secondSentence
  };
}
