/* ==========================================================================
   TRIPLE 20 — Point d'entrée principal & Contrôleur d'application
   ========================================================================== */

import {
  UI_THEMES,
  PLAYER_COLORS,
  loadSettings,
  saveSettings,
  loadProfiles,
  createProfile,
  updateProfile,
  deleteProfile,
  loadFavorites,
  toggleFavorite,
  loadLastConfig,
  saveLastConfig,
  loadHistory,
  addHistoryEntry,
  deleteHistoryEntry,
  loadActiveMatch,
  clearActiveMatch,
  exportAllData,
  importAllData,
  resetAllData
} from './core/storage.js';

import {
  updateAudioSettings,
  playSound,
  vibrate,
  stopSpeech,
  speak,
  onVoicesChanged
} from './core/audio.js';

import {
  getMatch,
  canUndo,
  restoreMatch,
  clearMatch,
  getActiveActor,
  getActivePlayer,
  getLastTurnForActor,
  startNewMatch,
  recordDart,
  commitTurn,
  finishMatchEarly,
  undoLastAction,
  setPlayerInputMode,
  setPlayerCheckoutAssist,
  buildMatchSummary
} from './core/state.js';

import { isTrainingMode } from './core/training.js';

import { createDartboard } from './ui/dartboard.js';
import { createKeypad } from './ui/keypad.js';
import { escapeHTML, icon } from './ui/visuals.js';

import {
  setOverlayChangeListener,
  dismissTopOverlay,
  hasOpenOverlay,
  closeAllOverlays,
  showToast,
  openConfirmModal,
  openRulesModal,
  openGameDrawer,
  openQuickSettingsModal,
  openBullOffModal,
  openMatchStatsModal,
  openEndMatchModal,
  openRematchModal,
  openProfileModal
} from './ui/overlays.js';

import {
  renderHomeScreen,
  renderModesScreen,
  renderTrainingScreen,
  renderSetupScreen,
  renderProfilesScreen,
  renderSettingsScreen
} from './ui/screens.js';

import {
  MODE_CATEGORIES,
  getAllModes,
  getGameModes,
  getTrainingModes,
  getModeById
} from './modes/registry.js';

// Version de repli (la source de vérité est APP_VERSION dans sw.js)
const FALLBACK_VERSION = '2.4.1';
const LOUPE_HINT_KEY = 'triple20_loupe_hint_seen_v1';

const CHECKOUT_MODES = new Set(['x01', 'gotcha', 'game121', 'catch40', 'routine']);
const T20_VARIANTS = ['ring', 'sparks', 'shine', 'pulse'];
const SPARK_COLORS = ['#fef08a', '#fbbf24', '#f59e0b', '#ffffff', 'var(--accent)'];
const CONFETTI_COLORS = ['#fde047', '#fbbf24', '#f59e0b', '#ffffff', 'var(--accent)', 'var(--info)', 'var(--success)'];

/* ---------- État global UI ---------- */
let settings = loadSettings();
let currentScreen = 'home';
let modesCategory = 'all';
let trainingProfileId = null;
let setupOrigin = 'modes';
let setupDraft = null;
let setupTokenCounter = 0;
let settingsSection = null;
let profilesUI = {
  activeTab: 'profiles',
  selectedProfileId: null,
  selectedModeId: null,
  heatmapScope: 'all',
  heatmapMode: 'zones',
  precisionFocus: 'auto',
  targetFilter: null
};

let wakeLockSentinel = null;
let gameShell = null;
let lastT20Variant = null;

// État Service Worker / mises à jour
let appVersion = FALLBACK_VERSION;
let swRegistration = null;
let updateAvailable = false;
let autoActivatePending = false;
let isReloadingForSW = false;

// Garde d'historique pour le bouton / geste Retour Android
let historyGuardActive = false;
let historyPopPending = false;
let historyPopTimer = null;

const SCREENS = ['home', 'modes', 'training', 'setup', 'game', 'profiles', 'settings'];

function isPrecisionEnabled() {
  return settings.precisionHeatmapEnabled !== false;
}

function resetProfilesUI() {
  profilesUI = {
    activeTab: 'profiles',
    selectedProfileId: null,
    selectedModeId: null,
    heatmapScope: 'all',
    heatmapMode: 'zones',
    precisionFocus: 'auto',
    targetFilter: null
  };
}

function ensureTrainingScreen() {
  let el = document.getElementById('screen-training');
  if (el) return el;
  const modesEl = document.getElementById('screen-modes');
  const appEl = document.getElementById('app');
  if (!appEl) return null;
  el = document.createElement(modesEl ? modesEl.tagName.toLowerCase() : 'section');
  el.id = 'screen-training';
  el.className = modesEl ? modesEl.className.replace(/\bis-active\b/g, '').trim() : 'screen';
  el.hidden = true;
  if (modesEl && modesEl.parentNode) {
    modesEl.parentNode.insertBefore(el, modesEl.nextSibling);
  } else {
    appEl.appendChild(el);
  }
  return el;
}

function getScreenEl(name) {
  if (name === 'training') return ensureTrainingScreen();
  return document.getElementById(`screen-${name}`);
}

function hasSeenLoupeHint() {
  try {
    return window.localStorage.getItem(LOUPE_HINT_KEY) === '1';
  } catch {
    return false;
  }
}

function markLoupeHintSeen() {
  try {
    window.localStorage.setItem(LOUPE_HINT_KEY, '1');
  } catch { /* ignoré */ }
  if (gameShell?.loupeHintEl) {
    gameShell.loupeHintEl.classList.add('is-hidden');
  }
}

/* ---------- Bouton / geste Retour Android ---------- */
function isAtNavigationRoot() {
  return currentScreen === 'home' && !hasOpenOverlay();
}

function syncHistoryGuard() {
  if (typeof window.history?.pushState !== 'function') return;
  if (historyPopTimer) {
    window.clearTimeout(historyPopTimer);
    historyPopTimer = null;
  }

  const atRoot = isAtNavigationRoot();
  if (!atRoot && !historyGuardActive) {
    try {
      window.history.pushState({ t20: 'guard' }, '');
      historyGuardActive = true;
    } catch { /* ignoré */ }
  } else if (atRoot && historyGuardActive && !historyPopPending) {
    historyPopTimer = window.setTimeout(() => {
      historyPopTimer = null;
      if (isAtNavigationRoot() && historyGuardActive && !historyPopPending) {
        historyPopPending = true;
        try {
          window.history.back();
        } catch {
          historyPopPending = false;
          historyGuardActive = false;
        }
      }
    }, 0);
  }
}

function handlePopState() {
  if (historyPopPending) {
    historyPopPending = false;
    historyGuardActive = false;
    syncHistoryGuard();
    return;
  }

  historyGuardActive = false;

  if (hasOpenOverlay()) {
    dismissTopOverlay();
    syncHistoryGuard();
    return;
  }

  if (currentScreen === 'settings' && settingsSection !== null) {
    settingsSection = null;
    const el = getScreenEl('settings');
    if (el) el.scrollTop = 0;
    renderSettings();
    syncHistoryGuard();
    return;
  }

  if (currentScreen === 'setup') {
    navigate(setupOrigin === 'training' ? 'training' : 'modes');
    return;
  }

  if (
    currentScreen === 'modes' ||
    currentScreen === 'training' ||
    currentScreen === 'profiles' ||
    currentScreen === 'settings'
  ) {
    navigate('home');
    return;
  }

  if (currentScreen === 'game') {
    openInGameMenu();
    syncHistoryGuard();
  }
}

/* ---------- Thèmes, Audio & Wake Lock ---------- */
function applySettings(nextSettings) {
  settings = nextSettings;
  const root = document.documentElement;
  root.setAttribute('data-theme', settings.theme || 'carbon');
  root.setAttribute('data-board-theme', settings.boardTheme || 'official');

  const themeObj = UI_THEMES.find((t) => t.id === settings.theme) || UI_THEMES[0];
  const metaTheme = document.getElementById('meta-theme-color');
  if (metaTheme && themeObj) {
    metaTheme.setAttribute('content', themeObj.themeColor);
  }

  updateAudioSettings(settings);
  syncWakeLock();
}

