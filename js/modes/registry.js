/* ==========================================================================
   TRIPLE 20 — Registre des modes de jeu & Catégories
   ========================================================================== */

import { x01Mode } from './x01.js';
import { cricketMode } from './cricket.js';
import { countUpMode } from './countUp.js';
import { freePlayMode } from './freePlay.js';

export const MODE_CATEGORIES = [
  { id: 'all', label: 'Tous' },
  { id: 'classic', label: 'Classiques' },
  { id: 'training', label: 'Entraînement' },
  { id: 'fun', label: 'Fun' },
  { id: 'custom', label: 'Créations' },
  { id: 'free', label: 'Libre' }
];

// Aperçus des modes à venir (Vagues 2 et 3) — visuels et règles déjà consultables
const UPCOMING_MODES = [
  {
    id: 'aroundTheClock',
    name: 'Tour d’horloge',
    category: 'training',
    available: false,
    shortDesc: 'Touche tous les numéros de 1 à 20 dans l’ordre.',
    minPlayers: 1,
    maxPlayers: 8,
    supportsTeams: false,
    duration: '10 min',
    rules: {
      goal: 'Parcourir la cible du 1 au 20 dans l’ordre (avec la Bulle en option).',
      howTo: [
        'Chaque joueur commence sur le numéro 1 et passe au suivant dès qu’il le touche.',
        'Options prévues : tout le secteur, uniquement les doubles, uniquement les triples, et le bonus de saut (×2 = +2, ×3 = +3).'
      ],
      win: 'Le premier à valider le 20 (ou la Bulle) remporte la partie.'
    }
  },
  {
    id: 'bobs27',
    name: 'Bob’s 27',
    category: 'training',
    available: false,
    shortDesc: 'L’entraînement culte dédié aux doubles.',
    minPlayers: 1,
    maxPlayers: 8,
    supportsTeams: false,
    duration: '10 min',
    rules: {
      goal: 'Terminer la série du Double 1 au Double 20 avec le meilleur score sans tomber à 0.',
      howTo: [
        'Tu démarres avec 27 points. Tour 1 : vise le D1 ; tour 2 : le D2, jusqu’au D20.',
        'Chaque double touché ajoute sa valeur. Si les 3 fléchettes ratent, tu perds la valeur de ce double.'
      ],
      win: 'Atteins le bout des 20 tours avec le score le plus élevé (option score négatif prévue).'
    }
  },
  {
    id: 'hundredDarts',
    name: '100 fléchettes',
    category: 'training',
    available: false,
    shortDesc: 'Travaille la régularité sur une seule zone choisie.',
    minPlayers: 1,
    maxPlayers: 8,
    supportsTeams: false,
    duration: '15 min',
    rules: {
      goal: 'Toucher un maximum de fois une zone cible définie sur un nombre fixe de fléchettes.',
      howTo: [
        'Choisis une cible unique (ex. le 20, le T20 ou la Bulle) et un volume (30, 50 ou 100 fléchettes).',
        'L’application suit ton score et ton taux de réussite en direct.'
      ],
      win: 'Bats ton record personnel ou réalise le meilleur score du groupe.'
    }
  },
  {
    id: 'shanghai',
    name: 'Shanghai',
    category: 'fun',
    available: false,
    shortDesc: 'Un numéro par tour. Simple + Double + Triple = KO.',
    minPlayers: 1,
    maxPlayers: 8,
    supportsTeams: false,
    duration: '10 min',
    rules: {
      goal: 'Marquer le plus de points sur 7 ou 20 tours — ou réussir un Shanghai pour gagner sur-le-champ.',
      howTo: [
        'Au tour 1, seul le 1 compte ; au tour 2, seul le 2, etc.',
        'Réaliser un Simple, un Double et un Triple du numéro du tour dans la même volée déclenche un Shanghai.'
      ],
      win: 'Victoire immédiate sur un Shanghai, sinon le plus haut score à la fin.'
    }
  },
  {
    id: 'killer',
    name: 'Killer',
    category: 'fun',
    available: false,
    shortDesc: 'Deviens Killer et élimine les vies des autres.',
    minPlayers: 3,
    maxPlayers: 8,
    supportsTeams: false,
    duration: '15 min',
    rules: {
      goal: 'Être le dernier joueur encore en vie.',
      howTo: [
        'Chaque joueur reçoit un numéro personnel et doit le toucher le nombre de fois requis pour devenir Killer.',
        'Une fois Killer, vise les numéros des adversaires pour leur retirer des vies.'
      ],
      win: 'Le dernier survivant remporte la partie.'
    }
  },
  {
    id: 'halveIt',
    name: 'Halve-It',
    category: 'fun',
    available: false,
    shortDesc: 'Remplis le contrat du tour ou ton score est divisé par 2.',
    minPlayers: 1,
    maxPlayers: 8,
    supportsTeams: true,
    duration: '10 min',
    rules: {
      goal: 'Finir avec le plus gros score malgré la menace permanente de la division par 2.',
      howTo: [
        'Chaque tour impose une zone à toucher (ex. 20, 16, Double, Triple, Bulle).',
        'Si au moins une fléchette réussit, les points s’ajoutent. Si les 3 ratent, ton total est divisé par 2.'
      ],
      win: 'Le plus haut score à l’issue du dernier contrat gagne.'
    }
  },
  {
    id: 'gotcha',
    name: 'Gotcha!',
    category: 'fun',
    available: false,
    shortDesc: 'Monte à 301 pile et renvoie tes adversaires à 0.',
    minPlayers: 2,
    maxPlayers: 8,
    supportsTeams: false,
    duration: '10–15 min',
    rules: {
      goal: 'Atteindre exactement 301 points en partant de 0.',
      howTo: [
        'Tes points s’additionnent à chaque volée. Dépasser 301 annule la volée.',
        'Si tu tombes sur le score exact d’un adversaire, il retombe immédiatement à 0.'
      ],
      win: 'Le premier à atteindre 301 pile remporte la partie.'
    }
  },
  {
    id: 'domination',
    name: 'Domination',
    category: 'custom',
    available: false,
    shortDesc: 'Capture et colorie les secteurs de la cible.',
    minPlayers: 2,
    maxPlayers: 8,
    supportsTeams: true,
    duration: '10–15 min',
    rules: {
      goal: 'Contrôler le plus grand nombre de secteurs (1 à 20 + Bulle) à la fin des tours.',
      howTo: [
        'Touche un secteur libre pour le capturer : il prend directement ta couleur sur la cible.',
        'Tu peux voler un secteur adverse en le battant selon la règle choisie (multiplicateur supérieur ou touches).'
      ],
      win: 'Le joueur ou l’équipe qui possède le plus de territoires gagne.'
    }
  },
  {
    id: 'sniper',
    name: 'Le Sniper',
    category: 'custom',
    available: false,
    shortDesc: 'Zones aléatoires à toucher selon ta difficulté.',
    minPlayers: 1,
    maxPlayers: 8,
    supportsTeams: false,
    duration: '5–10 min',
    rules: {
      goal: 'Enchaîner un maximum de contrats aléatoires allumés sur la cible.',
      howTo: [
        'La cible illumine une zone précise au hasard (Facile : simple, Moyen : double/bulle, Dur : triple).',
        'Chaque touche rapporte un point et fait grimper ton combo.'
      ],
      win: 'Le meilleur score (ou le dernier joueur avec des vies) l’emporte.'
    }
  },
  {
    id: 'minefield',
    name: 'Champ de mines',
    category: 'custom',
    available: false,
    shortDesc: 'Score un maximum en évitant les secteurs piégés.',
    minPlayers: 1,
    maxPlayers: 8,
    supportsTeams: true,
    duration: '10 min',
    rules: {
      goal: 'Cumuler le plus de points possible sans déclencher les mines.',
      howTo: [
        'Des secteurs pièges sont placés (visibles ou cachés selon la variante).',
        'Toucher une mine applique une pénalité et révèle sa position.'
      ],
      win: 'Le plus haut score à la fin des tours remporte la partie.'
    }
  },
  {
    id: 'challenge',
    name: 'Le Défi',
    category: 'custom',
    available: false,
    shortDesc: '5 mini-épreuves express tirées au sort.',
    minPlayers: 1,
    maxPlayers: 8,
    supportsTeams: true,
    duration: '5–10 min',
    rules: {
      goal: 'Remporter un maximum des 5 mini-défis tirés au hasard.',
      howTo: [
        'Chaque tour propose une contrainte fun (score pair, 3 couleurs différentes, moins de 15 sans Miss…).',
        'Réussir le défi rapporte un point pour la manche.'
      ],
      win: 'Le joueur ou l’équipe avec le plus de défis réussis gagne.'
    }
  }
];

export const MODES = [
  x01Mode,
  cricketMode,
  countUpMode,
  freePlayMode,
  ...UPCOMING_MODES
];

const MODE_MAP = new Map(MODES.map((m) => [m.id, m]));

export function getAllModes() {
  return MODES;
}

export function getAvailableModes() {
  return MODES.filter((m) => m.available);
}

export function getModeById(id) {
  return MODE_MAP.get(id) || null;
}