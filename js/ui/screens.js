/* ==========================================================================
   TRIPLE 20 — Écrans hors-jeu (Accueil, Modes, Setup, Profils, Paramètres)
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
  formatShortDate
} from '../core/stats.js';
import {
  escapeHTML,
  icon,
  getModeVisualSVG,
  getSchemaSVG,
  createTrendChartSVG
} from './visuals.js';
import {
  renderDistributionHTML,
  renderHeatmapBlockHTML,
  showToast
} from './overlays.js';

// État visuel éphémère de l'écran Setup (bulles d'aide & panneaux repliables)
const openHelpKeys = new Set();
let setupRulesOpen = false;
let setupAdvancedOpen = false;
let lastSetupModeId = null;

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
   1. ÉCRAN D'ACCUEIL
   ========================================================================== */
export function renderHomeScreen(container, {
  activeMatch = null,
  lastConfig = null,
  modes = [],
  profiles = [],
  onResume,
  onNewGame,
  onReplayLast,
  onProfiles,
  onSettings
}) {
  const activeMode = activeMatch ? modes.find((m) => m.id === activeMatch.match?.modeId) : null;
  const activeSub = activeMatch?.match
    ? `${activeMode?.name || activeMatch.match.modeName} · ${activeMatch.match.players.map((p) => p.name).join(', ')}`
    : '';

  const lastMode = lastConfig ? modes.find((m) => m.id === lastConfig.modeId && m.available) : null;
  const lastSub = lastMode
    ? `${lastMode.name} · ${(lastConfig.players || []).map((p) => p.name).join(', ')}`
    : '';

  const profilesSub = profiles.length > 0
    ? `${profiles.length} profil${profiles.length > 1 ? 's' : ''} · stats & historique`
    : 'Créer un profil & historique';

  container.innerHTML =
    `<div class="container container--narrow home-shell">` +
      `<div class="home-brand">` +
        `<img class="home-logo" src="./assets/icons/icon.svg" alt="Triple 20" width="84" height="84"/>` +
        `<h1>Triple 20</h1>` +
        `<p>Fléchettes traditionnelles · sans pub, sans limite</p>` +
      `</div>` +
      `<div class="home-actions">` +
        (activeMatch?.match && activeMode?.available
          ? `<button type="button" class="home-card home-card--resume" data-home-act="resume">` +
              `<span class="home-card__icon">${icon('play', 22)}</span>` +
              `<div style="min-width:0;"><div class="home-card__title">Reprendre la partie</div><div class="home-card__sub truncate">${escapeHTML(activeSub)}</div></div>` +
            `</button>`
          : '') +
        `<button type="button" class="home-card home-card--primary" data-home-act="new">` +
          `<span class="home-card__icon">${icon('target', 24)}</span>` +
          `<div><div class="home-card__title">Nouvelle partie</div><div class="home-card__sub">Choisir un mode et les joueurs</div></div>` +
        `</button>` +
        (lastMode && (lastConfig.players || []).length > 0
          ? `<button type="button" class="home-card" data-home-act="replay">` +
              `<span class="home-card__icon">${icon('replay', 20)}</span>` +
              `<div style="min-width:0;"><div class="home-card__title">Rejouer la dernière</div><div class="home-card__sub truncate">${escapeHTML(lastSub)}</div></div>` +
            `</button>`
          : '') +
        `<div class="home-grid">` +
          `<button type="button" class="home-card home-card--stack" data-home-act="profiles">` +
            `<span class="home-card__icon">${icon('stats', 20)}</span>` +
            `<div><div class="home-card__title">Profils & Stats</div><div class="home-card__sub">${escapeHTML(profilesSub)}</div></div>` +
          `</button>` +
          `<button type="button" class="home-card home-card--stack" data-home-act="settings">` +
            `<span class="home-card__icon">${icon('settings', 20)}</span>` +
            `<div><div class="home-card__title">Paramètres</div><div class="home-card__sub">Thèmes, son, voix & PWA</div></div>` +
          `</button>` +
        `</div>` +
      `</div>` +
    `</div>`;

  container.onclick = (e) => {
    const btn = e.target.closest('[data-home-act]');
    if (!btn) return;
    const act = btn.dataset.homeAct;
    if (act === 'resume') onResume?.();
    else if (act === 'new') onNewGame?.();
    else if (act === 'replay') onReplayLast?.();
    else if (act === 'profiles') onProfiles?.();
    else if (act === 'settings') onSettings?.();
  };
}

