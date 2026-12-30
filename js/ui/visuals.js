/* ==========================================================================
   TRIPLE 20 — Icônes, Logo animé, Mini-visuels des modes, Schémas & Courbes
   ========================================================================== */

export function escapeHTML(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/* ---------- Icônes UI (trait fin 24×24) ---------- */
const ICON_PATHS = {
  menu: '<line x1="4" y1="7" x2="20" y2="7"/><line x1="4" y1="12" x2="20" y2="12"/><line x1="4" y1="17" x2="20" y2="17"/>',
  back: '<polyline points="15 18 9 12 15 6"/>',
  close: '<line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/>',
  settings: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/>',
  stats: '<line x1="6" y1="20" x2="6" y2="14"/><line x1="12" y1="20" x2="12" y2="4"/><line x1="18" y1="20" x2="18" y2="10"/>',
  volumeOn: '<polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><path d="M15.54 8.46a5 5 0 0 1 0 7.07"/><path d="M19.07 4.93a10 10 0 0 1 0 14.14"/>',
  volumeOff: '<polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><line x1="23" y1="9" x2="17" y2="15"/><line x1="17" y1="9" x2="23" y2="15"/>',
  play: '<polygon points="6 4 20 12 6 20 6 4"/>',
  replay: '<polyline points="1 4 1 10 7 10"/><path d="M3.51 15a9 9 0 1 0 2.13-9.36L1 10"/>',
  users: '<path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/>',
  userPlus: '<path d="M16 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="8.5" cy="7" r="4"/><line x1="20" y1="8" x2="20" y2="14"/><line x1="23" y1="11" x2="17" y2="11"/>',
  undo: '<polyline points="9 14 4 9 9 4"/><path d="M20 20v-7a4 4 0 0 0-4-4H4"/>',
  next: '<line x1="5" y1="12" x2="19" y2="12"/><polyline points="12 5 19 12 12 19"/>',
  check: '<polyline points="20 6 9 17 4 12"/>',
  chevronDown: '<polyline points="6 9 12 15 18 9"/>',
  chevronUp: '<polyline points="18 15 12 9 6 15"/>',
  chevronRight: '<polyline points="9 18 15 12 9 6"/>',
  trash: '<polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/><path d="M10 11v6"/><path d="M14 11v6"/><path d="M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2"/>',
  edit: '<path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/>',
  shuffle: '<polyline points="16 3 21 3 21 8"/><line x1="4" y1="20" x2="21" y2="3"/><polyline points="21 16 21 21 16 21"/><line x1="15" y1="15" x2="21" y2="21"/><line x1="4" y1="4" x2="9" y2="9"/>',
  target: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1.5" fill="currentColor"/>',
  keypad: '<rect x="4" y="4" width="4" height="4" rx="1"/><rect x="10" y="4" width="4" height="4" rx="1"/><rect x="16" y="4" width="4" height="4" rx="1"/><rect x="4" y="10" width="4" height="4" rx="1"/><rect x="10" y="10" width="4" height="4" rx="1"/><rect x="16" y="10" width="4" height="4" rx="1"/><rect x="10" y="16" width="4" height="4" rx="1"/>',
  fullscreen: '<polyline points="15 3 21 3 21 9"/><polyline points="9 21 3 21 3 15"/><line x1="21" y1="3" x2="14" y2="10"/><line x1="3" y1="21" x2="10" y2="14"/>',
  book: '<path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"/>',
  star: '<polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/>',
  starFilled: '<polygon fill="currentColor" points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/>',
  download: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/>',
  upload: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="17 8 12 3 7 8"/><line x1="12" y1="3" x2="12" y2="15"/>',
  trophy: '<path d="M8 21h8"/><path d="M12 17v4"/><path d="M7 4h10v5a5 5 0 0 1-10 0V4z"/><path d="M17 5h3v2a3 3 0 0 1-3 3"/><path d="M7 5H4v2a3 3 0 0 0 3 3"/>',
  flag: '<path d="M4 15s1-1 4-1 5 2 8 2 4-1 4-1V3s-1 1-4 1-5-2-8-2-4 1-4 1z"/><line x1="4" y1="22" x2="4" y2="15"/>',
  home: '<path d="M3 10.5L12 3l9 7.5V20a1 1 0 0 1-1 1h-5.5v-6.5h-5V21H4a1 1 0 0 1-1-1z"/>',
  plus: '<line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/>',
  history: '<circle cx="12" cy="12" r="9"/><polyline points="12 7 12 12 15 15"/>',
  smartphone: '<rect x="6" y="2" width="12" height="20" rx="2"/><line x1="12" y1="18" x2="12.01" y2="18"/>',
  palette: '<circle cx="13.5" cy="6.5" r="0.8" fill="currentColor"/><circle cx="17.5" cy="10.5" r="0.8" fill="currentColor"/><circle cx="8.5" cy="7.5" r="0.8" fill="currentColor"/><circle cx="6.5" cy="12.5" r="0.8" fill="currentColor"/><path d="M12 2C6.5 2 2 6.5 2 12s4.5 10 10 10c.93 0 1.65-.75 1.65-1.69 0-.44-.18-.84-.44-1.12-.29-.29-.44-.65-.44-1.13a1.64 1.64 0 0 1 1.67-1.67h2c3.05 0 5.56-2.5 5.56-5.55C21.97 6.01 17.46 2 12 2z"/>',
  sun: '<circle cx="12" cy="12" r="4.5"/><line x1="12" y1="2" x2="12" y2="4"/><line x1="12" y1="20" x2="12" y2="22"/><line x1="4.93" y1="4.93" x2="6.34" y2="6.34"/><line x1="17.66" y1="17.66" x2="19.07" y2="19.07"/><line x1="2" y1="12" x2="4" y2="12"/><line x1="20" y1="12" x2="22" y2="12"/><line x1="4.93" y1="19.07" x2="6.34" y2="17.66"/><line x1="17.66" y1="6.34" x2="19.07" y2="4.93"/>',
  database: '<ellipse cx="12" cy="5" rx="9" ry="3"/><path d="M21 12c0 1.66-4 3-9 3s-9-1.34-9-3"/><path d="M3 5v14c0 1.66 4 3 9 3s9-1.34 9-3V5"/>',
  dumbbell: '<path d="M6.5 6.5l11 11"/><path d="M21 21l-1-1"/><path d="M3 3l1 1"/><path d="M18 22l4-4"/><path d="M2 6l4-4"/><path d="M3 10l7-7"/><path d="M14 21l7-7"/>',
  award: '<circle cx="12" cy="8" r="6"/><path d="M15.477 12.89L17 22l-5-3-5 3 1.523-9.11"/>',
  flame: '<path d="M8.5 14.5A2.5 2.5 0 0 0 11 12c0-1.38-.5-2-1-3-1.072-2.143-.224-4.054 2-6 .5 2.5 2 4.9 4 6.5 2 1.6 3 3.5 3 5.5a7 7 0 1 1-14 0c0-1.153.433-2.294 1-3a2.5 2.5 0 0 0 2.5 2.5z"/>',
  clock: '<circle cx="12" cy="12" r="9"/><polyline points="12 7 12 12 15.5 14"/>',
  listChecks: '<path d="M10 6h10"/><path d="M10 12h10"/><path d="M10 18h10"/><polyline points="3 6 4.5 7.5 7 4.5"/><polyline points="3 12 4.5 13.5 7 10.5"/><polyline points="3 18 4.5 19.5 7 16.5"/>'
};

export function icon(name, size = 18) {
  const path = ICON_PATHS[name] || '';
  return `<svg viewBox="0 0 24 24" width="${size}" height="${size}" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${path}</svg>`;
}

/* ---------- Logo animé de l'écran d'accueil ---------- */
export function getHeroLogoSVG() {
  return `<svg viewBox="0 0 512 512" role="img" aria-label="Triple 20">
    <defs>
      <radialGradient id="heroBg" cx="50%" cy="62%" r="60%">
        <stop offset="0%" stop-color="#1f2430"/>
        <stop offset="55%" stop-color="#12151c"/>
        <stop offset="100%" stop-color="#0b0d11"/>
      </radialGradient>
      <linearGradient id="heroRed" x1="0%" y1="0%" x2="0%" y2="100%">
        <stop offset="0%" stop-color="#f43f5e"/>
        <stop offset="100%" stop-color="#be123c"/>
      </linearGradient>
      <linearGradient id="heroGreen" x1="0%" y1="0%" x2="0%" y2="100%">
        <stop offset="0%" stop-color="#16a34a"/>
        <stop offset="100%" stop-color="#14532d"/>
      </linearGradient>
      <linearGradient id="heroBlack" x1="0%" y1="0%" x2="0%" y2="100%">
        <stop offset="0%" stop-color="#1c1f26"/>
        <stop offset="100%" stop-color="#0d0f14"/>
      </linearGradient>
      <linearGradient id="heroCream" x1="0%" y1="0%" x2="0%" y2="100%">
        <stop offset="0%" stop-color="#cfc3ac"/>
        <stop offset="100%" stop-color="#9e927c"/>
      </linearGradient>
      <radialGradient id="heroGlow" cx="50%" cy="50%" r="50%">
        <stop offset="0%" stop-color="#ff6b81" stop-opacity="0.9"/>
        <stop offset="50%" stop-color="#e11d48" stop-opacity="0.35"/>
        <stop offset="100%" stop-color="#e11d48" stop-opacity="0"/>
      </radialGradient>
      <linearGradient id="heroBarrel" x1="0%" y1="0%" x2="100%" y2="0%">
        <stop offset="0%" stop-color="#64748b"/>
        <stop offset="35%" stop-color="#f1f5f9"/>
        <stop offset="65%" stop-color="#cbd5e1"/>
        <stop offset="100%" stop-color="#334155"/>
      </linearGradient>
      <linearGradient id="heroPoint" x1="0%" y1="0%" x2="100%" y2="0%">
        <stop offset="0%" stop-color="#94a3b8"/>
        <stop offset="50%" stop-color="#f8fafc"/>
        <stop offset="100%" stop-color="#475569"/>
      </linearGradient>
      <linearGradient id="heroFlightL" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stop-color="#f8fafc"/>
        <stop offset="100%" stop-color="#cbd5e1"/>
      </linearGradient>
      <linearGradient id="heroFlightR" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stop-color="#f43f5e"/>
        <stop offset="100%" stop-color="#9f1239"/>
      </linearGradient>
      <radialGradient id="heroVig" cx="50%" cy="50%" r="55%">
        <stop offset="68%" stop-color="#0b0d11" stop-opacity="0"/>
        <stop offset="100%" stop-color="#07080b" stop-opacity="0.72"/>
      </radialGradient>
      <filter id="heroShadow" x="-30%" y="-30%" width="180%" height="180%">
        <feDropShadow dx="10" dy="14" stdDeviation="8" flood-color="#000000" flood-opacity="0.6"/>
      </filter>
      <clipPath id="heroClip">
        <circle cx="256" cy="650" r="468"/>
      </clipPath>
    </defs>

    <rect width="512" height="512" fill="url(#heroBg)"/>
    <circle cx="256" cy="650" r="590" fill="#101319" stroke="#232936" stroke-width="3"/>

    <g clip-path="url(#heroClip)">
      <path d="M -38.5 286.3 A 468 468 0 0 1 150.7 194 L 229 533.1 A 120 120 0 0 0 180.5 556.7 Z" fill="url(#heroCream)" opacity="0.36"/>
      <path d="M -38.5 286.3 A 468 468 0 0 1 150.7 194 L 157 221.3 A 440 440 0 0 0 -20.9 308.1 Z" fill="url(#heroGreen)" opacity="0.72"/>
      <path d="M 47.1 392 A 332 332 0 0 1 181.3 326.5 L 189.8 363.5 A 294 294 0 0 0 71 421.5 Z" fill="url(#heroGreen)" opacity="0.78"/>

      <path d="M 361.3 194 A 468 468 0 0 1 550.5 286.3 L 331.5 556.7 A 120 120 0 0 0 283 533.1 Z" fill="url(#heroCream)" opacity="0.36"/>
      <path d="M 361.3 194 A 468 468 0 0 1 550.5 286.3 L 532.9 308.1 A 440 440 0 0 0 355 221.3 Z" fill="url(#heroGreen)" opacity="0.72"/>
      <path d="M 330.7 326.5 A 332 332 0 0 1 464.9 392 L 441 421.5 A 294 294 0 0 0 322.2 363.5 Z" fill="url(#heroGreen)" opacity="0.78"/>

      <path d="M 150.7 194 A 468 468 0 0 1 361.3 194 L 283 533.1 A 120 120 0 0 0 229 533.1 Z" fill="url(#heroBlack)"/>
      <path d="M 150.7 194 A 468 468 0 0 1 361.3 194 L 355 221.3 A 440 440 0 0 0 157 221.3 Z" fill="url(#heroRed)"/>
      <path d="M 181.3 326.5 A 332 332 0 0 1 330.7 326.5 L 322.2 363.5 A 294 294 0 0 0 189.8 363.5 Z" fill="url(#heroRed)"/>

      <g fill="none" stroke="#94a3b8" stroke-width="3.5" stroke-opacity="0.75">
        <circle cx="256" cy="650" r="468"/>
        <circle cx="256" cy="650" r="440"/>
        <circle cx="256" cy="650" r="332"/>
        <circle cx="256" cy="650" r="294"/>
        <line x1="256" y1="650" x2="150.7" y2="194"/>
        <line x1="256" y1="650" x2="361.3" y2="194"/>
      </g>
    </g>

    <text x="256" y="152" text-anchor="middle" font-family="system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif" font-size="88" font-weight="800" letter-spacing="-2" fill="#f8fafc">20</text>
    <rect width="512" height="512" fill="url(#heroVig)"/>

    <circle class="hero-impact-glow" cx="256" cy="336" r="40" fill="url(#heroGlow)" opacity="0.85"/>
    <circle class="hero-impact-ring" cx="256" cy="336" r="26" fill="none" stroke="#fda4af" stroke-width="5" opacity="0"/>
    <circle cx="256" cy="336" r="5" fill="#4c0519"/>

    <g transform="translate(256, 336) rotate(42)">
      <g class="hero-dart" filter="url(#heroShadow)">
        <polygon points="0,0 -2.8,-50 2.8,-50" fill="url(#heroPoint)"/>
        <path d="M -2.8 -48 C -5.5 -52 -7.8 -60 -7.8 -68 L -7.8 -124 C -7.8 -129 -5.5 -133 -3.2 -135 L 3.2 -135 C 5.5 -133 7.8 -129 7.8 -124 L 7.8 -68 C 7.8 -60 5.5 -52 2.8 -48 Z" fill="url(#heroBarrel)"/>
        <g stroke="#1e293b" stroke-width="2.4" stroke-linecap="round">
          <line x1="-7.2" y1="-72" x2="7.2" y2="-72"/>
          <line x1="-7.2" y1="-84" x2="7.2" y2="-84"/>
          <line x1="-7.2" y1="-96" x2="7.2" y2="-96"/>
          <line x1="-7.2" y1="-108" x2="7.2" y2="-108"/>
          <line x1="-7.2" y1="-120" x2="7.2" y2="-120"/>
        </g>
        <rect x="-3.2" y="-186" width="6.4" height="52" rx="2" fill="#1e2430"/>
        <rect x="-1.2" y="-186" width="1.6" height="52" fill="#475569" opacity="0.6"/>
        <polygon points="0,-176 -28,-204 -24,-244 0,-252" fill="url(#heroFlightL)"/>
        <polygon points="0,-176 28,-204 24,-244 0,-252" fill="url(#heroFlightR)"/>
        <line x1="0" y1="-176" x2="0" y2="-252" stroke="#0f172a" stroke-width="2" stroke-opacity="0.45"/>
      </g>
    </g>
  </svg>`;
}

/* ---------- Marques Cricket (/, X, ⊗) ---------- */
export function getCricketMarkSVG(marks) {
  const m = Number(marks) || 0;
  let body = '';
  if (m === 1) {
    body = '<line x1="5" y1="19" x2="19" y2="5" stroke="currentColor" stroke-width="2.8" stroke-linecap="round"/>';
  } else if (m === 2) {
    body = '<line x1="5" y1="19" x2="19" y2="5" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/>' +
           '<line x1="5" y1="5" x2="19" y2="19" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/>';
  } else if (m >= 3) {
    body = '<circle cx="12" cy="12" r="8.5" fill="none" stroke="currentColor" stroke-width="2.2"/>' +
           '<line x1="7" y1="17" x2="17" y2="7" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/>' +
           '<line x1="7" y1="7" x2="17" y2="17" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/>';
  }
  return `<svg class="cricket-cell__mark" viewBox="0 0 24 24" aria-hidden="true">${body}</svg>`;
}

/* ---------- Mini-visuels SVG des 19 modes ---------- */
function miniBoardBase(extra = '') {
  return (
    `<svg viewBox="0 0 120 80" aria-hidden="true">` +
      `<circle cx="60" cy="40" r="33" fill="var(--bg-surface)" stroke="var(--border-strong)" stroke-width="2"/>` +
      `<circle cx="60" cy="40" r="24" fill="none" stroke="var(--border-strong)" stroke-width="1.2"/>` +
      `<circle cx="60" cy="40" r="15" fill="none" stroke="var(--border-strong)" stroke-width="1.2"/>` +
      `<circle cx="60" cy="40" r="5" fill="var(--bg-surface-3)"/>` +
      extra +
    `</svg>`
  );
}

export function getModeVisualSVG(modeId) {
  switch (modeId) {
    case 'x01':
      return `<svg viewBox="0 0 120 80" aria-hidden="true">
        <rect x="14" y="14" width="92" height="52" rx="12" fill="var(--bg-surface)" stroke="var(--accent)" stroke-width="2"/>
        <text x="60" y="45" text-anchor="middle" font-size="26" font-weight="900" fill="var(--text-primary)" font-family="var(--font-sans)">501</text>
        <path d="M36 55 H84" stroke="var(--accent)" stroke-width="3" stroke-linecap="round" stroke-dasharray="28 60"/>
        <circle cx="96" cy="24" r="4" fill="var(--accent)"/>
      </svg>`;

    case 'cricket':
      return `<svg viewBox="0 0 120 80" aria-hidden="true">
        <g stroke="var(--accent)" stroke-width="3" stroke-linecap="round" fill="none">
          <line x1="22" y1="54" x2="38" y2="30"/>
          <line x1="52" y1="54" x2="68" y2="30"/>
          <line x1="52" y1="30" x2="68" y2="54"/>
          <circle cx="90" cy="42" r="12" stroke="var(--success)"/>
          <line x1="83" y1="49" x2="97" y2="35" stroke="var(--success)"/>
          <line x1="83" y1="35" x2="97" y2="49" stroke="var(--success)"/>
        </g>
        <text x="60" y="19" text-anchor="middle" font-size="11" font-weight="800" fill="var(--text-muted)">20 · 19 · 18 · B</text>
      </svg>`;

    case 'countUp':
      return `<svg viewBox="0 0 120 80" aria-hidden="true">
        <rect x="20" y="48" width="14" height="18" rx="4" fill="var(--bg-surface-3)"/>
        <rect x="40" y="38" width="14" height="28" rx="4" fill="var(--info)"/>
        <rect x="60" y="28" width="14" height="38" rx="4" fill="var(--warning)"/>
        <rect x="80" y="16" width="14" height="50" rx="4" fill="var(--accent)"/>
        <polyline points="24 40 46 30 66 20 88 12" fill="none" stroke="var(--text-primary)" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" opacity="0.65"/>
      </svg>`;

    case 'freePlay':
      return miniBoardBase(
        `<circle cx="60" cy="40" r="5" fill="var(--accent)"/>
         <path d="M84 16 L63 37" stroke="var(--text-primary)" stroke-width="2.5" stroke-linecap="round"/>
         <polygon points="84,16 94,14 91,23" fill="var(--accent)"/>
         <polygon points="84,16 86,6 77,9" fill="var(--info)"/>`
      );

    case 'aroundTheClock':
      return miniBoardBase(
        `<path d="M60 11 A29 29 0 1 1 35 55" fill="none" stroke="var(--info)" stroke-width="3.2" stroke-linecap="round"/>
         <polygon points="31,49 41,53 33,61" fill="var(--info)"/>
         <text x="60" y="44" text-anchor="middle" font-size="11" font-weight="900" fill="var(--text-primary)">1→20</text>`
      );

    case 'bobs27':
      return miniBoardBase(
        `<circle cx="60" cy="40" r="28" fill="none" stroke="var(--warning)" stroke-width="5" stroke-dasharray="10 6"/>
         <text x="60" y="45" text-anchor="middle" font-size="16" font-weight="900" fill="var(--warning)">27</text>`
      );

    case 'hundredDarts':
      return `<svg viewBox="0 0 120 80" aria-hidden="true">
        <circle cx="60" cy="40" r="30" fill="var(--bg-surface)" stroke="var(--border-strong)" stroke-width="2"/>
        <circle cx="60" cy="40" r="30" fill="none" stroke="var(--success)" stroke-width="4" stroke-dasharray="135 190" transform="rotate(-90 60 40)"/>
        <text x="60" y="45" text-anchor="middle" font-size="18" font-weight="900" fill="var(--text-primary)">100</text>
      </svg>`;

    case 'game121':
      return `<svg viewBox="0 0 120 80" aria-hidden="true">
        <rect x="14" y="14" width="92" height="52" rx="12" fill="var(--bg-surface)" stroke="var(--info)" stroke-width="2"/>
        <text x="53" y="48" text-anchor="middle" font-size="25" font-weight="900" fill="var(--text-primary)" font-family="var(--font-sans)">121</text>
        <g stroke="var(--success)" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" fill="none">
          <line x1="88" y1="47" x2="88" y2="27"/>
          <polyline points="82 33 88 27 94 33"/>
        </g>
        <text x="88" y="58" text-anchor="middle" font-size="9" font-weight="800" fill="var(--success)" font-family="var(--font-sans)">+1</text>
      </svg>`;

    case 'catch40':
      return `<svg viewBox="0 0 120 80" aria-hidden="true">
        <rect x="14" y="14" width="92" height="52" rx="12" fill="var(--bg-surface)" stroke="var(--border-strong)" stroke-width="2"/>
        <text x="60" y="34" text-anchor="middle" font-size="11.5" font-weight="800" fill="var(--text-muted)" font-family="var(--font-sans)">61 → 100</text>
        <rect x="23" y="42" width="22" height="16" rx="5" fill="var(--accent-soft)" stroke="var(--accent)" stroke-width="1.4"/>
        <text x="34" y="53.5" text-anchor="middle" font-size="9" font-weight="900" fill="var(--accent)" font-family="var(--font-sans)">3pt</text>
        <rect x="49" y="42" width="22" height="16" rx="5" fill="var(--warning-soft)" stroke="var(--warning)" stroke-width="1.4"/>
        <text x="60" y="53.5" text-anchor="middle" font-size="9" font-weight="900" fill="var(--warning)" font-family="var(--font-sans)">2pt</text>
        <rect x="75" y="42" width="22" height="16" rx="5" fill="var(--bg-surface-3)" stroke="var(--border-strong)" stroke-width="1.4"/>
        <text x="86" y="53.5" text-anchor="middle" font-size="9" font-weight="900" fill="var(--text-secondary)" font-family="var(--font-sans)">1pt</text>
      </svg>`;

    case 'jdc':
      return `<svg viewBox="0 0 120 80" aria-hidden="true">
        <rect x="16" y="14" width="88" height="52" rx="12" fill="var(--bg-surface)" stroke="var(--warning)" stroke-width="2"/>
        <text x="60" y="41" text-anchor="middle" font-size="22" font-weight="900" letter-spacing="1" fill="var(--text-primary)" font-family="var(--font-sans)">JDC</text>
        <rect x="24" y="50" width="12" height="6" rx="3" fill="#e2e8f0"/>
        <rect x="39" y="50" width="12" height="6" rx="3" fill="#22c55e"/>
        <rect x="54" y="50" width="12" height="6" rx="3" fill="#f43f5e"/>
        <rect x="69" y="50" width="12" height="6" rx="3" fill="#38bdf8"/>
        <rect x="84" y="50" width="12" height="6" rx="3" fill="#0f172a" stroke="#64748b" stroke-width="1"/>
      </svg>`;

    case 'routine':
      return `<svg viewBox="0 0 120 80" aria-hidden="true">
        <line x1="30" y1="36" x2="90" y2="36" stroke="var(--border-strong)" stroke-width="3" stroke-linecap="round"/>
        <circle cx="30" cy="36" r="11.5" fill="var(--warning)"/>
        <text x="30" y="40" text-anchor="middle" font-size="11" font-weight="900" fill="#111318" font-family="var(--font-sans)">1</text>
        <circle cx="60" cy="36" r="11.5" fill="var(--info)"/>
        <text x="60" y="40" text-anchor="middle" font-size="11" font-weight="900" fill="#111318" font-family="var(--font-sans)">2</text>
        <circle cx="90" cy="36" r="11.5" fill="var(--success)"/>
        <text x="90" y="40" text-anchor="middle" font-size="11" font-weight="900" fill="#111318" font-family="var(--font-sans)">3</text>
        <text x="60" y="63" text-anchor="middle" font-size="9.5" font-weight="800" fill="var(--text-muted)" font-family="var(--font-sans)">3 ÉTAPES</text>
      </svg>`;

    case 'shanghai':
      return `<svg viewBox="0 0 120 80" aria-hidden="true">
        <path d="M60 66 L36 16 A54 54 0 0 1 84 16 Z" fill="var(--bg-surface)" stroke="var(--border-strong)" stroke-width="2"/>
        <path d="M38.5 21 A49 49 0 0 1 81.5 21" fill="none" stroke="var(--info)" stroke-width="5"/>
        <path d="M46 37 A32 32 0 0 1 74 37" fill="none" stroke="var(--warning)" stroke-width="5"/>
        <circle cx="60" cy="49" r="3.5" fill="var(--accent)"/>
        <circle cx="60" cy="34" r="3.5" fill="#fff"/>
        <circle cx="60" cy="19" r="3.5" fill="#fff"/>
      </svg>`;

    case 'killer':
      return `<svg viewBox="0 0 120 80" aria-hidden="true">
        <g transform="translate(0,4)">
          <path d="M32 48 C20 38 18 26 26 22 C30 20 32 24 32 24 C32 24 34 20 38 22 C46 26 44 38 32 48 Z" fill="var(--danger)"/>
          <path d="M60 48 C48 38 46 26 54 22 C58 20 60 24 60 24 C60 24 62 20 66 22 C74 26 72 38 60 48 Z" fill="var(--danger)"/>
          <path d="M88 48 C76 38 74 26 82 22 C86 20 88 24 88 24 C88 24 90 20 94 22 C102 26 100 38 88 48 Z" fill="var(--bg-surface-3)"/>
        </g>
        <text x="60" y="67" text-anchor="middle" font-size="11" font-weight="800" fill="var(--text-muted)">SURVIE</text>
      </svg>`;

    case 'halveIt':
      return `<svg viewBox="0 0 120 80" aria-hidden="true">
        <rect x="20" y="16" width="80" height="48" rx="12" fill="var(--bg-surface)" stroke="var(--border-strong)" stroke-width="2"/>
        <text x="60" y="48" text-anchor="middle" font-size="28" font-weight="900" fill="var(--warning)">÷ 2</text>
      </svg>`;

    case 'gotcha':
      return `<svg viewBox="0 0 120 80" aria-hidden="true">
        <circle cx="60" cy="40" r="24" fill="none" stroke="var(--accent)" stroke-width="2.5"/>
        <line x1="60" y1="10" x2="60" y2="24" stroke="var(--accent)" stroke-width="2.5" stroke-linecap="round"/>
        <line x1="60" y1="56" x2="60" y2="70" stroke="var(--accent)" stroke-width="2.5" stroke-linecap="round"/>
        <line x1="30" y1="40" x2="44" y2="40" stroke="var(--accent)" stroke-width="2.5" stroke-linecap="round"/>
        <line x1="76" y1="40" x2="90" y2="40" stroke="var(--accent)" stroke-width="2.5" stroke-linecap="round"/>
        <text x="60" y="44" text-anchor="middle" font-size="13" font-weight="900" fill="var(--text-primary)">=0</text>
      </svg>`;

    case 'domination':
      return `<svg viewBox="0 0 120 80" aria-hidden="true">
        <circle cx="60" cy="40" r="32" fill="var(--bg-surface)" stroke="var(--border-strong)" stroke-width="2"/>
        <path d="M60 40 L60 8 A32 32 0 0 1 92 40 Z" fill="#f43f5e" opacity="0.8"/>
        <path d="M60 40 L92 40 A32 32 0 0 1 60 72 Z" fill="#38bdf8" opacity="0.8"/>
        <path d="M60 40 L60 72 A32 32 0 0 1 28 40 Z" fill="#22c55e" opacity="0.8"/>
        <path d="M60 40 L28 40 A32 32 0 0 1 60 8 Z" fill="#f59e0b" opacity="0.5"/>
        <circle cx="60" cy="40" r="6" fill="var(--bg-surface)"/>
      </svg>`;

    case 'sniper':
      return miniBoardBase(
        `<circle cx="72" cy="28" r="9" fill="var(--accent-soft)" stroke="var(--accent)" stroke-width="2.5" stroke-dasharray="4 3"/>
         <circle cx="72" cy="28" r="2.5" fill="var(--accent)"/>`
      );

    case 'minefield':
      return miniBoardBase(
        `<circle cx="48" cy="30" r="6" fill="var(--danger)"/>
         <circle cx="72" cy="46" r="6" fill="var(--danger)"/>
         <g stroke="var(--danger)" stroke-width="2" stroke-linecap="round">
           <line x1="48" y1="21" x2="48" y2="39"/><line x1="39" y1="30" x2="57" y2="30"/>
           <line x1="72" y1="37" x2="72" y2="55"/><line x1="63" y1="46" x2="81" y2="46"/>
         </g>`
      );

    case 'challenge':
      return `<svg viewBox="0 0 120 80" aria-hidden="true">
        <rect x="34" y="16" width="52" height="48" rx="12" fill="var(--bg-surface)" stroke="var(--accent)" stroke-width="2"/>
        <circle cx="48" cy="30" r="4" fill="var(--accent)"/>
        <circle cx="72" cy="30" r="4" fill="var(--accent)"/>
        <circle cx="60" cy="40" r="4" fill="var(--warning)"/>
        <circle cx="48" cy="50" r="4" fill="var(--accent)"/>
        <circle cx="72" cy="50" r="4" fill="var(--accent)"/>
      </svg>`;

    default:
      return miniBoardBase();
  }
}

/* ---------- Schémas pédagogiques (règles & bulles "i") ---------- */
export function getSchemaSVG(schemaId) {
  const ring = (outer, inner, bull) => `<svg viewBox="0 0 100 100" aria-hidden="true">
    <circle cx="50" cy="50" r="44" fill="var(--bg-surface-3)" stroke="var(--border-strong)" stroke-width="1.5"/>
    <circle cx="50" cy="50" r="40" fill="none" stroke="${outer || 'var(--bg-surface-2)'}" stroke-width="7"/>
    <circle cx="50" cy="50" r="26" fill="none" stroke="${inner || 'var(--bg-surface-2)'}" stroke-width="7"/>
    <circle cx="50" cy="50" r="8" fill="${bull || 'var(--bg-surface-2)'}"/>
  </svg>`;

  switch (schemaId) {
    case 'double_out':
    case 'double_in':
      return ring('var(--accent)', 'rgba(128,128,128,0.2)', 'var(--accent)');
    case 'master_out':
      return ring('var(--accent)', 'var(--warning)', 'var(--accent)');
    case 'straight_out':
      return `<svg viewBox="0 0 100 100" aria-hidden="true">
        <circle cx="50" cy="50" r="43" fill="var(--success-soft)" stroke="var(--success)" stroke-width="3"/>
        <text x="50" y="55" text-anchor="middle" font-size="13" font-weight="900" fill="var(--success)">TOUT</text>
      </svg>`;
    case 'x01_out':
      return `<svg viewBox="0 0 160 64" aria-hidden="true">
        <rect x="6" y="12" width="42" height="40" rx="8" fill="var(--bg-surface-2)" stroke="var(--border-strong)"/>
        <text x="27" y="37" text-anchor="middle" font-size="14" font-weight="900" fill="var(--text-primary)">501</text>
        <line x1="54" y1="32" x2="104" y2="32" stroke="var(--accent)" stroke-width="3" stroke-linecap="round"/>
        <polyline points="96 24 106 32 96 40" fill="none" stroke="var(--accent)" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>
        <rect x="112" y="12" width="42" height="40" rx="8" fill="var(--accent-soft)" stroke="var(--accent)" stroke-width="2"/>
        <text x="133" y="38" text-anchor="middle" font-size="18" font-weight="900" fill="var(--accent)">0</text>
      </svg>`;
    case 'cricket_zones':
      return `<svg viewBox="0 0 180 56" aria-hidden="true">
        ${['20', '19', '18', '17', '16', '15', 'B'].map((lbl, i) => `
          <rect x="${4 + i * 25}" y="10" width="21" height="36" rx="5" fill="${i === 6 ? 'var(--accent-soft)' : 'var(--bg-surface-2)'}" stroke="${i === 6 ? 'var(--accent)' : 'var(--border-strong)'}"/>
          <text x="${14.5 + i * 25}" y="33" text-anchor="middle" font-size="11" font-weight="900" fill="var(--text-primary)">${lbl}</text>
        `).join('')}
      </svg>`;
    case 'cricket_cutthroat':
      return `<svg viewBox="0 0 100 100" aria-hidden="true">
        <circle cx="50" cy="50" r="42" fill="var(--danger-soft)" stroke="var(--danger)" stroke-width="2.5"/>
        <text x="50" y="45" text-anchor="middle" font-size="18" font-weight="900" fill="var(--danger)">+PTS</text>
        <text x="50" y="65" text-anchor="middle" font-size="10" font-weight="800" fill="var(--text-secondary)">ADVERSAIRE</text>
      </svg>`;
    default:
      return '';
  }
}

/* ---------- Courbe d'évolution SVG ---------- */
export function createTrendChartSVG(points) {
  const list = Array.isArray(points) ? points : [];
  if (list.length < 2) {
    return `<div class="empty-state text-xs" style="padding:14px 8px;">Joue au moins 2 parties dans ce mode pour afficher la courbe d’évolution.</div>`;
  }

  const W = 320;
  const H = 128;
  const padL = 34;
  const padR = 12;
  const padT = 14;
  const padB = 22;
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;

  const vals = list.map((p) => Number(p.value) || 0);
  let min = Math.min(...vals);
  let max = Math.max(...vals);
  if (min === max) {
    min = min >= 0 ? Math.max(0, min - 5) : min - 5;
    max = max + 5;
  } else {
    const margin = (max - min) * 0.12;
    min = min >= 0 ? Math.max(0, min - margin) : min - margin;
    max = max + margin;
  }

  const coords = vals.map((v, i) => {
    const x = padL + (i / (vals.length - 1)) * plotW;
    const y = padT + (1 - (v - min) / (max - min)) * plotH;
    return { x: Number(x.toFixed(1)), y: Number(y.toFixed(1)), v };
  });

  const linePoints = coords.map((c) => `${c.x},${c.y}`).join(' ');
  const areaPoints = `${padL},${padT + plotH} ${linePoints} ${coords[coords.length - 1].x},${padT + plotH}`;
  const midVal = (min + max) / 2;
  const fmtTick = (n) => (Math.abs(n) >= 100 ? Math.round(n) : Number(n.toFixed(1)));

  const grid = [
    { y: padT, label: fmtTick(max) },
    { y: padT + plotH / 2, label: fmtTick(midVal) },
    { y: padT + plotH, label: fmtTick(min) }
  ];

  return (
    `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Courbe d'évolution">` +
      grid.map((g) =>
        `<line x1="${padL}" y1="${g.y}" x2="${W - padR}" y2="${g.y}" stroke="var(--border)" stroke-dasharray="3 3"/>` +
        `<text x="${padL - 6}" y="${g.y + 3}" text-anchor="end" font-size="9.5" fill="var(--text-muted)">${g.label}</text>`
      ).join('') +
      `<polygon points="${areaPoints}" fill="var(--accent)" fill-opacity="0.14"/>` +
      `<polyline points="${linePoints}" fill="none" stroke="var(--accent)" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>` +
      coords.map((c) =>
        `<circle cx="${c.x}" cy="${c.y}" r="3.2" fill="var(--bg-surface)" stroke="var(--accent)" stroke-width="2"><title>${c.v}</title></circle>`
      ).join('') +
      `<text x="${padL}" y="${H - 5}" font-size="9" fill="var(--text-muted)">#1</text>` +
      `<text x="${W - padR}" y="${H - 5}" text-anchor="end" font-size="9" fill="var(--text-muted)">#${vals.length}</text>` +
    `</svg>`
  );
}
