# Glace vive

Hockey en VR (WebXR) pour Meta Quest, jouable avec un vrai bâton : attaquant, défenseur ou gardien.

## Jouer dans le casque

Le Quest n'autorise la VR que sur une adresse HTTPS. Le jeu est un simple dossier statique, sans compilation.

1. Active GitHub Pages : Settings, Pages, « Deploy from a branch », branche `main`, dossier `/ (root)`.
2. Ouvre l'adresse obtenue dans le navigateur du Quest, puis « Entrer en VR ».

À l'écran, sans casque : `npm start`, puis http://localhost:8080.

## Vrai bâton

- Attache une manette Touch au manche, environ 15 cm sous la main du haut, sans aucun jeu.
- Désactive le passage automatique manettes/mains dans les réglages du Quest.
- Menu du jeu, « Attaché au bâton » : 7 s de rotation, talon immobile, puis la position de jeu, lame à plat.
- La calibration reste enregistrée dans le navigateur. Refais-la si la manette a bougé sur le manche.
- Sans attache, choisis « Deux manettes » : la ligne entre les mains donne le manche, la rotation de la manette du haut ouvre la lame.
- « À saisir » : serrer le bouton latéral d'une manette près du manche pour prendre le bâton, lâcher pour le laisser tomber. Les deux serrés un instant : il revient.
- Sans manette, le jeu suit les deux mains sur le manche. C'est moins précis, surtout pour l'angle de la lame.

## Fichiers

| Fichier | Rôle |
|---|---|
| `js/stick.js` | Calibration par pivot, repère de la lame |
| `js/physics.js` | Rondelle en corps rigide (rotation, tranche, friction), lame, bandes, poteaux, filets |
| `js/game.js` | Règles, IA, entraînements, niveaux (`LEVELS`) |
| `js/players.js`, `js/rink.js` | Joueurs et aréna |
| `js/gfx.js` | Textures, ombres douces, reflets, qualité adaptative |
| `js/logo.js` | Écusson parodique des Carcajous |
| `js/hud.js`, `js/audio.js` | Menu au regard, messages, sons |
| `js/main.js` | Entrées VR et écran, boucle principale |

Tests : `npm install`, puis `npm test`. `test/sim.mjs` joue des matchs en accéléré. `test/xr.mjs` essaie la VR sur un Quest 3 émulé (`npm start` requis).
