/* ==========================================================================
   TRIPLE 20 — Écrans hors-jeu (Accueil, Modes, Entraînement, Setup, Profils)
   ========================================================================== */

import {
  UI_THEMES,
  BOARD_THEMES,
  PLAYER_COLORS,
  generateId
} from '../core/storage.js';
import {
  supportsHaptics,
  supportsSpeech,
  getAvailableVoices
} from '../core/audio.js';
import {
  getProfileSummary,
  computeProfileModeStats,
  formatShortDate,
  formatDuration
} from '../core/stats.js';
import {
  isTrainingMode,
  evaluateTrainingGrade,
  getBestTrainingGrade
} from '../core/training.js';
import {
  escapeHTML,
  icon,
  getHeroLogoSVG,
  getModeVisualSVG,
  getSchemaSVG,
  createTrendChartSVG
} from './visuals.js';
import {
  renderDistributionHTML,
  renderHeatmapModeToggleHTML,
  renderHeatmapBlockHTML,
  renderPrecisionHeatmapBlockHTML,
  renderRelativeReticleBlockHTML,
  renderGradeBadgeHTML,
  renderGradeCardHTML,
  showToast
} from './overlays.js';

// États visuels éphémères
let upcomingModesOpen = false;
let lastModesCategory = 'all';

const openHelpKeys = new Set();
const setupAnsweredKeys = new Set();
let setupEditingKey = null;
let pendingNumberFocusKey = null;
let lastSetupModeId = null;
let lastSetupToken = null;

let localSettingsSection = null;

function detectStandalone() {
  return Boolean(
    window.matchMedia?.('(display-mode: standalone)').matches ||
    window.navigator.standalone === true
  );
}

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

function pageHeaderHTML({ title, backAction = 'back', rightHTML = '' }) {
  return (
    `<header class="page-header">` +
      `<div class="container page-header__inner">` +
        `<div class="page-header__left">` +
          `<button type="button" class="icon-btn icon-btn--ghost" data-nav="${backAction}" aria-label="Retour">${icon('back', 22)}</button>` +
          `<h1 class="page-title">${escapeHTML(title)}</h1>` +
        `</div>` +
        `<div class="row">${rightHTML}</div>` +
      `</div>` +
    `</header>`
  );
}

/* ==========================================================================
   1. ÉCRAN D'ACCUEIL (épuré + animation fléchette + version discrète)
   ========================================================================== */
export function renderHomeScreen(container, {
  activeMatch = null,
  lastConfig = null,
  modes = [],
  animateHero = true,
  appVersion = '',
  updateAvailable = false,
  onVersionClick,
  onResume,
  onNewGame,
  onTraining,
  onReplayLast,
  onProfiles,
  onSettings
}) {
  const activeMode = activeMatch ? modes.find((m) => m.id === activeMatch.match?.modeId) : null;
  const canResume = Boolean(activeMatch?.match && activeMode?.available);

  const lastMode = lastConfig ? modes.find((m) => m.id === lastConfig.modeId && m.available) : null;
  const canReplay = Boolean(!canResume && lastMode && (lastConfig.players || []).length > 0);

  let contextBtnHTML = '';
  if (canResume) {
    contextBtnHTML =
      `<button type="button" class="home-context-btn home-context-btn--resume" data-home-act="resume">` +
        `<span class="home-context-dot" aria-hidden="true"></span>` +
        `<span class="truncate">Reprendre · ${escapeHTML(activeMode.name)}</span>` +
      `</button>`;
  } else if (canReplay) {
    contextBtnHTML =
      `<button type="button" class="home-context-btn" data-home-act="replay">` +
        `${icon('replay', 14)}` +
        `<span class="truncate">Rejouer · ${escapeHTML(lastMode.name)}</span>` +
      `</button>`;
  }

  const versionBtnHTML = appVersion
    ? `<button type="button" class="home-version${updateAvailable ? ' is-update' : ''}" data-home-act="version" aria-label="${updateAvailable ? `Mise à jour disponible, version actuelle ${escapeHTML(appVersion)}` : `Version ${escapeHTML(appVersion)}, toucher pour vérifier et recharger`}">` +
        (updateAvailable
          ? `<span class="home-version__dot" aria-hidden="true"></span><span>Mise à jour dispo · Recharger</span>`
          : `<span>v${escapeHTML(appVersion)}</span>`) +
      `</button>`
    : '';

  container.innerHTML =
    `<div class="container container--narrow home-shell">` +
      `<div class="home-center">` +
        `<div class="home-hero">` +
          `<div class="home-hero__logo${animateHero ? ' is-animated' : ''}">${getHeroLogoSVG()}</div>` +
          `<h1 class="home-hero__title">Triple 20</h1>` +
        `</div>` +
        `<div class="home-cta-group">` +
          `<button type="button" class="btn btn--primary home-play-btn" data-home-act="new">${icon('play', 20)} Jouer</button>` +
          `<button type="button" class="btn btn--secondary home-train-btn" data-home-act="training">${icon('dumbbell', 18)} Entraînement</button>` +
          contextBtnHTML +
        `</div>` +
      `</div>` +
      `<div class="home-footer">` +
        `<nav class="home-nav" aria-label="Navigation secondaire">` +
          `<button type="button" class="home-nav__btn" data-home-act="profiles">${icon('stats', 17)} Profils & Stats</button>` +
          `<button type="button" class="home-nav__btn" data-home-act="settings">${icon('settings', 17)} Paramètres</button>` +
        `</nav>` +
        versionBtnHTML +
      `</div>` +
    `</div>`;

  container.onclick = (e) => {
    const btn = e.target.closest('[data-home-act]');
    if (!btn) return;
    const act = btn.dataset.homeAct;
    if (act === 'resume') onResume?.();
    else if (act === 'new') onNewGame?.();
    else if (act === 'training') onTraining?.();
    else if (act === 'replay') onReplayLast?.();
    else if (act === 'profiles') onProfiles?.();
    else if (act === 'settings') onSettings?.();
    else if (act === 'version') onVersionClick?.();
  };
}

/* ==========================================================================
   2. CHOIX DU MODE DE JEU (1 colonne aérée)
   ========================================================================== */
function renderModeRowHTML(m, isFav) {
  const soon = !m.available;
  const metaParts = [];
  if (soon) {
    metaParts.push('Bientôt');
  } else {
    metaParts.push(m.minPlayers === m.maxPlayers ? `${m.minPlayers} j.` : `${m.minPlayers}–${m.maxPlayers} j.`);
    if (m.supportsTeams) metaParts.push('Équipes');
    if (m.duration) metaParts.push(m.duration);
  }

  return (
    `<article class="mode-row${soon ? ' is-soon' : ''}" data-mode-id="${escapeHTML(m.id)}" ${soon ? 'aria-disabled="true"' : 'tabindex="0"'}>` +
      `<div class="mode-row__visual">${getModeVisualSVG(m.id)}</div>` +
      `<div class="mode-row__body">` +
        `<div class="mode-row__title truncate">${escapeHTML(m.name)}</div>` +
        `<div class="mode-row__desc">${escapeHTML(m.shortDesc)}</div>` +
        `<div class="mode-row__meta">${escapeHTML(metaParts.join(' · '))}</div>` +
      `</div>` +
      `<div class="mode-row__actions">` +
        (!soon
          ? `<button type="button" class="mode-row__btn${isFav ? ' is-fav' : ''}" data-fav="${escapeHTML(m.id)}" aria-label="${isFav ? 'Retirer des favoris' : 'Ajouter aux favoris'}">${icon(isFav ? 'starFilled' : 'star', 16)}</button>`
          : '') +
        `<button type="button" class="mode-row__btn" data-rules="${escapeHTML(m.id)}" aria-label="Règles de ${escapeHTML(m.name)}">?</button>` +
      `</div>` +
    `</article>`
  );
}

