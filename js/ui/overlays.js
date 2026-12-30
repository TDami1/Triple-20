/* ==========================================================================
   TRIPLE 20 — Modales, Tiroir en jeu, Toasts & Blocs Stats / Grades partagés
   ========================================================================== */

import {
  PLAYER_COLORS,
  PLAYER_EMOJIS
} from '../core/storage.js';
import { supportsHaptics, supportsSpeech } from '../core/audio.js';
import {
  computeDistribution,
  buildZoneHeatmapData,
  mergeZoneHits,
  mergeHitPoints,
  mergeRelPoints,
  formatZoneLabel,
  formatShortDate,
  formatDuration
} from '../core/stats.js';
import {
  isTrainingMode,
  evaluateTrainingGrade,
  TRAINING_GRADES
} from '../core/training.js';
import {
  computePrecisionStats,
  computeRelativeStats,
  getModePrecisionConfig,
  getDefaultTargetForMode
} from '../core/precision.js';
import {
  createHeatmapSVG,
  createPrecisionHeatmapSVG,
  createRelativeReticleSVG
} from './dartboard.js';
import { escapeHTML, icon, getSchemaSVG } from './visuals.js';

const overlayStack = [];
let keyListenerBound = false;
let onOverlayChange = null;

export function setOverlayChangeListener(callback) {
  onOverlayChange = typeof callback === 'function' ? callback : null;
}

function getOverlayRoot() {
  return document.getElementById('overlay-root');
}

function getToastRoot() {
  return document.getElementById('toast-root');
}

function bindGlobalKey() {
  if (keyListenerBound) return;
  keyListenerBound = true;
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape' || overlayStack.length === 0) return;
    const top = overlayStack[overlayStack.length - 1];
    if (top && top.dismissible) {
      e.preventDefault();
      closeOverlay(top.id);
    }
  });
}

/* ---------- Gestion de la pile de surcouches ---------- */
function pushOverlay({ id, element, dismissible = true, onClose = null }) {
  bindGlobalKey();
  const root = getOverlayRoot();
  if (!root) return null;

  if (id) closeOverlay(id);

  const entry = { id: id || `ov_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`, element, dismissible, onClose };
  overlayStack.push(entry);
  root.appendChild(element);

  if (dismissible) {
    element.addEventListener('click', (e) => {
      if (e.target === element) {
        closeOverlay(entry.id);
      }
    });
  }

  onOverlayChange?.();
  return entry;
}

export function closeOverlay(id = null) {
  if (overlayStack.length === 0) return;
  let idx = overlayStack.length - 1;
  if (id !== null) {
    idx = overlayStack.findIndex((item) => item.id === id);
    if (idx === -1) return;
  }
  const [entry] = overlayStack.splice(idx, 1);
  if (entry?.element?.parentNode) {
    entry.element.parentNode.removeChild(entry.element);
  }
  try { entry?.onClose?.(); } catch { /* noop */ }
  onOverlayChange?.();
}

export function dismissTopOverlay() {
  if (overlayStack.length === 0) return false;
  const top = overlayStack[overlayStack.length - 1];
  if (top && top.dismissible) {
    closeOverlay(top.id);
    return true;
  }
  return false;
}

export function closeAllOverlays() {
  while (overlayStack.length > 0) {
    closeOverlay();
  }
}

export function hasOpenOverlay() {
  return overlayStack.length > 0;
}

function createModalBackdrop({ title, bodyHTML = '', footerHTML = '', large = false, dismissible = true }) {
  const backdrop = document.createElement('div');
  backdrop.className = 'overlay-backdrop';
  backdrop.setAttribute('role', 'dialog');
  backdrop.setAttribute('aria-modal', 'true');

  backdrop.innerHTML =
    `<div class="modal${large ? ' modal--lg' : ''}">` +
      `<div class="modal__header">` +
        `<h3 class="modal__title truncate">${escapeHTML(title)}</h3>` +
        (dismissible
          ? `<button type="button" class="icon-btn icon-btn--ghost icon-btn--sm" data-close aria-label="Fermer">${icon('close', 18)}</button>`
          : '') +
      `</div>` +
      `<div class="modal__body">${bodyHTML}</div>` +
      (footerHTML ? `<div class="modal__footer">${footerHTML}</div>` : '') +
    `</div>`;

  return backdrop;
}

/* ---------- Notifications (Toasts) ---------- */
export function showToast(message, type = 'info', duration = 2200) {
  const root = getToastRoot();
  if (!root || !message) return;

  const toast = document.createElement('div');
  toast.className = `toast${type === 'success' ? ' toast--success' : type === 'error' ? ' toast--error' : ''}`;
  toast.textContent = message;
  root.appendChild(toast);

  while (root.children.length > 2) {
    root.removeChild(root.firstElementChild);
  }

  window.setTimeout(() => {
    toast.style.opacity = '0';
    toast.style.transition = 'opacity 160ms ease';
    window.setTimeout(() => toast.remove(), 170);
  }, duration);
}

/* ---------- Blocs Grades partagés (réutilisés par screens.js) ---------- */
function getUnrankedHint(modeId) {
  if (modeId === 'game121') return 'Termine au moins 3 essais pour obtenir un grade.';
  if (modeId === 'catch40') return 'Termine au moins 5 cibles pour obtenir un grade.';
  if (modeId === 'jdc') return 'Termine les 19 volées pour obtenir ton grade et ta couleur JDC.';
  if (modeId === 'routine') return 'Termine les 3 étapes pour obtenir un grade.';
  return 'Session trop courte pour obtenir un grade.';
}

export function renderGradeBadgeHTML(grade, { size = 'sm', showIcon = false, showSublabel = false } = {}) {
  if (!grade) return '';
  const sizeCls = size === 'lg' ? ' grade-badge--lg' : size === 'md' ? ' grade-badge--md' : '';
  const iconHTML = showIcon ? icon('award', size === 'lg' ? 15 : size === 'md' ? 13 : 11) : '';
  const text = showSublabel && grade.sublabel
    ? `${grade.label} · ${grade.sublabel}`
    : grade.label;
  return (
    `<span class="grade-badge${sizeCls}" style="--grade-color:${escapeHTML(grade.color)};--grade-bg:${escapeHTML(grade.bg)};">` +
      `${iconHTML}<span>${escapeHTML(text)}</span>` +
    `</span>`
  );
}

export function renderGradeCardHTML(grade, { modeId = '', kicker = 'Grade obtenu', showUnranked = true } = {}) {
  if (!grade) {
    return showUnranked
      ? `<div class="grade-card grade-card--unranked">${escapeHTML(getUnrankedHint(modeId))}</div>`
      : '';
  }

  const pipsHTML = TRAINING_GRADES.map((g) => {
    const filled = g.level <= grade.level;
    return `<span class="grade-pip${filled ? ' is-filled' : ''}"${filled ? ` style="--pip-color:${escapeHTML(g.color)};"` : ''}></span>`;
  }).join('');

  const hintText = grade.nextHint
    ? `Prochain palier : ${grade.nextHint}`
    : 'Grade maximal atteint !';

  return (
    `<div class="grade-card" style="--grade-color:${escapeHTML(grade.color)};--grade-bg:${escapeHTML(grade.bg)};">` +
      `<div class="grade-card__top">` +
        `<div class="grade-card__left">` +
          `<span class="grade-card__icon">${icon('award', 18)}</span>` +
          `<div style="min-width:0;">` +
            `<div class="grade-card__kicker">${escapeHTML(kicker)}</div>` +
            `<div class="grade-card__title-row">` +
              `<span class="grade-card__title">${escapeHTML(grade.label)}</span>` +
              (grade.sublabel ? `<span class="grade-card__sub">${escapeHTML(grade.sublabel)}</span>` : '') +
            `</div>` +
          `</div>` +
        `</div>` +
        `<span class="grade-card__level tabular">${grade.level}/${TRAINING_GRADES.length}</span>` +
      `</div>` +
      `<div class="grade-pips" aria-hidden="true">${pipsHTML}</div>` +
      `<div class="grade-card__hint">${escapeHTML(hintText)}</div>` +
    `</div>`
  );
}

