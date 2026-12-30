/* ==========================================================================
   TRIPLE 20 — Cible SVG interactive, Loupe à une main & Heatmaps
   ========================================================================== */

import { BOARD_ORDER, createDart } from '../core/state.js';
import { getHeatColor } from '../core/stats.js';
import {
  BOARD_SVG_SIZE,
  BOARD_CX,
  BOARD_CY,
  BOARD_RADII,
  normalizeSvgPoint,
  denormalizePoint,
  sanitizePoints
} from '../core/precision.js';

const SVG_NS = 'http://www.w3.org/2000/svg';
const SIZE = BOARD_SVG_SIZE;
const CX = BOARD_CX;
const CY = BOARD_CY;
const R = BOARD_RADII;

const HOLD_DELAY_MS = 160;
const DRAG_THRESHOLD_PX = 8;
const LOUPE_SPAN = 128;

const HEAT_GRID = 128;
const HEAT_KERNEL_CACHE = new Map();
let heatCanvas = null;
let heatCtx = null;
let heatUidCounter = 0;

/* ---------- Géométrie ---------- */
function polar(r, degFromTop) {
  const rad = ((degFromTop - 90) * Math.PI) / 180;
  return {
    x: CX + r * Math.cos(rad),
    y: CY + r * Math.sin(rad)
  };
}

function fmt(n) {
  return Number(n.toFixed(2));
}

function annularSectorPath(rIn, rOut, startDeg, endDeg) {
  const p1 = polar(rOut, startDeg);
  const p2 = polar(rOut, endDeg);
  const p3 = polar(rIn, endDeg);
  const p4 = polar(rIn, startDeg);
  return [
    `M ${fmt(p1.x)} ${fmt(p1.y)}`,
    `A ${rOut} ${rOut} 0 0 1 ${fmt(p2.x)} ${fmt(p2.y)}`,
    `L ${fmt(p3.x)} ${fmt(p3.y)}`,
    `A ${rIn} ${rIn} 0 0 0 ${fmt(p4.x)} ${fmt(p4.y)}`,
    'Z'
  ].join(' ');
}

function ringPath(rIn, rOut) {
  return [
    `M ${CX} ${CY - rOut}`,
    `A ${rOut} ${rOut} 0 1 0 ${CX} ${CY + rOut}`,
    `A ${rOut} ${rOut} 0 1 0 ${CX} ${CY - rOut}`,
    `M ${CX} ${CY - rIn}`,
    `A ${rIn} ${rIn} 0 1 1 ${CX} ${CY + rIn}`,
    `A ${rIn} ${rIn} 0 1 1 ${CX} ${CY - rIn}`,
    'Z'
  ].join(' ');
}

function circlePath(r) {
  return [
    `M ${CX - r} ${CY}`,
    `A ${r} ${r} 0 1 0 ${CX + r} ${CY}`,
    `A ${r} ${r} 0 1 0 ${CX - r} ${CY}`,
    'Z'
  ].join(' ');
}

const ZONE_PATHS = new Map();
const ZONE_CENTERS = new Map();
const SECTOR_FULL_PATHS = new Map();

(function buildGeometryCache() {
  ZONE_PATHS.set('MISS', [ringPath(R.doubleOut, R.miss)]);
  ZONE_CENTERS.set('MISS', { x: CX, y: CY - R.numbers - 2 });

  ZONE_PATHS.set('SBULL', [ringPath(R.bullseye, R.bull)]);
  ZONE_CENTERS.set('SBULL', { x: CX, y: CY - (R.bull + R.bullseye) / 2 });

  ZONE_PATHS.set('DBULL', [circlePath(R.bullseye)]);
  ZONE_CENTERS.set('DBULL', { x: CX, y: CY });
  SECTOR_FULL_PATHS.set(25, circlePath(R.bull));

  BOARD_ORDER.forEach((sector, idx) => {
    const start = idx * 18 - 9;
    const end = idx * 18 + 9;
    const mid = idx * 18;

    const pDouble = annularSectorPath(R.doubleIn, R.doubleOut, start, end);
    const pOuterSingle = annularSectorPath(R.tripleOut, R.doubleIn, start, end);
    const pTriple = annularSectorPath(R.tripleIn, R.tripleOut, start, end);
    const pInnerSingle = annularSectorPath(R.bull, R.tripleIn, start, end);

    ZONE_PATHS.set(`D${sector}`, [pDouble]);
    ZONE_CENTERS.set(`D${sector}`, polar((R.doubleIn + R.doubleOut) / 2, mid));

    ZONE_PATHS.set(`T${sector}`, [pTriple]);
    ZONE_CENTERS.set(`T${sector}`, polar((R.tripleIn + R.tripleOut) / 2, mid));

    ZONE_PATHS.set(`S${sector}`, [pOuterSingle, pInnerSingle]);
    ZONE_CENTERS.set(`S${sector}`, polar((R.tripleOut + R.doubleIn) / 2, mid));

    SECTOR_FULL_PATHS.set(sector, annularSectorPath(R.bull, R.doubleOut, start, end));
  });
})();