function handleChangeSettings(patch, { silentRender = false } = {}) {
  const next = saveSettings(patch);
  applySettings(next);

  if (currentScreen === 'settings' && !silentRender) {
    renderCurrentScreen();
  } else if (currentScreen === 'game' && gameShell) {
    syncGameMuteButton();
  }
}

async function syncWakeLock() {
  const shouldLock = currentScreen === 'game' && Boolean(settings.wakeLockEnabled) && document.visibilityState === 'visible';
  if (!('wakeLock' in navigator)) return;

  if (shouldLock) {
    if (wakeLockSentinel) return;
    try {
      wakeLockSentinel = await navigator.wakeLock.request('screen');
      wakeLockSentinel.addEventListener('release', () => {
        wakeLockSentinel = null;
      });
    } catch {
      wakeLockSentinel = null;
    }
  } else if (wakeLockSentinel) {
    try {
      await wakeLockSentinel.release();
    } catch { /* ignoré */ }
    wakeLockSentinel = null;
  }
}

function isStandalonePWA() {
  return window.matchMedia?.('(display-mode: standalone)').matches || window.navigator.standalone === true;
}

function canUseFullscreen() {
  if (isStandalonePWA()) return false;
  const el = document.documentElement;
  return Boolean(el.requestFullscreen || el.webkitRequestFullscreen);
}

function isFullscreenActive() {
  return Boolean(document.fullscreenElement || document.webkitFullscreenElement);
}

async function toggleFullscreen() {
  const el = document.documentElement;
  try {
    if (isFullscreenActive()) {
      if (document.exitFullscreen) await document.exitFullscreen();
      else if (document.webkitExitFullscreen) document.webkitExitFullscreen();
    } else if (el.requestFullscreen) {
      await el.requestFullscreen();
    } else if (el.webkitRequestFullscreen) {
      el.webkitRequestFullscreen();
    }
  } catch {
    showToast('Plein écran indisponible sur ce navigateur.', 'error');
  }
}

/* ---------- Navigation ---------- */
function navigate(screenName, { scrollTop = true } = {}) {
  if (!SCREENS.includes(screenName)) return;

  if (currentScreen === 'game' && screenName !== 'game') {
    stopSpeech();
    unmountGameShell();
  }

  if (screenName === 'settings' && currentScreen !== 'settings') {
    settingsSection = null;
  }

  currentScreen = screenName;
  const appEl = document.getElementById('app');
  if (appEl) appEl.dataset.screen = screenName;

  for (const name of SCREENS) {
    const el = getScreenEl(name);
    if (!el) continue;
    const active = name === screenName;
    el.hidden = !active;
    el.classList.toggle('is-active', active);
    if (active && scrollTop) {
      el.scrollTop = 0;
    }
  }

  syncWakeLock();
  renderCurrentScreen();
  syncHistoryGuard();
}

function renderCurrentScreen() {
  switch (currentScreen) {
    case 'home':
      renderHome();
      break;
    case 'modes':
      renderModes();
      break;
    case 'training':
      renderTraining();
      break;
    case 'setup':
      renderSetup();
      break;
    case 'game':
      renderGame();
      break;
    case 'profiles':
      renderProfiles();
      break;
    case 'settings':
      renderSettings();
      break;
    default:
      break;
  }
}

/* ---------- Utilitaires profils ---------- */
function profileToRosterPlayer(prof, teamIndex = 0) {
  return {
    id: prof.id,
    profileId: prof.id,
    isGuest: false,
    name: prof.name,
    emoji: prof.emoji,
    color: prof.color,
    teamIndex,
    inputMode: prof.inputMode || 'board',
    checkoutAssist: prof.checkoutAssist !== false
  };
}

function getEffectiveTrainingProfile(profiles) {
  if (!profiles.length) return null;
  const found = profiles.find((p) => p.id === trainingProfileId);
  if (found) return found;

  const last = loadLastConfig();
  const lastProf = (last?.players || []).find((p) => !p.isGuest && p.profileId);
  if (lastProf) {
    const match = profiles.find((p) => p.id === lastProf.profileId);
    if (match) {
      trainingProfileId = match.id;
      return match;
    }
  }
  trainingProfileId = profiles[0].id;
  return profiles[0];
}

/* ---------- Écrans hors-jeu ---------- */
function renderHome() {
  const animateHero = Boolean(settings.animationsEnabled);

  renderHomeScreen(getScreenEl('home'), {
    activeMatch: loadActiveMatch(),
    lastConfig: loadLastConfig(),
    modes: getAllModes(),
    animateHero,
    appVersion,
    updateAvailable,
    onVersionClick: handleVersionClick,
    onResume: () => {
      const saved = loadActiveMatch();
      if (!saved?.match) {
        showToast('Aucune partie à reprendre.', 'error');
        renderHome();
        return;
      }
      const mode = getModeById(saved.match.modeId);
      if (!mode || !mode.available) {
        clearActiveMatch();
        showToast('Ce mode n’est pas disponible.', 'error');
        renderHome();
        return;
      }
      restoreMatch(saved);
      navigate('game');
    },
    onNewGame: () => navigate('modes'),
    onTraining: () => navigate('training'),
    onReplayLast: () => {
      const last = loadLastConfig();
      const mode = last ? getModeById(last.modeId) : null;
      if (!last || !mode || !mode.available || !Array.isArray(last.players) || last.players.length === 0) {
        navigate('modes');
        return;
      }
      const hydrated = hydratePlayersFromProfiles(last.players);
      const isSoloTrain = isTrainingMode(mode.id);
      launchMatch(mode, {
        players: isSoloTrain ? hydrated.slice(0, 1) : hydrated,
        options: last.options || {},
        isTeams: Boolean(!isSoloTrain && last.isTeams && mode.supportsTeams),
        teamCount: last.teamCount || 2,
        recordStats: last.recordStats !== false
      });
    },
    onProfiles: () => navigate('profiles'),
    onSettings: () => navigate('settings')
  });
}

function renderModes() {
  if (!MODE_CATEGORIES.some((c) => c.id === modesCategory)) {
    modesCategory = 'all';
  }

  renderModesScreen(getScreenEl('modes'), {
    modes: getGameModes(),
    categories: MODE_CATEGORIES,
    favorites: loadFavorites(),
    activeCategory: modesCategory,
    onSelectCategory: (cat) => {
      modesCategory = cat;
      renderModes();
    },
    onToggleFavorite: (modeId) => {
      toggleFavorite(modeId);
      renderModes();
    },
    onOpenRules: (modeId) => openRulesModal(getModeById(modeId)),
    onSelectMode: (modeId) => {
      const mode = getModeById(modeId);
      if (!mode || !mode.available) return;
      setupOrigin = 'modes';
      initSetupDraft(mode, { solo: false });
      navigate('setup');
    },
    onBack: () => navigate('home')
  });
}

function renderTraining() {
  const profiles = loadProfiles();
  const activeProfile = getEffectiveTrainingProfile(profiles);

  renderTrainingScreen(getScreenEl('training'), {
    modes: getTrainingModes(),
    profiles,
    history: loadHistory(),
    selectedProfileId: activeProfile?.id || null,
    onSelectProfile: (profileId) => {
      trainingProfileId = profileId;
      renderTraining();
    },
    onAddProfile: () => {
      openProfileModal({
        defaultColor: PLAYER_COLORS[profiles.length % PLAYER_COLORS.length],
        onSave: (data) => {
          const created = createProfile(data);
          trainingProfileId = created.id;
          showToast(`Profil ${created.name} créé.`, 'success');
          renderTraining();
        }
      });
    },
    onOpenRules: (modeId) => openRulesModal(getModeById(modeId)),
    onSelectMode: (modeId) => {
      const mode = getModeById(modeId);
      if (!mode || !mode.available) return;
      setupOrigin = 'training';
      initSetupDraft(mode, { solo: true });
      navigate('setup');
    },
    onBack: () => navigate('home')
  });
}