/* ---------- Blocs Stats, Heatmaps & Viseur partagés (réutilisés par screens.js) ---------- */
export function renderDistributionHTML(hitsByZone) {
  const d = computeDistribution(hitsByZone);
  if (d.total === 0) {
    return `<div class="empty-state text-xs" style="padding:10px;">Aucune fléchette enregistrée pour le moment.</div>`;
  }

  const items = [
    { key: 'single', label: 'Simples', count: d.single, pct: d.pct.single, color: 'var(--text-secondary)' },
    { key: 'double', label: 'Doubles', count: d.double, pct: d.pct.double, color: 'var(--info)' },
    { key: 'triple', label: 'Triples', count: d.triple, pct: d.pct.triple, color: 'var(--warning)' },
    { key: 'bull', label: 'Bulle', count: d.bull, pct: d.pct.bull, color: 'var(--accent)' },
    { key: 'miss', label: 'Miss', count: d.miss, pct: d.pct.miss, color: 'var(--danger)' }
  ];

  const segments = items
    .filter((it) => it.count > 0)
    .map((it) => `<div class="dist-seg" style="width:${(it.count / d.total) * 100}%;background:${it.color};" title="${it.label} : ${it.count}"></div>`)
    .join('');

  const legend = items
    .map((it) => `<span><i class="dist-dot" style="background:${it.color};"></i>${it.label} <strong>${it.pct}%</strong> <span class="text-faint">(${it.count})</span></span>`)
    .join('');

  return `<div class="dist-bar">${segments}</div><div class="dist-legend tabular">${legend}</div>`;
}

export function renderHeatmapModeToggleHTML(activeMode = 'zones', attrOrOpts = 'data-hm-mode') {
  const opts = typeof attrOrOpts === 'string' ? { attrName: attrOrOpts } : (attrOrOpts || {});
  const attrName = opts.attrName || 'data-hm-mode';
  const showRelative = Boolean(opts.showRelative);
  const mode = activeMode === 'relative' && showRelative
    ? 'relative'
    : activeMode === 'precision'
      ? 'precision'
      : 'zones';
  const extraCls = showRelative ? ' heatmap-mode-toggle--3' : '';

  return (
    `<div class="segmented heatmap-mode-toggle${extraCls}">` +
      `<button type="button" class="segmented__btn${mode === 'zones' ? ' is-active' : ''}" ${attrName}="zones">Zones</button>` +
      `<button type="button" class="segmented__btn${mode === 'precision' ? ' is-active' : ''}" ${attrName}="precision">Précision</button>` +
      (showRelative
        ? `<button type="button" class="segmented__btn${mode === 'relative' ? ' is-active' : ''}" ${attrName}="relative">Viseur</button>`
        : '') +
    `</div>`
  );
}

export function renderHeatmapBlockHTML(hitsByZone, { showTopZone = true } = {}) {
  const data = buildZoneHeatmapData(hitsByZone);
  if (data.total === 0) {
    return `<div class="empty-state text-xs" style="padding:14px;">Lance quelques fléchettes pour visualiser la carte de chaleur.</div>`;
  }
  const topLine = showTopZone && data.topZone
    ? `<div class="text-xs text-muted">Zone la plus touchée : <strong style="color:var(--text-primary);">${escapeHTML(formatZoneLabel(data.topZone))}</strong> (${data.topCount})</div>`
    : '';
  return (
    `<div class="heatmap-wrap">` +
      createHeatmapSVG(data) +
      `<div class="heatmap-scale"><span>Peu</span><span class="heatmap-scale__bar"></span><span>Souvent</span></div>` +
      topLine +
    `</div>`
  );
}

export function renderPrecisionHeatmapBlockHTML(hitPoints, precisionStats = null, {
  modeId = null,
  options = null,
  totalDarts = 0,
  precisionEnabled = true,
  showFocusChips = true,
  showDiagnostic = true,
  showOverlay = true,
  focusAttr = 'data-prec-focus',
  focus = 'auto',
  preferredTarget = undefined,
  mixedTargetHint = '',
  multiHint = ''
} = {}) {
  const pts = Array.isArray(hitPoints) ? hitPoints : [];

  if (pts.length === 0) {
    const title = precisionEnabled ? 'Aucun impact précis enregistré' : 'Suivi de précision désactivé';
    const desc = precisionEnabled
      ? 'Sur mobile, maintiens le doigt sur la cible pour utiliser la loupe ; sur PC, clique directement à l’endroit de l’impact.'
      : 'Active la heatmap de précision dans Paramètres → Confort pour enregistrer les impacts exacts (x, y).';
    const fallbackNote = totalDarts > 0
      ? `<span class="text-xs text-faint tabular">${totalDarts} fléchette${totalDarts > 1 ? 's' : ''} visible${totalDarts > 1 ? 's' : ''} dans la vue Zones.</span>`
      : '';
    return (
      `<div class="precision-empty">` +
        `<strong>${escapeHTML(title)}</strong>` +
        `<span>${escapeHTML(desc)}</span>` +
        fallbackNote +
      `</div>`
    );
  }

  const stats = precisionStats || computePrecisionStats(pts, {
    modeId,
    options,
    focus,
    preferredTarget
  });

  let focusChipsHTML = '';
  if (showFocusChips && stats.showFocusChips) {
    const targets = Array.isArray(stats.availableTargets) ? [...stats.availableTargets] : [];
    if (stats.target && !targets.some((t) => t.id === stats.target.id)) {
      targets.push({ id: stats.target.id, label: stats.target.label, count: stats.sampleCount });
    }
    if (targets.length > 0) {
      const targetButtons = targets.map((t) =>
        `<button type="button" class="precision-chip tabular${stats.focus === t.id ? ' is-active' : ''}" ${focusAttr}="${escapeHTML(t.id)}">${escapeHTML(t.label)} (${t.count})</button>`
      );
      const mapOnlyBtn = `<button type="button" class="precision-chip${stats.focus === 'none' ? ' is-active' : ''}" ${focusAttr}="none">Carte seule</button>`;
      const ordered = stats.kind === 'multi'
        ? [mapOnlyBtn, ...targetButtons]
        : [...targetButtons, mapOnlyBtn];

      focusChipsHTML =
        `<div class="precision-focus-row" role="group" aria-label="Cible analysée">` +
          ordered.join('') +
        `</div>`;
    }
  }

  const svgHTML = createPrecisionHeatmapSVG(pts, stats, { showOverlay, showDots: true });

  const legendHTML = showOverlay && stats.hasDiagnostic && stats.target
    ? `<div class="heatmap-legend">` +
        `<span class="heatmap-legend__item"><i class="heatmap-legend__cross" aria-hidden="true"></i>Barycentre</span>` +
        `<span class="heatmap-legend__item"><i class="heatmap-legend__circle" aria-hidden="true"></i>Groupement</span>` +
        `<span class="heatmap-legend__item"><i class="heatmap-legend__target" aria-hidden="true"></i>Cible (${escapeHTML(stats.target.label)})</span>` +
      `</div>`
    : '';

  const n = stats.total || pts.length;
  const countBase = totalDarts > n
    ? `${n} / ${totalDarts} fléchettes avec impact précis`
    : `${n} impact${n > 1 ? 's' : ''} précis`;
  const disabledTag = !precisionEnabled ? ' · suivi désactivé' : '';
  const countHTML = `<div class="text-xs text-muted tabular">${escapeHTML(countBase + disabledTag)}</div>`;

  let diagHTML = '';
  if (showDiagnostic) {
    if (stats.hasDiagnostic && stats.target) {
      const boxes = [
        { label: 'Décalage', value: stats.offsetLabel || 'Centré' },
        { label: 'Groupement', value: `~${stats.groupRadiusMm} mm` },
        { label: `Dans ${stats.target.label}`, value: `${stats.hitRate}%` }
      ];
      const noteText = `Sur ${stats.sampleCount} impact${stats.sampleCount > 1 ? 's' : ''} autour de ${stats.target.article}${stats.target.label} · échelle indicative (double ext. = 170 mm).`;

      diagHTML =
        `<div class="precision-diag">` +
          `<div class="stats-grid stats-grid--3">` +
            boxes.map((b) => `<div class="stat-box"><span class="stat-box__val tabular">${escapeHTML(b.value)}</span><span class="stat-box__label">${escapeHTML(b.label)}</span></div>`).join('') +
          `</div>` +
          (stats.summary ? `<div class="precision-diag__text">${escapeHTML(stats.summary)}</div>` : '') +
          `<div class="precision-diag__note">${escapeHTML(noteText)}</div>` +
        `</div>`;
    } else if (stats.summary) {
      diagHTML =
        `<div class="precision-diag">` +
          `<div class="precision-diag__text precision-diag__text--muted">${escapeHTML(stats.summary)}</div>` +
        `</div>`;
    } else if (mixedTargetHint && stats.kind === 'single' && !stats.target) {
      diagHTML = `<div class="precision-diag__note">${escapeHTML(mixedTargetHint)}</div>`;
    }
  } else if (multiHint) {
    diagHTML = `<div class="precision-diag__note">${escapeHTML(multiHint)}</div>`;
  }

  return (
    `<div class="heatmap-wrap">` +
      focusChipsHTML +
      svgHTML +
      `<div class="heatmap-scale"><span>Peu</span><span class="heatmap-scale__bar heatmap-scale__bar--precision"></span><span>Souvent</span></div>` +
      legendHTML +
      countHTML +
      diagHTML +
    `</div>`
  );
}

