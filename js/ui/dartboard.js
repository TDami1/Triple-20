/* ==========================================================================
   TRIPLE 20 — Cible SVG interactive, Loupe à une main & Heatmap
   ========================================================================== */

import { BOARD_ORDER, createDart } from '../core/state.js';
import { getHeatColor } from '../core/stats.js';

const SVG_NS = 'http://www.w3.org/2000/svg';
const SIZE = 500;
const CX = 250;
const CY = 250;

const R = {
  miss: 244,
  numbers: 216,
  doubleOut: 188,
  doubleIn: 172,
  tripleOut: 120,
  tripleIn: 104,
  bull: 24,
  bullseye: 11
};

const HOLD_DELAY_MS = 160;
const DRAG_THRESHOLD_PX = 8;
const LOUPE_SPAN = 128;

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

    activePointerId = null;
    hideLoupe();
    try {
      wrap.releasePointerCapture(e.pointerId);
    } catch { /* ignoré */ }

    if (locked || !finalPt) return;
    const dart = pointToDart(finalPt.x, finalPt.y);
    if (dart) {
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

/* ---------- Heatmap SVG statique ---------- */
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