export function renderModesScreen(container, props) {
  const {
    modes = [],
    categories = [],
    favorites = [],
    activeCategory = 'all',
    onSelectCategory,
    onToggleFavorite,
    onOpenRules,
    onSelectMode,
    onBack
  } = props;

  if (lastModesCategory !== activeCategory) {
    upcomingModesOpen = false;
    lastModesCategory = activeCategory;
  }

  const favSet = new Set(favorites);
  const inCategory = modes.filter((m) => activeCategory === 'all' || m.category === activeCategory);
  const playable = inCategory.filter((m) => m.available);
  const upcoming = inCategory.filter((m) => !m.available);

  const favModes = playable.filter((m) => favSet.has(m.id));
  const otherModes = playable.filter((m) => !favSet.has(m.id));

  let contentHTML = '';

  if (favModes.length > 0) {
    contentHTML +=
      `<section class="modes-section">` +
        `<div class="section-title">Favoris</div>` +
        `<div class="modes-list">${favModes.map((m) => renderModeRowHTML(m, true)).join('')}</div>` +
      `</section>`;
  }

  if (otherModes.length > 0) {
    contentHTML +=
      `<section class="modes-section">` +
        (favModes.length > 0 ? `<div class="section-title">Autres modes</div>` : '') +
        `<div class="modes-list">${otherModes.map((m) => renderModeRowHTML(m, false)).join('')}</div>` +
      `</section>`;
  }

  if (playable.length === 0) {
    contentHTML += `<div class="empty-state text-sm" style="padding:18px 8px 10px;">Aucun mode jouable dans cette catégorie pour le moment.</div>`;
    if (upcoming.length > 0) {
      contentHTML +=
        `<div class="upcoming-wrap">` +
          `<div class="modes-list">${upcoming.map((m) => renderModeRowHTML(m, false)).join('')}</div>` +
        `</div>`;
    }
  } else if (upcoming.length > 0) {
    const label = `${upcoming.length} autre${upcoming.length > 1 ? 's' : ''} mode${upcoming.length > 1 ? 's' : ''} à venir`;
    contentHTML +=
      `<button type="button" class="upcoming-toggle" data-toggle-upcoming aria-expanded="${upcomingModesOpen}">` +
        `${escapeHTML(label)} ${icon(upcomingModesOpen ? 'chevronUp' : 'chevronDown', 15)}` +
      `</button>` +
      (upcomingModesOpen
        ? `<div class="upcoming-wrap"><div class="modes-list">${upcoming.map((m) => renderModeRowHTML(m, false)).join('')}</div></div>`
        : `<div style="height:12px;"></div>`);
  }

  const prevTabs = container.querySelector('.tabs');
  const prevTabsKey = prevTabs?.dataset.tabsKey || null;
  const prevTabsScroll = prevTabs ? prevTabs.scrollLeft : 0;

  container.innerHTML =
    pageHeaderHTML({ title: 'Nouvelle partie' }) +
    `<div class="container">` +
      `<div class="tabs" role="tablist" data-tabs-key="modes-cat">` +
        categories.map((cat) =>
          `<button type="button" role="tab" class="tab${activeCategory === cat.id ? ' is-active' : ''}" data-cat="${cat.id}" aria-selected="${activeCategory === cat.id}">${escapeHTML(cat.label)}</button>`
        ).join('') +
      `</div>` +
      contentHTML +
    `</div>`;

  restoreTabsScroll(container, prevTabsKey, prevTabsScroll);

  container.onclick = (e) => {
    if (e.target.closest('[data-nav="back"]')) {
      onBack?.();
      return;
    }
    const catBtn = e.target.closest('[data-cat]');
    if (catBtn) {
      onSelectCategory?.(catBtn.dataset.cat);
      return;
    }
    if (e.target.closest('[data-toggle-upcoming]')) {
      upcomingModesOpen = !upcomingModesOpen;
      renderModesScreen(container, props);
      return;
    }
    const favBtn = e.target.closest('[data-fav]');
    if (favBtn) {
      e.stopPropagation();
      onToggleFavorite?.(favBtn.dataset.fav);
      return;
    }
    const rulesBtn = e.target.closest('[data-rules]');
    if (rulesBtn) {
      e.stopPropagation();
      onOpenRules?.(rulesBtn.dataset.rules);
      return;
    }
    const row = e.target.closest('[data-mode-id]');
    if (row) {
      const m = modes.find((x) => x.id === row.dataset.modeId);
      if (!m) return;
      if (!m.available) {
        showToast(`${m.name} arrive dans la prochaine vague !`, 'info');
        return;
      }
      onSelectMode?.(m.id);
    }
  };
}

/* ==========================================================================
   2B. ESPACE ENTRAÎNEMENT SOLO (grades & routine guidée)
   ========================================================================== */
function renderTrainingRowHTML(m, bestGrade, { featured = false } = {}) {
  const metaParts = ['Solo'];
  if (m.duration) metaParts.push(m.duration);
  if (m.id === 'jdc') metaParts.push('19 volées');

  const badgeHTML = bestGrade
    ? renderGradeBadgeHTML(bestGrade, { showIcon: true })
    : (featured ? `<span class="pill pill--accent">Recommandé</span>` : '');

  return (
    `<article class="mode-row${featured ? ' mode-row--featured' : ''}" data-mode-id="${escapeHTML(m.id)}" tabindex="0">` +
      `<div class="mode-row__visual">${getModeVisualSVG(m.id)}</div>` +
      `<div class="mode-row__body">` +
        `<div class="mode-row__head">` +
          `<span class="mode-row__title truncate">${escapeHTML(m.name)}</span>` +
          badgeHTML +
        `</div>` +
        `<div class="mode-row__desc">${escapeHTML(m.shortDesc)}</div>` +
        `<div class="mode-row__meta">${escapeHTML(metaParts.join(' · '))}</div>` +
      `</div>` +
      `<div class="mode-row__actions">` +
        `<button type="button" class="mode-row__btn" data-rules="${escapeHTML(m.id)}" aria-label="Règles de ${escapeHTML(m.name)}">?</button>` +
      `</div>` +
    `</article>`
  );
}

export function renderTrainingScreen(container, {
  modes = [],
  profiles = [],
  history = [],
  selectedProfileId = null,
  onSelectProfile,
  onAddProfile,
  onOpenRules,
  onSelectMode,
  onBack
}) {
  const activeProfile = profiles.find((p) => p.id === selectedProfileId) || profiles[0] || null;
  const gradeByMode = new Map();
  let gradedCount = 0;

  if (activeProfile) {
    for (const m of modes) {
      const g = getBestTrainingGrade(history, activeProfile.id, m.id);
      if (g) {
        gradeByMode.set(m.id, g);
        gradedCount++;
      }
    }
  }

  let profileBlockHTML = '';
  if (profiles.length === 0) {
    profileBlockHTML =
      `<div class="card training-profile-note" style="padding:12px 14px;">` +
        `<span class="text-xs text-muted" style="flex:1;min-width:160px;">Crée un profil pour enregistrer tes grades et suivre ta progression.</span>` +
        `<button type="button" class="btn btn--secondary btn--sm" data-add-prof>${icon('plus', 14)} Créer un profil</button>` +
      `</div>`;
  } else {
    profileBlockHTML =
      `<div class="stack-xs">` +
        `<div class="row-between">` +
          `<span class="text-xs fw-bold text-muted">Profil suivi</span>` +
          `<span class="text-xs text-faint tabular">${gradedCount}/${modes.length} gradé${gradedCount > 1 ? 's' : ''}</span>` +
        `</div>` +
        `<div class="row-wrap">` +
          profiles.map((p) => {
            const isSel = activeProfile && p.id === activeProfile.id;
            return (
              `<button type="button" class="player-chip${isSel ? ' is-active-solo' : ''}" style="${isSel ? `border-color:${escapeHTML(p.color)};` : ''}" data-train-prof="${escapeHTML(p.id)}">` +
                `<span class="avatar avatar--sm" style="--player-color:${escapeHTML(p.color)}">${escapeHTML(p.emoji)}</span>` +
                `<span>${escapeHTML(p.name)}</span>` +
              `</button>`
            );
          }).join('') +
          `<button type="button" class="player-chip" data-add-prof style="border-style:dashed;color:var(--accent);">${icon('plus', 14)} Nouveau</button>` +
        `</div>` +
      `</div>`;
  }

  const byId = new Map(modes.map((m) => [m.id, m]));
  const routine = byId.get('routine');
  const checkoutModes = ['game121', 'catch40'].map((id) => byId.get(id)).filter(Boolean);
  const precisionModes = ['jdc', 'bobs27', 'hundredDarts'].map((id) => byId.get(id)).filter(Boolean);
  const knownIds = new Set(['routine', 'game121', 'catch40', 'jdc', 'bobs27', 'hundredDarts']);
  const extraModes = modes.filter((m) => !knownIds.has(m.id));

  let sectionsHTML = '';
  if (routine) {
    sectionsHTML +=
      `<section class="modes-section">` +
        `<div class="section-title">Séance guidée</div>` +
        `<div class="modes-list">${renderTrainingRowHTML(routine, gradeByMode.get(routine.id), { featured: true })}</div>` +
      `</section>`;
  }

  if (checkoutModes.length > 0) {
    sectionsHTML +=
      `<section class="modes-section">` +
        `<div class="section-title">Checkouts & finitions</div>` +
        `<div class="modes-list">${checkoutModes.map((m) => renderTrainingRowHTML(m, gradeByMode.get(m.id))).join('')}</div>` +
      `</section>`;
  }

  const others = [...precisionModes, ...extraModes];
  if (others.length > 0) {
    sectionsHTML +=
      `<section class="modes-section">` +
        `<div class="section-title">Circuit, doubles & précision</div>` +
        `<div class="modes-list">${others.map((m) => renderTrainingRowHTML(m, gradeByMode.get(m.id))).join('')}</div>` +
      `</section>`;
  }

  container.innerHTML =
    pageHeaderHTML({
      title: 'Entraînement',
      rightHTML: `<span class="pill">Solo</span>`
    }) +
    `<div class="container stack-md" style="padding-bottom:24px;">` +
      profileBlockHTML +
      sectionsHTML +
    `</div>`;

  container.onclick = (e) => {
    if (e.target.closest('[data-nav="back"]')) { onBack?.(); return; }
    if (e.target.closest('[data-add-prof]')) { onAddProfile?.(); return; }

    const profBtn = e.target.closest('[data-train-prof]');
    if (profBtn) { onSelectProfile?.(profBtn.dataset.trainProf); return; }

    const rulesBtn = e.target.closest('[data-rules]');
    if (rulesBtn) {
      e.stopPropagation();
      onOpenRules?.(rulesBtn.dataset.rules);
      return;
    }

    const row = e.target.closest('[data-mode-id]');
    if (row) {
      onSelectMode?.(row.dataset.modeId);
    }
  };
}