export function renderRelativeReticleBlockHTML(relPoints, relStats = null, {
  totalDarts = 0,
  precisionEnabled = true,
  showDiagnostic = true,
  showOverlay = true,
  multiHint = ''
} = {}) {
  const pts = Array.isArray(relPoints) ? relPoints : [];

  if (pts.length === 0) {
    const title = precisionEnabled ? 'Aucun impact sur cible imposée' : 'Suivi de précision désactivé';
    const desc = precisionEnabled
      ? 'Sur les modes guidés, utilise la loupe sur mobile (ou clique sur PC) pour enregistrer ton décalage par rapport à la cible demandée.'
      : 'Active la heatmap de précision dans Paramètres → Confort pour analyser ta dérive relative.';
    const fallbackNote = totalDarts > 0
      ? `<span class="text-xs text-faint tabular">${totalDarts} fléchette${totalDarts > 1 ? 's' : ''} visible${totalDarts > 1 ? 's' : ''} dans la vue Zones.</span>`
      : '';
    return (
      `<div class="precision-empty">` +
        `<strong>${escapeHTML(title)}</strong>` +
        `<span>${escapeHTML(desc)}</span>` +
        fallbackNote +
      `</div>`
    );
  }

  const stats = relStats || computeRelativeStats(pts);
  const svgHTML = createRelativeReticleSVG(pts, stats, { showOverlay, showDots: true });

  const legendHTML = showOverlay && stats.hasDiagnostic
    ? `<div class="heatmap-legend">` +
        `<span class="heatmap-legend__item"><i class="heatmap-legend__cross" aria-hidden="true"></i>Barycentre</span>` +
        `<span class="heatmap-legend__item"><i class="heatmap-legend__circle" aria-hidden="true"></i>Groupement</span>` +
        `<span class="heatmap-legend__item"><i class="heatmap-legend__target" aria-hidden="true"></i>Cible visée</span>` +
      `</div>`
    : '';

  const n = stats.sampleCount || 0;
  const countParts = [`${n} impact${n > 1 ? 's' : ''} analysé${n > 1 ? 's' : ''}`];
  if (stats.outliers > 0) {
    countParts.push(`${stats.outliers} hors rayon ignoré${stats.outliers > 1 ? 's' : ''}`);
  }
  if (!precisionEnabled) {
    countParts.push('suivi désactivé');
  }
  const countHTML = `<div class="text-xs text-muted tabular">${escapeHTML(countParts.join(' · '))}</div>`;

  let diagHTML = '';
  if (showDiagnostic) {
    if (stats.hasDiagnostic) {
      const boxes = [
        { label: 'Décalage', value: stats.offsetLabel || 'Centré' },
        { label: 'Groupement', value: `~${stats.groupRadiusMm} mm` },
        { label: 'Rayon médian', value: `~${stats.groupMedianMm} mm` }
      ];
      diagHTML =
        `<div class="precision-diag">` +
          `<div class="stats-grid stats-grid--3">` +
            boxes.map((b) => `<div class="stat-box"><span class="stat-box__val tabular">${escapeHTML(b.value)}</span><span class="stat-box__label">${escapeHTML(b.label)}</span></div>`).join('') +
          `</div>` +
          (stats.summary ? `<div class="precision-diag__text">${escapeHTML(stats.summary)}</div>` : '') +
          `<div class="precision-diag__note">Repère centré sur chaque cible visée (haut/bas/gauche/droite) · échelle indicative.</div>` +
        `</div>`;
    } else if (stats.summary) {
      diagHTML =
        `<div class="precision-diag">` +
          `<div class="precision-diag__text precision-diag__text--muted">${escapeHTML(stats.summary)}</div>` +
        `</div>`;
    }
  } else if (multiHint) {
    diagHTML = `<div class="precision-diag__note">${escapeHTML(multiHint)}</div>`;
  }

  return (
    `<div class="heatmap-wrap">` +
      svgHTML +
      `<div class="heatmap-scale"><span>Peu</span><span class="heatmap-scale__bar heatmap-scale__bar--precision"></span><span>Souvent</span></div>` +
      legendHTML +
      countHTML +
      diagHTML +
    `</div>`
  );
}

function renderRankingsHTML(rankings = []) {
  const medals = ['🥇', '🥈', '🥉'];
  if (!rankings.length) return '';
  return (
    `<div class="stack-xs">` +
      rankings.map((r) => {
        const isFirst = r.isWinner || r.rank === 1;
        const pos = r.rank <= 3 ? medals[r.rank - 1] : `${r.rank}.`;
        return (
          `<div class="ranking-row${isFirst ? ' ranking-row--first' : ''}">` +
            `<span class="ranking-pos tabular">${pos}</span>` +
            `<span class="avatar avatar--sm" style="--player-color:${escapeHTML(r.color)}">${escapeHTML(r.emoji || '🎯')}</span>` +
            `<div class="roster-item__info">` +
              `<div class="roster-item__name truncate">${escapeHTML(r.name)}</div>` +
              (r.detail ? `<div class="text-xs text-muted truncate">${escapeHTML(r.detail)}</div>` : '') +
            `</div>` +
            `<div class="fw-bold tabular" style="font-size:1.08rem;">${escapeHTML(r.score)}</div>` +
          `</div>`
        );
      }).join('') +
    `</div>`
  );
}

function renderTrainingRecapHTML(summary, player, mode, grade) {
  const boxes = buildPlayerMatchStatBoxes(summary.modeId, player, mode);
  const gridHTML =
    `<div class="stats-grid">` +
      boxes.map((b) => `<div class="stat-box"><span class="stat-box__val tabular" style="font-size:1.12rem;">${escapeHTML(b.value)}</span><span class="stat-box__label">${escapeHTML(b.label)}</span></div>`).join('') +
    `</div>`;
  const durationHTML = summary.durationMs
    ? `<div class="training-duration-note">${icon('clock', 13)}<span>Durée : ${escapeHTML(formatDuration(summary.durationMs))} · à titre indicatif</span></div>`
    : '';
  return (
    `<div class="stack-sm">` +
      renderGradeCardHTML(grade, { modeId: summary.modeId }) +
      gridHTML +
      durationHTML +
    `</div>`
  );
}

/* ---------- Confirmation ---------- */
export function openConfirmModal({
  title = 'Confirmation',
  message = '',
  confirmLabel = 'Confirmer',
  cancelLabel = 'Annuler',
  danger = false,
  onConfirm
}) {
  const id = 'confirm';
  const backdrop = createModalBackdrop({
    title,
    bodyHTML: `<p class="text-muted text-sm" style="line-height:1.5;">${escapeHTML(message)}</p>`,
    footerHTML:
      `<button type="button" class="btn btn--secondary" style="flex:1;" data-cancel>${escapeHTML(cancelLabel)}</button>` +
      `<button type="button" class="btn ${danger ? 'btn--danger' : 'btn--primary'}" style="flex:1;" data-ok>${escapeHTML(confirmLabel)}</button>`,
    dismissible: true
  });

  backdrop.querySelector('[data-close]')?.addEventListener('click', () => closeOverlay(id));
  backdrop.querySelector('[data-cancel]')?.addEventListener('click', () => closeOverlay(id));
  backdrop.querySelector('[data-ok]')?.addEventListener('click', () => {
    closeOverlay(id);
    onConfirm?.();
  });

  pushOverlay({ id, element: backdrop, dismissible: true });
}

/* ---------- Fiche de règles illustrée ---------- */
export function openRulesModal(mode) {
  if (!mode) return;
  const id = 'rules';
  const rules = mode.rules || { goal: mode.shortDesc, howTo: [], win: '' };
  const schema = rules.schema ? getSchemaSVG(rules.schema) : '';
  const winHeading = isTrainingMode(mode.id) ? 'Évaluation & grade' : 'Comment gagner';

  const bodyHTML =
    `<div class="stack-sm">` +
      `<div class="rules-block">` +
        `<h4>Le but</h4>` +
        `<p class="text-sm" style="line-height:1.45;">${escapeHTML(rules.goal)}</p>` +
      `</div>` +
      `<div class="rules-block">` +
        `<h4>Comment on joue</h4>` +
        `<ul class="rules-list">${(rules.howTo || []).map((line) => `<li>${escapeHTML(line)}</li>`).join('')}</ul>` +
        (schema ? `<div class="rules-schema">${schema}</div>` : '') +
      `</div>` +
      (rules.win
        ? `<div class="rules-block"><h4>${winHeading}</h4><p class="text-sm text-muted" style="line-height:1.45;">${escapeHTML(rules.win)}</p></div>`
        : '') +
    `</div>`;

  const backdrop = createModalBackdrop({
    title: `Règles — ${mode.name}`,
    bodyHTML,
    footerHTML: `<button type="button" class="btn btn--primary btn--block" data-close>Compris</button>`,
    dismissible: true
  });

  backdrop.querySelectorAll('[data-close]').forEach((btn) => {
    btn.addEventListener('click', () => closeOverlay(id));
  });

  pushOverlay({ id, element: backdrop, dismissible: true });
}

