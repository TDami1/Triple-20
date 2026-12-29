# Triple 20

Application web progressive (PWA) de comptage de points pour fléchettes traditionnelles (pointes acier / sisal).  
Zéro pub, zéro serveur, zéro abonnement — 100 % HTML / CSS / JavaScript natif (modules ES6).

## Fonctionnalités principales

- **Cible SVG interactive** avec loupe tactile à une main, surbrillance évolutive (`×1`, `×2`, `×3`) et anneau extérieur noir pour les *Miss*.
- **Double mode de saisie** (cible ou pavé rapide), mémorisé indépendamment pour chaque joueur.
- **Écran de jeu sans scroll** (`100dvh`), adaptatif mobile (portrait) et tablette/PC (paysage 2 colonnes).
- **4 thèmes d'interface** (Carbone, Tournoi TV, Pub Anglais, Clair) et **3 thèmes de cible** indépendants.
- **Audio, vibrations & voix** non-bloquants (Web Audio API, Vibration API, Web Speech API) + maintien d'écran (Wake Lock).
- **Profils & invités** (1 à 8 joueurs, chacun pour soi ou équipes, ordre manuel, aléatoire ou *Tir au centre*).
- **Statistiques strictement par mode** : records, répartition, heatmap par zone, courbe d'évolution et historique des parties.
- **Export / Import JSON** des données stockées localement (`localStorage`).

## Déploiement sur GitHub Pages

1. Pousser l'ensemble des fichiers sur la branche `main`.
2. Aller dans **Settings → Pages**.
3. Sous **Build and deployment**, choisir **Deploy from a branch**, sélectionner `main` et `/ (root)`, puis enregistrer.
4. Ouvrir l'URL fournie depuis ton téléphone et choisir **Ajouter à l'écran d'accueil** pour l'utiliser en plein écran et hors ligne.