let cachedStaticMarkup = null;

function getStaticBoardMarkup() {
  if (cachedStaticMarkup) return cachedStaticMarkup;

  const parts = [];
  parts.push(`<circle class="db-zone db-zone--miss" cx="${CX}" cy="${CY}" r="${R.miss}"/>`);

  BOARD_ORDER.forEach((sector, idx) => {
    const isEven = idx % 2 === 0;
    const singleCls = isEven ? 'db-zone--single-dark' : 'db-zone--single-light';
    const doubleCls = isEven ? 'db-zone--double-red' : 'db-zone--double-green';
    const tripleCls = isEven ? 'db-zone--triple-red' : 'db-zone--triple-green';

    const start = idx * 18 - 9;
    const end = idx * 18 + 9;

    parts.push(`<path class="db-zone ${doubleCls}" d="${annularSectorPath(R.doubleIn, R.doubleOut, start, end)}"/>`);
    parts.push(`<path class="db-zone ${singleCls}" d="${annularSectorPath(R.tripleOut, R.doubleIn, start, end)}"/>`);
    parts.push(`<path class="db-zone ${tripleCls}" d="${annularSectorPath(R.tripleIn, R.tripleOut, start, end)}"/>`);
    parts.push(`<path class="db-zone ${singleCls}" d="${annularSectorPath(R.bull, R.tripleIn, start, end)}"/>`);
  });

  parts.push(`<circle class="db-zone db-zone--bull" cx="${CX}" cy="${CY}" r="${R.bull}"/>`);
  parts.push(`<circle class="db-zone db-zone--bullseye" cx="${CX}" cy="${CY}" r="${R.bullseye}"/>`);

  parts.push('<g class="db-wire">');
  parts.push(`<circle cx="${CX}" cy="${CY}" r="${R.doubleOut}"/>`);
  parts.push(`<circle cx="${CX}" cy="${CY}" r="${R.doubleIn}"/>`);
  parts.push(`<circle cx="${CX}" cy="${CY}" r="${R.tripleOut}"/>`);
  parts.push(`<circle cx="${CX}" cy="${CY}" r="${R.tripleIn}"/>`);
  parts.push(`<circle cx="${CX}" cy="${CY}" r="${R.bull}"/>`);
  parts.push(`<circle cx="${CX}" cy="${CY}" r="${R.bullseye}"/>`);
  for (let i = 0; i < 20; i++) {
    const deg = i * 18 - 9;
    const pIn = polar(R.bull, deg);
    const pOut = polar(R.doubleOut, deg);
    parts.push(`<line x1="${fmt(pIn.x)}" y1="${fmt(pIn.y)}" x2="${fmt(pOut.x)}" y2="${fmt(pOut.y)}"/>`);
  }
  parts.push('</g>');

  parts.push('<g>');
  BOARD_ORDER.forEach((sector, idx) => {
    const pos = polar(R.numbers, idx * 18);
    parts.push(`<text class="db-number" x="${fmt(pos.x)}" y="${fmt(pos.y)}">${sector}</text>`);
  });
  parts.push('</g>');

  cachedStaticMarkup = parts.join('');
  return cachedStaticMarkup;
}