/* ---------- Menu latéral pendant une partie ---------- */
export function openGameDrawer({
  mode,
  settings,
  canFullscreen = false,
  isFullscreen = false,
  onOpenStats,
  onOpenRules,
  onRestart,
  onOpenQuickSettings,
  onToggleFullscreen,
  onFinishEarly,
  onQuit
}) {
  const id = 'game-drawer';
  const backdrop = document.createElement('div');
  backdrop.className = 'overlay-backdrop overlay-backdrop--drawer';
  backdrop.setAttribute('role', 'dialog');
  backdrop.setAttribute('aria-modal', 'true');

  backdrop.innerHTML =
    `<nav class="drawer" aria-label="Menu de la partie">` +
      `<div class="drawer__header">` +
        `<div class="row" style="min-width:0;">` +
          `<img src="./assets/icons/icon.svg" alt="" width="28" height="28" style="border-radius:7px;" />` +
          `<div style="min-width:0;">` +
            `<div class="fw-bold truncate" style="font-size:0.96rem;">${escapeHTML(mode?.name || 'Partie')}</div>` +
            `<div class="text-xs text-faint">Triple 20</div>` +
          `</div>` +
        `</div>` +
        `<button type="button" class="icon-btn icon-btn--ghost icon-btn--sm" data-close aria-label="Fermer">${icon('close', 18)}</button>` +
      `</div>` +
      `<div class="drawer__body">` +
        `<button type="button" class="drawer__item" data-act="resume">${icon('play')} Reprendre la partie</button>` +
        `<button type="button" class="drawer__item" data-act="stats">${icon('stats')} Statistiques, volées & heatmap</button>` +
        `<button type="button" class="drawer__item" data-act="rules">${icon('book')} Règles du mode</button>` +
        `<div class="drawer__sep"></div>` +
        `<button type="button" class="drawer__item" data-act="settings">${icon('settings')} Paramètres rapides</button>` +
        (canFullscreen
          ? `<button type="button" class="drawer__item" data-act="fullscreen">${icon('fullscreen')} ${isFullscreen ? 'Quitter le plein écran' : 'Mode plein écran'}</button>`
          : '') +
        `<div class="drawer__sep"></div>` +
        (mode?.allowEarlyFinish
          ? `<button type="button" class="drawer__item" data-act="finish">${icon('flag')} Terminer la session</button>`
          : '') +
        `<button type="button" class="drawer__item" data-act="restart">${icon('replay')} Recommencer la partie</button>` +
        `<button type="button" class="drawer__item drawer__item--danger" data-act="quit">${icon('home')} Quitter vers l’accueil</button>` +
        `<p class="text-xs text-faint" style="padding:8px 14px 4px;">La partie en cours est sauvegardée automatiquement.</p>` +
      `</div>` +
    `</nav>`;

  backdrop.querySelector('[data-close]')?.addEventListener('click', () => closeOverlay(id));
  backdrop.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-act]');
    if (!btn) return;
    const act = btn.dataset.act;
    closeOverlay(id);
    if (act === 'stats') onOpenStats?.();
    else if (act === 'rules') onOpenRules?.();
    else if (act === 'settings') onOpenQuickSettings?.();
    else if (act === 'fullscreen') onToggleFullscreen?.();
    else if (act === 'finish') onFinishEarly?.();
    else if (act === 'restart') onRestart?.();
    else if (act === 'quit') onQuit?.();
  });

  void settings;
  pushOverlay({ id, element: backdrop, dismissible: true });
}

/* ---------- Paramètres rapides en jeu (allégés) ---------- */
export function openQuickSettingsModal({ settings, activePlayer, showCheckoutOption = false, onChangeSettings, onToggleCheckoutAssist }) {
  const id = 'quick-settings';
  const current = { ...settings };
  let checkoutOn = activePlayer ? activePlayer.checkoutAssist !== false : true;
  const volPct = Math.round((current.soundVolume ?? 0.7) * 100);

  const toggleRow = (key, label, checked) =>
    `<div class="option-row">` +
      `<div class="option-head">` +
        `<span class="option-label">${escapeHTML(label)}</span>` +
        `<label class="switch"><input type="checkbox" data-toggle="${key}" ${checked ? 'checked' : ''}/><span class="switch__track"></span></label>` +
      `</div>` +
    `</div>`;

  const bodyHTML =
    `<div>` +
      toggleRow('soundEnabled', 'Bruitages', current.soundEnabled) +
      `<div class="option-row">` +
        `<div class="option-head"><span class="option-label text-sm text-muted">Volume</span><span class="text-xs fw-bold tabular" id="qs-vol-val">${volPct}%</span></div>` +
        `<input type="range" class="range" min="0" max="100" step="5" value="${volPct}" data-range="soundVolume"/>` +
      `</div>` +
      (supportsSpeech() ? toggleRow('voiceEnabled', 'Annonce vocale', current.voiceEnabled) : '') +
      (supportsHaptics() ? toggleRow('hapticsEnabled', 'Vibrations', current.hapticsEnabled) : '') +
      (showCheckoutOption && activePlayer
        ? toggleRow('checkoutAssist', `Aide checkout (${activePlayer.name})`, checkoutOn)
        : '') +
    `</div>`;

  const backdrop = createModalBackdrop({
    title: 'Paramètres rapides',
    bodyHTML,
    footerHTML: `<button type="button" class="btn btn--primary btn--block" data-close>Fermer</button>`,
    dismissible: true
  });

  const body = backdrop.querySelector('.modal__body');

  body.addEventListener('change', (e) => {
    const toggle = e.target.closest('[data-toggle]');
    if (!toggle) return;
    const key = toggle.dataset.toggle;
    if (key === 'checkoutAssist') {
      checkoutOn = toggle.checked;
      onToggleCheckoutAssist?.(checkoutOn);
    } else {
      current[key] = toggle.checked;
      onChangeSettings?.({ [key]: toggle.checked });
    }
  });

  body.addEventListener('input', (e) => {
    const range = e.target.closest('[data-range="soundVolume"]');
    if (!range) return;
    const val = Number(range.value) / 100;
    current.soundVolume = val;
    const lbl = body.querySelector('#qs-vol-val');
    if (lbl) lbl.textContent = `${range.value}%`;
    onChangeSettings?.({ soundVolume: val });
  });

  backdrop.querySelectorAll('[data-close]').forEach((btn) => {
    btn.addEventListener('click', () => closeOverlay(id));
  });

  pushOverlay({ id, element: backdrop, dismissible: true });
}

/* ---------- Tir au centre (classement complet) ---------- */
export function openBullOffModal({
  entries = [],
  title = 'Tir au centre',
  subtitle = 'Chacun lance 1 flèche. Clique sur les joueurs du plus proche au plus loin du centre.',
  onConfirm
}) {
  const id = 'bulloff';
  let picked = [];

  const backdrop = createModalBackdrop({
    title,
    bodyHTML: '',
    footerHTML:
      `<button type="button" class="btn btn--secondary btn--sm" data-reset>Réinitialiser</button>` +
      `<button type="button" class="btn btn--primary" style="flex:1;" data-confirm disabled>Valider l’ordre</button>`,
    dismissible: true
  });

  const body = backdrop.querySelector('.modal__body');
  const confirmBtn = backdrop.querySelector('[data-confirm]');

  function render() {
    body.innerHTML =
      `<div class="stack-sm">` +
        `<p class="text-sm text-muted" style="line-height:1.4;">${escapeHTML(subtitle)}</p>` +
        `<div class="stack-xs">` +
          entries.map((entry) => {
            const rankIdx = picked.indexOf(entry.id);
            const isPicked = rankIdx !== -1;
            return (
              `<button type="button" class="bulloff-item${isPicked ? ' is-picked' : ''}" data-pick="${escapeHTML(entry.id)}">` +
                `<span class="avatar avatar--sm" style="--player-color:${escapeHTML(entry.color)}">${escapeHTML(entry.emoji || '🎯')}</span>` +
                `<div class="roster-item__info">` +
                  `<div class="truncate">${escapeHTML(entry.name)}</div>` +
                  (entry.sub ? `<div class="text-xs text-muted truncate">${escapeHTML(entry.sub)}</div>` : '') +
                `</div>` +
                `<span class="bulloff-rank tabular">${isPicked ? rankIdx + 1 : '—'}</span>` +
              `</button>`
            );
          }).join('') +
        `</div>` +
      `</div>`;

    confirmBtn.disabled = picked.length !== entries.length;
  }

  body.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-pick]');
    if (!btn) return;
    const pid = btn.dataset.pick;
    if (picked.includes(pid)) {
      picked = picked.filter((x) => x !== pid);
    } else {
      picked.push(pid);
    }
    render();
  });

  backdrop.querySelector('[data-reset]')?.addEventListener('click', () => {
    picked = [];
    render();
  });

  confirmBtn.addEventListener('click', () => {
    if (picked.length !== entries.length) return;
    const result = [...picked];
    closeOverlay(id);
    onConfirm?.(result);
  });

  backdrop.querySelector('[data-close]')?.addEventListener('click', () => closeOverlay(id));

  render();
  pushOverlay({ id, element: backdrop, dismissible: true });
}

