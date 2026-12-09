# Configurer le Wireless et le Lite

[Accueil](Accueil.md) · [English](Configuration.md)

Dans Homebridge UI, ouvre les réglages de **Reachy Mini** et ajoute une entrée sous **Robots**. Une même plateforme peut contenir plusieurs robots. Après une modification, enregistre les réglages et redémarre Homebridge.

Clique sur **Tester et réveiller** sous les réglages du robot pour vérifier l’adresse et demander le réveil si le robot est en veille. Tu peux faire le test avant d’enregistrer. Il affiche le modèle, la version du service et l’état des moteurs, ou une erreur.

## Adresse de connexion

| Installation | Adresse du service Reachy Mini à saisir |
| --- | --- |
| **Wireless** | `reachy-mini.local` ou l’adresse IP locale du robot. |
| **Lite avec Homebridge et le service Reachy dans le même environnement réseau** | `127.0.0.1`. Le robot est branché en USB à la machine qui exécute le service. |
| **Lite avec Homebridge sur un autre hôte, dans une VM ou dans un conteneur isolé** | L’IP locale de l’ordinateur relié au Lite par USB. Elle doit être joignable depuis l’environnement de Homebridge. |

Le port par défaut est `8000`. Sur le Lite, le service écoute par défaut sur `127.0.0.1`. Si Homebridge tourne dans un autre environnement réseau, relève l’IP locale de l’ordinateur relié au Lite en USB. Sur cet ordinateur, lance `reachy-mini-daemon --fastapi-host "<IP_LOCALE_ORDINATEUR_USB>"`. Remplace le marqueur entier, y compris les chevrons, par l’adresse relevée. Renseigne cette même adresse dans Homebridge. Laisse l’ordinateur et le service actifs pour tes automatisations. [Guide officiel Reachy Mini](https://huggingface.co/docs/reachy_mini/en/SDK/quickstart)

## Champs du formulaire

| Champ dans Homebridge UI | Clé JSON | Description |
| --- | --- | --- |
| **Robot ID** | `robots[].id` | Identifiant unique, par exemple `salon`. Il accepte des lettres ASCII, des chiffres, des tirets et des traits de soulignement, et commence par une lettre ou un chiffre. Conserve cet identifiant si tu changes l’adresse ou le nom du robot. |
| **Awake switch name** | `robots[].name` | Nom de l’interrupteur de réveil affiché dans Maison. |
| **Hostname or IP address** | `robots[].host` | Nom d’hôte ou adresse IP, sans `http://`. |
| **API port** | `robots[].port` | Port du service, `8000` par défaut. |
| **Enable Silent Mode switch** | `robots[].silentMode` | Ajoute un interrupteur qui coupe le haut-parleur et rétablit le volume précédent. Désactivé par défaut. |
| **Activer la caméra dans Maison** | `robots[].camera` | Active la vignette et la vidéo en direct lorsque Reachy est éveillé. Désactivée par défaut. |
| **Animation shortcuts** | `robots[].moves` | Raccourcis facultatifs. Renseigne le nom à afficher (`name`), l’identifiant du mouvement (`move`) et la bibliothèque `emotions` ou `dances` (`library`, `emotions` par défaut). |
| **Installed app shortcuts** | `robots[].apps` | Raccourcis facultatifs. Renseigne le nom à afficher (`name`) et l’identifiant exact de l’application installée (`app`). |
| **Awake state refresh interval (seconds)** | `pollInterval` | Intervalle d’actualisation de l’état, de 5 à 300 secondes. La valeur par défaut est 5. |
| **Chemin de FFmpeg** | `ffmpegPath` | Chemin facultatif de FFmpeg sur l’hôte Homebridge. La valeur par défaut est `ffmpeg` dans le `PATH`. |

Voici un bloc à placer dans le tableau `platforms` de `config.json` si tu préfères configurer les robots en JSON. Remplace `<IP_LOCALE_ORDINATEUR_USB>` par l’adresse locale réelle de l’ordinateur relié au Lite avant d’enregistrer.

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
      "moves": [{ "name": "Reachy salue", "library": "emotions", "move": "welcoming1" }],
      "apps": [{ "name": "Parler à Reachy", "app": "reachy_mini_conversation_app" }]
    },
    {
      "id": "bureau",
      "name": "Reachy du bureau",
      "host": "<IP_LOCALE_ORDINATEUR_USB>",
      "port": 8000
    }
  ]
}
```

Pour préserver les accessoires existants dans Maison, conserve l’identifiant du robot et les identifiants cibles de ses raccourcis lorsque tu modifies leurs libellés. [Voir les accessoires et automatisations](Accessoires-et-automatisations.md)