export function pointToDart(x, y) {
  const dx = x - CX;
  const dy = y - CY;
  const dist = Math.hypot(dx, dy);

  if (dist > R.miss) return null;
  if (dist > R.doubleOut) return createDart(0, 0);
  if (dist <= R.bullseye) return createDart(25, 2, 'bullseye');
  if (dist <= R.bull) return createDart(25, 1, 'bull');

  let angle = (Math.atan2(dy, dx) * 180) / Math.PI + 90;
  if (angle < 0) angle += 360;
  const sectorIndex = Math.floor(((angle + 9) % 360) / 18);
  const sector = BOARD_ORDER[sectorIndex];

  if (dist >= R.doubleIn) return createDart(sector, 2, 'double');
  if (dist >= R.tripleIn && dist <= R.tripleOut) return createDart(sector, 3, 'triple');
  return createDart(sector, 1, 'single');
}

function formatLoupeLabel(dart) {
  if (!dart) return 'Annuler';
  if (dart.ring === 'miss') return 'Miss';
  if (dart.ring === 'bullseye') return 'BULL · 50';
  if (dart.ring === 'bull') return '25';
  if (dart.multiplier === 1) return String(dart.score);
  return `${dart.code} · ${dart.score}`;
}

function buildOverlayMarkup(state = {}) {
  const { hitCounts = {}, suggested = [], territories = {}, mines = [], dimmedSectors = [] } = state;
  const parts = [];

  for (const sec of dimmedSectors) {
    const d = SECTOR_FULL_PATHS.get(Number(sec));
    if (d) {
      parts.push(`<path class="db-overlay-zone" d="${d}" fill="rgba(0,0,0,0.48)"/>`);
    }
  }

  for (const [sec, color] of Object.entries(territories)) {
    const d = SECTOR_FULL_PATHS.get(Number(sec));
    if (d && color) {
      parts.push(`<path class="db-overlay-zone is-territory" style="--territory-color:${color}" d="${d}"/>`);
    }
  }

  for (const mine of mines) {
    const num = Number(mine);
    const d = Number.isFinite(num) ? SECTOR_FULL_PATHS.get(num) : (ZONE_PATHS.get(String(mine))?.[0] || '');
    if (d) {
      parts.push(`<path class="db-overlay-zone is-mine" d="${d}" fill-rule="evenodd"/>`);
    }
  }

  for (const item of suggested) {
    if (item === 'ALL_DOUBLE') {
      parts.push(`<path class="db-overlay-zone is-suggested" d="${ringPath(R.doubleIn, R.doubleOut)}" fill-rule="evenodd"/>`);
      parts.push(`<path class="db-overlay-zone is-suggested" d="${circlePath(R.bullseye)}"/>`);
      continue;
    }
    if (item === 'ALL_TRIPLE') {
      parts.push(`<path class="db-overlay-zone is-suggested" d="${ringPath(R.tripleIn, R.tripleOut)}" fill-rule="evenodd"/>`);
      continue;
    }
    if (item === 'ANY_BULL') {
      parts.push(`<path class="db-overlay-zone is-suggested" d="${circlePath(R.bull)}"/>`);
      continue;
    }
    if (typeof item === 'string' && item.startsWith('SECTOR_')) {
      const sec = Number(item.slice(7));
      const d = SECTOR_FULL_PATHS.get(sec);
      if (d) parts.push(`<path class="db-overlay-zone is-suggested" d="${d}"/>`);
      continue;
    }
    const paths = ZONE_PATHS.get(item);
    if (paths) {
      for (const d of paths) {
        parts.push(`<path class="db-overlay-zone is-suggested" d="${d}" fill-rule="evenodd"/>`);
      }
    }
  }

  const badges = [];
  for (const [code, rawCount] of Object.entries(hitCounts)) {
    const count = Number(rawCount) || 0;
    if (count <= 0) continue;
    const tier = Math.min(3, count);
    const paths = ZONE_PATHS.get(code);
    if (paths) {
      for (const d of paths) {
        const extra = code === 'MISS' ? ' fill-opacity="0.35"' : '';
        parts.push(`<path class="db-overlay-zone is-hit-${tier}" d="${d}" fill-rule="evenodd"${extra}/>`);
      }
    }
    if (count >= 2 && code !== 'MISS') {
      const center = ZONE_CENTERS.get(code);
      if (center) {
        badges.push(
          `<g class="db-hit-badge" transform="translate(${fmt(center.x)}, ${fmt(center.y)})">` +
            `<rect x="-12" y="-9" width="24" height="18" rx="9"/>` +
            `<text x="0" y="0.5">×${count}</text>` +
          `</g>`
        );
      }
    }
  }

  return parts.join('') + badges.join('');
}

