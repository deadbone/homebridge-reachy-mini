# Développement et publication

[Accueil](Accueil.md) · [English](Development-and-releases.md)

## Vérifier une modification

```sh
npm ci
npm run lint
npm test
npm run verify:pack
```

Les tests utilisent des robots simulés et les caractéristiques HomeKit. La vérification ouvre l’archive `.tgz` et contrôle qu’elle contient notamment le code compilé, le formulaire Homebridge UI, l’icône, la licence et les deux README. L’intégration continue lance ces vérifications sur Node.js 22, 24 et 26. [Voir les exécutions GitHub Actions](https://github.com/deadbone/homebridge-reachy-mini/actions)

## Canaux bêta et stable

| Déclencheur | Résultat |
| --- | --- |
| Ouverture ou mise à jour d’une pull request interne prête à relire | Version de test publiée sous le tag npm `beta`, avec une préversion GitHub. |
| Lancement manuel de **Publish to npm** avec `beta` et un numéro précis comme `0.1.3-beta.0` | Publication de cette version sous le tag npm `beta` et création d’une préversion GitHub. |
| Fusion d’une pull request interne dans `main` | Incrément de la version corrective et publication sous le tag npm `latest`, avec un tag `vX.Y.Z` et une version GitHub. |
| Tag stable ou lancement manuel explicite avec `stable` depuis `main` | Publication de la version stable déclarée dans `package.json`. Un tag stable doit correspondre à cette version. |

La publication utilise GitHub Actions comme éditeur de confiance npm pour le dépôt `deadbone/homebridge-reachy-mini` et le fichier `publish.yml`. [Workflow de publication](https://github.com/deadbone/homebridge-reachy-mini/blob/main/.github/workflows/publish.yml) · [Publication de confiance npm](https://docs.npmjs.com/trusted-publishers/)

Après publication, Homebridge UI propose les mises à jour dans l’onglet **Plugins**. En ligne de commande, utilise `npm install -g homebridge-reachy-mini@latest` pour la stable ou `npm install -g homebridge-reachy-mini@beta` pour la bêta, puis redémarre Homebridge.

## Vérification Homebridge

Le plugin fournit une plateforme dynamique, des réglages dans Homebridge UI et une icône de 512 × 512 pixels. La vérification et l’affichage de l’icône sur la tuile du catalogue sont gérés par l’équipe Homebridge. Le code est sous licence Apache 2.0. [Procédure Homebridge](https://github.com/homebridge/plugins#plugin-verification) · [Licence](https://github.com/deadbone/homebridge-reachy-mini/blob/main/LICENSE)

## Historique

### 0.1.4

- Les lectures des interrupteurs dans Maison sont limitées à deux secondes. Quand le robot est hors ligne, le plugin cesse de demander le volume et reprend les lectures au premier contrôle réussi.

### 0.1.4-beta.0

- Limiter à deux secondes la lecture des interrupteurs dans Maison, vérification du volume comprise.
- Dès la détection d’une coupure, signaler immédiatement l’indisponibilité du robot à Maison. Émettre un seul avertissement et reprendre les lectures au premier contrôle périodique réussi.

### 0.1.3

- La version stable inclut la confirmation de mise en veille, le test de connexion par robot et l’interrupteur facultatif de mode silencieux.
- La caméra facultative fournit des vignettes et la vidéo en direct. L’interrupteur Camera Video est désactivé au départ et mémorise le choix de l’utilisateur.
- La bibliothèque WebRTC `werift` passe en version 0.29.4. Les outils de développement sont également à jour.

### 0.1.3-beta.2

- Ajout de la caméra facultative par robot dans Maison, avec une vignette JPEG et le direct lorsque Reachy est éveillé.

### 0.1.3-beta.1

- Le bouton de test se trouve sous les réglages de chaque robot et demande son réveil s’il est en veille.

### 0.1.3-beta.0

- L’interrupteur reste éteint pendant que Reachy termine sa mise en veille.
- Homebridge UI peut tester la connexion de chaque robot avant enregistrement.
- Le mode silencieux facultatif coupe le haut-parleur et rétablit son volume précédent.
- GitHub Actions peut publier une bêta avec un numéro précis lors d’un lancement manuel.

### 0.1.1

- Le plugin réactive les moteurs avant de demander le mouvement de réveil. Si le service refuse ce mouvement après l’activation, tu peux réessayer depuis Maison.

### 0.1.0

- Prise en charge de Reachy Mini Wireless et du Lite relié en USB.
- Interrupteur de réveil et de mise en veille, avec raccourcis facultatifs pour les animations et les applications installées.
- Réglages Homebridge UI, icône du plugin et documentation en français et en anglais.
- Tests unitaires, vérification de l’archive et workflows de publication bêta et stable sur npm.

[Versions GitHub](https://github.com/deadbone/homebridge-reachy-mini/releases)