/* ==========================================================================
   2. CHOIX DU MODE DE JEU
   ========================================================================== */
export function renderModesScreen(container, {
  modes = [],
  categories = [],
  favorites = [],
  activeCategory = 'all',
  onSelectCategory,
  onToggleFavorite,
  onOpenRules,
  onSelectMode,
  onBack
}) {
  const favSet = new Set(favorites);
  const filtered = modes
    .filter((m) => activeCategory === 'all' || m.category === activeCategory)
    .sort((a, b) => {
      if (Boolean(a.available) !== Boolean(b.available)) return a.available ? -1 : 1;
      const af = favSet.has(a.id) ? 0 : 1;
      const bf = favSet.has(b.id) ? 0 : 1;
      return af - bf;
    });

  container.innerHTML =
    pageHeaderHTML({ title: 'Choisir un mode' }) +
    `<div class="container">` +
      `<div class="tabs" role="tablist">` +
        categories.map((cat) =>
          `<button type="button" role="tab" class="tab${activeCategory === cat.id ? ' is-active' : ''}" data-cat="${cat.id}" aria-selected="${activeCategory === cat.id}">${escapeHTML(cat.label)}</button>`
        ).join('') +
      `</div>` +
      `<div class="mode-grid">` +
        filtered.map((m) => {
          const isFav = favSet.has(m.id);
          const soon = !m.available;
          const playerTag = m.minPlayers === m.maxPlayers ? `${m.minPlayers} j.` : `${m.minPlayers}–${m.maxPlayers} j.`;
          return (
            `<article class="mode-card${soon ? ' is-soon' : ''}" data-mode-id="${escapeHTML(m.id)}" ${soon ? 'aria-disabled="true"' : 'tabindex="0"'}>` +
              `<div class="mode-card__visual">` +
                getModeVisualSVG(m.id) +
                `<div class="mode-card__tools">` +
                  (!soon
                    ? `<button type="button" class="mode-card__tool${isFav ? ' is-fav' : ''}" data-fav="${escapeHTML(m.id)}" aria-label="${isFav ? 'Retirer des favoris' : 'Ajouter aux favoris'}">${icon(isFav ? 'starFilled' : 'star', 14)}</button>`
                    : `<span></span>`) +
                  `<button type="button" class="mode-card__tool" data-rules="${escapeHTML(m.id)}" aria-label="Règles de ${escapeHTML(m.name)}">?</button>` +
                `</div>` +
              `</div>` +
              `<div class="mode-card__body">` +
                `<div class="mode-card__title">${escapeHTML(m.name)}</div>` +
                `<div class="mode-card__desc">${escapeHTML(m.shortDesc)}</div>` +
                `<div class="mode-card__meta">` +
                  (soon
                    ? `<span class="pill">Bientôt</span>`
                    : `<span class="pill">${playerTag}</span>` +
                      (m.supportsTeams ? `<span class="pill">Équipes</span>` : '') +
                      (m.duration ? `<span class="pill">${escapeHTML(m.duration)}</span>` : '')) +
                `</div>` +
              `</div>` +
            `</article>`
          );
        }).join('') +
      `</div>` +
    `</div>`;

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
    const card = e.target.closest('[data-mode-id]');
    if (card) {
      const m = modes.find((x) => x.id === card.dataset.modeId);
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
   3. PARAMÉTRAGE D'UNE PARTIE (SETUP ALLÉGÉ)
   ========================================================================== */
function isPresetActive(preset, opts) {
  if (!preset?.options) return false;
  return Object.entries(preset.options).every(([k, v]) => String(opts[k]) === String(v));
}

function renderOptionHelpHTML(opt, value) {
  if (!opt.help) return '';
  const schemaId = typeof opt.helpSchema === 'function' ? opt.helpSchema(value) : opt.helpSchema;
  const schemaSVG = schemaId ? getSchemaSVG(schemaId) : '';

  if (Array.isArray(opt.help)) {
    const items = opt.help.map((item) => {
      const isCurrent = item.value !== undefined && String(item.value) === String(value);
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

function renderOptionControlHTML(opt, value) {
  const isOpen = openHelpKeys.has(opt.key);
  let control = '';

  if (opt.type === 'segmented') {
    control =
      `<div class="segmented">` +
        (opt.choices || []).map((ch) => {
          const active = String(value) === String(ch.value);
          return `<button type="button" class="segmented__btn${active ? ' is-active' : ''}" data-opt-key="${opt.key}" data-opt-val="${escapeHTML(ch.value)}">${escapeHTML(ch.label)}</button>`;
        }).join('') +
      `</div>`;
  } else if (opt.type === 'number') {
    control = `<input type="number" class="input input--sm tabular" style="max-width:140px;" data-opt-num="${opt.key}" value="${escapeHTML(value)}" min="${opt.min ?? 1}" max="${opt.max ?? 9999}" step="${opt.step ?? 1}"/>`;
  } else if (opt.type === 'switch') {
    control = `<label class="switch"><input type="checkbox" data-opt-bool="${opt.key}" ${value ? 'checked' : ''}/><span class="switch__track"></span></label>`;
  }

  const helpHTML = isOpen ? renderOptionHelpHTML(opt, value) : '';
  const inlineControl = opt.type === 'switch' || opt.type === 'number';

  return (
    `<div class="option-row">` +
      `<div class="option-head">` +
        `<span class="option-label">` +
          `${escapeHTML(opt.label)}` +
          (opt.help ? `<button type="button" class="option-info-btn${isOpen ? ' is-open' : ''}" data-opt-help="${opt.key}" aria-label="En savoir plus">i</button>` : '') +
        `</span>` +
        (inlineControl ? control : '') +
      `</div>` +
      (!inlineControl ? control : '') +
      helpHTML +
    `</div>`
  );
}

export function renderSetupScreen(container, {
  mode,
  draft,
  profiles = [],
  onUpdateDraft,
  onOpenRules,
  onOpenBullOff,
  onCreateProfile,
  onStart,
  onBack
}) {
  if (!mode || !draft) return;

  if (lastSetupModeId !== mode.id) {
    openHelpKeys.clear();
    setupRulesOpen = false;
    setupAdvancedOpen = false;
    lastSetupModeId = mode.id;
  }

  const opts = draft.options || {};
  const presets = Array.isArray(mode.presets) ? mode.presets : [];
  const visibleSchema = (mode.optionSchema || []).filter((o) => !o.showIf || o.showIf(opts));
  const basicOpts = visibleSchema.filter((o) => !o.advanced);
  const advOpts = visibleSchema.filter((o) => o.advanced);
  const hasOptions = visibleSchema.length > 0;

  const roster = draft.players || [];
  const selectedProfileIds = new Set(roster.filter((p) => !p.isGuest && p.profileId).map((p) => p.profileId));
  const canUseTeams = Boolean(mode.supportsTeams && roster.length >= 2);
  const isTeams = Boolean(canUseTeams && draft.isTeams);
  const teamCount = Math.min(4, Math.max(2, Number(draft.teamCount) || 2));

  // Validation avant lancement
  let validationMsg = '';
  if (roster.length < (mode.minPlayers || 1)) {
    validationMsg = `Ajoute au moins ${mode.minPlayers} joueur${mode.minPlayers > 1 ? 's' : ''}.`;
  } else if (roster.length > (mode.maxPlayers || 8)) {
    validationMsg = `Maximum ${mode.maxPlayers} joueurs pour ce mode.`;
  } else if (isTeams) {
    const usedTeams = new Set(roster.map((p) => (typeof p.teamIndex === 'number' ? p.teamIndex : 0) % teamCount));
    if (usedTeams.size < 2) {
      validationMsg = 'Répartis les joueurs dans au moins 2 équipes.';
    }
  }

  // 1. Préréglages en 1 clic
  const presetsHTML = presets.length > 0
    ? `<div class="preset-row">` +
        presets.map((pr) => {
          const active = isPresetActive(pr, opts);
          return (
            `<button type="button" class="preset-btn${active ? ' is-active' : ''}" data-preset-id="${escapeHTML(pr.id)}">` +
              `<span class="preset-btn__title">${escapeHTML(pr.label)}</span>` +
              (pr.sub ? `<span class="preset-btn__sub">${escapeHTML(pr.sub)}</span>` : '') +
            `</button>`
          );
        }).join('') +
      `</div>`
    : '';

  // 2. Carte Règles repliée par défaut (résumé en une ligne + Personnaliser)
  const summaryLine = typeof mode.getOptionsSummary === 'function'
    ? mode.getOptionsSummary(opts)
    : mode.shortDesc;

  const optionsCardHTML = hasOptions
    ? `<div class="card">` +
        `<div class="rules-summary">` +
          `<div style="min-width:0;">` +
            `<div class="section-title" style="margin:0;">Règles</div>` +
            `<div class="rules-summary__line truncate">${escapeHTML(summaryLine)}</div>` +
          `</div>` +
          `<button type="button" class="btn btn--secondary btn--sm" data-toggle-rules>` +
            `${setupRulesOpen ? 'Masquer' : 'Personnaliser'} ${icon(setupRulesOpen ? 'chevronUp' : 'chevronDown', 15)}` +
          `</button>` +
        `</div>` +
        (setupRulesOpen
          ? `<div class="rules-panel">` +
              basicOpts.map((o) => renderOptionControlHTML(o, opts[o.key])).join('') +
              (advOpts.length > 0
                ? `<div class="accordion${setupAdvancedOpen ? ' is-open' : ''}">` +
                    `<button type="button" class="accordion__trigger" data-toggle-adv>Options avancées ${icon('chevronDown', 16)}</button>` +
                    `<div class="accordion__body">${advOpts.map((o) => renderOptionControlHTML(o, opts[o.key])).join('')}</div>` +
                  `</div>`
                : '') +
            `</div>`
          : '') +
      `</div>`
    : `<div class="text-xs text-muted text-center" style="padding:2px 0;">${escapeHTML(summaryLine)}</div>`;

  // 3. Bloc Joueurs en vedette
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
                `<div class="roster-item__name truncate">${escapeHTML(p.name)}${p.isGuest ? ' <span class="text-xs text-faint">(invité)</span>' : ''}</div>` +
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

  container.innerHTML =
    pageHeaderHTML({
      title: mode.name,
      rightHTML: `<button type="button" class="btn btn--secondary btn--sm" data-open-rules>${icon('book', 15)} Règles</button>`
    }) +
    `<div class="container setup-body">` +
      presetsHTML +
      optionsCardHTML +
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
    `</div>` +
    `<div class="sticky-footer">` +
      `<div class="sticky-footer__inner stack-xs">` +
        (validationMsg ? `<div class="text-xs text-center" style="color:var(--warning);font-weight:700;">${escapeHTML(validationMsg)}</div>` : '') +
        `<button type="button" class="btn btn--primary btn--lg btn--block" data-start ${validationMsg ? 'disabled' : ''}>${icon('play', 20)} Lancer la partie</button>` +
      `</div>` +
    `</div>`;

  function patchDraft(patch) {
    onUpdateDraft?.({ ...draft, ...patch });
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
    if (e.target.id === 'guest-form') {
      e.preventDefault();
      const input = container.querySelector('#guest-name');
      addGuest(input ? input.value : '');
    }
  };

  container.onchange = (e) => {
    const numEl = e.target.closest('[data-opt-num]');
    if (numEl) {
      const key = numEl.dataset.optNum;
      const opt = (mode.optionSchema || []).find((o) => o.key === key);
      let val = Math.round(Number(numEl.value) || opt?.min || 1);
      if (opt?.min !== undefined) val = Math.max(opt.min, val);
      if (opt?.max !== undefined) val = Math.min(opt.max, val);
      patchDraft({ options: { ...opts, [key]: val } });
      return;
    }
    const boolEl = e.target.closest('[data-opt-bool]');
    if (boolEl) {
      patchDraft({ options: { ...opts, [boolEl.dataset.optBool]: boolEl.checked } });
      return;
    }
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

    const presetBtn = e.target.closest('[data-preset-id]');
    if (presetBtn) {
      const preset = presets.find((pr) => pr.id === presetBtn.dataset.presetId);
      if (preset) {
        patchDraft({ options: { ...opts, ...(preset.options || {}) } });
      }
      return;
    }

    if (e.target.closest('[data-toggle-rules]')) {
      setupRulesOpen = !setupRulesOpen;
      renderSetupScreen(container, { mode, draft, profiles, onUpdateDraft, onOpenRules, onOpenBullOff, onCreateProfile, onStart, onBack });
      return;
    }

    const helpBtn = e.target.closest('[data-opt-help]');
    if (helpBtn) {
      const k = helpBtn.dataset.optHelp;
      if (openHelpKeys.has(k)) openHelpKeys.delete(k);
      else openHelpKeys.add(k);
      renderSetupScreen(container, { mode, draft, profiles, onUpdateDraft, onOpenRules, onOpenBullOff, onCreateProfile, onStart, onBack });
      return;
    }

    if (e.target.closest('[data-toggle-adv]')) {
      setupAdvancedOpen = !setupAdvancedOpen;
      renderSetupScreen(container, { mode, draft, profiles, onUpdateDraft, onOpenRules, onOpenBullOff, onCreateProfile, onStart, onBack });
      return;
    }

    const optBtn = e.target.closest('[data-opt-key]');
    if (optBtn) {
      const key = optBtn.dataset.optKey;
      const raw = optBtn.dataset.optVal;
      const opt = (mode.optionSchema || []).find((o) => o.key === key);
      const choice = opt?.choices?.find((c) => String(c.value) === raw);
      const val = choice ? choice.value : raw;
      patchDraft({ options: { ...opts, [key]: val } });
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
            const winner = (entry.rankings || []).find((r) => r.isWinner);
            const names = (entry.players || []).map((p) => p.name).join(', ');
            return (
              `<div class="history-item">` +
                `<div class="history-item__main" data-open-hist="${escapeHTML(entry.id)}">` +
                  `<div class="row">` +
                    `<strong class="text-sm truncate">${escapeHTML(entry.modeName)}</strong>` +
                    (entry.subtitle ? `<span class="text-xs text-faint truncate">${escapeHTML(entry.subtitle)}</span>` : '') +
                    (entry.recordStats === false ? `<span class="pill">Hors-stats</span>` : '') +
                  `</div>` +
                  `<div class="text-xs text-muted truncate" style="margin-top:2px;">` +
                    `${escapeHTML(formatShortDate(entry.finishedAt))} · ${escapeHTML(names)}` +
                    (winner && (entry.players || []).length > 1 ? ` · 🏆 ${escapeHTML(winner.name)}` : '') +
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
    const stats = activeMode ? computeProfileModeStats(history, activeProfile.id, activeMode.id, heatmapScope) : null;

    const statsPanelHTML = !stats
      ? `<div class="card empty-state text-sm">Aucune partie enregistrée en <strong>${escapeHTML(activeMode?.name || '')}</strong> pour ${escapeHTML(activeProfile.name)}.</div>`
      : `<div class="stack-md">` +
          `<div class="stats-grid">` +
            `<div class="stat-box"><span class="stat-box__val tabular">${stats.matchesPlayed}</span><span class="stat-box__label">Parties</span></div>` +
            `<div class="stat-box"><span class="stat-box__val tabular">${stats.wins}</span><span class="stat-box__label">Victoires</span></div>` +
            `<div class="stat-box"><span class="stat-box__val tabular">${stats.winRate}%</span><span class="stat-box__label">Taux victoire</span></div>` +
            `<div class="stat-box"><span class="stat-box__val tabular">${stats.totalDarts}</span><span class="stat-box__label">Fléchettes</span></div>` +
          `</div>` +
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
            `<div class="stack-xs">` +
              `<div class="text-xs fw-bold text-muted">Carte de chaleur</div>` +
              renderHeatmapBlockHTML(stats.heatmap.counts) +
            `</div>` +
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
          `<div class="tabs" style="margin-bottom:0;">` +
            orderedModes.map((m) =>
              `<button type="button" class="tab${activeMode?.id === m.id ? ' is-active' : ''}" data-sel-mode="${escapeHTML(m.id)}">${escapeHTML(m.name)}</button>`
            ).join('') +
          `</div>` +
        `</div>` +
        statsPanelHTML +
      `</div>`;
  }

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

  container.onclick = (e) => {
    if (e.target.closest('[data-nav="back"]')) { onBack?.(); return; }
    if (e.target.closest('[data-add-prof]')) { onAddProfile?.(); return; }

    const ptab = e.target.closest('[data-ptab]');
    if (ptab) { onChangeState?.({ activeTab: ptab.dataset.ptab }); return; }

    const selProf = e.target.closest('[data-sel-prof]');
    if (selProf) { onChangeState?.({ selectedProfileId: selProf.dataset.selProf, selectedModeId: null }); return; }

    const selMode = e.target.closest('[data-sel-mode]');
    if (selMode) { onChangeState?.({ selectedModeId: selMode.dataset.selMode }); return; }

    const hmScope = e.target.closest('[data-hm-scope]');
    if (hmScope) { onChangeState?.({ heatmapScope: hmScope.dataset.hmScope }); return; }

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
   5. PARAMÈTRES
   ========================================================================== */
export function renderSettingsScreen(container, {
  settings,
  onChangeSettings,
  onTestVoice,
  onExport,
  onImport,
  onReset,
  onBack
}) {
  const voices = getAvailableVoices();
  const hapticsOk = supportsHaptics();
  const speechOk = supportsSpeech();
  const volPct = Math.round((settings.soundVolume ?? 0.7) * 100);

  container.innerHTML =
    pageHeaderHTML({ title: 'Paramètres' }) +
    `<div class="container container--narrow stack-md" style="padding-bottom:28px;">` +

      `<div class="card stack-md">` +
        `<div class="section-title" style="margin:0;">Apparence</div>` +
        `<div class="stack-xs">` +
          `<span class="text-xs fw-bold text-muted">Thème d’interface</span>` +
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
          `<span class="text-xs fw-bold text-muted">Couleurs de la cible (indépendant)</span>` +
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
      `</div>` +

      `<div class="card">` +
        `<div class="section-title">Sons, voix & retours</div>` +
        `<div class="option-row">` +
          `<div class="option-head"><span class="option-label">Bruitages</span><label class="switch"><input type="checkbox" data-set-bool="soundEnabled" ${settings.soundEnabled ? 'checked' : ''}/><span class="switch__track"></span></label></div>` +
        `</div>` +
        `<div class="option-row">` +
          `<div class="option-head"><span class="option-label text-sm text-muted">Volume général</span><span class="text-xs fw-bold tabular" id="set-vol-lbl">${volPct}%</span></div>` +
          `<input type="range" class="range" min="0" max="100" step="5" value="${volPct}" data-set-range="soundVolume"/>` +
        `</div>` +
        `<div class="option-row">` +
          `<div class="option-head">` +
            `<div><div class="option-label">Vibrations (retour haptique)</div>${!hapticsOk ? '<div class="text-xs text-faint">Non supporté par ce navigateur (iOS/PC)</div>' : ''}</div>` +
            `<label class="switch"><input type="checkbox" data-set-bool="hapticsEnabled" ${settings.hapticsEnabled && hapticsOk ? 'checked' : ''} ${!hapticsOk ? 'disabled' : ''}/><span class="switch__track"></span></label>` +
          `</div>` +
        `</div>` +
        `<div class="option-row">` +
          `<div class="option-head"><span class="option-label">Animations non-bloquantes</span><label class="switch"><input type="checkbox" data-set-bool="animationsEnabled" ${settings.animationsEnabled ? 'checked' : ''}/><span class="switch__track"></span></label></div>` +
        `</div>` +
        `<div class="option-row">` +
          `<div class="option-head">` +
            `<div><div class="option-label">Annonce vocale des volées</div><div class="text-xs text-muted">À la validation du tour · coupée dès le clic suivant</div></div>` +
            `<label class="switch"><input type="checkbox" data-set-bool="voiceEnabled" ${settings.voiceEnabled && speechOk ? 'checked' : ''} ${!speechOk ? 'disabled' : ''}/><span class="switch__track"></span></label>` +
          `</div>` +
          (speechOk
            ? `<div class="stack-xs" style="margin-top:4px;">` +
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
        `<div class="option-row">` +
          `<div class="option-head">` +
            `<div><div class="option-label">Garder l’écran allumé</div><div class="text-xs text-muted">Évite la mise en veille pendant une partie</div></div>` +
            `<label class="switch"><input type="checkbox" data-set-bool="wakeLockEnabled" ${settings.wakeLockEnabled ? 'checked' : ''}/><span class="switch__track"></span></label>` +
          `</div>` +
        `</div>` +
      `</div>` +

      `<div class="card stack-sm">` +
        `<div class="section-title" style="margin:0;">Données & sauvegarde</div>` +
        `<p class="text-xs text-muted">Toutes tes données (profils, stats, historique) restent stockées localement sur cet appareil.</p>` +
        `<div class="row">` +
          `<button type="button" class="btn btn--secondary" style="flex:1;" data-export>${icon('download', 16)} Exporter</button>` +
          `<button type="button" class="btn btn--secondary" style="flex:1;" data-import>${icon('upload', 16)} Importer</button>` +
          `<input type="file" id="import-file" accept=".json,application/json" hidden/>` +
        `</div>` +
        `<button type="button" class="btn btn--danger btn--sm btn--block" data-reset>${icon('trash', 15)} Réinitialiser toutes les données</button>` +
      `</div>` +

      `<div class="card stack-sm">` +
        `<div class="row" style="gap:6px;">${icon('smartphone', 16)} <span class="section-title" style="margin:0;">Installer en application (plein écran)</span></div>` +
        `<p class="text-xs text-muted">Ajoute Triple 20 sur ton écran d’accueil pour masquer la barre d’adresse et jouer hors ligne.</p>` +
        `<div class="pwa-step"><strong>Android (Chrome) :</strong><span class="text-muted">Appuie sur le menu <strong>⋮</strong> en haut à droite, puis <strong>Ajouter à l’écran d’accueil</strong> (ou <em>Installer l’application</em>).</span></div>` +
        `<div class="pwa-step"><strong>iPhone / iPad (Safari) :</strong><span class="text-muted">Appuie sur le bouton <strong>Partager</strong> en bas, puis choisis <strong>Sur l’écran d’accueil</strong>.</span></div>` +
      `</div>` +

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
    if (e.target.closest('[data-nav="back"]')) { onBack?.(); return; }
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