/* ---------- Composant interactif ---------- */
export function createDartboard({ container, onDart, onInteractionStart, onLoupeUsed }) {
  const wrap = document.createElement('div');
  wrap.className = 'board-wrap';

  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('viewBox', `0 0 ${SIZE} ${SIZE}`);
  svg.setAttribute('class', 'dartboard-svg');
  svg.setAttribute('role', 'img');
  svg.setAttribute('aria-label', 'Cible de fléchettes interactive');
  svg.innerHTML = `<g class="db-base">${getStaticBoardMarkup()}</g><g class="db-overlays"></g><g class="db-fx"></g>`;

  const overlayLayer = svg.querySelector('.db-overlays');
  const fxLayer = svg.querySelector('.db-fx');
  wrap.appendChild(svg);
  container.appendChild(wrap);

  const loupe = document.createElement('div');
  loupe.className = 'db-loupe';
  loupe.setAttribute('aria-hidden', 'true');
  loupe.innerHTML =
    `<svg viewBox="0 0 ${LOUPE_SPAN} ${LOUPE_SPAN}">` +
      `<g class="db-base">${getStaticBoardMarkup()}</g>` +
      `<g class="db-overlays"></g>` +
    `</svg>` +
    `<div class="db-loupe__cross"></div>` +
    `<div class="db-loupe__label"></div>`;

  const loupeSvg = loupe.querySelector('svg');
  const loupeOverlayLayer = loupe.querySelector('.db-overlays');
  const loupeLabel = loupe.querySelector('.db-loupe__label');
  document.body.appendChild(loupe);

  let locked = false;
  let capturePrecision = true;
  let activePointerId = null;
  let holdTimer = null;
  let fxTimer = null;
  let loupeVisible = false;
  let loupeNotified = false;
  let startClientX = 0;
  let startClientY = 0;
  let startSvg = null;
  let lastSvg = null;
  let lastLoupeCode = null;

  function clientToSvg(clientX, clientY) {
    const rect = svg.getBoundingClientRect();
    if (!rect.width || !rect.height) return { x: -100, y: -100 };
    const x = ((clientX - rect.left) / rect.width) * SIZE;
    const y = ((clientY - rect.top) / rect.height) * SIZE;
    return { x, y };
  }

  function getZoneClientPoint(code) {
    const center = ZONE_CENTERS.get(code);
    if (!center) return null;
    const rect = svg.getBoundingClientRect();
    if (!rect.width || !rect.height) return null;
    return {
      x: rect.left + (center.x / SIZE) * rect.width,
      y: rect.top + (center.y / SIZE) * rect.height
    };
  }

  function flashZone(code, tier = 1) {
    const paths = ZONE_PATHS.get(code);
    if (!paths || !fxLayer) return;
    if (fxTimer) {
      clearTimeout(fxTimer);
      fxTimer = null;
    }
    const cls = tier >= 3
      ? 'db-zone-flash db-zone-flash--max'
      : tier === 2
        ? 'db-zone-flash db-zone-flash--double'
        : 'db-zone-flash';
    fxLayer.innerHTML = paths.map((d) => `<path class="${cls}" d="${d}" fill-rule="evenodd"/>`).join('');
    fxTimer = window.setTimeout(() => {
      fxLayer.innerHTML = '';
      fxTimer = null;
    }, 880);
  }

  function updateLoupe(clientX, clientY, svgPt) {
    const vw = window.innerWidth || 360;
    const half = 66;
    const clampedX = Math.min(vw - half - 8, Math.max(half + 8, clientX));
    const topThreshold = 172;
    if (clientY < topThreshold) {
      loupe.style.transform = 'translate(-50%, 34%) scale(1)';
    } else {
      loupe.style.transform = '';
    }
    loupe.style.left = `${clampedX}px`;
    loupe.style.top = `${clientY}px`;

    const vx = svgPt.x - LOUPE_SPAN / 2;
    const vy = svgPt.y - LOUPE_SPAN / 2;
    loupeSvg.setAttribute('viewBox', `${fmt(vx)} ${fmt(vy)} ${LOUPE_SPAN} ${LOUPE_SPAN}`);

    const dart = pointToDart(svgPt.x, svgPt.y);
    const code = dart ? dart.code : 'OUT';
    if (code !== lastLoupeCode) {
      lastLoupeCode = code;
      loupeLabel.textContent = formatLoupeLabel(dart);
    }
  }

  function showLoupe(clientX, clientY, svgPt) {
    loupeVisible = true;
    lastLoupeCode = null;
    updateLoupe(clientX, clientY, svgPt);
    loupe.classList.add('is-visible');
    if (!loupeNotified) {
      loupeNotified = true;
      onLoupeUsed?.();
    }
  }

  function hideLoupe() {
    if (holdTimer) {
      clearTimeout(holdTimer);
      holdTimer = null;
    }
    loupeVisible = false;
    lastLoupeCode = null;
    loupe.classList.remove('is-visible');
    loupe.style.transform = '';
  }

  function handlePointerDown(e) {
    if (locked) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    if (activePointerId !== null) return;

    const pt = clientToSvg(e.clientX, e.clientY);
    if (!pointToDart(pt.x, pt.y)) return;

    onInteractionStart?.();

    activePointerId = e.pointerId;
    startClientX = e.clientX;
    startClientY = e.clientY;
    startSvg = pt;
    lastSvg = pt;

    try {
      wrap.setPointerCapture(e.pointerId);
    } catch { /* ignoré */ }

    holdTimer = window.setTimeout(() => {
      if (activePointerId === e.pointerId && !locked) {
        showLoupe(startClientX, startClientY, lastSvg);
      }
    }, HOLD_DELAY_MS);
  }

  function handlePointerMove(e) {
    if (e.pointerId !== activePointerId) return;
    const pt = clientToSvg(e.clientX, e.clientY);
    lastSvg = pt;

    if (!loupeVisible) {
      const moved = Math.hypot(e.clientX - startClientX, e.clientY - startClientY);
      if (moved >= DRAG_THRESHOLD_PX) {
        if (holdTimer) {
          clearTimeout(holdTimer);
          holdTimer = null;
        }
        showLoupe(e.clientX, e.clientY, pt);
      }
    } else {
      updateLoupe(e.clientX, e.clientY, pt);
    }
  }

  function handlePointerUp(e) {
    if (e.pointerId !== activePointerId) return;
    const wasLoupe = loupeVisible;
    const releasePt = clientToSvg(e.clientX, e.clientY);
    const finalPt = wasLoupe ? releasePt : startSvg;
    const isPrecise = Boolean(wasLoupe || e.pointerType === 'mouse' || e.pointerType === 'pen');

    activePointerId = null;
    hideLoupe();
    try {
      wrap.releasePointerCapture(e.pointerId);
    } catch { /* ignoré */ }

    if (locked || !finalPt) return;
    const dart = pointToDart(finalPt.x, finalPt.y);
    if (dart) {
      if (capturePrecision && isPrecise) {
        const norm = normalizeSvgPoint(finalPt.x, finalPt.y);
        if (norm) dart.point = norm;
      }
      onDart?.(dart);
    }
  }

  function handlePointerCancel(e) {
    if (e.pointerId !== activePointerId) return;
    activePointerId = null;
    hideLoupe();
  }

  function preventContext(e) {
    e.preventDefault();
  }

  wrap.addEventListener('pointerdown', handlePointerDown);
  wrap.addEventListener('pointermove', handlePointerMove);
  wrap.addEventListener('pointerup', handlePointerUp);
  wrap.addEventListener('pointercancel', handlePointerCancel);
  wrap.addEventListener('contextmenu', preventContext);

  function update(state = {}) {
    locked = Boolean(state.locked);
    if (state.capturePrecision !== undefined) {
      capturePrecision = Boolean(state.capturePrecision);
    }
    wrap.classList.toggle('is-locked', locked);
    if (locked && activePointerId !== null) {
      activePointerId = null;
      hideLoupe();
    }
    const markup = buildOverlayMarkup(state);
    overlayLayer.innerHTML = markup;
    loupeOverlayLayer.innerHTML = markup;
  }

  function destroy() {
    hideLoupe();
    if (fxTimer) {
      clearTimeout(fxTimer);
      fxTimer = null;
    }
    wrap.removeEventListener('pointerdown', handlePointerDown);
    wrap.removeEventListener('pointermove', handlePointerMove);
    wrap.removeEventListener('pointerup', handlePointerUp);
    wrap.removeEventListener('pointercancel', handlePointerCancel);
    wrap.removeEventListener('contextmenu', preventContext);
    wrap.remove();
    loupe.remove();
  }

  return { update, destroy, getZoneClientPoint, flashZone, element: wrap };
}

