/* ==========================================================================
   TRIPLE 20 — Entraînement solo : barèmes & grades (Débutant → Pro)
   ========================================================================== */

export const TRAINING_MODE_IDS = [
  'routine',
  'game121',
  'catch40',
  'jdc',
  'bobs27',
  'hundredDarts'
];

const TRAINING_SET = new Set(TRAINING_MODE_IDS);

export const TRAINING_GRADES = [
  { id: 'beginner', level: 1, label: 'Débutant', color: '#94a3b8', bg: 'rgba(148, 163, 184, 0.16)' },
  { id: 'intermediate', level: 2, label: 'Intermédiaire', color: '#22c55e', bg: 'rgba(34, 197, 94, 0.16)' },
  { id: 'confirmed', level: 3, label: 'Confirmé', color: '#38bdf8', bg: 'rgba(56, 189, 248, 0.16)' },
  { id: 'expert', level: 4, label: 'Expert', color: '#f59e0b', bg: 'rgba(245, 158, 11, 0.18)' },
  { id: 'pro', level: 5, label: 'Pro', color: '#f43f5e', bg: 'rgba(244, 63, 94, 0.18)' }
];

export function isTrainingMode(modeId) {
  return TRAINING_SET.has(modeId);
}

function pickFromThresholds(value, thresholds, formatNext) {
  let idx = 0;
  for (let i = 0; i < thresholds.length; i++) {
    if (value >= thresholds[i]) idx = i + 1;
    else break;
  }
  const base = TRAINING_GRADES[idx];
  const nextBase = idx < TRAINING_GRADES.length - 1 ? TRAINING_GRADES[idx + 1] : null;
  const nextThreshold = idx < thresholds.length ? thresholds[idx] : null;
  return {
    ...base,
    metricValue: value,
    sublabel: '',
    nextLabel: nextBase ? nextBase.label : null,
    nextHint: nextBase && nextThreshold !== null && formatNext ? formatNext(nextThreshold, nextBase.label) : ''
  };
}

/**
 * Évalue le grade d'une session d'entraînement.
 * Retourne null si la session est trop courte pour être notée équitablement.
 */
export function evaluateTrainingGrade(modeId, modeStats, options = {}) {
  const m = modeStats || {};

  if (modeId === 'game121') {
    const cleared = Number(m.cleared) || 0;
    const failed = Number(m.failed) || 0;
    const attemptsDone = Number(m.attemptsDone ?? (cleared + failed)) || 0;
    if (attemptsDone < 3) return null;

    const rate = Math.round((cleared / attemptsDone) * 100);
    const dpa = Number(m.dartsPerAttempt ?? options.dartsPerAttempt) || 9;
    const thresholds = dpa <= 6
      ? [10, 25, 45, 65]
      : dpa >= 12
        ? [25, 45, 70, 85]
        : [15, 35, 60, 80];

    return pickFromThresholds(rate, thresholds, (t, lbl) => `${lbl} dès ${t} % de sorties`);
  }

  if (modeId === 'catch40') {
    const targetsDone = Number(m.targetsDone) || 0;
    if (targetsDone < 5) return null;

    const score = Number(m.score) || 0;
    const normalized = Math.round((score / targetsDone) * 40);
    const thresholds = [16, 35, 60, 85];

    return pickFromThresholds(normalized, thresholds, (t, lbl) => {
      if (targetsDone === 40) return `${lbl} dès ${t} pts`;
      const scaled = Math.ceil((t / 40) * targetsDone);
      return `${lbl} dès ${scaled} pts (éq. ${t}/40)`;
    });
  }

  if (modeId === 'jdc') {
    if (m.finished === false) return null;
    const score = Number(m.score) || 0;
    const thresholds = [200, 400, 600, 850];
    const colors = ['Blanc', 'Vert', 'Rouge', 'Bleu', 'Noir'];
    const grade = pickFromThresholds(score, thresholds, (t, lbl) => `${lbl} dès ${t} pts`);
    grade.sublabel = `Couleur ${colors[grade.level - 1]}`;
    return grade;
  }

  if (modeId === 'routine') {
    const stepsDone = Number(m.stepsDone) || 0;
    if (!m.finished && stepsDone < 3) return null;
    const score = Number(m.score) || 0;
    const thresholds = [25, 45, 65, 83];
    return pickFromThresholds(score, thresholds, (t, lbl) => `${lbl} dès ${t}/100`);
  }

  if (modeId === 'bobs27') {
    const score = Number(m.score ?? 27);
    const thresholds = [27, 100, 250, 450];
    return pickFromThresholds(score, thresholds, (t, lbl) => `${lbl} dès ${t} pts`);
  }

  if (modeId === 'hundredDarts') {
    const accuracy = Number(m.accuracy) || 0;
    const isBull = Number(options?.target) === 25;
    const thresholds = isBull ? [12, 25, 40, 55] : [25, 45, 65, 80];
    return pickFromThresholds(accuracy, thresholds, (t, lbl) => `${lbl} dès ${t} % de réussite`);
  }

  return null;
}

/**
 * Retourne le meilleur grade atteint par un profil sur un exercice donné.
 */
export function getBestTrainingGrade(history, profileId, modeId) {
  if (!Array.isArray(history) || !profileId || !isTrainingMode(modeId)) return null;
  let best = null;

  for (const entry of history) {
    if (entry.recordStats === false || entry.modeId !== modeId) continue;
    const pl = entry.players?.find((p) => p.profileId === profileId && !p.isGuest);
    if (!pl) continue;
    const grade = evaluateTrainingGrade(modeId, pl.modeStats, entry.options);
    if (!grade) continue;

    if (
      !best ||
      grade.level > best.level ||
      (grade.level === best.level && grade.metricValue > best.metricValue)
    ) {
      best = grade;
    }
  }

  return best;
}