/* ==========================================================================
   3. PARAMÉTRAGE PROGRESSIF D'UNE PARTIE (SETUP)
   ========================================================================== */
function formatOptionValue(opt, value) {
  if (opt.type === 'switch') return value ? 'Oui' : 'Non';
  if (opt.type === 'number') return String(value ?? '');
  const choice = (opt.choices || []).find((c) => String(c.value) === String(value));
  return choice ? choice.label : String(value ?? '');
}

function pruneHiddenAnswers(schema, opts) {
  const visibleKeys = new Set(
    (schema || []).filter((o) => !o.showIf || o.showIf(opts)).map((o) => o.key)
  );
  for (const k of Array.from(setupAnsweredKeys)) {
    if (!visibleKeys.has(k)) {
      setupAnsweredKeys.delete(k);
    }
  }
}

function renderOptionHelpHTML(opt, value, highlightCurrent) {
  if (!opt.help) return '';
  const schemaId = typeof opt.helpSchema === 'function' ? opt.helpSchema(value) : opt.helpSchema;
  const schemaSVG = schemaId ? getSchemaSVG(schemaId) : '';

  if (Array.isArray(opt.help)) {
    const items = opt.help.map((item) => {
      const isCurrent = highlightCurrent && item.value !== undefined && String(item.value) === String(value);
      return (
        `<div class="option-help-item${isCurrent ? ' is-current' : ''}">` +
          (item.title ? `<strong>${escapeHTML(item.title)} :</strong> ` : '') +
          `${escapeHTML(item.text || '')}` +
        `</div>`
      );
    }).join('');
    return `<div class="option-help-box">${schemaSVG}<div class="option-help-list">${items}</div></div>`;
  }

  return `<div class="option-help-box">${schemaSVG}<div>${escapeHTML(opt.help)}</div></div>`;
}

function renderStepCardHTML(opt, value, { isEditing }) {
  const isHelpOpen = openHelpKeys.has(opt.key);
  let controlHTML = '';

  if (opt.type === 'segmented') {
    const choices = opt.choices || [];
    const colCls =
      choices.length >= 5 ? ' step-choices--c5'
      : choices.length === 4 ? ' step-choices--c4'
      : choices.length === 3 ? ' step-choices--c3'
      : '';
    controlHTML =
      `<div class="step-choices${colCls}">` +
        choices.map((ch) => {
          const active = isEditing && String(value) === String(ch.value);
          return (
            `<button type="button" class="step-choice${active ? ' is-active' : ''}" data-step-key="${escapeHTML(opt.key)}" data-step-val="${escapeHTML(ch.value)}">` +
              `${escapeHTML(ch.label)}` +
            `</button>`
          );
        }).join('') +
      `</div>`;
  } else if (opt.type === 'switch') {
    controlHTML =
      `<div class="step-choices">` +
        `<button type="button" class="step-choice${isEditing && value ? ' is-active' : ''}" data-step-bool="${escapeHTML(opt.key)}" data-step-val="true">Oui</button>` +
        `<button type="button" class="step-choice${isEditing && !value ? ' is-active' : ''}" data-step-bool="${escapeHTML(opt.key)}" data-step-val="false">Non</button>` +
      `</div>`;
  } else if (opt.type === 'number') {
    controlHTML =
      `<form class="step-num-row" data-step-num-form="${escapeHTML(opt.key)}" autocomplete="off">` +
        `<input type="number" class="input tabular" id="step-num-${escapeHTML(opt.key)}" value="${escapeHTML(value)}" min="${opt.min ?? 1}" max="${opt.max ?? 9999}" step="${opt.step ?? 1}" inputmode="numeric" aria-label="${escapeHTML(opt.label)}"/>` +
        `<button type="submit" class="btn btn--primary" style="min-height:46px;padding:0 20px;">OK</button>` +
      `</form>`;
  }

  const helpHTML = isHelpOpen ? renderOptionHelpHTML(opt, value, isEditing) : '';

  return (
    `<div class="step-card">` +
      `<div class="step-card__head">` +
        `<div class="step-card__title">` +
          `<span>${escapeHTML(opt.label)}</span>` +
          (opt.help ? `<button type="button" class="option-info-btn${isHelpOpen ? ' is-open' : ''}" data-opt-help="${escapeHTML(opt.key)}" aria-label="En savoir plus">i</button>` : '') +
        `</div>` +
      `</div>` +
      helpHTML +
      controlHTML +
    `</div>`
  );
}

function renderStepDoneHTML(opt, value) {
  return (
    `<button type="button" class="step-done" data-edit-step="${escapeHTML(opt.key)}">` +
      `<span class="step-done__label">${escapeHTML(opt.label)}</span>` +
      `<span class="step-done__val tabular">${escapeHTML(formatOptionValue(opt, value))} ${icon('chevronDown', 14)}</span>` +
    `</button>`
  );
}