function initSetupDraft(mode, { solo = false } = {}) {
  const last = loadLastConfig();
  const profiles = loadProfiles();
  const isSoloTraining = Boolean(solo || isTrainingMode(mode.id));
  let players = [];

  if (isSoloTraining) {
    const activeProfile = getEffectiveTrainingProfile(profiles);
    if (activeProfile) {
      players = [profileToRosterPlayer(activeProfile, 0)];
    } else {
      players = [{
        id: 'guest_solo',
        profileId: null,
        isGuest: true,
        name: 'Solo',
        emoji: '🎯',
        color: PLAYER_COLORS[0],
        teamIndex: 0,
        inputMode: 'board',
        checkoutAssist: true
      }];
    }
  } else if (last && Array.isArray(last.players) && last.players.length > 0) {
    players = hydratePlayersFromProfiles(last.players).slice(0, mode.maxPlayers || 8);
  } else if (profiles.length > 0) {
    players = [profileToRosterPlayer(profiles[0], 0)];
  }

  const savedOptions = last && last.modeId === mode.id ? (last.options || {}) : {};
  setupDraft = {
    _token: ++setupTokenCounter,
    modeId: mode.id,
    isSoloTraining,
    options: { ...(mode.defaultOptions || {}), ...savedOptions },
    players,
    isTeams: Boolean(!isSoloTraining && mode.supportsTeams && last?.isTeams && players.length >= 2),
    teamCount: Math.min(4, Math.max(2, Number(last?.teamCount) || 2)),
    recordStats: true
  };
}

function renderSetup() {
  const mode = setupDraft ? getModeById(setupDraft.modeId) : null;
  if (!mode || !mode.available) {
    navigate(setupOrigin === 'training' ? 'training' : 'modes');
    return;
  }

  renderSetupScreen(getScreenEl('setup'), {
    mode,
    draft: setupDraft,
    profiles: loadProfiles(),
    onUpdateDraft: (nextDraft) => {
      setupDraft = nextDraft;
      if (setupDraft.isSoloTraining) {
        const soloPl = setupDraft.players?.[0];
        if (soloPl && !soloPl.isGuest && soloPl.profileId) {
          trainingProfileId = soloPl.profileId;
        }
      }
      renderSetup();
    },
    onOpenRules: (modeId) => openRulesModal(getModeById(modeId)),
    onOpenBullOff: () => handleSetupBullOff(mode),
    onCreateProfile: () => {
      const profiles = loadProfiles();
      openProfileModal({
        defaultColor: PLAYER_COLORS[profiles.length % PLAYER_COLORS.length],
        onSave: (data) => {
          const created = createProfile(data);
          if (setupDraft.isSoloTraining) {
            setupDraft.players = [profileToRosterPlayer(created, 0)];
            trainingProfileId = created.id;
          } else {
            const max = mode.maxPlayers || 8;
            if (setupDraft.players.length < max) {
              setupDraft.players.push(profileToRosterPlayer(created, setupDraft.players.length % (setupDraft.teamCount || 2)));
            }
          }
          showToast(`Profil ${created.name} créé.`, 'success');
          renderSetup();
        }
      });
    },
    onStart: () => {
      launchMatch(mode, {
        players: setupDraft.isSoloTraining ? setupDraft.players.slice(0, 1) : setupDraft.players,
        options: setupDraft.options,
        isTeams: setupDraft.isSoloTraining ? false : setupDraft.isTeams,
        teamCount: setupDraft.teamCount,
        recordStats: setupDraft.recordStats
      });
    },
    onBack: () => navigate(setupOrigin === 'training' ? 'training' : 'modes')
  });
}

function handleSetupBullOff(mode) {
  if (!setupDraft || setupDraft.players.length < 2) return;
  const isTeams = Boolean(mode.supportsTeams && setupDraft.isTeams);
  const teamCount = Math.min(4, Math.max(2, Number(setupDraft.teamCount) || 2));

  if (isTeams) {
    const groups = new Map();
    setupDraft.players.forEach((p, idx) => {
      const tIdx = (typeof p.teamIndex === 'number' ? p.teamIndex : idx) % teamCount;
      if (!groups.has(tIdx)) groups.set(tIdx, []);
      groups.get(tIdx).push(p);
    });
    const sortedKeys = Array.from(groups.keys()).sort((a, b) => a - b);
    if (sortedKeys.length < 2) {
      showToast('Répartis les joueurs dans au moins 2 équipes.', 'error');
      return;
    }
    const entries = sortedKeys.map((tIdx) => {
      const members = groups.get(tIdx);
      return {
        id: String(tIdx),
        name: `Équipe ${tIdx + 1}`,
        sub: members.map((m) => m.name).join(', '),
        emoji: '🎯',
        color: PLAYER_COLORS[tIdx % PLAYER_COLORS.length]
      };
    });
    openBullOffModal({
      entries,
      subtitle: 'Un joueur par équipe lance 1 flèche. Clique sur les équipes de la plus proche à la plus loin du centre.',
      onConfirm: (orderedKeys) => {
        const rankMap = new Map(orderedKeys.map((k, newIdx) => [Number(k), newIdx]));
        const remapped = setupDraft.players.map((p, idx) => {
          const oldIdx = (typeof p.teamIndex === 'number' ? p.teamIndex : idx) % teamCount;
          return { ...p, teamIndex: rankMap.has(oldIdx) ? rankMap.get(oldIdx) : oldIdx };
        });
        setupDraft = { ...setupDraft, players: remapped };
        showToast('Ordre des équipes mis à jour.', 'success');
        renderSetup();
      }
    });
    return;
  }

  openBullOffModal({
    entries: setupDraft.players.map((p) => ({ id: p.id, name: p.name, emoji: p.emoji, color: p.color })),
    onConfirm: (orderedIds) => {
      const byId = new Map(setupDraft.players.map((p) => [p.id, p]));
      const nextPlayers = orderedIds.map((id) => byId.get(id)).filter(Boolean);
      setupDraft = { ...setupDraft, players: nextPlayers };
      showToast('Ordre de passage mis à jour.', 'success');
      renderSetup();
    }
  });
}

function renderProfiles() {
  const profiles = loadProfiles();
  const history = loadHistory();

  renderProfilesScreen(getScreenEl('profiles'), {
    profiles,
    history,
    modes: getAllModes(),
    activeTab: profilesUI.activeTab,
    selectedProfileId: profilesUI.selectedProfileId,
    selectedModeId: profilesUI.selectedModeId,
    heatmapScope: profilesUI.heatmapScope,
    heatmapMode: profilesUI.heatmapMode,
    precisionFocus: profilesUI.precisionFocus,
    targetFilter: profilesUI.targetFilter,
    precisionEnabled: isPrecisionEnabled(),
    onChangeState: (patch) => {
      profilesUI = { ...profilesUI, ...patch };
      renderProfiles();
    },
    onAddProfile: () => {
      openProfileModal({
        defaultColor: PLAYER_COLORS[profiles.length % PLAYER_COLORS.length],
        onSave: (data) => {
          const created = createProfile(data);
          profilesUI = {
            ...profilesUI,
            activeTab: 'profiles',
            selectedProfileId: created.id,
            selectedModeId: null,
            precisionFocus: 'auto',
            targetFilter: null
          };
          showToast(`Profil ${created.name} créé.`, 'success');
          renderProfiles();
        }
      });
    },
    onEditProfile: (profileId) => {
      const target = profiles.find((p) => p.id === profileId);
      if (!target) return;
      openProfileModal({
        profile: target,
        onSave: (data) => {
          updateProfile(profileId, data);
          showToast('Profil mis à jour.', 'success');
          renderProfiles();
        }
      });
    },
    onDeleteProfile: (profileId) => {
      const target = profiles.find((p) => p.id === profileId);
      if (!target) return;
      openConfirmModal({
        title: `Supprimer ${target.name} ?`,
        message: 'Le profil sera supprimé. Les parties déjà enregistrées resteront visibles dans l’historique.',
        confirmLabel: 'Supprimer',
        danger: true,
        onConfirm: () => {
          deleteProfile(profileId);
          if (profilesUI.selectedProfileId === profileId) {
            profilesUI.selectedProfileId = null;
            profilesUI.precisionFocus = 'auto';
            profilesUI.targetFilter = null;
          }
          if (trainingProfileId === profileId) {
            trainingProfileId = null;
          }
          showToast('Profil supprimé.', 'info');
          renderProfiles();
        }
      });
    },
    onOpenHistoryEntry: (matchId) => {
      const entry = history.find((h) => h.id === matchId);
      if (!entry) return;
      openMatchStatsModal({
        summary: entry,
        mode: getModeById(entry.modeId),
        title: isTrainingMode(entry.modeId) ? 'Détails de la séance' : 'Détails de la partie',
        isLive: false,
        precisionEnabled: isPrecisionEnabled()
      });
    },
    onDeleteHistoryEntry: (matchId) => {
      openConfirmModal({
        title: 'Supprimer cette partie ?',
        message: 'Elle sera retirée de l’historique et tes statistiques seront recalculées automatiquement.',
        confirmLabel: 'Supprimer',
        danger: true,
        onConfirm: () => {
          deleteHistoryEntry(matchId);
          showToast('Partie supprimée.', 'info');
          renderProfiles();
        }
      });
    },
    onBack: () => navigate('home')
  });
}