/* ---------- Contenu Stats, Heatmap & Historique des volées ---------- */
function restoreTabsScroll(container, prevKey, prevScrollLeft) {
  const tabs = container.querySelector('.tabs');
  if (!tabs) return;
  if (prevKey && tabs.dataset.tabsKey !== prevKey) return;
  tabs.scrollLeft = prevScrollLeft;

  const active = tabs.querySelector('.tab.is-active');
  if (!active) return;
  const tabsRect = tabs.getBoundingClientRect();
  if (tabsRect.width === 0) return;
  const activeRect = active.getBoundingClientRect();
  if (activeRect.left < tabsRect.left) {
    tabs.scrollLeft -= (tabsRect.left - activeRect.left + 8);
  } else if (activeRect.right > tabsRect.right) {
    tabs.scrollLeft += (activeRect.right - tabsRect.right + 8);
  }
}

function buildPlayerFilterTabs(players, activeId, attrName) {
  if (!players || players.length <= 1) return '';
  return (
    `<div class="tabs" style="margin-bottom:8px;" data-tabs-key="${escapeHTML(attrName)}">` +
      `<button type="button" class="tab${activeId === 'ALL' ? ' is-active' : ''}" ${attrName}="ALL">Tous</button>` +
      players.map((p) =>
        `<button type="button" class="tab${activeId === p.id ? ' is-active' : ''}" ${attrName}="${escapeHTML(p.id)}">${escapeHTML(p.emoji)} ${escapeHTML(p.name)}</button>`
      ).join('') +
    `</div>`
  );
}

function buildMatchStatsContent(summary, mode, selectedPlayerId, {
  heatmapMode = 'zones',
  precisionFocus = 'auto',
  precisionEnabled = true
} = {}) {
  const players = summary.players || [];
  const multi = players.length > 1;
  const activeId = selectedPlayerId || (multi ? 'ALL' : players[0]?.id);
  const isAllMulti = Boolean(activeId === 'ALL' && multi);

  let hits = {};
  const hitPoints = [];
  const relPoints = [];
  let totalDarts = 0;
  let headerMeta = '';
  let statsCards = '';

  if (isAllMulti) {
    for (const p of players) {
      mergeZoneHits(hits, p.hitsByZone);
      mergeHitPoints(hitPoints, p.hitPoints);
      mergeRelPoints(relPoints, p.relPoints);
      totalDarts += Number(p.dartsThrown) || 0;
    }
    headerMeta = `<div class="text-xs text-muted">Cumul de tous les joueurs · <strong class="tabular">${totalDarts}</strong> fléchettes</div>`;
  } else {
    const pl = players.find((p) => p.id === activeId) || players[0];
    if (pl) {
      hits = pl.hitsByZone || {};
      mergeHitPoints(hitPoints, pl.hitPoints);
      mergeRelPoints(relPoints, pl.relPoints);
      totalDarts = Number(pl.dartsThrown) || 0;
      const boxes = buildPlayerMatchStatBoxes(summary.modeId, pl, mode);
      statsCards =
        `<div class="stats-grid">` +
          boxes.map((b) => `<div class="stat-box"><span class="stat-box__val tabular">${escapeHTML(b.value)}</span><span class="stat-box__label">${escapeHTML(b.label)}</span></div>`).join('') +
        `</div>`;
    }
  }

  const precisionConfig = getModePrecisionConfig(summary.modeId);
  const canTogglePrecision = Boolean(precisionEnabled || hitPoints.length > 0 || relPoints.length > 0);
  const canShowRelative = Boolean(canTogglePrecision && (precisionConfig.allowRelative || relPoints.length > 0));
  const effectiveMode = !canTogglePrecision
    ? 'zones'
    : heatmapMode === 'relative' && canShowRelative
      ? 'relative'
      : heatmapMode === 'precision'
        ? 'precision'
        : 'zones';

  const multiHint = 'Sélectionne un joueur ci-dessus pour afficher son barycentre et son diagnostic.';

  let heatmapBody = '';
  if (effectiveMode === 'relative') {
    heatmapBody = renderRelativeReticleBlockHTML(relPoints, null, {
      totalDarts,
      precisionEnabled,
      showDiagnostic: !isAllMulti,
      showOverlay: !isAllMulti,
      multiHint
    });
  } else if (effectiveMode === 'precision') {
    heatmapBody = renderPrecisionHeatmapBlockHTML(hitPoints, null, {
      modeId: summary.modeId,
      options: summary.options,
      totalDarts,
      precisionEnabled,
      showFocusChips: !isAllMulti,
      showDiagnostic: !isAllMulti,
      showOverlay: !isAllMulti,
      focus: precisionFocus,
      preferredTarget: getDefaultTargetForMode(summary.modeId, summary.options),
      multiHint
    });
  } else {
    heatmapBody = renderHeatmapBlockHTML(hits);
  }

  return (
    `<div class="stack-md">` +
      buildPlayerFilterTabs(players, activeId, 'data-stat-player') +
      headerMeta +
      statsCards +
      `<div class="stack-xs"><div class="section-title" style="margin-bottom:2px;">Répartition des zones</div>${renderDistributionHTML(hits)}</div>` +
      `<div class="stack-xs">` +
        `<div class="heatmap-head">` +
          `<div class="section-title" style="margin-bottom:0;">Carte de chaleur</div>` +
          (canTogglePrecision
            ? renderHeatmapModeToggleHTML(effectiveMode, { attrName: 'data-hm-mode', showRelative: canShowRelative })
            : '') +
        `</div>` +
        heatmapBody +
      `</div>` +
    `</div>`
  );
}

function formatTurnDartLabel(d) {
  const lbl = String(d?.label || d?.code || '•');
  return /^S\d+$/.test(lbl) ? lbl.slice(1) : lbl;
}

function getTurnDartClass(d) {
  if (!d) return 'turn-dart is-empty';
  let cls = 'turn-dart';
  if (d.slotClass) {
    if (d.slotClass.includes('is-bust')) return 'turn-dart is-bust';
    if (d.slotClass.includes('is-miss')) return 'turn-dart is-miss';
    if (d.slotClass.includes('is-triple')) return 'turn-dart is-triple';
    if (d.slotClass.includes('is-double')) return 'turn-dart is-double';
  }
  if (d.ring === 'double') cls += ' is-double';
  else if (d.ring === 'triple') cls += ' is-triple';
  else if (d.ring === 'bull' || d.ring === 'bullseye') cls += ' is-bull';
  else if (d.ring === 'miss') cls += ' is-miss';
  return cls;
}

function buildTurnsHistoryContent(summary, selectedPlayerId, { reverse = false } = {}) {
  const players = summary.players || [];
  const multi = players.length > 1;
  const activeId = selectedPlayerId || (multi ? 'ALL' : players[0]?.id);
  const allTurns = Array.isArray(summary.turnHistory) ? summary.turnHistory : [];

  const filtered = activeId === 'ALL'
    ? allTurns
    : allTurns.filter((t) => t.playerId === activeId);

  const tabsHTML = buildPlayerFilterTabs(players, activeId, 'data-turn-player');

  if (filtered.length === 0) {
    return (
      `<div class="stack-sm">` +
        tabsHTML +
        `<div class="empty-state text-sm">Aucune volée validée pour le moment.<br/><span class="text-xs text-faint">Chaque volée apparaîtra ici dès que tu cliques sur Valider.</span></div>` +
      `</div>`
    );
  }

  const ordered = reverse ? [...filtered].reverse() : filtered;
  const hasMultipleLegs = new Set(allTurns.map((t) => `${t.set || 1}:${t.leg || 1}`)).size > 1;
  const hasMultipleSets = new Set(allTurns.map((t) => t.set || 1)).size > 1;

  let lastLegKey = null;
  const rowsHTML = ordered.map((t) => {
    let sepHTML = '';
    if (hasMultipleLegs) {
      const legKey = `${t.set || 1}:${t.leg || 1}`;
      if (legKey !== lastLegKey) {
        lastLegKey = legKey;
        const label = hasMultipleSets
          ? `Set ${t.set || 1} · Manche ${t.leg || 1}`
          : `Manche ${t.leg || 1}`;
        sepHTML = `<div class="turn-leg-sep">${label}</div>`;
      }
    }

    const darts = Array.isArray(t.darts) ? t.darts : [];
    const dartsHTML = [0, 1, 2].map((i) => {
      const d = darts[i];
      if (!d) return `<span class="turn-dart is-empty">—</span>`;
      return `<span class="${getTurnDartClass(d)} tabular">${escapeHTML(formatTurnDartLabel(d))}</span>`;
    }).join('');

    const playerHeader = multi && activeId === 'ALL'
      ? `<div class="turn-row__player">` +
          `<span class="turn-row__dot" style="background:${escapeHTML(t.playerColor || t.actorColor || 'var(--accent)')};"></span>` +
          `<span class="truncate">${escapeHTML(t.playerName || t.actorName || '')}</span>` +
        `</div>`
      : '';

    const resultParts = [t.resultLabel];
    if (t.note && t.note !== 'Bust' && !String(t.resultLabel || '').includes(t.note)) {
      resultParts.push(t.note);
    }
    const resultText = resultParts.filter(Boolean).join(' · ');

    return (
      sepHTML +
      `<div class="turn-row">` +
        `<div class="turn-row__round tabular">T${t.round || 1}</div>` +
        `<div class="turn-row__main">` +
          playerHeader +
          `<div class="turn-row__darts">${dartsHTML}</div>` +
        `</div>` +
        `<div class="turn-row__right tabular">` +
          `<div class="turn-row__total${t.bust ? ' is-bust' : ''}">${escapeHTML(t.totalLabel)}</div>` +
          (resultText ? `<div class="turn-row__result">${escapeHTML(resultText)}</div>` : '') +
        `</div>` +
      `</div>`
    );
  }).join('');

  return (
    `<div class="stack-sm">` +
      tabsHTML +
      `<div class="turns-list">${rowsHTML}</div>` +
    `</div>`
  );
}