export function renderSetupScreen(container, props) {
  const {
    mode,
    draft,
    profiles = [],
    onUpdateDraft,
    onOpenRules,
    onOpenBullOff,
    onCreateProfile,
    onStart,
    onBack
  } = props;

  if (!mode || !draft) return;

  const isSoloTraining = Boolean(draft.isSoloTraining || isTrainingMode(mode.id));
  const token = draft._token ?? null;
  if (lastSetupModeId !== mode.id || (token !== null && lastSetupToken !== token)) {
    openHelpKeys.clear();
    setupAnsweredKeys.clear();
    setupEditingKey = null;
    pendingNumberFocusKey = null;
    lastSetupModeId = mode.id;
    lastSetupToken = token;
  }

  const schema = mode.optionSchema || [];
  const opts = draft.options || {};
  const visibleSchema = schema.filter((o) => !o.showIf || o.showIf(opts));

  if (setupEditingKey && !visibleSchema.some((o) => o.key === setupEditingKey)) {
    setupEditingKey = null;
  }

  const firstUnanswered = visibleSchema.find((o) => !setupAnsweredKeys.has(o.key)) || null;
  const allVisibleAnswered = firstUnanswered === null;

  const stepsParts = [];
  for (const opt of visibleSchema) {
    if (setupEditingKey === opt.key) {
      stepsParts.push(renderStepCardHTML(opt, opts[opt.key], { isEditing: true }));
    } else if (setupAnsweredKeys.has(opt.key)) {
      stepsParts.push(renderStepDoneHTML(opt, opts[opt.key]));
    } else if (!setupEditingKey && firstUnanswered && firstUnanswered.key === opt.key) {
      stepsParts.push(renderStepCardHTML(opt, opts[opt.key], { isEditing: false }));
    }
  }

  const stepsHTML = stepsParts.length > 0
    ? `<div class="setup-steps">${stepsParts.join('')}</div>`
    : `<div class="card text-center stack-xs" style="padding:14px;">` +
        `<div class="text-sm fw-bold">${escapeHTML(typeof mode.getOptionsSummary === 'function' ? mode.getOptionsSummary(opts) : mode.name)}</div>` +
        `<div class="text-xs text-muted">${escapeHTML(mode.shortDesc)}</div>` +
      `</div>`;

  const roster = draft.players || [];
  const selectedProfileIds = new Set(roster.filter((p) => !p.isGuest && p.profileId).map((p) => p.profileId));
  const canUseTeams = Boolean(!isSoloTraining && mode.supportsTeams && roster.length >= 2);
  const isTeams = Boolean(canUseTeams && draft.isTeams);
  const teamCount = Math.min(4, Math.max(2, Number(draft.teamCount) || 2));

  let validationMsg = '';
  if (isSoloTraining) {
    if (roster.length !== 1) {
      validationMsg = 'Sélectionne un profil pour lancer la séance.';
    }
  } else if (roster.length < (mode.minPlayers || 1)) {
    validationMsg = `Ajoute au moins ${mode.minPlayers} joueur${mode.minPlayers > 1 ? 's' : ''}.`;
  } else if (roster.length > (mode.maxPlayers || 8)) {
    validationMsg = `Maximum ${mode.maxPlayers} joueurs pour ce mode.`;
  } else if (isTeams) {
    const usedTeams = new Set(roster.map((p) => (typeof p.teamIndex === 'number' ? p.teamIndex : 0) % teamCount));
    if (usedTeams.size < 2) {
      validationMsg = 'Répartis les joueurs dans au moins 2 équipes.';
    }
  }

  let playersSectionHTML = '';
  let footerHTML = '';

  if (allVisibleAnswered) {
    if (isSoloTraining) {
      const currentSolo = roster[0] || null;
      const soloCardBody = profiles.length > 0
        ? `<div class="row-wrap">` +
            profiles.map((p) => {
              const isSel = Boolean(currentSolo && !currentSolo.isGuest && currentSolo.profileId === p.id);
              return (
                `<button type="button" class="player-chip${isSel ? ' is-active-solo' : ''}" style="${isSel ? `border-color:${escapeHTML(p.color)};` : ''}" data-solo-profile="${escapeHTML(p.id)}">` +
                  `<span class="avatar avatar--sm" style="--player-color:${escapeHTML(p.color)}">${escapeHTML(p.emoji)}</span>` +
                  `<span>${escapeHTML(p.name)}</span>` +
                `</button>`
              );
            }).join('') +
            `<button type="button" class="player-chip" data-new-profile style="border-style:dashed;color:var(--accent);">${icon('plus', 14)} Profil</button>` +
          `</div>`
        : `<div class="training-profile-note">` +
            `<span class="text-xs text-muted" style="flex:1;min-width:160px;">Mode solo rapide. Crée un profil pour sauvegarder tes grades et ta progression.</span>` +
            `<button type="button" class="btn btn--secondary btn--sm" data-new-profile>${icon('plus', 14)} Profil</button>` +
          `</div>`;

      playersSectionHTML =
        `<div class="setup-reveal stack-md">` +
          `<div class="card stack-sm">` +
            `<div class="row-between">` +
              `<div class="section-title" style="margin:0;">Joueur (solo)</div>` +
              `<span class="text-xs text-faint">Grade calculé à la fin</span>` +
            `</div>` +
            soloCardBody +
          `</div>` +
          `<div class="setup-inline-opt">` +
            `<span class="text-xs text-muted">Enregistrer dans les statistiques</span>` +
            `<label class="switch"><input type="checkbox" id="setup-record-stats" ${draft.recordStats !== false ? 'checked' : ''}/><span class="switch__track"></span></label>` +
          `</div>` +
        `</div>`;
    } else {
      const profileChipsHTML =
        `<div class="row-wrap">` +
          profiles.map((p) => {
            const added = selectedProfileIds.has(p.id);
            return (
              `<button type="button" class="player-chip${added ? ' is-selected' : ''}" data-add-profile="${escapeHTML(p.id)}" ${added ? 'disabled' : ''}>` +
                `<span class="avatar avatar--sm" style="--player-color:${escapeHTML(p.color)}">${escapeHTML(p.emoji)}</span>` +
                `<span>${escapeHTML(p.name)}</span>` +
              `</button>`
            );
          }).join('') +
          `<button type="button" class="player-chip" data-new-profile style="border-style:dashed;color:var(--accent);">${icon('plus', 14)} Profil</button>` +
        `</div>`;

      const rosterHTML = roster.length > 0
        ? `<div class="roster-list">` +
            roster.map((p, idx) => {
              const tIdx = (typeof p.teamIndex === 'number' ? p.teamIndex : idx) % teamCount;
              const tColor = PLAYER_COLORS[tIdx % PLAYER_COLORS.length];
              return (
                `<div class="roster-item">` +
                  `<span class="roster-item__order tabular">${idx + 1}</span>` +
                  `<span class="avatar avatar--sm" style="--player-color:${escapeHTML(p.color)}">${escapeHTML(p.emoji)}</span>` +
                  `<div class="roster-item__info">` +
                    `<div class="roster-item__name truncate">${escapeHTML(p.name)}</div>` +
                    (p.isGuest && !/^invit[ée]/i.test(p.name) ? `<div class="text-xs text-faint">Invité</div>` : '') +
                  `</div>` +
                  (isTeams
                    ? `<button type="button" class="roster-item__team" style="--team-color:${tColor};" data-cycle-team="${idx}" title="Changer d’équipe">Éq. ${tIdx + 1}</button>`
                    : '') +
                  `<button type="button" class="icon-btn icon-btn--ghost icon-btn--sm" data-move-pl="${idx}:-1" ${idx === 0 ? 'disabled' : ''} aria-label="Monter">${icon('chevronUp', 16)}</button>` +
                  `<button type="button" class="icon-btn icon-btn--ghost icon-btn--sm" data-move-pl="${idx}:1" ${idx === roster.length - 1 ? 'disabled' : ''} aria-label="Descendre">${icon('chevronDown', 16)}</button>` +
                  `<button type="button" class="icon-btn icon-btn--ghost icon-btn--sm" data-rem-pl="${idx}" aria-label="Retirer" style="color:var(--danger);">${icon('close', 15)}</button>` +
                `</div>`
              );
            }).join('') +
          `</div>`
        : `<div class="empty-state text-sm" style="padding:14px 8px;">Sélectionne un profil ou ajoute un invité pour jouer.</div>`;

      const teamSelectorHTML = canUseTeams
        ? `<div class="segmented">` +
            `<button type="button" class="segmented__btn${!isTeams ? ' is-active' : ''}" data-team-mode="ffa">Chacun pour soi</button>` +
            `<button type="button" class="segmented__btn${isTeams ? ' is-active' : ''}" data-team-mode="teams">Équipes</button>` +
          `</div>` +
          (isTeams
            ? `<div class="option-head">` +
                `<span class="text-xs fw-bold text-muted">Nombre d’équipes <span class="text-faint">(clique sur Éq. pour changer)</span></span>` +
                `<div class="segmented" style="width:140px;">` +
                  [2, 3, 4].map((n) => `<button type="button" class="segmented__btn${teamCount === n ? ' is-active' : ''}" data-team-count="${n}" style="min-height:30px;">${n}</button>`).join('') +
                `</div>` +
              `</div>`
            : '')
        : '';

      playersSectionHTML =
        `<div class="setup-reveal stack-md">` +
          `<div class="card stack-md">` +
            `<div class="row-between">` +
              `<div class="section-title" style="margin:0;">Joueurs (${roster.length}/${mode.maxPlayers || 8})</div>` +
              (roster.length >= 2
                ? `<div class="row">` +
                    `<button type="button" class="btn btn--secondary btn--sm" data-shuffle-pl>${icon('shuffle', 14)} Mélanger</button>` +
                    `<button type="button" class="btn btn--secondary btn--sm" data-bulloff>${icon('target', 14)} Tir au centre</button>` +
                  `</div>`
                : '') +
            `</div>` +
            teamSelectorHTML +
            rosterHTML +
            `<div class="stack-xs">` +
              `<span class="text-xs fw-bold text-muted">Ajouter un profil</span>` +
              profileChipsHTML +
            `</div>` +
            `<form class="row" id="guest-form" autocomplete="off">` +
              `<input type="text" id="guest-name" class="input input--sm" maxlength="20" placeholder="Invité rapide (ex. Invité ${roster.length + 1})"/>` +
              `<button type="submit" class="btn btn--secondary btn--sm" ${roster.length >= (mode.maxPlayers || 8) ? 'disabled' : ''}>${icon('userPlus', 15)} Ajouter</button>` +
            `</form>` +
          `</div>` +
          `<div class="setup-inline-opt">` +
            `<span class="text-xs text-muted">Enregistrer dans les statistiques</span>` +
            `<label class="switch"><input type="checkbox" id="setup-record-stats" ${draft.recordStats !== false ? 'checked' : ''}/><span class="switch__track"></span></label>` +
          `</div>` +
        `</div>`;
    }

    const startLabel = isSoloTraining ? 'Lancer la séance' : 'Lancer la partie';
    footerHTML =
      `<div class="sticky-footer">` +
        `<div class="sticky-footer__inner stack-xs">` +
          (validationMsg ? `<div class="text-xs text-center" style="color:var(--warning);font-weight:700;">${escapeHTML(validationMsg)}</div>` : '') +
          `<button type="button" class="btn btn--primary btn--lg btn--block" data-start ${validationMsg ? 'disabled' : ''}>${icon('play', 20)} ${startLabel}</button>` +
        `</div>` +
      `</div>`;
  }

  container.innerHTML =
    pageHeaderHTML({
      title: mode.name,
      rightHTML: `<button type="button" class="btn btn--secondary btn--sm" data-open-rules>${icon('book', 15)} Règles</button>`
    }) +
    `<div class="container container--narrow setup-body"${allVisibleAnswered ? '' : ' style="padding-bottom:28px;"'}>` +
      stepsHTML +
      playersSectionHTML +
    `</div>` +
    footerHTML;

  if (pendingNumberFocusKey) {
    const inputToFocus = container.querySelector(`#step-num-${pendingNumberFocusKey}`);
    pendingNumberFocusKey = null;
    if (inputToFocus) {
      window.setTimeout(() => {
        inputToFocus.focus();
        inputToFocus.select?.();
      }, 30);
    }
  }

  function patchDraft(patch) {
    onUpdateDraft?.({ ...draft, ...patch });
  }

  function commitOptionValue(key, val) {
    const nextOpts = { ...opts, [key]: val };
    setupAnsweredKeys.add(key);
    openHelpKeys.delete(key);
    setupEditingKey = null;
    pruneHiddenAnswers(schema, nextOpts);

    const nextVisible = schema.filter((o) => !o.showIf || o.showIf(nextOpts));
    const nextUnanswered = nextVisible.find((o) => !setupAnsweredKeys.has(o.key));
    if (nextUnanswered && nextUnanswered.type === 'number') {
      pendingNumberFocusKey = nextUnanswered.key;
    }

    patchDraft({ options: nextOpts });
  }

  function addGuest(rawName) {
    const max = mode.maxPlayers || 8;
    if (roster.length >= max) {
      showToast(`Maximum ${max} joueurs.`, 'error');
      return;
    }
    const guestCount = roster.filter((p) => p.isGuest).length + 1;
    const name = String(rawName || '').trim() || `Invité ${guestCount}`;
    const guest = {
      id: generateId('guest'),
      profileId: null,
      isGuest: true,
      name: name.slice(0, 20),
      emoji: '🎯',
      color: PLAYER_COLORS[roster.length % PLAYER_COLORS.length],
      teamIndex: roster.length % teamCount,
      inputMode: 'board',
      checkoutAssist: true
    };
    patchDraft({ players: [...roster, guest] });
  }

  container.onsubmit = (e) => {
    const numForm = e.target.closest('[data-step-num-form]');
    if (numForm) {
      e.preventDefault();
      const key = numForm.dataset.stepNumForm;
      const opt = schema.find((o) => o.key === key);
      const input = numForm.querySelector('input');
      let val = Math.round(Number(input?.value) || opt?.min || 1);
      if (opt?.min !== undefined) val = Math.max(opt.min, val);
      if (opt?.max !== undefined) val = Math.min(opt.max, val);
      commitOptionValue(key, val);
      return;
    }
    if (e.target.id === 'guest-form') {
      e.preventDefault();
      const input = container.querySelector('#guest-name');
      addGuest(input ? input.value : '');
    }
  };

  container.onchange = (e) => {
    if (e.target.id === 'setup-record-stats') {
      patchDraft({ recordStats: e.target.checked });
    }
  };

  container.onclick = (e) => {
    if (e.target.closest('[data-nav="back"]')) { onBack?.(); return; }
    if (e.target.closest('[data-open-rules]')) { onOpenRules?.(mode.id); return; }
    if (e.target.closest('[data-start]')) { onStart?.(); return; }
    if (e.target.closest('[data-new-profile]')) { onCreateProfile?.(); return; }
    if (e.target.closest('[data-bulloff]')) { onOpenBullOff?.(); return; }

    const helpBtn = e.target.closest('[data-opt-help]');
    if (helpBtn) {
      const k = helpBtn.dataset.optHelp;
      if (openHelpKeys.has(k)) openHelpKeys.delete(k);
      else openHelpKeys.add(k);
      renderSetupScreen(container, props);
      return;
    }

    const editBtn = e.target.closest('[data-edit-step]');
    if (editBtn) {
      const k = editBtn.dataset.editStep;
      setupEditingKey = k;
      const opt = schema.find((o) => o.key === k);
      if (opt?.type === 'number') pendingNumberFocusKey = k;
      renderSetupScreen(container, props);
      return;
    }

    const stepBtn = e.target.closest('[data-step-key]');
    if (stepBtn) {
      const key = stepBtn.dataset.stepKey;
      const raw = stepBtn.dataset.stepVal;
      const opt = schema.find((o) => o.key === key);
      const choice = opt?.choices?.find((c) => String(c.value) === raw);
      commitOptionValue(key, choice ? choice.value : raw);
      return;
    }

    const boolBtn = e.target.closest('[data-step-bool]');
    if (boolBtn) {
      commitOptionValue(boolBtn.dataset.stepBool, boolBtn.dataset.stepVal === 'true');
      return;
    }

    const soloProf = e.target.closest('[data-solo-profile]');
    if (soloProf) {
      const prof = profiles.find((p) => p.id === soloProf.dataset.soloProfile);
      if (!prof) return;
      patchDraft({
        players: [{
          id: prof.id,
          profileId: prof.id,
          isGuest: false,
          name: prof.name,
          emoji: prof.emoji,
          color: prof.color,
          teamIndex: 0,
          inputMode: prof.inputMode || 'board',
          checkoutAssist: prof.checkoutAssist !== false
        }]
      });
      return;
    }

    const tmBtn = e.target.closest('[data-team-mode]');
    if (tmBtn && !tmBtn.disabled) {
      const nextIsTeams = tmBtn.dataset.teamMode === 'teams';
      const nextRoster = roster.map((p, i) => ({
        ...p,
        teamIndex: typeof p.teamIndex === 'number' ? p.teamIndex % teamCount : i % teamCount
      }));
      patchDraft({ isTeams: nextIsTeams, players: nextRoster });
      return;
    }

    const tcBtn = e.target.closest('[data-team-count]');
    if (tcBtn) {
      const n = Number(tcBtn.dataset.teamCount);
      const nextRoster = roster.map((p, i) => ({
        ...p,
        teamIndex: (typeof p.teamIndex === 'number' ? p.teamIndex : i) % n
      }));
      patchDraft({ teamCount: n, players: nextRoster });
      return;
    }

    const addProf = e.target.closest('[data-add-profile]');
    if (addProf && !addProf.disabled) {
      const max = mode.maxPlayers || 8;
      if (roster.length >= max) {
        showToast(`Maximum ${max} joueurs.`, 'error');
        return;
      }
      const prof = profiles.find((p) => p.id === addProf.dataset.addProfile);
      if (!prof) return;
      patchDraft({
        players: [
          ...roster,
          {
            id: prof.id,
            profileId: prof.id,
            isGuest: false,
            name: prof.name,
            emoji: prof.emoji,
            color: prof.color,
            teamIndex: roster.length % teamCount,
            inputMode: prof.inputMode || 'board',
            checkoutAssist: prof.checkoutAssist !== false
          }
        ]
      });
      return;
    }

    const cycleBtn = e.target.closest('[data-cycle-team]');
    if (cycleBtn) {
      const idx = Number(cycleBtn.dataset.cycleTeam);
      const next = roster.map((p, i) => (i === idx ? { ...p, teamIndex: ((p.teamIndex || 0) + 1) % teamCount } : p));
      patchDraft({ players: next });
      return;
    }

    const mvBtn = e.target.closest('[data-move-pl]');
    if (mvBtn && !mvBtn.disabled) {
      const [iStr, dStr] = mvBtn.dataset.movePl.split(':');
      const idx = Number(iStr);
      const target = idx + Number(dStr);
      if (target >= 0 && target < roster.length) {
        const next = [...roster];
        [next[idx], next[target]] = [next[target], next[idx]];
        patchDraft({ players: next });
      }
      return;
    }

    const remBtn = e.target.closest('[data-rem-pl]');
    if (remBtn) {
      const idx = Number(remBtn.dataset.remPl);
      const nextRoster = roster.filter((_, i) => i !== idx);
      patchDraft({
        players: nextRoster,
        isTeams: nextRoster.length >= 2 ? draft.isTeams : false
      });
      return;
    }

    if (e.target.closest('[data-shuffle-pl]')) {
      const next = [...roster];
      for (let i = next.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [next[i], next[j]] = [next[j], next[i]];
      }
      patchDraft({ players: next });
    }
  };
}

