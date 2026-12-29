/* ==========================================================================
   TRIPLE 20 — Aide au Checkout (X01 : Double-Out, Master-Out, Straight-Out)
   ========================================================================== */

const DOUBLE_PRIORITY = [
  'D16', 'D20', 'D8', 'D10', 'D12', 'D4', 'D18', 'D14', 'D6', 'D2',
  'DBULL', 'D15', 'D19', 'D17', 'D13', 'D11', 'D9', 'D7', 'D5', 'D3', 'D1'
];

const ALL_DARTS = [];
for (let n = 1; n <= 20; n++) {
  ALL_DARTS.push({ code: `S${n}`, score: n, mult: 1, sector: n });
  ALL_DARTS.push({ code: `D${n}`, score: n * 2, mult: 2, sector: n });
  ALL_DARTS.push({ code: `T${n}`, score: n * 3, mult: 3, sector: n });
}
ALL_DARTS.push({ code: 'SBULL', score: 25, mult: 1, sector: 25 });
ALL_DARTS.push({ code: 'DBULL', score: 50, mult: 2, sector: 25 });

const DART_BY_CODE = new Map(ALL_DARTS.map((d) => [d.code, d]));

function setupCost(dart) {
  if (dart.mult === 1 && dart.sector <= 20) {
    // Préfère un simple élevé (plus familier) mais toujours très peu coûteux
    return 10 + (20 - dart.sector) * 0.25;
  }
  if (dart.code === 'SBULL') return 24;
  if (dart.mult === 3) {
    return 40 + (20 - dart.sector) * 0.45;
  }
  if (dart.mult === 2 && dart.sector <= 20) {
    return 55 + (20 - dart.sector) * 0.35;
  }
  // DBULL en préparation (dernier recours)
  return 72;
}

function finishCost(dart, rule) {
  if (rule === 'double') {
    const idx = DOUBLE_PRIORITY.indexOf(dart.code);
    return idx === -1 ? Infinity : idx * 3.2;
  }
  if (rule === 'master') {
    if (dart.mult === 2) {
      const idx = DOUBLE_PRIORITY.indexOf(dart.code);
      return (idx === -1 ? 40 : idx * 2.5);
    }
    if (dart.mult === 3) {
      return 18 + (20 - dart.sector) * 0.6;
    }
    return Infinity;
  }
  // Straight-Out : un simple est idéal, sinon double, puis triple
  if (dart.mult === 1 && dart.sector <= 20) return (20 - dart.sector) * 0.2;
  if (dart.code === 'SBULL') return 8;
  if (dart.mult === 2 && dart.sector <= 20) return 14 + (20 - dart.sector) * 0.3;
  if (dart.mult === 3) return 22 + (20 - dart.sector) * 0.4;
  return 30;
}

function getFinishers(rule) {
  if (rule === 'double') return ALL_DARTS.filter((d) => d.mult === 2);
  if (rule === 'master') return ALL_DARTS.filter((d) => d.mult === 2 || d.mult === 3);
  return ALL_DARTS;
}

// Précalcul paresseux des meilleures combinaisons de préparation (1 et 2 fléchettes)
let bestSetup1 = null;
let bestSetup2 = null;

function ensureSetupTables() {
  if (bestSetup1 && bestSetup2) return;
  bestSetup1 = new Map();
  bestSetup2 = new Map();

  for (const d of ALL_DARTS) {
    const cost = setupCost(d);
    const prev = bestSetup1.get(d.score);
    if (!prev || cost < prev.cost) {
      bestSetup1.set(d.score, { codes: [d.code], cost });
    }
  }

  for (let i = 0; i < ALL_DARTS.length; i++) {
    const a = ALL_DARTS[i];
    const ca = setupCost(a);
    for (let j = i; j < ALL_DARTS.length; j++) {
      const b = ALL_DARTS[j];
      const sum = a.score + b.score;
      const cost = ca + setupCost(b);
      const prev = bestSetup2.get(sum);
      if (!prev || cost < prev.cost) {
        // Place la fléchette la plus forte en premier
        const ordered = a.score >= b.score ? [a.code, b.code] : [b.code, a.code];
        bestSetup2.set(sum, { codes: ordered, cost });
      }
    }
  }
}

const cache = new Map();

/**
 * Retourne le meilleur chemin de checkout (ex. ['T20', 'T20', 'D20']) ou null.
 * @param {number} remaining Score restant
 * @param {number} dartsLeft Fléchettes restantes dans la volée (1 à 3)
 * @param {'double'|'master'|'straight'} rule Règle de sortie
 * @returns {string[]|null}
 */
export function getCheckout(remaining, dartsLeft = 3, rule = 'double') {
  const rem = Number(remaining);
  const left = Math.min(3, Math.max(0, Number(dartsLeft) || 0));
  if (!Number.isInteger(rem) || rem <= 0 || rem > 180 || left === 0) return null;
  if (rule === 'double' && (rem > 170 || rem === 1)) return null;
  if (rule === 'master' && rem === 1) return null;

  const key = `${rule}:${rem}:${left}`;
  if (cache.has(key)) {
    const hit = cache.get(key);
    return hit ? [...hit] : null;
  }

  // Classique Double-Out : à 50 avec 2 ou 3 flèches, S18 + D16 est plus sûr que DBULL direct
  if (rule === 'double' && rem === 50 && left >= 2) {
    const safe50 = ['S18', 'D16'];
    cache.set(key, safe50);
    return [...safe50];
  }

  ensureSetupTables();
  const finishers = getFinishers(rule);

  let best = null;

  // 1 fléchette
  for (const fin of finishers) {
    if (fin.score !== rem) continue;
    const cost = finishCost(fin, rule);
    if (!best || cost < best.cost) {
      best = { codes: [fin.code], cost };
    }
  }
  if (best) {
    cache.set(key, best.codes);
    return [...best.codes];
  }

  // 2 fléchettes
  if (left >= 2) {
    for (const fin of finishers) {
      const need = rem - fin.score;
      if (need <= 0) continue;
      const s1 = bestSetup1.get(need);
      if (!s1) continue;
      const cost = s1.cost + finishCost(fin, rule);
      if (!best || cost < best.cost) {
        best = { codes: [...s1.codes, fin.code], cost };
      }
    }
    if (best) {
      cache.set(key, best.codes);
      return [...best.codes];
    }
  }

  // 3 fléchettes
  if (left >= 3) {
    for (const fin of finishers) {
      const need = rem - fin.score;
      if (need <= 0) continue;
      const s2 = bestSetup2.get(need);
      if (!s2) continue;
      const cost = s2.cost + finishCost(fin, rule);
      if (!best || cost < best.cost) {
        best = { codes: [...s2.codes, fin.code], cost };
      }
    }
  }

  const result = best ? best.codes : null;
  cache.set(key, result);
  return result ? [...result] : null;
}

export function isCheckoutPossible(remaining, dartsLeft = 3, rule = 'double') {
  return getCheckout(remaining, dartsLeft, rule) !== null;
}

export function formatCheckoutCode(code) {
  if (code === 'DBULL') return 'BULL';
  if (code === 'SBULL') return '25';
  const dart = DART_BY_CODE.get(code);
  return dart ? dart.code : code;
}