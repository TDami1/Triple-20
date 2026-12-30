/* ==========================================================================
   TRIPLE 20 — Stockage local, thèmes, profils & Export/Import JSON
   ========================================================================== */

const KEYS = {
  settings: 'triple20_settings_v1',
  profiles: 'triple20_profiles_v1',
  favorites: 'triple20_favorites_v1',
  lastConfig: 'triple20_last_config_v1',
  history: 'triple20_history_v1',
  activeMatch: 'triple20_active_match_v1'
};

const EXPORT_APP_ID = 'triple-20';
const EXPORT_VERSION = 1;
const MAX_HISTORY_ITEMS = 500;

export const MAX_PRECISION_POINTS_PER_PROFILE = 3000;
const MAX_GUEST_PRECISION_POINTS = 1500;

export const UI_THEMES = [
  { id: 'carbon', label: 'Carbone', themeColor: '#0e1014', bg: '#0e1014', surface: '#1e222e', accent: '#f43f5e' },
  { id: 'tv', label: 'Tournoi TV', themeColor: '#070d1a', bg: '#070d1a', surface: '#14223d', accent: '#38bdf8' },
  { id: 'pub', label: 'Pub Anglais', themeColor: '#0c1913', bg: '#0c1913', surface: '#193126', accent: '#d4a843' },
  { id: 'light', label: 'Clair', themeColor: '#f2f4f7', bg: '#f2f4f7', surface: '#ffffff', accent: '#e11d48' }
];

export const BOARD_THEMES = [
  { id: 'official', label: 'Officielle', colors: ['#17191e', '#efe3c8', '#d92638', '#168a44'] },
  { id: 'mono', label: 'Monochrome', colors: ['#151820', '#2c3342', '#64748b', '#f43f5e'] },
  { id: 'high-contrast', label: 'Contraste +', colors: ['#0a0a0f', '#ffffff', '#ff1e56', '#00d26a'] }
];

export const PLAYER_COLORS = [
  '#f43f5e', // rose/rouge
  '#38bdf8', // cyan
  '#22c55e', // vert
  '#f59e0b', // ambre
  '#a855f7', // violet
  '#f97316', // orange
  '#14b8a6', // turquoise
  '#ec4899'  // magenta
];

export const TEAM_EMOJIS = ['⚡', '🔥', '🛡️', '👑'];

export const PLAYER_EMOJIS = [
  '🎯', '🔥', '⚡', '🦊', '🐺', '🦁', '🦅', '🐉',
  '👑', '⭐', '💎', '🚀', '🎮', '🎸', '🍀', '😎',
  '🤠', '🤖', '👾', '🧠', '🦈', '🐙', '🦉', '🐼'
];

export const DEFAULT_SETTINGS = {
  theme: 'carbon',
  boardTheme: 'official',
  soundEnabled: true,
  soundVolume: 0.7,
  hapticsEnabled: true,
  voiceEnabled: false,
  voiceLang: 'fr-FR',
  voiceURI: '',
  voiceRate: 1.05,
  wakeLockEnabled: true,
  animationsEnabled: true,
  precisionHeatmapEnabled: true
};

function readJSON(key, fallback) {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return cloneFallback(fallback);
    return JSON.parse(raw);
  } catch {
    return cloneFallback(fallback);
  }
}

