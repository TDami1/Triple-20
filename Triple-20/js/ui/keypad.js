/* ==========================================================================
   TRIPLE 20 — Pavé de boutons rapide (alternatif à la cible)
   ========================================================================== */

import { createDart } from '../core/state.js';

export function createKeypad({ container, onDart, onInteractionStart }) {
  const root = document.createElement('div');
  root.className = 'keypad';

  let modifier = 1; // 1 = simple, 2 = double, 3 = triple
  let locked = false;
  let lastSuggested = [];

  // Modificateurs
  const modsRow = document.createElement('div');
  modsRow.className = 'keypad__mods';
  const btnDouble = makeBtn('Double (×2)', 'kp-btn kp-btn--mod', { mod: '2' });
  const btnTriple = makeBtn('Triple (×3)', 'kp-btn kp-btn--mod', { mod: '3' });
  modsRow.append(btnDouble, btnTriple);
  root.appendChild(modsRow);

  // Grille 1 à 20 (4 lignes de 5)
  const numButtons = new Map();
  for (let rowIdx = 0; rowIdx < 4; rowIdx++) {
    const row = document.createElement('div');
    row.className = 'keypad__row';
    for (let col = 1; col <= 5; col++) {
      const num = rowIdx * 5 + col;
      const btn = makeBtn(String(num), 'kp-btn tabular', { num: String(num) });
      numButtons.set(num, btn);
      row.appendChild(btn);
    }
    root.appendChild(row);
  }

  // Touches spéciales
  const specials = document.createElement('div');
  specials.className = 'keypad__specials';
  const btnBull = makeBtn('25', 'kp-btn kp-btn--bull tabular', { special: 'SBULL' });
  const btnBullseye = makeBtn('50', 'kp-btn kp-btn--bullseye tabular', { special: 'DBULL' });
  const btnMiss = makeBtn('Miss', 'kp-btn kp-btn--miss', { special: 'MISS' });
  specials.append(btnBull, btnBullseye, btnMiss);
  root.appendChild(specials);

  container.appendChild(root);

  function makeBtn(label, className, dataset = {}) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = className;
    btn.textContent = label;
    for (const [k, v] of Object.entries(dataset)) {
      btn.dataset[k] = v;
    }
    return btn;
  }

  function syncModifierUI() {
    btnDouble.classList.toggle('is-active', modifier === 2);
    btnTriple.classList.toggle('is-active', modifier === 3);
    btnDouble.setAttribute('aria-pressed', String(modifier === 2));
    btnTriple.setAttribute('aria-pressed', String(modifier === 3));
  }

  function syncSuggestions() {
    btnDouble.classList.remove('is-suggested');
    btnTriple.classList.remove('is-suggested');
    btnBull.classList.remove('is-suggested');
    btnBullseye.classList.remove('is-suggested');
    numButtons.forEach((btn) => btn.classList.remove('is-suggested'));

    for (const item of lastSuggested) {
      if (item === 'ALL_DOUBLE') {
        btnDouble.classList.add('is-suggested');
        btnBullseye.classList.add('is-suggested');
      } else if (item === 'ALL_TRIPLE') {
        btnTriple.classList.add('is-suggested');
      } else if (item === 'ANY_BULL') {
        btnBull.classList.add('is-suggested');
        btnBullseye.classList.add('is-suggested');
      } else if (item === 'SBULL') {
        btnBull.classList.add('is-suggested');
      } else if (item === 'DBULL') {
        btnBullseye.classList.add('is-suggested');
      } else if (typeof item === 'string' && item.startsWith('SECTOR_')) {
        const n = Number(item.slice(7));
        numButtons.get(n)?.classList.add('is-suggested');
      } else if (typeof item === 'string') {
        const match = /^([SDT])(\d{1,2})$/.exec(item);
        if (match) {
          const [, prefix, numStr] = match;
          if (prefix === 'D') btnDouble.classList.add('is-suggested');
          if (prefix === 'T') btnTriple.classList.add('is-suggested');
          numButtons.get(Number(numStr))?.classList.add('is-suggested');
        }
      }
    }
  }

  function handleClick(e) {
    const btn = e.target.closest('button');
    if (!btn || !root.contains(btn) || locked) return;

    onInteractionStart?.();

    if (btn.dataset.mod) {
      const chosen = Number(btn.dataset.mod);
      modifier = modifier === chosen ? 1 : chosen;
      syncModifierUI();
      return;
    }

    if (btn.dataset.special) {
      const code = btn.dataset.special;
      modifier = 1;
      syncModifierUI();
      if (code === 'SBULL') onDart?.(createDart(25, 1, 'bull'));
      else if (code === 'DBULL') onDart?.(createDart(25, 2, 'bullseye'));
      else onDart?.(createDart(0, 0));
      return;
    }

    if (btn.dataset.num) {
      const sector = Number(btn.dataset.num);
      const mult = modifier;
      modifier = 1;
      syncModifierUI();
      const ring = mult === 3 ? 'triple' : mult === 2 ? 'double' : 'single';
      onDart?.(createDart(sector, mult, ring));
    }
  }

  root.addEventListener('click', handleClick);

  function update(state = {}) {
    locked = Boolean(state.locked);
    root.classList.toggle('is-locked', locked);
    lastSuggested = Array.isArray(state.suggested) ? state.suggested : [];
    syncSuggestions();
  }

  function resetModifier() {
    modifier = 1;
    syncModifierUI();
  }

  function destroy() {
    root.removeEventListener('click', handleClick);
    root.remove();
  }

  syncModifierUI();
  return { update, resetModifier, destroy, element: root };
}