function buildPlayerMatchStatBoxes(modeId, pl, mode) {
  const m = pl.modeStats || {};
  const boxes = [{ label: 'Fléchettes', value: String(pl.dartsThrown || 0) }];

  if (modeId === 'x01') {
    boxes.push(
      { label: 'Moy. 3 fl.', value: (Number(m.avg3) || 0).toFixed(1) },
      { label: 'Meilleure volée', value: String(m.bestTurn || 0) },
      { label: 'Plus haut out', value: m.highestCheckout > 0 ? String(m.highestCheckout) : '—' }
    );
  } else if (modeId === 'cricket') {
    boxes.push(
      { label: 'MPR', value: (Number(m.mpr) || 0).toFixed(2) },
      { label: 'Marques', value: String(m.totalMarks || 0) },
      { label: 'Meilleur tour', value: `${m.bestTurnMarks || 0} m.` }
    );
  } else if (modeId === 'countUp' || modeId === 'freePlay') {
    const pts = modeId === 'countUp' ? (m.score || 0) : (m.totalPoints || 0);
    const avg3 = pl.dartsThrown > 0 ? (pts / pl.dartsThrown) * 3 : 0;
    boxes.push(
      { label: 'Points', value: String(pts) },
      { label: 'Moy. 3 fl.', value: avg3.toFixed(1) },
      { label: 'Meilleure volée', value: String(m.bestTurn || 0) }
    );
  } else if (mode?.getPlayerStatBoxes) {
    return mode.getPlayerStatBoxes(pl);
  } else {
    boxes.push({ label: 'Score', value: String(pl.displayScore || '—') });
  }

  return boxes;
}

/* ---------- Modale Stats du match (en cours ou depuis l'historique) ---------- */
export function openMatchStatsModal({
  summary,
  mode = null,
  title = 'Statistiques du match',
  isLive = false,
  precisionEnabled = true
}) {
  if (!summary) return;
  const id = 'match-stats';
  const isSolo = (summary.players || []).length <= 1;
  const isSoloTraining = !isLive && isSolo && isTrainingMode(summary.modeId);
  const soloPlayer = isSolo ? (summary.players?.[0] || null) : null;
  const trainingGrade = isSoloTraining && soloPlayer
    ? evaluateTrainingGrade(summary.modeId, soloPlayer.modeStats, summary.options)
    : null;

  let activeTab = isLive ? 'stats' : 'ranking'; // 'ranking' | 'turns' | 'stats'
  const defaultPlayer = isSolo ? summary.players?.[0]?.id : 'ALL';
  let selectedStatPlayer = defaultPlayer;
  let selectedTurnPlayer = defaultPlayer;
  let heatmapMode = 'zones';
  let precisionFocus = 'auto';

  const backdrop = createModalBackdrop({
    title,
    large: true,
    bodyHTML: '',
    footerHTML: `<button type="button" class="btn btn--primary btn--block" data-close>Fermer</button>`,
    dismissible: true
  });

  const body = backdrop.querySelector('.modal__body');

  function render() {
    const metaParts = [summary.modeName, summary.subtitle];
    if (!isLive && summary.finishedAt) metaParts.push(formatShortDate(summary.finishedAt));
    if (!isLive && !isSoloTraining && summary.durationMs) metaParts.push(formatDuration(summary.durationMs));
    const metaLine = metaParts.filter(Boolean).join(' · ');

    const turnsCount = Array.isArray(summary.turnHistory) ? summary.turnHistory.length : 0;
    const turnsLabel = turnsCount > 0 ? `Volées (${turnsCount})` : 'Volées';
    const firstTabLabel = isSoloTraining ? 'Résumé' : isLive ? 'Classement' : 'Podium';

    let content = '';
    if (activeTab === 'ranking') {
      content = isSoloTraining && soloPlayer
        ? renderTrainingRecapHTML(summary, soloPlayer, mode, trainingGrade)
        : renderRankingsHTML(summary.rankings);
    } else if (activeTab === 'turns') {
      content = buildTurnsHistoryContent(summary, selectedTurnPlayer, { reverse: isLive });
    } else {
      content = buildMatchStatsContent(summary, mode, selectedStatPlayer, {
        heatmapMode,
        precisionFocus,
        precisionEnabled
      });
    }

    const prevTabs = body.querySelector('.tabs');
    const prevTabsKey = prevTabs?.dataset.tabsKey || null;
    const prevTabsScroll = prevTabs ? prevTabs.scrollLeft : 0;

    body.innerHTML =
      `<div class="stack-md">` +
        `<div class="text-xs text-muted">${escapeHTML(metaLine)}${summary.recordStats === false ? ' · <span class="pill">Hors-stats</span>' : ''}</div>` +
        `<div class="segmented">` +
          `<button type="button" class="segmented__btn${activeTab === 'ranking' ? ' is-active' : ''}" data-mtab="ranking">${firstTabLabel}</button>` +
          `<button type="button" class="segmented__btn${activeTab === 'turns' ? ' is-active' : ''}" data-mtab="turns">${turnsLabel}</button>` +
          `<button type="button" class="segmented__btn${activeTab === 'stats' ? ' is-active' : ''}" data-mtab="stats">Stats</button>` +
        `</div>` +
        content +
      `</div>`;

    restoreTabsScroll(body, prevTabsKey, prevTabsScroll);
  }

  body.addEventListener('click', (e) => {
    const tab = e.target.closest('[data-mtab]');
    if (tab) {
      activeTab = tab.dataset.mtab;
      render();
      return;
    }
    const pBtn = e.target.closest('[data-stat-player]');
    if (pBtn) {
      selectedStatPlayer = pBtn.dataset.statPlayer;
      precisionFocus = 'auto';
      render();
      return;
    }
    const tBtn = e.target.closest('[data-turn-player]');
    if (tBtn) {
      selectedTurnPlayer = tBtn.dataset.turnPlayer;
      render();
      return;
    }
    const hmBtn = e.target.closest('[data-hm-mode]');
    if (hmBtn) {
      const next = hmBtn.dataset.hmMode;
      heatmapMode = next === 'precision' || next === 'relative' ? next : 'zones';
      render();
      return;
    }
    const pfBtn = e.target.closest('[data-prec-focus]');
    if (pfBtn) {
      precisionFocus = pfBtn.dataset.precFocus || 'auto';
      render();
    }
  });

  backdrop.querySelectorAll('[data-close]').forEach((btn) => {
    btn.addEventListener('click', () => closeOverlay(id));
  });

  render();
  pushOverlay({ id, element: backdrop, dismissible: true });
}