function renderSettings() {
  renderSettingsScreen(getScreenEl('settings'), {
    settings,
    activeSection: settingsSection,
    isStandalone: isStandalonePWA(),
    onSelectSection: (section) => {
      settingsSection = section;
      const el = getScreenEl('settings');
      if (el) el.scrollTop = 0;
      renderSettings();
    },
    onChangeSettings: handleChangeSettings,
    onTestVoice: () => {
      const sample = settings.voiceLang === 'en-US'
        ? 'One hundred and eighty!'
        : '85 points, il reste 416';
      speak(sample, { force: true });
    },
    onExport: () => {
      try {
        const payload = exportAllData();
        const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const dateStr = new Date().toISOString().slice(0, 10);
        const link = document.createElement('a');
        link.href = url;
        link.download = `triple-20-sauvegarde-${dateStr}.json`;
        document.body.appendChild(link);
        link.click();
        link.remove();
        URL.revokeObjectURL(url);
        showToast('Sauvegarde exportée.', 'success');
      } catch {
        showToast('Impossible d’exporter les données.', 'error');
      }
    },
    onImport: (rawText) => {
      openConfirmModal({
        title: 'Importer cette sauvegarde ?',
        message: 'Tes profils, statistiques, historique et réglages actuels seront remplacés par ceux du fichier.',
        confirmLabel: 'Importer',
        onConfirm: () => {
          const res = importAllData(rawText);
          if (!res.ok) {
            showToast(res.error || 'Import impossible.', 'error');
            return;
          }
          clearMatch();
          applySettings(loadSettings());
          trainingProfileId = null;
          resetProfilesUI();
          showToast('Données importées avec succès !', 'success');
          renderSettings();
        }
      });
    },
    onReset: () => {
      openConfirmModal({
        title: 'Tout réinitialiser ?',
        message: 'Tous les profils, statistiques, favoris, réglages et l’historique seront définitivement effacés de cet appareil.',
        confirmLabel: 'Tout effacer',
        danger: true,
        onConfirm: () => {
          stopSpeech();
          resetAllData();
          clearMatch();
          applySettings(loadSettings());
          setupDraft = null;
          settingsSection = null;
          trainingProfileId = null;
          resetProfilesUI();
          showToast('Application réinitialisée.', 'info');
          navigate('home');
        }
      });
    },
    onBack: () => navigate('home')
  });
}

/* ---------- Lancement & Rejouer ---------- */
function hydratePlayersFromProfiles(players) {
  const profiles = loadProfiles();
  const byId = new Map(profiles.map((p) => [p.id, p]));
  return (players || []).map((p, idx) => {
    if (!p.isGuest && p.profileId && byId.has(p.profileId)) {
      return profileToRosterPlayer(byId.get(p.profileId), typeof p.teamIndex === 'number' ? p.teamIndex : idx);
    }
    return {
      id: p.id || `guest_${idx}`,
      profileId: null,
      isGuest: true,
      name: p.name || `Joueur ${idx + 1}`,
      emoji: p.emoji || '🎯',
      color: p.color || PLAYER_COLORS[idx % PLAYER_COLORS.length],
      teamIndex: typeof p.teamIndex === 'number' ? p.teamIndex : idx,
      inputMode: p.inputMode === 'keypad' ? 'keypad' : 'board',
      checkoutAssist: p.checkoutAssist !== false
    };
  });
}

function launchMatch(mode, config) {
  stopSpeech();
  closeAllOverlays();

  const teamCount = Math.min(4, Math.max(2, Number(config.teamCount) || 2));
  saveLastConfig({
    modeId: mode.id,
    options: { ...(config.options || {}) },
    players: (config.players || []).map((p) => ({
      id: p.id,
      profileId: p.isGuest ? null : p.profileId,
      isGuest: Boolean(p.isGuest),
      name: p.name,
      emoji: p.emoji,
      color: p.color,
      teamIndex: p.teamIndex,
      inputMode: p.inputMode,
      checkoutAssist: p.checkoutAssist
    })),
    isTeams: Boolean(config.isTeams && mode.supportsTeams),
    teamCount,
    recordStats: config.recordStats !== false
  });

  startNewMatch(mode, {
    players: config.players,
    options: config.options,
    isTeams: config.isTeams,
    teamCount,
    recordStats: config.recordStats !== false
  });

  if (currentScreen === 'game') {
    unmountGameShell();
    renderGame();
    syncHistoryGuard();
  } else {
    navigate('game');
  }
}

/* ---------- Écran de jeu (montage persistant, zéro scintillement) ---------- */
function mountGameShell() {
  if (gameShell) return;
  const container = getScreenEl('game');
  container.innerHTML =
    `<div class="game-layout">` +
      `<header class="game-topbar">` +
        `<button type="button" class="icon-btn icon-btn--ghost" data-g-act="menu" aria-label="Menu">${icon('menu', 22)}</button>` +
        `<div class="game-topbar__center">` +
          `<div class="game-topbar__title truncate" id="g-title"></div>` +
          `<div class="game-topbar__sub truncate" id="g-sub"></div>` +
        `</div>` +
        `<div class="row" style="gap:4px;">` +
          `<button type="button" class="icon-btn icon-btn--ghost is-hidden" id="g-finish-btn" data-g-act="finish" aria-label="Terminer la session">${icon('flag', 19)}</button>` +
          `<button type="button" class="icon-btn icon-btn--ghost" data-g-act="stats" aria-label="Statistiques du match">${icon('stats', 20)}</button>` +
          `<button type="button" class="icon-btn icon-btn--ghost" id="g-mute-btn" data-g-act="mute" aria-label="Son"></button>` +
        `</div>` +
      `</header>` +
      `<section class="game-hud" id="g-hud" aria-label="Scores"></section>` +
      `<main class="game-stage" id="g-stage">` +
        `<div class="loupe-hint${hasSeenLoupeHint() ? ' is-hidden' : ''}" id="g-loupe-hint">Maintiens pour zoomer</div>` +
        `<div class="volley-banner is-hidden" id="g-banner" aria-live="polite"></div>` +
        `<div class="fx-layer" id="g-fx" aria-hidden="true"></div>` +
      `</main>` +
      `<footer class="game-dock">` +
        `<div class="volley-row">` +
          `<div class="dart-slot" id="g-slot-0">•</div>` +
          `<div class="dart-slot" id="g-slot-1">•</div>` +
          `<div class="dart-slot" id="g-slot-2">•</div>` +
          `<div class="volley-total tabular" id="g-volley-total">—</div>` +
          `<button type="button" class="icon-btn" id="g-swap-btn" data-g-act="swap" aria-label="Changer de mode de saisie"></button>` +
        `</div>` +
        `<div class="dock-actions">` +
          `<button type="button" class="btn btn--secondary btn-undo" id="g-undo-btn" data-g-act="undo">${icon('undo', 18)} Retour</button>` +
          `<button type="button" class="btn btn--secondary btn-next" id="g-next-btn" data-g-act="next" disabled>Valider</button>` +
        `</div>` +
      `</footer>` +
    `</div>`;

  const stage = container.querySelector('#g-stage');
  const loupeHintEl = container.querySelector('#g-loupe-hint');
  const bannerEl = container.querySelector('#g-banner');
  const fxLayer = container.querySelector('#g-fx');

  const dartboard = createDartboard({
    container: stage,
    onInteractionStart: () => stopSpeech(),
    onLoupeUsed: markLoupeHintSeen,
    onDart: handleDartInput
  });

  const keypad = createKeypad({
    container: stage,
    onInteractionStart: () => stopSpeech(),
    onDart: handleDartInput
  });

  stage.append(loupeHintEl, bannerEl, fxLayer);

  container.onclick = (e) => {
    const btn = e.target.closest('[data-g-act]');
    if (!btn || btn.disabled) return;
    const act = btn.dataset.gAct;
    if (act === 'menu') openInGameMenu();
    else if (act === 'stats') openLiveStats();
    else if (act === 'mute') handleChangeSettings({ soundEnabled: !settings.soundEnabled });
    else if (act === 'finish') handleFinishEarly();
    else if (act === 'swap') handleSwapInputMode();
    else if (act === 'undo') handleUndo();
    else if (act === 'next') handleNextTurn();
  };

  gameShell = {
    container,
    titleEl: container.querySelector('#g-title'),
    subEl: container.querySelector('#g-sub'),
    finishBtn: container.querySelector('#g-finish-btn'),
    muteBtn: container.querySelector('#g-mute-btn'),
    hudEl: container.querySelector('#g-hud'),
    loupeHintEl,
    bannerEl,
    fxLayer,
    fxTimer: null,
    pendingCardFx: null,
    slots: [
      container.querySelector('#g-slot-0'),
      container.querySelector('#g-slot-1'),
      container.querySelector('#g-slot-2')
    ],
    volleyTotalEl: container.querySelector('#g-volley-total'),
    swapBtn: container.querySelector('#g-swap-btn'),
    undoBtn: container.querySelector('#g-undo-btn'),
    nextBtn: container.querySelector('#g-next-btn'),
    dartboard,
    keypad,
    lastPlayerId: null,
    skipNextSwitch: false
  };
}