/* ---------- Heatmap SVG statique (par zones) ---------- */
export function createHeatmapSVG(heatmapData) {
  const counts = heatmapData?.counts || {};
  const max = Number(heatmapData?.max) || 0;
  const heatParts = [];

  if (max > 0) {
    for (const [code, raw] of Object.entries(counts)) {
      const count = Number(raw) || 0;
      if (count <= 0) continue;
      const color = getHeatColor(count / max);
      const paths = ZONE_PATHS.get(code);
      if (!paths) continue;
      for (const d of paths) {
        const extra = code === 'MISS' ? ' fill-opacity="0.45"' : '';
        heatParts.push(`<path d="${d}" fill="${color}" fill-rule="evenodd"${extra}><title>${code} : ${count}</title></path>`);
      }
    }
  }

  return (
    `<svg viewBox="0 0 ${SIZE} ${SIZE}" role="img" aria-label="Carte de chaleur des fléchettes">` +
      `<g opacity="0.58">${getStaticBoardMarkup()}</g>` +
      `<g>${heatParts.join('')}</g>` +
    `</svg>`
  );
}

/* ---------- Heatmap de précision (x, y) — Densité continue ---------- */
function getGaussianKernel(sigma) {
  if (HEAT_KERNEL_CACHE.has(sigma)) return HEAT_KERNEL_CACHE.get(sigma);
  const radius = Math.ceil(sigma * 3);
  const size = radius * 2 + 1;
  const values = new Float32Array(size * size);
  const denom = 2 * sigma * sigma;
  for (let y = -radius; y <= radius; y++) {
    for (let x = -radius; x <= radius; x++) {
      values[(y + radius) * size + (x + radius)] = Math.exp(-(x * x + y * y) / denom);
    }
  }
  const kernel = { radius, size, values };
  HEAT_KERNEL_CACHE.set(sigma, kernel);
  return kernel;
}