/* ==========================================================================
   4. PROFILS, STATISTIQUES PAR MODE & HISTORIQUE
   ========================================================================== */
export function renderProfilesScreen(container, {
  profiles = [],
  history = [],
  modes = [],
  activeTab = 'profiles', // 'profiles' | 'history'
  selectedProfileId = null,
  selectedModeId = null,
  heatmapScope = 'all',
  heatmapMode = 'zones',
  precisionFocus = 'auto',
  targetFilter = null,
  precisionEnabled = true,
  onChangeState,
  onAddProfile,
  onEditProfile,
  onDeleteProfile,
  onOpenHistoryEntry,
  onDeleteHistoryEntry,
  onBack
}) {
  const availableModes = modes.filter((m) => m.available);
  let bodyHTML = '';

  if (activeTab === 'history') {
    bodyHTML = history.length === 0
      ? `<div class="card empty-state">Aucune partie terminée pour le moment.<br/><span class="text-xs text-faint">Tes matchs apparaîtront ici automatiquement.</span></div>`
      : `<div class="stack-xs">` +
          history.map((entry) => {
            const players = entry.players || [];
            const isSolo = players.length <= 1;
            const winner = (entry.rankings || []).find((r) => r.isWinner);
            const names = players.map((p) => p.name).join(', ');
            const histGrade = isSolo && isTrainingMode(entry.modeId) && players[0]
              ? evaluateTrainingGrade(entry.modeId, players[0].modeStats, entry.options)
              : null;
            return (
              `<div class="history-item">` +
                `<div class="history-item__main" data-open-hist="${escapeHTML(entry.id)}">` +
                  `<div class="row" style="flex-wrap:wrap;gap:6px;">` +
                    `<strong class="text-sm truncate">${escapeHTML(entry.modeName)}</strong>` +
                    (histGrade ? renderGradeBadgeHTML(histGrade) : '') +
                    (entry.subtitle ? `<span class="text-xs text-faint truncate">${escapeHTML(entry.subtitle)}</span>` : '') +
                    (entry.recordStats === false ? `<span class="pill">Hors-stats</span>` : '') +
                  `</div>` +
                  `<div class="text-xs text-muted truncate" style="margin-top:2px;">` +
                    `${escapeHTML(formatShortDate(entry.finishedAt))} · ${escapeHTML(names)}` +
                    (winner && players.length > 1 ? ` · 🏆 ${escapeHTML(winner.name)}` : '') +
                  `</div>` +
                `</div>` +
                `<button type="button" class="icon-btn icon-btn--ghost icon-btn--sm" data-del-hist="${escapeHTML(entry.id)}" aria-label="Supprimer" style="color:var(--danger);">${icon('trash', 16)}</button>` +
              `</div>`
            );
          }).join('') +
        `</div>`;
  } else if (profiles.length === 0) {
    bodyHTML =
      `<div class="card empty-state stack-md" style="align-items:center;">` +
        `<div style="font-size:2.2rem;">🎯</div>` +
        `<div><strong>Aucun profil créé</strong><p class="text-xs text-muted" style="margin-top:4px;">Crée ton profil pour suivre tes statistiques par mode de jeu, ta heatmap et ton évolution.</p></div>` +
        `<button type="button" class="btn btn--primary" data-add-prof>${icon('plus')} Créer mon premier profil</button>` +
      `</div>`;
  } else {
    const activeProfile = profiles.find((p) => p.id === selectedProfileId) || profiles[0];
    const summary = getProfileSummary(history, activeProfile.id);

    const playedSet = new Set(summary.modesPlayed);
    const orderedModes = [...availableModes].sort((a, b) => (playedSet.has(a.id) ? 0 : 1) - (playedSet.has(b.id) ? 0 : 1));
    const activeMode = orderedModes.find((m) => m.id === selectedModeId) || orderedModes[0];
    const stats = activeMode
      ? computeProfileModeStats(history, activeProfile.id, activeMode.id, heatmapScope, precisionFocus, targetFilter)
      : null;
    const isTraining = isTrainingMode(activeMode?.id);

    let targetFilterHTML = '';
    if (stats && Array.isArray(stats.availableModeTargets) && stats.availableModeTargets.length > 1) {
      const allActive = stats.activeTargetFilter === null;
      const totalCount = stats.totalModeMatches || stats.matchesPlayed;
      targetFilterHTML =
        `<div class="mode-target-bar">` +
          `<span class="text-xs fw-bold text-muted">Cible travaillée</span>` +
          `<div class="mode-target-bar__chips" role="group" aria-label="Filtrer par cible">` +
            stats.availableModeTargets.map((t) => {
              const isSel = stats.activeTargetFilter === t.value;
              return `<button type="button" class="precision-chip tabular${isSel ? ' is-active' : ''}" data-mode-target="${escapeHTML(t.value)}">${escapeHTML(t.label)} (${t.count})</button>`;
            }).join('') +
            `<button type="button" class="precision-chip tabular${allActive ? ' is-active' : ''}" data-mode-target="ALL">Toutes (${totalCount})</button>` +
          `</div>` +
        `</div>`;
    }

    let overviewHTML = '';
    if (stats) {
      const showWins = Boolean(activeMode?.id !== 'freePlay' && (stats.multiMatches || 0) > 0);
      const hasMixedSoloMulti = showWins && stats.multiMatches < stats.matchesPlayed;
      const countLabel = isTraining || activeMode?.id === 'freePlay' ? 'Sessions' : 'Parties';

      const overviewBoxes = [
        { label: countLabel, value: String(stats.matchesPlayed) },
        ...(showWins
          ? [
              {
                label: hasMixedSoloMulti ? 'Victoires (multi)' : 'Victoires',
                value: hasMixedSoloMulti ? `${stats.multiWins}/${stats.multiMatches}` : String(stats.multiWins)
              },
              { label: 'Taux victoire', value: `${stats.winRate}%` }
            ]
          : []),
        { label: 'Fléchettes', value: String(stats.totalDarts) }
      ];

      if (!showWins && isTraining && stats.avgDurationMs > 0) {
        overviewBoxes.push({ label: 'Durée moy.', value: formatDuration(stats.avgDurationMs) });
      }

      const gridCls = overviewBoxes.length === 2
        ? 'stats-grid stats-grid--2'
        : overviewBoxes.length === 3
          ? 'stats-grid stats-grid--3'
          : 'stats-grid';
      const valStyle = overviewBoxes.length === 3
        ? ' style="font-size:clamp(0.88rem, 3.5vw, 1.15rem);"'
        : '';

      overviewHTML =
        `<div class="${gridCls}">` +
          overviewBoxes.map((b) => `<div class="stat-box"><span class="stat-box__val tabular"${valStyle}>${escapeHTML(b.value)}</span><span class="stat-box__label">${escapeHTML(b.label)}</span></div>`).join('') +
        `</div>`;
    }

    const gradeCardHTML = stats && isTraining
      ? renderGradeCardHTML(stats.bestGrade, {
          modeId: activeMode.id,
          kicker: 'Meilleur grade',
          showUnranked: false
        })
      : '';

    let heatmapSectionHTML = '';
    if (stats) {
      const hitPoints = Array.isArray(stats.hitPoints) ? stats.hitPoints : [];
      const relPoints = Array.isArray(stats.relPoints) ? stats.relPoints : [];
      const allowRelative = Boolean(stats.precisionConfig?.allowRelative);
      const canTogglePrecision = Boolean(precisionEnabled || hitPoints.length > 0 || relPoints.length > 0);
      const canShowRelative = Boolean(canTogglePrecision && (allowRelative || relPoints.length > 0));
      const effectiveHeatmapMode = !canTogglePrecision
        ? 'zones'
        : heatmapMode === 'relative' && canShowRelative
          ? 'relative'
          : heatmapMode === 'precision'
            ? 'precision'
            : 'zones';

      let heatmapBody = '';
      if (effectiveHeatmapMode === 'relative') {
        heatmapBody = renderRelativeReticleBlockHTML(relPoints, stats.relativePrecision, {
          totalDarts: stats.heatmap.total,
          precisionEnabled,
          showDiagnostic: true,
          showOverlay: true
        });
      } else if (effectiveHeatmapMode === 'precision') {
        heatmapBody = renderPrecisionHeatmapBlockHTML(hitPoints, stats.precision, {
          modeId: activeMode.id,
          totalDarts: stats.heatmap.total,
          precisionEnabled,
          showFocusChips: true,
          showDiagnostic: true,
          showOverlay: true,
          focusAttr: 'data-prec-focus',
          focus: precisionFocus,
          mixedTargetHint: 'Sélectionne une cible ci-dessus pour afficher le barycentre et le diagnostic.'
        });
      } else {
        heatmapBody = renderHeatmapBlockHTML(stats.heatmap.counts);
      }

      heatmapSectionHTML =
        `<div class="stack-xs">` +
          `<div class="heatmap-head">` +
            `<div class="text-xs fw-bold text-muted">Carte de chaleur</div>` +
            (canTogglePrecision
              ? renderHeatmapModeToggleHTML(effectiveHeatmapMode, { attrName: 'data-hm-mode', showRelative: canShowRelative })
              : '') +
          `</div>` +
          heatmapBody +
        `</div>`;
    }

    const statsPanelHTML = !stats
      ? `<div class="card empty-state text-sm">Aucune ${isTraining ? 'session' : 'partie'} enregistrée en <strong>${escapeHTML(activeMode?.name || '')}</strong> pour ${escapeHTML(activeProfile.name)}.</div>`
      : `<div class="stack-md">` +
          targetFilterHTML +
          overviewHTML +
          gradeCardHTML +
          (stats.specific.length > 0
            ? `<div class="card stack-xs">` +
                `<div class="section-title">${escapeHTML(activeMode.name)} — Détails</div>` +
                `<div class="stats-grid">` +
                  stats.specific.map((s) => `<div class="stat-box"><span class="stat-box__val tabular" style="font-size:1.1rem;">${escapeHTML(s.value)}</span><span class="stat-box__label">${escapeHTML(s.label)}</span></div>`).join('') +
                `</div>` +
              `</div>`
            : '') +
          (stats.trend
            ? `<div class="card stack-xs">` +
                `<div class="section-title">${escapeHTML(stats.trend.label)}</div>` +
                `<div class="chart-wrap">${createTrendChartSVG(stats.trend.points)}</div>` +
              `</div>`
            : '') +
          `<div class="card stack-md">` +
            `<div class="scope-bar">` +
              `<div class="section-title" style="margin:0;">Précision & zones touchées</div>` +
              `<div class="segmented" style="width:210px;">` +
                [['all', 'Tout'], ['10', '10 dern.'], ['1', 'Dernière']].map(([val, lbl]) =>
                  `<button type="button" class="segmented__btn${heatmapScope === val ? ' is-active' : ''}" style="min-height:28px;font-size:0.74rem;" data-hm-scope="${val}">${lbl}</button>`
                ).join('') +
              `</div>` +
            `</div>` +
            `<div class="stack-xs">` +
              `<div class="text-xs fw-bold text-muted">Répartition</div>` +
              renderDistributionHTML(stats.heatmap.counts) +
            `</div>` +
            heatmapSectionHTML +
          `</div>` +
        `</div>`;

    bodyHTML =
      `<div class="stack-md">` +
        `<div class="row-wrap">` +
          profiles.map((p) => {
            const isSel = p.id === activeProfile.id;
            return (
              `<button type="button" class="player-chip" style="${isSel ? `border-color:${escapeHTML(p.color)};background:var(--bg-surface-3);` : ''}" data-sel-prof="${escapeHTML(p.id)}">` +
                `<span class="avatar avatar--sm" style="--player-color:${escapeHTML(p.color)}">${escapeHTML(p.emoji)}</span>` +
                `<span>${escapeHTML(p.name)}</span>` +
              `</button>`
            );
          }).join('') +
          `<button type="button" class="player-chip" data-add-prof style="border-style:dashed;color:var(--accent);">${icon('plus', 14)} Nouveau</button>` +
        `</div>` +
        `<div class="card row-between">` +
          `<div class="row" style="min-width:0;">` +
            `<span class="avatar avatar--lg" style="--player-color:${escapeHTML(activeProfile.color)}">${escapeHTML(activeProfile.emoji)}</span>` +
            `<div style="min-width:0;">` +
              `<div class="fw-bold truncate" style="font-size:1.1rem;">${escapeHTML(activeProfile.name)}</div>` +
              `<div class="text-xs text-muted tabular">${summary.matchesPlayed} partie${summary.matchesPlayed > 1 ? 's' : ''} · ${summary.totalDarts} fléchettes</div>` +
            `</div>` +
          `</div>` +
          `<div class="row">` +
            `<button type="button" class="icon-btn" data-edit-prof="${escapeHTML(activeProfile.id)}" aria-label="Modifier">${icon('edit', 16)}</button>` +
            `<button type="button" class="icon-btn" data-del-prof="${escapeHTML(activeProfile.id)}" aria-label="Supprimer" style="color:var(--danger);">${icon('trash', 16)}</button>` +
          `</div>` +
        `</div>` +
        `<div class="stack-xs">` +
          `<div class="text-xs text-faint">Statistiques strictement par mode de jeu :</div>` +
          `<div class="tabs" style="margin-bottom:0;" data-tabs-key="prof-${escapeHTML(activeProfile.id)}">` +
            orderedModes.map((m) =>
              `<button type="button" class="tab${activeMode?.id === m.id ? ' is-active' : ''}" data-sel-mode="${escapeHTML(m.id)}">${escapeHTML(m.name)}</button>`
            ).join('') +
          `</div>` +
        `</div>` +
        statsPanelHTML +
      `</div>`;
  }

  const prevTabs = container.querySelector('.tabs');
  const prevTabsKey = prevTabs?.dataset.tabsKey || null;
  const prevTabsScroll = prevTabs ? prevTabs.scrollLeft : 0;

  container.innerHTML =
    pageHeaderHTML({
      title: 'Profils & Statistiques',
      rightHTML: `<button type="button" class="icon-btn icon-btn--accent" data-add-prof aria-label="Nouveau profil">${icon('plus', 18)}</button>`
    }) +
    `<div class="container stack-md" style="padding-bottom:24px;">` +
      `<div class="segmented">` +
        `<button type="button" class="segmented__btn${activeTab === 'profiles' ? ' is-active' : ''}" data-ptab="profiles">Profils & Stats</button>` +
        `<button type="button" class="segmented__btn${activeTab === 'history' ? ' is-active' : ''}" data-ptab="history">Historique (${history.length})</button>` +
      `</div>` +
      bodyHTML +
    `</div>`;

  restoreTabsScroll(container, prevTabsKey, prevTabsScroll);

  container.onclick = (e) => {
    if (e.target.closest('[data-nav="back"]')) { onBack?.(); return; }
    if (e.target.closest('[data-add-prof]')) { onAddProfile?.(); return; }

    const ptab = e.target.closest('[data-ptab]');
    if (ptab) { onChangeState?.({ activeTab: ptab.dataset.ptab }); return; }

    const selProf = e.target.closest('[data-sel-prof]');
    if (selProf) { onChangeState?.({ selectedProfileId: selProf.dataset.selProf, selectedModeId: null, precisionFocus: 'auto', targetFilter: null }); return; }

    const selMode = e.target.closest('[data-sel-mode]');
    if (selMode) { onChangeState?.({ selectedModeId: selMode.dataset.selMode, precisionFocus: 'auto', targetFilter: null }); return; }

    const mtBtn = e.target.closest('[data-mode-target]');
    if (mtBtn) {
      const raw = mtBtn.dataset.modeTarget;
      onChangeState?.({ targetFilter: raw === 'ALL' ? 'ALL' : Number(raw), precisionFocus: 'auto' });
      return;
    }

    const hmScope = e.target.closest('[data-hm-scope]');
    if (hmScope) { onChangeState?.({ heatmapScope: hmScope.dataset.hmScope, precisionFocus: 'auto' }); return; }

    const hmMode = e.target.closest('[data-hm-mode]');
    if (hmMode) {
      const next = hmMode.dataset.hmMode;
      onChangeState?.({ heatmapMode: next === 'precision' || next === 'relative' ? next : 'zones' });
      return;
    }

    const pfBtn = e.target.closest('[data-prec-focus]');
    if (pfBtn) { onChangeState?.({ precisionFocus: pfBtn.dataset.precFocus || 'auto' }); return; }

    const editBtn = e.target.closest('[data-edit-prof]');
    if (editBtn) { onEditProfile?.(editBtn.dataset.editProf); return; }

    const delBtn = e.target.closest('[data-del-prof]');
    if (delBtn) { onDeleteProfile?.(delBtn.dataset.delProf); return; }

    const openHist = e.target.closest('[data-open-hist]');
    if (openHist) { onOpenHistoryEntry?.(openHist.dataset.openHist); return; }

    const delHist = e.target.closest('[data-del-hist]');
    if (delHist) {
      e.stopPropagation();
      onDeleteHistoryEntry?.(delHist.dataset.delHist);
    }
  };
}