/* ---------- Écran de fin de match (2 boutons : Accueil & Revanche / Refaire) ---------- */
export function openEndMatchModal({
  summary,
  mode = null,
  precisionEnabled = true,
  onHome,
  onRematch
}) {
  if (!summary) return;
  const id = 'end-match';
  let activeTab = 'ranking'; // 'ranking' | 'turns' | 'stats'
  const isSolo = (summary.players || []).length <= 1;
  const isSoloTraining = isSolo && isTrainingMode(summary.modeId);
  const soloPlayer = isSolo ? (summary.players?.[0] || null) : null;
  const trainingGrade = isSoloTraining && soloPlayer
    ? evaluateTrainingGrade(summary.modeId, soloPlayer.modeStats, summary.options)
    : null;

  const defaultPlayer = isSolo ? summary.players?.[0]?.id : 'ALL';
  let selectedStatPlayer = defaultPlayer;
  let selectedTurnPlayer = defaultPlayer;
  let heatmapMode = 'zones';
  let precisionFocus = 'auto';

  const winners = (summary.rankings || []).filter((r) => r.isWinner);
  let headline = 'Partie terminée';
  if (isSoloTraining) {
    headline = 'Entraînement terminé';
  } else if (!isSolo && winners.length === 1) {
    headline = `Victoire de ${winners[0].name} !`;
  } else if (!isSolo && winners.length > 1) {
    headline = `Égalité ! (${winners.map((w) => w.name).join(' & ')})`;
  } else if (summary.modeId === 'freePlay') {
    headline = 'Session terminée';
  }

  const heroVisualHTML = isSoloTraining && trainingGrade
    ? `<div class="end-award-icon" style="--grade-color:${escapeHTML(trainingGrade.color)};--grade-bg:${escapeHTML(trainingGrade.bg)};">${icon('award', 28)}</div>`
    : `<div style="font-size:2rem;line-height:1;">${winners.length && !isSolo ? '🏆' : '🎯'}</div>`;

  const replayLabel = isSoloTraining ? 'Refaire' : 'Revanche';

  const backdrop = createModalBackdrop({
    title: summary.modeName || 'Fin de partie',
    large: true,
    bodyHTML: '',
    footerHTML:
      `<button type="button" class="btn btn--secondary" style="flex:1;" data-home>${icon('home')} Accueil</button>` +
      `<button type="button" class="btn btn--primary" style="flex:1;" data-rematch>${icon('replay')} ${replayLabel}</button>`,
    dismissible: false
  });

  const body = backdrop.querySelector('.modal__body');

  function render() {
    const subParts = isSoloTraining
      ? [summary.subtitle, soloPlayer?.dartsThrown ? `${soloPlayer.dartsThrown} fl.` : ''].filter(Boolean).join(' · ')
      : [summary.subtitle, formatDuration(summary.durationMs)].filter(Boolean).join(' · ');

    const turnsCount = Array.isArray(summary.turnHistory) ? summary.turnHistory.length : 0;
    const turnsLabel = turnsCount > 0 ? `Volées (${turnsCount})` : 'Volées';
    const firstTabLabel = isSoloTraining ? 'Résumé' : 'Classement';

    let content = '';
    if (activeTab === 'ranking') {
      if (isSoloTraining && soloPlayer) {
        content = renderTrainingRecapHTML(summary, soloPlayer, mode, trainingGrade);
      } else {
        const playerLines = (summary.players || []).map((p) => {
          const boxes = buildPlayerMatchStatBoxes(summary.modeId, p, mode);
          const compact = boxes.map((b) => `${b.label} : <strong>${escapeHTML(b.value)}</strong>`).join(' · ');
          return (
            `<div class="row" style="padding:8px 10px;border-radius:var(--radius-sm);background:var(--bg-surface);border:1px solid var(--border);">` +
              `<span class="avatar avatar--sm" style="--player-color:${escapeHTML(p.color)}">${escapeHTML(p.emoji)}</span>` +
              `<div class="roster-item__info">` +
                `<div class="text-sm fw-bold truncate">${escapeHTML(p.name)}</div>` +
                `<div class="text-xs text-muted tabular">${compact}</div>` +
              `</div>` +
            `</div>`
          );
        }).join('');
        content = `<div class="stack-sm">${renderRankingsHTML(summary.rankings)}<div class="stack-xs" style="margin-top:4px;">${playerLines}</div></div>`;
      }
    } else if (activeTab === 'turns') {
      content = buildTurnsHistoryContent(summary, selectedTurnPlayer, { reverse: false });
    } else {
      content = buildMatchStatsContent(summary, mode, selectedStatPlayer, {
        heatmapMode,
        precisionFocus,
        precisionEnabled
      });
    }

    const prevTabs = body.querySelector('.tabs');
    const prevTabsKey = prevTabs?.dataset.tabsKey || null;
    const prevTabsScroll = prevTabs ? prevTabs.scrollLeft : 0;

    body.innerHTML =
      `<div class="stack-md">` +
        `<div class="text-center stack-xs" style="padding:4px 0 2px;">` +
          heroVisualHTML +
          `<h2 style="font-size:1.3rem;font-weight:900;letter-spacing:-0.02em;">${escapeHTML(headline)}</h2>` +
          `<div class="text-xs text-muted">${escapeHTML(subParts)}${summary.recordStats === false ? ' · Hors-stats' : ''}</div>` +
        `</div>` +
        `<div class="segmented">` +
          `<button type="button" class="segmented__btn${activeTab === 'ranking' ? ' is-active' : ''}" data-etab="ranking">${firstTabLabel}</button>` +
          `<button type="button" class="segmented__btn${activeTab === 'turns' ? ' is-active' : ''}" data-etab="turns">${turnsLabel}</button>` +
          `<button type="button" class="segmented__btn${activeTab === 'stats' ? ' is-active' : ''}" data-etab="stats">Stats</button>` +
        `</div>` +
        content +
      `</div>`;

    restoreTabsScroll(body, prevTabsKey, prevTabsScroll);
  }

  body.addEventListener('click', (e) => {
    const tab = e.target.closest('[data-etab]');
    if (tab) {
      activeTab = tab.dataset.etab;
      render();
      return;
    }
    const pBtn = e.target.closest('[data-stat-player]');
    if (pBtn) {
      selectedStatPlayer = pBtn.dataset.statPlayer;
      precisionFocus = 'auto';
      render();
      return;
    }
    const tBtn = e.target.closest('[data-turn-player]');
    if (tBtn) {
      selectedTurnPlayer = tBtn.dataset.turnPlayer;
      render();
      return;
    }
    const hmBtn = e.target.closest('[data-hm-mode]');
    if (hmBtn) {
      const next = hmBtn.dataset.hmMode;
      heatmapMode = next === 'precision' || next === 'relative' ? next : 'zones';
      render();
      return;
    }
    const pfBtn = e.target.closest('[data-prec-focus]');
    if (pfBtn) {
      precisionFocus = pfBtn.dataset.precFocus || 'auto';
      render();
    }
  });

  backdrop.querySelector('[data-home]')?.addEventListener('click', () => {
    closeOverlay(id);
    onHome?.();
  });

  backdrop.querySelector('[data-rematch]')?.addEventListener('click', () => {
    onRematch?.();
  });

  render();
  pushOverlay({ id, element: backdrop, dismissible: false });
}