function getHeatCanvasContext() {
  if (typeof document === 'undefined') return null;
  if (!heatCanvas) {
    try {
      heatCanvas = document.createElement('canvas');
      heatCanvas.width = HEAT_GRID;
      heatCanvas.height = HEAT_GRID;
      heatCtx = heatCanvas.getContext('2d');
    } catch {
      heatCanvas = null;
      heatCtx = null;
    }
  }
  return heatCtx;
}

function renderDensityDataURL(points) {
  const ctx = getHeatCanvasContext();
  if (!ctx || points.length === 0) return null;

  const sigma = points.length <= 15
    ? 4.6
    : points.length <= 80
      ? 3.9
      : points.length <= 400
        ? 3.3
        : 2.8;
  const { radius: kR, size: kSize, values: kernel } = getGaussianKernel(sigma);
  const grid = new Float32Array(HEAT_GRID * HEAT_GRID);
  const scale = HEAT_GRID / SIZE;

  for (let i = 0; i < points.length; i++) {
    const pt = points[i];
    const ix = Math.round((CX + pt[0] * R.doubleOut) * scale);
    const iy = Math.round((CY + pt[1] * R.doubleOut) * scale);
    if (ix < -kR || ix >= HEAT_GRID + kR || iy < -kR || iy >= HEAT_GRID + kR) continue;

    const minY = Math.max(-kR, -iy);
    const maxY = Math.min(kR, HEAT_GRID - 1 - iy);
    const minX = Math.max(-kR, -ix);
    const maxX = Math.min(kR, HEAT_GRID - 1 - ix);

    for (let ky = minY; ky <= maxY; ky++) {
      const rowOffset = (iy + ky) * HEAT_GRID;
      const kRowOffset = (ky + kR) * kSize;
      for (let kx = minX; kx <= maxX; kx++) {
        grid[rowOffset + ix + kx] += kernel[kRowOffset + kx + kR];
      }
    }
  }

  let maxVal = 0;
  for (let i = 0; i < grid.length; i++) {
    if (grid[i] > maxVal) maxVal = grid[i];
  }
  if (maxVal <= 0) return null;

  const img = ctx.createImageData(HEAT_GRID, HEAT_GRID);
  const data = img.data;
  const floor = 0.03;
  const invSpan = 1 / (1 - floor);

  for (let i = 0; i < grid.length; i++) {
    const ratio = grid[i] / maxVal;
    if (ratio <= floor) continue;
    const t = Math.pow((ratio - floor) * invSpan, 0.72);
    const p = i * 4;

    if (t < 0.35) {
      const u = t / 0.35;
      data[p] = 56;
      data[p + 1] = 189;
      data[p + 2] = 248;
      data[p + 3] = Math.round(u * 184);
    } else if (t < 0.7) {
      const u = (t - 0.35) / 0.35;
      data[p] = Math.round(56 + (245 - 56) * u);
      data[p + 1] = Math.round(189 + (158 - 189) * u);
      data[p + 2] = Math.round(248 + (11 - 248) * u);
      data[p + 3] = Math.round(184 + (214 - 184) * u);
    } else if (t < 0.93) {
      const u = (t - 0.7) / 0.23;
      data[p] = Math.round(245 + (239 - 245) * u);
      data[p + 1] = Math.round(158 + (68 - 158) * u);
      data[p + 2] = Math.round(11 + (68 - 11) * u);
      data[p + 3] = Math.round(214 + (234 - 214) * u);
    } else {
      const u = (t - 0.93) / 0.07;
      data[p] = Math.round(239 + (254 - 239) * u);
      data[p + 1] = Math.round(68 + (240 - 68) * u);
      data[p + 2] = Math.round(68 + (138 - 68) * u);
      data[p + 3] = Math.round(234 + (245 - 234) * u);
    }
  }

  ctx.putImageData(img, 0, 0);
  try {
    return heatCanvas.toDataURL('image/png');
  } catch {
    return null;
  }
}