function clearFxLayer() {
  if (!gameShell) return;
  if (gameShell.fxTimer) {
    window.clearTimeout(gameShell.fxTimer);
    gameShell.fxTimer = null;
  }
  gameShell.fxLayer.innerHTML = '';
}

function unmountGameShell() {
  if (!gameShell) return;
  clearFxLayer();
  gameShell.dartboard.destroy();
  gameShell.keypad.destroy();
  gameShell.container.onclick = null;
  gameShell.container.innerHTML = '';
  gameShell = null;
}

function syncGameMuteButton() {
  if (!gameShell) return;
  const on = Boolean(settings.soundEnabled && settings.soundVolume > 0);
  gameShell.muteBtn.innerHTML = icon(on ? 'volumeOn' : 'volumeOff', 20);
  gameShell.muteBtn.setAttribute('aria-label', on ? 'Couper le son' : 'Activer le son');
}

function triggerFx(fx) {
  if (!gameShell || !settings.animationsEnabled || !fx?.text) return;
  clearFxLayer();
  const layer = gameShell.fxLayer;
  const badge = document.createElement('div');
  badge.className = `fx-pop${fx.variant ? ` fx-pop--${fx.variant}` : ''}`;
  badge.textContent = fx.text;
  void layer.offsetWidth;
  layer.appendChild(badge);
  const ttl = fx.variant === 'big' ? 1050 : 780;
  gameShell.fxTimer = window.setTimeout(clearFxLayer, ttl);
}

function pickT20Variant() {
  const pool = T20_VARIANTS.filter((v) => v !== lastT20Variant);
  const chosen = pool[Math.floor(Math.random() * pool.length)] || 'ring';
  lastT20Variant = chosen;
  return chosen;
}

function appendRing(burst, extraClasses = '') {
  const ring = document.createElement('span');
  ring.className = `fx-ring${extraClasses ? ` ${extraClasses}` : ''}`;
  burst.appendChild(ring);
}

function appendSparks(burst, count, { minDist, maxDist, minDur, maxDur, colors, confetti = false }) {
  for (let i = 0; i < count; i++) {
    const spark = document.createElement('span');
    spark.className = confetti ? 'fx-spark fx-spark--confetti' : 'fx-spark';
    const baseAngle = (i / count) * Math.PI * 2;
    const jitter = (Math.random() - 0.5) * (Math.PI / Math.max(4, count * 0.6));
    const angle = baseAngle + jitter;
    const dist = minDist + Math.random() * (maxDist - minDist);
    const dx = Math.cos(angle) * dist;
    const dy = Math.sin(angle) * dist + (confetti ? 14 : 0);
    const dur = Math.round(minDur + Math.random() * (maxDur - minDur));
    const delay = Math.round(Math.random() * (confetti ? 90 : 45));
    const color = colors[Math.floor(Math.random() * colors.length)];

    spark.style.setProperty('--sx', `${dx.toFixed(1)}px`);
    spark.style.setProperty('--sy', `${dy.toFixed(1)}px`);
    spark.style.setProperty('--sdur', `${dur}ms`);
    spark.style.setProperty('--sdelay', `${delay}ms`);
    spark.style.setProperty('--scolor', color);
    if (confetti) {
      const spin = Math.round((Math.random() > 0.5 ? 1 : -1) * (160 + Math.random() * 260));
      spark.style.setProperty('--sspin', `${spin}deg`);
    } else {
      const rotDeg = (angle * 180) / Math.PI + 90;
      spark.style.setProperty('--srot', `${rotDeg.toFixed(1)}deg`);
    }
    burst.appendChild(spark);
  }
}

function triggerT20Fx({ tier, variant, text }) {
  if (!gameShell || !settings.animationsEnabled) return;
  clearFxLayer();

  const layer = gameShell.fxLayer;
  const boardVisible = !gameShell.dartboard.element.classList.contains('is-hidden');

  if (boardVisible) {
    gameShell.dartboard.flashZone('T20', tier);
  }

  const burst = document.createElement('div');
  burst.className = 'fx-burst';
  const layerRect = layer.getBoundingClientRect();
  const pt = boardVisible ? gameShell.dartboard.getZoneClientPoint('T20') : null;

  if (pt && layerRect.width > 0 && layerRect.height > 0) {
    burst.style.setProperty('--fx-x', `${Math.round(pt.x - layerRect.left)}px`);
    burst.style.setProperty('--fx-y', `${Math.round(pt.y - layerRect.top)}px`);
  } else {
    burst.style.setProperty('--fx-x', '50%');
    burst.style.setProperty('--fx-y', '42%');
  }

  let badgeClass = 'fx-pop fx-pop--t20';
  let ttl = 920;

  if (tier >= 3) {
    appendRing(burst, 'fx-ring--big');
    appendRing(burst, 'fx-ring--big fx-ring--delay fx-ring--accent');
    appendSparks(burst, 16, { minDist: 46, maxDist: 108, minDur: 540, maxDur: 780, colors: SPARK_COLORS });
    appendSparks(burst, 18, { minDist: 54, maxDist: 128, minDur: 680, maxDur: 980, colors: CONFETTI_COLORS, confetti: true });
    badgeClass = 'fx-pop fx-pop--t20-max';
    ttl = 1150;
  } else if (tier === 2) {
    appendRing(burst, 'fx-ring--big');
    appendRing(burst, 'fx-ring--delay fx-ring--accent');
    appendSparks(burst, 14, { minDist: 38, maxDist: 88, minDur: 480, maxDur: 700, colors: SPARK_COLORS });
    badgeClass = 'fx-pop fx-pop--t20-double';
    ttl = 1020;
  } else if (variant === 'ring') {
    appendRing(burst);
    appendRing(burst, 'fx-ring--delay fx-ring--accent');
  } else if (variant === 'sparks') {
    appendSparks(burst, 12, { minDist: 34, maxDist: 78, minDur: 460, maxDur: 660, colors: SPARK_COLORS });
  } else if (variant === 'shine') {
    appendRing(burst, 'fx-ring--accent');
    badgeClass = 'fx-pop fx-pop--t20 fx-pop--shine';
  } else {
    // 'pulse'
    appendRing(burst);
  }

  const badge = document.createElement('div');
  badge.className = badgeClass;
  badge.textContent = text;

  void layer.offsetWidth;
  if (burst.childElementCount > 0) {
    layer.appendChild(burst);
  }
  layer.appendChild(badge);
  gameShell.fxTimer = window.setTimeout(clearFxLayer, ttl);
}

function formatSlotDisplay(lbl) {
  const s = String(lbl || '•');
  return /^S\d+$/.test(s) ? s.slice(1) : s;
}