/* ---------- Choix de l'ordre pour la revanche ---------- */
export function openRematchModal({ players = [], onConfirmOrder }) {
  const id = 'rematch';
  let step = 'choose'; // 'choose' | 'manual'
  let ordered = players.map((p) => ({ ...p }));

  const backdrop = createModalBackdrop({
    title: 'Revanche — Ordre de passage',
    bodyHTML: '',
    footerHTML: `<button type="button" class="btn btn--secondary btn--block" data-close>Retour</button>`,
    dismissible: true
  });

  const body = backdrop.querySelector('.modal__body');
  const footer = backdrop.querySelector('.modal__footer');

  function render() {
    if (step === 'choose') {
      body.innerHTML =
        `<div class="stack-sm">` +
          `<p class="text-sm text-muted">Comment veux-tu décider qui commence cette revanche ?</p>` +
          `<button type="button" class="home-card" data-choice="bulloff">` +
            `<span class="home-card__icon">${icon('target', 22)}</span>` +
            `<div><div class="home-card__title">Tir au centre</div><div class="home-card__sub">1 flèche chacun, le plus proche commence</div></div>` +
          `</button>` +
          `<button type="button" class="home-card" data-choice="manual">` +
            `<span class="home-card__icon">${icon('users', 22)}</span>` +
            `<div><div class="home-card__title">Ordre manuel</div><div class="home-card__sub">Garder, tourner, mélanger ou réorganiser</div></div>` +
          `</button>` +
        `</div>`;
      footer.innerHTML = `<button type="button" class="btn btn--secondary btn--block" data-close>Retour</button>`;
    } else {
      body.innerHTML =
        `<div class="stack-sm">` +
          `<div class="row">` +
            `<button type="button" class="btn btn--secondary btn--sm" style="flex:1;" data-act="rotate">${icon('replay', 15)} Tourner le 1er</button>` +
            `<button type="button" class="btn btn--secondary btn--sm" style="flex:1;" data-act="shuffle">${icon('shuffle', 15)} Mélanger</button>` +
          `</div>` +
          `<div class="roster-list">` +
            ordered.map((p, idx) =>
              `<div class="roster-item">` +
                `<span class="roster-item__order tabular">${idx + 1}</span>` +
                `<span class="avatar avatar--sm" style="--player-color:${escapeHTML(p.color)}">${escapeHTML(p.emoji)}</span>` +
                `<div class="roster-item__info"><div class="roster-item__name truncate">${escapeHTML(p.name)}</div></div>` +
                `<button type="button" class="icon-btn icon-btn--ghost icon-btn--sm" data-move="${idx}:-1" ${idx === 0 ? 'disabled' : ''} aria-label="Monter">${icon('chevronUp', 16)}</button>` +
                `<button type="button" class="icon-btn icon-btn--ghost icon-btn--sm" data-move="${idx}:1" ${idx === ordered.length - 1 ? 'disabled' : ''} aria-label="Descendre">${icon('chevronDown', 16)}</button>` +
              `</div>`
            ).join('') +
          `</div>` +
        `</div>`;
      footer.innerHTML =
        `<button type="button" class="btn btn--secondary" data-back-step>Retour</button>` +
        `<button type="button" class="btn btn--primary" style="flex:1;" data-launch>${icon('play')} Lancer</button>`;
    }
  }

  backdrop.addEventListener('click', (e) => {
    if (e.target.closest('[data-close]')) {
      closeOverlay(id);
      return;
    }
    const choice = e.target.closest('[data-choice]');
    if (choice) {
      if (choice.dataset.choice === 'bulloff') {
        closeOverlay(id);
        openBullOffModal({
          entries: ordered.map((p) => ({ id: p.id, name: p.name, emoji: p.emoji, color: p.color })),
          onConfirm: (ids) => {
            const byId = new Map(ordered.map((p) => [p.id, p]));
            const next = ids.map((pid) => byId.get(pid)).filter(Boolean);
            closeAllOverlays();
            onConfirmOrder?.(next);
          }
        });
      } else {
        step = 'manual';
        render();
      }
      return;
    }
    const act = e.target.closest('[data-act]');
    if (act) {
      if (act.dataset.act === 'rotate' && ordered.length > 1) {
        ordered.push(ordered.shift());
      } else if (act.dataset.act === 'shuffle') {
        for (let i = ordered.length - 1; i > 0; i--) {
          const j = Math.floor(Math.random() * (i + 1));
          [ordered[i], ordered[j]] = [ordered[j], ordered[i]];
        }
      }
      render();
      return;
    }
    const mv = e.target.closest('[data-move]');
    if (mv) {
      const [idxStr, dirStr] = mv.dataset.move.split(':');
      const idx = Number(idxStr);
      const target = idx + Number(dirStr);
      if (target >= 0 && target < ordered.length) {
        [ordered[idx], ordered[target]] = [ordered[target], ordered[idx]];
        render();
      }
      return;
    }
    if (e.target.closest('[data-back-step]')) {
      step = 'choose';
      render();
      return;
    }
    if (e.target.closest('[data-launch]')) {
      const next = [...ordered];
      closeAllOverlays();
      onConfirmOrder?.(next);
    }
  });

  render();
  pushOverlay({ id, element: backdrop, dismissible: true });
}

/* ---------- Création / Édition de profil ---------- */
export function openProfileModal({ profile = null, defaultColor = PLAYER_COLORS[0], onSave }) {
  const id = 'profile-edit';
  const isEdit = Boolean(profile);
  const draft = {
    name: profile?.name || '',
    emoji: profile?.emoji || '🎯',
    color: profile?.color || defaultColor || PLAYER_COLORS[0],
    inputMode: profile?.inputMode === 'keypad' ? 'keypad' : 'board',
    checkoutAssist: profile ? profile.checkoutAssist !== false : true
  };

  const backdrop = createModalBackdrop({
    title: isEdit ? 'Modifier le profil' : 'Nouveau profil',
    bodyHTML: '',
    footerHTML:
      `<button type="button" class="btn btn--secondary" data-close>Annuler</button>` +
      `<button type="button" class="btn btn--primary" style="flex:1;" data-save>${isEdit ? 'Enregistrer' : 'Créer le profil'}</button>`,
    dismissible: true
  });

  const body = backdrop.querySelector('.modal__body');

  function render() {
    body.innerHTML =
      `<div class="stack-md">` +
        `<div class="row" style="gap:12px;">` +
          `<span class="avatar avatar--lg" id="pm-preview" style="--player-color:${escapeHTML(draft.color)}">${escapeHTML(draft.emoji)}</span>` +
          `<div class="stack-xs" style="flex:1;min-width:0;">` +
            `<label class="text-xs fw-bold text-muted" for="pm-name">Prénom ou pseudo</label>` +
            `<input type="text" id="pm-name" class="input" maxlength="20" placeholder="Ex. Alex" value="${escapeHTML(draft.name)}" autocomplete="off"/>` +
          `</div>` +
        `</div>` +
        `<div class="stack-xs">` +
          `<div class="row-between">` +
            `<span class="text-xs fw-bold text-muted">Avatar emoji</span>` +
            `<input type="text" id="pm-emoji-custom" class="input input--sm text-center" style="width:68px;" maxlength="4" value="${escapeHTML(draft.emoji)}" aria-label="Emoji personnalisé"/>` +
          `</div>` +
          `<div class="emoji-grid">` +
            PLAYER_EMOJIS.map((em) =>
              `<button type="button" class="emoji-btn${draft.emoji === em ? ' is-active' : ''}" data-emoji="${escapeHTML(em)}">${em}</button>`
            ).join('') +
          `</div>` +
        `</div>` +
        `<div class="stack-xs">` +
          `<span class="text-xs fw-bold text-muted">Couleur</span>` +
          `<div class="color-swatches">` +
            PLAYER_COLORS.map((col) =>
              `<button type="button" class="swatch${draft.color === col ? ' is-active' : ''}" style="background:${col};" data-color="${col}" aria-label="Couleur ${col}"></button>`
            ).join('') +
          `</div>` +
        `</div>` +
        `<div class="stack-xs">` +
          `<span class="text-xs fw-bold text-muted">Saisie préférée</span>` +
          `<div class="segmented">` +
            `<button type="button" class="segmented__btn${draft.inputMode === 'board' ? ' is-active' : ''}" data-im="board">Cible interactive</button>` +
            `<button type="button" class="segmented__btn${draft.inputMode === 'keypad' ? ' is-active' : ''}" data-im="keypad">Pavé rapide</button>` +
          `</div>` +
        `</div>` +
        `<div class="option-head">` +
          `<span class="option-label">Aide au checkout (X01)</span>` +
          `<label class="switch"><input type="checkbox" id="pm-checkout" ${draft.checkoutAssist ? 'checked' : ''}/><span class="switch__track"></span></label>` +
        `</div>` +
      `</div>`;
  }

  function syncPreview() {
    const prev = body.querySelector('#pm-preview');
    if (prev) {
      prev.textContent = draft.emoji || '🎯';
      prev.style.setProperty('--player-color', draft.color);
    }
    const custom = body.querySelector('#pm-emoji-custom');
    if (custom && document.activeElement !== custom) {
      custom.value = draft.emoji;
    }
  }

  body.addEventListener('input', (e) => {
    if (e.target.id === 'pm-name') {
      draft.name = e.target.value;
    } else if (e.target.id === 'pm-emoji-custom') {
      const val = e.target.value.trim();
      if (val) {
        draft.emoji = val;
        syncPreview();
      }
    }
  });

  body.addEventListener('change', (e) => {
    if (e.target.id === 'pm-checkout') {
      draft.checkoutAssist = e.target.checked;
    }
  });

  body.addEventListener('click', (e) => {
    const emBtn = e.target.closest('[data-emoji]');
    if (emBtn) {
      draft.emoji = emBtn.dataset.emoji;
      body.querySelectorAll('.emoji-btn').forEach((b) => b.classList.toggle('is-active', b === emBtn));
      syncPreview();
      return;
    }
    const colBtn = e.target.closest('[data-color]');
    if (colBtn) {
      draft.color = colBtn.dataset.color;
      body.querySelectorAll('.swatch').forEach((b) => b.classList.toggle('is-active', b === colBtn));
      syncPreview();
      return;
    }
    const imBtn = e.target.closest('[data-im]');
    if (imBtn) {
      draft.inputMode = imBtn.dataset.im;
      body.querySelectorAll('[data-im]').forEach((b) => b.classList.toggle('is-active', b === imBtn));
    }
  });

  backdrop.querySelectorAll('[data-close]').forEach((btn) => {
    btn.addEventListener('click', () => closeOverlay(id));
  });

  backdrop.querySelector('[data-save]')?.addEventListener('click', () => {
    const cleanName = draft.name.trim();
    if (!cleanName) {
      showToast('Choisis un prénom ou un pseudo.', 'error');
      body.querySelector('#pm-name')?.focus();
      return;
    }
    closeOverlay(id);
    onSave?.({
      name: cleanName,
      emoji: draft.emoji.trim() || '🎯',
      color: draft.color,
      inputMode: draft.inputMode,
      checkoutAssist: draft.checkoutAssist
    });
  });

  render();
  pushOverlay({ id, element: backdrop, dismissible: true });
  window.setTimeout(() => body.querySelector('#pm-name')?.focus(), 40);
}