export function createPrecisionHeatmapSVG(rawPoints, precisionStats = null, { showOverlay = true, showDots = true } = {}) {
  const points = sanitizePoints(rawPoints);
  const uid = ++heatUidCounter;
  const clipId = `t20-hclip-${uid}`;
  const gradId = `t20-hgrad-${uid}`;

  let defsHTML = `<clipPath id="${clipId}"><circle cx="${CX}" cy="${CY}" r="${R.miss}"/></clipPath>`;
  let heatLayerHTML = '';

  if (points.length > 0) {
    const dataUrl = renderDensityDataURL(points);
    if (dataUrl) {
      heatLayerHTML = `<image href="${dataUrl}" x="0" y="0" width="${SIZE}" height="${SIZE}" clip-path="url(#${clipId})" preserveAspectRatio="none"/>`;
    } else {
      defsHTML +=
        `<radialGradient id="${gradId}">` +
          `<stop offset="0%" stop-color="#ef4444" stop-opacity="0.52"/>` +
          `<stop offset="45%" stop-color="#f59e0b" stop-opacity="0.28"/>` +
          `<stop offset="80%" stop-color="#38bdf8" stop-opacity="0.12"/>` +
          `<stop offset="100%" stop-color="#38bdf8" stop-opacity="0"/>` +
        `</radialGradient>`;
      const recent = points.slice(-300);
      heatLayerHTML =
        `<g clip-path="url(#${clipId})">` +
          recent.map((pt) => {
            const p = denormalizePoint(pt);
            return p ? `<circle cx="${fmt(p.x)}" cy="${fmt(p.y)}" r="18" fill="url(#${gradId})"/>` : '';
          }).join('') +
        `</g>`;
    }
  }

  let dotsHTML = '';
  if (showDots && points.length > 0 && points.length <= 120) {
    dotsHTML =
      `<g clip-path="url(#${clipId})">` +
        points.map((pt) => {
          const p = denormalizePoint(pt);
          return p
            ? `<circle cx="${fmt(p.x)}" cy="${fmt(p.y)}" r="2.5" fill="rgba(255,255,255,0.84)" stroke="rgba(0,0,0,0.68)" stroke-width="0.9"/>`
            : '';
        }).join('') +
      `</g>`;
  }

  let overlayHTML = '';
  if (showOverlay && precisionStats?.hasDiagnostic && precisionStats.barycenter) {
    const b = denormalizePoint(precisionStats.barycenter);
    if (b) {
      const parts = [];
      const gr = Math.max(4, (Number(precisionStats.groupRadius) || 0) * R.doubleOut);

      // Cercle de groupement (RMS)
      parts.push(
        `<g clip-path="url(#${clipId})">` +
          `<circle cx="${fmt(b.x)}" cy="${fmt(b.y)}" r="${fmt(gr)}" fill="rgba(255,255,255,0.06)" stroke="rgba(0,0,0,0.62)" stroke-width="3.6"/>` +
          `<circle cx="${fmt(b.x)}" cy="${fmt(b.y)}" r="${fmt(gr)}" fill="none" stroke="#ffffff" stroke-width="1.8" stroke-dasharray="6 4"/>` +
        `</g>`
      );

      // Repère de la cible visée + segment de dérive
      if (precisionStats.target) {
        const t = denormalizePoint([precisionStats.target.cx, precisionStats.target.cy]);
        if (t) {
          if (Math.hypot(b.x - t.x, b.y - t.y) >= 4) {
            parts.push(
              `<line x1="${fmt(t.x)}" y1="${fmt(t.y)}" x2="${fmt(b.x)}" y2="${fmt(b.y)}" stroke="rgba(0,0,0,0.72)" stroke-width="3" stroke-linecap="round"/>` +
              `<line x1="${fmt(t.x)}" y1="${fmt(t.y)}" x2="${fmt(b.x)}" y2="${fmt(b.y)}" stroke="#fde047" stroke-width="1.6" stroke-dasharray="3 3" stroke-linecap="round"/>`
            );
          }
          parts.push(
            `<circle cx="${fmt(t.x)}" cy="${fmt(t.y)}" r="4.5" fill="none" stroke="rgba(0,0,0,0.78)" stroke-width="2.8"/>` +
            `<circle cx="${fmt(t.x)}" cy="${fmt(t.y)}" r="4.5" fill="none" stroke="#fde047" stroke-width="1.6"/>`
          );
        }
      }

      // Croix du barycentre
      const arm = 9;
      parts.push(
        `<g stroke-linecap="round">` +
          `<line x1="${fmt(b.x - arm)}" y1="${fmt(b.y)}" x2="${fmt(b.x + arm)}" y2="${fmt(b.y)}" stroke="rgba(0,0,0,0.8)" stroke-width="4"/>` +
          `<line x1="${fmt(b.x)}" y1="${fmt(b.y - arm)}" x2="${fmt(b.x)}" y2="${fmt(b.y + arm)}" stroke="rgba(0,0,0,0.8)" stroke-width="4"/>` +
          `<line x1="${fmt(b.x - arm)}" y1="${fmt(b.y)}" x2="${fmt(b.x + arm)}" y2="${fmt(b.y)}" stroke="#ffffff" stroke-width="2"/>` +
          `<line x1="${fmt(b.x)}" y1="${fmt(b.y - arm)}" x2="${fmt(b.x)}" y2="${fmt(b.y + arm)}" stroke="#ffffff" stroke-width="2"/>` +
          `<circle cx="${fmt(b.x)}" cy="${fmt(b.y)}" r="2.2" fill="#ffffff" stroke="#000000" stroke-width="0.8"/>` +
        `</g>`
      );

      overlayHTML = `<g style="pointer-events:none;">${parts.join('')}</g>`;
    }
  }

  return (
    `<svg viewBox="0 0 ${SIZE} ${SIZE}" role="img" aria-label="Carte de chaleur de précision">` +
      `<defs>${defsHTML}</defs>` +
      `<g opacity="0.58">${getStaticBoardMarkup()}</g>` +
      heatLayerHTML +
      dotsHTML +
      overlayHTML +
    `</svg>`
  );
}