function renderGame() {
  const match = getMatch();
  const mode = match ? getModeById(match.modeId) : null;
  if (!match || !mode) {
    navigate('home');
    return;
  }

  mountGameShell();

  const activeActor = getActiveActor(match);
  const activePlayer = getActivePlayer(match);
  if (!activeActor || !activePlayer) return;

  const isSwitching = Boolean(
    settings.animationsEnabled &&
    !gameShell.skipNextSwitch &&
    gameShell.lastPlayerId !== null &&
    gameShell.lastPlayerId !== activePlayer.id
  );
  gameShell.skipNextSwitch = false;

  const cardFx = gameShell.pendingCardFx;
  gameShell.pendingCardFx = null;
  const cardAnimCls = !settings.animationsEnabled
    ? ''
    : cardFx === 'max'
      ? ' is-t20-max'
      : cardFx === 'pulse'
        ? ' is-t20-pulse'
        : isSwitching
          ? ' is-switching'
          : '';

  // Barre supérieure
  gameShell.titleEl.textContent = mode.name;
  gameShell.subEl.textContent = mode.getSubtitle(match) || '';
  gameShell.finishBtn.classList.toggle('is-hidden', !mode.allowEarlyFinish);
  syncGameMuteButton();

  // HUD des scores
  const activeDisplay = mode.getActorDisplay(match, activeActor) || { score: '—', meta: '' };
  const lastTurn = getLastTurnForActor(activeActor.id, match);
  const metaParts = [];
  if (activeActor.isTeam) {
    metaParts.push(`${activePlayer.emoji} ${activePlayer.name}`);
  }
  if (activeDisplay.meta) metaParts.push(activeDisplay.meta);
  if (lastTurn && match.modeId !== 'freePlay') {
    metaParts.push(`Dern. ${lastTurn.totalLabel}`);
  }

  const checkoutHTML = Array.isArray(activeDisplay.checkout) && activeDisplay.checkout.length > 0
    ? `<div class="checkout-bar">` +
        activeDisplay.checkout.map((c) => `<span class="checkout-chip tabular">${escapeHTML(c)}</span>`).join('') +
      `</div>`
    : '';

  const activeCardHTML =
    `<div class="active-card${cardAnimCls}" style="--player-color:${escapeHTML(activeActor.color)};">` +
      `<div class="active-card__left">` +
        `<span class="avatar" style="--player-color:${escapeHTML(activePlayer.color)}">${escapeHTML(activePlayer.emoji)}</span>` +
        `<div style="min-width:0;">` +
          `<div class="active-card__name truncate">${escapeHTML(activeActor.name)}</div>` +
          `<div class="active-card__meta truncate tabular">${escapeHTML(metaParts.join(' · '))}</div>` +
          checkoutHTML +
        `</div>` +
      `</div>` +
      `<div class="active-card__right">` +
        `<div class="active-card__score tabular">${escapeHTML(activeDisplay.score)}</div>` +
      `</div>` +
    `</div>`;

  let opponentsHTML = '';
  if (match.actors.length > 1) {
    const pills = [];
    for (let offset = 1; offset < match.actors.length; offset++) {
      const opp = match.actors[(match.activeActorIndex + offset) % match.actors.length];
      const d = mode.getActorDisplay(match, opp) || { score: '—' };
      pills.push(
        `<div class="opp-pill" style="--player-color:${escapeHTML(opp.color)};">` +
          `<span class="opp-pill__name truncate">${escapeHTML(opp.emoji)} ${escapeHTML(opp.shortName || opp.name)}</span>` +
          `<span class="opp-pill__score tabular">${escapeHTML(d.score)}</span>` +
        `</div>`
      );
    }
    opponentsHTML = `<div class="opponents-strip">${pills.join('')}</div>`;
  }

  const extraHudHTML = typeof mode.renderExtraHud === 'function' ? (mode.renderExtraHud(match) || '') : '';
  gameShell.hudEl.innerHTML = activeCardHTML + opponentsHTML + extraHudHTML;

  // Volée en cours & surbrillance évolutive (×1, ×2, ×3)
  const darts = match.turn.darts || [];
  const hitCounts = {};
  for (const d of darts) {
    hitCounts[d.code] = (hitCounts[d.code] || 0) + 1;
  }

  for (let i = 0; i < 3; i++) {
    const slot = gameShell.slots[i];
    const d = darts[i];
    if (d) {
      let cls = 'dart-slot is-filled';
      if (d.slotClass) {
        cls += ` ${d.slotClass}`;
      } else if (d.ring === 'double') cls += ' is-double';
      else if (d.ring === 'triple') cls += ' is-triple';
      else if (d.ring === 'bull' || d.ring === 'bullseye') cls += ' is-bull';
      else if (d.ring === 'miss') cls += ' is-miss';
      slot.className = cls;
      slot.textContent = formatSlotDisplay(d.slotLabel || d.label || d.code);
    } else {
      const isCurrent = !match.turn.locked && i === darts.length;
      slot.className = `dart-slot${isCurrent ? ' is-current' : ''}`;
      slot.textContent = '•';
    }
  }

  const turnSummary = match.turn.locked && typeof mode.getTurnSummary === 'function'
    ? (mode.getTurnSummary(match) || {})
    : null;

  if (darts.length === 0) {
    gameShell.volleyTotalEl.textContent = '—';
  } else if (turnSummary?.totalLabel) {
    gameShell.volleyTotalEl.textContent = turnSummary.totalLabel;
  } else if (match.turn.bust) {
    gameShell.volleyTotalEl.textContent = 'BUST';
  } else if (match.modeId === 'cricket') {
    const marks = Number(match.turn.meta?.turnMarks) || 0;
    const pts = Number(match.turn.meta?.turnPoints) || 0;
    gameShell.volleyTotalEl.textContent = pts > 0 ? `${marks}m · +${pts}` : `${marks}m`;
  } else {
    gameShell.volleyTotalEl.textContent = String(match.turn.pointsAdded || 0);
  }

  // Bandeau du total de la volée (visible tant que le tour est verrouillé)
  if (match.turn.locked && turnSummary?.bannerText) {
    const vCls = turnSummary.bannerVariant ? ` volley-banner--${turnSummary.bannerVariant}` : '';
    gameShell.bannerEl.className = `volley-banner${vCls}`;
    gameShell.bannerEl.textContent = turnSummary.bannerText;
  } else {
    gameShell.bannerEl.className = 'volley-banner is-hidden';
    gameShell.bannerEl.textContent = '';
  }

  // Mode de saisie propre au joueur actif
  if (gameShell.lastPlayerId !== activePlayer.id) {
    gameShell.keypad.resetModifier();
    gameShell.lastPlayerId = activePlayer.id;
  }

  const useKeypad = activePlayer.inputMode === 'keypad';
  gameShell.dartboard.element.classList.toggle('is-hidden', useKeypad);
  gameShell.keypad.element.classList.toggle('is-hidden', !useKeypad);
  gameShell.loupeHintEl.classList.toggle('is-hidden', useKeypad || hasSeenLoupeHint() || match.turn.locked);

  gameShell.swapBtn.innerHTML = icon(useKeypad ? 'target' : 'keypad', 19);
  gameShell.swapBtn.setAttribute('aria-label', useKeypad ? 'Passer à la cible interactive' : 'Passer au pavé rapide');
  gameShell.swapBtn.setAttribute('title', useKeypad ? 'Cible interactive' : 'Pavé rapide');

  const boardState = typeof mode.getBoardState === 'function' ? (mode.getBoardState(match) || {}) : {};
  gameShell.dartboard.update({
    ...boardState,
    hitCounts,
    locked: match.turn.locked,
    capturePrecision: isPrecisionEnabled()
  });
  gameShell.keypad.update({
    suggested: boardState.suggested || [],
    locked: match.turn.locked
  });

  // Boutons d'action
  gameShell.undoBtn.disabled = !canUndo();

  const locked = Boolean(match.turn.locked);
  const nextBtn = gameShell.nextBtn;
  nextBtn.disabled = !locked;
  nextBtn.className = `btn btn-next ${locked ? 'btn--primary is-ready' : 'btn--secondary'}`;

  if (!locked) {
    nextBtn.innerHTML = 'Valider';
  } else if (match.turn.matchWon) {
    nextBtn.innerHTML = `${icon('trophy', 18)} Terminer`;
  } else {
    const tag = turnSummary?.buttonTag ? ` (${turnSummary.buttonTag})` : '';
    nextBtn.innerHTML = `Valider${escapeHTML(tag)} ${icon('next', 18)}`;
  }
}