/* ==========================================================================
   5. PARAMÈTRES (menu organisé en 4 rubriques)
   ========================================================================== */
export function renderSettingsScreen(container, props) {
  const {
    settings,
    activeSection = null,
    isStandalone = detectStandalone(),
    onSelectSection,
    onChangeSettings,
    onTestVoice,
    onExport,
    onImport,
    onReset,
    onBack
  } = props;

  const section = onSelectSection ? (activeSection || null) : localSettingsSection;

  function goSection(next) {
    if (onSelectSection) {
      onSelectSection(next);
    } else {
      localSettingsSection = next;
      renderSettingsScreen(container, props);
      container.scrollTop = 0;
    }
  }

  const themeObj = UI_THEMES.find((t) => t.id === settings.theme) || UI_THEMES[0];
  const boardObj = BOARD_THEMES.find((b) => b.id === settings.boardTheme) || BOARD_THEMES[0];
  const hapticsOk = supportsHaptics();
  const speechOk = supportsSpeech();
  const volPct = Math.round((settings.soundVolume ?? 0.7) * 100);
  const precisionOn = settings.precisionHeatmapEnabled !== false;

  let title = 'Paramètres';
  let bodyHTML = '';

  if (!section) {
    const audioSub = [
      settings.soundEnabled ? `Sons ${volPct}%` : 'Sons coupés',
      speechOk ? (settings.voiceEnabled ? 'Voix active' : 'Voix off') : null
    ].filter(Boolean).join(' · ');

    const comfortSub = [
      settings.wakeLockEnabled ? 'Écran maintenu allumé' : 'Veille automatique',
      precisionOn ? 'Heatmap précise active' : 'Heatmap par zones',
      !isStandalone ? 'Installer l’appli' : null
    ].filter(Boolean).join(' · ');

    const items = [
      { id: 'appearance', icon: 'palette', title: 'Apparence', sub: `${themeObj.label} · Cible ${boardObj.label}` },
      { id: 'audio', icon: 'volumeOn', title: 'Audio & Retours', sub: audioSub },
      { id: 'comfort', icon: 'sun', title: 'Confort', sub: comfortSub },
      { id: 'data', icon: 'database', title: 'Données', sub: 'Exporter, importer ou réinitialiser' }
    ];

    bodyHTML =
      `<div class="settings-menu">` +
        items.map((it) =>
          `<button type="button" class="settings-nav-item" data-set-sec="${it.id}">` +
            `<span class="settings-nav-item__icon">${icon(it.icon, 20)}</span>` +
            `<div class="settings-nav-item__body">` +
              `<div class="settings-nav-item__title">${escapeHTML(it.title)}</div>` +
              `<div class="settings-nav-item__sub truncate">${escapeHTML(it.sub)}</div>` +
            `</div>` +
            `<span class="settings-nav-item__chev">${icon('chevronRight', 18)}</span>` +
          `</button>`
        ).join('') +
      `</div>`;
  } else if (section === 'appearance') {
    title = 'Apparence';
    bodyHTML =
      `<div class="card stack-md">` +
        `<div class="stack-xs">` +
          `<span class="section-title" style="margin:0;">Thème d’interface</span>` +
          `<div class="theme-grid">` +
            UI_THEMES.map((t) =>
              `<button type="button" class="theme-card${settings.theme === t.id ? ' is-active' : ''}" data-set-theme="${t.id}">` +
                `<div class="theme-preview" style="background:${t.bg};"><span class="theme-preview__dot" style="background:${t.surface};"></span><span class="theme-preview__dot" style="background:${t.accent};"></span></div>` +
                `<span class="theme-card__name">${escapeHTML(t.label)}</span>` +
              `</button>`
            ).join('') +
          `</div>` +
        `</div>` +
        `<div class="stack-xs">` +
          `<span class="section-title" style="margin:0;">Couleurs de la cible</span>` +
          `<div class="theme-grid theme-grid--3">` +
            BOARD_THEMES.map((b) =>
              `<button type="button" class="theme-card${settings.boardTheme === b.id ? ' is-active' : ''}" data-set-board="${b.id}">` +
                `<div class="theme-preview" style="background:${b.colors[0]};justify-content:center;gap:4px;">` +
                  b.colors.slice(1).map((c) => `<span class="theme-preview__dot" style="width:10px;height:10px;background:${c};"></span>`).join('') +
                `</div>` +
                `<span class="theme-card__name">${escapeHTML(b.label)}</span>` +
              `</button>`
            ).join('') +
          `</div>` +
        `</div>` +
      `</div>`;
  } else if (section === 'audio') {
    title = 'Audio & Retours';
    const voices = getAvailableVoices();
    bodyHTML =
      `<div class="stack-md">` +
        `<div class="card">` +
          `<div class="option-row">` +
            `<div class="option-head"><span class="option-label">Bruitages</span><label class="switch"><input type="checkbox" data-set-bool="soundEnabled" ${settings.soundEnabled ? 'checked' : ''}/><span class="switch__track"></span></label></div>` +
          `</div>` +
          `<div class="option-row">` +
            `<div class="option-head"><span class="option-label text-sm text-muted">Volume général</span><span class="text-xs fw-bold tabular" id="set-vol-lbl">${volPct}%</span></div>` +
            `<input type="range" class="range" min="0" max="100" step="5" value="${volPct}" data-set-range="soundVolume"/>` +
          `</div>` +
          `<div class="option-row">` +
            `<div class="option-head">` +
              `<div><div class="option-label">Vibrations</div>${!hapticsOk ? '<div class="text-xs text-faint">Indisponible sur ce navigateur</div>' : ''}</div>` +
              `<label class="switch"><input type="checkbox" data-set-bool="hapticsEnabled" ${settings.hapticsEnabled && hapticsOk ? 'checked' : ''} ${!hapticsOk ? 'disabled' : ''}/><span class="switch__track"></span></label>` +
            `</div>` +
          `</div>` +
          `<div class="option-row">` +
            `<div class="option-head"><span class="option-label">Animations</span><label class="switch"><input type="checkbox" data-set-bool="animationsEnabled" ${settings.animationsEnabled ? 'checked' : ''}/><span class="switch__track"></span></label></div>` +
          `</div>` +
        `</div>` +
        `<div class="card">` +
          `<div class="option-row">` +
            `<div class="option-head">` +
              `<div><div class="option-label">Annonce vocale</div><div class="text-xs text-muted">À la validation du tour · coupée dès le clic suivant</div></div>` +
              `<label class="switch"><input type="checkbox" data-set-bool="voiceEnabled" ${settings.voiceEnabled && speechOk ? 'checked' : ''} ${!speechOk ? 'disabled' : ''}/><span class="switch__track"></span></label>` +
            `</div>` +
            (speechOk
              ? `<div class="stack-xs" style="margin-top:6px;">` +
                  `<select class="select" data-set-voice aria-label="Voix">` +
                    `<option value="">Automatique (${settings.voiceLang === 'en-US' ? 'Anglais' : 'Français'})</option>` +
                    voices.map((v) => `<option value="${escapeHTML(v.voiceURI)}" ${settings.voiceURI === v.voiceURI ? 'selected' : ''}>${escapeHTML(v.name)} (${escapeHTML(v.lang)})</option>`).join('') +
                  `</select>` +
                  `<div class="row">` +
                    `<div class="segmented" style="flex:1;">` +
                      `<button type="button" class="segmented__btn${settings.voiceLang === 'fr-FR' ? ' is-active' : ''}" data-set-vlang="fr-FR">Français</button>` +
                      `<button type="button" class="segmented__btn${settings.voiceLang === 'en-US' ? ' is-active' : ''}" data-set-vlang="en-US">English</button>` +
                    `</div>` +
                    `<button type="button" class="btn btn--secondary btn--sm" data-test-voice>Tester</button>` +
                  `</div>` +
                `</div>`
              : `<div class="text-xs text-faint">Synthèse vocale indisponible sur cet appareil.</div>`) +
          `</div>` +
        `</div>` +
      `</div>`;
  } else if (section === 'comfort') {
    title = 'Confort';
    bodyHTML =
      `<div class="stack-md">` +
        `<div class="card">` +
          `<div class="option-row">` +
            `<div class="option-head">` +
              `<div><div class="option-label">Garder l’écran allumé</div><div class="text-xs text-muted">Évite la mise en veille pendant une partie</div></div>` +
              `<label class="switch"><input type="checkbox" data-set-bool="wakeLockEnabled" ${settings.wakeLockEnabled ? 'checked' : ''}/><span class="switch__track"></span></label>` +
            `</div>` +
          `</div>` +
          `<div class="option-row">` +
            `<div class="option-head">` +
              `<div><div class="option-label">Heatmap de précision (x, y)</div><div class="text-xs text-muted">Enregistre l’impact exact via la loupe sur mobile ou au clic sur PC (3 000 derniers/profil)</div></div>` +
              `<label class="switch"><input type="checkbox" data-set-bool="precisionHeatmapEnabled" ${precisionOn ? 'checked' : ''}/><span class="switch__track"></span></label>` +
            `</div>` +
          `</div>` +
        `</div>` +
        (!isStandalone
          ? `<div class="card stack-sm">` +
              `<div class="row" style="gap:6px;">${icon('smartphone', 16)} <span class="section-title" style="margin:0;">Installer en application</span></div>` +
              `<p class="text-xs text-muted">Ajoute Triple 20 sur ton écran d’accueil pour masquer la barre d’adresse et jouer hors ligne.</p>` +
              `<div class="pwa-step"><strong>Android (Chrome) :</strong><span class="text-muted">Menu <strong>⋮</strong> en haut à droite, puis <strong>Ajouter à l’écran d’accueil</strong>.</span></div>` +
              `<div class="pwa-step"><strong>iPhone / iPad (Safari) :</strong><span class="text-muted">Bouton <strong>Partager</strong> en bas, puis <strong>Sur l’écran d’accueil</strong>.</span></div>` +
            `</div>`
          : '') +
      `</div>`;
  } else if (section === 'data') {
    title = 'Données';
    bodyHTML =
      `<div class="card stack-sm">` +
        `<p class="text-xs text-muted">Profils, statistiques et historique restent stockés localement sur cet appareil.</p>` +
        `<div class="row">` +
          `<button type="button" class="btn btn--secondary" style="flex:1;" data-export>${icon('download', 16)} Exporter</button>` +
          `<button type="button" class="btn btn--secondary" style="flex:1;" data-import>${icon('upload', 16)} Importer</button>` +
          `<input type="file" id="import-file" accept=".json,application/json" hidden/>` +
        `</div>` +
        `<button type="button" class="btn btn--danger btn--sm btn--block" data-reset>${icon('trash', 15)} Réinitialiser toutes les données</button>` +
      `</div>`;
  }

  container.innerHTML =
    pageHeaderHTML({ title }) +
    `<div class="container container--narrow" style="padding-bottom:28px;">` +
      bodyHTML +
    `</div>`;

  container.oninput = (e) => {
    const rng = e.target.closest('[data-set-range="soundVolume"]');
    if (rng) {
      const lbl = container.querySelector('#set-vol-lbl');
      if (lbl) lbl.textContent = `${rng.value}%`;
      onChangeSettings?.({ soundVolume: Number(rng.value) / 100 }, { silentRender: true });
    }
  };

  container.onchange = (e) => {
    const boolEl = e.target.closest('[data-set-bool]');
    if (boolEl) {
      onChangeSettings?.({ [boolEl.dataset.setBool]: boolEl.checked });
      return;
    }
    const voiceSel = e.target.closest('[data-set-voice]');
    if (voiceSel) {
      onChangeSettings?.({ voiceURI: voiceSel.value });
      return;
    }
    if (e.target.id === 'import-file') {
      const file = e.target.files?.[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => onImport?.(String(reader.result || ''));
      reader.onerror = () => showToast('Impossible de lire ce fichier.', 'error');
      reader.readAsText(file);
      e.target.value = '';
    }
  };

  container.onclick = (e) => {
    if (e.target.closest('[data-nav="back"]')) {
      if (section) goSection(null);
      else onBack?.();
      return;
    }
    const secBtn = e.target.closest('[data-set-sec]');
    if (secBtn) { goSection(secBtn.dataset.setSec); return; }
    const tBtn = e.target.closest('[data-set-theme]');
    if (tBtn) { onChangeSettings?.({ theme: tBtn.dataset.setTheme }); return; }
    const bBtn = e.target.closest('[data-set-board]');
    if (bBtn) { onChangeSettings?.({ boardTheme: bBtn.dataset.setBoard }); return; }
    const vlBtn = e.target.closest('[data-set-vlang]');
    if (vlBtn) { onChangeSettings?.({ voiceLang: vlBtn.dataset.setVlang, voiceURI: '' }); return; }
    if (e.target.closest('[data-test-voice]')) { onTestVoice?.(); return; }
    if (e.target.closest('[data-export]')) { onExport?.(); return; }
    if (e.target.closest('[data-import]')) { container.querySelector('#import-file')?.click(); return; }
    if (e.target.closest('[data-reset]')) { onReset?.(); }
  };
}
