# homebridge-reachy-mini

[English](README.md) · [Wiki en français](https://github.com/deadbone/homebridge-reachy-mini/wiki/Accueil) · [Historique des versions](https://github.com/deadbone/homebridge-reachy-mini/wiki/Developpement-et-publication#historique)

![Icône du plugin Reachy Mini](assets/icon.png)

Pilote Reachy Mini Wireless et Lite dans l’app Maison via Homebridge. Un interrupteur réveille le robot ou le met en veille. Des raccourcis permettent de jouer des animations ou de lancer des applications installées depuis Maison, Siri, une scène ou une automatisation.

## Compatibilité

- **Robots** compatibles avec Reachy Mini Wireless et Reachy Mini Lite. Une même plateforme peut gérer plusieurs robots.
- **Homebridge** accepte `^1.8.0 || ^2.0.0` via HomeKit (HAP). Avec Node.js 26, utilise Homebridge 2.5.0 ou une version ultérieure.
- **Node.js** accepte `^22.12.0 || ^24.0.0 || ^26.0.0`.
- **Service Reachy Mini** capable de fournir l’état des moteurs, l’occupation du robot et les routes de mouvement. Pour les raccourcis d’applications, utilise une version qui propose aussi la route de lancement `/no-evict`. La page `/docs` du service liste les routes disponibles sur ta version.

Le plugin envoie ses requêtes aux services Reachy configurés sur ton réseau local. Il fonctionne sans compte en ligne, sans télémétrie et sans dépendance npm à l’exécution.

## Installation

Après la première publication npm, recherche `homebridge-reachy-mini` dans **Homebridge UI → Plugins**, installe-le, puis redémarre Homebridge. Tu peux aussi passer par npm.

```sh
npm install -g homebridge-reachy-mini@latest
```

Pour essayer le code avant la première publication, clone ce dépôt, puis exécute `npm ci` et `npm pack`. Installe le fichier `.tgz` obtenu sur l’hôte Homebridge comme paquet npm local, par exemple `npm install -g ./homebridge-reachy-mini-0.1.0.tgz`.

## Configuration d’un robot

Ouvre les réglages du plugin dans Homebridge UI. Ajoute un robot dans **Robots**, puis renseigne **Robot ID**, **Awake switch name** et **Hostname or IP address**. Enregistre et redémarre Homebridge. Le port par défaut est `8000`.

| Installation | Adresse à renseigner dans Homebridge |
| --- | --- |
| Wireless | `reachy-mini.local` ou l’adresse IP locale du robot. Le service tourne dans le robot. |
| Lite sur le même environnement réseau | `127.0.0.1`. Branche le Lite en USB à la machine qui exécute à la fois Homebridge et le service Reachy Mini. |
| Lite avec Homebridge sur un autre hôte, une VM ou un conteneur isolé | L’IP locale de l’ordinateur relié au Lite par USB. Le service doit écouter sur une adresse joignable depuis Homebridge. |

Lorsque Homebridge tourne dans un autre environnement réseau, relève l’IP locale de l’ordinateur relié au Lite en USB. Sur cet ordinateur, lance `reachy-mini-daemon --fastapi-host "<IP_LOCALE_ORDINATEUR_USB>"`. Remplace le marqueur entier, y compris les chevrons, par l’adresse relevée. Renseigne cette même adresse dans Homebridge. Garde l’ordinateur et le service actifs pour tes automatisations.

Si le robot est indisponible, vérifie `http://HOTE:8000/api/daemon/status` depuis l’environnement réseau de Homebridge. Le service doit renvoyer du JSON avec `type: "daemon_status"` et l’état des moteurs. Sur le Lite, vérifie aussi la connexion USB et l’alimentation.

[Guide de démarrage Reachy Mini](https://huggingface.co/docs/reachy_mini/en/SDK/quickstart) · [API REST Reachy Mini](https://huggingface.co/docs/reachy_mini/en/API/rest-api)

### Accessoires dans Maison

| Accessoire | Comportement |
| --- | --- |
| **Interrupteur de réveil** | Activé, il demande le mouvement officiel de réveil. Désactivé, il demande la mise en veille. L’interrupteur reflète l’état réel des moteurs lors de l’actualisation. Le mode de compensation de gravité compte comme éveillé. En veille, le service reste joignable tant que le robot ou l’ordinateur USB est alimenté. |
| **Raccourci d’animation** | À l’activation, joue l’animation choisie dans la bibliothèque officielle d’émotions ou de danses si le robot est éveillé et libre. L’interrupteur se réinitialise après l’envoi de la commande. |
| **Raccourci d’application** | À l’activation, demande le lancement de l’application installée si le robot est libre. L’interrupteur se réinitialise après l’envoi de la commande. La gestion de l’application se fait dans Reachy Mini Control. |

Le plugin vérifie que le robot est libre et que la file des mouvements REST est vide avant d’envoyer une commande. Si Reachy bouge déjà ou qu’une application ou session distante l’utilise, attends qu’il soit libre. Le lancement d’application utilise la route qui conserve les sessions en cours. Quand le service accepte une animation, il la planifie. L’interrupteur de réveil se resynchronise sur l’état renvoyé ensuite par le service.

Choisis les animations dans le [catalogue officiel](https://github.com/pollen-robotics/reachy_mini_homeassistant#move-catalog-reference). Pour une application, installe-la dans Reachy Mini Control et utilise le `name` exact renvoyé par `GET /api/apps/list-available/installed`. Tu peux, par exemple, ajouter un salut à une scène de retour à la maison ou mettre Reachy en veille dans la scène « Bonne nuit ».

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

`pollInterval` est facultatif et accepte une valeur de 5 à 300 secondes. `moves` et `apps` sont facultatifs. Conserve l’`id` de chaque robot et l’identifiant cible de chaque raccourci lorsque tu modifies un nom ou une adresse afin de préserver les accessoires existants dans Maison.

## Développement et publication

```sh
npm ci
npm run lint
npm test
npm run verify:pack
```

[L’intégration continue](.github/workflows/ci.yml) exécute ces vérifications sur Node.js 22, 24 et 26. Le [workflow de publication](.github/workflows/publish.yml) utilise npm Trusted Publishing. Les pull requests internes publient sous `beta`. Fusionner une pull request interne dans `main` incrémente la version corrective et publie sous `latest`. Un tag stable correspondant à `package.json` ou le lancement manuel du workflow depuis `main` peuvent aussi publier cette version. Chaque publication a une version GitHub correspondante, marquée comme préversion pour les bêtas.

Pour la première publication npm, connecte-toi avec `npm login`, lance les vérifications ci-dessus, puis publie la version initiale avec `npm publish --tag latest`. Configure ensuite GitHub Actions comme [éditeur de confiance npm](https://docs.npmjs.com/trusted-publishers/) pour `deadbone/homebridge-reachy-mini`, avec le workflow `publish.yml` et l’autorisation de publier. Si nécessaire, exécute le workflow manuellement sur `main` pour créer le tag et la version GitHub correspondants.

La [vérification Homebridge](https://github.com/homebridge/plugins#plugin-verification) est attribuée par l’équipe Homebridge. L’icône de la tuile dans Homebridge UI est gérée dans le catalogue du même projet. Le [PNG de 512 × 512](assets/icon.png) est inclus dans le paquet et prêt pour cette soumission.

## Licence

[Apache License 2.0](LICENSE). Plugin communautaire pour Reachy Mini, un produit de Pollen Robotics.