/* ---------- Interactions en jeu ---------- */
function handleDartInput(dart) {
  const match = getMatch();
  const mode = match ? getModeById(match.modeId) : null;
  if (!match || !mode || match.turn.locked) return;

  stopSpeech();
  const res = recordDart(mode, dart);
  if (!res) return;

  const darts = match.turn.darts || [];
  const recorded = darts[darts.length - 1];
  const slotCls = String(recorded?.slotClass || res.slotClass || '');
  const isValidT20 = dart.code === 'T20'
    && !res.bust
    && !slotCls.includes('is-miss')
    && !slotCls.includes('is-bust')
    && res.fx?.variant !== 'miss'
    && res.fx?.variant !== 'bust';

  let t20Streak = 0;
  if (isValidT20) {
    for (let i = darts.length - 1; i >= 0; i--) {
      if (darts[i].code === 'T20') t20Streak++;
      else break;
    }
  }

  let soundKind = res.sound;
  if (t20Streak > 0 && !res.matchWon && !res.legWon && soundKind !== 'win' && soundKind !== 'max180') {
    soundKind = t20Streak >= 3 ? 'max180' : t20Streak === 2 ? 't20Double' : 't20';
  }
  playSound(soundKind);

  if (res.bust) vibrate('bust');
  else if (res.matchWon || res.legWon) vibrate('win');
  else if (t20Streak >= 3) vibrate('max180');
  else if (t20Streak === 2) vibrate('t20Double');
  else if (t20Streak === 1) vibrate('t20');
  else if (dart.ring === 'miss') vibrate('miss');
  else if (dart.ring === 'bullseye' || dart.ring === 'bull') vibrate('bull');
  else if (dart.ring === 'triple') vibrate('triple');
  else if (dart.ring === 'double') vibrate('double');
  else vibrate('tap');

  let t20Payload = null;
  let fx = res.fx;

  if (t20Streak > 0) {
    const variant = t20Streak === 1 ? pickT20Variant() : null;
    if (gameShell && settings.animationsEnabled) {
      if (t20Streak >= 3) gameShell.pendingCardFx = 'max';
      else if (t20Streak === 2 || variant === 'pulse') gameShell.pendingCardFx = 'pulse';
    }

    let text = res.fx?.text || '';
    if (!text) {
      if (t20Streak >= 3) {
        text = '180 !';
      } else if (t20Streak === 2) {
        text = Number(match.turn.pointsAdded) === 120 ? '120 !' : 'T20 ×2';
      } else {
        text = variant === 'shine' ? 'TRIPLE 20' : 'T20 · 60';
      }
    }
    t20Payload = { tier: t20Streak, variant, text };
  } else if (!fx) {
    if (dart.ring === 'bullseye') fx = { text: 'BULL · 50', variant: 'bull' };
    else if (dart.ring === 'bull') fx = { text: '25', variant: 'bull' };
    else if (dart.ring === 'triple') fx = { text: `${dart.code} · ${dart.score}`, variant: 'triple' };
    else if (dart.ring === 'double') fx = { text: `${dart.code} · ${dart.score}`, variant: 'double' };
    else if (dart.ring === 'miss') fx = { text: 'Miss', variant: 'miss' };
    else fx = { text: String(dart.score), variant: 'single' };
  }

  renderGame();

  if (t20Payload) {
    triggerT20Fx(t20Payload);
  } else {
    triggerFx(fx);
  }
}

function handleNextTurn() {
  const match = getMatch();
  const mode = match ? getModeById(match.modeId) : null;
  if (!match || !mode || !match.turn.locked) return;

  const matchSnapshot = {
    modeId: match.modeId,
    options: match.options,
    isTeams: match.isTeams,
    recordStats: match.recordStats,
    players: match.players.map((p) => ({ ...p })),
    actors: match.actors.map((a) => ({ ...a, playerIds: [...a.playerIds] }))
  };

  const res = commitTurn(mode);
  if (!res) return;

  playSound(res.matchFinished ? 'win' : 'next');
  vibrate(res.matchFinished ? 'win' : 'next');

  if (res.speech) {
    speak(res.speech);
  }
  if (res.toast) {
    showToast(res.toast, 'info', 2600);
  }

  if (res.matchFinished && res.summary) {
    completeAndShowEnd(mode, res.summary, matchSnapshot);
  } else {
    renderGame();
  }
}

function handleUndo() {
  stopSpeech();
  const prev = undoLastAction();
  if (!prev) return;
  playSound('undo');
  vibrate('tap');
  if (gameShell) {
    clearFxLayer();
    gameShell.pendingCardFx = null;
    gameShell.skipNextSwitch = true;
  }
  renderGame();
}

function handleSwapInputMode() {
  const player = getActivePlayer();
  if (!player) return;
  stopSpeech();
  const nextMode = player.inputMode === 'keypad' ? 'board' : 'keypad';
  setPlayerInputMode(player.id, nextMode);
  if (!player.isGuest && player.profileId) {
    updateProfile(player.profileId, { inputMode: nextMode });
  }
  playSound('tick');
  renderGame();
}

function handleFinishEarly() {
  const match = getMatch();
  const mode = match ? getModeById(match.modeId) : null;
  if (!match || !mode || !mode.allowEarlyFinish) return;

  const totalDarts = match.players.reduce((acc, p) => acc + (p.dartsThrown || 0), 0);
  if (totalDarts === 0) {
    openConfirmModal({
      title: 'Quitter la session ?',
      message: 'Aucune fléchette n’a encore été saisie. Rien ne sera enregistré.',
      confirmLabel: 'Quitter',
      onConfirm: () => {
        clearMatch();
        navigate(isTrainingMode(mode.id) ? 'training' : 'home');
      }
    });
    return;
  }

  openConfirmModal({
    title: 'Terminer la session ?',
    message: 'Ta session sera clôturée et ajoutée à l’historique.',
    confirmLabel: 'Terminer',
    onConfirm: () => {
      const activePlayer = getActivePlayer(match);
      if (activePlayer && match.modeId === 'freePlay' && match.turn.darts.length > 0) {
        const pStat = match.modeState.playerStats?.[activePlayer.id];
        const pts = Number(match.turn.meta?.turnPoints) || 0;
        if (pStat && pts > (pStat.bestTurn || 0)) pStat.bestTurn = pts;
      }

      const matchSnapshot = {
        modeId: match.modeId,
        options: match.options,
        isTeams: match.isTeams,
        recordStats: match.recordStats,
        players: match.players.map((p) => ({ ...p })),
        actors: match.actors.map((a) => ({ ...a, playerIds: [...a.playerIds] }))
      };

      const summary = finishMatchEarly(mode);
      if (summary) {
        completeAndShowEnd(mode, summary, matchSnapshot);
      }
    }
  });
}

function completeAndShowEnd(mode, summary, matchSnapshot) {
  addHistoryEntry(summary);

  openEndMatchModal({
    summary,
    mode,
    precisionEnabled: isPrecisionEnabled(),
    onHome: () => {
      stopSpeech();
      clearMatch();
      navigate('home');
    },
    onRematch: () => {
      stopSpeech();
      const hydrated = hydratePlayersFromProfiles(matchSnapshot.players);

      if (matchSnapshot.actors.length <= 1) {
        closeAllOverlays();
        launchMatch(mode, {
          players: hydrated,
          options: matchSnapshot.options,
          isTeams: matchSnapshot.isTeams,
          teamCount: matchSnapshot.actors.length || 2,
          recordStats: matchSnapshot.recordStats
        });
        return;
      }

      if (matchSnapshot.isTeams) {
        openRematchModal({
          players: matchSnapshot.actors.map((a) => ({
            id: a.id,
            name: a.name,
            emoji: a.emoji,
            color: a.color,
            playerIds: a.playerIds
          })),
          onConfirmOrder: (orderedActors) => {
            const teamRankByPlayer = new Map();
            orderedActors.forEach((actor, newTeamIdx) => {
              (actor.playerIds || []).forEach((pid) => teamRankByPlayer.set(pid, newTeamIdx));
            });
            const remapped = hydrated.map((p) => ({
              ...p,
              teamIndex: teamRankByPlayer.has(p.id) ? teamRankByPlayer.get(p.id) : p.teamIndex
            }));
            launchMatch(mode, {
              players: remapped,
              options: matchSnapshot.options,
              isTeams: true,
              teamCount: orderedActors.length,
              recordStats: matchSnapshot.recordStats
            });
          }
        });
      } else {
        openRematchModal({
          players: hydrated,
          onConfirmOrder: (orderedPlayers) => {
            launchMatch(mode, {
              players: orderedPlayers,
              options: matchSnapshot.options,
              isTeams: false,
              teamCount: 2,
              recordStats: matchSnapshot.recordStats
            });
          }
        });
      }
    }
  });
}