function writeJSON(key, value) {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

function removeKey(key) {
  try {
    window.localStorage.removeItem(key);
    return true;
  } catch {
    return false;
  }
}

function cloneFallback(val) {
  if (val === null || val === undefined) return val;
  if (typeof val === 'object') return JSON.parse(JSON.stringify(val));
  return val;
}

function sanitizePointList(raw, maxAbs = 1.6) {
  if (!Array.isArray(raw) || raw.length === 0) return [];
  const out = [];
  for (const pt of raw) {
    if (!Array.isArray(pt) || pt.length < 2) continue;
    const x = Number(pt[0]);
    const y = Number(pt[1]);
    if (!Number.isFinite(x) || !Number.isFinite(y)) continue;
    if (Math.abs(x) > maxAbs || Math.abs(y) > maxAbs) continue;
    out.push([Math.round(x * 1000) / 1000, Math.round(y * 1000) / 1000]);
  }
  return out;
}

function cloneAndSanitizeEntry(entry) {
  if (!entry || typeof entry !== 'object') return entry;
  const players = Array.isArray(entry.players)
    ? entry.players.map((pl) => {
        if (!pl || typeof pl !== 'object') return pl;
        const copy = { ...pl };
        const pts = sanitizePointList(copy.hitPoints, 1.6);
        if (pts.length > 0) copy.hitPoints = pts;
        else delete copy.hitPoints;

        const rel = sanitizePointList(copy.relPoints, 2.6);
        if (rel.length > 0) copy.relPoints = rel;
        else delete copy.relPoints;
        return copy;
      })
    : [];
  return { ...entry, players };
}

function trimPointField(history, fieldName) {
  const remaining = new Map();
  for (const entry of history) {
    if (!entry || !Array.isArray(entry.players)) continue;
    for (const pl of entry.players) {
      if (!pl || !Array.isArray(pl[fieldName]) || pl[fieldName].length === 0) {
        if (pl && fieldName in pl) delete pl[fieldName];
        continue;
      }
      const key = !pl.isGuest && pl.profileId ? `p:${pl.profileId}` : '__guest__';
      const cap = key === '__guest__' ? MAX_GUEST_PRECISION_POINTS : MAX_PRECISION_POINTS_PER_PROFILE;
      const budget = remaining.has(key) ? remaining.get(key) : cap;

      if (budget <= 0) {
        delete pl[fieldName];
      } else if (pl[fieldName].length <= budget) {
        remaining.set(key, budget - pl[fieldName].length);
      } else {
        pl[fieldName] = pl[fieldName].slice(-budget);
        remaining.set(key, 0);
      }
    }
  }
}

/**
 * Plafonne les coordonnées (x, y) et décalages relatifs (dx, dy) conservés dans
 * l'historique (trié du plus récent au plus ancien) sans toucher aux scores ni aux hitsByZone.
 */
function trimHistoryPrecisionPoints(history) {
  trimPointField(history, 'hitPoints');
  trimPointField(history, 'relPoints');
  return history;
}

export function generateId(prefix = 'id') {
  const rand = Math.random().toString(36).slice(2, 8);
  return `${prefix}_${Date.now().toString(36)}_${rand}`;
}

/* ---------- Paramètres ---------- */
export function loadSettings() {
  const saved = readJSON(KEYS.settings, {});
  return { ...DEFAULT_SETTINGS, ...(saved && typeof saved === 'object' ? saved : {}) };
}

export function saveSettings(partialOrFull) {
  const next = { ...loadSettings(), ...partialOrFull };
  writeJSON(KEYS.settings, next);
  return next;
}

/* ---------- Profils permanents ---------- */
export function loadProfiles() {
  const list = readJSON(KEYS.profiles, []);
  return Array.isArray(list) ? list : [];
}

export function saveProfiles(profiles) {
  writeJSON(KEYS.profiles, Array.isArray(profiles) ? profiles : []);
}

export function createProfile({ name, emoji = '🎯', color = PLAYER_COLORS[0], inputMode = 'board', checkoutAssist = true }) {
  const profiles = loadProfiles();
  const cleanName = String(name || '').trim().slice(0, 20) || `Joueur ${profiles.length + 1}`;
  const profile = {
    id: generateId('prof'),
    name: cleanName,
    emoji: String(emoji || '🎯').trim() || '🎯',
    color: PLAYER_COLORS.includes(color) ? color : (color || PLAYER_COLORS[profiles.length % PLAYER_COLORS.length]),
    inputMode: inputMode === 'keypad' ? 'keypad' : 'board',
    checkoutAssist: Boolean(checkoutAssist),
    createdAt: Date.now()
  };
  profiles.push(profile);
  saveProfiles(profiles);
  return profile;
}

export function updateProfile(profileId, patch) {
  const profiles = loadProfiles();
  const idx = profiles.findIndex((p) => p.id === profileId);
  if (idx === -1) return null;
  const current = profiles[idx];
  const updated = {
    ...current,
    ...patch,
    id: current.id,
    name: patch.name !== undefined ? (String(patch.name).trim().slice(0, 20) || current.name) : current.name,
    emoji: patch.emoji !== undefined ? (String(patch.emoji).trim() || current.emoji) : current.emoji
  };
  profiles[idx] = updated;
  saveProfiles(profiles);
  return updated;
}

export function deleteProfile(profileId) {
  const profiles = loadProfiles().filter((p) => p.id !== profileId);
  saveProfiles(profiles);
  return profiles;
}

/* ---------- Modes favoris ---------- */
export function loadFavorites() {
  const favs = readJSON(KEYS.favorites, []);
  return Array.isArray(favs) ? favs : [];
}

export function toggleFavorite(modeId) {
  const favs = loadFavorites();
  const exists = favs.includes(modeId);
  const next = exists ? favs.filter((id) => id !== modeId) : [...favs, modeId];
  writeJSON(KEYS.favorites, next);
  return next;
}

/* ---------- Dernière configuration ---------- */
export function loadLastConfig() {
  return readJSON(KEYS.lastConfig, null);
}

export function saveLastConfig(config) {
  if (!config) return;
  writeJSON(KEYS.lastConfig, config);
}

/* ---------- Historique des parties ---------- */
export function loadHistory() {
  const list = readJSON(KEYS.history, []);
  return Array.isArray(list) ? list : [];
}

export function addHistoryEntry(entry) {
  const list = loadHistory();
  list.unshift(cloneAndSanitizeEntry(entry));
  if (list.length > MAX_HISTORY_ITEMS) {
    list.length = MAX_HISTORY_ITEMS;
  }
  trimHistoryPrecisionPoints(list);
  writeJSON(KEYS.history, list);
  return list;
}

export function deleteHistoryEntry(matchId) {
  const list = loadHistory().filter((item) => item.id !== matchId);
  writeJSON(KEYS.history, list);
  return list;
}

/* ---------- Partie en cours (reprise auto) ---------- */
export function loadActiveMatch() {
  const data = readJSON(KEYS.activeMatch, null);
  if (!data || !data.match) return null;
  return data;
}

export function saveActiveMatch(match, undoStack = []) {
  if (!match) {
    removeKey(KEYS.activeMatch);
    return;
  }
  // On garde les 30 derniers états sur disque pour rester léger et rapide
  const trimmedUndo = Array.isArray(undoStack) ? undoStack.slice(-30) : [];
  writeJSON(KEYS.activeMatch, {
    savedAt: Date.now(),
    match,
    undoStack: trimmedUndo
  });
}

export function clearActiveMatch() {
  removeKey(KEYS.activeMatch);
}

/* ---------- Export / Import / Réinitialisation ---------- */
export function exportAllData() {
  return {
    app: EXPORT_APP_ID,
    version: EXPORT_VERSION,
    exportedAt: new Date().toISOString(),
    data: {
      settings: loadSettings(),
      profiles: loadProfiles(),
      favorites: loadFavorites(),
      lastConfig: loadLastConfig(),
      history: loadHistory(),
      activeMatch: loadActiveMatch()
    }
  };
}

export function importAllData(rawText) {
  let parsed;
  try {
    parsed = typeof rawText === 'string' ? JSON.parse(rawText) : rawText;
  } catch {
    return { ok: false, error: 'Le fichier n’est pas un JSON valide.' };
  }

  if (!parsed || parsed.app !== EXPORT_APP_ID || !parsed.data || typeof parsed.data !== 'object') {
    return { ok: false, error: 'Ce fichier ne correspond pas à une sauvegarde Triple 20.' };
  }

  const { settings, profiles, favorites, lastConfig, history, activeMatch } = parsed.data;

  if (settings && typeof settings === 'object') {
    writeJSON(KEYS.settings, { ...DEFAULT_SETTINGS, ...settings });
  }
  if (Array.isArray(profiles)) {
    writeJSON(KEYS.profiles, profiles);
  }
  if (Array.isArray(favorites)) {
    writeJSON(KEYS.favorites, favorites);
  }
  if (lastConfig && typeof lastConfig === 'object') {
    writeJSON(KEYS.lastConfig, lastConfig);
  }
  if (Array.isArray(history)) {
    const cleaned = history.slice(0, MAX_HISTORY_ITEMS).map(cloneAndSanitizeEntry);
    trimHistoryPrecisionPoints(cleaned);
    writeJSON(KEYS.history, cleaned);
  }
  if (activeMatch && activeMatch.match) {
    writeJSON(KEYS.activeMatch, activeMatch);
  } else {
    removeKey(KEYS.activeMatch);
  }

  return { ok: true };
}

export function resetAllData() {
  Object.values(KEYS).forEach(removeKey);
}
