# Dépannage

[Accueil](Accueil.md) · [English](Troubleshooting.md)

## Des interrupteurs affichent Sans réponse après une modification

Dans la bêta, Homebridge conserve les interrupteurs sans correspondance tant que le plugin signale des erreurs de configuration. Consulte le journal, corrige les réglages et redémarre avec les identifiants d’origine. Une configuration valide retire les interrupteurs inutilisés. Si le service renvoie une réponse illisible, le journal indique l’erreur sans reproduire la réponse.

- **Identifiant en double** — Tous les robots qui le partagent restent inactifs, caméra comprise. Rétablis l’identifiant d’origine de chacun. Changer leur ordre ne résout pas le conflit.
- **Option incorrecte** — Dans le JSON, écris `true` ou `false` sans guillemets pour `camera` et `silentMode`. Seule l’option incorrecte est désactivée. Le plugin conserve le réglage vidéo et le volume mémorisé.
- **Champ `robots` absent** — Rétablis la liste pour retrouver les interrupteurs. Utilise `"robots": []` uniquement pour tous les retirer.

Utilise un réseau de confiance pour HTTP et la signalisation WebSocket. La bêta désactive le serveur STUN public par défaut. Si le robot se déconnecte ou se met en veille pendant la vérification de son état, la capture en attente est annulée.

## Le robot est indisponible dans Maison

Si tu éteins le robot, Maison peut afficher **Sans réponse** pour le réveil, le mode silencieux et les raccourcis. Le plugin signale la coupure une seule fois et les lectures hors ligne ne demandent plus le volume. La connexion se rétablit dès le prochain contrôle réussi, sans redémarrer Homebridge. Le contrôle a lieu toutes les cinq secondes par défaut (`pollInterval`).

1. Vérifie que le robot est alimenté. Pour un Lite, vérifie aussi le câble USB et que son service est en cours d’exécution.
2. Depuis l’environnement réseau de Homebridge, interroge le service avec `curl http://HOTE:8000/api/daemon/status`. Remplace `HOTE` et le port par les valeurs de ta [configuration](Configurer.md).
3. Vérifie que la réponse JSON indique `type: "daemon_status"`, `state: "running"` et une valeur de `backend_status.motor_control_mode`. Le service doit répondre depuis Homebridge, y compris si celui-ci tourne en VM ou dans un conteneur.
4. Si `reachy-mini.local` ne se résout pas sur un Wireless, utilise l’IP locale du robot. Pour un Lite distant, utilise l’IP de l’ordinateur USB et vérifie que le service écoute sur cette adresse.

Consulte ensuite le **Journal** dans Homebridge UI. Les messages du plugin commencent généralement par le nom du robot configuré.

## Reachy refuse une commande

| Symptôme | Vérification |
| --- | --- |
| Le robot est signalé comme occupé ou en mouvement | Attends la fin du mouvement. Arrête l’application ou ferme la session en cours dans Reachy Mini Control si nécessaire. |
| Une animation est refusée quand Reachy est en veille | Réveille-le, attends que l’interrupteur reflète son état, puis relance l’animation. |
| Un raccourci échoue avec `HTTP 404` | Vérifie l’identifiant du mouvement ou de l’application et la présence de la route dans la page `/docs` du service. Pour les animations, vérifie aussi la bibliothèque sélectionnée. |
| Un raccourci d’application échoue avec `HTTP 400` | Vérifie que l’application est installée et que l’identifiant correspond au champ `name` renvoyé par `GET /api/apps/list-available/installed`. Consulte le journal de Reachy Mini pour le détail du refus. |
| Un deuxième robot ou un raccourci est absent | Vérifie que chaque robot a un identifiant et une adresse distincts. Pour un même robot, chaque raccourci doit cibler une action distincte. Le journal signale les doublons et les champs invalides. |

Les raccourcis reviennent à l’arrêt après l’envoi de la commande. L’interrupteur de réveil, lui, se resynchronise avec les moteurs selon l’intervalle d’actualisation configuré.

Si le problème persiste, indique le modèle du robot, les versions du service Reachy Mini, de Homebridge et de Node.js, ainsi que l’extrait pertinent du journal. Retire les adresses et données privées avant de publier. [Signaler un problème](https://github.com/deadbone/homebridge-reachy-mini/issues)