function openLiveStats() {
  const match = getMatch();
  const mode = match ? getModeById(match.modeId) : null;
  if (!match || !mode) return;
  openMatchStatsModal({
    summary: buildMatchSummary(mode, match),
    mode,
    title: 'Statistiques en cours',
    isLive: true,
    precisionEnabled: isPrecisionEnabled()
  });
}

function openInGameMenu() {
  const match = getMatch();
  const mode = match ? getModeById(match.modeId) : null;
  if (!match || !mode) return;

  openGameDrawer({
    mode,
    settings,
    canFullscreen: canUseFullscreen(),
    isFullscreen: isFullscreenActive(),
    onOpenStats: openLiveStats,
    onOpenRules: () => openRulesModal(mode),
    onOpenQuickSettings: () => {
      const activePlayer = getActivePlayer();
      openQuickSettingsModal({
        settings,
        activePlayer,
        showCheckoutOption: CHECKOUT_MODES.has(mode.id),
        onChangeSettings: (patch) => handleChangeSettings(patch),
        onToggleCheckoutAssist: (enabled) => {
          if (!activePlayer) return;
          setPlayerCheckoutAssist(activePlayer.id, enabled);
          if (!activePlayer.isGuest && activePlayer.profileId) {
            updateProfile(activePlayer.profileId, { checkoutAssist: enabled });
          }
          renderGame();
        }
      });
    },
    onToggleFullscreen: toggleFullscreen,
    onFinishEarly: handleFinishEarly,
    onRestart: () => {
      openConfirmModal({
        title: 'Recommencer la partie ?',
        message: 'La progression actuelle sera perdue et la partie repartira à zéro avec les mêmes joueurs et réglages.',
        confirmLabel: 'Recommencer',
        danger: true,
        onConfirm: () => {
          launchMatch(mode, {
            players: hydratePlayersFromProfiles(match.players),
            options: match.options,
            isTeams: match.isTeams,
            teamCount: match.actors.length || 2,
            recordStats: match.recordStats
          });
        }
      });
    },
    onQuit: () => navigate('home')
  });
}

/* ---------- Service Worker & Mises à jour ---------- */
function syncHomeVersionButton() {
  const btn = getScreenEl('home')?.querySelector('[data-home-act="version"]');
  if (!btn) return;
  btn.classList.toggle('is-update', updateAvailable);
  if (updateAvailable) {
    btn.setAttribute('aria-label', `Mise à jour disponible, version actuelle ${appVersion}`);
    btn.innerHTML = `<span class="home-version__dot" aria-hidden="true"></span><span>Mise à jour dispo · Recharger</span>`;
  } else {
    btn.setAttribute('aria-label', `Version ${appVersion}, toucher pour vérifier et recharger`);
    btn.innerHTML = `<span>v${appVersion}</span>`;
  }
}

function fetchWorkerVersion(worker) {
  if (!worker || typeof MessageChannel === 'undefined') return Promise.resolve(null);
  return new Promise((resolve) => {
    const channel = new MessageChannel();
    const timer = window.setTimeout(() => resolve(null), 1000);
    channel.port1.onmessage = (event) => {
      window.clearTimeout(timer);
      const v = event.data?.version;
      resolve(typeof v === 'string' && v.trim() ? v.trim() : null);
    };
    try {
      worker.postMessage({ type: 'GET_VERSION' }, [channel.port2]);
    } catch {
      window.clearTimeout(timer);
      resolve(null);
    }
  });
}

async function syncAppVersionFromSW() {
  const worker = navigator.serviceWorker?.controller || swRegistration?.active;
  if (!worker) return;
  const version = await fetchWorkerVersion(worker);
  if (version && version !== appVersion) {
    appVersion = version;
    syncHomeVersionButton();
  }
}

function markUpdateAvailable() {
  if (updateAvailable || autoActivatePending) return;
  updateAvailable = true;
  syncHomeVersionButton();
  showToast(
    currentScreen === 'home'
      ? 'Mise à jour prête — touche « Mise à jour dispo · Recharger » en bas.'
      : 'Mise à jour prête (disponible en bas de l’accueil).',
    'info',
    3200
  );
}

function activateWaitingAndReload(worker) {
  if (!worker) {
    window.location.reload();
    return;
  }
  autoActivatePending = true;
  showToast('Application de la mise à jour…', 'info', 2000);
  worker.postMessage({ type: 'SKIP_WAITING' });
  window.setTimeout(() => {
    if (!isReloadingForSW) {
      isReloadingForSW = true;
      window.location.reload();
    }
  }, 1200);
}

async function handleVersionClick() {
  if (swRegistration?.waiting) {
    activateWaitingAndReload(swRegistration.waiting);
    return;
  }

  if (!navigator.onLine) {
    showToast(`Hors ligne · v${appVersion}`, 'info');
    return;
  }

  if (swRegistration) {
    showToast('Vérification des mises à jour…', 'info', 1600);
    try {
      await swRegistration.update();
      if (swRegistration.waiting) {
        activateWaitingAndReload(swRegistration.waiting);
        return;
      }
      if (swRegistration.installing) {
        autoActivatePending = true;
        showToast('Mise à jour trouvée, installation…', 'info', 2500);
        const installing = swRegistration.installing;
        installing.addEventListener('statechange', () => {
          if (installing.state === 'installed' && navigator.serviceWorker.controller) {
            activateWaitingAndReload(installing);
          }
        });
        return;
      }
    } catch {
      // Poursuit vers un rechargement simple si la vérification échoue
    }
  }

  window.location.reload();
}

function bindInstallingWorker(worker) {
  if (!worker) return;
  worker.addEventListener('statechange', () => {
    if (worker.state === 'installed' && navigator.serviceWorker.controller) {
      markUpdateAvailable();
    }
  });
}

function registerServiceWorker() {
  if (!('serviceWorker' in navigator)) return;
  const isSecure =
    window.location.protocol === 'https:' ||
    window.location.hostname === 'localhost' ||
    window.location.hostname === '127.0.0.1';
  if (!isSecure) return;

  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (isReloadingForSW) return;
    isReloadingForSW = true;
    window.location.reload();
  });

  if (navigator.serviceWorker.controller) {
    syncAppVersionFromSW();
  }

  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js')
      .then((reg) => {
        swRegistration = reg;
        syncAppVersionFromSW();
        if (reg.waiting && navigator.serviceWorker.controller) {
          markUpdateAvailable();
        }
        reg.addEventListener('updatefound', () => {
          bindInstallingWorker(reg.installing);
        });
      })
      .catch(() => {});
  });

  navigator.serviceWorker.ready
    .then((reg) => {
      if (!swRegistration) swRegistration = reg;
      syncAppVersionFromSW();
    })
    .catch(() => {});
}

function init() {
  applySettings(settings);
  ensureTrainingScreen();

  try {
    window.history.replaceState({ t20: 'base' }, '');
  } catch { /* ignoré */ }
  window.addEventListener('popstate', handlePopState);
  setOverlayChangeListener(syncHistoryGuard);

  document.addEventListener('visibilitychange', () => {
    syncWakeLock();
    if (document.visibilityState === 'visible' && swRegistration && navigator.onLine) {
      swRegistration.update().catch(() => {});
    }
  });

  onVoicesChanged(() => {
    if (currentScreen === 'settings') {
      renderSettings();
    }
  });

  registerServiceWorker();
  navigate('home');
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', init);
} else {
  init();
}
