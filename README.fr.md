# homebridge-reachy-mini

[English](README.md) · [Wiki en français](https://github.com/deadbone/homebridge-reachy-mini/wiki/Accueil) · [Historique des versions](https://github.com/deadbone/homebridge-reachy-mini/wiki/Developpement-et-publication#historique)

![Icône du plugin Reachy Mini](assets/icon.png)

Pilote Reachy Mini Wireless et Lite dans l’app Maison via Homebridge. Un interrupteur réveille le robot ou le met en veille. Des raccourcis permettent de jouer des animations ou de lancer des applications installées depuis Maison, Siri, une scène ou une automatisation.

## Compatibilité

- **Robots** compatibles avec Reachy Mini Wireless et Reachy Mini Lite. Une même plateforme peut gérer plusieurs robots.
- Consulte `engines` dans [`package.json`](https://github.com/deadbone/homebridge-reachy-mini/blob/main/package.json) pour connaître les versions de Homebridge et de Node.js prises en charge. Choisis une version de Node.js compatible avec ton installation Homebridge. Le plugin communique avec HomeKit via HAP.
- **Service Reachy Mini** capable de fournir l’état des moteurs, l’occupation du robot et les routes de mouvement. Pour les raccourcis d’applications, utilise une version qui propose aussi la route de lancement `/no-evict`. La page `/docs` du service liste les routes disponibles sur ta version.
- **Caméra** — La vignette JPEG et le flux vidéo en direct ont été vérifiés sur un Reachy Mini Wireless.

Utilise un réseau local de confiance. Le service utilise HTTP et la signalisation de la caméra utilise WebSocket, tous deux sans chiffrement. Garde ces deux ports privés. La bêta désactive le serveur STUN public utilisé par défaut par la bibliothèque WebRTC. Le plugin fonctionne sans compte en ligne et sans télémétrie.

Dans la bêta, les robots qui partagent un identifiant restent inactifs jusqu’à ce que chacun ait un identifiant unique. Une valeur incorrecte pour `camera` ou `silentMode` désactive uniquement l’option concernée. Utilise `true` ou `false` sans guillemets. Les interrupteurs concernés affichent **Sans réponse**. Rétablis les identifiants et réglages d’origine, puis redémarre Homebridge. Si le champ `robots` est absent, les interrupteurs sont conservés. Indique `"robots": []` pour tous les retirer.

## Installation

Pour installer la version stable, exécute cette commande sur l’hôte Homebridge, puis redémarre Homebridge.

```sh
npm install -g homebridge-reachy-mini@latest
```

Pour essayer une bêta, remplace `@latest` par `@beta`.

Pour installer depuis le code source, clone ce dépôt, puis exécute `npm ci` et `npm pack`. Installe le fichier `.tgz` obtenu sur l’hôte Homebridge comme paquet npm local en utilisant le nom du fichier généré.

## Configuration d’un robot

Ouvre les réglages du plugin dans Homebridge UI. Ajoute un robot dans **Robots**, puis renseigne **Robot ID**, **Awake switch name** et **Hostname or IP address**. Enregistre et redémarre Homebridge. Le port par défaut est `8000`.

| Installation | Adresse à renseigner dans Homebridge |
| --- | --- |
| Wireless | `reachy-mini.local` ou l’adresse IP locale du robot. Le service tourne dans le robot. |
| Lite sur le même environnement réseau | `127.0.0.1`. Branche le Lite en USB à la machine qui exécute à la fois Homebridge et le service Reachy Mini. |
| Lite avec Homebridge sur un autre hôte, une VM ou un conteneur isolé | L’IP locale de l’ordinateur relié au Lite par USB. Le service doit écouter sur une adresse joignable depuis Homebridge. |

Lorsque Homebridge tourne dans un autre environnement réseau, relève l’IP locale de l’ordinateur relié au Lite en USB. Sur cet ordinateur, lance `reachy-mini-daemon --fastapi-host "<IP_LOCALE_ORDINATEUR_USB>"`. Remplace le marqueur entier, y compris les chevrons, par l’adresse relevée. Renseigne cette même adresse dans Homebridge. Garde l’ordinateur et le service actifs pour tes automatisations.

Si tu éteins le robot, Maison peut afficher **Sans réponse** pour le réveil, le mode silencieux et les raccourcis. Le plugin signale la coupure une seule fois et les lectures hors ligne ne demandent plus le volume. La connexion se rétablit dès le prochain contrôle réussi, sans redémarrer Homebridge. Le contrôle a lieu toutes les cinq secondes par défaut (`pollInterval`).

Si le robot est indisponible, vérifie `http://HOTE:8000/api/daemon/status` depuis l’environnement réseau de Homebridge. Le service doit renvoyer du JSON avec `type: "daemon_status"` et l’état des moteurs. Sur le Lite, vérifie aussi la connexion USB et l’alimentation.

Clique sur **Tester et réveiller** sous les réglages du robot dans Homebridge UI pour vérifier l’adresse et envoyer une commande de réveil si le robot est en veille. Le test fonctionne avant l’enregistrement. Il affiche le modèle, la version du service et l’état des moteurs, ou une erreur.

[Guide de démarrage Reachy Mini](https://huggingface.co/docs/reachy_mini/en/SDK/quickstart) · [API REST Reachy Mini](https://huggingface.co/docs/reachy_mini/en/API/rest-api)

### Accessoires dans Maison

| Accessoire | Comportement |
| --- | --- |
| **Interrupteur de réveil** | Activé, il demande le mouvement officiel de réveil. Désactivé, il demande la mise en veille et reste éteint pendant que le service termine le mouvement et confirme l’état des moteurs. Hors transition, la compensation de gravité compte comme éveillé. |
| **Mode silencieux** | Active l’option pour chaque robot qui doit disposer de cet interrupteur. Il coupe le haut-parleur et rétablit le volume précédent à la désactivation si le haut-parleur est toujours coupé. Le service doit exposer l’API de volume. |
| **Caméra** | Active-la par robot pour obtenir une vignette et le direct quand Reachy est éveillé. Associe la caméra séparément dans Maison. |
| **Raccourci d’animation** | À l’activation, joue l’animation choisie dans la bibliothèque officielle d’émotions ou de danses si le robot est éveillé et libre. L’interrupteur se réinitialise après l’envoi de la commande. |
| **Raccourci d’application** | À l’activation, demande le lancement de l’application installée si le robot est libre. L’interrupteur se réinitialise après l’envoi de la commande. La gestion de l’application se fait dans Reachy Mini Control. |

Le plugin vérifie que le robot est libre et que la file des mouvements REST est vide avant un mouvement ou un lancement d’application. Si Reachy bouge déjà ou qu’une application ou session distante l’utilise, attends qu’il soit libre. Le lancement d’application utilise la route qui conserve les sessions en cours. Si la mise en veille reste sans confirmation, l’interrupteur reprend l’état des moteurs et Homebridge affiche un avertissement dans le journal.

Choisis les animations dans le [catalogue officiel](https://github.com/pollen-robotics/reachy_mini_homeassistant#move-catalog-reference). Pour une application, installe-la dans Reachy Mini Control et utilise le `name` exact renvoyé par `GET /api/apps/list-available/installed`. Tu peux, par exemple, ajouter un salut à une scène de retour à la maison ou mettre Reachy en veille dans la scène « Bonne nuit ».

### Configurer la caméra

Chaque caméra configurée ajoute un interrupteur **Camera Video** dans Homebridge et Maison. La vidéo est désactivée par défaut. Allume cet interrupteur pour autoriser le direct et les nouvelles vignettes. Homebridge conserve ce réglage après redémarrage.

1. Rends FFmpeg disponible sur l’hôte Homebridge, avec la prise en charge de `libx264` et de SRTP. Le plugin utilise `ffmpeg` dans le `PATH` par défaut. Renseigne **Chemin de FFmpeg** si Homebridge a besoin du chemin complet de l’exécutable.
2. Coche **Activer la caméra dans Maison** pour le robot, enregistre et redémarre Homebridge. Homebridge doit joindre le port de signalisation WebRTC `8443` à la même adresse que le service Reachy. Pour un Lite, c’est l’adresse de l’ordinateur relié en USB.
3. Dans Maison, repère l’accessoire dont le nom commence par **`<Nom du robot> Camera`** et ajoute-le avec le code d’association affiché dans le journal Homebridge. Réveille le robot pour afficher la vignette et le direct.

[Architecture vidéo Reachy Mini](https://huggingface.co/docs/reachy_mini/SDK/media-architecture)

### Exemple de plateforme dans `config.json`

Remplace `<IP_LOCALE_ORDINATEUR_USB>` par l’adresse locale réelle de l’ordinateur relié au Lite avant d’enregistrer la configuration.

```json
{
  "platform": "ReachyMini",
  "name": "Reachy Mini",
  "pollInterval": 5,
  "robots": [
    {
      "id": "salon",
      "name": "Reachy du salon",
      "host": "reachy-mini.local",
      "port": 8000,
      "silentMode": true,
      "moves": [{ "name": "Reachy dit bonjour", "library": "emotions", "move": "welcoming1" }],
      "apps": [{ "name": "Parler à Reachy", "app": "reachy_mini_conversation_app" }]
    },
    {
      "id": "bureau",
      "name": "Reachy du bureau",
      "host": "<IP_LOCALE_ORDINATEUR_USB>"
    }
  ]
}
```

`pollInterval` est facultatif et accepte une valeur de 5 à 300 secondes. `moves`, `apps` et `silentMode` sont facultatifs. Conserve l’`id` de chaque robot et l’identifiant cible de chaque raccourci lorsque tu modifies un nom ou une adresse afin de préserver les accessoires existants dans Maison.

## Développement et publication

```sh
npm ci
npm run lint
npm test
npm run verify:pack
```

[L’intégration continue](.github/workflows/ci.yml) exécute ces vérifications sur les versions de Node.js définies dans le workflow. Pour publier une bêta avec un numéro précis, ouvre **Actions → Publish to npm → Run workflow**, sélectionne `beta` et saisis le numéro de la bêta à publier. Les pull requests internes publient aussi sous `beta`. La fusion d’une pull request interne dans `main` publie sous `latest`. Un tag stable correspondant ou un lancement manuel explicite avec `stable` depuis `main` publie la version de `package.json`. [Workflow de publication](.github/workflows/publish.yml)

La publication depuis GitHub Actions utilise [npm Trusted Publishing](https://docs.npmjs.com/trusted-publishers/) pour `deadbone/homebridge-reachy-mini` et `publish.yml`. Les changements par version figurent dans le [changelog](CHANGELOG.md).

La [certification Homebridge](https://github.com/homebridge/plugins#certified-by-homebridge) nécessite une candidature et une revue distinctes. Le [PNG de 512 × 512](assets/icon.png) est inclus dans le paquet pour le catalogue.

## Licence

[Apache License](LICENSE). Plugin communautaire pour Reachy Mini, un produit de Pollen Robotics.
